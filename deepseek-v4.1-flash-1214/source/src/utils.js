import * as THREE from 'three';

/* ------------------------------------------------------------------ *
 *  Math helpers
 * ------------------------------------------------------------------ */
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smootherstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t) => t * t * t;
export const easeOutBack = (t) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
export const dampAngle = (current, target, lambda, dt) => {
  let d = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return current + d * (1 - Math.exp(-lambda * dt));
};
export const mod = (n, m) => ((n % m) + m) % m;
export const fract = (x) => x - Math.floor(x);
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

/** Deterministic pseudo random generator. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ *
 *  Shared geometry helpers
 * ------------------------------------------------------------------ */
export const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 12, 1, false);
export const UNIT_CYL_HI = new THREE.CylinderGeometry(1, 1, 1, 28, 1, false);
export const UNIT_SPHERE = new THREE.SphereGeometry(1, 28, 20);

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();

/**
 * Create a cylinder mesh that spans from a to b using a shared unit cylinder.
 * Very cheap: no new geometry is allocated.
 */
export function makeTube(a, b, radius, material, radialSegments = 0) {
  const geometry = radialSegments > 16 ? UNIT_CYL_HI : UNIT_CYL;
  const mesh = new THREE.Mesh(geometry, material);
  setTube(mesh, a, b, radius);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

export function setTube(mesh, a, b, radius = null) {
  _dir.subVectors(b, a);
  const len = _dir.length() || 0.0001;
  _mid.addVectors(a, b).multiplyScalar(0.5);
  mesh.position.copy(_mid);
  mesh.quaternion.setFromUnitVectors(_up, _dir.multiplyScalar(1 / len));
  if (radius === null) {
    mesh.scale.set(1, len, 1);
  } else if (radius instanceof THREE.Vector3) {
    mesh.scale.set(radius.x, len, radius.z);
  } else {
    mesh.scale.set(radius, len, radius);
  }
  return mesh;
}

/** Mesh from a pre-transformed geometry, with shadow flags. */
export function mesh(geometry, material, { cast = true, receive = false, name = '' } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  if (name) m.name = name;
  return m;
}

export function roundedBox(w, h, d, r, material, opts = {}) {
  // Lazy import of RoundedBoxGeometry to keep module load order simple.
  const geo = new RoundedBoxGeometryCached(w, h, d, r);
  return mesh(geo, material, opts);
}

import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const _roundedCache = new Map();
function RoundedBoxGeometryCached(w, h, d, r) {
  const key = `${w}|${h}|${d}|${r}`;
  let g = _roundedCache.get(key);
  if (!g) {
    const radius = Math.min(r, Math.min(w, h, d) * 0.48);
    g = new RoundedBoxGeometry(w, h, d, 4, radius);
    _roundedCache.set(key, g);
  }
  return g;
}

export function addShadow(obj, cast = true, receive = false) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
  return obj;
}

/** Mark object hierarchy invisible for shadow map / raycasts irrelevant here. */
export function noShadow(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = false;
      child.receiveShadow = false;
    }
  });
  return obj;
}

