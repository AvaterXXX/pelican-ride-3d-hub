import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Atmosphere, SUN_DIRECTION, makeEnvironment } from './atmosphere.js';
import { Environment, ROAD } from './environment.js';
import { Pelican, PELICAN_POSES, DEFAULT_POSE, HIP_Y, THIGH, SHIN, wingsBoth, wingKeys, POSE_KEYS } from './pelican.js';
import { Bike, BIKE } from './bike.js';
import { Car, CAR, carSeatLocal, carFootTargetsLocal, CAR_COCKPIT_EYE } from './car.js';
import { CameraDirector, BIKE_VIEWS, CAR_VIEWS } from './camera.js';
import { SoundScape } from './audio.js';
import {
  clamp, lerp, damp, smoothstep, smootherstep, easeInOutCubic, easeOutCubic, easeInCubic, TAU, makeCanvas,
} from './utils.js';

/* ========================================================================== *
 *  Story constants
 * ========================================================================== */
const STYLES = {
  cruise: {
    label: '电影巡航', mini: '巡航', speed: 6.2, pedal: 1.0, wheelie: 0, lean: 0.012,
    pose: 'ride', bob: 0.015, shake: 0.008,
  },
  sprint: {
    label: '极速冲刺', mini: '冲刺', speed: 11.2, pedal: 1.0, wheelie: 0, lean: 0.022,
    pose: 'sprint', bob: 0.024, shake: 0.03,
  },
  wheelie: {
    label: '翘头特技', mini: '翘头', speed: 4.8, pedal: 0.45, wheelie: 0.265, lean: 0.0,
    pose: 'wheelie', bob: 0.01, shake: 0.018,
  },
  coast: {
    label: '展翅滑行', mini: '滑行', speed: 5.9, pedal: 0.0, wheelie: 0, lean: 0.014,
    pose: 'soar', bob: 0.011, shake: 0.007,
  },
};

const STYLE_ORDER = ['cruise', 'sprint', 'wheelie', 'coast'];
const BIKE_CAM_ORDER = ['orbit', 'hero', 'chase', 'free'];
const CAR_CAM_ORDER = ['cockpit', 'chase', 'cinematic', 'low', 'cabin'];
const CAR_CAM_BUTTON_ORDER = ['chase', 'cinematic', 'low', 'cockpit', 'cabin'];
const CRUISE_PRESETS = { breeze: 17, cruise: 28, blaze: 39 };

const CAM_NOTES = {
  bike: {
    orbit: '环绕运镜 · 拖拽可随时接管镜头',
    hero: '贴地仰拍 · 让落日成为鹈鹕的背景',
    chase: '追尾跟拍 · 海风与速度感最强',
    free: '自由运镜 · 镜头完全由你掌控',
  },
  car: {
    chase: '追尾视角 · 车流与霓虹从身旁掠过',
    cinematic: '低仰角侧拍 · 把海岸线当作画卷',
    low: '贴地前侧 · 车头、鹈鹕与夕阳同框',
    cockpit: '驾驶舱第一视角 · 拖拽可环顾四周',
    cabin: '驾驶侧车窗特写 · 贴近看鹈鹕握紧方向盘',
  },
};

const QUALITIES = {
  high: { label: '高', dpr: 1.75, bloom: true, strength: 0.34, radius: 0.58, threshold: 0.88, shadow: 2048 },
  balanced: { label: '中', dpr: 1.25, bloom: true, strength: 0.25, radius: 0.52, threshold: 0.90, shadow: 1024 },
  low: { label: '低', dpr: 1.0, bloom: false, strength: 0, radius: 0.62, threshold: 0.86, shadow: 1024 },
};
const QUALITY_ORDER = ['high', 'balanced', 'low'];

/* ========================================================================== *
 *  App state & DOM
 * ========================================================================== */
const app = {
  phase: 'bike',
  time: 0,
  last: 0,
  paused: false,
  style: 'cruise',
  bikeCam: 'orbit',
  carCam: 'cockpit',
  auto: true,
  cruisePreset: 'cruise',
  quality: 'high',
  defaultQuality: 'high',
  qualityPinned: false,
  softwareRenderer: false,
  gpuName: '',
  noBars: false,
  uiHidden: false,
  soundOn: false,
  transition: null,
  keys: new Set(),
  pads: { left: false, right: false, throttle: false, brake: false, boost: false },
  bike: {
    x: ROAD.bikeCenter, z: 8, speed: 4.7, distance: 0, crankAngle: 0, crankRate: 0, cadence: 0,
    pitch: 0, lean: 0, yaw: 0, kick: 0, bobY: 0,
  },
  perf: { frames: 0, elapsed: 0, downgrades: 0 },
  hudTimer: 0,
  modalOpen: false,
};

const dom = {};
let renderer, scene, camera, composer, renderPass, bloomPass, outputPass;
let atmosphere, environment, pelican, bike, car, director, sound;
let hemiLight, sunLight, fillLight, keyLight;
let envMap;
let toastTimer = 0;

const _riderPos = new THREE.Vector3();
const _riderQuat = new THREE.Quaternion();
const _pedalL = new THREE.Vector3();
const _pedalR = new THREE.Vector3();
const _legLocalL = new THREE.Vector3();
const _legLocalR = new THREE.Vector3();
const _fwdWorld = new THREE.Vector3();
const _seatPos = new THREE.Vector3();
const _footL = new THREE.Vector3();
const _footR = new THREE.Vector3();
const _w1 = new THREE.Vector3();
const _w2 = new THREE.Vector3();
const _s1 = new THREE.Vector3();
const _s2 = new THREE.Vector3();
const _s3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e1 = new THREE.Euler();
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _camPos2 = new THREE.Vector3();
const _camLook2 = new THREE.Vector3();
const _zero = new THREE.Vector3(0, 0, 0);
const _up = new THREE.Vector3(0, 1, 0);

function $(sel) { return document.querySelector(sel); }
function $$(sel) { return [...document.querySelectorAll(sel)]; }

function cacheDom() {
  const ids = [
    'scene', 'loading', 'loading-status', 'opening-card', 'topbar', 'scene-label', 'scene-indicator',
    'btn-sound', 'sound-label', 'btn-quality', 'quality-label', 'btn-bars', 'btn-ui', 'btn-help',
    'panel-bike', 'bike-cam-group', 'bike-cam-note', 'style-group', 'telemetry-bike',
    'cta-wrap', 'ride-car-btn', 'camera-hint', 'panel-car', 'car-cam-group', 'car-cam-note',
    'cruise-group', 'cruise-note', 'drive-mode', 'mode-badge', 'mode-auto', 'mode-manual', 'mode-note',
    'auto-banner', 'drive-pad', 'speedo-hud', 'speedo-arc', 'car-speed', 'gear-indicator', 'cruise-mode-label',
    'bike-speed', 'bike-cadence', 'bike-distance', 'bike-style-mini', 'transition-ui', 'caption',
    'caption-kicker', 'caption-title', 'caption-sub', 'toast', 'help-modal', 'btn-close-help', 'btn-replay',
  ];
  for (const id of ids) dom[toCamel(id)] = document.getElementById(id);
  // Use button-qualified selectors: <body> also carries data-style / data-car-cam
  // state attributes for CSS, and must never be treated as a control.
  dom.bikeCamButtons = $$('button[data-bike-cam]');
  dom.styleButtons = $$('button[data-style]');
  dom.carCamButtons = $$('button[data-car-cam]');
  dom.cruiseButtons = $$('button[data-cruise]');
  dom.modeButtons = $$('button[data-mode]');
  dom.padButtons = $$('button[data-pad]');
}

function toCamel(id) {
  return id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

function setText(el, value) {
  if (!el) return;
  if (el.__lastText !== value) {
    el.textContent = value;
    el.__lastText = value;
  }
}

function showToast(message, ms = 2300) {
  if (!dom.toast) return;
  dom.toast.textContent = message;
  dom.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), ms);
}

function showCaption(kicker, title, sub) {
  dom.captionKicker.textContent = kicker;
  dom.captionTitle.textContent = title;
  dom.captionSub.textContent = sub;
  const el = dom.caption;
  el.classList.remove('is-visible');
  // force reflow so the animation can be replayed
  void el.offsetWidth;
  el.classList.add('is-visible');
}

/* ========================================================================== *
 *  Renderer, scene, post-processing
 * ========================================================================== */
