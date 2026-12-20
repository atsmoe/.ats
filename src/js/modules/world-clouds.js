import * as THREE from 'three';

export const RINGS = 1, RIFT = 2, CRYSTALS = 3;
export const CLUSTERS = {
  arknights: { center: [-12, 2, -8], color: 0xffb453, kind: RINGS, tilt: .94, roll: .36 },
  wh40k: { center: [14, -1, 6], color: 0xff503b, kind: RIFT, tilt: .27, roll: .62 },
  ff14: { center: [0, 6, 4], color: 0x67e3ff, kind: CRYSTALS, tilt: -.15, roll: -.3 },
};

// Each shard is a bipyramid defined by its centre, half-height and inclination.
const SHARDS = [
  [0, .02, .73, 0], [-.45, .12, .38, .37], [.43, -.12, .31, .27],
  [.57, .51, .19, -.18], [-.36, -.6, .2, -.1], [.19, -.73, .12, -.62],
  [-.86, -.14, .14, .44], [.8, -.5, .1, -.44],
];
const TAU = Math.PI * 2;

export function sampleWorld({ kind, color }, random) {
  const tint = new THREE.Color(color);
  const scatter = () => random() + random() + random() - 1.5;
  return (points, k, light) => {
    const loose = random() < .32;
    const spread = loose ? .27 : .044;
    let x, y;
    if (kind === RINGS) {
      // Two broken, gently eccentric debris belts and a fine inner orbit.
      const belt = random();
      const radius = (belt < .52 ? .88 : belt < .87 ? .61 : .34) + spread * scatter();
      const side = random() < .5 ? 0 : Math.PI;
      const a = side + (belt < .52 ? -.34 : .79) + random() * 2.48;
      x = radius * Math.cos(a) + .08 * Math.sin(2 * a);
      y = radius * Math.sin(a);
      light.lerp(tint, random() * .58 + .36);
    } else if (kind === RIFT) {
      // Sample both banks before the same fault line is applied to stars and gas.
      x = (random() + random() - 1) * 1.15;
      const gap = .045 + Math.abs(scatter()) * (loose ? .64 : .14);
      y = (random() < .5 ? -gap : gap) * (1.12 - Math.abs(x) * .72);
      light.lerp(tint, loose ? .88 : .65 + .34 * random());
    } else {
      const a = random() * TAU;
      const radial = (.12 + random() * .82) * (loose ? 1.15 : .85);
      x = radial * Math.cos(a) * .9;
      y = radial * Math.sin(a) * 1.1;
      light.lerp(tint, .68);
    }
    points[k] = x;
    points[k + 1] = y;
    points[k + 2] = (loose ? .32 : .085) * scatter();
    return loose ? .48 : kind === CRYSTALS ? .55 : 1;
  };
}

const faultLine = `
  float fault(float x, float time) {
    return .09 * sin(x * 6. + time * .45) + .045 * sin(x * 15. - time * .74)
         + .021 * sin(x * 36. + time * 1.2) + .009 * cos(x * 78. + time);
  }
`;

export const worldMotion = `
  ${faultLine}
  vec3 moveStars(vec3 p, float kind, float phase, float time) {
    if (kind == ${RINGS}.) {
      float a = time * .105 / (.68 + .48 * length(p)) + .04 * sin(phase + time * .52);
      p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy;
    } else if (kind == ${RIFT}.) {
      p.x += .08 * sin(phase + time * .81);
      p.y += fault(p.x, time) + .026 * sin(phase - time);
    } else {
      p.x += .05 * cos(time * .64 + phase);
      p.y += .13 * sin(time * .52 + phase);
      p.z += .10 * cos(time * .44 + phase);
    }
    return p;
  }
`;

