import * as THREE from 'three';
import { mulberry32, smoothstep, clamp, makeNoise2D, damp, dampVec3 } from './util.js';

export const SUN_DIR = new THREE.Vector3(0.36, 0.155, 0.92).normalize();
export const MOON_DIR = new THREE.Vector3(-0.30, 0.68, 0.67).normalize();

export const PALETTE = {
  horizon: new THREE.Color('#ffb877'),
  zenith: new THREE.Color('#1b2b57'),
  sun: new THREE.Color('#fff0d0'),
  sand: new THREE.Color('#c99256'),
  sandDark: new THREE.Color('#8d5f36'),
  rock: new THREE.Color('#7a4a35'),
};

/* ------------------------------------------------------------------ */
/*  Time-of-day looks.  Everything is interpolated, so the slider is  */
/*  a continuous sunset rather than a hard day/night switch.          */
/* ------------------------------------------------------------------ */

const ENV_KEYS = [
  {
    h: 0,
    zenith: '#030714', horizon: '#0a1625', sun: '#8ba7e4', fog: '#07101d',
    hemiSky: '#49668c', hemiGround: '#152230', rim: '#7e9ad4', amb: '#8aa2cc',
    density: 0.0058, sunI: 0.46, hemiI: 0.56, ambI: 0.16, rimI: 0.40,
    exposure: 0.93, night: 1.0, head: 1.0,
  },
  {
    h: 5.0,
    zenith: '#09142c', horizon: '#1d2944', sun: '#8aa4d8', fog: '#0c1422',
    hemiSky: '#4a6284', hemiGround: '#141f2b', rim: '#7b95c9', amb: '#8299c3',
    density: 0.0057, sunI: 0.42, hemiI: 0.52, ambI: 0.15, rimI: 0.36,
    exposure: 0.92, night: 0.92, head: 1.0,
  },
  {
    h: 6.15,
    zenith: '#273554', horizon: '#b86e68', sun: '#ffbb76', fog: '#66505a',
    hemiSky: '#b58a8f', hemiGround: '#5b4035', rim: '#e9a7a0', amb: '#b98b7c',
    density: 0.0057, sunI: 0.55, hemiI: 0.52, ambI: 0.14, rimI: 0.28,
    exposure: 0.92, night: 0.52, head: 1.0,
  },
  {
    h: 7.5,
    zenith: '#3c5a7c', horizon: '#dfb293', sun: '#ffe0b0', fog: '#b99079',
    hemiSky: '#e3c4a3', hemiGround: '#9c6d48', rim: '#d9c5b7', amb: '#d8b088',
    density: 0.0048, sunI: 1.8, hemiI: 0.82, ambI: 0.20, rimI: 0.34,
    exposure: 0.97, night: 0.12, head: 0.55,
  },
  {
    h: 12.2,
    zenith: '#1c5b88', horizon: '#a9c9db', sun: '#fff8ea', fog: '#c3b8aa',
    hemiSky: '#d1e4f2', hemiGround: '#b98b5d', rim: '#d6e8ff', amb: '#e7eff8',
    density: 0.0036, sunI: 2.35, hemiI: 1.02, ambI: 0.23, rimI: 0.42,
    exposure: 0.98, night: 0.0, head: 0.0,
  },
  {
    h: 16.2,
    zenith: '#3a4e71', horizon: '#eab68a', sun: '#ffe6c0', fog: '#c69a75',
    hemiSky: '#e8c4a0', hemiGround: '#a16f44', rim: '#b8c9f0', amb: '#e5bb92',
    density: 0.0044, sunI: 2.75, hemiI: 1.02, ambI: 0.26, rimI: 0.40,
    exposure: 1.02, night: 0.0, head: 0.0,
  },
  {
    h: 17.6,
    zenith: '#1b2b57', horizon: '#ffb877', sun: '#fff0d0', fog: '#e0b184',
    hemiSky: '#ffd9b0', hemiGround: '#c07a3c', rim: '#9fb4ff', amb: '#ffc9a0',
    density: 0.0045, sunI: 3.0, hemiI: 1.15, ambI: 0.28, rimI: 0.38,
    exposure: 1.02, night: 0.0, head: 0.15,
  },
  {
    h: 18.55,
    zenith: '#221d45', horizon: '#ff7755', sun: '#ff9b5e', fog: '#82504a',
    hemiSky: '#ea8e71', hemiGround: '#6e3f33', rim: '#d88491', amb: '#c77963',
    density: 0.0051, sunI: 0.75, hemiI: 0.60, ambI: 0.15, rimI: 0.30,
    exposure: 0.94, night: 0.22, head: 1.0,
  },
  {
    h: 19.5,
    zenith: '#0c1028', horizon: '#47364f', sun: '#b0788c', fog: '#2e2330',
    hemiSky: '#705f7f', hemiGround: '#281f2a', rim: '#7d8fc7', amb: '#908096',
    density: 0.0059, sunI: 0.36, hemiI: 0.48, ambI: 0.13, rimI: 0.32,
    exposure: 0.91, night: 0.62, head: 1.0,
  },
  {
    h: 20.5,
    zenith: '#040817', horizon: '#0d1829', sun: '#87a2dc', fog: '#081221',
    hemiSky: '#466188', hemiGround: '#14202d', rim: '#7a96cf', amb: '#849bc8',
    density: 0.0059, sunI: 0.44, hemiI: 0.54, ambI: 0.15, rimI: 0.38,
    exposure: 0.92, night: 1.0, head: 1.0,
  },
  {
    h: 24,
    zenith: '#030714', horizon: '#0a1625', sun: '#8ba7e4', fog: '#07101d',
    hemiSky: '#49668c', hemiGround: '#152230', rim: '#7e9ad4', amb: '#8aa2cc',
    density: 0.0058, sunI: 0.46, hemiI: 0.56, ambI: 0.16, rimI: 0.40,
    exposure: 0.93, night: 1.0, head: 1.0,
  },
].map((k) => ({
  ...k,
  zenith: new THREE.Color(k.zenith),
  horizon: new THREE.Color(k.horizon),
  sun: new THREE.Color(k.sun),
  fog: new THREE.Color(k.fog),
  hemiSky: new THREE.Color(k.hemiSky),
  hemiGround: new THREE.Color(k.hemiGround),
  rim: new THREE.Color(k.rim),
  amb: new THREE.Color(k.amb),
}));

