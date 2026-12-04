// 世界：天空、太阳、海洋、公路、地形、路边景物、时间预设
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep, fbm, mulberry32, hash3 } from './util.js';
import { SEA_LEVEL, ROAD_HALF, GUARD_D, roadX, roadDX, roadY, profile, terrainHeight } from './road.js';

const CHUNK_LEN = 160;
const ROWS = 40;
const DS = [
  -280, -235, -195, -160, -130, -105, -85, -68, -54, -43, -34, -27, -21, -16, -12, -9.9, -8.6,
  8.6, 13, 17, 22, 28, 36, 46, 58, 72, 88, 106, 126, 148, 172, 198, 226, 254, 280,
];
const N_BEHIND = 2;
const N_AHEAD = 18;
const DEG = Math.PI / 180;
const C = (hex) => new THREE.Color(hex);

const NUM = ['sunAz', 'sunEl', 'lightEl', 'lightI', 'hemiI', 'cover', 'fogD', 'exposure', 'bloom', 'stars', 'night', 'env', 'grade', 'flare', 'head', 'streak', 'glowVis', 'vignette'];
const COL = ['light', 'hemiSky', 'hemiGround', 'zenith', 'horizon', 'ground', 'glow', 'disc', 'cloudLit', 'cloudDark', 'fog', 'seaDeep', 'ridgeA', 'ridgeB', 'moonDisc', 'smoke'];
function P(o) {
  const r = {};
  for (const k of NUM) r[k] = o[k];
  for (const k of COL) r[k] = C(o[k]);
  return r;
}

// 四种时间预设
export const TIMES = {
  golden: P({
    sunAz: 24, sunEl: 7, lightEl: 9, lightI: 3.6, hemiI: 0.5, cover: 0.5, fogD: 0.00042, exposure: 1.0, bloom: 0.42, stars: 0, night: 0, env: 0.55, grade: 1.0, flare: 1, head: 0.45, streak: 0.65, glowVis: 1, vignette: 0.55,
    light: '#ffb37a', hemiSky: '#9fb4ff', hemiGround: '#6b4a36', zenith: '#2f4f9e', horizon: '#ff9d5c', ground: '#d99a72', glow: '#ff7a2a', disc: '#ffd9a0', cloudLit: '#ffb48a', cloudDark: '#5b4a6e', fog: '#d99a72', seaDeep: '#0d3142', ridgeA: '#c79a86', ridgeB: '#b07c66', moonDisc: '#000000', smoke: '#ffd9b8',
  }),
  dusk: P({
    sunAz: 30, sunEl: -3.5, lightEl: 7, lightI: 1.1, hemiI: 0.85, cover: 0.47, fogD: 0.0005, exposure: 1.18, bloom: 0.85, stars: 0.4, night: 0, env: 0.6, grade: 1.15, flare: 0.25, head: 1, streak: 1.3, glowVis: 0.9, vignette: 0.7,
    light: '#ff8f7a', hemiSky: '#6f7fd6', hemiGround: '#3a2b44', zenith: '#0d1838', horizon: '#b8527a', ground: '#5a3f66', glow: '#ff5a3c', disc: '#ffb080', cloudLit: '#d0708c', cloudDark: '#1a1f3d', fog: '#5a3f66', seaDeep: '#071a2e', ridgeA: '#4b3560', ridgeB: '#33254a', moonDisc: '#000000', smoke: '#c9b6d6',
  }),
  night: P({
    sunAz: -35, sunEl: 38, lightEl: 38, lightI: 1.25, hemiI: 0.55, cover: 0.52, fogD: 0.00045, exposure: 1.3, bloom: 1.0, stars: 1, night: 1, env: 0.5, grade: 0.9, flare: 0.35, head: 1, streak: 1.5, glowVis: 0, vignette: 0.8,
    light: '#a9c4ff', hemiSky: '#2a3c6e', hemiGround: '#0a0c14', zenith: '#02040c', horizon: '#0c1a33', ground: '#0a1426', glow: '#6f8fd0', disc: '#000000', cloudLit: '#3b4a72', cloudDark: '#05070f', fog: '#0a1426', seaDeep: '#030a14', ridgeA: '#0b1528', ridgeB: '#070e1c', moonDisc: '#dfe8ff', smoke: '#8fa3c8',
  }),
  noon: P({
    sunAz: 40, sunEl: 58, lightEl: 58, lightI: 4.2, hemiI: 0.9, cover: 0.55, fogD: 0.00028, exposure: 0.92, bloom: 0.35, stars: 0, night: 0, env: 0.7, grade: 0.6, flare: 0.5, head: 0, streak: 0.5, glowVis: 0.45, vignette: 0.4,
    light: '#fff4e0', hemiSky: '#bcd8ff', hemiGround: '#8a7a5c', zenith: '#1a63c7', horizon: '#b9dcf5', ground: '#bcd6ea', glow: '#fff2d0', disc: '#fffbe8', cloudLit: '#ffffff', cloudDark: '#aab6c8', fog: '#bcd6ea', seaDeep: '#0a4f7a', ridgeA: '#9fb9d2', ridgeB: '#86a3c0', moonDisc: '#000000', smoke: '#ffffff',
  }),
};
function clonePreset(p) {
  const r = {};
  for (const k of NUM) r[k] = p[k];
  for (const k of COL) r[k] = p[k].clone();
  return r;
}
function blendPreset(out, a, b, t) {
  for (const k of NUM) out[k] = lerp(a[k], b[k], t);
  for (const k of COL) out[k].copy(a[k]).lerp(b[k], t);
}

