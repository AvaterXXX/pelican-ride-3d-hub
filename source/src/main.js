import './style.css';
import { OdysseyScene } from './scene.js';

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const experience = $('#experience');
const state = { phase: 'cycle', speedLevel: 1, driveMode: 'auto', cameraMode: 'director', paused: false, transitioning: false, sound: false };
let scene;
let toastTimer;

function toast(message) {
  const element = $('#toast');
  element.querySelector('span').textContent = message;
  element.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove('visible'), 2700);
}

function updateCameraUI(mode) {
  state.cameraMode = mode;
  $$('[data-camera]').forEach((button) => {
    const active = button.dataset.camera === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const interior = state.phase === 'car' && mode === 'close';
  experience.classList.toggle('interior-mode', interior);
  const hint = $('#view-hint span');
  if (interior) hint.textContent = '车内第一人称 · 前方就是远方';
  else if (state.phase === 'car' && state.driveMode === 'manual') hint.innerHTML = 'W / S 加减速<span class="hint-dot">·</span>A / D 转向';
  else hint.innerHTML = '拖动旋转<span class="hint-dot">·</span>滚轮缩放';
}

function updateDrivingUI() {
  const manual = state.driveMode === 'manual';
  experience.classList.toggle('manual-mode', manual);
  $$('[data-drive]').forEach((button) => {
    const active = button.dataset.drive === state.driveMode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  $('#primary-label').textContent = manual ? '恢复自动驾驶' : '手动接管';
  $('#primary-action').classList.toggle('manual-active', manual);
  $('#primary-key').textContent = 'M';
  $('#manual-controls').classList.toggle('hidden', !manual || state.transitioning);
  $('#mode-status').textContent = manual ? '人工驾驶中' : '自动驾驶中';
  $('#speed-caption').textContent = manual ? 'MANUAL CONTROL' : 'AUTOPILOT ACTIVE';
  $('#dock-subtitle').innerHTML = `<span></span>${manual ? '你已接管方向盘' : '自动驾驶系统已启动'}`;
  updateCameraUI(state.cameraMode);
}

function updatePhaseUI() {
  const car = state.phase === 'car';
  experience.classList.toggle('car-mode', car);
  $('#chapter-label').textContent = car ? 'CHAPTER 02 · THE GRAND TOUR' : 'CHAPTER 01 · THE COASTAL RUN';
  $('#hero-title').innerHTML = car ? '不止远方，<br />尽在掌握<span>。</span>' : '生而会飞，<br />偏爱骑行<span>。</span>';
  $('#hero-description').innerHTML = car ? '把海风留在身后，把方向握在手中。<br />自动驾驶，或由你亲自接管。' : '日落、海风，和一只不按常理出行的鹈鹕。<br />下一段旅程，由你掌镜。';
  $('#dock-eyebrow').textContent = car ? 'THE ROAD IS YOURS.' : 'YOUR RIDE. YOUR FILM.';
  $('#dock-title').textContent = car ? '公路驾驶舱' : '骑行控制台';
  $('#speed-label').innerHTML = `${car ? '驾驶速度' : '骑行节奏'}<span>01</span>`;
  $('#action-label').innerHTML = `${car ? '驾驶模式' : '鹈鹕动作'}<span>02</span>`;
  $('#cycle-action-wrap').classList.toggle('hidden', car);
  $('#drive-options').classList.toggle('hidden', !car);
  $('#return-cycle').classList.toggle('hidden', !car);
  $('#cycle-tab').classList.toggle('active', !car);
  $('#car-tab').classList.toggle('active', car);
  $('#cycle-tab').setAttribute('aria-pressed', String(!car));
  $('#car-tab').setAttribute('aria-pressed', String(car));
  const speedNames = car ? ['舒适', '巡航', '运动'] : ['悠游', '巡航', '疾驰'];
  $$('[data-speed]').forEach((button) => { button.querySelector('span').textContent = speedNames[Number(button.dataset.speed)]; });
  const cameraNames = car ? { director: '跟拍', free: '自由', close: '车内', hood: '车头' } : { director: '导演', free: '自由', close: '特写' };
  $$('[data-camera]').forEach((button) => {
    const name = cameraNames[button.dataset.camera];
    button.querySelector('span').textContent = name;
    button.title = `${name}镜头`;
    button.setAttribute('aria-label', `${name}镜头`);
    button.classList.toggle('hidden', button.dataset.camera === 'hood' && !car);
  });
  $('.camera-control').classList.toggle('four-cameras', car);
  if (car) updateDrivingUI();
  else {
    state.driveMode = 'auto';
    $('#primary-label').textContent = '驾车出发';
    $('#primary-key').textContent = 'C';
    $('#primary-action').classList.remove('manual-active');
    $('#mode-status').textContent = '自在骑行中';
    $('#speed-caption').textContent = 'CRUISING SPEED';
    $('#dock-subtitle').innerHTML = '<span></span>所有系统，准备就绪';
    $('#manual-controls').classList.add('hidden');
    updateCameraUI(state.cameraMode);
  }
}

function setControlsDisabled(disabled) {
  $$('.control-dock button, .control-dock select').forEach((control) => { control.disabled = disabled; });
}

function changePhase(destination) {
  if (state.transitioning || destination === state.phase) return;
  if (state.paused) togglePause();
  if (!scene?.startTransition(destination)) return;
}

function toggleDriveMode(mode) {
  if (state.phase !== 'car' || state.transitioning) return;
  state.driveMode = mode || (state.driveMode === 'auto' ? 'manual' : 'auto');
  scene.setDrivingMode(state.driveMode);
  updateDrivingUI();
  toast(state.driveMode === 'manual' ? '你已接管方向盘 · W / S 加减速，A / D 转向' : '自动驾驶已恢复，享受沿途风景');
}

function togglePause() {
  if (!scene) return;
  state.paused = !state.paused;
  scene.setPaused(state.paused);
  experience.classList.toggle('paused', state.paused);
  $('#pause-toggle').setAttribute('aria-pressed', String(state.paused));
  $('#pause-toggle').setAttribute('aria-label', state.paused ? '继续动画' : '暂停动画');
  $('#pause-toggle use').setAttribute('href', state.paused ? '#i-play' : '#i-pause');
  $('#mode-status').textContent = state.paused ? '时间已暂停' : state.phase === 'cycle' ? '自在骑行中' : state.driveMode === 'manual' ? '人工驾驶中' : '自动驾驶中';
}

class Soundscape {
  async toggle() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error('当前浏览器不支持环境声音');
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.context.destination);
      const buffer = this.context.createBuffer(1, this.context.sampleRate * 4, this.context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = this.context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = this.context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      const wind = this.context.createGain();
      wind.gain.value = 0.1;
      noise.connect(filter).connect(wind).connect(this.master);
      noise.start();
      [110, 164.81, 220].forEach((frequency, index) => {
        const oscillator = this.context.createOscillator();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        const gain = this.context.createGain();
        gain.gain.value = 0.014 / (index + 1);
        oscillator.connect(gain).connect(this.master);
        oscillator.start();
      });
    }
    await this.context.resume();
    this.enabled = !this.enabled;
    this.master.gain.setTargetAtTime(this.enabled ? 0.42 : 0, this.context.currentTime, 0.35);
    return this.enabled;
  }
}

const soundscape = new Soundscape();

try {
  scene = new OdysseyScene($('#scene'), {
    onReady: () => $('#loading-screen').classList.add('loaded'),
    onTelemetry: ({ speed, phase }) => {
      $('#speed-value').textContent = String(speed).padStart(3, '0');
      $('#speed-fill').style.width = `${Math.min(100, speed / (phase === 'cycle' ? 40 : 165) * 100)}%`;
    },
    onCameraChange: updateCameraUI,
    onTransition: (stage, value) => {
      if (stage === 'start') {
        state.transitioning = true;
        setControlsDisabled(true);
        $('#transition-overlay').classList.remove('hidden');
        $('#transition-text').textContent = value === 'car' ? '正在下车' : '离开驾驶位';
        $('#manual-controls').classList.add('hidden');
      } else if (stage === 'stage') {
        $('#transition-text').textContent = value;
      } else if (stage === 'complete') {
        state.phase = value;
        state.transitioning = false;
        state.driveMode = 'auto';
        setControlsDisabled(false);
        $('#transition-overlay').classList.add('hidden');
        updatePhaseUI();
        toast(value === 'car' ? '新篇章：公路驰骋。自动驾驶已开启' : '回到自行车上，继续追风');
      }
    },
  });
  if (import.meta.env.DEV) window.__pelicanOdyssey = scene;
} catch (error) {
  console.error(error);
  $('#loading-screen').innerHTML = '<div class="loader-bird">P<span>·</span>O</div><span>3D 场景暂时无法启动</span><small>请使用支持 WebGL 的现代浏览器并开启硬件加速</small>';
}

$$('[data-speed]').forEach((button) => button.addEventListener('click', () => {
  state.speedLevel = Number(button.dataset.speed);
  scene?.setSpeedLevel(state.speedLevel);
  $$('[data-speed]').forEach((option) => {
    option.classList.toggle('active', option === button);
    option.setAttribute('aria-pressed', String(option === button));
  });
}));

$('#cycle-action').addEventListener('change', (event) => {
  scene?.setAction(event.target.value);
  const names = { pedal: '自由踩踏', coast: '张开双翼', stand: '站立骑行', wave: '挥手致意' };
  toast(`鹈鹕动作 · ${names[event.target.value]}`);
});

$$('[data-camera]').forEach((button) => button.addEventListener('click', () => scene?.setCameraMode(button.dataset.camera)));
$$('[data-drive]').forEach((button) => button.addEventListener('click', () => toggleDriveMode(button.dataset.drive)));
$('#primary-action').addEventListener('click', () => state.phase === 'cycle' ? changePhase('car') : toggleDriveMode());
$('#return-cycle').addEventListener('click', () => changePhase('cycle'));
$('#cycle-tab').addEventListener('click', () => changePhase('cycle'));
$('#car-tab').addEventListener('click', () => changePhase('car'));

$$('[data-atmosphere]').forEach((button) => button.addEventListener('click', () => {
  const atmosphere = button.dataset.atmosphere;
  scene?.setAtmosphere(atmosphere);
  $$('[data-atmosphere]').forEach((option) => {
    option.classList.toggle('active', option === button);
    option.setAttribute('aria-pressed', String(option === button));
  });
  $('#atmosphere-time').textContent = { sunset: '18:42', blue: '19:16', night: '21:08' }[atmosphere];
  experience.dataset.atmosphere = atmosphere;
}));

$('#zoom-in').addEventListener('click', () => scene?.nudgeCamera(1));
$('#zoom-out').addEventListener('click', () => scene?.nudgeCamera(-1));
$('#camera-reset').addEventListener('click', () => {
  scene?.resetCamera();
  toast('已回到导演镜头');
});
$('#pause-toggle').addEventListener('click', togglePause);

$('#sound-toggle').addEventListener('click', async () => {
  try {
    state.sound = await soundscape.toggle();
    $('#sound-toggle').setAttribute('aria-pressed', String(state.sound));
    $('#sound-toggle').setAttribute('aria-label', state.sound ? '关闭环境声音' : '开启环境声音');
    $('#sound-toggle span').textContent = state.sound ? '声音开启' : '声音关闭';
    $('#sound-toggle use').setAttribute('href', state.sound ? '#i-sound' : '#i-muted');
  } catch (error) { toast(error.message); }
});

$('#fullscreen-toggle').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else toast('当前浏览器不支持全屏，可使用影院遮幅模式');
  } catch { toast('无法进入全屏，可使用影院遮幅模式'); }
});

