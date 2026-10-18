import { CAM } from './camera.js';
import { MODE } from './rig.js';
import { clamp, damp } from './util.js';

const BIKE_ACTIONS = [
  { id: 'cruise', label: '定速巡航', icon: '◐' },
  { id: 'sprint', label: '冲刺加速', icon: '»' },
  { id: 'stand', label: '站姿骑行', icon: '⇧' },
  { id: 'cheer', label: '振翅欢呼', icon: '✦' },
  { id: 'wheelie', label: '翘头特技', icon: '↗' },
  { id: 'wobble', label: '蛇形摇摆', icon: '≈' },
];

const CAR_ACTIONS = [
  { id: 'drift', label: '甩尾漂移', icon: '↯' },
  { id: 'boost', label: '氮气冲刺', icon: '⚡' },
  { id: 'horn', label: '鸣笛', icon: '♪' },
];

export class UI {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('ui');
    this.scenePhase = 'bike';
    this.input = { throttle: 0, brake: 0, steer: 0, steerPad: 0, touchThrottle: 0, touchBrake: 0, keys: {}, manualIntent: false };
    this.el = {};

    this._build();
    this._bindKeys();
    this._bindTouch();
  }

  _build() {
    const app = this.app;
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="brand">
          <div class="brand-mark">PELICAN<span>·</span>RIDE</div>
          <div class="brand-sub">TAKE THE LONG WAY HOME</div>
        </div>
        <div class="hud-top-right">
          <div class="pill" id="fps">-- FPS</div>
          <div class="pill" id="mode-pill">骑行</div>
        </div>
      </div>

      <div class="env-hud" id="env-hud">
        <span class="env-icon" id="env-icon">☼</span>
        <div class="env-copy">
          <span class="env-title">环境光线 · TIME</span>
          <span class="env-time"><span id="env-time">17:24</span><em id="env-phase">黄金时刻</em></span>
        </div>
        <input class="env-slider" id="env-slider" type="range" min="0" max="24" step="0.05" value="17.4" aria-label="时间与光线" />
        <div class="env-chips">
          <button class="env-chip" data-hour="12.2">白昼</button>
          <button class="env-chip" data-hour="17.4">黄金</button>
          <button class="env-chip" data-hour="18.75">黄昏</button>
          <button class="env-chip" data-hour="21.4">星夜</button>
        </div>
        <button class="env-cycle" id="env-cycle" title="切换时段 (N)">↻</button>
      </div>

      <div class="side left" id="panel-left">
        <div class="bike-block">
          <div class="panel-title">骑行操作 <span class="dim">BIKE</span></div>
          <div class="btn-grid" id="bike-actions"></div>
          <div class="panel-divider"></div>
        </div>
        <div class="panel-title" id="cam-title">主镜头 <span class="dim">CAMERA</span></div>
        <div class="cam-list" id="bike-cams"></div>
        <div class="cam-list" id="car-cams" style="display:none"></div>
      </div>

      <div class="side right" id="panel-right">
        <div class="panel-title" id="right-title">驾驶控制 <span class="dim">DRIVE</span></div>
        <div class="car-only" id="car-panel">
          <div class="autopilot-row">
            <button class="ap-btn" id="btn-ap">
              <span class="ap-dot"></span><span id="ap-label">自动驾驶</span>
            </button>
            <div class="ap-hint" id="ap-hint">AI 正在接管方向盘</div>
          </div>
          <div class="btn-grid" id="car-actions"></div>
          <div class="telemetry">
            <div class="tel"><span class="tel-k">速度</span><span class="tel-v" id="tel-speed">0</span><span class="tel-u">km/h</span></div>
            <div class="tel"><span class="tel-k">转速</span><span class="tel-v" id="tel-rpm">0</span><span class="tel-u">rpm</span></div>
            <div class="tel"><span class="tel-k">档位</span><span class="tel-v" id="tel-gear">N</span></div>
          </div>
          <div class="drive-keys">
            <span class="key">W</span>油门 <span class="key">S</span>刹车
            <span class="sep">·</span>
            <span class="key">A</span><span class="key">D</span>转向
            <span class="sep">·</span>
            <span class="key">P</span>自动驾驶
          </div>
        </div>
        <div class="bike-only" id="bike-hint">
          <div class="hint-line">拖拽画面旋转视角</div>
          <div class="hint-line">滚轮缩放 · 右键无障碍</div>
        </div>
      </div>

      <div class="action-cta">
        <button class="cta" id="btn-cta">
          <span class="cta-icon">➜</span>
          <span class="cta-text">
            <span class="cta-main" id="cta-main">骑车 → 开车</span>
            <span class="cta-sub" id="cta-sub">下车 · 走两步 · 钻进跑车</span>
          </span>
        </button>
      </div>

      <div class="manual-hud" id="manual-hud">
        <div class="pad" id="pad-steer">
          <div class="pad-ring"></div>
          <div class="pad-knob" id="pad-knob"></div>
          <span class="pad-lbl l">◀</span><span class="pad-lbl r">▶</span>
        </div>
        <div class="pedals">
          <button class="pedal gas" id="pedal-gas">油门<small>W / ↑</small></button>
          <button class="pedal brk" id="pedal-brake">刹车<small>S / ↓</small></button>
        </div>
      </div>

      <div class="hint-bar" id="hint-bar">
        <span class="key">SPACE</span> 切换载具 &nbsp;·&nbsp;
        <span class="key">1-9</span> 切换镜头 &nbsp;·&nbsp;
        <span class="key">WASD</span> 手动驾驶 &nbsp;·&nbsp;
        <span class="key">P</span> 自动驾驶 &nbsp;·&nbsp;
        <span class="key">N</span> 昼夜 &nbsp;·&nbsp;
        <span class="key">H</span> 隐藏界面
      </div>

      <div class="build-credit"><span class="bc-star">✦</span>由 <b>DeepSeek V4.1 Flash 1017</b> 构建 · 构建周期约 16 小时 · 估算成本约 US$0.44</div>

      <div class="toast" id="toast"></div>
      <div class="fade" id="fade"></div>
      <div class="grain-overlay"></div>
    `;

    this.el.cta = document.getElementById('btn-cta');
    this.el.ctaMain = document.getElementById('cta-main');
    this.el.ctaSub = document.getElementById('cta-sub');
    this.el.ctaIcon = this.el.cta.querySelector('.cta-icon');
    this.el.bikeActions = document.getElementById('bike-actions');
    this.el.carActions = document.getElementById('car-actions');
    this.el.bikeCams = document.getElementById('bike-cams');
    this.el.carCams = document.getElementById('car-cams');
    this.el.apLabel = document.getElementById('ap-label');
    this.el.apHint = document.getElementById('ap-hint');
    this.el.apBtn = document.getElementById('btn-ap');
    this.el.telSpeed = document.getElementById('tel-speed');
    this.el.telRpm = document.getElementById('tel-rpm');
    this.el.telGear = document.getElementById('tel-gear');
    this.el.fps = document.getElementById('fps');
    this.el.modePill = document.getElementById('mode-pill');
    this.el.toast = document.getElementById('toast');
    this.el.fade = document.getElementById('fade');
    this.el.manualHud = document.getElementById('manual-hud');
    this.el.rightTitle = document.getElementById('right-title');
    this.el.padKnob = document.getElementById('pad-knob');
    this.el.pad = document.getElementById('pad-steer');
    this.el.pedalGas = document.getElementById('pedal-gas');
    this.el.pedalBrake = document.getElementById('pedal-brake');
    this.el.envHud = document.getElementById('env-hud');
    this.el.envIcon = document.getElementById('env-icon');
    this.el.envTime = document.getElementById('env-time');
    this.el.envPhase = document.getElementById('env-phase');
    this.el.envSlider = document.getElementById('env-slider');
    this.el.envChips = [...document.querySelectorAll('.env-chip')];

    /* bike actions */
    for (const a of BIKE_ACTIONS) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.innerHTML = `<span class="ic">${a.icon}</span><span class="lb">${a.label}</span>`;
      b.dataset.action = a.id;
      b.addEventListener('click', () => {
        this.app.audio.resume();
        this.app.doAction(a.id);
        b.classList.add('flash');
        setTimeout(() => b.classList.remove('flash'), 220);
        if (a.id === 'cruise') b.classList.toggle('on', !!this.app.rig.actions.cruise);
      });
      this.el.bikeActions.appendChild(b);
    }
    for (const a of CAR_ACTIONS) {
      const b = document.createElement('button');
      b.className = 'btn wide';
      b.innerHTML = `<span class="ic">${a.icon}</span><span class="lb">${a.label}</span>`;
      b.addEventListener('click', () => {
        this.app.audio.resume();
        this.app.doAction(a.id);
      });
      this.el.carActions.appendChild(b);
    }

    /* camera lists */
    const mkCam = (list, host, target) => {
      for (const c of list) {
        const b = document.createElement('button');
        b.className = 'cam-btn';
        b.dataset.cam = c.id;
        b.innerHTML = `<span class="cam-dot"></span><span class="cam-lb">${c.label}</span><span class="cam-hint">${c.hint}</span>`;
        b.addEventListener('click', () => {
          this.app.setCameraMode(c.id);
          this.toast(c.label);
        });
        host.appendChild(b);
      }
    };
    mkCam(CAM.bike, this.el.bikeCams, 'bike');
    mkCam(CAM.car, this.el.carCams, 'car');

    this.el.cta.addEventListener('click', () => {
      this.app.audio.resume();
      this.app.toggleEnterCar();
    });
    this.el.apBtn.addEventListener('click', () => {
      this.app.audio.resume();
      this.app.toggleAutopilot();
    });

    /* time of day */
    this.el.envSlider.addEventListener('input', (e) => {
      this.app.audio.resume();
      this.app.setTimeOfDay(parseFloat(e.target.value));
    });
    for (const chip of this.el.envChips) {
      chip.addEventListener('click', () => {
        this.app.audio.resume();
        this.app.audio.click();
        this.app.setTimeOfDay(parseFloat(chip.dataset.hour));
      });
    }
    document.getElementById('env-cycle').addEventListener('click', () => {
      this.app.audio.resume();
      this.app.cycleTimePreset();
    });
    this.setTime(this.app.timeHour);
  }

  setTime(hour) {
    const hh = ((hour % 24) + 24) % 24;
    const h = Math.floor(hh);
    const m = Math.floor((hh - h) * 60);
    this.el.envTime.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    this.el.envSlider.value = hh.toFixed(2);
    let phase = '白昼', icon = '☼';
    if (hh < 5.4) { phase = '星夜'; icon = '☾'; }
    else if (hh < 7.1) { phase = '黎明'; icon = '◑'; }
    else if (hh < 16.4) { phase = '白昼'; icon = '☼'; }
    else if (hh < 18.5) { phase = '黄金时刻'; icon = '◐'; }
    else if (hh < 20.1) { phase = '黄昏'; icon = '◒'; }
    else { phase = '星夜'; icon = '☾'; }
    this.el.envPhase.textContent = phase;
    this.el.envIcon.textContent = icon;
    this.el.envHud.classList.toggle('night', hh >= 19 || hh < 5.5);
    for (const chip of this.el.envChips) {
      const target = parseFloat(chip.dataset.hour);
      chip.classList.toggle('on', Math.abs(target - hh) < 0.9);
    }
  }

  _bindKeys() {
    const keys = this.input.keys;
    const down = (e) => {
      const k = e.key.toLowerCase();
      keys[k] = true;
      if (k === ' ') {
        e.preventDefault();
        this.app.toggleEnterCar();
      }
      if (k === 'p' && this.app.rig.mode === MODE.CAR) {
        this.app.toggleAutopilot();
        this.toast(this.app.rig.carState.autopilot ? '自动驾驶已开启' : '手动驾驶 · WASD 接管');
      }
      if (k === 'n') {
        this.app.cycleTimePreset();
        this.toast(this.el.envPhase.textContent + ' · ' + this.el.envTime.textContent);
      }
      if (k === 'm') { this.app.audio.setMuted(!this.app.audio.muted); }
      if (k === 'h') document.body.classList.toggle('ui-hidden');
      if (k >= '1' && k <= '9') {
        const list = this.app.rig.mode === MODE.CAR ? CAM.car : CAM.bike;
        const idx = parseInt(k, 10) - 1;
        if (list[idx]) { this.app.setCameraMode(list[idx].id); this.toast(list[idx].label); }
      }
      if (k === 'c') this.app.setCameraMode('cinematic');
      if (k === 'o') this.app.setCameraMode('orbit');
    };
    addEventListener('keydown', down);
    addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  }

  _bindTouch() {
    const pad = this.el.pad;
    const knob = this.el.padKnob;
    let active = false;
    let pid = null;
    const setFromEvent = (e) => {
      const r = pad.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = clamp((e.clientX - cx) / (r.width / 2), -1, 1);
      const dy = clamp((e.clientY - cy) / (r.height / 2), -1, 1);
      this.input.steerPad = dx;
      knob.style.transform = `translate(${dx * 22}px, ${dy * 22}px)`;
    };
    pad.addEventListener('pointerdown', (e) => {
      active = true; pid = e.pointerId;
      pad.setPointerCapture(pid);
      setFromEvent(e);
      e.preventDefault();
    });
    pad.addEventListener('pointermove', (e) => { if (active) setFromEvent(e); });
    const up = () => {
      active = false;
      this.input.steerPad = 0;
      knob.style.transform = 'translate(0,0)';
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);

    const hold = (el, key) => {
      const on = (e) => { this.input[key] = 1; el.classList.add('down'); };
      const off = () => { this.input[key] = 0; el.classList.remove('down'); };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointerleave', off);
      el.addEventListener('pointercancel', off);
    };
    hold(this.el.pedalGas, 'touchThrottle');
    hold(this.el.pedalBrake, 'touchBrake');
  }

  tickInput(dt) {
    const k = this.input.keys;
    const touchThr = this.input.touchThrottle || 0;
    const touchBrk = this.input.touchBrake || 0;

    const wantT = (k['w'] || k['arrowup']) ? 1 : 0;
    const wantB = (k['s'] || k['arrowdown']) ? 1 : 0;
    this.input.throttle = Math.max(wantT, touchThr);
    this.input.brake = Math.max(wantB, touchBrk);

    const keySteer = (k['arrowright'] || k['d'] ? 1 : 0) - (k['arrowleft'] || k['a'] ? 1 : 0);
    const touchSteer = this.input.steerPad || 0;
    this.input.steer = clamp(keySteer + touchSteer, -1, 1);

    // A/D are genuine steering keys. Any of them (or W/S) while the AI has the
    // wheel immediately hands control back to the player.
    this.input.manualIntent = this.app.rig.mode === MODE.CAR &&
      !!(wantT || wantB || keySteer !== 0 || Math.abs(touchSteer) > 0.15 || touchThr || touchBrk);
  }

  updateStats(fps) {
    this.el.fps.textContent = `${fps.toFixed(0)} FPS`;
  }

  setScenePhase(phase) {
    this.scenePhase = phase;
  }

  syncAutopilot() {
    const ap = this.app.rig.carState.autopilot;
    this.el.apLabel.textContent = ap ? '自动驾驶中' : '手动驾驶中';
    this.el.apBtn.classList.toggle('on', ap);
    this.el.apHint.textContent = ap ? 'AI 正在接管方向盘 · 按 P 或 WASD 接管' : '你已接管 · WASD / 方向盘操作';
    this.el.manualHud.classList.toggle('show', !ap);
  }

  syncCamButtons() {
    const mode = this.app.camRig.mode;
    for (const b of document.querySelectorAll('.cam-btn')) {
      b.classList.toggle('on', b.dataset.cam === mode);
    }
  }

  toast(text) {
    const t = this.el.toast;
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('show'), 1400);
  }

  update(dt, rig, kind) {
    const car = kind === 'car';
    this.root.classList.toggle('car-mode', car);
    this.root.classList.toggle('bike-mode', !car);

    // swap the camera list with the vehicle
    this.el.bikeCams.style.display = car ? 'none' : 'flex';
    this.el.carCams.style.display = car ? 'flex' : 'none';
    this.el.rightTitle.querySelector('.dim').textContent = car ? 'DRIVE' : 'BIKE';
    document.getElementById('cam-title').firstChild.textContent = car ? '车内 / 车外视角 ' : '主镜头 ';

    const autopilot = rig.carState.autopilot;
    this.el.apBtn.classList.toggle('on', autopilot);
    this.el.apLabel.textContent = autopilot ? '自动驾驶中' : '手动驾驶中';
    this.el.apHint.textContent = autopilot ? 'AI 正在接管方向盘 · 按 P 或 WASD 接管' : '你已接管 · WASD / 方向盘操作';

    // CTA label
    if (rig.mode === MODE.BIKE) {
      this.el.ctaMain.textContent = '骑车 → 开车';
      this.el.ctaSub.textContent = '下车 · 走两步 · 钻进跑车';
      this.el.ctaIcon.textContent = '➜';
      this.el.modePill.textContent = '骑行 · BICYCLE';
      this.el.rightTitle.innerHTML = '骑行提示 <span class="dim">BIKE</span>';
    } else if (rig.mode === MODE.CAR) {
      this.el.ctaMain.textContent = '下车回到自行车';
      this.el.ctaSub.textContent = autopilot ? '自动巡航中 · 点击下车' : '手动驾驶中 · 点击下车';
      this.el.ctaIcon.textContent = '⏻';
      this.el.modePill.textContent = autopilot ? '自动驾驶 · CRUISE' : '手动驾驶 · MANUAL';
      this.el.rightTitle.innerHTML = '驾驶控制 <span class="dim">DRIVE</span>';
    } else {
      this.el.ctaMain.textContent = '转场中…';
      this.el.ctaSub.textContent = rig.mode === MODE.GETTING_OUT ? '鹈鹕正在回到自行车' : '鹈鹕正在换乘跑车';
      this.el.modePill.textContent = '转场 · TRANSITION';
      this.el.rightTitle.innerHTML = '转场 <span class="dim">TRANSITION</span>';
    }

    // telemetry
    if (car && this.el.telSpeed) {
      const kmh = rig.carState.speed * 3.6;
      this.el.telSpeed.textContent = kmh.toFixed(0);
      this.el.telRpm.textContent = (900 + rig.carState.speed * 110).toFixed(0);
      const gear = rig.carState.speed < 0.5 ? 'N' : String(Math.min(7, 1 + Math.floor(rig.carState.speed / 7)));
      this.el.telGear.textContent = gear;
    }

    this.el.manualHud.classList.toggle('show', rig.mode === MODE.CAR && !autopilot);
    this.syncCamButtons();
  }
}