/* ------------------------------------------------------------------ *
 *  Canvas utilities
 * ------------------------------------------------------------------ */
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function canvasTexture(canvas, { srgb = true, repeat = null, aniso = 8, wrap = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** Draw multi-line tracked text. `letterSpacing` works in modern Chromium. */
export function drawTrackedText(ctx, text, x, y, spacing = 0) {
  if (!spacing) {
    ctx.fillText(text, x, y);
    return;
  }
  const chars = [...text];
  let total = 0;
  for (const ch of chars) total += ctx.measureText(ch).width + spacing;
  total -= spacing;
  let cx = x - total / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prevAlign;
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function hexToRgba(hex, a = 1) {
  const c = new THREE.Color(hex);
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
}

/* ------------------------------------------------------------------ *
 *  Procedural textures — surfaces
 * ------------------------------------------------------------------ */
export function makeAsphaltTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(c.width, c.height);
  const r = rng(1337);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 17 + r() * 22;
    img.data[i] = v * 1.02;
    img.data[i + 1] = v * 1.04;
    img.data[i + 2] = v * 1.15;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // coarse aggregate
  for (let i = 0; i < 2600; i++) {
    const x = r() * 256;
    const y = r() * 512;
    const s = 0.5 + r() * 1.5;
    ctx.fillStyle = r() > 0.5 ? `rgba(170,165,160,${0.05 + r() * 0.12})` : `rgba(0,0,0,${0.1 + r() * 0.2})`;
    ctx.fillRect(x, y, s, s);
  }
  // long tar seams / tyre polish streaks
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = `rgba(${i % 2 ? '0,0,0' : '120,130,150'},${0.08 + r() * 0.1})`;
    ctx.lineWidth = 2 + r() * 7;
    ctx.beginPath();
    const x = 20 + r() * 216;
    ctx.moveTo(x, -10);
    ctx.bezierCurveTo(x + r() * 20 - 10, 160, x + r() * 30 - 15, 340, x + r() * 20 - 10, 522);
    ctx.stroke();
  }
  // a couple of cracks
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    let x = r() * 256;
    let y = r() * 250;
    ctx.moveTo(x, y);
    for (let k = 0; k < 7; k++) {
      x += r() * 30 - 15;
      y += 12 + r() * 20;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return canvasTexture(c);
}

export function makeConcreteTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  const r = rng(4242);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + r() * 32;
    img.data[i] = v + 8;
    img.data[i + 1] = v + 2;
    img.data[i + 2] = v - 8;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(28,26,32,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * 64;
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const p = i * 64 + 2;
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
    ctx.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3);
  }
  return canvasTexture(c);
}

export function makeStoneTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  const r = rng(9090);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 104 + r() * 28;
    img.data[i] = v + 10;
    img.data[i + 1] = v + 1;
    img.data[i + 2] = v - 10;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(30,25,28,0.42)';
  ctx.lineWidth = 2.5;
  for (let y = 0; y <= 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let row = 0; row < 4; row++) {
    const off = (row % 2) * 64;
    for (let x = -64 + off; x <= 256; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, row * 64);
      ctx.lineTo(x, row * 64 + 64);
      ctx.stroke();
    }
  }
  return canvasTexture(c);
}

export function makeBikeLaneTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  const r = rng(777);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = r() * 28;
    img.data[i] = 112 + v;
    img.data[i + 1] = 42 + v * 0.4;
    img.data[i + 2] = 32 + v * 0.3;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvasTexture(c);
}

export function makeWickerTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8a5a2e';
  ctx.fillRect(0, 0, 128, 128);
  const r = rng(11);
  for (let y = 0; y < 128; y += 12) {
    for (let x = -12; x < 128; x += 16) {
      const off = (Math.floor(y / 12) % 2) * 8;
      const g = ctx.createLinearGradient(0, y, 0, y + 10);
      g.addColorStop(0, '#d09a5c');
      g.addColorStop(0.5, '#b87e44');
      g.addColorStop(1, '#7d5229');
      ctx.fillStyle = g;
      roundRect(ctx, x + off, y + 1, 14, 9, 3);
      ctx.fill();
      ctx.fillStyle = `rgba(40,20,8,${0.1 + r() * 0.15})`;
      ctx.fillRect(x + off, y + 8, 14, 2);
    }
  }
  ctx.fillStyle = 'rgba(30,15,5,0.35)';
  for (let x = 0; x < 128; x += 24) ctx.fillRect(x, 0, 2, 128);
  return canvasTexture(c);
}

export function makeTireTreadTexture() {
  const c = makeCanvas(256, 64);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a0b0f';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.075)';
  ctx.lineWidth = 2;
  for (let x = -64; x < 256; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 28, 64);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 28, 0);
    ctx.lineTo(x, 64);
    ctx.stroke();
  }
  return canvasTexture(c, { repeat: [1, 1] });
}

/* ------------------------------------------------------------------ *
 *  Procedural textures — skyline facades
 * ------------------------------------------------------------------ */