function sampleEnv(hour) {
  const hh = ((hour % 24) + 24) % 24;
  let a = ENV_KEYS[0], b = ENV_KEYS[ENV_KEYS.length - 1];
  for (let i = 0; i < ENV_KEYS.length - 1; i++) {
    if (hh >= ENV_KEYS[i].h && hh <= ENV_KEYS[i + 1].h) {
      a = ENV_KEYS[i]; b = ENV_KEYS[i + 1]; break;
    }
  }
  const t = clamp((hh - a.h) / Math.max(b.h - a.h, 1e-4), 0, 1);
  const mix = (ka, kb) => new THREE.Color().copy(a[ka]).lerp(b[kb], t);
  const num = (key) => a[key] + (b[key] - a[key]) * t;
  return {
    hour: hh,
    zenith: mix('zenith', 'zenith'),
    horizon: mix('horizon', 'horizon'),
    sun: mix('sun', 'sun'),
    fog: mix('fog', 'fog'),
    hemiSky: mix('hemiSky', 'hemiSky'),
    hemiGround: mix('hemiGround', 'hemiGround'),
    rim: mix('rim', 'rim'),
    amb: mix('amb', 'amb'),
    density: num('density'),
    sunI: num('sunI'),
    hemiI: num('hemiI'),
    ambI: num('ambI'),
    rimI: num('rimI'),
    exposure: num('exposure'),
    night: num('night'),
    head: num('head'),
  };
}

function sunDirection(hour) {
  // Sunrise 06:30, sunset 18:10 — low golden-hour light at the default 17:24.
  // The negative cosine terms put the sun behind/right at golden hour, which
  // is the hero lighting direction from the original art direction.
  const phase = clamp((hour - 6.5) / 11.66, 0, 1);
  const ang = phase * Math.PI;
  const cosAlt = Math.cos(ang);
  return new THREE.Vector3(-0.36 * cosAlt, Math.sin(ang), -0.92 * cosAlt).normalize();
}

