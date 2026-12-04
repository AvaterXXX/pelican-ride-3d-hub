// 入口：渲染器 / 场景 / 镜头 / 世界 / 后期 / 声音 / 游戏逻辑 / 界面的装配，主循环，以及指针、滚轮、触控输入
import * as THREE from 'three';
import { clamp } from './util.js';
import { World } from './world.js';
import { Post } from './post.js';
import { CameraRig } from './camera.js';
import { AudioEngine } from './audio.js';
import { Game } from './game.js';
import { UI } from './ui.js';

const $ = (s) => document.querySelector(s);

// 限制直射高光：低角度太阳在路面、引擎盖、车漆上的镜面反射会炸成一大片白，遮住画面
// 1) 软拐点：0.45 以下不变，以上平滑压到 0.95 以内（低于辉光阈值，不会再被辉光放大成一片白）
// 2) 掠射角（视线几乎贴着表面）时再压到 30%，粗糙表面在掠射角下不该像镜子
THREE.ShaderChunk.lights_fragment_end += /* glsl */ `
#define PEL_KNEE( s ) ( min( s, vec3( 0.45 ) ) + max( s - 0.45, 0.0 ) / ( 1.0 + max( s - 0.45, 0.0 ) / 0.5 ) )
float pelNV = saturate( dot( geometryNormal, geometryViewDir ) );
float pelGraze = mix( 0.3, 1.0, smoothstep( 0.02, 0.3, pelNV ) );
#ifdef USE_CLEARCOAT
	clearcoatSpecularDirect = PEL_KNEE( clearcoatSpecularDirect ) * pelGraze;
#endif
reflectedLight.directSpecular = PEL_KNEE( reflectedLight.directSpecular ) * pelGraze;
`;
const params = new URLSearchParams(location.search);
const canvas = $('#stage');
const errEl = $('#err');
const goBtn = $('#go');

function showError(msg) {
  errEl.textContent = msg;
}
window.addEventListener('error', (e) => showError('运行出错：' + (e.message || (e.error && e.error.message) || e.type)));
window.addEventListener('unhandledrejection', (e) => showError('运行出错：' + (e.reason && e.reason.message ? e.reason.message : e.reason)));

// ---------------- 渲染器 ----------------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
} catch (e) {
  $('#s-tag').textContent = '无法初始化 WebGL，请使用支持 WebGL2 的新版 Chrome / Edge / Firefox / Safari。';
  goBtn.textContent = 'WebGL 不可用';
  throw e;
}

const MAX_PIXELS = 4.0e6;
function basePixelRatio() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  return Math.max(0.5, Math.min(window.devicePixelRatio || 1, 1.75, Math.sqrt(MAX_PIXELS / (w * h))));
}
const adaptive = params.get('q') !== 'fixed';
let pr = basePixelRatio();
renderer.setPixelRatio(pr);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setClearColor(0x000000, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 14000);

const world = new World(scene, renderer);
const post = new Post(renderer, scene, camera);
const rig = new CameraRig(camera);
const audio = new AudioEngine();
const game = new Game({ scene, world, camera, rig, audio, post, renderer, canvas });
const ui = new UI({ game, audio, world, post, rig });
game.ui = ui;

const t0 = params.get('time');
if (t0) world.setTime(t0, true);
world.prime(game.bs.z);

// ---------------- 每帧 ----------------
function tick(dtReal) {
  game.update(dtReal);
  rig.update(dtReal, game.subj);
  world.update(dtReal * game.timeScale, game.focus, camera, game.subj.fwd);
  game.updateFlare(dtReal);
}

function render(dtReal, now) {
  const c = world.cur, u = post.u;
  u.uExposure.value = c.exposure;
  u.uVignette.value = c.vignette;
  u.uGrade.value = c.grade;
  u.uGrain.value = ui.grain ? 0.045 : 0;
  u.uRadial.value = game.radial;
  u.uTime.value = now;
  post.bloom.strength = c.bloom;
  post.streak.matAdd.uniforms.uStrength.value = 0.9 * c.streak;
  post.render(dtReal);
}

let last = performance.now();
let frameNo = 0;
let ema = 16.7;
let hold = false; // 调试用：暂停主循环，由 __pelican.advance() 手动推进

