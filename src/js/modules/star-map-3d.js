import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { ANIM } from './anim-tokens.js';

// Independent planar tilts, depths and densities. Their *resting* placement is
// set by the responsive chart in CSS, also used when WebGL is unavailable.
const CLUSTERS = {
  arknights: { center: [-12, 2, -8], color: 0xffb559, arms: 2, tilt: .78, roll: -.36 },
  wh40k: { center: [14, -1, 6], color: 0xff715f, arms: 4, tilt: 1.05, roll: .33 },
  ff14: { center: [0, 6, 4], color: 0x6bc5ff, arms: 3, tilt: -.42, roll: -.59 },
};
const DISTANCE = 64;
let current;

function makeStars(own, amount, cluster) {
  const geometry = own(new THREE.BufferGeometry());
  const positions = new Float32Array(amount * 3);
  const colors = new Float32Array(amount * 3);
  const radii = new Float32Array(amount);
  const tint = new THREE.Color(cluster?.color ?? 0xb9cbff);
  // Seeded samples keep the same chart on reload. Use an exponential falloff
  // around spiral arms, with a sparse halo and a luminous central bulge.
  const random = THREE.MathUtils.seededRandom;
  random(cluster?.color ?? 541);
  const scatter = () => random() + random() + random() - 1.5;
  for (let i = 0; i < amount; i++) {
    const n = i * 3;
    const r = random() ** 1.8;
    const spin = cluster ? Math.PI * 2 * (i % cluster.arms) / cluster.arms + 5.7 * Math.sqrt(r) : 0;
    if (cluster) {
      const spread = (.035 + .23 * r) * (random() < .17 ? 2.6 : 1);
      positions[n] = r * Math.cos(spin) + spread * scatter();
      positions[n + 1] = r * Math.sin(spin) + spread * scatter();
      positions[n + 2] = (.08 + .045 * r) * scatter();
    } else {
      const azimuth = random() * Math.PI * 2;
      const z = random() * 2 - 1;
      const radial = Math.sqrt(1 - z * z);
      positions[n] = 170 * radial * Math.cos(azimuth);
      positions[n + 1] = 170 * radial * Math.sin(azimuth);
      positions[n + 2] = 170 * z;
    }
    const white = cluster ? Math.max(0, .86 - 5 * r) : random() ** 2;
    const strength = .28 + .72 * random();
    colors[n] = (tint.r + (1 - tint.r) * white) * strength;
    colors[n + 1] = (tint.g + (1 - tint.g) * white) * strength;
    colors[n + 2] = (tint.b + (1 - tint.b) * white) * strength;
    radii[i] = 1.1 + random() ** 4 * (cluster ? 2.5 : 2);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('diameter', new THREE.BufferAttribute(radii, 1));
  const material = own(new THREE.PointsMaterial({
    size: 1, sizeAttenuation: false, transparent: true, vertexColors: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
    onBeforeCompile(shader) {
      shader.vertexShader = 'attribute float diameter;\n' + shader.vertexShader
        .replace('gl_PointSize = size;', 'gl_PointSize = size * diameter;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>',
        'diffuseColor.a *= 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - vec2(0.5)));');
    },
  }));
  return new THREE.Points(geometry, material);
}

function createChart() {
  const resources = new Set();
  const cleanups = [];
  const anchors = [];
  const projected = new THREE.Vector3();
  let camera, renderer, controls, scene, stars, motion, surface, canvas;
  let expanded = false;
  let frame = null;
  let resizeTimer = null;
  let paused = false;
  let offscreen = false;
  let disposed = false;
  let painting = false;
  let changed = true;
  let previous = null;
  let elapsed = 0;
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
      const x = Math.round((projected.x + 1) * width * 50) / 100;
      const y = Math.round((1 - projected.y) * height * 50) / 100 - top;
      marker.style.left = x + 'px';
      marker.style.top = y + 'px';
    }
  }
  function paint(time = performance.now()) {
    frame = null;
    if (disposed || document.hidden || paused || offscreen) return;
    if (!motion.matches && previous !== null) elapsed += Math.min(80, Math.max(0, time - previous)) / 1000;
    previous = motion.matches ? null : time;
    stars.rotation.y = elapsed * .003;
    painting = true;
    try { controls.update(); } finally { painting = false; }
    if (changed) {
      camera.updateMatrixWorld();
      projectMarkers();
      changed = false;
    }
    renderer.render(scene, camera);
    if (!motion.matches) requestPaint();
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
    height = window.innerHeight;
    top = surface?.offsetTop || 0;
    area = surface?.clientHeight || height;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    const mobile = width <= 700;
    // Protect the outermost spiral on ultrawide and landscape displays. The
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
    stars.material.opacity = expanded ? 1 : .65;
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
      object.scale.setScalar(scale * (expanded ? Math.min(width * .21, area * .25) : 62));
      object.material.opacity = expanded ? .75 : .24;
      object.geometry.setDrawRange(0, expanded ? Infinity : 550);
    }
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
  function applyMotion() {
    controls.enableDamping = !motion.matches;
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
    controls.enableDamping = !motion.matches;
    controls.dampingFactor = .09;
    controls.rotateSpeed = .38;
    const compact = window.innerWidth <= 700 || navigator.deviceMemory < 4;
    stars = makeStars(own, compact ? 7000 : 18000);
    scene.add(stars);
    for (const [id, cluster] of Object.entries(CLUSTERS)) {
      const object = makeStars(own, compact ? 4400 : 9000, cluster);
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
    listen(motion, 'change', applyMotion);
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