function initRenderer() {
  const canvas = dom.scene;
  renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x040810, 1);

  const gl = renderer.getContext();
  let gpu = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  } catch { /* ignore */ }
  app.gpuName = String(gpu || '');
  app.softwareRenderer = /swiftshader|llvmpipe|software|basic render/i.test(app.gpuName);

  const params = new URLSearchParams(window.location.search);
  const q = params.get('quality');
  if (q && QUALITIES[q]) {
    app.qualityPinned = true;
    app.defaultQuality = q;
  } else if (app.softwareRenderer) {
    // Software rasterizers (remote desktops, VMs, CI) need every spare millisecond.
    app.defaultQuality = 'low';
  } else {
    const cores = navigator.hardwareConcurrency || 8;
    const strongGpu = /rtx|geforce|radeon|rx\s?\d|arc\s?a|apple\s?m\d|iris\s?xe/i.test(app.gpuName);
    app.defaultQuality = cores > 4 && strongGpu ? 'high' : 'balanced';
  }
  app.quality = app.defaultQuality;
}

function initScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x040810);
  scene.fog = new THREE.FogExp2(0x241d35, 0.0018);

  camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.06, 3400);

  hemiLight = new THREE.HemisphereLight(0x92b4ff, 0x4a2c26, 0.48);
  scene.add(hemiLight);

  sunLight = new THREE.DirectionalLight(0xffb570, 2.4);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -18;
  sunLight.shadow.camera.right = 18;
  sunLight.shadow.camera.top = 18;
  sunLight.shadow.camera.bottom = -18;
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 130;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.035;
  sunLight.shadow.camera.updateProjectionMatrix();
  scene.add(sunLight, sunLight.target);

  fillLight = new THREE.DirectionalLight(0x6f94ff, 0.30);
  fillLight.position.set(26, 15, -22);
  scene.add(fillLight);

  // Warm cinematic key/fill from the camera side so the white pelican keeps its
  // feather detail and the orange pouch glows against the sunset backlight.
  keyLight = new THREE.DirectionalLight(0xffd8b6, 1.15);
  keyLight.position.set(14, 9, -7);
  scene.add(keyLight);

  envMap = makeEnvironment(renderer);
  scene.environment = envMap;
  scene.environmentIntensity = 0.55;
}

function initPost() {
  composer = new EffectComposer(renderer);
  renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.34, 0.58, 0.88);
  composer.addPass(bloomPass);
  outputPass = new OutputPass();
  composer.addPass(outputPass);
}

function resizeRenderer() {
  if (!renderer || !camera) return;
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const q = QUALITIES[app.quality] || QUALITIES.high;
  const pr = Math.min(window.devicePixelRatio || 1, q.dpr);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (composer) {
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
  }
}

function applyQuality(name, { silent = false } = {}) {
  const q = QUALITIES[name] || QUALITIES.high;
  app.quality = name;
  document.body.dataset.quality = name;
  if (dom.qualityLabel) dom.qualityLabel.textContent = q.label;
  resizeRenderer();
  if (bloomPass) {
    bloomPass.enabled = q.bloom;
    bloomPass.strength = q.strength;
    bloomPass.radius = q.radius;
    bloomPass.threshold = q.threshold;
  }
  if (sunLight) {
    if (sunLight.shadow.mapSize.x !== q.shadow) {
      sunLight.shadow.mapSize.set(q.shadow, q.shadow);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
  }
}

function cycleQuality() {
  const idx = QUALITY_ORDER.indexOf(app.quality);
  const next = QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length];
  app.qualityPinned = true;
  applyQuality(next);
  showToast(`画质：${QUALITIES[next].label}${next === 'low' ? '（已关闭泛光）' : ''}`);
}

function updateSunLight(focusX, focusZ, lead = 2.5) {
  if (!sunLight) return;
  sunLight.target.position.set(focusX, 0.6, focusZ + lead);
  sunLight.position.copy(sunLight.target.position).addScaledVector(SUN_DIRECTION, 48);
}

/* ========================================================================== *
 *  Boot
 * ========================================================================== */
async function loadFonts() {
  const loads = [
    '500 80px "Cormorant Garamond"', '600 80px "Cormorant Garamond"', '700 80px "Cormorant Garamond"',
    'italic 500 80px "Cormorant Garamond"', 'italic 600 80px "Cormorant Garamond"',
    '400 20px "Manrope"', '500 20px "Manrope"', '600 20px "Manrope"', '700 20px "Manrope"', '800 20px "Manrope"',
    '500 20px "JetBrains Mono"', '600 20px "JetBrains Mono"',
  ];
  try {
    await Promise.all(loads.map((font) => document.fonts.load(font, 'Pelican 鹈鹕 0123').catch(() => [])));
    await document.fonts.ready;
  } catch { /* fonts are optional */ }
}

function setLoadingStatus(text) {
  if (dom.loadingStatus) dom.loadingStatus.textContent = text;
}

async function boot() {
  cacheDom();
  setupTemporaryUi();
  await loadFonts();

  setLoadingStatus('正在调亮黄金时刻的天空…');
  await nextFrame();

  try {
    initRenderer();
  } catch (err) {
    showFatal(err);
    return;
  }
  initScene();
  initPost();
  applyQuality(app.defaultQuality, { silent: true });

  await nextFrame();
  setLoadingStatus('正在铺设海岸大道与霓虹灯牌…');
  await nextFrame();
  atmosphere = new Atmosphere(scene);
  environment = new Environment(scene);

  await nextFrame();
  setLoadingStatus('正在为鹈鹕与 GT 跑车做造型…');
  await nextFrame();
  pelican = new Pelican(scene);
  bike = new Bike(scene);
  car = new Car(scene);

  director = new CameraDirector(camera, dom.scene);
  sound = new SoundScape();

  bindUI();
  bindKeys();
  bindPads();

  attachPelicanToWorld();
  resetToBikePhase();
  applyQuality(app.quality);

  // first render, then reveal
  updateSunLight(app.bike.x + 2, app.bike.z + 2, 3);
  await nextFrame();
  setLoadingStatus('放映即将开始');
  composer.render(0);
  await nextFrame();
  revealScene();

  window.addEventListener('resize', () => resizeRenderer(), { passive: true });
  window.addEventListener('orientationchange', () => setTimeout(() => resizeRenderer(), 150));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      app.last = performance.now();
      app.keys.clear();
      resetPads();
    }
  });
  window.addEventListener('blur', () => {
    app.keys.clear();
    resetPads();
  });

  window.__pelican = {
    app, car, bike, pelican, director, environment, atmosphere, camera, renderer, scene,
    startTransition, finishTransition: () => finishTransition(true), setAuto, setBikeCam, setCarCam, setStyle, setCruisePreset,
    applyQuality, get quality() { return app.quality; },
  };

  app.last = performance.now();
  requestAnimationFrame(loop);
  setTimeout(() => { if (dom.loading) dom.loading.style.display = 'none'; }, 1150);
  setTimeout(() => {
    if (dom.openingCard) {
      dom.openingCard.classList.add('play');
      setTimeout(() => { dom.openingCard.style.display = 'none'; }, 4300);
    }
  }, 450);
}

function revealScene() {
  dom.loading.classList.add('is-done');
}

function showFatal(err) {
  console.error(err);
  const box = dom.loading;
  if (!box) return;
  box.classList.remove('is-done');
  box.innerHTML = `
    <div class="loading-inner">
      <span class="loading-kicker">PROJECTION PROBLEM</span>
      <h1 class="loading-title" style="font-size:clamp(34px,5vw,64px)">无法放映 <em>WebGL 不可用</em></h1>
      <p class="loading-cn" style="letter-spacing:.12em;line-height:1.9;max-width:560px">这台设备或浏览器没有成功创建 3D 画面。<br>请尝试用最新版 Chrome / Edge 打开，并确认已开启硬件加速。<br><span style="opacity:.6;font-size:12px">${String(err?.message || err)}</span></p>
    </div>`;
}

function setupTemporaryUi() {
  // A small restore button for the immersive (H) mode, so the UI is never a trap on touch devices.
  const restore = document.createElement('button');
  restore.type = 'button';
  restore.id = 'ui-restore';
  restore.className = 'ui-restore';
  restore.textContent = '显示界面 · H';
  restore.addEventListener('click', () => toggleUi(false));
  dom.app = document.getElementById('app');
  dom.app.appendChild(restore);
  dom.uiRestore = restore;
}

/* ========================================================================== *
 *  Reset / snapshots
 * ========================================================================== */
function attachPelicanToWorld() {
  if (pelican.root.parent !== scene) scene.add(pelican.root);
}

