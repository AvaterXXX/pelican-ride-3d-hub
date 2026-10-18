import * as THREE from 'three';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (b - a === 0 ? 0 : (v - a) / (b - a));
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

export function dampAngle(a, b, lambda, dt) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * (1 - Math.exp(-lambda * dt));
}

export function dampVec3(v, target, lambda, dt) {
  const t = 1 - Math.exp(-lambda * dt);
  v.x += (target.x - v.x) * t;
  v.y += (target.y - v.y) * t;
  v.z += (target.z - v.z) * t;
  return v;
}

export const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  InOutQuint: (t) => (t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2),
  outQuint: (t) => 1 - Math.pow(1 - t, 5),
  outExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** cheap deterministic 2d value noise, range 0..1 */
export function makeNoise2D(seed = 1) {
  const p = new Uint8Array(512);
  const rnd = mulberry32(seed);
  const perm = new Uint8Array(256);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = perm[i];
    perm[i] = perm[j];
    perm[j] = t;
  }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * (3 - 2 * t);
  const grad = (h, x, y) => {
    switch (h & 3) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      default: return -x - y;
    }
  };
  return function (x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = fade(xf), v = fade(yf);
    const aa = p[p[X] + Y], ab = p[p[X] + Y + 1], ba = p[p[X + 1] + Y], bb = p[p[X + 1] + Y + 1];
    const x1 = lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u);
    const x2 = lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u);
    return (lerp(x1, x2, v) + 1) * 0.5;
  };
}

/** tapered box along +Z, centred at origin (flat shaded) */
export function taperedBox(w0, h0, w1, h1, len, flipY = false) {
  const z0 = -len / 2, z1 = len / 2;
  const v = [
    [-w0 / 2, -h0 / 2, z0], [w0 / 2, -h0 / 2, z0], [w0 / 2, h0 / 2, z0], [-w0 / 2, h0 / 2, z0],
    [-w1 / 2, -h1 / 2, z1], [w1 / 2, -h1 / 2, z1], [w1 / 2, h1 / 2, z1], [-w1 / 2, h1 / 2, z1],
  ];
  const faces = [
    [0, 1, 2], [0, 2, 3],       // back
    [5, 4, 7], [5, 7, 6],       // front
    [1, 5, 6], [1, 6, 2],       // right
    [4, 0, 3], [4, 3, 7],       // left
    [3, 2, 6], [3, 6, 7],       // top
    [4, 5, 1], [4, 1, 0],       // bottom
  ];
  const pos = [];
  for (const f of faces) for (const i of f) pos.push(v[i][0], v[i][1], (flipY ? -v[i][2] : v[i][2]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** place a unit-height rod mesh between two points */
export function rod(mesh, a, b, radius) {
  _dir.subVectors(b, a);
  const len = _dir.length() || 1e-4;
  mesh.position.copy(a).addScaledVector(_dir, 0.5);
  _q.setFromUnitVectors(_up, _dir.normalize());
  mesh.quaternion.copy(_q);
  mesh.scale.set(radius, len, radius);
}
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _q = new THREE.Quaternion();

export function cylinderGeom(r = 1, h = 1, seg = 8, rTop = null) {
  return new THREE.CylinderGeometry(rTop == null ? r : rTop, r, h, seg, 1, false);
}

/** two bone IK: returns mid joint position (out) */
export function solveIK2(hip, target, l1, l2, pole, outMid) {
  _ikA.copy(target).sub(hip);
  let d = _ikA.length();
  if (d < 1e-5) { _ikA.set(0, -1, 0); d = 1e-5; }
  _ikA.multiplyScalar(1 / d);
  const dd = clamp(d, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _ikP.copy(pole).addScaledVector(_ikA, -pole.dot(_ikA));
  if (_ikP.lengthSq() < 1e-8) _ikP.set(1, 0, 0).addScaledVector(_ikA, -_ikA.x);
  _ikP.normalize();
  outMid.copy(hip).addScaledVector(_ikA, a).addScaledVector(_ikP, h);
  return outMid;
}
const _ikA = new THREE.Vector3();
const _ikP = new THREE.Vector3();

export function softCircleTexture(size = 64, hardness = 0.0) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(hardness, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Lofted solid from cross-section stations along +Z.
 * station: { z, w, top, bot, e? }
 */
export function buildLoft(stations, seg = 26, eTop = 0.72, eBot = 0.88, caps = true) {
  const S = stations.length;
  const K = seg;
  const pos = [];
  const idx = [];
  for (let i = 0; i < S; i++) {
    const st = stations[i];
    const mid = (st.top + st.bot) * 0.5;
    const hh = (st.top - st.bot) * 0.5;
    const e = st.e ?? 1;
    for (let k = 0; k < K; k++) {
      const a = Math.PI * 0.5 + (k / K) * Math.PI * 2;
      const cx = Math.cos(a), sy = Math.sin(a);
      const ex = sy >= 0 ? eTop : eBot;
      const x = st.w * Math.sign(cx) * Math.pow(Math.abs(cx), ex * e);
      const y = mid + hh * Math.sign(sy) * Math.pow(Math.abs(sy), ex * e);
      pos.push(x, y, st.z);
    }
  }
  for (let i = 0; i < S - 1; i++) {
    for (let k = 0; k < K; k++) {
      const k2 = (k + 1) % K;
      const a = i * K + k, b = i * K + k2, c = (i + 1) * K + k2, d = (i + 1) * K + k;
      idx.push(a, b, c, a, c, d);
    }
  }
  // caps
  if (caps) {
    const capStart = pos.length / 3;
    {
      const st = stations[0];
      pos.push(0, (st.top + st.bot) * 0.5, st.z);
      for (let k = 0; k < K; k++) {
        const k2 = (k + 1) % K;
        idx.push(capStart, k2, k);
      }
    }
    const capEnd = pos.length / 3;
    {
      const st = stations[S - 1];
      pos.push(0, (st.top + st.bot) * 0.5, st.z);
      const base = (S - 1) * K;
      for (let k = 0; k < K; k++) {
        const k2 = (k + 1) % K;
        idx.push(capEnd, base + k, base + k2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** patch a MeshStandardMaterial's fragment colour with a function body string */
export function patchSurface(material, { common = '', colorCode = '', uniforms = {}, vertex = '' }) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWPos;\nvarying vec2 vUv2;\n${vertex ? '' : ''}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;\nvUv2 = uv;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWPos;\nvarying vec2 vUv2;\n${common}`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>\n{\n${colorCode}\n}`
      );
  };
  material.customProgramCacheKey = () => 'patch' + (common.length + colorCode.length + Object.keys(uniforms).length);
  return material;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const m = o.material;
      (Array.isArray(m) ? m : [m]).forEach((mm) => mm.dispose && mm.dispose());
    }
  });
}
