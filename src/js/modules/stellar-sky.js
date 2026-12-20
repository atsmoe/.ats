import * as THREE from 'three';
import { sampleWorld, worldMotion } from './world-clouds.js';

export const DISTANCE = 64;
const TEMPERATURES = [0x9fc9ff, 0xd3e6ff, 0xf2f5ff, 0xffedcc, 0xffb578];
const TAU = Math.PI * 2;

function sampleCloud(count, world) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const profiles = new Float32Array(count * 3);
  const color = new THREE.Color();
  const random = THREE.MathUtils.seededRandom;
  random(world?.color ?? 541);
  const sample = world && sampleWorld(world, random);

  for (let i = 0; i < count; i++) {
    const k = i * 3;
    const phase = random() * TAU;
    const magnitude = random();
    let size, brightness;
    color.setHex(TEMPERATURES[Math.floor(random() * TEMPERATURES.length)]);

    if (!world) {
      // A volume around the camera, with additional room for dragging. Near
      // stars have larger parallaxes even when they are intrinsically faint.
      const distance = 22 + 211 * random() ** .62;
      positions[k] = (random() - .5) * 3.65 * distance;
      positions[k + 1] = (random() - .5) * 1.7 * distance;
      positions[k + 2] = DISTANCE - distance;
      size = 1.15 + 2.5 * magnitude ** 4 + 11 * magnitude ** 55;
      brightness = .17 + .7 * magnitude ** 2;
    } else {
      const intensity = sample(positions, k, color);
      // Negative diameters denote soft, diffuse samples of luminous gas.
      const gas = random() < .17;
      size = gas ? -(10 + random() * 25) : 1.25 + 2.75 * magnitude ** 5 + 5 * magnitude ** 90;
      brightness = (gas ? .017 + .052 * magnitude : .18 + .57 * magnitude) * intensity;
    }

    color.multiplyScalar(brightness).toArray(colors, k);
    profiles[k] = size;
    profiles[k + 1] = phase;
    profiles[k + 2] = .75 + random() * 2.5;
  }
  return { positions, colors, profiles };
}