const FACADE_KINDS = [
  { body: '#0a1625', trim: '#14283e', winTop: '#3b5f83', winBot: '#0c1927', cols: 10, rows: 24, lit: 0.34, warm: 0.55, seed: 11 },
  { body: '#2a1a17', trim: '#3e2a22', winTop: '#6c523f', winBot: '#1a1312', cols: 9, rows: 20, lit: 0.4, warm: 0.8, seed: 22 },
  { body: '#3b3c43', trim: '#4f5059', winTop: '#2e3d50', winBot: '#111720', cols: 8, rows: 13, lit: 0.37, warm: 0.5, seed: 33 },
  { body: '#10141f', trim: '#1d2433', winTop: '#355070', winBot: '#0a1018', cols: 12, rows: 26, lit: 0.29, warm: 0.3, seed: 44 },
  { body: '#2b2f36', trim: '#3e434d', winTop: '#44607d', winBot: '#0d141d', cols: 7, rows: 10, lit: 0.5, warm: 0.65, seed: 55 },
];

function makeFacade(kind, variant) {
  const W = 256, H = 512;
  const base = makeCanvas(W, H);
  const emit = makeCanvas(W, H);
  const b = base.getContext('2d');
  const e = emit.getContext('2d');
  const k = FACADE_KINDS[kind % FACADE_KINDS.length];
  const r = rng(k.seed * 97 + variant * 31 + 5);
  b.fillStyle = k.body;
  b.fillRect(0, 0, W, H);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);

  const padX = 8, padY = 8;
  const gx = (W - padX * 2) / k.cols;
  const gy = (H - padY * 2) / k.rows;

  // horizontal floor bands
  for (let row = 0; row < k.rows; row++) {
    const y = padY + row * gy;
    b.fillStyle = row % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    b.fillRect(0, y, W, gy);
    // floor slab highlight
    b.fillStyle = 'rgba(255,255,255,0.07)';
    b.fillRect(0, y, W, Math.max(1, gy * 0.06));
    // occasional dark floor
    const darkFloor = r() < 0.08;
    for (let col = 0; col < k.cols; col++) {
      const x = padX + col * gx;
      const wx = x + gx * 0.16;
      const wy = y + gy * 0.17;
      const ww = gx * 0.68;
      const wh = gy * 0.66;
      const grad = b.createLinearGradient(0, wy, 0, wy + wh);
      grad.addColorStop(0, k.winTop);
      grad.addColorStop(0.45, k.winBot);
      grad.addColorStop(1, k.winBot);
      b.fillStyle = grad;
      b.fillRect(wx, wy, ww, wh);
      // vertical mullion
      b.fillStyle = k.trim;
      b.fillRect(wx + ww * 0.49, wy, Math.max(1, gx * 0.04), wh);
      // glass diagonal glint on some windows
      if (r() < 0.2) {
        b.fillStyle = 'rgba(255,255,255,0.06)';
        b.beginPath();
        b.moveTo(wx, wy + wh);
        b.lineTo(wx + ww * 0.5, wy);
        b.lineTo(wx + ww, wy);
        b.lineTo(wx + ww * 0.4, wy + wh);
        b.fill();
      }
      // emissive windows
      if (!darkFloor && r() < k.lit) {
        const warm = r() < k.warm;
        const colors = warm
          ? ['#ffca7f', '#ffb45c', '#ffdca8', '#f39a57', '#ffe9c4']
          : ['#9dd7ff', '#bfe9ff', '#7fb4ff', '#d9f4ff', '#ffe8b0'];
        const colr = colors[Math.floor(r() * colors.length)];
        const alpha = 0.55 + r() * 0.45;
        e.globalAlpha = alpha;
        e.fillStyle = colr;
        e.fillRect(wx, wy, ww, wh);
        // blinds and interior silhouettes
        if (r() < 0.5) {
          e.globalAlpha = alpha * 0.55;
          e.fillStyle = '#000';
          const bars = 2 + Math.floor(r() * 4);
          for (let i = 0; i < bars; i++) {
            e.fillRect(wx, wy + (wh * (i + 0.5)) / (bars + 1), ww, Math.max(1, wh * 0.05));
          }
        }
        if (r() < 0.35) {
          e.globalAlpha = alpha * 0.45;
          e.fillStyle = '#1a0d05';
          e.fillRect(wx + ww * r() * 0.5, wy + wh * 0.45, ww * (0.15 + r() * 0.2), wh * 0.55);
        }
        e.globalAlpha = 1;
      }
    }
  }
  // structural vertical piers
  for (let col = 0; col <= k.cols; col += 2) {
    const x = padX + col * gx;
    b.fillStyle = 'rgba(0,0,0,0.28)';
    b.fillRect(x - 1, 0, 2, H);
    b.fillStyle = 'rgba(255,255,255,0.05)';
    b.fillRect(x + 1, 0, 1, H);
  }
  // top and bottom cornice shading
  b.fillStyle = 'rgba(255,255,255,0.08)';
  b.fillRect(0, 0, W, 5);
  b.fillStyle = 'rgba(0,0,0,0.35)';
  b.fillRect(0, H - 10, W, 10);

  const map = canvasTexture(base, { wrap: false });
  const emissiveMap = canvasTexture(emit, { wrap: false });
  return { map, emissiveMap, kind };
}