export function formatTime(hour) {
  const hh = ((hour % 24) + 24) % 24;
  const h = Math.floor(hh);
  const m = Math.floor((hh - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function terrainHeight(x, z) {
  let h = 0;
  h += 7.0 * Math.sin(x * 0.0031 + 1.3) * Math.cos(z * 0.0027 - 0.4);
  h += 2.4 * Math.sin(x * 0.0091 - 2.1) * Math.cos(z * 0.0083 + 1.7);
  h += 1.1 * Math.sin(x * 0.021 + 0.6) * Math.cos(z * 0.019 - 2.2);
  h += 4.0 * Math.sin((x * 0.7 + z * 0.7) * 0.0016 + 0.9);
  h += 2.0 * Math.cos((x * -0.5 + z * 0.86) * 0.0042 - 1.1);
  const d = Math.abs(x);
  const flat = smoothstep(9, 90, d);
  return h * flat - 0.35;
}

const GLSL_HEIGHT = /* glsl */ `
float terrainHeight(vec2 p) {
  float h = 0.0;
  h += 7.0 * sin(p.x * 0.0031 + 1.3) * cos(p.y * 0.0027 - 0.4);
  h += 2.4 * sin(p.x * 0.0091 - 2.1) * cos(p.y * 0.0083 + 1.7);
  h += 1.1 * sin(p.x * 0.021 + 0.6) * cos(p.y * 0.019 - 2.2);
  h += 4.0 * sin((p.x * 0.7 + p.y * 0.7) * 0.0016 + 0.9);
  h += 2.0 * cos((p.x * -0.5 + p.y * 0.86) * 0.0042 - 1.1);
  float d = abs(p.x);
  float flatten = smoothstep(9.0, 90.0, d);
  return h * flatten - 0.35;
}
`;

/* ---------------------------------------------------------------- sky */

export function createSky() {
  const uniforms = {
    uSunDir: { value: SUN_DIR.clone() },
    uMoonDir: { value: MOON_DIR.clone() },
    uHorizon: { value: PALETTE.horizon.clone() },
    uZenith: { value: PALETTE.zenith.clone() },
    uSunColor: { value: PALETTE.sun.clone() },
    uTime: { value: 0 },
    uFlash: { value: 0 },
    uNight: { value: 0 },
    uSunUp: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uSunDir, uMoonDir, uHorizon, uZenith, uSunColor;
      uniform float uTime, uFlash, uNight, uSunUp;
      varying vec3 vDir;

      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), u.x),
                   mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
      }
      float fbm(vec2 p){
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 6; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
        return v;
      }

      float starLayer(vec3 dir, float scale, float threshold) {
        float az = atan(dir.z, dir.x);
        float el = asin(clamp(dir.y, -1.0, 1.0));
        vec2 uv = vec2(az * 31.0, el * 46.0) * scale;
        vec2 cell = floor(uv);
        vec2 f = fract(uv) - 0.5;
        float h = hash(cell + 3.7);
        float h2 = hash(cell + 19.1);
        float present = step(threshold, h);
        float d = length(f + vec2(h2 - 0.5, h - 0.5) * 0.20);
        float twinkle = 0.65 + 0.35 * sin(uTime * (0.8 + h2 * 2.4) + h * 41.0);
        return present * smoothstep(0.060, 0.005, d) * twinkle;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float y = clamp(dir.y, -0.2, 1.0);
        float h = pow(1.0 - max(y, 0.0), 3.2);

        vec3 col = mix(uZenith, uHorizon, h);
        // warm horizon glow toward the sun
        float sunDot = dot(dir, normalize(uSunDir));
        float glow = pow(clamp(sunDot, 0.0, 1.0), 6.0);
        col += uSunColor * glow * 0.55 * uSunUp;
        col += uSunColor * pow(clamp(sunDot, 0.0, 1.0), 90.0) * 2.4 * uSunUp;
        // sun disc
        float disc = smoothstep(0.9994, 0.9998, sunDot) * uSunUp;
        col += uSunColor * disc * 12.0;

        // stars and a translucent Milky Way band
        if (uNight > 0.01 && dir.y > 0.0) {
          float horizonFade = smoothstep(0.0, 0.12, dir.y);
          float milky = exp(-pow((dir.y - 0.34) / 0.22, 2.0));
          float mwNoise = fbm(vec2(atan(dir.z, dir.x) * 2.7, dir.y * 5.0) + 8.0);
          col += vec3(0.20, 0.26, 0.46) * uNight * horizonFade * milky * (0.12 + mwNoise * 0.42);
          float s1 = starLayer(dir, 1.0, 0.966);
          float s2 = starLayer(dir + 3.1, 2.37, 0.988);
          float stars = (s1 * 0.72 + s2 * 0.45) * horizonFade;
          col += vec3(0.80, 0.88, 1.0) * stars * uNight * 1.15;
        }

        // moon: cool disc and soft halo
        float moonDot = dot(dir, normalize(uMoonDir));
        float moonDisc = smoothstep(0.9995, 0.99985, moonDot);
        col += vec3(0.82, 0.90, 1.0) * moonDisc * uNight * 4.2;
        col += vec3(0.34, 0.46, 0.78) * pow(clamp(moonDot, 0.0, 1.0), 180.0) * uNight * 1.1;

        // clouds: thin streaky stratus lit from below
        if (dir.y > 0.005) {
          // project onto a dome, not a flat plane (avoids precision blowups)
          vec2 uv = dir.xz / (dir.y + 0.12);
          uv = uv * 0.42 + vec2(uTime * 0.0045, uTime * 0.0018);
          float c = fbm(uv * 1.25);
          float c2 = fbm(uv * 3.1 + 11.0);
          float cloud = smoothstep(0.54, 0.88, c * 0.78 + c2 * 0.30);
          cloud *= smoothstep(0.0, 0.20, dir.y) * (1.0 - smoothstep(0.55, 0.95, dir.y) * 0.55);
          float lit = pow(clamp(sunDot, 0.0, 1.0), 3.0);
          vec3 cloudDay = mix(vec3(0.36, 0.30, 0.36), uSunColor * 1.30, 0.38 + lit * 0.62);
          vec3 cloudNight = vec3(0.035, 0.052, 0.088);
          vec3 cloudCol = mix(cloudDay, cloudNight, uNight * 0.90);
          col = mix(col, cloudCol, cloud * 0.80);
        }

        // ground haze below horizon; a faint amber city-glare line at night
        col = mix(col, uHorizon * 0.72, smoothstep(0.02, -0.12, dir.y));
        float cityBand = exp(-pow((dir.y + 0.008) / 0.018, 2.0));
        col += vec3(0.38, 0.20, 0.10) * cityBand * uNight * 0.22;
        col += uFlash * 0.6;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(6000, 48, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  return { mesh, uniforms };
}

/* ------------------------------------------------------------ terrain */

export function createTerrain() {
  const size = 2600;
  const seg = 260;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0.0,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = { value: SUN_DIR.clone() };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWPos;
         varying float vHeight;
         uniform vec3 uSunDir;
         ${GLSL_HEIGHT}`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 wp0 = position.xz + vec2(modelMatrix[3].x, modelMatrix[3].z);
         float hEps = 1.4;
         float hL = terrainHeight(wp0 - vec2(hEps, 0.0));
         float hR = terrainHeight(wp0 + vec2(hEps, 0.0));
         float hD = terrainHeight(wp0 - vec2(0.0, hEps));
         float hU = terrainHeight(wp0 + vec2(0.0, hEps));
         vec3 objectNormal = normalize(vec3(hL - hR, 2.0 * hEps, hD - hU));`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position.x, terrainHeight(position.xz + vec2(modelMatrix[3].x, modelMatrix[3].z)), position.z);
         vWPos = vec3(position.x, 0.0, position.z) + vec3(modelMatrix[3].x, 0.0, modelMatrix[3].z);
         vWPos.y = transformed.y;
         vHeight = transformed.y;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWPos;
         varying float vHeight;
         float dHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
         float dNoise(vec2 p){
           vec2 i = floor(p), f = fract(p);
           vec2 u = f*f*(3.0-2.0*f);
           return mix(mix(dHash(i), dHash(i+vec2(1,0)), u.x),
                      mix(dHash(i+vec2(0,1)), dHash(i+vec2(1,1)), u.x), u.y);
         }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float n = dNoise(vWPos.xz * 0.09) * 0.6 + dNoise(vWPos.xz * 0.31) * 0.3 + dNoise(vWPos.xz * 0.9) * 0.1;
          vec3 sandA = vec3(0.66, 0.44, 0.24);
          vec3 sandB = vec3(0.82, 0.60, 0.36);
          vec3 sandC = vec3(0.50, 0.33, 0.20);
          vec3 base = mix(sandA, sandB, smoothstep(0.25, 0.85, n));
          base = mix(base, sandC, smoothstep(0.72, 1.0, dNoise(vWPos.xz * 0.035)) * 0.65);
          // darker damp sand near the road shoulder
          float nearRoad = 1.0 - smoothstep(6.0, 26.0, abs(vWPos.x));
          base = mix(base, base * 0.72, nearRoad * 0.55);
          // gravelly speckle
          float sp = step(0.86, dNoise(vWPos.xz * 3.1));
          base = mix(base, base * 0.72, sp * 0.4);
          diffuseColor.rgb = base;
        }`
      );
  };
  mat.customProgramCacheKey = () => 'terrain';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

/* --------------------------------------------------------------- road */

export function createRoad() {
  const length = 2600;
  const width = 20;
  const geo = new THREE.PlaneGeometry(width, length, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.05 });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uZOffset = { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWPos = vec3(transformed.x, 0.0, transformed.z + modelMatrix[3].z);`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWPos;
        float rHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float rNoise(vec2 p){
          vec2 i = floor(p), f = fract(p);
          vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(rHash(i), rHash(i+vec2(1,0)), u.x),
                     mix(rHash(i+vec2(0,1)), rHash(i+vec2(1,1)), u.x), u.y);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float x = vWPos.x, z = vWPos.z;
          vec3 asphalt = vec3(0.178, 0.170, 0.163);
          float grain = rNoise(vec2(x, z) * 3.5) * 0.35 + rNoise(vec2(x, z) * 0.7) * 0.4;
          asphalt *= 0.86 + grain * 0.42;
          float tracks = exp(-pow((abs(x) - 2.0) / 1.2, 2.0)) + exp(-pow((abs(x) - 4.8) / 1.2, 2.0));
          asphalt *= 1.0 + tracks * 0.10;

          // dashed centre line, solid edge lines
          float dash = step(0.52, fract(z * 0.055));
          float centre = 1.0 - smoothstep(0.09, 0.17, abs(x));
          float tick = dash * centre;
          float edge = 1.0 - smoothstep(0.09, 0.17, abs(abs(x) - 7.6));
          float lineMask = clamp(tick + edge, 0.0, 1.0);
          float wear = smoothstep(0.16, 0.62, rNoise(vec2(x, z) * 1.7));
          vec3 paint = vec3(0.82, 0.78, 0.60) * (0.55 + 0.45 * wear);
          vec3 col = mix(asphalt, paint, lineMask * (0.35 + 0.65 * wear));

          float shoulder = smoothstep(8.2, 10.0, abs(x));
          col = mix(col, vec3(0.44, 0.31, 0.20), shoulder);
          diffuseColor.rgb = col;
        }`
      );
  };
  mat.customProgramCacheKey = () => 'road2';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.02;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

/* ------------------------------------------------------- rock forms */

function deformGeo(geo, seed, amount = 0.35, freq = 0.8) {
  const p = geo.attributes.position;
  const noise = makeNoise2D(seed);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise(v.x * freq + seed * 0.13, v.z * freq + v.y * freq * 0.7);
    const n2 = noise(v.x * freq * 3.1, v.z * freq * 2.7 + 5.0);
    v.multiplyScalar(1 + (n - 0.5) * amount + (n2 - 0.5) * amount * 0.4);
    v.y += (n2 - 0.5) * amount * 0.6;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function makeRockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  deformGeo(g, seed, 0.55, 1.1);
  g.scale(1, 0.72, 1);
  return g;
}

export function makeMesaGeo(seed) {
  // A butte: vertical strata walls, wide flat top, chunky silhouette.
  const geo = new THREE.CylinderGeometry(0.62, 1.0, 1, 11, 6, false);
  const p = geo.attributes.position;
  const noise = makeNoise2D(seed * 7 + 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const ang = Math.atan2(v.z, v.x);
    // terraced bands, strongest in the middle of the wall
    const terraced = Math.sin(v.y * 22.0 + seed) * 0.05 + Math.sin(v.y * 9.0) * 0.03;
    const n = noise(Math.cos(ang) * 1.8 + seed, Math.sin(ang) * 1.8 + v.y * 2.5);
    // never let the wall pinch inward past 0.8 or blow out past 1.2
    const r = clamp(1 + (n - 0.5) * 0.24 + terraced, 0.78, 1.18);
    v.x *= r;
    v.z *= r;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/* --------------------------------------------------- prop field band */

export class PropBand {
  /**
   * Props are scattered in a band on either side of the road so they never
   * block the chase cameras. `inner` is the minimum |x|.
   */
  constructor({ count, geo, material, inner, outer, spacing, scaleRange, minZ, recycleDist, yOffset = 0, ground = true, castShadow = false, flatScaleY = 1 }) {
    this.instances = [];
    this.mesh = new THREE.InstancedMesh(geo, material, count);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = castShadow;
    this.mesh.receiveShadow = true;
    this.ground = ground;
    this.yOffset = yOffset;
    this.recycleDist = recycleDist;
    this.inner = inner;
    this.outer = outer;
    this.spacing = spacing;
    this.scaleRange = scaleRange;
    this.minZ = minZ;
    this.flatScaleY = flatScaleY;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._e = new THREE.Euler();
    const rnd = mulberry32(count * 31 + 7);
    for (let i = 0; i < count; i++) this.instances.push(this._make(rnd, minZ + rnd() * spacing));
    this.update(0);
  }

  _make(rnd, z) {
    const side = rnd() > 0.5 ? 1 : -1;
    const x = side * (this.inner + Math.pow(rnd(), 1.6) * (this.outer - this.inner));
    return {
      x, z, side,
      s: this.scaleRange[0] + rnd() * (this.scaleRange[1] - this.scaleRange[0]),
      r: rnd() * Math.PI * 2,
      tilt: (rnd() - 0.5) * 0.16,
    };
  }

  update(camZ) {
    const { instances, spacing, recycleDist } = this;
    for (let i = 0; i < instances.length; i++) {
      const it = instances[i];
      if (it.z < camZ - recycleDist) {
        it.z += spacing;
        it.x = it.side * (this.inner + Math.pow(Math.random(), 1.6) * (this.outer - this.inner));
        it.s = this.scaleRange[0] + Math.random() * (this.scaleRange[1] - this.scaleRange[0]);
        it.r = Math.random() * Math.PI * 2;
        it.tilt = (Math.random() - 0.5) * 0.16;
      }
      this._p.set(it.x, this.yOffset, it.z);
      if (this.ground) this._p.y += terrainHeight(it.x, it.z);
      this._e.set(it.tilt, it.r, it.tilt * 0.6);
      this._q.setFromEuler(this._e);
      this._s.set(it.s, it.s * this.flatScaleY, it.s);
      this._m.compose(this._p, this._q, this._s);
      this.mesh.setMatrixAt(i, this._m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// module-local rng for recycling (call site above passes it through)
let _rndLocal = mulberry32(2024);
const mulberryLocal = {
  next() { return _rndLocal(); },
  valueOf() { return _rndLocal(); },
};

/* --------------------------------------------------------------- dust */

export function createDust(count = 900) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const life = new Float32Array(count);
  const vel = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(life, 1));
  const rnd = mulberry32(99);
  for (let i = 0; i < count; i++) life[i] = rnd();
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uSize: { value: 46 },
      uColor: { value: new THREE.Color('#dfc19a') },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
    },
    vertexShader: /* glsl */ `
      attribute float aAlpha;
      varying float vA;
      uniform float uSize, uPixelRatio;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio * aAlpha / max(-mv.z, 1.0);
        vA = aAlpha;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vA;
      uniform vec3 uColor;
      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float m = smoothstep(0.5, 0.05, length(d));
        gl_FragColor = vec4(uColor, m * vA * 0.5);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, geo, pos, life, vel, count, rnd };
}