// One draw per cloud. Positions stay on the GPU and a shared clock drives the
// camera path, individual motions, and independent stellar scintillation.
export function createStars(own, clock, count, world) {
  const { positions, colors, profiles } = sampleCloud(count, world);
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('tint', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('profile', new THREE.BufferAttribute(profiles, 3));
  const material = own(new THREE.ShaderMaterial({
    uniforms: {
      time: clock,
      kind: { value: world?.kind ?? 0 },
      scale: { value: 1 },
      exposure: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float time, kind, scale, exposure;
      ${worldMotion}
      attribute vec3 tint, profile;
      varying vec3 light;
      varying float diameter;
      void main() {
        vec3 p = position;
        if (kind == 0.0) {
          // The observer travels on a gently inclined path through the stars.
          p -= vec3(5.4 * sin(.132 * time), 2.7 * sin(.161 * time), 3.0 * sin(.097 * time));
        } else {
          p = moveStars(p, kind, profile.y, time);
        }
        vec4 view = modelViewMatrix * vec4(p, 1.);
        float depth = clamp(65.0 / max(1.0, -view.z), .62, 1.75);
        float twinkle = sin(profile.y + time * profile.z);
        float intensity = profile.x < 0.0 ? 1. : .81 + .27 * twinkle;
        light = tint * exposure * intensity;
        diameter = profile.x;
        gl_PointSize = max(1.0, abs(diameter) * scale * mix(1., depth, .5));
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying vec3 light;
      varying float diameter;
      void main() {
        vec2 xy = 2. * gl_PointCoord - 1.;
        float r2 = dot(xy, xy);
        float strength;
        if (diameter < 0.) {
          strength = exp(-5. * r2);
        } else if (diameter < 4.) {
          strength = 1. - smoothstep(.01, .89, r2);
        } else {
          float crosshair = min(abs(xy.x), abs(xy.y));
          float rays = .32 * exp(-18. * crosshair - 2.2 * r2);
          strength = 1.32 * exp(-23. * r2) + .39 * exp(-5. * r2) + rays;
        }
        gl_FragColor = vec4(light, strength * (1. - smoothstep(.74, 1., r2)));
      }
    `,
  }));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

// Draw drifting dust on the two main currents of nebula.webp. Positions here
// are coordinates on the sky plate, with +y pointing up. An inverse camera
// rotation keeps both streams aligned with the filaments when the view moves.
function createStarTide(own, uniforms, count) {
  const random = THREE.MathUtils.seededRandom;
  random(902);
  const geometry = own(new THREE.BufferGeometry());
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const material = own(new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      uniform float time, aspect, gain, density;
      uniform mat4 look;
      uniform vec2 center, crop;
      varying vec3 light;
      vec2 cubic(vec2 a, vec2 b, vec2 c, vec2 d, float t) {
        float s = 1. - t;
        return a * s*s*s + 3. * b * s*s*t + 3. * c * s*t*t + d * t*t*t;
      }
      vec2 stream(float t, bool gold) {
        if (!gold) {
          return t < .5
            ? cubic(vec2(.43, -.04), vec2(.51, .42), vec2(.63, .14), vec2(.68, .48), t * 2.)
            : cubic(vec2(.68, .48), vec2(.74, .68), vec2(.81, .72), vec2(1.05, .47), t * 2. - 1.);
        }
        if (t < .35) return cubic(vec2(.31, -.05), vec2(.48, .18), vec2(.34, .30), vec2(.529, .48), t / .35);
        if (t < .65) return cubic(vec2(.529, .48), vec2(.593, .56), vec2(.58, .81), vec2(.687, .81), (t - .35) / .30);
        return cubic(vec2(.687, .81), vec2(.80, .78), vec2(.81, .51), vec2(1.04, 1.), (t - .65) / .35);
      }
      void main() {
        bool gold = position.y > .36;
        float speed = .008 + .014 * position.z;
        float t = fract(position.x + time * speed);
        float phase = position.y * 231.;
        vec2 point = stream(t, gold);
        point += vec2(.016 * sin(phase + t * 16.), .054 * cos(phase + t * 19.)) * position.z;
        vec3 ray = vec3(1.08 * (point - center) / vec2(1., aspect), -1.);
        vec3 view = ray * mat3(look);
        gl_Position = vec4(view.xy * vec2(1., aspect) / (.54 * crop), 0., -view.z);
        float pulse = .55 + .45 * sin(phase + time * 1.8);
        float brightness = pow(position.z, 5.);
        gl_PointSize = density * (1.3 + 1.9 * brightness + 5. * pow(brightness, 9.));
        light = gold ? vec3(1., .75, .36) : vec3(.3, .94, 1.);
        light *= gain * (.12 + .78 * brightness) * pulse;
      }
    `,
    fragmentShader: `
      varying vec3 light;
      void main() {
        vec2 p = gl_PointCoord * 2. - 1.;
        gl_FragColor = vec4(light, exp(-4. * dot(p, p)));
      }
    `,
  }));
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = -3;
  return points;
}

// Reuse the responsive image already selected by the browser. Its HTML layer
// remains underneath until decoded and doubles as the non-WebGL sky.
export function createDeepSky(own, image, listen, invalidate, clock, compact) {
  if (!image) return null;
  // Three r136 allocates textures using .width/.height. Both CSS and srcset
  // can give those properties a different size from the decoded pixels.
  const source = new Image();
  const texture = own(new THREE.Texture(source));
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const orientation = new THREE.Euler(0, 0, 0, 'YXZ');
  const uniforms = {
    sky: { value: texture },
    time: clock,
    density: { value: 1 },
    look: { value: new THREE.Matrix4() },
    crop: { value: new THREE.Vector2() },
    center: { value: new THREE.Vector2() },
    aspect: { value: 1 },
    gain: { value: 1 },
  };
  const material = own(new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      uniform mat4 look;
      uniform vec2 crop;
      uniform float aspect;
      varying vec3 direction;
      void main() {
        // Project a fixed astronomical plate through a moving pinhole camera.
        vec2 plane = .54 * position.xy * crop;
        direction = mat3(look) * vec3(plane.x, plane.y / aspect, -1.);
        gl_Position = vec4(position.xy, .99, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D sky;
      uniform vec2 center;
      uniform float aspect, gain;
      varying vec3 direction;
      void main() {
        vec2 uv = center + direction.xy * vec2(1., aspect) / (-1.08 * direction.z);
        gl_FragColor = vec4(texture2D(sky, uv).rgb * gain, 1.);
      }
    `,
  }));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.add(createStarTide(own, uniforms, compact ? 1400 : 3200));
  let ratio = 1;
  function crop() {
    const fit = ratio / uniforms.aspect.value;
    const x = Math.min(fit, 1);
    const y = Math.min(1 / fit, 1);
    uniforms.crop.value.set(x * .89, y * .89);
    uniforms.center.value.set(.5 + (1 - x) * .085, .5 + (1 - y) * .165);
  }
  function ready() {
    if (!source.naturalWidth) return;
    uniforms.aspect.value = source.naturalWidth / source.naturalHeight;
    crop();
    if (mesh.visible) texture.dispose();
    texture.needsUpdate = true;
    mesh.visible = true;
    invalidate();
  }
  function selectSource() {
    if (image.currentSrc && image.currentSrc !== source.src) source.src = image.currentSrc;
  }
  listen(source, 'load', ready);
  listen(image, 'load', selectSource);
  if (image.complete) selectSource();
  return {
    mesh,
    layout(width, height, expanded, density) {
      uniforms.density.value = density;
      ratio = width / height;
      uniforms.gain.value = expanded ? .38 : 1;
      crop();
    },
    update(time, camera) {
      const distance = camera.position.length();
      const yaw = camera.position.x / distance;
      const pitch = camera.position.y / distance;
      orientation.set(.009 * Math.sin(time * .159) - .016 * pitch,
        .024 * Math.sin(time * .162) + .033 * yaw, .006 * Math.sin(time * .091));
      uniforms.look.value.makeRotationFromEuler(orientation);
    },
  };
}
