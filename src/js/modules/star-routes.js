import * as THREE from 'three';

// Closed navigation path. Line and beacons share the same vertices and clock.
// Projecting them with the world centres keeps them attached during orbit/zoom.
export function createRoutes(own, clock, anchors) {
  const steps = 200;
  const count = steps * anchors.length + 1;
  const geometry = own(new THREE.BufferGeometry());
  const path = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const leg = new Float32Array(count);
  for (let i = 0; i < count; i++) leg[i] = i / steps;
  geometry.setAttribute('position', path);
  geometry.setAttribute('leg', new THREE.BufferAttribute(leg, 1));
  const uniforms = {
    time: clock, scale: { value: 1 }, strength: { value: 1 },
  };
  const vertexShader = `
    uniform float time, scale;
    attribute float leg;
    varying float t, beacon, fade;
    void main() {
      t = fract(leg);
      float distanceToStar = min(t, 1. - t);
      float phase = fract(time * .092 + .43 * floor(leg) + .23);
      fade = smoothstep(.08, .24, distanceToStar);
      beacon = smoothstep(.986, 1., 1. - abs(t - phase));
      gl_PointSize = scale * (beacon * 8. + 4.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }
  `;
  const ink = `
    uniform float strength;
    varying float t, beacon, fade;
  `;
  function shader(fragmentShader) {
    return own(new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader: ink + fragmentShader,
      transparent: true, depthTest: false, depthWrite: false,
    }));
  }
  const route = new THREE.Line(geometry, shader(`
    void main() {
      float dashes = step(.65, fract(t * 38.));
      float opacity = strength * (.26 + dashes * .31 + .38 * beacon);
      gl_FragColor = vec4(1., .87, .62, fade * opacity);
    }
  `));
  const lights = new THREE.Points(geometry, shader(`
    void main() {
      float waypoint = 1. - step(.001, abs(fract(t * 4. + .5) - .5));
      if (waypoint + beacon < .01) discard;
      vec2 p = (gl_PointCoord - .5) * 2.;
      float r = length(p);
      float glow = exp(-6. * r) + .66 * (1. - smoothstep(.0, .29, r));
      float core = 1. - smoothstep(.5, .9, r);
      gl_FragColor = vec4(1., .88, .67, fade * max(glow * beacon, core * waypoint));
    }
  `));
  route.add(lights);
  route.frustumCulled = lights.frustumCulled = false;
  return {
    route,
    layout(density, mobile, expanded) {
      uniforms.scale.value = density * (mobile && !expanded ? .63 : 1);
      uniforms.strength.value = mobile && !expanded ? .58 : 1;
      // The three centres form a triangle. Bow the curves away from the interior.
      const [a, b, c] = anchors.map(({ object }) => object.position);
      const winding = Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
      const bow = -winding * (expanded ? .085 : .135);
      const p = new THREE.Vector3();
      for (let i = 0; i < anchors.length; i++) {
        const from = anchors[i].object.position;
        const to = anchors[(i + 1) % anchors.length].object.position;
        for (let j = 0; j <= steps; j++) {
          const t = j / steps;
          p.lerpVectors(from, to, t);
          const offset = 4 * t * (1 - t) * bow;
          path.setXYZ(steps * i + j, p.x - offset * (to.y - from.y), p.y + offset * (to.x - from.x), p.z);
        }
      }
      path.needsUpdate = true;
    },
  };
}