function resetToBikePhase() {
  app.phase = 'bike';
  app.style = 'cruise';
  app.bikeCam = 'orbit';
  app.carCam = 'cockpit';
  app.auto = true;
  app.cruisePreset = 'cruise';
  app.transition = null;
  app.time = 0;
  app.hudTimer = 0;
  app.keys.clear();
  resetPads();

  document.body.dataset.phase = 'bike';
  document.body.dataset.style = 'cruise';
  document.body.dataset.auto = 'true';
  document.body.classList.remove('boost-on');

  const b = app.bike;
  Object.assign(b, {
    x: ROAD.bikeCenter, z: 8, speed: 4.7, distance: 0, crankAngle: 0, crankRate: 0, cadence: 0,
    pitch: 0, lean: 0, yaw: 0, kick: 0, bobY: 0,
  });

  attachPelicanToWorld();
  pelican.root.scale.setScalar(1);
  pelican.root.quaternion.identity();
  pelican.root.position.set(b.x, 0, b.z);
  pelican.setCockpitView(false);
  pelican.targetPose = { ...PELICAN_POSES.ride };
  pelican.snapPose();

  bike.root.position.set(b.x, 0, b.z);
  bike.root.rotation.set(0, 0, 0);
  bike.tilt.rotation.set(0, 0, 0);
  bike.kickstand.visible = true;

  car.resetTo(ROAD.outerLane, b.z + 22, 0);
  car.auto = true;
  car.cruisePreset = 'cruise';
  car.cruiseSpeed = CRUISE_PRESETS.cruise;
  car.lightLevel = 0;
  car.boost = 0;
  car.steerInput = 0;
  car.throttleInput = 0;
  car.brakeInput = 0;
  car.setDoorOpen(0);
  car.setEngine(0);
  car.root.updateMatrixWorld(true);
  car.updateVisual(0, 0, { engineOn: false });

  environment.resetForHero(b.z);
  environment.setNearTrafficVisible(true);
  environment.update(0, b.z, 0);

  if (director) {
    director.setPhase('bike');
    director.scripted = false;
    director.inputEnabled = true;
    director.setView('orbit', { snap: true });
    director.userAz = 0;
    director.userEl = 0;
    director.userZoom = 1;
  }

  dom.sceneLabel.textContent = '第 01 幕 · 海岸骑行';
  syncBikeUi();
  syncCarUi();
  updateModeUI();
  updateHud(true);

  updateBikePhase(0, 0);
  if (director) {
    director.update(0, 0, { phase: 'bike', bike, styleShake: STYLES[app.style].shake });
  }
  if (atmosphere) atmosphere.update(0, 0, camera, app.bike.z);
  if (sound) sound.update(0, { phase: 'bike', speed: b.speed, engine: 0 });
}

/* ========================================================================== *
 *  UI syncing
 * ========================================================================== */
function syncGroup(selector, attr, value) {
  $$(selector).forEach((btn) => {
    const on = btn.getAttribute(attr) === value;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', String(on));
  });
}

function syncBikeUi() {
  syncGroup('button[data-bike-cam]', 'data-bike-cam', app.bikeCam);
  syncGroup('button[data-style]', 'data-style', app.style);
  if (dom.bikeCamNote) dom.bikeCamNote.textContent = CAM_NOTES.bike[app.bikeCam];
  if (dom.bikeStyleMini) setText(dom.bikeStyleMini, STYLES[app.style].mini);
  document.body.dataset.style = app.style;
}

function syncCarUi() {
  syncGroup('button[data-car-cam]', 'data-car-cam', app.carCam);
  syncGroup('button[data-cruise]', 'data-cruise', app.cruisePreset);
  if (dom.carCamNote) dom.carCamNote.textContent = CAM_NOTES.car[app.carCam];
  document.body.dataset.carCam = app.carCam;
}

function updateModeUI() {
  const isAuto = app.auto;
  document.body.dataset.auto = String(isAuto);
  if (dom.modeAuto) {
    dom.modeAuto.classList.toggle('is-active', isAuto);
    dom.modeAuto.setAttribute('aria-pressed', String(isAuto));
  }
  if (dom.modeManual) {
    dom.modeManual.classList.toggle('is-active', !isAuto);
    dom.modeManual.setAttribute('aria-pressed', String(!isAuto));
  }
  setText(dom.modeBadge, isAuto ? 'AUTOPILOT' : 'MANUAL');
  if (dom.modeNote) {
    dom.modeNote.innerHTML = isAuto
      ? '自动驾驶已接管。按下 <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 或方向键可随时人工接管。'
      : '你已握住方向盘。松开油门会自动滑行；点「自动驾驶」或按 <kbd>F</kbd> 交还控制权。';
  }
  if (dom.cruiseGroup) dom.cruiseGroup.classList.toggle('is-disabled', !isAuto);
  if (dom.cruiseButtons) dom.cruiseButtons.forEach((btn) => { btn.disabled = !isAuto; });
  if (dom.cruiseNote) dom.cruiseNote.textContent = isAuto ? '仅自动驾驶时生效。切到人工接管后可随时恢复。' : '人工接管中：巡航速度设定暂时停用。';
  document.body.classList.toggle('boost-on', app.phase === 'car' && !isAuto && carrierBoostActive());
}

function carrierBoostActive() {
  return car && car.boost > 0.35 && (car.throttleInput > 0.3);
}

function setStyle(style) {
  if (!STYLES[style] || app.phase !== 'bike') return;
  app.style = style;
  syncBikeUi();
}

function setBikeCam(view) {
  if (!BIKE_VIEWS[view] || app.phase !== 'bike') return;
  app.bikeCam = view;
  syncBikeUi();
  if (director) director.setView(view);
}

function setCarCam(view) {
  if (!CAR_VIEWS[view] || app.phase !== 'car') return;
  app.carCam = view;
  syncCarUi();
  if (director) director.setView(view);
  pelican.setCockpitView(view === 'cockpit');
}

function setAuto(auto, { silent = false } = {}) {
  if (app.phase !== 'car') return;
  const next = !!auto;
  if (app.auto === next) {
    updateModeUI();
    return;
  }
  app.auto = next;
  car.auto = next;
  if (next) {
    car.boost = 0;
    resetPads();
    document.body.classList.remove('boost-on');
  }
  updateModeUI();
  if (!silent) showToast(next ? '已恢复自动驾驶 · 电影巡航继续' : '人工接管 · 你已握住方向盘', 1900);
}

function setCruisePreset(preset, { silent = false } = {}) {
  if (!CRUISE_PRESETS[preset]) return;
  app.cruisePreset = preset;
  car.setCruisePreset(preset);
  syncCarUi();
  if (!silent) {
    if (app.auto) showToast(`自动驾驶巡航 · ${Math.round(CRUISE_PRESETS[preset] * 3.6)} km/h`, 1500);
    else showToast('人工接管中：点「自动驾驶」后生效', 1500);
  }
}

function resetPads() {
  app.pads.left = false; app.pads.right = false; app.pads.throttle = false; app.pads.brake = false; app.pads.boost = false;
  if (dom.padButtons) dom.padButtons.forEach((b) => b.classList.remove('is-pressed'));
}

function toggleUi(force) {
  const next = force === undefined ? !app.uiHidden : !!force;
  app.uiHidden = next;
  document.body.classList.toggle('ui-hidden', next);
  if (dom.btnUi) dom.btnUi.setAttribute('aria-pressed', String(next));
  if (next) {
    showToast('沉浸观影 · 按 H 或点击右下角按钮恢复界面', 2600);
  } else {
    showToast('界面已恢复', 1300);
  }
}

function toggleBars(force) {
  const next = force === undefined ? !app.noBars : !!force;
  app.noBars = next;
  document.body.classList.toggle('no-bars', next);
  if (dom.btnBars) dom.btnBars.setAttribute('aria-pressed', String(!next));
}

async function toggleSound() {
  if (!sound) return;
  const on = await sound.toggle();
  app.soundOn = on;
  if (dom.btnSound) dom.btnSound.setAttribute('aria-pressed', String(on));
  if (dom.soundLabel) dom.soundLabel.textContent = on ? '声音 开' : '声音';
  showToast(on ? '环境音效已开启 · 海浪、海风与 V12 引擎' : '环境音效已关闭', 2000);
}

function openHelp() {
  app.modalOpen = true;
  app.paused = true;
  app.keys.clear();
  resetPads();
  dom.helpModal.setAttribute('aria-hidden', 'false');
  setTimeout(() => dom.btnCloseHelp && dom.btnCloseHelp.focus(), 60);
}

function closeHelp() {
  app.modalOpen = false;
  app.paused = false;
  app.last = performance.now();
  dom.helpModal.setAttribute('aria-hidden', 'true');
  if (dom.btnHelp) dom.btnHelp.focus();
}

/* ========================================================================== *
 *  Input
 * ========================================================================== */
const DRIVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space']);
const TAKEOVER_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