$('#film-mode').addEventListener('click', () => {
  const active = experience.classList.toggle('cinema-mode');
  toast(active ? '影院遮幅已开启' : '影院遮幅已关闭');
});

$('#snapshot').addEventListener('click', async () => {
  if (!scene) return;
  const blob = await scene.saveSnapshot();
  if (!blob) return toast('画面保存失败，请重试');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pelican-odyssey-${new Date().toISOString().slice(0, 10)}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('这一帧已保存为 PNG 图片');
});

const helpDialog = $('#help-dialog');
$('#help-open').addEventListener('click', () => helpDialog.showModal());
$('#help-close').addEventListener('click', () => helpDialog.close());
$('#help-start').addEventListener('click', () => helpDialog.close());
helpDialog.addEventListener('click', (event) => {
  const rect = helpDialog.getBoundingClientRect();
  if (event.target === helpDialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) helpDialog.close();
});

function isDrivingKey(code) {
  return { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'brake', ArrowDown: 'brake', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' }[code];
}

window.addEventListener('keydown', (event) => {
  if (helpDialog.open || ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName) || !scene) return;
  const drivingControl = isDrivingKey(event.code);
  if (state.phase === 'car' && drivingControl && !state.transitioning) {
    event.preventDefault();
    if (state.driveMode !== 'manual') toggleDriveMode('manual');
    scene.setControl(drivingControl, true);
    return;
  }
  if (event.code === 'Space') {
    event.preventDefault();
    if (state.phase === 'car' && state.driveMode === 'manual') scene.setControl('brake', true);
    else if (!event.repeat) togglePause();
  } else if (event.code === 'KeyC' && state.phase === 'cycle' && !event.repeat) changePhase('car');
  else if (event.code === 'KeyM' && state.phase === 'car' && !event.repeat) toggleDriveMode();
  else if (event.code === 'KeyR' && !event.repeat) scene.resetCamera();
  else if (event.code === 'KeyV' && !event.repeat && !state.transitioning) {
    const modes = state.phase === 'car' ? ['director', 'free', 'hood', 'close'] : ['director', 'free', 'close'];
    scene.setCameraMode(modes[(modes.indexOf(state.cameraMode) + 1) % modes.length]);
  }
});

window.addEventListener('keyup', (event) => {
  const control = isDrivingKey(event.code);
  if (control) scene?.setControl(control, false);
  if (event.code === 'Space' && state.phase === 'car' && state.driveMode === 'manual') scene?.setControl('brake', false);
});
window.addEventListener('blur', () => {
  ['forward', 'brake', 'left', 'right'].forEach((control) => scene?.setControl(control, false));
});

$$('[data-control]').forEach((button) => {
  button.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    button.classList.add('pressed');
    scene?.setControl(button.dataset.control, true);
  });
  const release = () => {
    button.classList.remove('pressed');
    scene?.setControl(button.dataset.control, false);
  };
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
});

updatePhaseUI();