export function makeFacadeSet() {
  const out = [];
  for (let kind = 0; kind < FACADE_KINDS.length; kind++) {
    for (let v = 0; v < 2; v++) out.push(makeFacade(kind, v));
  }
  return out;
}

/* ------------------------------------------------------------------ *
 *  Signs & decals
 * ------------------------------------------------------------------ */
const FONT_SERIF = '"Cormorant Garamond", "Bodoni MT", "Times New Roman", serif';
const FONT_SANS = '"Manrope", "Segoe UI", sans-serif';
const FONT_MONO = '"JetBrains Mono", Consolas, monospace';

export function makeBillboardTexture(kind) {
  const W = 1024, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (kind === 0) {
    // GOLDEN COAST — classic picture title
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#071625');
    g.addColorStop(0.55, '#221a35');
    g.addColorStop(1, '#7f2f23');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const sun = ctx.createLinearGradient(0, 170, 0, H);
    sun.addColorStop(0, 'rgba(255,190,110,0.92)');
    sun.addColorStop(1, 'rgba(227,86,51,0.12)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(512, 520, 330, Math.PI, Math.PI * 2);
    ctx.fill();
    // sun bands
    ctx.fillStyle = 'rgba(25,18,40,0.55)';
    for (let i = 0; i < 6; i++) ctx.fillRect(250, 300 + i * 38, 524, 8 + i * 1.5);
    ctx.strokeStyle = 'rgba(255,225,185,0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.fillStyle = '#fff0d8';
    ctx.font = `italic 600 170px ${FONT_SERIF}`;
    ctx.shadowColor = 'rgba(255,150,70,0.65)';
    ctx.shadowBlur = 28;
    ctx.fillText('Golden Coast', 512, 235);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,235,205,0.88)';
    ctx.font = `600 26px ${FONT_SANS}`;
    drawTrackedText(ctx, 'A  G O L D E N  H O U R  P I C T U R E', 512, 385, 1.5);
    ctx.fillStyle = 'rgba(255,196,122,0.95)';
    ctx.font = `500 22px ${FONT_SANS}`;
    drawTrackedText(ctx, '海岸大道 · 日落时分', 512, 430, 8);
  } else if (kind === 1) {
    // PELICAN — neon sign
    ctx.fillStyle = '#050c16';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(90,230,225,0.35)';
    ctx.lineWidth = 5;
    roundRect(ctx, 30, 30, W - 60, H - 60, 38);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#ff7a4a';
    ctx.shadowBlur = 42;
    ctx.fillStyle = '#ffb17e';
    ctx.font = `italic 600 230px ${FONT_SERIF}`;
    ctx.fillText('Pelican', 512, 225);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = '#4fe1e8';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#aef9f4';
    ctx.font = `600 36px ${FONT_SANS}`;
    drawTrackedText(ctx, 'G R A N D   T O U R E R', 512, 402, 4);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `500 22px ${FONT_SANS}`;
    ctx.fillText('PACIFIC  MOTOR  WORKS  ·  EST. 1968', 512, 446);
    // little palm silhouettes
    ctx.strokeStyle = 'rgba(90,230,225,0.35)';
    ctx.lineWidth = 3;
    for (const x of [110, 914]) {
      ctx.beginPath();
      ctx.moveTo(x, 450);
      ctx.quadraticCurveTo(x - 10, 380, x + 12, 330);
      ctx.stroke();
      for (let a = 0; a < 5; a++) {
        const ang = -2.6 + a * 0.55;
        ctx.beginPath();
        ctx.moveTo(x + 12, 330);
        ctx.quadraticCurveTo(x + 12 + Math.cos(ang) * 30, 315 + Math.sin(ang) * 20, x + 12 + Math.cos(ang) * 58, 328 + Math.sin(ang) * 30);
        ctx.stroke();
      }
    }
  } else if (kind === 2) {
    // OCEAN DRIVE
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#09243b');
    g.addColorStop(0.5, '#0f3c57');
    g.addColorStop(1, '#d86b45');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,206,140,0.9)';
    ctx.beginPath();
    ctx.arc(820, 140, 95, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(6,22,38,0.35)';
    for (let i = 0; i < 5; i++) ctx.fillRect(710, 200 + i * 22, 310, 4);
    ctx.strokeStyle = 'rgba(255,231,200,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(60, 365);
    ctx.lineTo(964, 365);
    ctx.stroke();
    ctx.fillStyle = '#fff3df';
    ctx.font = `700 150px ${FONT_SANS}`;
    drawTrackedText(ctx, 'OCEAN DRIVE', 512, 238, 2);
    ctx.fillStyle = 'rgba(255,197,128,0.95)';
    ctx.font = `600 30px ${FONT_SANS}`;
    drawTrackedText(ctx, 'P A C I F I C   C O A S T   ·   R O U T E   0 1', 512, 322, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = `italic 500 50px ${FONT_SERIF}`;
    ctx.fillText('where the sun goes to rest', 512, 430);
  } else if (kind === 3) {
    // HOTEL OCEANIC
    ctx.fillStyle = '#0d1420';
    ctx.fillRect(0, 0, W, H);
    const rays = 26;
    ctx.save();
    ctx.translate(512, 300);
    for (let i = 0; i < rays; i++) {
      ctx.rotate((Math.PI * 2) / rays);
      ctx.fillStyle = i % 2 ? 'rgba(255,188,110,0.28)' : 'rgba(255,188,110,0.12)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(390, -24);
      ctx.lineTo(390, 24);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(13,20,32,0.9)';
    ctx.beginPath();
    ctx.arc(512, 300, 176, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f4c68a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(512, 300, 176, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f8d7a6';
    ctx.font = `600 96px ${FONT_SERIF}`;
    ctx.fillText('HOTEL', 512, 272);
    ctx.font = `700 84px ${FONT_SERIF}`;
    ctx.fillText('OCEANIC', 512, 352);
    ctx.fillStyle = 'rgba(255,230,195,0.75)';
    ctx.font = `600 24px ${FONT_SANS}`;
    drawTrackedText(ctx, 'R O O F T O P   ·   B A R   ·   S U N S E T', 512, 462, 2);
  } else {
    // SUNSET MOTOR CLUB / 07
    ctx.fillStyle = '#efe2ce';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#1c2d3b';
    ctx.fillRect(0, 0, W, 120);
    ctx.fillRect(0, H - 110, W, 110);
    ctx.fillStyle = '#d24e2e';
    ctx.beginPath();
    ctx.arc(512, 270, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4e7d4';
    ctx.font = `700 170px ${FONT_SERIF}`;
    ctx.fillText('07', 512, 280);
    ctx.fillStyle = '#ffd8a0';
    ctx.font = `600 36px ${FONT_SANS}`;
    drawTrackedText(ctx, 'S U N S E T   M O T O R   C L U B', 512, 66, 3);
    ctx.fillStyle = '#f7e7cf';
    ctx.font = `500 26px ${FONT_SANS}`;
    drawTrackedText(ctx, 'G O L D E N   C O A S T   ·   C A L I F O R N I A', 512, 460, 2);
    ctx.fillStyle = '#1c2d3b';
    ctx.font = `italic 500 40px ${FONT_SERIF}`;
    ctx.fillText('Ride the light.', 512, 148);
  }
  return canvasTexture(c, { wrap: false, aniso: 16 });
}

export function makeRoadSignTexture() {
  const W = 1024, H = 320;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0a4d36';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#f1eee3';
  ctx.lineWidth = 8;
  roundRect(ctx, 14, 14, W - 28, H - 28, 24);
  ctx.stroke();
  ctx.fillStyle = '#f3f0e5';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 86px ${FONT_SANS}`;
  ctx.fillText('GOLDEN COAST', 120, 105);
  ctx.font = `600 44px ${FONT_SANS}`;
  ctx.fillText('OCEAN DRIVE', 120, 195);
  ctx.fillStyle = '#f1d38e';
  ctx.font = `600 34px ${FONT_SANS}`;
  ctx.fillText('1 km  →', 120, 252);
  // arrow up
  ctx.fillStyle = '#f3f0e5';
  ctx.beginPath();
  ctx.moveTo(840, 60);
  ctx.lineTo(900, 60);
  ctx.lineTo(900, 150);
  ctx.lineTo(944, 150);
  ctx.lineTo(870, 236);
  ctx.lineTo(796, 150);
  ctx.lineTo(840, 150);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(500, 165);
  ctx.lineTo(500, 280);
  ctx.stroke();
  return canvasTexture(c, { wrap: false, aniso: 16 });
}

export function makeBikeIconTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);
  ctx.strokeStyle = '#f4ead9';
  ctx.fillStyle = '#f4ead9';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.92;
  // arrow
  ctx.beginPath();
  ctx.moveTo(128, 26);
  ctx.lineTo(170, 80);
  ctx.lineTo(142, 80);
  ctx.lineTo(142, 142);
  ctx.lineTo(114, 142);
  ctx.lineTo(114, 80);
  ctx.lineTo(86, 80);
  ctx.closePath();
  ctx.fill();
  // wheels
  ctx.beginPath();
  ctx.arc(72, 330, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(186, 330, 46, 0, Math.PI * 2);
  ctx.stroke();
  // frame
  ctx.beginPath();
  ctx.moveTo(72, 330);
  ctx.lineTo(112, 254);
  ctx.lineTo(172, 254);
  ctx.lineTo(186, 330);
  ctx.moveTo(112, 254);
  ctx.lineTo(130, 330);
  ctx.lineTo(172, 254);
  ctx.moveTo(112, 254);
  ctx.lineTo(100, 222);
  ctx.lineTo(130, 222);
  ctx.moveTo(172, 254);
  ctx.lineTo(166, 218);
  ctx.lineTo(198, 212);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(130, 330);
  ctx.lineTo(146, 330);
  ctx.stroke();
  ctx.globalAlpha = 1;
  return canvasTexture(c, { wrap: false });
}

export function makeNumberDecal(number = '07') {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.fillStyle = '#f2e6d2';
  ctx.beginPath();
  ctx.arc(256, 256, 236, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#14212d';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(256, 256, 214, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#14212d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 260px ${FONT_SERIF}`;
  ctx.fillText(number, 256, 270);
  ctx.font = `700 34px ${FONT_SANS}`;
  ctx.fillText('GOLDEN COAST', 256, 90);
  return canvasTexture(c, { wrap: false });
}

/* ------------------------------------------------------------------ *
 *  Glow / flare sprites, lens dirt, env map
 * ------------------------------------------------------------------ */
export function makeGlowTexture(size = 512, inner = 'rgba(255,244,220,1)', mid = 'rgba(255,176,96,0.55)', outer = 'rgba(255,120,60,0)') {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.16, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(0.68, 'rgba(255,130,70,0.12)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return canvasTexture(c, { wrap: false, aniso: 2 });
}

export function makeAnamorphicTexture() {
  const W = 1024, H = 256;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  // horizontal blue-orange anamorphic streak
  const hg = ctx.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, 'rgba(90,160,255,0)');
  hg.addColorStop(0.25, 'rgba(120,180,255,0.12)');
  hg.addColorStop(0.46, 'rgba(255,210,150,0.55)');
  hg.addColorStop(0.5, 'rgba(255,250,235,1)');
  hg.addColorStop(0.54, 'rgba(255,210,150,0.55)');
  hg.addColorStop(0.75, 'rgba(120,180,255,0.12)');
  hg.addColorStop(1, 'rgba(90,160,255,0)');
  ctx.fillStyle = hg;
  ctx.filter = 'blur(6px)';
  ctx.fillRect(0, H / 2 - 7, W, 14);
  ctx.filter = 'none';
  const vg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 120);
  vg.addColorStop(0, 'rgba(255,245,225,0.95)');
  vg.addColorStop(0.25, 'rgba(255,180,105,0.4)');
  vg.addColorStop(1, 'rgba(255,140,80,0)');
  ctx.fillStyle = vg;
  ctx.fillRect(W / 2 - 150, 0, 300, H);
  return canvasTexture(c, { wrap: false, aniso: 2 });
}

export function makeEnvMapCanvas() {
  const W = 1024, H = 512;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#050b1d');
  g.addColorStop(0.28, '#16294f');
  g.addColorStop(0.46, '#9a4d5d');
  g.addColorStop(0.5, '#ffb061');
  g.addColorStop(0.53, '#7a3d3c');
  g.addColorStop(0.65, '#1a1422');
  g.addColorStop(1, '#07090f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // warm sun glow near horizon
  const sx = 860, sy = 232;
  const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 170);
  rg.addColorStop(0, 'rgba(255,245,225,1)');
  rg.addColorStop(0.08, 'rgba(255,220,170,0.95)');
  rg.addColorStop(0.25, 'rgba(255,150,80,0.5)');
  rg.addColorStop(1, 'rgba(255,130,70,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(sx - 200, sy - 200, 400, 400);
  // cool bounce opposite side
  const cg = ctx.createRadialGradient(130, 250, 0, 130, 250, 240);
  cg.addColorStop(0, 'rgba(90,140,255,0.4)');
  cg.addColorStop(1, 'rgba(90,140,255,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, 360, H);
  return c;
}

/* ------------------------------------------------------------------ *
 *  Feather geometry (used for pelican wings / tail)
 * ------------------------------------------------------------------ */
/**
 * A feather pointing down -Y from its root; width along X; thickness along Z.
 * Vertex colours blend from baseColor at the root to tipColor at the tip.
 */
export function makeFeatherGeometry(length, width, baseColor, tipColor, curve = 0.0) {
  const L = length, w = width;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(w, -L * 0.12, w * 0.92 + curve, -L * 0.62, curve * 0.6, -L);
  shape.bezierCurveTo(-w * 0.92 + curve, -L * 0.62, -w, -L * 0.12, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 6,
    steps: 1,
  });
  geo.translate(0, 0, -0.007);
  // vertex colours
  const pos = geo.attributes.position;
  const base = new THREE.Color(baseColor);
  const tip = new THREE.Color(tipColor);
  const colors = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clamp(-y / L, 0, 1);
    const f = smoothstep(0.25, 0.95, t);
    tmp.copy(base).lerp(tip, f);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Smooth tapered tube following a list of points. */
export function makeTaperedTube(points, radii, radialSegments = 14) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.5);
  const segments = 24;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const frames = curve.computeFrenetFrames(segments, false);
  const P = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, P);
    const fi = t * (radii.length - 1);
    const i0 = Math.floor(fi);
    const i1 = Math.min(radii.length - 1, i0 + 1);
    const r = lerp(radii[i0], radii[i1], fi - i0);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(a), cos = -Math.cos(a);
      v.set(0, 0, 0).addScaledVector(N, cos).addScaledVector(B, sin).normalize();
      positions.push(P.x + r * v.x, P.y + r * v.y, P.z + r * v.z);
      normals.push(v.x, v.y, v.z);
      uvs.push(t, j / radialSegments);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = a + radialSegments + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Apply per-vertex colour gradient on any geometry (uses `position.y` range). */
export function paintGeometryBy(geo, fn) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    fn(p, c, i);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Linear gradient vertex colours along local Z. */
export function paintGeometryZ(geo, stops) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  return paintGeometryBy(geo, (p, c) => {
    const t = clamp((p.z - bb.min.z) / (bb.max.z - bb.min.z), 0, 1);
    let a = stops[0], b = stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (t >= stops[i][0] && t <= stops[i + 1][0]) {
        a = stops[i]; b = stops[i + 1]; break;
      }
    }
    const k = clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1);
    c.copy(a[1]).lerp(b[1], k);
  });
}

export const FONTS = { FONT_SERIF, FONT_SANS, FONT_MONO };