function bindKeys() {
  window.addEventListener('keydown', (e) => {
    const code = e.code;
    if (app.modalOpen) {
      if (code === 'Escape') closeHelp();
      return;
    }
    // never intercept typing into a form control (not used by the scene, but be a good citizen)
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (app.phase === 'car' && DRIVE_CODES.has(code)) {
      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') e.preventDefault();
      app.keys.add(code);
      if (app.auto && TAKEOVER_CODES.has(code)) setAuto(false);
      return;
    }
    if (e.repeat) {
      if (code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight' || code === 'Space') e.preventDefault();
      return;
    }
    if (code === 'KeyH') {
      e.preventDefault();
      toggleUi();
      return;
    }
    if (code === 'KeyB') {
      e.preventDefault();
      toggleBars();
      return;
    }
    if (code === 'KeyC') {
      e.preventDefault();
      cycleCamera();
      return;
    }
    if (app.phase === 'bike') {
      const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(code);
      if (digit >= 0) {
        setStyle(STYLE_ORDER[digit]);
        return;
      }
      if (code === 'Space') e.preventDefault();
    } else if (app.phase === 'car') {
      const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(code);
      if (digit >= 0) {
        setCarCam(CAR_CAM_BUTTON_ORDER[digit]);
        return;
      }
      if (code === 'KeyF') {
        e.preventDefault();
        setAuto(!app.auto);
        return;
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    app.keys.delete(e.code);
  });
}

function manualInputs() {
  const k = app.keys, p = app.pads;
  const left = !!(p.left || k.has('KeyA') || k.has('ArrowLeft'));
  const right = !!(p.right || k.has('KeyD') || k.has('ArrowRight'));
  return {
    auto: false,
    throttle: (p.throttle || k.has('KeyW') || k.has('ArrowUp')) ? 1 : 0,
    brake: (p.brake || k.has('KeyS') || k.has('ArrowDown')) ? 1 : 0,
    steer: (left ? 1 : 0) - (right ? 1 : 0),
    boost: !!(p.boost || k.has('ShiftLeft') || k.has('ShiftRight')),
    handbrake: k.has('Space'),
  };
}

function bindPads() {
  if (!dom.padButtons) return;
  for (const btn of dom.padButtons) {
    const action = btn.getAttribute('data-pad');
    const press = (e) => {
      if (app.phase !== 'car') return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
      if (app.auto) setAuto(false, { silent: true });
      app.pads[action] = true;
      btn.classList.add('is-pressed');
      try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.preventDefault();
    };
    const release = (e) => {
      app.pads[action] = false;
      btn.classList.remove('is-pressed');
      try { if (e && e.pointerId !== undefined) btn.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', () => { app.pads[action] = false; btn.classList.remove('is-pressed'); });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

function cycleCamera() {
  if (app.phase === 'bike') {
    const idx = BIKE_CAM_ORDER.indexOf(app.bikeCam);
    setBikeCam(BIKE_CAM_ORDER[(idx + 1) % BIKE_CAM_ORDER.length]);
  } else if (app.phase === 'car') {
    const idx = CAR_CAM_ORDER.indexOf(app.carCam);
    setCarCam(CAR_CAM_ORDER[(idx + 1) % CAR_CAM_ORDER.length]);
  }
}

/* ========================================================================== *
 *  UI events
 * ========================================================================== */
function bindUI() {
  dom.rideCarBtn.addEventListener('click', () => {
    dom.rideCarBtn.blur();
    startTransition();
  });
  dom.bikeCamButtons.forEach((btn) => btn.addEventListener('click', () => setBikeCam(btn.getAttribute('data-bike-cam'))));
  dom.styleButtons.forEach((btn) => btn.addEventListener('click', () => setStyle(btn.getAttribute('data-style'))));
  dom.carCamButtons.forEach((btn) => btn.addEventListener('click', () => setCarCam(btn.getAttribute('data-car-cam'))));
  dom.cruiseButtons.forEach((btn) => btn.addEventListener('click', () => {
    if (!app.auto) return;
    setCruisePreset(btn.getAttribute('data-cruise'));
  }));
  dom.modeButtons.forEach((btn) => btn.addEventListener('click', () => {
    setAuto(btn.getAttribute('data-mode') === 'auto');
  }));
  dom.btnSound.addEventListener('click', toggleSound);
  dom.btnQuality.addEventListener('click', cycleQuality);
  dom.btnBars.addEventListener('click', () => toggleBars());
  dom.btnUi.addEventListener('click', () => toggleUi());
  dom.btnHelp.addEventListener('click', openHelp);
  dom.btnCloseHelp.addEventListener('click', closeHelp);
  dom.helpModal.querySelector('.modal__backdrop').addEventListener('click', closeHelp);
  dom.btnReplay.addEventListener('click', () => window.location.reload());
}

/* ========================================================================== *
 *  Helpers: driving pose / leg cycles
 * ========================================================================== */
function setWalkLegTargets(phase) {
  const stride = 0.285, lift = 0.115;
  const sn = Math.sin(phase), cs = Math.cos(phase);
  const liftL = Math.max(0, cs) * lift;
  const liftR = Math.max(0, -cs) * lift;
  _legLocalL.set(0.17, 0.065 + liftL, sn * stride);
  _legLocalR.set(-0.17, 0.065 + liftR, -sn * stride);
  pelican.setLegTargets(_legLocalL, _legLocalR, -Math.max(0, cs) * 0.36, -Math.max(0, -cs) * 0.36);
}

function applyRidePose(target, base, styleKey, time) {
  const b = app.bike;
  const sn = clamp(b.speed / 11.2, 0, 1);
  target.torsoLean = base.torsoLean + 0.011 * Math.sin(time * 2.1 + 0.4) - (styleKey === 'wheelie' ? 0.015 : 0);
  target.torsoRoll = (base.torsoRoll || 0) + 0.02 * Math.sin(time * 2.2 + 0.2) + (STYLES[styleKey].pedal > 0 ? 0.013 * Math.sin(b.crankAngle) * sn : 0);
  target.torsoYaw = 0.014 * Math.sin(time * 0.9);
  target.neckRotZ = 0.028 * Math.sin(time * 1.25 + 0.3);
  target.headRotY = 0.055 * Math.sin(time * 0.7);
  target.headRotZ = 0.014 * Math.sin(time * 1.8 + 0.6);
  target.headRotX = base.headRotX + 0.018 * Math.sin(time * 1.6 + 1.0);
  let flap, bend, rx;
  switch (styleKey) {
    case 'wheelie':
      flap = 0.12 * Math.sin(time * 2.6); bend = 0.07 * Math.sin(time * 2.6 + 0.4); rx = -0.04 * Math.sin(time * 2.1); break;
    case 'coast':
      flap = 0.125 * Math.sin(time * 1.9); bend = 0.06 * Math.sin(time * 1.9 + 0.7); rx = -0.035 * Math.sin(time * 1.7); break;
    case 'sprint':
      flap = 0.022 * Math.sin(time * 3.0 + 0.3); bend = 0.02 * Math.sin(time * 3.0); rx = 0.012 * Math.sin(time * 3.0); break;
    default:
      flap = 0.04 * Math.sin(time * 1.7 + 0.5); bend = 0.025 * Math.sin(time * 1.8); rx = 0.01 * Math.sin(time * 1.6);
  }
  target.sl_rx = base.sl_rx + rx; target.sr_rx = base.sr_rx + rx;
  target.sl_rz = base.sl_rz + flap; target.sr_rz = base.sr_rz - flap;
  target.el_rz = base.el_rz + bend; target.er_rz = base.er_rz - bend;
}

function updateRidingRig(dt, time, { styleKey = app.style, poseKey = STYLES[app.style].pose } = {}) {
  const b = app.bike;
  bike.root.position.set(b.x, b.bobY || 0, b.z);
  bike.root.rotation.set(0, b.yaw, 0);
  bike.tilt.rotation.x = -b.pitch;
  bike.tilt.rotation.z = b.lean;
  bike.update(dt, { distance: b.distance, crankAngle: b.crankAngle, kickstand: b.kick });
  bike.root.updateMatrixWorld(true);

  bike.getRiderTransform(_riderPos, _riderQuat);
  pelican.root.position.copy(_riderPos);
  pelican.root.quaternion.copy(_riderQuat);
  pelican.root.scale.setScalar(1);
  pelican.root.updateMatrixWorld(true);

  bike.pedalAnchorL.getWorldPosition(_pedalL);
  bike.pedalAnchorR.getWorldPosition(_pedalR);
  _legLocalL.copy(_pedalL); pelican.root.worldToLocal(_legLocalL);
  _legLocalR.copy(_pedalR); pelican.root.worldToLocal(_legLocalR);
  pelican.setLegTargets(_legLocalL, _legLocalR, 0, 0);

  const base = PELICAN_POSES[poseKey];
  const target = { ...base };
  applyRidePose(target, base, styleKey, time);
  pelican.setPoseTarget(target);
  pelican.setCockpitView(false);

  _fwdWorld.set(Math.sin(b.yaw), 0, Math.cos(b.yaw));
  pelican.update(dt, time, {
    scarfDir: _fwdWorld,
    speedNorm: clamp(b.speed / 11.2, 0.18, 1),
    scarfVisible: true,
  });
  pelican.solveLegs();
}

function ensurePelicanInCar() {
  if (pelican.root.parent !== car.root) car.root.add(pelican.root);
  carSeatLocal(_seatPos);
  pelican.root.position.copy(_seatPos);
  pelican.root.quaternion.identity();
  pelican.root.scale.setScalar(CAR.seatScale);
}

/* ========================================================================== *
 *  PHASE: BIKE
 * ========================================================================== */
function updateBikePhase(dt, time) {
  const st = STYLES[app.style];
  const b = app.bike;
  if (keyLight) keyLight.intensity = damp(keyLight.intensity, 1.15, 3, dt);

  b.speed = damp(b.speed, st.speed, 1.55, dt);
  b.distance += b.speed * dt;
  const wheelRate = b.speed / BIKE.wheelRadius;
  b.crankRate = (wheelRate / 2.4) * st.pedal;
  b.crankAngle += b.crankRate * dt;
  b.cadence = b.crankRate * 9.5493;
  b.z += b.speed * dt;
  b.x = ROAD.bikeCenter;

  const speedFrac = clamp(b.speed / Math.max(0.1, st.speed), 0, 1);
  b.pitch = damp(b.pitch, st.wheelie * smoothstep(1.0, 3.2, b.speed), 3.0, dt);
  const leanTarget = st.lean * Math.sin(time * 0.85) + (app.style === 'wheelie' ? 0 : 0.006 * Math.sin(time * 1.7));
  b.lean = damp(b.lean, leanTarget, 3.2, dt);
  b.yaw = damp(b.yaw, 0.011 * Math.sin(time * 0.46), 2.0, dt);
  b.kick = 0;
  const bobTarget = st.pedal > 0
    ? st.bob * Math.sin(b.crankAngle * 2 + 0.35) * speedFrac
    : 0.006 * Math.sin(time * 1.8) * speedFrac;
  b.bobY = damp(b.bobY, bobTarget, 12, dt);

  // Keep the parked GT close enough to the bike for the transfer, and never let it
  // sit right beside the bike while the scene is skipping through the tiles.
  if (car.z < b.z - 16 || car.z > b.z + 80) {
    car.resetTo(ROAD.outerLane, b.z + 22, 0);
    car.auto = true;
    car.setCruisePreset(app.cruisePreset);
    car.lightLevel = 0;
    car.setDoorOpen(0);
    car.root.updateMatrixWorld(true);
    car.updateVisual(0, time, { engineOn: false });
  }

  updateRidingRig(dt, time, { styleKey: app.style, poseKey: st.pose });
}

/* ========================================================================== *
 *  PHASE: TRANSITION
 * ========================================================================== */
function startTransition() {
  if (app.phase !== 'bike') return;
  const b = app.bike;
  app.keys.clear();
  resetPads();

  const v0 = Math.max(0, b.speed);
  const decel = 16;
  const stopTime = v0 / decel;
  const stopDist = (v0 * v0) / (2 * decel);
  const tCut = Math.max(0.92, stopTime + 0.10);
  const startZ = b.z;
  const stopZ = startZ + stopDist;
  const carZ = stopZ + 5.2;
  const dismountDur = 0.72;
  const walkStart = tCut + dismountDur;
  const doorPoint = new THREE.Vector3(ROAD.outerLane + 1.62, 0, carZ + 0.32);
  const standPoint = new THREE.Vector3(b.x + 0.94, 0, stopZ + 0.13);
  const dx = doorPoint.x - standPoint.x;
  const dz = doorPoint.z - standPoint.z;
  const walkDist = Math.hypot(dx, dz);
  const walkSpeed = 2.9;
  const walkDur = walkDist / walkSpeed;
  const walkEnd = walkStart + walkDur;
  const enterAt = walkEnd + 0.48;
  const engineAt = enterAt + 0.95;
  const endAt = enterAt + 2.25;

  const tr = {
    t: 0, startZ, stopZ, carZ, v0, decel, stopTime, stopDist, tCut,
    baseDistance: b.distance,
    cutDone: false, shot: 1, shot3Started: false,
    dismountStart: tCut, dismountDur, walkStart, walkEnd, walkDur,
    walkDistRaw: walkDist, walkYaw: Math.atan2(dx, dz), doorPoint, standPoint,
    walkLegPhaseMax: walkDist / 0.74 * Math.PI,
    shot3Start: walkEnd - 0.6, enterAt, engineAt, endAt,
    entered: false, engineStarted: false,
    pelicanEntered: false,
    engineShake: 0,
    walkDir: new THREE.Vector3(dx / walkDist, 0, dz / walkDist),
    rideStartPos: new THREE.Vector3(), rideStartQuat: new THREE.Quaternion(),
    feetStartL: new THREE.Vector3(), feetStartR: new THREE.Vector3(),
  };
  app.transition = tr;
  app.phase = 'transition';
  document.body.dataset.phase = 'transition';
  document.body.classList.remove('boost-on');

  b.speed = v0;
  b.kick = 0;
  b.bobY = 0;
  car.setDoorOpen(0);

  // Shot 1 camera: low, close, on the road-side of the bike, tracking the brake.
  _camPos.set(b.x + 2.75, 1.24, b.z - 3.75);
  _camLook.set(b.x - 0.15, 1.31, b.z + 0.35);
  director.setScripted(_camPos, _camLook, 35, { snap: true, lambda: 8 });
  environment.setNearTrafficVisible(false);
  showCaption('TAKE 01 · THE BRAKE', '靠边 · 减速', 'THE BIKE STOPS BY THE SEA');
  updateModeUI();
}

function doTransitionCut(tr) {
  const b = app.bike;
  // Reveal the parked GT ahead of the stopped bike exactly on the film cut.
  car.resetTo(ROAD.outerLane, tr.carZ, 0);
  car.auto = true;
  car.cruisePreset = app.cruisePreset;
  car.lightLevel = 0;
  car.setDoorOpen(0);
  car.root.updateMatrixWorld(true);
  car.updateVisual(0, 0, { engineOn: false });

  // Foot positions at the moment of leaving the saddle.
  if (pelican.root.parent !== scene) scene.add(pelican.root);
  tr.rideStartPos.copy(pelican.root.position);
  tr.rideStartQuat.copy(pelican.root.quaternion);
  bike.root.updateMatrixWorld(true);
  bike.pedalAnchorL.getWorldPosition(tr.feetStartL);
  bike.pedalAnchorR.getWorldPosition(tr.feetStartR);

  b.z = tr.stopZ;
  b.speed = 0;
  b.distance = tr.baseDistance + tr.stopDist;
  b.pitch = 0;
  b.bobY = 0;

  tr.cutDone = true;
  tr.shot = 2;
  director.snap();
  showCaption('TAKE 02 · THE DISMOUNT', '下车 · 穿过暮色', 'HE LEAVES THE BIKE BEHIND');
}

function doTransitionEnter(tr) {
  tr.entered = true;
  tr.pelicanEntered = true;
  tr.shot = 4;
  ensurePelicanInCar();
  pelican.root.updateMatrixWorld(true);
  pelican.setCockpitView(true);
  pelican.setPoseTarget({ ...PELICAN_POSES.car });
  pelican.targetPose = { ...PELICAN_POSES.car };
  pelican.snapPose();
  carFootTargetsLocal(_footL, _footR);
  pelican.setLegTargets(_footL, _footR, 0.06, 0.06);
  pelican.root.updateMatrixWorld(true);
  pelican.update(0.016, app.time, { scarfDir: _fwdWorld.set(0, 0, 1), speedNorm: 0, scarfVisible: false });
  pelican.solveLegs();
  car.setDoorOpen(1);
  director.snap();
  showCaption('TAKE 04 · THE SEAT', '就位 · 握紧方向盘', "DRIVER'S SEAT");
}

function doEngineStart(tr) {
  tr.engineStarted = true;
  tr.engineShake = 1;
  showCaption('TAKE 05 · IGNITION', '点火 · 自动驾驶接管', 'AUTOPILOT ENGAGED');
}

function setShot1Camera(tr) {
  const b = app.bike;
  const e = smootherstep(0, 1, clamp(tr.t / Math.max(0.01, tr.tCut), 0, 1));
  _camPos.set(b.x + 2.75 - 0.22 * e, 1.24 + 0.10 * e, b.z - 3.75 + 0.38 * e);
  _camLook.set(b.x - 0.15, 1.31 + 0.02 * e, b.z + 0.35);
  director.setScripted(_camPos, _camLook, 35, { lambda: 9 });
}

function setShot2Camera(tr) {
  const pel = pelican.root.position;
  const k = clamp((tr.t - tr.dismountStart) / Math.max(0.01, tr.shot3Start - tr.dismountStart), 0, 1);
  _camPos.set(pel.x + 4.6 - 0.45 * k, 1.72 + 0.24 * k + 0.05 * Math.sin(tr.t * 0.8), pel.z - 5.9 + 1.05 * k);
  _camLook.set(pel.x - 0.9 - 0.5 * k, 1.02 + 0.10 * k, pel.z + 2.0 + 0.85 * k);
  director.setScripted(_camPos, _camLook, lerp(36, 33.5, k), { lambda: 7.5 });
}

function setShot3Camera(tr) {
  const e = smootherstep(0, 1, clamp((tr.t - tr.shot3Start) / Math.max(0.01, tr.enterAt - tr.shot3Start), 0, 1));
  car.root.updateMatrixWorld(true);
  // High three-quarter view over the open door so the pelican, the car and the
  // waiting driver's seat are all readable at once.
  _camPos.set(5.5 - 0.85 * e, 2.28 - 0.32 * e, 4.15 - 0.8 * e);
  _camLook.set(0.95, 1.03, 0.35);
  car.root.localToWorld(_camPos);
  car.root.localToWorld(_camLook);
  director.setScripted(_camPos, _camLook, 40 - 2.5 * e, { lambda: 7.5 });
}

function setShot4Camera(tr) {
  const e = smootherstep(0, 1, clamp((tr.t - tr.enterAt) / Math.max(0.01, tr.endAt - tr.enterAt), 0, 1));
  car.root.updateMatrixWorld(true);
  // Once the pelican is in the seat we cut to the driver's own point of view:
  // wing-hands settle on the wheel, the gauges wake up, and the engine catches.
  const eyex = 0.415;
  const eyez = -0.15 + 0.07 * e;
  const eyey = 1.275 + 0.004 * Math.sin(tr.t * 1.4) + 0.0015 * tr.engineShake * Math.sin(tr.t * 48);
  const pitch = lerp(-0.128, -0.10, e);
  _camPos.set(eyex, eyey, eyez);
  _camLook.set(eyex, eyey + Math.sin(pitch) * 8, eyez + Math.cos(pitch) * 8);
  car.root.localToWorld(_camPos);
  car.root.localToWorld(_camLook);
  director.setScripted(_camPos, _camLook, lerp(63, 61, e), { lambda: 8 });
}

function updatePelicanDuringTransfer(dt, time, tr) {
  const t = tr.t;
  if (t < tr.walkStart) {
    // ---- dismount hop ----
    const u = clamp((t - tr.dismountStart) / tr.dismountDur, 0, 1);
    const s = smootherstep(0, 1, u);
    const hop = Math.sin(Math.PI * clamp(u * 1.04, 0, 1)) * 0.34;
    const start = tr.rideStartPos;
    pelican.root.position.set(
      lerp(start.x, tr.standPoint.x, s),
      lerp(start.y, 0, smoothstep(0.0, 0.82, u)) + hop,
      lerp(start.z, tr.standPoint.z, s),
    );
    _e1.set(0, tr.walkYaw, 0);
    _q2.setFromEuler(_e1);
    _q1.copy(tr.rideStartQuat);
    pelican.root.quaternion.copy(_q1.slerp(_q2, smoothstep(0.0, 0.82, u)));
    pelican.root.scale.setScalar(1);
    pelican.root.updateMatrixWorld(true);

    // feet interpolate from the pedals to the ground; targets are local to the hopping body
    const ct = Math.cos(tr.walkYaw), st = Math.sin(tr.walkYaw);
    _s1.set(tr.standPoint.x + ct * 0.17, 0.065, tr.standPoint.z - st * 0.17);
    _s2.set(tr.standPoint.x - ct * 0.17, 0.065, tr.standPoint.z + st * 0.17);
    _w1.lerpVectors(tr.feetStartL, _s1, s);
    _w2.lerpVectors(tr.feetStartR, _s2, s);
    const footHop = Math.sin(Math.PI * clamp(u * 1.04, 0, 1)) * 0.18;
    _w1.y += footHop; _w2.y += footHop;
    pelican.root.worldToLocal(_w1);
    pelican.root.worldToLocal(_w2);
    pelican.setLegTargets(_w1, _w2, -0.28 * Math.sin(Math.PI * u), -0.28 * Math.sin(Math.PI * u));

    const base = PELICAN_POSES.walk;
    const target = { ...base };
    const spread = Math.sin(Math.PI * clamp(u * 1.08, 0, 1));
    target.torsoLean = base.torsoLean + 0.07 * spread;
    target.torsoRoll = 0.07 * spread * Math.sin(u * Math.PI * 2.0);
    target.torsoYaw = 0.04 * Math.sin(u * Math.PI);
    target.headRotX = base.headRotX - 0.06 * spread;
    target.headRotY = 0.08 * Math.sin(u * Math.PI);
    target.sl_rz = base.sl_rz + 0.44 * spread;
    target.sr_rz = base.sr_rz - 0.44 * spread;
    target.el_rz = base.el_rz + 0.12 * spread;
    target.er_rz = base.er_rz - 0.12 * spread;
    pelican.setPoseTarget(target);
    pelican.setCockpitView(false);
    _fwdWorld.set(Math.sin(tr.walkYaw), 0, Math.cos(tr.walkYaw));
    pelican.update(dt, time, { scarfDir: _fwdWorld, speedNorm: 0.24, scarfVisible: true });
    pelican.solveLegs();
  } else if (t < tr.walkEnd) {
    // ---- walk towards the door ----
    const u = clamp((t - tr.walkStart) / tr.walkDur, 0, 1);
    const s = smootherstep(0, 1, u);
    const turn = smoothstep(0.84, 1.0, u);
    const yaw = lerp(tr.walkYaw, -Math.PI / 2, turn);
    pelican.root.position.set(
      lerp(tr.standPoint.x, tr.doorPoint.x, s),
      0,
      lerp(tr.standPoint.z, tr.doorPoint.z, s),
    );
    pelican.root.rotation.set(0, yaw, 0);
    pelican.root.scale.setScalar(1);
    pelican.root.updateMatrixWorld(true);

    const phase = s * tr.walkLegPhaseMax;
    setWalkLegTargets(phase);
    const base = PELICAN_POSES.walk;
    const target = { ...base };
    target.torsoLean = 0.08 + 0.018 * Math.sin(phase * 2.0);
    target.torsoRoll = 0.038 * Math.sin(phase) + 0.014 * Math.sin(phase * 2.0);
    target.torsoYaw = 0.055 * Math.sin(phase + 0.3);
    target.neckRotZ = 0.03 * Math.sin(phase + 0.4);
    target.headRotX = base.headRotX + 0.024 * Math.sin(phase * 2.0);
    target.headRotY = 0.05 * Math.sin(phase * 0.5) + 0.09 * turn;
    target.headRotZ = 0.012 * Math.sin(phase);
    target.sl_rz = base.sl_rz + 0.13 + 0.09 * Math.sin(phase * 2.0);
    target.sr_rz = base.sr_rz - 0.13 - 0.09 * Math.sin(phase * 2.0);
    target.el_rz = base.el_rz + 0.05 * Math.sin(phase * 2.0 + 0.5);
    target.er_rz = base.er_rz - 0.05 * Math.sin(phase * 2.0 + 0.5);
    pelican.setPoseTarget(target);
    pelican.setCockpitView(false);
    _fwdWorld.copy(tr.walkDir);
    pelican.update(dt, time, { scarfDir: _fwdWorld, speedNorm: 0.28, scarfVisible: true });
    pelican.solveLegs();
  } else {
    // ---- arrive, turn to the door and step in ----
    const u = clamp((t - tr.walkEnd) / Math.max(0.01, tr.enterAt - tr.walkEnd), 0, 1);
    const s = smootherstep(0, 1, u);
    pelican.root.position.set(tr.doorPoint.x - 0.33 * s, 0.035 * Math.sin(Math.PI * s), tr.doorPoint.z + 0.12 * s);
    const yaw = -Math.PI / 2 + 0.07 * Math.sin(Math.PI * s);
    pelican.root.rotation.set(0, yaw, 0);
    pelican.root.scale.setScalar(1);
    pelican.root.updateMatrixWorld(true);

    // blend from the last walking pose to standing, with a small step into the door
    const phaseEnd = tr.walkLegPhaseMax;
    const sn = Math.sin(phaseEnd), cs = Math.cos(phaseEnd);
    _legLocalL.set(0.17, 0.065 + Math.max(0, cs) * 0.115 * (1 - s), sn * 0.285 * (1 - s) - 0.07 * s);
    _legLocalR.set(-0.17, 0.065 + Math.max(0, -cs) * 0.115 * (1 - s), -sn * 0.285 * (1 - s) + 0.02 * s);
    pelican.setLegTargets(_legLocalL, _legLocalR, -Math.max(0, cs) * 0.36 * (1 - s), -Math.max(0, -cs) * 0.36 * (1 - s));

    const base = PELICAN_POSES.stand;
    const target = { ...base };
    target.torsoLean = lerp(0.08, base.torsoLean, s) + 0.045 * s;
    target.torsoRoll = 0.02 * Math.sin(u * Math.PI * 2) * (1 - s);
    target.torsoYaw = 0.09 * s;
    target.headRotY = 0.10 * s;
    target.headRotX = base.headRotX + 0.025 * s;
    target.sl_rz = base.sl_rz + 0.2 * (1 - s);
    target.sr_rz = base.sr_rz - 0.2 * (1 - s);
    pelican.setPoseTarget(target);
    pelican.setCockpitView(false);
    _fwdWorld.copy(tr.walkDir);
    pelican.update(dt, time, { scarfDir: _fwdWorld, speedNorm: lerp(0.25, 0.1, s), scarfVisible: true });
    pelican.solveLegs();
  }
}

function updatePelicanInCarShot(dt, time, tr) {
  ensurePelicanInCar();
  carFootTargetsLocal(_footL, _footR);
  pelican.setLegTargets(_footL, _footR, 0.06, 0.06);

  const look = tr.t < tr.engineAt + 0.22;
  const base = look ? PELICAN_POSES.carLook : PELICAN_POSES.car;
  const target = { ...base };
  const settle = smoothstep(tr.enterAt, tr.enterAt + 0.7, tr.t);
  target.torsoLean = base.torsoLean + 0.012 * Math.sin(time * 1.5) - 0.02 * (1 - settle);
  target.torsoRoll = 0.009 * Math.sin(time * 1.2) + 0.02 * (1 - settle) * Math.sin(tr.t * 3.4);
  target.sl_rx = base.sl_rx + 0.012 * Math.sin(time * 1.7) + 0.05 * (1 - settle);
  target.sr_rx = base.sr_rx + 0.012 * Math.sin(time * 1.7 + 0.6) + 0.05 * (1 - settle);
  if (tr.engineStarted) {
    const dtE = tr.t - tr.engineAt;
    const bounce = Math.exp(-dtE * 3.2);
    target.headRotX = base.headRotX + 0.055 * bounce * Math.sin(dtE * 15.0);
    target.torsoLean += 0.022 * bounce * Math.sin(dtE * 19.0);
    target.headRotY = base.headRotY + 0.05 * bounce * Math.sin(dtE * 6.0);
  }
  pelican.setPoseTarget(target);
  pelican.setCockpitView(true);
  pelican.root.updateMatrixWorld(true);
  pelican.update(dt, time, { scarfDir: _fwdWorld.set(0, 0, 1), speedNorm: 0, scarfVisible: false });
  pelican.solveLegs();
}

function updateTransition(dt, time) {
  const tr = app.transition;
  if (!tr) return;
  tr.t += dt;
  const t = tr.t;
  const b = app.bike;
  const st0 = STYLES[app.style];
  if (keyLight) keyLight.intensity = damp(keyLight.intensity, tr.entered ? 0.76 : 1.02, 3.5, dt);

  // ---- cut 1: the bike has stopped, reveal the parked car and start the dismount ----
  if (!tr.cutDone && t >= tr.tCut) {
    doTransitionCut(tr);
  }
  if (tr.cutDone && !tr.shot3Started && t >= tr.shot3Start) {
    tr.shot3Started = true;
    tr.shot = 3;
    director.snap();
    showCaption('TAKE 03 · THE DRIVER’S DOOR', '开门 · 驾驶座', 'THE GRAND TOURER AWAITS');
  }
  if (tr.cutDone && !tr.entered && t >= tr.enterAt) {
    doTransitionEnter(tr);
  }
  if (tr.entered && !tr.engineStarted && t >= tr.engineAt) {
    doEngineStart(tr);
  }
  if (tr.entered && t >= tr.endAt) {
    finishTransition(false);
    return;
  }

  if (!tr.cutDone) {
    // -------- Shot 1: braking on the bike --------
    const elapsed = Math.min(t, tr.stopTime);
    b.speed = Math.max(0, tr.v0 - tr.decel * elapsed);
    b.z = tr.startZ + tr.v0 * elapsed - 0.5 * tr.decel * elapsed * elapsed;
    b.x = ROAD.bikeCenter;
    b.distance = tr.baseDistance + Math.max(0, b.z - tr.startZ);
    b.crankRate = (b.speed / BIKE.wheelRadius / 2.4) * st0.pedal;
    b.crankAngle += b.crankRate * dt;
    b.cadence = b.crankRate * 9.5493;
    b.pitch = damp(b.pitch, 0, 4.5, dt);
    b.lean = damp(b.lean, 0.004 * Math.sin(time * 1.2), 4.0, dt);
    b.yaw = damp(b.yaw, 0, 3.5, dt);
    b.kick = damp(b.kick, 0, 5, dt);
    b.bobY = damp(b.bobY, 0, 8, dt);
    updateRidingRig(dt, time, { styleKey: app.style, poseKey: 'ride' });
    car.updateVisual(dt, time, { engineOn: false });
    setShot1Camera(tr);
  } else {
    // -------- bike is parked on its kickstand --------
    b.speed = 0;
    b.crankRate = 0;
    b.cadence = 0;
    b.bobY = 0;
    b.pitch = damp(b.pitch, 0, 6, dt);
    b.yaw = damp(b.yaw, 0, 4, dt);
    b.kick = damp(b.kick, 1, 4.2, dt);
    b.lean = damp(b.lean, -0.062 * b.kick, 4.0, dt);
    bike.root.position.set(b.x, 0, b.z);
    bike.root.rotation.set(0, b.yaw, 0);
    bike.tilt.rotation.x = -b.pitch;
    bike.tilt.rotation.z = b.lean;
    bike.update(dt, { distance: b.distance, crankAngle: b.crankAngle, kickstand: b.kick });

    if (!tr.entered) {
      updatePelicanDuringTransfer(dt, time, tr);
      const door = smoothstep(tr.walkEnd - 1.0, tr.walkEnd - 0.42, t);
      car.setDoorOpen(clamp(door, 0, 1));
      car.updateVisual(dt, time, { engineOn: false });
      if (t < tr.shot3Start) setShot2Camera(tr);
      else setShot3Camera(tr);
    } else {
      const door = 1 - smoothstep(tr.enterAt, tr.enterAt + 0.5, t);
      car.setDoorOpen(door);
      const engineOn = tr.engineStarted;
      if (engineOn) tr.engineShake = Math.max(0, tr.engineShake - dt * 1.8);
      // car engine light ramp, dashboard glow, start-button pulse
      car.updateVisual(dt, time, { engineOn });
      updatePelicanInCarShot(dt, time, tr);
      setShot4Camera(tr);
    }
  }
}

function transitionShake() {
  const tr = app.transition;
  if (!tr) return 0;
  if (tr.entered) {
    const e = tr.engineStarted ? 0.0025 + 0.06 * Math.exp(-(tr.t - tr.engineAt) * 4.2) : 0.0018;
    return e;
  }
  return 0.004;
}

function finishTransition(force) {
  const tr = app.transition;
  if (!tr && !force) return;
  app.phase = 'car';
  app.transition = null;
  app.auto = true;
  app.carCam = 'cockpit';
  app.engineOn = true;
  document.body.dataset.phase = 'car';
  document.body.dataset.auto = 'true';
  document.body.classList.remove('boost-on');
  resetPads();
  app.keys.clear();

  // snap the car to its parked transform and prepare for driving
  car.setDoorOpen(0);
  car.doorOpen = 0;
  car.doorL.rotation.y = 0;
  car.doorR.rotation.y = 0;
  car.auto = true;
  car.throttleInput = 0;
  car.brakeInput = 0;
  car.steerInput = 0;
  car.boost = 0;
  car.speed = 0;
  car.accel = 0;
  car.setCruisePreset(app.cruisePreset);
  car.root.position.set(car.x, 0, car.z);
  car.root.rotation.y = car.heading;
  car.root.updateMatrixWorld(true);

  ensurePelicanInCar();
  pelican.setCockpitView(true);
  pelican.targetPose = { ...PELICAN_POSES.car };
  pelican.snapPose();
  carFootTargetsLocal(_footL, _footR);
  pelican.setLegTargets(_footL, _footR, 0.05, 0.05);
  pelican.root.updateMatrixWorld(true);
  pelican.update(0.016, app.time, { scarfDir: _fwdWorld.set(Math.sin(car.heading), 0, Math.cos(car.heading)), speedNorm: 0, scarfVisible: false });
  pelican.solveLegs();

  environment.setNearTrafficVisible(true);
  director.setPhase('car');
  director.scripted = false;
  director.inputEnabled = true;
  director.setView('cockpit', { snap: true });
  director.userAz = 0; director.userEl = 0; director.userZoom = 1;

  dom.sceneLabel.textContent = '第 02 幕 · 黄金海岸大道';
  syncCarUi();
  updateModeUI();
  updateHud(true);
  showToast('换乘完成 · 自动驾驶已接管', 2400);
}

/* ========================================================================== *
 *  PHASE: CAR
 * ========================================================================== */
function updateSeatedPelican(dt, time) {
  ensurePelicanInCar();
  carFootTargetsLocal(_footL, _footR);
  pelican.setLegTargets(_footL, _footR, 0.05, 0.05);

  const base = PELICAN_POSES.car;
  const target = { ...base };
  const sn = clamp(Math.abs(car.speed) / 45, 0, 1);
  const steer = car.steerInput;
  target.torsoLean = base.torsoLean + clamp(car.accel * 0.0018, -0.035, 0.035) + 0.009 * Math.sin(time * 1.4);
  target.torsoRoll = clamp(-steer * 0.055 * sn, -0.055, 0.055) + 0.008 * Math.sin(time * 2.2);
  target.torsoYaw = clamp(steer * 0.03 * sn, -0.035, 0.035);
  const lookAmount = app.carCam === 'cockpit' ? 0 : 1;
  if (app.carCam === 'cabin') {
    // Three-quarter glance back towards the passenger-side camera.
    target.headRotY = 0.68 + 0.05 * Math.sin(time * 0.6);
    target.headRotZ = -0.035 + 0.02 * Math.sin(time * 0.45);
  } else {
    target.headRotY = lookAmount * (Math.sin(time * 0.37) * 0.07 + 0.02);
    target.headRotZ = lookAmount * 0.012 * Math.sin(time * 0.6);
  }
  target.headRotX = base.headRotX + 0.012 * Math.sin(time * 1.9) * (1 + sn);
  target.sl_rx = base.sl_rx + 0.03 * Math.sin(time * 1.8) + steer * 0.035;
  target.sr_rx = base.sr_rx + 0.03 * Math.sin(time * 1.8 + 0.7) + steer * 0.035;
  target.el_rx = base.el_rx + 0.018 * Math.sin(time * 7.0) * sn;
  target.er_rx = base.er_rx + 0.018 * Math.sin(time * 7.0 + 0.4) * sn;
  pelican.setPoseTarget(target);
  pelican.setCockpitView(app.carCam === 'cockpit');
  pelican.root.updateMatrixWorld(true);
  pelican.update(dt, time, {
    scarfDir: _fwdWorld.set(Math.sin(car.heading), 0, Math.cos(car.heading)),
    speedNorm: sn,
    scarfVisible: false,
  });
  pelican.solveLegs();
}

function updateCarPhase(dt, time) {
  if (keyLight) keyLight.intensity = damp(keyLight.intensity, 0.84, 3, dt);
  const man = manualInputs();
  const input = app.auto
    ? { auto: true, cruiseSpeed: car.cruiseSpeed }
    : { auto: false, throttle: man.throttle, brake: man.brake, steer: man.steer, boost: man.boost, handbrake: man.handbrake };
  car.update(dt, input);
  car.updateVisual(dt, time, { engineOn: true });
  environment.update(dt, car.z, time);
  updateSeatedPelican(dt, time);
  document.body.classList.toggle('boost-on', !app.auto && man.throttle > 0.3 && car.boost > 0.35);

  const ctx = { phase: 'car', car, styleShake: 0, shake: 0 };
  director.update(dt, time, ctx);
  atmosphere.update(dt, time, camera, car.z);
  updateSunLight(car.x + Math.sin(car.heading) * 4, car.z + Math.cos(car.heading) * 4, 1.0);
  if (sound) sound.update(dt, { phase: 'car', speed: car.speed, boost: car.boost, engine: 1 });
}

/* ========================================================================== *
 *  HUD
 * ========================================================================== */
function updateHud(force = false) {
  if (!force) {
    app.hudTimer += 0.016;
    if (app.hudTimer < 0.075) return;
    app.hudTimer = 0;
  }
  const phase = app.phase;
  if (phase === 'bike') {
    const b = app.bike;
    setText(dom.bikeSpeed, String(Math.round(Math.max(0, b.speed) * 3.6)));
    setText(dom.bikeCadence, String(Math.round(b.cadence || 0)));
    setText(dom.bikeDistance, (b.distance / 1000).toFixed(2));
    setText(dom.bikeStyleMini, STYLES[app.style].mini);
  } else if (phase === 'car') {
    const kmh = Math.round(Math.abs(car.speed) * 3.6);
    setText(dom.carSpeed, String(kmh));
    const frac = clamp(kmh / 220, 0, 1);
    if (dom.speedoArc.__lastFrac !== frac) {
      dom.speedoArc.style.strokeDashoffset = String(100 - frac * 100);
      dom.speedoArc.__lastFrac = frac;
    }
    dom.speedoArc.classList.toggle('is-fast', kmh > 145);
    let gear = 'D';
    if (!app.auto) {
      if (car.speed < -0.4) gear = 'R';
      else if (Math.abs(car.speed) < 0.35 && manualInputs().throttle < 0.1) gear = 'N';
    }
    setText(dom.gearIndicator, gear);
    setText(dom.cruiseModeLabel, app.auto ? `AUTOPILOT · ${Math.round(car.cruiseSpeed * 3.6)}` : `MANUAL · ${Math.round(Math.abs(car.speed) * 3.6)}`);
  }
}

/* ========================================================================== *
 *  Main loop
 * ========================================================================== */
function update(dt, time) {
  if (app.phase === 'bike') {
    updateBikePhase(dt, time);
    environment.update(dt, app.bike.z, time);
    director.update(dt, time, { phase: 'bike', bike, styleShake: STYLES[app.style].shake });
    atmosphere.update(dt, time, camera, app.bike.z);
    updateSunLight(app.bike.x + 1.6, app.bike.z + 3.0, 2.0);
    if (sound) sound.update(dt, { phase: 'bike', speed: app.bike.speed, engine: 0 });
  } else if (app.phase === 'transition') {
    updateTransition(dt, time);
    if (app.phase === 'transition') {
      const tr = app.transition;
      environment.update(dt, app.bike.z, time);
      director.update(dt, time, { phase: 'transition', shake: transitionShake() });
      atmosphere.update(dt, time, camera, app.bike.z);
      if (tr && tr.entered) {
        updateSunLight(car.x, car.z, 0.5);
      } else {
        updateSunLight(app.bike.x + 2.0, app.bike.z + 2.5, 1.5);
      }
      if (sound) {
        const engineOn = !!(tr && tr.entered && tr.engineStarted);
        sound.update(dt, { phase: engineOn ? 'car' : 'transition', speed: 0, engine: engineOn ? 1 : 0 });
      }
      return;
    }
    // transition just finished in this frame; fall through to car update
  }
  if (app.phase === 'car') {
    updateCarPhase(dt, time);
  }
}

function render() {
  if (!composer) return;
  composer.render();
}

function updatePerf(rawDt) {
  if (app.qualityPinned || app.modalOpen || app.phase === 'transition' || document.hidden) return;
  if (rawDt <= 0 || rawDt > 0.2) return;
  app.perf.frames++;
  app.perf.elapsed += rawDt;
  if (app.perf.elapsed >= 4.5) {
    const fps = app.perf.frames / app.perf.elapsed;
    app.perf.frames = 0;
    app.perf.elapsed = 0;
    if (fps < 25 && app.perf.downgrades < 2) {
      const idx = QUALITY_ORDER.indexOf(app.quality);
      if (idx < QUALITY_ORDER.length - 1) {
        const next = QUALITY_ORDER[idx + 1];
        app.perf.downgrades++;
        applyQuality(next);
        showToast(`帧率偏低，已自动切换到「${QUALITIES[next].label}」画质`, 2600);
      }
    }
  }
}

let _prevNow = 0;
function loop(now) {
  requestAnimationFrame(loop);
  if (!app.last) app.last = now;
  const rawDt = Math.max(0, (now - app.last) / 1000);
  app.last = now;
  const dt = app.paused ? 0 : Math.min(rawDt, 0.05);
  if (!app.paused) {
    app.time += dt;
    update(dt, app.time);
    updateHud(false);
    if (sound && app.soundOn) {
      // engine/wind values are already updated inside phase handlers
    }
  }
  updatePerf(rawDt);
  render();
}

/* ========================================================================== *
 *  Go!
 * ========================================================================== */
boot().catch((err) => {
  console.error(err);
  showFatal(err);
});