function applyPixelRatio() {
  renderer.setPixelRatio(pr);
  post.setSize(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight), pr);
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000;
  last = now;
  if (hold) return;
  const dtReal = clamp(raw, 0, 0.05);
  tick(dtReal);
  render(dtReal, now / 1000);
  if (++frameNo % 4 === 0) ui.status();
  // 帧率持续偏低时逐级降低渲染分辨率（只降不升，避免来回抖动）
  if (adaptive && raw > 0 && raw < 0.2) {
    ema += (raw * 1000 - ema) * 0.05;
    if (frameNo % 45 === 0 && ema > 27 && pr > 0.6) {
      pr = Math.max(0.6, pr * 0.85);
      applyPixelRatio();
      ema = 20;
    }
  }
}

function resize() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  pr = adaptive ? Math.min(pr, basePixelRatio()) : basePixelRatio();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  post.setSize(w, h, pr);
}
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  last = performance.now();
  ema = 16.7;
});
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  showError('WebGL 上下文丢失，请刷新页面。');
});

// ---------------- 镜头输入：拖动旋转 / 右键或 Shift 拖动平移 / 滚轮缩放 / 双击复位 ----------------
const ptrs = new Map();
let pinch = 0;
const camDist = () => clamp(camera.position.distanceTo(game.subj.pos), 2, 40);

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (_) {
    /* 某些环境下无法捕获指针，忽略即可 */
  }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey });
  canvas.classList.add('drag');
  if (titlesOn) skipTitles();
});
canvas.addEventListener('pointermove', (e) => {
  const p = ptrs.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (ptrs.size === 1) {
    if (p.pan || e.shiftKey) {
      const k = camDist() * 0.0016;
      rig.pan(-dx * k, dy * k, 0);
    } else {
      rig.input(-dx * 0.0052, dy * 0.0042, 1);
    }
  } else if (ptrs.size === 2) {
    const [a, b] = Array.from(ptrs.values());
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch > 0 && d > 0) rig.input(0, 0, pinch / d);
    pinch = d;
    const k = camDist() * 0.0016;
    rig.pan(-dx * 0.5 * k, dy * 0.5 * k, 0);
  }
});
const pointerEnd = (e) => {
  ptrs.delete(e.pointerId);
  pinch = 0;
  if (ptrs.size === 0) canvas.classList.remove('drag');
};
canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);
canvas.addEventListener('lostpointercapture', pointerEnd);
canvas.addEventListener('dblclick', () => rig.resetUser());
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const d = clamp(e.deltaY || e.deltaX, -300, 300) * (e.deltaMode === 1 ? 32 : 1);
    if (e.shiftKey) rig.pan(0, 0, -d * 0.012); // Shift + 滚轮：前后推拉
    else rig.input(0, 0, Math.exp(d * 0.0014));
  },
  { passive: false }
);

// ---------------- 片头与开始 ----------------
let titlesOn = false;
function skipTitles() {
  ui.skipTitles();
}
window.addEventListener('keydown', (e) => {
  if (titlesOn && (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape')) skipTitles();
});

async function begin(withTitles) {
  $('#start').classList.add('gone');
  ui.fade(false);
  game.start();
  if (withTitles) {
    titlesOn = true;
    document.body.classList.add('cinema');
    await ui.titles();
    titlesOn = false;
    document.body.classList.remove('cinema');
    ui.caption('一只鹈鹕，一辆自行车，一条海岸公路。', 4);
  }
}

goBtn.addEventListener('click', () => {
  audio.init();
  begin(true);
});

// 首帧渲染完成后开放开始按钮
tick(1 / 60);
render(1 / 60, performance.now() / 1000);
ui.status();
goBtn.disabled = false;
goBtn.textContent = '▶ 开始放映';
requestAnimationFrame(frame);

// 调试 / 自动化验证用的入口（不影响正常使用）
window.__pelican = {
  THREE, renderer, scene, camera, world, post, rig, audio, game, ui,
  begin,
  hold(on) {
    hold = !!on;
    last = performance.now();
  },
  // 不渲染地快进若干秒，再渲染一帧
  advance(sec, step = 1 / 60) {
    for (let t = 0; t < sec; t += step) tick(step);
    render(step, performance.now() / 1000);
    ui.status();
  },
};

if (params.get('nohud')) document.body.classList.add('nohud');
if (params.get('autostart')) {
  begin(false);
  const cam = params.get('cam');
  if (cam) game.setCam(cam);
}
