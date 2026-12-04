import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { SoundEngine } from './audio/SoundEngine.js';
import { Environment } from './world/Environment.js';
import { RoadSystem } from './world/RoadSystem.js';
import { Pelican } from './entities/Pelican.js';
import { Bicycle, BIKE_ACTIONS } from './entities/Bicycle.js';
import { Supercar } from './entities/Supercar.js';
import { ParticleSystem } from './entities/ParticleSystem.js';
import { CameraDirector, BIKE_CAMERAS, CAR_CAMERAS } from './camera/CameraDirector.js';

// Smooth cubic easing helper
function easeInOut(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

class HollywoodPelicanApp {
  constructor() {
    this.container = document.getElementById('canvas-container');

    // Scene & Hollywood ACES Filmic renderer
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.12, 1400);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.container.appendChild(this.renderer.domElement);

    // Post-processing: Tasteful Hollywood Bloom (high threshold so white feathers & ocean never blow out!)
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.26, // strength
      0.42, // radius
      1.05  // threshold
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Core subsystems
    this.sound = new SoundEngine();
    this.environment = new Environment(this.scene, this.renderer, this.sound);
    this.road = new RoadSystem(this.scene);
    this.particles = new ParticleSystem(this.scene);
    this.cameraDirector = new CameraDirector(this.camera, this.renderer.domElement);

    // Hero actors
    this.bicycle = new Bicycle();
    this.supercar = new Supercar();
    this.pelican = new Pelican();

    this.scene.add(this.bicycle.root);
    this.scene.add(this.supercar.root);
    this.scene.add(this.pelican.root);

    // Sync initial atmosphere styling across road & supercar
    const preset = this.environment.getPreset();
    this.road.setAtmosphereStyle(preset);
    this.supercar.setAtmosphereStyle(preset);

    // Simulation state
    this.worldDist = 0;
    this.mode = 'bicycle'; // 'bicycle' | 'transition_to_car' | 'car' | 'transition_to_bike'
    this.slowMo = false;
    this.timeScale = 1.0;

    // Pre-compile all shaders (including supercar cockpit) upfront so vehicle handoff is stutter-free!
    this.renderer.compile(this.scene, this.camera);

    // Relative mileage positions for seamless one-take vehicle handoffs!
    this.bikeS = 0;
    this.carS = 180; // Initially parked/hidden down the road until transition
    this.supercar.root.visible = false;

    // Transition cutscene state
    this.trans = {
      timer: 0,
      flags: {},
      startBikeX: 0,
      targetBikeX: 1.9,
      carParkedX: 4.5,
      cameraFocus: new THREE.Vector3(),
      cameraYaw: -0.6,
      cameraPitch: 0.22,
      cameraDist: 5.5,
      fov: 46
    };

    this.lastBikeCam = 'cinematic';
    this.lastCarCam = 'car_chase';
    this.bannerTimer = 0;
    this.hudHidden = false;

    this._initUI();
    this._bindKeyboard();
    this._setupResize();

    // Opening Hollywood title card!
    this.showBanner('PACIFIC COAST HIGHWAY · GOLDEN HOUR', 'PELECANUS: COASTAL ESCAPE', 3.4);

    // Start loop
    this.clock = new THREE.Clock();
    this.animate();
  }

  showBanner(sub, title, duration = 2.6) {
    const el = document.getElementById('cinematic-banner');
    document.getElementById('banner-sub').textContent = sub;
    document.getElementById('banner-title').textContent = title;
    el.classList.add('show');
    this.bannerTimer = duration;
  }

  _initUI() {
    // Unlock Web Audio on first user interaction anywhere
    const unlockAudio = () => {
      this.sound.init();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);

    // Populate camera preset buttons
    const bikeCamList = document.getElementById('bike-camera-list');
    BIKE_CAMERAS.forEach((cam) => {
      const btn = document.createElement('button');
      btn.className = `cam-btn${cam.id === this.cameraDirector.mode ? ' active' : ''}`;
      btn.dataset.cam = cam.id;
      btn.textContent = cam.label;
      btn.addEventListener('click', () => this.selectCamera(cam.id));
      bikeCamList.appendChild(btn);
    });

    const carExtList = document.getElementById('car-ext-camera-list');
    const carIntList = document.getElementById('car-int-camera-list');
    CAR_CAMERAS.forEach((cam) => {
      const btn = document.createElement('button');
      btn.className = `cam-btn ${cam.group === 'interior' ? 'interior' : ''}`;
      btn.dataset.cam = cam.id;
      btn.textContent = cam.label;
      btn.addEventListener('click', () => this.selectCamera(cam.id));
      (cam.group === 'interior' ? carIntList : carExtList).appendChild(btn);
    });

    // Quick bottom car camera buttons
    document.querySelectorAll('[data-quick-cam]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectCamera(btn.dataset.quickCam));
    });

    // Atmosphere presets
    document.querySelectorAll('[data-atmo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.atmo;
        const preset = this.environment.setAtmosphere(key);
        this.road.setAtmosphereStyle(preset);
        this.supercar.setAtmosphereStyle(preset);
        document.querySelectorAll('[data-atmo]').forEach((b) => b.classList.toggle('active', b === btn));
        this.showBanner('ATMOSPHERE SHIFT', `${preset.name} · 好莱坞摄影预设`, 1.9);
      });
    });

    // Top bar toggles
    document.getElementById('btn-slowmo').addEventListener('click', () => this.toggleSlowMo());
    document.getElementById('btn-letterbox').addEventListener('click', (e) => {
      const isOff = document.body.classList.toggle('no-letterbox');
      e.currentTarget.classList.toggle('active', !isOff);
    });
    document.getElementById('btn-sunglasses').addEventListener('click', (e) => {
      const next = !this.pelican.sunglassesEnabled;
      this.pelican.setSunglasses(next);
      e.currentTarget.classList.toggle('active', next);
    });
    document.getElementById('btn-sound').addEventListener('click', (e) => {
      this.sound.init();
      const muted = this.sound.toggleMute();
      e.currentTarget.textContent = muted ? '🔇 已静音' : '🔊 音效';
      e.currentTarget.classList.toggle('active', !muted);
    });
    document.getElementById('btn-toggle-hud').addEventListener('click', () => this.setHudHidden(true));
    document.getElementById('btn-restore-hud').addEventListener('click', () => this.setHudHidden(false));
    document.getElementById('btn-reset-cam').addEventListener('click', () => this.cameraDirector.resetUserOffsets());

    // Bike speed slider
    const slider = document.getElementById('bike-speed-slider');
    const speedVal = document.getElementById('bike-speed-val');
    slider.addEventListener('input', () => {
      const v = parseFloat(slider.value);
      this.bicycle.setSpeedMultiplier(v);
      speedVal.textContent = `${v.toFixed(1)}x`;
    });

    // Mini action controls
    document.getElementById('btn-honk').addEventListener('click', () => this.triggerHornOrCall());
    document.getElementById('btn-shake').addEventListener('click', (e) => {
      this.cameraDirector.shakeEnabled = !this.cameraDirector.shakeEnabled;
      e.currentTarget.classList.toggle('active', this.cameraDirector.shakeEnabled);
    });
    document.getElementById('btn-highbeams').addEventListener('click', (e) => {
      const next = !this.supercar.highBeams;
      this.supercar.setHighBeams(next);
      e.currentTarget.classList.toggle('active', next);
    });

    // Bicycle stunt action deck
    document.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => this.selectBikeAction(btn.dataset.action));
    });

    // Hero Vehicle Switch Button (Bike <-> Supercar!)
    document.getElementById('btn-switch-vehicle').addEventListener('click', () => {
      this.sound.init();
      if (this.mode === 'bicycle') {
        this.startTransitionToCar();
      } else if (this.mode === 'car') {
        this.startTransitionToBike();
      }
    });

    // Autopilot vs Manual Takeover toggle buttons
    document.getElementById('btn-autopilot').addEventListener('click', () => this.setDrivingMode(true));
    document.getElementById('btn-manual').addEventListener('click', () => this.setDrivingMode(false));

    // Car quick nitro & horn
    const qNitro = document.getElementById('btn-quick-nitro');
    const startNitro = () => { this.supercar.controls.nitro = true; qNitro.classList.add('active'); };
    const stopNitro = () => { this.supercar.controls.nitro = false; qNitro.classList.remove('active'); };
    qNitro.addEventListener('pointerdown', startNitro);
    qNitro.addEventListener('pointerup', stopNitro);
    qNitro.addEventListener('pointerleave', stopNitro);
    document.getElementById('btn-quick-horn').addEventListener('click', () => this.triggerHornOrCall());

    // On-screen interactive touch/mouse drive pad
    document.querySelectorAll('.pad-key[data-key]').forEach((btn) => {
      const k = btn.dataset.key;
      const down = (e) => {
        e.preventDefault();
        if (this.mode === 'car' && this.supercar.autopilot && k !== 'nitro') {
          this.setDrivingMode(false, true);
        }
        this.supercar.controls[k] = true;
        btn.classList.add('pressed');
      };
      const up = () => {
        this.supercar.controls[k] = false;
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    });
  }

  _bindKeyboard() {
    const driveMap = {
      KeyW: 'throttle', ArrowUp: 'throttle',
      KeyS: 'brake', ArrowDown: 'brake',
      KeyA: 'left', ArrowLeft: 'left',
      KeyD: 'right', ArrowRight: 'right',
      Space: 'drift',
      ShiftLeft: 'nitro', ShiftRight: 'nitro'
    };

    const actionKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'];
    const actionIds = ['cruise', 'sprint', 'wheelie', 'nohands', 'jump', 'drift', 'stoppie'];

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;

      // Car driving controls -> auto takeover if pressing WASD / Arrows while in Autopilot!
      const mapped = driveMap[e.code];
      if (mapped) {
        if (this.mode === 'car') {
          if (e.code === 'Space') e.preventDefault();
          if (this.supercar.autopilot && mapped !== 'nitro') {
            this.setDrivingMode(false, true);
          }
          this.supercar.controls[mapped] = true;
          this._syncPadKeyVisual(mapped, true);
        }
        return;
      }

      // Bike actions 1..7
      const aIdx = actionKeys.indexOf(e.code);
      if (aIdx !== -1 && this.mode === 'bicycle') {
        this.selectBikeAction(actionIds[aIdx]);
        return;
      }

      if (e.code === 'KeyV') {
        if (this.mode === 'bicycle') this.startTransitionToCar();
        else if (this.mode === 'car') this.startTransitionToBike();
      } else if (e.code === 'KeyC') {
        this.cycleCamera();
      } else if (e.code === 'KeyP' && this.mode === 'car') {
        this.setDrivingMode(!this.supercar.autopilot);
      } else if (e.code === 'KeyT') {
        this.toggleSlowMo();
      } else if (e.code === 'KeyL') {
        document.getElementById('btn-letterbox').click();
      } else if (e.code === 'KeyG') {
        document.getElementById('btn-sunglasses').click();
      } else if (e.code === 'KeyM') {
        document.getElementById('btn-sound').click();
      } else if (e.code === 'KeyH') {
        this.setHudHidden(!this.hudHidden);
      } else if (e.code === 'KeyB') {
        this.triggerHornOrCall();
      } else if (e.code === 'KeyF' && this.mode === 'car') {
        document.getElementById('btn-highbeams').click();
      }
    });

    window.addEventListener('keyup', (e) => {
      const mapped = driveMap[e.code];
      if (mapped) {
        this.supercar.controls[mapped] = false;
        this._syncPadKeyVisual(mapped, false);
      }
    });
  }

  _syncPadKeyVisual(keyName, pressed) {
    const btn = document.querySelector(`.pad-key[data-key="${keyName}"]`);
    if (btn) btn.classList.toggle('pressed', pressed);
  }

  _setupResize() {
    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
    });
  }

  setHudHidden(hidden) {
    this.hudHidden = hidden;
    document.body.classList.toggle('hud-hidden', hidden);
    document.getElementById('btn-restore-hud').classList.toggle('hidden', !hidden);
  }

  toggleSlowMo() {
    this.slowMo = !this.slowMo;
    document.getElementById('btn-slowmo').classList.toggle('active', this.slowMo);
    this.sound.playCinematicBoom();
    this.showBanner(
      this.slowMo ? 'BULLET TIME ENGAGED' : 'REAL-TIME RESUMED',
      this.slowMo ? '0.28x 电影子弹时间' : '恢复正常流速',
      1.6
    );
  }

  triggerHornOrCall() {
    this.pelican.triggerSquawk();
    if (this.mode === 'car') {
      this.sound.playCarHorn();
      this.sound.playPelicanSquawk();
    } else {
      this.sound.playBikeBell();
      setTimeout(() => this.sound.playPelicanSquawk(), 120);
    }
  }

  selectBikeAction(actionId) {
    if (!BIKE_ACTIONS[actionId]) return;
    this.bicycle.setAction(actionId);
    document.querySelectorAll('[data-action]').forEach((b) => {
      b.classList.toggle('active', b.dataset.action === actionId);
    });
    if (actionId === 'sprint' || actionId === 'jump' || actionId === 'wheelie') {
      this.pelican.triggerSquawk();
      this.sound.playCinematicBoom();
      this.cameraDirector.addShake(0.32);
    }
  }

  selectCamera(camId) {
    const isInteriorTarget = camId === 'car_driver_pov' || camId === 'car_cabin_cam';
    const wasInterior = this.cameraDirector.isInterior();
    this.cameraDirector.setMode(camId, isInteriorTarget || wasInterior);

    if (this.mode === 'bicycle') this.lastBikeCam = camId;
    else if (this.mode === 'car') this.lastCarCam = camId;

    document.querySelectorAll('.cam-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.cam === camId);
    });
    document.querySelectorAll('[data-quick-cam]').forEach((b) => {
      b.classList.toggle('active', b.dataset.quickCam === camId);
    });
  }

  cycleCamera() {
    const list = this.mode === 'car' ? CAR_CAMERAS : BIKE_CAMERAS;
    const idx = list.findIndex((c) => c.id === this.cameraDirector.mode);
    const next = list[(idx + 1) % list.length];
    this.selectCamera(next.id);
  }

  setDrivingMode(isAutopilot, triggeredByKey = false) {
    this.supercar.autopilot = isAutopilot;
    document.getElementById('btn-autopilot').classList.toggle('active', isAutopilot);
    document.getElementById('btn-manual').classList.toggle('active', !isAutopilot);
    document.getElementById('manual-drive-pad').classList.toggle('hidden', isAutopilot);

    if (isAutopilot) {
      // Clear lingering manual inputs
      Object.keys(this.supercar.controls).forEach((k) => {
        this.supercar.controls[k] = false;
        this._syncPadKeyVisual(k, false);
      });
      // Snap autopilot lane to nearest lane
      const lanes = this.road.laneCenters;
      let best = 1;
      let bestDist = 999;
      lanes.forEach((lx, i) => {
        const d = Math.abs(this.supercar.laneX - lx);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      this.supercar.autoTargetLaneIdx = best;
      this.showBanner('AI CO-PILOT ACTIVE', '🤖 自动驾驶已接管 · 智能超车巡航', 1.8);
    } else {
      this.showBanner(
        triggeredByKey ? 'MANUAL OVERRIDE ENGAGED' : 'MANUAL CONTROL ACTIVE',
        '🎮 人工手动驾驶 · WASD 控车 · Space 漂移 · Shift 氮气',
        2.2
      );
    }
    this._syncUIForMode();
  }

  _syncUIForMode() {
    const isCar = this.mode === 'car';
    const isTrans = this.mode === 'transition_to_car' || this.mode === 'transition_to_bike';

    const switchBtn = document.getElementById('btn-switch-vehicle');
    const switchIcon = document.getElementById('hero-switch-icon');
    const switchText = document.getElementById('hero-switch-text');

    switchBtn.disabled = isTrans;
    switchBtn.classList.toggle('car-mode-btn', isCar);

    if (this.mode === 'transition_to_car') {
      switchIcon.textContent = '🎬';
      switchText.textContent = '鹈鹕下车换乘超跑中...';
    } else if (this.mode === 'transition_to_bike') {
      switchIcon.textContent = '🎬';
      switchText.textContent = '鹈鹕下车换回单车中...';
    } else if (isCar) {
      switchIcon.textContent = '🚲';
      switchText.textContent = '停靠换回骑自行车';
    } else {
      switchIcon.textContent = '🏎️';
      switchText.textContent = '换开汽车 · 下车进入驾驶位';
    }

    document.getElementById('bike-camera-list').classList.toggle('hidden', isCar);
    document.getElementById('car-camera-section').classList.toggle('hidden', !isCar);
    document.getElementById('bike-action-deck').classList.toggle('hidden', isCar);
    document.getElementById('car-quick-deck').classList.toggle('hidden', !isCar);
    document.getElementById('car-drive-mode-bar').classList.toggle('hidden', !isCar);
    document.getElementById('bike-speed-row').classList.toggle('hidden', isCar);
    document.getElementById('btn-highbeams').classList.toggle('hidden', !isCar);
    document.getElementById('hud-gear-chip').classList.toggle('hidden', !isCar);
    document.getElementById('hud-nitro-wrap').classList.toggle('hidden', !isCar);
    document.getElementById('manual-drive-pad').classList.toggle('hidden', !isCar || this.supercar.autopilot);

    document.getElementById('btn-honk').textContent = isCar ? '📯 鸣笛 / 鸣叫' : '🔔 鸣铃 / 鸣叫';

    const status = document.getElementById('scene-status');
    if (isTrans) {
      status.textContent = '🎬 好莱坞一镜到底过场演出 · 拖动画面仍可调整观察角';
    } else if (isCar) {
      status.textContent = this.supercar.autopilot
        ? '🏎️ 超跑自动驾驶中 · 按 WASD 随时手动接管 · 支持车内外多视角'
        : '🎮 人工手动驾驶中 · WASD 加速转向 · Space 漂移 · Shift 氮气';
    } else {
      status.textContent = '🚲 单车特技模式 · 拖动画面自由移动镜头 · 滚轮缩放';
    }
  }

  // =========================================================================
  // HOLLYWOOD ONE-TAKE TRANSITION 1: BICYCLE -> DISMOUNT -> BOARD SUPERCAR!
  // =========================================================================
  startTransitionToCar() {
    this.mode = 'transition_to_car';
    this.trans.timer = 0;
    this.trans.flags = {};
    this.trans.startBikeX = this.bicycle.laneX;
    this.trans.targetBikeX = 2.0;
    this.trans.carParkedX = 4.9;

    // Position the gleaming GT supercar waiting just ahead on the coastal shoulder!
    this.carS = this.worldDist + 17.5;
    this.bikeS = this.worldDist;
    this.supercar.root.visible = true;
    this.supercar.laneX = this.trans.carParkedX;
    this.supercar.speedMps = 0;
    this.supercar.hazardLights = true;
    this.supercar.engineRunning = false;
    this.supercar.setDoors(false, false);

    // Gently cancel active aerial stunts so bike brakes smoothly
    this.bicycle.action = 'cruise';
    this.bicycle.jumpY = 0;
    this.bicycle.airborne = false;

    this.sound.playCinematicBoom();
    this.showBanner('VEHICLE EXTRACTION', '鹈鹕下车 · 登临 GT 超跑驾驶位', 3.4);
    this._syncUIForMode();
  }

  _updateTransitionToCar(dt) {
    const tr = this.trans;
    tr.timer += dt;
    const t = tr.timer;

    // Stage 1 (0.0 -> 1.25s): Bike glides smoothly up alongside the waiting GT supercar & brakes to a halt
    if (t < 1.25) {
      const u = easeInOut(t / 1.25);
      const prevDist = this.worldDist;
      const targetS = this.carS;
      const newS = THREE.MathUtils.lerp(this.bikeS, targetS, u);
      const stepSpeed = Math.max(0.2, (newS - prevDist) / Math.max(dt, 0.001));
      this.worldDist = newS;

      this.bicycle.parked = false;
      this.bicycle.speedMps = stepSpeed;
      this.bicycle.laneX = THREE.MathUtils.lerp(tr.startBikeX, tr.targetBikeX, u);
      this.bicycle.root.position.set(this.bicycle.laneX, 0, 0);
      this.bicycle.update(dt, this.particles, 0, true);
      this.pelican.updateCycling(dt, this.bicycle, stepSpeed, { action: 'cruise', airborne: false });

      // Supercar approaches relative Z = -(carS - worldDist) -> smoothly arrives at Z = 0!
      const relD = this.carS - this.worldDist;
      const bx = this.road.getBendX(this.worldDist, relD);
      this.supercar.root.position.set(bx + tr.carParkedX, 0, -relD);
      if (t > 0.75 && !tr.flags.doorOpen) {
        tr.flags.doorOpen = true;
        this.supercar.setDoors(true, false);
        this.sound.playDoorHydraulic(true);
      }
      this.supercar.update(dt, { activeDriving: false, worldDist: this.worldDist, roadSystem: this.road });

      tr.cameraFocus.set(THREE.MathUtils.lerp(this.bicycle.laneX, 3.4, u), 1.0, -relD * 0.35);
      tr.cameraYaw = THREE.MathUtils.lerp(-0.85, -0.52, u);
      tr.cameraPitch = 0.22;
      tr.cameraDist = THREE.MathUtils.lerp(6.4, 5.2, u);
      tr.fov = 46;
      return;
    }

    // Keep both vehicles parked cleanly side-by-side at Z = 0
    this.worldDist = this.carS;
    this.bicycle.parked = true;
    this.bicycle.speedMps = 0;
    this.bicycle.root.position.set(tr.targetBikeX, 0, 0);
    this.bicycle.update(dt, this.particles, 0, false);

    this.supercar.root.position.set(tr.carParkedX, 0, 0);
    this.supercar.update(dt, { activeDriving: false, worldDist: this.worldDist, roadSystem: this.road });

    const bikePos = new THREE.Vector3(tr.targetBikeX, 0, 0.15);
    const doorEntry = new THREE.Vector3();
    this.supercar.getDoorEntryWorldPosition(doorEntry);

    // Stage 2 (1.25 -> 1.80s): Pelican hops athletically off the bicycle saddle onto the asphalt!
    if (t < 1.80) {
      if (!tr.flags.dismounted) {
        tr.flags.dismounted = true;
        this.pelican.triggerSquawk();
        this.sound.playPelicanSquawk();
      }
      const u = easeInOut((t - 1.25) / 0.55);
      const pos = new THREE.Vector3(
        THREE.MathUtils.lerp(tr.targetBikeX, tr.targetBikeX + 0.65, u),
        0,
        THREE.MathUtils.lerp(0.25, 0.18, u)
      );
      const hopArc = Math.sin(u * Math.PI) * 0.58 + (1 - u) * 0.35;
      const yaw = THREE.MathUtils.lerp(0, -Math.PI * 0.5, u); // Turn toward the open gullwing door (+X)
      this.pelican.updateWalking(dt, pos, yaw, 0.4, hopArc, 0.65 * Math.sin(u * Math.PI));

      tr.cameraFocus.set(pos.x + 0.6, 0.95, 0.1);
      tr.cameraYaw = -0.45;
      tr.cameraPitch = 0.20;
      tr.cameraDist = 4.8;
      tr.fov = 45;
      return;
    }

    // Stage 3 (1.80 -> 2.85s): Pelican struts heroically across the highway toward the raised gullwing door!
    if (t < 2.85) {
      const u = easeInOut((t - 1.80) / 1.05);
      const startWalk = new THREE.Vector3(tr.targetBikeX + 0.65, 0, 0.18);
      const pos = new THREE.Vector3().lerpVectors(startWalk, doorEntry, u);
      this.pelican.updateWalking(dt, pos, -Math.PI * 0.5, 2.2, 0, 0.12);

      tr.cameraFocus.set(pos.x + 0.35, 0.92, 0.05);
      tr.cameraYaw = THREE.MathUtils.lerp(-0.45, -1.05, u);
      tr.cameraPitch = 0.18;
      tr.cameraDist = THREE.MathUtils.lerp(4.8, 4.1, u);
      tr.fov = 44;
      return;
    }

    // Stage 4 (2.85 -> 3.55s): Pelican leaps smoothly into the leather driver bucket seat & grabs the wheel!
    if (t < 3.55) {
      const u = easeInOut((t - 2.85) / 0.70);
      const seatPos = new THREE.Vector3();
      const seatQuat = new THREE.Quaternion();
      this.supercar.getDriverSeatTransform(seatPos, seatQuat);

      if (u < 0.72) {
        const k = u / 0.72;
        const pos = new THREE.Vector3().lerpVectors(doorEntry, seatPos, k);
        const hopY = Math.sin(k * Math.PI) * 0.38;
        const yaw = THREE.MathUtils.lerp(-Math.PI * 0.5, 0, k);
        this.pelican.updateWalking(dt, new THREE.Vector3(pos.x, pos.y * k, pos.z), yaw, 0.6, hopY, 0.3);
      } else {
        this.pelican.updateDriving(dt, this.supercar, 0, 0, false, true, false);
      }

      tr.cameraFocus.set(seatPos.x, 0.92, seatPos.z - 0.1);
      tr.cameraYaw = THREE.MathUtils.lerp(-1.05, -1.75, u);
      tr.cameraPitch = 0.16;
      tr.cameraDist = 3.7;
      tr.fov = 43;
      return;
    }

    // Stage 5 (3.55 -> 4.35s): Gullwing door slams shut + V8 IGNITION ROAR + exhaust fire flash!
    if (t < 4.35) {
      if (!tr.flags.doorClose) {
        tr.flags.doorClose = true;
        this.supercar.setDoors(false, false);
        this.sound.playDoorHydraulic(false);
      }
      if (t > 3.92 && !tr.flags.ignited) {
        tr.flags.ignited = true;
        this.supercar.engineRunning = true;
        this.supercar.hazardLights = false;
        this.sound.playEngineIgnition();
        this.cameraDirector.addShake(0.55);
        // Dramatic V8 ignition blue flame pop from quad exhausts!
        this.supercar.exhaustNozzles.forEach((n) => {
          const wp = new THREE.Vector3();
          n.getWorldPosition(wp);
          for (let i = 0; i < 6; i++) {
            this.particles.emitFlame(wp, new THREE.Vector3(0, 0.2, 6), true);
          }
        });
      }

      this.pelican.updateDriving(dt, this.supercar, 0, 0, false, true, false);

      const u = easeInOut((t - 3.55) / 0.80);
      tr.cameraFocus.set(tr.carParkedX, 0.95, 0);
      tr.cameraYaw = THREE.MathUtils.lerp(-1.75, -0.35, u);
      tr.cameraPitch = THREE.MathUtils.lerp(0.16, 0.22, u);
      tr.cameraDist = THREE.MathUtils.lerp(3.7, 6.2, u);
      tr.fov = THREE.MathUtils.lerp(43, 52, u);
      return;
    }

    // Complete! Launch smoothly into Car Driving Mode (bicycle remains parked behind and flies away in mirror!)
    this.mode = 'car';
    this.bikeS = this.worldDist;
    this.supercar.laneX = tr.carParkedX;
    this.supercar.autoTargetLaneIdx = 1;
    this.supercar.speedMps = 14;
    this.supercar.engineRunning = true;
    this.supercar.hazardLights = false;
    this.selectCamera(this.lastCarCam);
    this._syncUIForMode();
    this.showBanner(
      this.supercar.autopilot ? 'AUTOPILOT ENGAGED' : 'MANUAL CONTROL READY',
      '🏎️ V8 引擎轰鸣 · 太平洋海岸极速启程',
      2.3
    );
  }

  // =========================================================================
  // HOLLYWOOD ONE-TAKE TRANSITION 2: SUPERCAR -> PULL OVER -> REMOUNT BICYCLE!
  // =========================================================================
  startTransitionToBike() {
    this.mode = 'transition_to_bike';
    this.trans.timer = 0;
    this.trans.flags = {};
    this.trans.startCarX = this.supercar.laneX;
    this.trans.carParkedX = 4.9;
    this.trans.targetBikeX = 2.0;

    // Place the stunt bicycle waiting cleanly on the shoulder ahead as the supercar pulls up
    this.bikeS = this.worldDist + Math.max(18, this.supercar.speedMps * 0.72);
    this.carS = this.worldDist;
    this.bicycle.root.visible = true;
    this.bicycle.parked = true;
    this.bicycle.speedMps = 0;
    this.supercar.hazardLights = true;

    // Exit interior camera cleanly so the user watches the gullwing exit cutscene!
    if (this.cameraDirector.isInterior()) {
      this.cameraDirector.setMode('car_chase', true);
    }

    this.sound.playCinematicBoom();
    this.showBanner('RETURN TO TWO WHEELS', '靠边停靠 · 鹈鹕下车重返战车单车', 3.2);
    this._syncUIForMode();
  }

  _updateTransitionToBike(dt) {
    const tr = this.trans;
    tr.timer += dt;
    const t = tr.timer;

    // Stage 1 (0.0 -> 1.15s): Supercar brakes smoothly alongside the waiting bicycle
    if (t < 1.15) {
      const u = easeInOut(t / 1.15);
      const prevDist = this.worldDist;
      const newS = THREE.MathUtils.lerp(this.carS, this.bikeS, u);
      const stepSpeed = Math.max(0, (newS - prevDist) / Math.max(dt, 0.001));
      this.worldDist = newS;

      this.supercar.speedMps = stepSpeed;
      this.supercar.laneX = THREE.MathUtils.lerp(tr.startCarX, tr.carParkedX, u);
      this.supercar.root.position.set(this.supercar.laneX, 0, 0);
      this.supercar.update(dt, { activeDriving: false, worldDist: this.worldDist, roadSystem: this.road });
      this.pelican.updateDriving(dt, this.supercar, stepSpeed, 0, false, true, false);

      const relD = this.bikeS - this.worldDist;
      const bx = this.road.getBendX(this.worldDist, relD);
      this.bicycle.root.position.set(bx + tr.targetBikeX, 0, -relD);
      this.bicycle.update(dt, this.particles, 0, false);

      if (t > 0.78 && !tr.flags.doorOpen) {
        tr.flags.doorOpen = true;
        this.supercar.setDoors(true, false);
        this.sound.playDoorHydraulic(true);
      }

      tr.cameraFocus.set(THREE.MathUtils.lerp(this.supercar.laneX, 3.4, u), 0.95, -relD * 0.3);
      tr.cameraYaw = THREE.MathUtils.lerp(-0.4, -0.9, u);
      tr.cameraPitch = 0.22;
      tr.cameraDist = THREE.MathUtils.lerp(6.4, 4.8, u);
      tr.fov = 46;
      return;
    }

    // Parked side-by-side at Z = 0
    this.worldDist = this.bikeS;
    this.supercar.speedMps = 0;
    this.supercar.engineRunning = false;
    this.supercar.root.position.set(tr.carParkedX, 0, 0);
    this.supercar.update(dt, { activeDriving: false, worldDist: this.worldDist, roadSystem: this.road });

    this.bicycle.root.position.set(tr.targetBikeX, 0, 0);
    this.bicycle.update(dt, this.particles, 0, false);

    const doorEntry = new THREE.Vector3();
    this.supercar.getDoorEntryWorldPosition(doorEntry);
    const seatPos = new THREE.Vector3();
    const seatQuat = new THREE.Quaternion();
    this.supercar.getDriverSeatTransform(seatPos, seatQuat);
    const bikeSidePos = new THREE.Vector3(tr.targetBikeX + 0.55, 0, 0.2);

    // Stage 2 (1.15 -> 1.75s): Pelican hops out of the supercar cockpit onto the road
    if (t < 1.75) {
      const u = easeInOut((t - 1.15) / 0.60);
      const pos = new THREE.Vector3().lerpVectors(seatPos, doorEntry, u);
      const hopY = Math.sin(u * Math.PI) * 0.36;
      const yaw = THREE.MathUtils.lerp(0, Math.PI * 0.5, u); // Face left (-X) toward bicycle
      this.pelican.updateWalking(dt, new THREE.Vector3(pos.x, pos.y * (1 - u), pos.z), yaw, 0.5, hopY, 0.35);

      tr.cameraFocus.set(pos.x, 0.95, 0.1);
      tr.cameraYaw = -0.9;
      tr.cameraPitch = 0.20;
      tr.cameraDist = 4.4;
      tr.fov = 45;
      return;
    }

    // Stage 3 (1.75 -> 2.75s): Pelican walks across to the bicycle while gullwing closes behind!
    if (t < 2.75) {
      if (!tr.flags.doorClose) {
        tr.flags.doorClose = true;
        this.supercar.setDoors(false, false);
        this.sound.playDoorHydraulic(false);
      }
      const u = easeInOut((t - 1.75) / 1.0);
      const pos = new THREE.Vector3().lerpVectors(doorEntry, bikeSidePos, u);
      this.pelican.updateWalking(dt, pos, Math.PI * 0.5, 2.2, 0, 0.14);

      tr.cameraFocus.set(pos.x, 0.95, 0.1);
      tr.cameraYaw = THREE.MathUtils.lerp(-0.9, -0.42, u);
      tr.cameraPitch = 0.19;
      tr.cameraDist = 4.6;
      tr.fov = 46;
      return;
    }

    // Stage 4 (2.75 -> 3.45s): Pelican leaps gracefully onto the bicycle saddle!
    if (t < 3.45) {
      const u = easeInOut((t - 2.75) / 0.70);
      if (u < 0.72) {
        const k = u / 0.72;
        const pos = new THREE.Vector3(
          THREE.MathUtils.lerp(bikeSidePos.x, tr.targetBikeX, k),
          0,
          0.22
        );
        const hopY = Math.sin(k * Math.PI) * 0.55 + k * 0.32;
        const yaw = THREE.MathUtils.lerp(Math.PI * 0.5, 0, k);
        this.pelican.updateWalking(dt, pos, yaw, 0.3, hopY, 0.55 * Math.sin(k * Math.PI));
      } else {
        this.bicycle.parked = false;
        this.pelican.updateCycling(dt, this.bicycle, 2.5, { action: 'cruise', airborne: false });
      }

      tr.cameraFocus.set(tr.targetBikeX, 1.05, 0);
      tr.cameraYaw = -0.42;
      tr.cameraPitch = 0.20;
      tr.cameraDist = 4.8;
      tr.fov = 48;
      return;
    }

    // Finish -> Back in full bicycle mode, supercar smoothly drops behind!
    this.mode = 'bicycle';
    this.carS = this.worldDist;
    this.bicycle.parked = false;
    this.bicycle.laneX = tr.targetBikeX;
    this.bicycle.speedMps = 8.5;
    this.sound.playBikeBell();
    this.pelican.triggerSquawk();
    this.selectCamera(this.lastBikeCam);
    this._syncUIForMode();
    this.showBanner('TWO-WHEEL FREEDOM', '🚲 鹈鹕单车重新启航', 2.0);
  }

  _updateHUD(speedMps) {
    const kmh = Math.round(speedMps * 3.6);
    document.getElementById('hud-speed').textContent = String(kmh);
    document.getElementById('hud-distance').textContent = `PCH-1 · ${(this.worldDist / 1000).toFixed(2)} KM`;

    const modeChip = document.getElementById('hud-mode-chip');
    if (this.mode === 'car') {
      modeChip.textContent = this.supercar.autopilot ? 'CAR · AUTOPILOT' : 'CAR · MANUAL';
      document.getElementById('hud-gear-chip').textContent = `GEAR D${this.supercar.gear}`;
      const pct = Math.round(this.supercar.nitroEnergy);
      document.getElementById('hud-nitro-pct').textContent = `${pct}%`;
      document.getElementById('hud-nitro-fill').style.width = `${pct}%`;
    } else if (this.mode === 'bicycle') {
      const def = BIKE_ACTIONS[this.bicycle.action] || BIKE_ACTIONS.cruise;
      modeChip.textContent = `BIKE · ${def.label}`;
    } else {
      modeChip.textContent = 'CINEMATIC CUTSCENE';
    }
  }

  animate = () => {
    requestAnimationFrame(this.animate);

    const rawDt = Math.min(0.05, this.clock.getDelta());
    const targetScale = this.slowMo ? 0.28 : 1.0;
    this.timeScale += (targetScale - this.timeScale) * Math.min(1, rawDt * 8);
    const dt = rawDt * this.timeScale;

    // Fade center title banner smoothly
    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0) {
        document.getElementById('cinematic-banner').classList.remove('show');
      }
    }

    let activeSpeedMps = 0;
    let nitroActive = false;
    let isDrifting = false;
    let playerLaneX = 0;

    if (this.mode === 'bicycle') {
      const slope = this.road.roadSlope(this.worldDist);
      this.bicycle.root.visible = true;
      this.bicycle.update(dt, this.particles, slope, true);

      activeSpeedMps = this.bicycle.speedMps;
      this.worldDist += activeSpeedMps * dt;
      this.bikeS = this.worldDist;
      playerLaneX = this.bicycle.laneX;

      this.bicycle.root.position.set(this.bicycle.laneX, 0, 0);
      this.pelican.updateCycling(dt, this.bicycle, activeSpeedMps, {
        action: this.bicycle.action,
        airborne: this.bicycle.airborne
      });

      // Keep recently exited supercar visible receding smoothly behind until out of range!
      const carRelD = this.carS - this.worldDist;
      if (this.supercar.root.visible && carRelD > -110 && carRelD < 120) {
        const bx = this.road.getBendX(this.worldDist, carRelD);
        this.supercar.root.position.set(bx + this.supercar.laneX, 0, -carRelD);
        this.supercar.update(dt, { activeDriving: false, worldDist: this.worldDist, roadSystem: this.road });
      } else {
        this.supercar.root.visible = false;
      }

      nitroActive = this.bicycle.action === 'sprint';
      isDrifting = this.bicycle.action === 'drift';
    } else if (this.mode === 'car') {
      this.supercar.root.visible = true;
      this.supercar.update(dt, {
        activeDriving: true,
        worldDist: this.worldDist,
        roadSystem: this.road,
        particles: this.particles,
        onCollision: (intensity) => {
          this.cameraDirector.addShake(intensity);
        }
      });

      activeSpeedMps = this.supercar.speedMps;
      this.worldDist += activeSpeedMps * dt;
      this.carS = this.worldDist;
      playerLaneX = this.supercar.laneX;

      this.supercar.root.position.set(this.supercar.laneX, 0, 0);
      this.pelican.updateDriving(
        dt,
        this.supercar,
        activeSpeedMps,
        this.supercar.steerInput,
        this.supercar.nitroActive,
        this.supercar.autopilot,
        this.cameraDirector.isDriverPOV()
      );

      // Keep parked bicycle visible receding in rear view until out of sight
      const bikeRelD = this.bikeS - this.worldDist;
      if (this.bicycle.root.visible && bikeRelD > -110 && bikeRelD < 120) {
        const bx = this.road.getBendX(this.worldDist, bikeRelD);
        this.bicycle.root.position.set(bx + this.bicycle.laneX, 0, -bikeRelD);
        this.bicycle.update(dt, this.particles, 0, false);
      } else {
        this.bicycle.root.visible = false;
      }

      nitroActive = this.supercar.nitroActive;
      isDrifting = this.supercar.isDrifting;
    } else if (this.mode === 'transition_to_car') {
      this._updateTransitionToCar(dt);
      activeSpeedMps = this.bicycle.speedMps;
      playerLaneX = this.bicycle.laneX;
    } else if (this.mode === 'transition_to_bike') {
      this._updateTransitionToBike(dt);
      activeSpeedMps = this.supercar.speedMps;
      playerLaneX = this.supercar.laneX;
    }

    // Update curved coastal highway, traffic & atmospheric ocean/sky
    const heading = this.road.roadHeading(this.worldDist);
    const allowTraffic = this.mode === 'car' || this.mode === 'bicycle';
    this.road.update(dt, this.worldDist, allowTraffic, playerLaneX);
    this.environment.update(dt, this.worldDist, heading, activeSpeedMps);

    // Update volumetric flames, tire smoke, sparks & high-speed streaks
    const speedIntensity = Math.max(0, (activeSpeedMps - 18) / 42) + (nitroActive ? 0.55 : 0);
    this.particles.update(dt, activeSpeedMps, speedIntensity, this.environment.getPreset().speedLineColor);

    // Update Hollywood Camera Director (use rawDt for silky pointer responsiveness even in bullet time!)
    const camVehicleMode = (this.mode === 'transition_to_car' || this.mode === 'transition_to_bike')
      ? 'transition'
      : this.mode;
    this.cameraDirector.update(rawDt, {
      vehicleMode: camVehicleMode,
      bicycle: this.bicycle,
      supercar: this.supercar,
      pelican: this.pelican,
      speedMps: activeSpeedMps,
      nitroActive,
      stuntAction: this.bicycle.action,
      transitionState: this.trans
    });

    // Update Web Audio procedural soundscape
    this.sound.update(dt, {
      mode: this.mode === 'car' ? 'car' : (this.mode === 'bicycle' ? 'bicycle' : 'transition'),
      speedKmh: activeSpeedMps * 3.6,
      rpmNorm: this.supercar.rpmNorm,
      nitro: nitroActive,
      drifting: isDrifting,
      isInterior: this.cameraDirector.isInterior(),
      timeScale: this.timeScale
    });

    this._updateHUD(activeSpeedMps);

    // Render with ACES Filmic tone mapping + Hollywood Bloom
    this.composer.render();
  };
}

window.addEventListener('DOMContentLoaded', () => {
  window.__pelicanApp = new HollywoodPelicanApp();
});