/* --------------------------------------------------------------- sun */

export function createLighting(scene) {
  const sun = new THREE.DirectionalLight(0xffd9a8, 3.0);
  sun.position.copy(SUN_DIR).multiplyScalar(220);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70;
  sc.near = 1; sc.far = 900;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.35;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight(0xffd9b0, 0xc07a3c, 1.15);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight(0x9fb4ff, 0.38);
  rim.position.set(-SUN_DIR.x * 200, 90, -SUN_DIR.z * 200);
  scene.add(rim);

  const ambient = new THREE.AmbientLight(0xffc9a0, 0.28);
  scene.add(ambient);

  // Soft night fill, aimed from the camera hemisphere. Moon+hemi alone leaves
  // the white bird almost silhouetted; this keeps the hero readable at night.
  const fill = new THREE.DirectionalLight(0x9db8e8, 0);
  scene.add(fill);
  scene.add(fill.target);

  return { sun, hemi, rim, ambient, fill };
}

export function createWorld(scene) {
  const sky = createSky();
  scene.add(sky.mesh);

  const terrain = createTerrain();
  scene.add(terrain);

  const road = createRoad();
  scene.add(road);

  const lighting = createLighting(scene);

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a5334, roughness: 0.92, metalness: 0.02, flatShading: true });
  const mesaMat = new THREE.MeshStandardMaterial({ color: 0x8b4f33, roughness: 0.95, metalness: 0.0, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x5c5a35, roughness: 0.9, flatShading: true });

  const rockCandidates = [];
  for (let i = 0; i < 6; i++) rockCandidates.push(makeRockGeo(i + 1));
  const bushGeo = deformGeo(new THREE.IcosahedronGeometry(1, 0), 21, 0.5, 1.6);

  const rocksNear = [];
  for (let i = 0; i < 3; i++) {
    rocksNear.push(new PropBand({
      count: 60,
      geo: rockCandidates[i],
      material: rockMat,
      inner: 24,
      outer: 300,
      spacing: 620,
      minZ: -300,
      recycleDist: 320,
      scaleRange: [0.5, 3.2],
      castShadow: true,
      flatScaleY: 0.75,
    }));
  }
  const bushes = new PropBand({
    count: 110,
    geo: bushGeo,
    material: bushMat,
    inner: 12,
    outer: 180,
    spacing: 700,
    minZ: -300,
    recycleDist: 340,
    scaleRange: [0.3, 1.1],
    flatScaleY: 0.7,
  });

  const mesas = [];
  for (let i = 0; i < 2; i++) {
    mesas.push(new PropBand({
      count: 14,
      geo: makeMesaGeo(i + 5),
      material: mesaMat,
      inner: 420,
      outer: 1500,
      spacing: 2600,
      minZ: -2400,
      recycleDist: 2400,
      scaleRange: [22, 58],
      yOffset: -10,
      flatScaleY: 0.85,
    }));
  }

  const allBands = [...rocksNear, bushes, ...mesas];
  for (const b of allBands) scene.add(b.mesh);

  // Far mountains: a ring of soft silhouettes that tracks the camera. Their
  // colour is a desaturated desert purple-brown; the fog does most of the work
  // so they read as haze rather than geometry.
  const farGeo = new THREE.ConeGeometry(1, 1, 7, 3);
  deformGeo(farGeo, 77, 0.30, 1.0);
  const farMat = new THREE.MeshStandardMaterial({
    color: 0x9c7466, roughness: 1, flatShading: true, fog: true,
  });
  const farMountains = new THREE.Group();
  const rnd = mulberry32(4242);
  for (let i = 0; i < 30; i++) {
    const m = new THREE.Mesh(farGeo, farMat);
    const ang = (i / 30) * Math.PI * 2 + rnd() * 0.09;
    const r = 1900 + rnd() * 900;
    m.position.set(Math.cos(ang) * r, -80, Math.sin(ang) * r);
    const s = 150 + rnd() * 240;
    m.scale.set(s * (0.9 + rnd() * 0.9), s * (0.26 + rnd() * 0.26), s * (0.9 + rnd() * 0.9));
    m.rotation.y = rnd() * Math.PI;
    farMountains.add(m);
  }
  scene.add(farMountains);

  const dust = createDust();
  scene.add(dust.points);

  /* -------------------------------------------------- time of day */
  const envCur = sampleEnv(17.4);
  const envTarget = sampleEnv(17.4);
  const envState = {
    hour: 17.4,
    targetHour: 17.4,
    sunDir: sunDirection(17.4),
    targetSunDir: sunDirection(17.4),
    lightDir: new THREE.Vector3().copy(MOON_DIR),
    lightTarget: new THREE.Vector3(),
    sunUp: 1,
    night: envCur.night,
    head: envCur.head,
    exposure: envCur.exposure,
  };
  const envColors = ['zenith', 'horizon', 'sun', 'fog', 'hemiSky', 'hemiGround', 'rim', 'amb'];
  const envNums = ['density', 'sunI', 'hemiI', 'ambI', 'rimI', 'exposure', 'night', 'head'];
  const _sunShade = new THREE.Color();
  const _rimShade = new THREE.Color();

  function syncEnvironment() {
    const u = sky.uniforms;
    u.uZenith.value.copy(envCur.zenith);
    u.uHorizon.value.copy(envCur.horizon);
    u.uSunColor.value.copy(envCur.sun);
    u.uSunDir.value.copy(envState.sunDir);
    u.uMoonDir.value.copy(MOON_DIR);

    lighting.sun.color.copy(envCur.sun);
    lighting.sun.intensity = envCur.sunI;
    lighting.hemi.color.copy(envCur.hemiSky);
    lighting.hemi.groundColor.copy(envCur.hemiGround);
    lighting.hemi.intensity = envCur.hemiI;
    lighting.rim.color.copy(envCur.rim);
    lighting.rim.intensity = envCur.rimI;
    lighting.ambient.color.copy(envCur.amb);
    lighting.ambient.intensity = envCur.ambI;
    lighting.fill.intensity = envCur.night * 0.62;

    scene.fog.color.copy(envCur.fog);
    scene.fog.density = envCur.density;
    envState.night = envCur.night;
    envState.head = envCur.head;
    envState.exposure = envCur.exposure;

    u.uNight.value = envCur.night;
    u.uSunUp.value = envState.sunUp;
  }

  function setTime(hour) {
    const h = clamp(hour, 0, 24);
    envState.targetHour = h;
    const s = sampleEnv(h);
    for (const k of envColors) envTarget[k].copy(s[k]);
    for (const k of envNums) envTarget[k] = s[k];
    envState.targetSunDir.copy(sunDirection(h));
  }

  function updateEnvironment(dt) {
    const k = 1 - Math.exp(-5.5 * Math.max(dt, 1 / 240));
    for (const key of envColors) envCur[key].lerp(envTarget[key], k);
    for (const key of envNums) envCur[key] += (envTarget[key] - envCur[key]) * k;
    dampVec3(envState.sunDir, envState.targetSunDir, 5.0, dt).normalize();
    const sunUp = smoothstep(-0.035, 0.055, envState.sunDir.y);
    envState.sunUp = sunUp;
    // At night let the key light come from the moon side, so long shadows stay
    // dramatic instead of disappearing with the sun.
    envState.lightTarget.copy(MOON_DIR).lerp(envState.sunDir, smoothstep(-0.02, 0.16, envState.sunDir.y));
    if (envState.lightTarget.lengthSq() < 1e-4) envState.lightTarget.copy(MOON_DIR);
    envState.lightTarget.normalize();
    dampVec3(envState.lightDir, envState.lightTarget, 2.2, dt).normalize();
    envState.hour = envCur.hour = envState.hour + (envState.targetHour - envState.hour) * k;
    syncEnvironment();
  }

  setTime(17.4);
  updateEnvironment(0.5);
  syncEnvironment();

  return {
    sky, terrain, road, lighting, bands: allBands, mesas, farMountains, dust, rockMat,
    env: envState,
    setTime,
    update(dt, playerPos, camera) {
      sky.mesh.position.copy(camera.position);
      sky.uniforms.uTime.value += dt;
      const gx = Math.round(playerPos.x / 20) * 20;
      const gz = Math.round(playerPos.z / 20) * 20;
      terrain.position.set(gx, 0, gz);
      road.position.z = Math.round(playerPos.z / 20) * 20;
      for (const b of allBands) b.update(playerPos.z);
      farMountains.position.set(camera.position.x, -40, camera.position.z);

      updateEnvironment(dt);

      const l = lighting.sun;
      l.position.copy(envState.lightDir).multiplyScalar(220).add(_tmpV.set(playerPos.x, 0, playerPos.z));
      l.target.position.set(playerPos.x, 0, playerPos.z);
      l.target.updateMatrixWorld();
      // The opposing kicker keeps silhouettes legible after dark.
      lighting.rim.position.set(playerPos.x - envState.lightDir.x * 200, 90, playerPos.z - envState.lightDir.z * 200);
      lighting.fill.position.set(camera.position.x + 12, camera.position.y + 20, camera.position.z + 18);
      lighting.fill.target.position.set(playerPos.x, 1.0, playerPos.z);
      lighting.fill.target.updateMatrixWorld();
    },
  };
}
const _tmpV = new THREE.Vector3();
