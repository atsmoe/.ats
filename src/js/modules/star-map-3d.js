import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { ANIM } from './anim-tokens.js';

import { DISTANCE, createDeepSky, createStars } from './stellar-sky.js';
import { createRoutes } from './star-routes.js';
import { CLUSTERS, createClouds } from './world-clouds.js';

let current;

function createChart() {
  const resources = new Set();
  const cleanups = [];
  const anchors = [];
  const projected = new THREE.Vector3();
  let camera, renderer, controls, scene, stars, sky, routes, motion, surface, canvas;
  let playing = false;
  const clock = { value: 0 };
  let expanded = false;
  let frame = null;
  let resizeTimer = null;
  let paused = false;
  let offscreen = false;
  let disposed = false;
  let painting = false;
  let changed = true;
  let previous = null;
  let width, height, top, area;
  let onError;

  function own(resource) {
    resources.add(resource);
    return resource;
  }
  function listen(target, event, handler) {
    target.addEventListener(event, handler);
    cleanups.push(() => target.removeEventListener(event, handler));
  }
  function safe(action) {
    try { action(); } catch (error) { console.warn('[star-map] Cleanup failed', error); }
  }
  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = previous = null;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    if (resizeTimer !== null) clearTimeout(resizeTimer);
    for (const action of cleanups) safe(action);
    for (const resource of resources) safe(() => resource.dispose());
    safe(() => renderer?.dispose());
    canvas?.classList.remove('interactive');
    if (canvas) canvas.style.touchAction = '';
    for (const { marker } of anchors) {
      if (!marker) continue;
      marker.style.left = marker.style.top = '';
      marker.classList.remove('visible');
    }
    if (current === api) current = null;
  }
  function fail(error) {
    dispose();
    if (onError) onError(error);
    else console.warn('[star-map] Scene unavailable', error);
  }
  function requestPaint() {
    if (disposed || document.hidden || paused || offscreen || painting || frame !== null) return;
    frame = requestAnimationFrame(timestamp => {
      if (disposed) return;
      try { paint(timestamp); } catch (error) { fail(error); }
    });
  }
  function projectMarkers() {
    for (const { object, marker } of anchors) {
      if (!marker) continue;
      projected.copy(object.position).project(camera);
      // Percentages keep the links inside the surface while resize is debounced.
      marker.style.left = (projected.x + 1) * 50 + '%';
      marker.style.top = ((1 - projected.y) * height / 2 - top) / area * 100 + '%';
    }
  }
  function paint(time = performance.now()) {
    frame = null;
    if (disposed || document.hidden || paused || offscreen) return;
    if (playing && previous !== null) clock.value += Math.min(120, Math.max(0, time - previous)) / 1000;
    previous = playing ? time : null;
    stars.rotation.y = -.03 * Math.sin(clock.value * .092);
    painting = true;
    try { controls.update(); } finally { painting = false; }
    if (changed) {
      camera.updateMatrixWorld();
      projectMarkers();
      changed = false;
    }
    sky?.update(clock.value, camera);
    renderer.render(scene, camera);
    if (playing) requestPaint();
  }
  function reset() {
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.reset?.();
    controls.enableDamping = damping;
    camera.updateMatrixWorld();
    projectMarkers();
    requestPaint();
  }
  function layout() {
    width = surface?.clientWidth || window.innerWidth;
    height = canvas.parentElement?.clientHeight || window.innerHeight;
    top = surface?.offsetTop || 0;
    area = surface?.clientHeight || height;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const density = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
    sky?.layout(width, height, expanded, density);
    const mobile = width <= 700;
    // Protect the outermost marker on ultrawide and landscape displays. The
    // larger the viewport aspect, the sooner a rotation brings it past the edge.
    const arc = expanded ? Math.min(mobile ? .28 : .55, .76 / camera.aspect) : (mobile ? .08 : .17);
    controls.minPolarAngle = Math.PI / 2 - arc * .5;
    controls.maxPolarAngle = Math.PI / 2 + arc * .5;
    controls.minAzimuthAngle = -arc;
    controls.maxAzimuthAngle = arc;
    controls.minDistance = expanded ? 53 : 60;
    controls.maxDistance = expanded ? 89 : 70;
    controls.enableZoom = expanded;
    canvas.style.touchAction = expanded ? 'none' : 'pan-y pinch-zoom';
    stars.material.uniforms.scale.value = density * (mobile ? .86 : 1);
    stars.material.uniforms.exposure.value = expanded ? .9 : .85;
    // Resolve layout once, avoiding layout reads and allocations in the animation loop.
    for (const { marker } of anchors) {
      if (marker) marker.style.left = marker.style.top = '';
    }
    const focal = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const { marker, object } of anchors) {
      const scale = (DISTANCE - object.position.z) / focal;
      if (surface && marker) {
        object.position.x = (marker.offsetLeft - width / 2) * scale;
        object.position.y = (height / 2 - marker.offsetTop - top) * scale;
      }
      const radius = expanded ? Math.min(width * .21, area * .26) : Math.min(width * .106, area * .30);
      object.scale.setScalar(scale * radius);
      object.material.uniforms.scale.value = density * Math.max(.46, Math.min(radius / 175, 1.35));
      object.material.uniforms.exposure.value = expanded ? .92 : .73;
      object.geometry.setDrawRange(0, expanded ? Infinity : (mobile ? 1550 : 4100));
    }
    routes.layout(density, mobile, expanded);
    reset();
  }
  function resize() {
    if (resizeTimer !== null) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (disposed) return;
      resizeTimer = null;
      try { layout(); } catch (error) { fail(error); }
    }, ANIM.duration.fast);
  }
  function setPlaying(enabled) {
    playing = enabled;
    controls.enableDamping = enabled;
    const button = document.getElementById('map-motion');
    if (button) {
      const label = playing ? '暂停星空动画' : '播放星空动画';
      button.dataset.playing = String(playing);
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    stop();
    requestPaint();
  }
  function init(canvasId, options) {
    onError = options.onError;
    canvas = document.getElementById(canvasId);
    if (!canvas) throw new Error('Missing chart canvas');
    surface = document.getElementById('galaxy-markers');
    motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(50, 1, 1, 360);
    camera.position.set(0, 0, DISTANCE);
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
    controls = own(new OrbitControls(camera, renderer.domElement));
    controls.autoRotate = false;
    controls.enablePan = false;
    controls.dampingFactor = .09;
    controls.rotateSpeed = .38;
    const compact = window.innerWidth <= 700 || navigator.deviceMemory < 4;
    const button = document.getElementById('map-motion');
    if (button) listen(button, 'click', () => setPlaying(!playing));
    setPlaying(!motion.matches);
    stars = createStars(own, clock, compact ? 7000 : 18000);
    scene.add(stars);
    sky = createDeepSky(own, canvas.previousElementSibling, listen, requestPaint, clock, compact);
    if (sky) scene.add(sky.mesh);
    const cloud = createClouds(own);
    for (const [id, cluster] of Object.entries(CLUSTERS)) {
      const object = createStars(own, clock, compact ? 4400 : 9000, cluster);
      object.add(cloud(object.material.uniforms));
      object.position.set(...cluster.center);
      object.rotation.set(cluster.tilt, 0, cluster.roll, 'ZXY');
      scene.add(object);
      const marker = document.getElementById('marker-' + id);
      anchors.push({ marker, object });
      if (marker) {
        const timer = setTimeout(() => {
          if (!disposed) marker.classList.add('visible');
        }, motion.matches ? 0 : ANIM.duration.fast);
        cleanups.push(() => clearTimeout(timer));
      }
    }
    routes = createRoutes(own, clock, anchors);
    scene.add(routes.route);
    canvas.classList.add('interactive');
    layout();
    listen(window, 'resize', resize);
    if (surface && typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(([entry]) => {
        if (disposed) return;
        offscreen = !entry.isIntersecting;
        if (offscreen) stop();
        else requestPaint();
      });
      observer.observe(surface);
      cleanups.push(() => observer.disconnect());
    }
    listen(document, 'visibilitychange', () => document.hidden ? stop() : requestPaint());
    listen(window, 'pagehide', event => {
      if (!event.persisted) { dispose(); return; }
      paused = true;
      stop();
    });
    listen(window, 'pageshow', () => { paused = false; requestPaint(); });
    listen(motion, 'change', () => setPlaying(!motion.matches));
    listen(controls, 'change', () => { changed = true; requestPaint(); });
    if (canvas.addEventListener) listen(canvas, 'webglcontextlost', () => fail(new Error('WebGL context lost')));
    stop();
    paint();
  }
  const api = {
    init, dispose, reset,
    setExpanded(next) { expanded = next; layout(); },
    zoom(factor) {
      camera.position.multiplyScalar(factor);
      controls.update();
      requestPaint();
    },
  };
  return api;
}

export function init(canvasId, options = {}) {
  destroy();
  current = createChart();
  try { current.init(canvasId, options); }
  catch (error) { destroy(); throw error; }
  return current;
}

export function destroy() {
  current?.dispose();
}