// ---------------------------------------------------------------- 着色器
const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uSunDir, uMoonDir, uZenith, uHorizon, uGround, uGlow, uDisc, uMoonDisc, uCloudLit, uCloudDark;
uniform float uCover, uTime, uStars, uSunVis, uDiscVis, uMoonVis, uDiscK;
varying vec3 vDir;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }
void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  float up = max(h, 0.0);
  float t = pow(1.0 - up, 4.0);
  vec3 col = mix(uZenith, uHorizon, t);
  float sd = max(dot(dir, uSunDir), 0.0);
  float band = exp(-up * 9.0);
  col += uGlow * (pow(sd, 6.0) * 0.55 + pow(sd, 40.0) * 0.9) * (0.35 + 0.65 * band) * uSunVis;
  col += uGlow * pow(sd, 3.0) * band * 0.35 * uSunVis;
  float disc = smoothstep(0.99955, 0.99975, sd);
  col += uDisc * disc * 13.0 * uDiscVis * uDiscK;
  float md = max(dot(dir, uMoonDir), 0.0);
  col += uMoonDisc * (smoothstep(0.99965, 0.9998, md) * 5.0 + pow(md, 300.0) * 0.3 + pow(md, 20.0) * 0.05) * uMoonVis * uDiscK;
  if (h > -0.02) {
    vec2 uv = dir.xz / (up + 0.14);
    uv = uv * 0.55 + vec2(uTime * 0.006, uTime * 0.002);
    float n = fbm(uv * 1.3);
    float n2 = fbm(uv * 3.1 + 11.7);
    float c = smoothstep(uCover, uCover + 0.28, n * 0.72 + n2 * 0.28);
    float lit = pow(sd, 2.5) * uSunVis + pow(md, 6.0) * uMoonVis * 0.6;
    vec3 cc = mix(uCloudDark, uCloudLit, clamp(n2 * 1.1 - 0.2 + lit * 1.2, 0.0, 1.0));
    cc += uGlow * pow(sd, 10.0) * 1.6 * uSunVis;
    float fade = smoothstep(0.0, 0.16, h);
    col = mix(col, cc, c * fade * 0.9);
  }
  if (uStars > 0.001 && h > 0.0) {
    vec3 p = dir * 220.0;
    vec3 ip = floor(p);
    float hs = hash31(ip);
    vec3 fp = fract(p) - 0.5;
    float star = step(0.9935, hs) * smoothstep(0.42, 0.05, length(fp));
    float tw = 0.65 + 0.35 * sin(uTime * 2.5 + hs * 300.0);
    col += vec3(0.85, 0.92, 1.0) * star * tw * uStars * 3.0 * smoothstep(0.02, 0.3, h);
  }
  col = mix(col, uGround, smoothstep(0.0, -0.12, h));
  gl_FragColor = vec4(col, 1.0);
}`;

const OCEAN_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const OCEAN_FRAG = /* glsl */ `
uniform float uTime, uFogDensity, uSunVis, uMoonVis, uDiscVis;
uniform vec3 uSunDir, uMoonDir, uZenith, uHorizon, uGlow, uDisc, uMoonDisc, uDeep, uFog;
varying vec3 vWorld;
// 按屏幕空间相位变化率衰减：远处掠射角下波纹小于一个像素时抹平，避免摩尔纹与闪烁
vec2 wave(vec2 p, vec2 d, float f, float sp, float a) {
  float ph = dot(d, p) * f + uTime * sp;
  float k = clamp(1.0 - fwidth(ph) * 0.5, 0.0, 1.0);
  return d * (a * f * cos(ph)) * k;
}
void main() {
  vec3 V = cameraPosition - vWorld;
  float dist = length(V);
  V /= dist;
  vec2 p = vWorld.xz;
  float fade = 1.0 / (1.0 + dist * 0.0012);
  vec2 g = vec2(0.0);
  g += wave(p, vec2(0.944, 0.330), 0.09, 0.9, 0.55);
  g += wave(p, vec2(-0.371, 0.928), 0.17, 1.2, 0.28);
  g += wave(p, vec2(0.707, -0.707), 0.41, 1.9, 0.10);
  g += wave(p, vec2(-0.949, -0.316), 0.93, 2.6, 0.045) * fade;
  g += wave(p, vec2(0.196, 0.981), 2.3, 3.4, 0.016) * fade;
  g += wave(p, vec2(0.981, -0.196), 5.1, 4.6, 0.006) * fade * fade;
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
  float ndv = max(dot(N, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  float rt = pow(1.0 - max(R.y, 0.0), 4.0);
  vec3 sky = mix(uZenith, uHorizon, rt);
  float sd = max(dot(R, uSunDir), 0.0);
  sky += uGlow * (pow(sd, 6.0) * 0.55 + pow(sd, 40.0) * 0.9) * uSunVis;
  float md = max(dot(R, uMoonDir), 0.0);
  vec3 col = mix(uDeep, sky, fres);
  col += uDisc * (pow(sd, 900.0) * 5.0 + pow(sd, 180.0) * 0.4) * uSunVis * uDiscVis;
  col += uMoonDisc * (pow(md, 700.0) * 1.6 + pow(md, 120.0) * 0.15) * uMoonVis;
  float f = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFog, f);
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------- 贴图
function makeRoadTexture(renderer) {
  const W = 512, H = 1024;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#2c2c2f';
  g.fillRect(0, 0, W, H);
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const rnd = mulberry32(7);
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 24;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const X = (dd) => ((dd + ROAD_HALF) / (2 * ROAD_HALF)) * W;
  const lw = (m) => (m / (2 * ROAD_HALF)) * W;
  g.globalAlpha = 0.16;
  g.fillStyle = '#000';
  for (const lane of [1.9, 5.7, -1.9, -5.7]) for (const o of [-0.85, 0.85]) g.fillRect(X(lane + o) - 9, 0, 18, H);
  g.globalAlpha = 1;
  g.fillStyle = 'rgba(130,120,104,0.2)';
  g.fillRect(0, 0, X(-7.6), H);
  g.fillRect(X(7.6), 0, W - X(7.6), H);
  g.fillStyle = '#e8e4d8';
  g.fillRect(X(-7.75) - lw(0.15) / 2, 0, lw(0.15), H);
  g.fillRect(X(7.75) - lw(0.15) / 2, 0, lw(0.15), H);
  g.fillStyle = '#e2b33a';
  g.fillRect(X(-0.18) - lw(0.12) / 2, 0, lw(0.12), H);
  g.fillRect(X(0.18) - lw(0.12) / 2, 0, lw(0.12), H);
  g.fillStyle = '#e8e4d8';
  for (const lane of [3.8, -3.8]) g.fillRect(X(lane) - lw(0.14) / 2, 0, lw(0.14), H * 0.25);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

function makeDetailTexture() {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d');
  const img = g.createImageData(S, S);
  const rnd = mulberry32(99);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      // 可平铺噪声：叠加周期性正弦 + 随机颗粒
      const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2;
      const n = 0.5 + 0.18 * Math.sin(a * 3 + Math.sin(b * 2) * 1.7) + 0.14 * Math.sin(b * 5 + Math.cos(a * 4) * 1.3) + 0.1 * Math.sin(a * 11 + b * 7);
      const v = clamp(205 + n * 46 + (rnd() - 0.5) * 34, 0, 255);
      const i = (y * S + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeBillboardTextures() {
  const list = [];
  const FONT = '"Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
  const mk = (draw) => {
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 512;
    const g = cv.getContext('2d');
    draw(g, 1024, 512);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const icon = (g, x, y, s, col) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.fillStyle = col;
    g.beginPath();
    g.arc(0, 0, 30, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(18, -14);
    g.lineTo(122, 6);
    g.lineTo(20, 12);
    g.closePath();
    g.fill();
    g.fillStyle = '#f2a03d';
    g.beginPath();
    g.moveTo(20, 12);
    g.lineTo(120, 8);
    g.quadraticCurveTo(60, 62, 22, 26);
    g.closePath();
    g.fill();
    g.fillStyle = '#111';
    g.beginPath();
    g.arc(8, -8, 5, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  // 1. 电影海报
  list.push(
    mk((g, W, H) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#1b1140');
      gr.addColorStop(0.55, '#c2412d');
      gr.addColorStop(1, '#ffb347');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffe9b0';
      g.beginPath();
      g.arc(W * 0.5, H * 0.8, 150, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#150a2a';
      g.fillRect(0, H * 0.82, W, H * 0.18);
      g.textAlign = 'center';
      g.fillStyle = '#fff';
      g.font = `900 140px ${FONT}`;
      g.fillText('鹈鹕：公路之王', W / 2, 180);
      g.font = '700 42px Georgia,serif';
      g.fillStyle = '#ffe9b0';
      g.fillText('PELICAN  ·  KING OF THE ROAD', W / 2, 250);
      icon(g, W * 0.5, H * 0.6, 1.0, '#fff');
      g.font = `700 50px ${FONT}`;
      g.fillStyle = '#fff';
      g.fillText('今年夏天 · 蹬出传奇', W / 2, 480);
    })
  );
  // 2. 防晒霜广告
  list.push(
    mk((g, W, H) => {
      const gr = g.createLinearGradient(0, 0, W, H);
      gr.addColorStop(0, '#0aa5c9');
      gr.addColorStop(1, '#0b4f9e');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffd23f';
      g.beginPath();
      g.arc(W * 0.84, H * 0.3, 90, 0, Math.PI * 2);
      g.fill();
      g.textAlign = 'left';
      g.fillStyle = '#fff';
      g.font = `900 110px ${FONT}`;
      g.fillText('鹈鹕牌防晒霜', 60, 170);
      g.font = '900 84px Georgia,serif';
      g.fillStyle = '#ffd23f';
      g.fillText('SPF 5000', 60, 280);
      g.font = `700 50px ${FONT}`;
      g.fillStyle = '#e9fbff';
      g.fillText('防晒，也防鱼。', 60, 380);
      icon(g, W * 0.8, H * 0.72, 1.3, '#fff');
    })
  );
  // 3. 航空公司广告
  list.push(
    mk((g, W, H) => {
      g.fillStyle = '#f4efe2';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#c8342b';
      g.fillRect(0, 0, W, 90);
      g.fillRect(0, H - 90, W, 90);
      g.textAlign = 'center';
      g.fillStyle = '#c8342b';
      g.font = '900 120px Georgia,serif';
      g.fillText('PELICAN AIR', W / 2, 250);
      g.fillStyle = '#222';
      g.font = `700 60px ${FONT}`;
      g.fillText('头等舱，就是没有舱', W / 2, 350);
      icon(g, 130, 260, 1.0, '#222');
    })
  );
  return list;
}

// ---------------------------------------------------------------- 几何体
function setVertexColor(geo, fn) {
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const c = fn(p.getX(i), p.getY(i), p.getZ(i), i);
    col[i * 3] = c[0];
    col[i * 3 + 1] = c[1];
    col[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

function buildPalmGeometry() {
  const parts = [];
  const H = 7.2;
  const trunk = new THREE.CylinderGeometry(0.1, 0.19, H, 7, 8, true);
  trunk.translate(0, H / 2, 0);
  const tp = trunk.attributes.position;
  const tc = new Float32Array(tp.count * 3);
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    const t = y / H;
    tp.setX(i, tp.getX(i) + 1.1 * t * t);
    const band = 0.75 + 0.25 * Math.sin(y * 9.0);
    tc[i * 3] = 0.2 * band;
    tc[i * 3 + 1] = 0.13 * band;
    tc[i * 3 + 2] = 0.08 * band;
  }
  trunk.setAttribute('color', new THREE.BufferAttribute(tc, 3));
  parts.push(trunk);
  const N = 11;
  for (let f = 0; f < N; f++) {
    const az = (f / N) * Math.PI * 2 + (f % 2) * 0.3;
    const e0 = 0.15 + (f % 3) * 0.28;
    const L = 3.0 + (f % 2) * 0.5;
    const droop = 1.25 + (f % 3) * 0.15;
    const segs = 6;
    const g = new THREE.PlaneGeometry(1, 1, 2, segs);
    const p = g.attributes.position;
    const cc = new Float32Array(p.count * 3);
    const rArr = [], yArr = [];
    let r = 0, y = 0;
    for (let j = 0; j <= segs; j++) {
      rArr.push(r);
      yArr.push(y);
      const e = e0 - droop * (j / segs);
      r += Math.cos(e) * (L / segs);
      y += Math.sin(e) * (L / segs);
    }
    const ca = Math.cos(az), sa = Math.sin(az);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2;
      const v = 0.5 - p.getY(i);
      const j = Math.round(v * segs);
      const w = (Math.sin(Math.PI * Math.pow(v, 0.6)) * 0.55 + 0.06) * 0.5;
      const lx = u * w;
      const ly = yArr[j] - Math.abs(u) * w * 0.5;
      const lz = rArr[j];
      p.setXYZ(i, lx * ca + lz * sa + 1.1, ly + H, -lx * sa + lz * ca);
      const k = v;
      cc[i * 3] = lerp(0.03, 0.11, k);
      cc[i * 3 + 1] = lerp(0.09, 0.14, k);
      cc[i * 3 + 2] = lerp(0.02, 0.03, k);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometries(parts);
}

function buildBushGeometry() {
  const parts = [];
  const rnd = mulberry32(5);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.IcosahedronGeometry(0.55 + rnd() * 0.25, 1);
    g.translate((rnd() - 0.5) * 0.8, 0.3 + rnd() * 0.15, (rnd() - 0.5) * 0.8);
    g.scale(1, 0.7, 1);
    parts.push(setVertexColor(g, (x, y) => [0.06 + y * 0.05, 0.1 + y * 0.08, 0.03]));
  }
  return mergeGeometries(parts);
}

function buildRockGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.72 + hash3(x, y, z) * 0.56;
    p.setXYZ(i, x * k, y * k * 0.85, z * k);
  }
  g.computeVertexNormals();
  return setVertexColor(g, () => [1, 1, 1]);
}

function buildPoleGeometry() {
  const pole = new THREE.CylinderGeometry(0.1, 0.13, 8, 6);
  pole.translate(0, 4, 0);
  const arm = new THREE.BoxGeometry(1.9, 0.1, 0.1);
  arm.translate(0, 7.35, 0);
  const g = mergeGeometries([pole, arm]);
  return setVertexColor(g, () => [0.09, 0.06, 0.045]);
}

function buildRidge(radius, hBase, hAmp, seed, segs = 200) {
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const cx = Math.sin(a), cz = -Math.cos(a);
    const ocean = smoothstep(0.2, 0.9, -cx);
    const n = fbm(cx * 3.1 + seed, cz * 3.1 - seed, 5) * 0.5 + 0.5;
    const h = hBase + hAmp * Math.pow(n, 1.6) * (1 - ocean * 0.88);
    pos.set([cx * radius, -80, cz * radius, cx * radius, h, cz * radius], i * 6);
    if (i < segs) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- 地形着色
const PAL = {
  gravel: C('#6f675d'), sand: C('#b8946a'), grass: C('#8a8446'), grassDry: C('#b39a55'), rock: C('#8a6248'), rockDark: C('#5d4436'), mount: C('#a07a62'),
  cliffA: C('#a8754f'), cliffB: C('#7a5238'), beach: C('#e3cfa4'), wet: C('#8f7a5c'), sea: C('#3f6b6b'), foam: C('#f4f1e6'),
};
const _c = new THREE.Color();
function terrainColor(d, y, ry, ny, wx, wz, out, o) {
  const n = fbm(wx * 0.035, wz * 0.035, 3) * 0.5 + 0.5;
  const n2 = fbm(wx * 0.11 + 9.1, wz * 0.11 - 3.3, 2) * 0.5 + 0.5;
  if (d >= 0) {
    const t = d - ROAD_HALF;
    if (t < 5.2) {
      _c.copy(PAL.gravel).multiplyScalar(0.85 + n2 * 0.3);
    } else {
      const u = t - 4.4;
      _c.copy(PAL.sand).lerp(PAL.grass, smoothstep(2, 26, u + n * 14));
      _c.lerp(PAL.grassDry, n2 * 0.6);
      _c.lerp(PAL.rock, smoothstep(0.9, 0.72, ny));
      _c.lerp(PAL.mount, smoothstep(40, 120, y - ry) * 0.8);
      _c.multiplyScalar(0.82 + n2 * 0.36);
    }
  } else {
    const a = -d - ROAD_HALF;
    if (a < 1.6) {
      _c.copy(PAL.gravel).multiplyScalar(0.85 + n2 * 0.3);
    } else {
      const h = y - SEA_LEVEL;
      const band = 0.5 + 0.5 * Math.sin(h * 1.1 + n * 6.0);
      _c.copy(PAL.cliffA).lerp(PAL.cliffB, band * 0.8);
      _c.lerp(PAL.rockDark, smoothstep(0.88, 0.6, ny) * 0.5);
      _c.lerp(PAL.beach, smoothstep(5.2, 2.6, h));
      _c.lerp(PAL.wet, smoothstep(1.3, 0.2, h));
      _c.lerp(PAL.foam, smoothstep(0.35, 0.0, Math.abs(h - 0.05)) * 0.8);
      _c.lerp(PAL.sea, smoothstep(0.0, -2.5, h));
      _c.multiplyScalar(0.85 + n2 * 0.3);
    }
  }
  out[o] = _c.r;
  out[o + 1] = _c.g;
  out[o + 2] = _c.b;
}

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _e = new THREE.Euler(), _col = new THREE.Color();
function setInst(mesh, idx, x, y, z, yaw, sx, sy, sz, tiltX = 0, tiltZ = 0) {
  _e.set(tiltX, yaw, tiltZ, 'YXZ');
  _q.setFromEuler(_e);
  _s.set(sx, sy, sz);
  _v.set(x, y, z);
  _m4.compose(_v, _q, _s);
  mesh.setMatrixAt(idx, _m4);
}

// ---------------------------------------------------------------- 区块
const N_PALM = 8, N_BUSH = 26, N_ROCK = 14, N_STACK = 4, N_POLE = 4;
class Chunk {
  constructor(w) {
    this.w = w;
    this.index = null;
    this.group = new THREE.Group();
    const nR = ROWS + 1, nC = DS.length;
    // 地形
    const tg = new THREE.BufferGeometry();
    this.tPos = new Float32Array(nR * nC * 3);
    this.tNor = new Float32Array(nR * nC * 3);
    this.tCol = new Float32Array(nR * nC * 3);
    this.tUv = new Float32Array(nR * nC * 2);
    tg.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3));
    tg.setAttribute('normal', new THREE.BufferAttribute(this.tNor, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(this.tCol, 3));
    tg.setAttribute('uv', new THREE.BufferAttribute(this.tUv, 2));
    const idx = new Uint16Array(ROWS * (nC - 1) * 6);
    let q = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < nC - 1; c++) {
        const a = r * nC + c, b = a + 1, cc = a + nC, dd = cc + 1;
        idx[q++] = a; idx[q++] = b; idx[q++] = cc;
        idx[q++] = b; idx[q++] = dd; idx[q++] = cc;
      }
    }
    tg.setIndex(new THREE.BufferAttribute(idx, 1));
    this.terrain = new THREE.Mesh(tg, w.terrainMat);
    this.terrain.receiveShadow = true;
    this.group.add(this.terrain);
    // 路面
    const rg = new THREE.BufferGeometry();
    this.rPos = new Float32Array(nR * 2 * 3);
    this.rNor = new Float32Array(nR * 2 * 3);
    this.rUv = new Float32Array(nR * 2 * 2);
    rg.setAttribute('position', new THREE.BufferAttribute(this.rPos, 3));
    rg.setAttribute('normal', new THREE.BufferAttribute(this.rNor, 3));
    rg.setAttribute('uv', new THREE.BufferAttribute(this.rUv, 2));
    const ridx = new Uint16Array(ROWS * 6);
    q = 0;
    for (let r = 0; r < ROWS; r++) {
      const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
      ridx[q++] = a; ridx[q++] = b; ridx[q++] = c;
      ridx[q++] = b; ridx[q++] = d; ridx[q++] = c;
    }
    rg.setIndex(new THREE.BufferAttribute(ridx, 1));
    this.road = new THREE.Mesh(rg, w.roadMat);
    this.road.receiveShadow = true;
    this.group.add(this.road);
    // 护栏（两条横带）
    const gg = new THREE.BufferGeometry();
    this.gPos = new Float32Array(nR * 4 * 3);
    this.gNor = new Float32Array(nR * 4 * 3);
    gg.setAttribute('position', new THREE.BufferAttribute(this.gPos, 3));
    gg.setAttribute('normal', new THREE.BufferAttribute(this.gNor, 3));
    const gidx = new Uint16Array(ROWS * 2 * 6);
    q = 0;
    for (let s = 0; s < 2; s++) {
      for (let r = 0; r < ROWS; r++) {
        const a = r * 4 + s * 2, b = a + 1, c = a + 4, d = a + 5;
        gidx[q++] = a; gidx[q++] = b; gidx[q++] = c;
        gidx[q++] = b; gidx[q++] = d; gidx[q++] = c;
      }
    }
    gg.setIndex(new THREE.BufferAttribute(gidx, 1));
    this.rail = new THREE.Mesh(gg, w.railMat);
    this.rail.castShadow = true;
    this.group.add(this.rail);
    this.posts = new THREE.InstancedMesh(w.postGeo, w.postMat, ROWS);
    this.posts.castShadow = true;
    this.group.add(this.posts);
    // 实例化景物
    this.palms = new THREE.InstancedMesh(w.palmGeo, w.palmMat, N_PALM);
    this.palms.castShadow = true;
    this.bushes = new THREE.InstancedMesh(w.bushGeo, w.bushMat, N_BUSH);
    this.bushes.castShadow = true;
    this.rocks = new THREE.InstancedMesh(w.rockGeo, w.rockMat, N_ROCK + N_STACK);
    this.rocks.castShadow = true;
    this.rocks.receiveShadow = true;
    this.poles = new THREE.InstancedMesh(w.poleGeo, w.poleMat, N_POLE);
    this.poles.castShadow = true;
    this.group.add(this.palms, this.bushes, this.rocks, this.poles);
    // 电线
    const wg = new THREE.BufferGeometry();
    this.wPos = new Float32Array((N_POLE + 1) * 3 * 6 * 2 * 3);
    wg.setAttribute('position', new THREE.BufferAttribute(this.wPos, 3));
    this.wires = new THREE.LineSegments(wg, w.wireMat);
    this.wires.frustumCulled = false;
    this.group.add(this.wires);
    // 广告牌
    this.billboard = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(0.3, 6.5, 0.3);
    for (const sx of [-3.2, 3.2]) {
      const m = new THREE.Mesh(postGeo, w.bbPostMat);
      m.position.set(sx, 3.25, -0.2);
      m.castShadow = true;
      this.billboard.add(m);
    }
    this.bbPanel = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.8, 0.25), w.bbMats);
    this.bbPanel.position.set(0, 6.6, 0);
    this.bbPanel.castShadow = true;
    this.billboard.add(this.bbPanel);
    this.group.add(this.billboard);
    w.scene.add(this.group);
  }

  build(i) {
    this.index = i;
    const z0 = i * CHUNK_LEN;
    const ox = roadX(z0 - CHUNK_LEN / 2), oy = roadY(z0 - CHUNK_LEN / 2), oz = z0 - CHUNK_LEN / 2;
    this.group.position.set(ox, oy, oz);
    const w = this.w;
    const nR = ROWS + 1, nC = DS.length;
    const pos = this.tPos, nor = this.tNor, col = this.tCol, uv = this.tUv;
    let p = 0, pu = 0;
    const step = CHUNK_LEN / ROWS;
    for (let r = 0; r < nR; r++) {
      const z = z0 - r * step;
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      const ch = inv, sh = dx * inv;
      for (let c = 0; c < nC; c++) {
        const d = DS[c];
        const wx = rx + d * ch, wz = z + d * sh;
        const wy = profile(d, wx, wz, ry);
        pos[p] = wx - ox;
        pos[p + 1] = wy - oy;
        pos[p + 2] = wz - oz;
        const e = 0.8;
        const hx = terrainHeight(wx + e, wz) - terrainHeight(wx - e, wz);
        const hz = terrainHeight(wx, wz + e) - terrainHeight(wx, wz - e);
        const il = 1 / Math.hypot(hx, 2 * e, hz);
        nor[p] = -hx * il;
        nor[p + 1] = 2 * e * il;
        nor[p + 2] = -hz * il;
        terrainColor(d, wy, ry, 2 * e * il, wx, wz, col, p);
        uv[pu++] = d / 7;
        uv[pu++] = z / 7;
        p += 3;
      }
    }
    const tg = this.terrain.geometry;
    tg.attributes.position.needsUpdate = true;
    tg.attributes.normal.needsUpdate = true;
    tg.attributes.color.needsUpdate = true;
    tg.attributes.uv.needsUpdate = true;
    tg.computeBoundingSphere();
    // 路面
    const rp = this.rPos, rn = this.rNor, ru = this.rUv;
    p = 0;
    pu = 0;
    for (let r = 0; r < nR; r++) {
      const z = z0 - r * step;
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      for (let s = 0; s < 2; s++) {
        const d = s === 0 ? -ROAD_HALF : ROAD_HALF;
        rp[p] = rx + d * inv - ox;
        rp[p + 1] = ry - oy;
        rp[p + 2] = z + d * dx * inv - oz;
        rn[p] = 0;
        rn[p + 1] = 1;
        rn[p + 2] = 0;
        ru[pu++] = s;
        ru[pu++] = z / 12;
        p += 3;
      }
    }
    const rg = this.road.geometry;
    rg.attributes.position.needsUpdate = true;
    rg.attributes.uv.needsUpdate = true;
    rg.computeBoundingSphere();
    // 护栏
    const gp = this.gPos, gn = this.gNor;
    p = 0;
    const railD = GUARD_D;
    for (let r = 0; r < nR; r++) {
      const z = z0 - r * step;
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      const x = rx + railD * inv - ox, zz = z + railD * dx * inv - oz;
      for (const hh of [0.34, 0.54, 0.6, 0.8]) {
        gp[p] = x;
        gp[p + 1] = ry - oy + hh;
        gp[p + 2] = zz;
        gn[p] = inv;
        gn[p + 1] = 0;
        gn[p + 2] = dx * inv;
        p += 3;
      }
      if (r < ROWS) setInst(this.posts, r, x, ry - oy + 0.43, zz, -Math.atan(dx), 1, 1, 1);
    }
    const gg = this.rail.geometry;
    gg.attributes.position.needsUpdate = true;
    gg.attributes.normal.needsUpdate = true;
    gg.computeBoundingSphere();
    this.posts.instanceMatrix.needsUpdate = true;
    this.posts.computeBoundingSphere();
    // 景物
    const rnd = mulberry32(i * 7919 + 13);
    const hasBB = ((i % 3) + 3) % 3 === 0;
    for (let k = 0; k < N_PALM; k++) {
      let z = z0 - rnd() * CHUNK_LEN, d = 16 + Math.pow(rnd(), 1.5) * 60;
      if (hasBB && Math.abs(z - (z0 - 80)) < 9 && d < 30) d = 31 + rnd() * 20;
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      const x = rx + d * inv, zz = z + d * dx * inv;
      const s = 0.8 + rnd() * 0.5;
      setInst(this.palms, k, x - ox, profile(d, x, zz, ry) - 0.25 - oy, zz - oz, rnd() * Math.PI * 2, s, s * (0.9 + rnd() * 0.25), s, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12);
    }
    for (let k = 0; k < N_BUSH; k++) {
      const z = z0 - rnd() * CHUNK_LEN, d = 15 + Math.pow(rnd(), 1.3) * 140;
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      const x = rx + d * inv, zz = z + d * dx * inv;
      const s = 0.7 + rnd() * 1.3;
      setInst(this.bushes, k, x - ox, profile(d, x, zz, ry) - 0.1 - oy, zz - oz, rnd() * 6.28, s, s * (0.7 + rnd() * 0.5), s);
    }
    for (let k = 0; k < N_ROCK + N_STACK; k++) {
      const sea = k >= N_ROCK;
      const z = z0 - rnd() * CHUNK_LEN;
      const d = sea ? -(80 + rnd() * 110) : 14 + Math.pow(rnd(), 1.2) * 200;
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      const x = rx + d * inv, zz = z + d * dx * inv;
      let y, sx, sy, sz;
      if (sea) {
        sx = 5 + rnd() * 7;
        sy = 9 + rnd() * 20;
        sz = 5 + rnd() * 7;
        y = SEA_LEVEL - 3;
      } else {
        const s = 0.4 + Math.pow(rnd(), 2) * 2.2 * (1 + d / 150);
        sx = s * (0.8 + rnd() * 0.5);
        sy = s * (0.6 + rnd() * 0.6);
        sz = s * (0.8 + rnd() * 0.5);
        y = profile(d, x, zz, ry) + sy * 0.25;
      }
      setInst(this.rocks, k, x - ox, y - oy, zz - oz, rnd() * 6.28, sx, sy, sz, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4);
      _col.setHSL(0.055 + rnd() * 0.035, 0.22 + rnd() * 0.16, 0.2 + rnd() * 0.14);
      this.rocks.setColorAt(k, _col);
    }
    for (const m of [this.palms, this.bushes, this.rocks]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    this.rocks.instanceColor.needsUpdate = true;
    // 电线杆与电线
    const wp = this.wPos;
    let wpI = 0;
    const poleD = 12.4;
    const poleTop = (z, off, out) => {
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      out[0] = rx + (poleD + off) * inv - ox;
      out[1] = ry + 7.42 - oy;
      out[2] = z + (poleD + off) * dx * inv - oz;
    };
    const A = [0, 0, 0], B = [0, 0, 0];
    for (let k = 0; k < N_POLE; k++) {
      const z = z0 - (20 + 40 * k);
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      setInst(this.poles, k, rx + poleD * inv - ox, profile(poleD, rx + poleD * inv, z, ry) - 0.3 - oy, z - oz, -Math.atan(dx), 1, 1, 1);
    }
    for (let k = 0; k <= N_POLE; k++) {
      const za = z0 - (20 + 40 * k), zb = za - 40;
      for (const off of [-0.85, 0, 0.85]) {
        poleTop(za, off, A);
        poleTop(zb, off, B);
        for (let s = 0; s < 6; s++) {
          const t0 = s / 6, t1 = (s + 1) / 6;
          const sag0 = 0.55 * 4 * t0 * (1 - t0), sag1 = 0.55 * 4 * t1 * (1 - t1);
          wp[wpI++] = lerp(A[0], B[0], t0);
          wp[wpI++] = lerp(A[1], B[1], t0) - sag0;
          wp[wpI++] = lerp(A[2], B[2], t0);
          wp[wpI++] = lerp(A[0], B[0], t1);
          wp[wpI++] = lerp(A[1], B[1], t1) - sag1;
          wp[wpI++] = lerp(A[2], B[2], t1);
        }
      }
    }
    this.wires.geometry.attributes.position.needsUpdate = true;
    this.poles.instanceMatrix.needsUpdate = true;
    this.poles.computeBoundingSphere();
    // 广告牌
    this.billboard.visible = hasBB;
    if (hasBB) {
      const z = z0 - 80, d = 21;
      const rx = roadX(z), ry = roadY(z), dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
      const x = rx + d * inv, zz = z + d * dx * inv;
      this.billboard.position.set(x - ox, profile(d, x, zz, ry) - 0.3 - oy, zz - oz);
      this.billboard.rotation.y = -Math.atan(dx) - 0.3;
      const tex = w.bbTextures[((i / 3) % 3 + 3) % 3];
      w.bbMats[4].map = tex;
      w.bbMats[4].emissiveMap = tex;
    }
  }
}

// ---------------------------------------------------------------- 世界
export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.time = 0;
    this.cur = clonePreset(TIMES.golden);
    this.from = clonePreset(TIMES.golden);
    this.to = TIMES.golden;
    this.k = 1;
    this.timeName = 'golden';
    this.envTimer = 0;
    this.sunDir = new THREE.Vector3();
    this.lightDir = new THREE.Vector3();
    this.chunks = new Map();
    this.pool = [];
    this.focusZ = 1e9;
    this.fadeU = { uFadeStart: { value: 2300 }, uFadeEnd: { value: 2950 } };
    this._buildSky();
    this._buildLights();
    this._buildOcean();
    this._buildMaterials();
    this._buildBackdrop();
    this._buildBirds();
    this.apply();
    this.updateEnv();
  }

  _buildSky() {
    const u = {
      uSunDir: { value: new THREE.Vector3(0, 0.2, -1) }, uMoonDir: { value: new THREE.Vector3(0, 0.2, -1) },
      uZenith: { value: C('#2f4f9e') }, uHorizon: { value: C('#ff9d5c') }, uGround: { value: C('#d99a72') }, uGlow: { value: C('#ff7a2a') },
      uDisc: { value: C('#ffd9a0') }, uMoonDisc: { value: C('#000000') }, uCloudLit: { value: C('#ffb48a') }, uCloudDark: { value: C('#5b4a6e') },
      uCover: { value: 0.5 }, uTime: { value: 0 }, uStars: { value: 0 }, uSunVis: { value: 1 }, uDiscVis: { value: 1 }, uMoonVis: { value: 0 }, uDiscK: { value: 1 },
    };
    this.skyMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), this.skyMat);
    this.sky.renderOrder = -1000;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  _buildLights() {
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 20; sc.far = 620;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
    this.scene.add(this.hemi);
    this.scene.fog = new THREE.FogExp2(0xd99a72, 0.00042);
  }

  _buildOcean() {
    const u = {
      uTime: { value: 0 }, uFogDensity: { value: 0.0004 }, uSunVis: { value: 1 }, uMoonVis: { value: 0 }, uDiscVis: { value: 1 },
      uSunDir: { value: new THREE.Vector3() }, uMoonDir: { value: new THREE.Vector3() },
      uZenith: { value: C('#2f4f9e') }, uHorizon: { value: C('#ff9d5c') }, uGlow: { value: C('#ff7a2a') }, uDisc: { value: C('#ffd9a0') },
      uMoonDisc: { value: C('#000000') }, uDeep: { value: C('#0d3142') }, uFog: { value: C('#d99a72') },
    };
    this.oceanMat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: OCEAN_VERT, fragmentShader: OCEAN_FRAG, fog: false });
    const geo = new THREE.PlaneGeometry(14000, 14000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.ocean = new THREE.Mesh(geo, this.oceanMat);
    this.ocean.frustumCulled = false;
    this.scene.add(this.ocean);
  }

  _buildMaterials() {
    const fadeU = this.fadeU;
    const inject = (shader) => {
      shader.uniforms.uFadeStart = fadeU.uFadeStart;
      shader.uniforms.uFadeEnd = fadeU.uFadeEnd;
      shader.fragmentShader = 'uniform float uFadeStart;\nuniform float uFadeEnd;\n' + shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(uFadeStart, uFadeEnd, vFogDepth));
        #endif`
      );
    };
    this.terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: makeDetailTexture(), roughness: 1, metalness: 0, envMapIntensity: 0.35 });
    this.terrainMat.onBeforeCompile = inject;
    this.roadMat = new THREE.MeshStandardMaterial({ map: makeRoadTexture(this.renderer), roughness: 0.62, metalness: 0.0, envMapIntensity: 0.8 });
    this.roadMat.onBeforeCompile = inject;
    this.railMat = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: 0.45, metalness: 0.7, side: THREE.DoubleSide });
    this.postGeo = new THREE.BoxGeometry(0.09, 0.86, 0.12);
    this.postMat = new THREE.MeshStandardMaterial({ color: 0x8d9094, roughness: 0.5, metalness: 0.6 });
    this.palmGeo = buildPalmGeometry();
    this.palmMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.4 });
    this.bushGeo = buildBushGeometry();
    this.bushMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, envMapIntensity: 0.3 });
    this.rockGeo = buildRockGeometry();
    this.rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, envMapIntensity: 0.3 });
    this.poleGeo = buildPoleGeometry();
    this.poleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    this.wireMat = new THREE.LineBasicMaterial({ color: 0x1a1410, transparent: true, opacity: 0.65 });
    this.bbTextures = makeBillboardTextures();
    const side = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.8 });
    const front = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.3, map: this.bbTextures[0], emissiveMap: this.bbTextures[0] });
    this.bbMats = [side, side, side, side, front, side];
    this.bbPostMat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.9 });
  }

  _buildBackdrop() {
    this.ridge = new THREE.Group();
    this.ridgeA = new THREE.Mesh(buildRidge(8200, 60, 900, 3.3), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, side: THREE.DoubleSide }));
    this.ridgeB = new THREE.Mesh(buildRidge(5600, 20, 520, 9.7), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, side: THREE.DoubleSide }));
    this.ridgeA.renderOrder = -900;
    this.ridgeB.renderOrder = -890;
    this.ridge.add(this.ridgeA, this.ridgeB);
    this.scene.add(this.ridge);
  }

  _buildBirds() {
    this.birdGroup = new THREE.Group();
    this.birds = [];
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.1, 1.0, 0, 0.2, 0.3, 0, -0.4]), 3));
    wg.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ color: 0xf2ede4, side: THREE.DoubleSide });
    const bodyGeo = new THREE.SphereGeometry(0.16, 8, 6);
    bodyGeo.scale(1, 0.8, 2.6);
    const rnd = mulberry32(21);
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const l = new THREE.Mesh(wg, mat), r = new THREE.Mesh(wg, mat);
      r.scale.x = -1;
      g.add(l, r, new THREE.Mesh(bodyGeo, mat));
      this.birdGroup.add(g);
      this.birds.push({ g, l, r, a: rnd() * 6.28, rad: 30 + rnd() * 75, h: 20 + rnd() * 40, sp: (0.1 + rnd() * 0.1) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * 6.28 });
    }
    this.scene.add(this.birdGroup);
  }

  updateEnv() {
    if (!this.pmrem) {
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envScene = new THREE.Scene();
      this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), this.skyMat));
    }
    // 环境贴图里不烘焙太阳 / 月亮圆盘：否则车漆、玻璃的反射会被打成一大片白（直射高光由平行光提供）
    const discK = this.skyMat.uniforms.uDiscK;
    discK.value = 0;
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
    discK.value = 1;
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
  }

  setTime(name, instant = false) {
    if (!TIMES[name]) return;
    this.timeName = name;
    this.from = clonePreset(this.cur);
    this.to = TIMES[name];
    this.k = instant ? 1 : 0;
    this.envTimer = 0;
    if (instant) {
      blendPreset(this.cur, this.from, this.to, 1);
      this.apply();
      this.updateEnv();
    }
  }

  apply() {
    const p = this.cur;
    const az = p.sunAz * DEG, el = p.sunEl * DEG;
    this.sunDir.set(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    const lel = p.lightEl * DEG;
    this.lightDir.set(-Math.sin(az) * Math.cos(lel), Math.sin(lel), -Math.cos(az) * Math.cos(lel));
    const discVis = smoothstep(-1.5, 0.5, p.sunEl);
    const u = this.skyMat.uniforms;
    u.uSunDir.value.copy(this.sunDir);
    u.uMoonDir.value.copy(this.sunDir);
    u.uZenith.value.copy(p.zenith);
    u.uHorizon.value.copy(p.horizon);
    u.uGround.value.copy(p.fog);
    u.uGlow.value.copy(p.glow);
    u.uDisc.value.copy(p.disc);
    u.uMoonDisc.value.copy(p.moonDisc);
    u.uCloudLit.value.copy(p.cloudLit);
    u.uCloudDark.value.copy(p.cloudDark);
    u.uCover.value = p.cover;
    u.uStars.value = p.stars;
    u.uSunVis.value = p.glowVis;
    u.uDiscVis.value = discVis;
    u.uMoonVis.value = p.night;
    this.sun.color.copy(p.light);
    this.sun.intensity = p.lightI;
    this.hemi.color.copy(p.hemiSky);
    this.hemi.groundColor.copy(p.hemiGround);
    this.hemi.intensity = p.hemiI;
    this.scene.fog.color.copy(p.fog);
    this.scene.fog.density = p.fogD;
    const o = this.oceanMat.uniforms;
    o.uFogDensity.value = p.fogD;
    o.uSunVis.value = p.glowVis;
    o.uMoonVis.value = p.night;
    o.uDiscVis.value = discVis;
    o.uSunDir.value.copy(this.sunDir);
    o.uMoonDir.value.copy(this.sunDir);
    o.uZenith.value.copy(p.zenith);
    o.uHorizon.value.copy(p.horizon);
    o.uGlow.value.copy(p.glow);
    o.uDisc.value.copy(p.disc);
    o.uMoonDisc.value.copy(p.moonDisc);
    o.uDeep.value.copy(p.seaDeep);
    o.uFog.value.copy(p.fog);
    this.ridgeA.material.color.copy(p.ridgeA);
    this.ridgeB.material.color.copy(p.ridgeB);
    this.scene.environmentIntensity = p.env;
  }

  _ensureChunks(z) {
    const ci = Math.floor(z / CHUNK_LEN);
    const lo = ci - N_AHEAD, hi = ci + N_BEHIND;
    for (const [idx, ch] of this.chunks) {
      if (idx < lo || idx > hi) {
        this.chunks.delete(idx);
        this.pool.push(ch);
      }
    }
    let built = 0;
    for (let idx = hi; idx >= lo; idx--) {
      if (!this.chunks.has(idx)) {
        const ch = this.pool.pop() || new Chunk(this);
        ch.build(idx);
        this.chunks.set(idx, ch);
        if (++built >= 2) break;
      }
    }
    if (built === 0) this.focusZ = z;
  }

  // 立即铺满所有区块（初始化用）
  prime(z) {
    const ci = Math.floor(z / CHUNK_LEN);
    for (let idx = ci + N_BEHIND; idx >= ci - N_AHEAD; idx--) {
      if (!this.chunks.has(idx)) {
        const ch = this.pool.pop() || new Chunk(this);
        ch.build(idx);
        this.chunks.set(idx, ch);
      }
    }
    this.focusZ = z;
  }

  update(dt, focus, cam, focusDir) {
    this.time += dt;
    this.skyMat.uniforms.uTime.value = this.time;
    this.oceanMat.uniforms.uTime.value = this.time;
    if (this.k < 1) {
      this.k = Math.min(1, this.k + dt / 2.6);
      const t = this.k * this.k * (3 - 2 * this.k);
      blendPreset(this.cur, this.from, this.to, t);
      this.apply();
      this.envTimer -= dt;
      if (this.envTimer <= 0 || this.k >= 1) {
        this.envTimer = 0.45;
        this.updateEnv();
      }
    }
    this.sky.position.copy(cam.position);
    this.ridge.position.set(cam.position.x, 0, cam.position.z);
    this.ocean.position.set(cam.position.x, SEA_LEVEL, cam.position.z);
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 300);
    this.sun.target.position.copy(focus);
    this.sun.target.updateMatrixWorld();
    this._ensureChunks(focus.z);
    // 海鸥
    const cx = focus.x + (focusDir ? focusDir.x : 0) * 90, cz = focus.z + (focusDir ? focusDir.z : 0) * 90;
    for (const b of this.birds) {
      b.a += b.sp * dt;
      const x = cx + Math.cos(b.a) * b.rad, z = cz + Math.sin(b.a) * b.rad;
      const y = focus.y + b.h + Math.sin(this.time * 0.6 + b.ph) * 2.5;
      b.g.position.set(x, y, z);
      const vx = -Math.sin(b.a) * b.sp, vz = Math.cos(b.a) * b.sp;
      b.g.rotation.y = Math.atan2(-vx, -vz);
      const f = Math.sin(this.time * 7.5 + b.ph) * 0.55;
      b.l.rotation.z = f;
      b.r.rotation.z = -f;
    }
  }
}