// Warm dust, ionised gas and the blue halo share a grain texture and geometry.
// The noise moves with each structure, independently of the distant starfield.
export function createClouds(own) {
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -1.2, -1.2, 0, 1.2, -1.2, 0, 1.2, 1.2, 0,
    -1.2, -1.2, 0, 1.2, 1.2, 0, -1.2, 1.2, 0,
  ], 3));
  const random = THREE.MathUtils.seededRandom;
  random(315);
  const pixels = Uint8Array.from({ length: 128 * 128 * 4 }, () => random() * 256);
  const grain = own(new THREE.DataTexture(pixels, 128, 128, THREE.RGBAFormat));
  grain.minFilter = grain.magFilter = THREE.LinearFilter;
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.needsUpdate = true;
  const shader = {
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 p;
      void main() {
        p = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float time, kind, exposure;
      uniform sampler2D grain;
      varying vec2 p;
      ${faultLine}
      void main() {
        float r = length(p);
        if (r > 1.18) discard;
        float a = kind == ${RINGS}. ? -.095 * time : 0.;
        vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
        if (kind == ${RIFT}.) q.y -= fault(p.x, time);
        if (kind == ${CRYSTALS}.) q.y -= .06 * sin(.75 * time);
        vec3 n = texture2D(grain, q * .047).rgb * .44
               + texture2D(grain, q * .127).rgb * .28
               + texture2D(grain, q * .38).rgb * .18
               + texture2D(grain, q * .89).rgb * .10 - .5;
        vec3 glow;
        float opacity;
        if (kind == ${RINGS}.) {
          float d = r - .066 * sin(2. * atan(q.y, q.x));
          float band = min(abs(d - .89), abs(d - .61));
          float arc = .5 + .5 * cos(2. * atan(q.y, q.x) - r * 6.);
          float dust = exp(-9. * band) * (.48 + .52 * arc) + .6 * exp(-3.2 * r);
          glow = vec3(1., .62, .27) * (.41 + 1.4 * n.x + dust);
          opacity = dust * (.62 + n.y * 1.6);
        } else if (kind == ${RIFT}.) {
          float d = abs(q.y) + n.y * .092 + .01 * cos(q.x * 134.);
          float flash = exp(-34. * abs(d - .046)) * (.85 + n.x);
          float storm = exp(-4.5 * d) * (1. + 2.4 * n.x);
          glow = vec3(1., .16, .13) * storm + vec3(1., .57, .32) * flash
               + vec3(.35, .08, .54) * (.32 + n.z);
          glow *= smoothstep(.006, .042, d);
          opacity = max(exp(-12. * d), storm * .94);
        } else {
          float d = length(q * vec2(1.35, .88));
          float refraction = abs(sin(q.x * 20. + n.y * .4));
          glow = mix(vec3(.18, .38, 1.), vec3(.0, .95, 1.), .47 + 1.6 * n.x)
               * (1.25 - .48 * refraction + n.z);
          opacity = exp(-2.5 * d) * (1.27 + 2. * n.y);
        }
        float edge = 1. - smoothstep(.55, 1.14, r + n.x * .13);
        gl_FragColor = vec4(glow, edge * clamp(opacity, 0., 1.) * exposure);
      }
    `,
  };
  return ({ time, kind, exposure }) => {
    const surface = own(new THREE.ShaderMaterial({
      ...shader, uniforms: { time, kind, exposure, grain: { value: grain } },
    }));
    const haze = new THREE.Mesh(geometry, surface);
    haze.renderOrder = -2;
    if (kind.value === CRYSTALS) haze.add(createCrystals(own, time, exposure, grain));
    return haze;
  };
}

function createCrystals(own, time, exposure, grain) {
  // Combine eight faceted solids into one draw. Each face has its own normal
  // so the highlights move from facet to facet as a shard turns.
  const vertices = [], centres = [], corners = [];
  for (const [x, y, h, lean] of SHARDS) {
    const point = i => [h * .32 * Math.cos(i * Math.PI / 3), h * .12, h * .32 * Math.sin(i * Math.PI / 3)];
    for (let i = 0; i < 6; i++) {
      const a = point(i), b = point(i + 1);
      vertices.push(0, h, 0, ...b, ...a, 0, -h, 0, ...a, ...b);
      for (let j = 0; j < 2; j++) corners.push(1, 0, 0, 0, 1, 0, 0, 0, 1);
      for (let j = 0; j < 6; j++) centres.push(x, y, lean);
    }
  }
  const geometry = own(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('centre', new THREE.Float32BufferAttribute(centres, 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute(corners, 3));
  geometry.computeVertexNormals();
  const material = own(new THREE.ShaderMaterial({
    uniforms: { time, exposure, grain: { value: grain } },
    transparent: true, depthWrite: false, depthTest: false,
    vertexShader: `
      uniform float time;
      attribute vec3 centre, corner;
      varying vec3 light, edge;
      varying vec2 uvStone;
      void main() {
        edge = corner;
        uvStone = position.xy * vec2(.54, .12) + centre.xy;
        float t = time * .48 + centre.x * 7.;
        float a = centre.z + .09 * sin(t * 1.2);
        mat2 tilt = mat2(cos(a), sin(a), -sin(a), cos(a));
        mat2 spin = mat2(cos(t), sin(t), -sin(t), cos(t));
        vec3 p = position, n = normal;
        p.xz = spin * p.xz;
        n.xz = spin * n.xz;
        p.xy = tilt * p.xy + centre.xy + vec2(0., .07 * sin(t * 1.8));
        n.xy = tilt * n.xy;
        float glint = max(0., dot(normalize(normalMatrix * n), normalize(vec3(.48, .32, 1.))));
        light = mix(vec3(.05, .2, .52), vec3(.18, .72, .94), glint)
              + vec3(.65, .78, .9) * pow(glint, 14.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: `
      uniform float exposure;
      uniform sampler2D grain;
      varying vec3 light, edge;
      varying vec2 uvStone;
      void main() {
        float rim = 1. - smoothstep(0., .045, min(edge.x, min(edge.y, edge.z)));
        vec3 veins = texture2D(grain, uvStone * .38).rgb * .56
                   + texture2D(grain, uvStone * 1.7).rgb * .29
                   + texture2D(grain, uvStone * 4.2).rgb * .15;
        float ice = smoothstep(.49, .85, veins.g);
        vec3 tint = light * (.52 + veins.r * .73) + vec3(.48, .8, 1.) * (.65 * rim + .38 * ice);
        gl_FragColor = vec4(tint, min(.89, exposure * (.43 + .46 * veins.b + .5 * rim)));
      }
    `,
  }));
  const shards = new THREE.Mesh(geometry, material);
  shards.renderOrder = -1;
  return shards;
}
