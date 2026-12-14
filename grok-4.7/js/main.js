(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  class PelicanOverdriveApp {
    constructor() {
      this.state = 'BIKE_RIDING'; // BIKE_RIDING | TRANSITION_TO_CAR | CAR_DRIVING | TRANSITION_TO_BIKE
      this.progress = 0;          // Distance traveled forward along Pacific Coast Highway
      this.elapsedTime = 0;
      this.bulletTime = false;

      // Bike ride state
      this.bikeSpeedMs = 15.5;
      this.bikeTargetSpeedMs = 15.5;
      this.bikePace = 'fast';
      this.bikeNitro = 1.0;
      this.bikeBoosting = false;
      this.bikeAutoWeave = false;
      this.bikeLaneOffset = -1.8;
      this.bikeSteer = 0;
      this.bikeWorldX = -1.8;
      this.bikeYaw = 0;
      this.parkedBikeProgress = -999;
      this.parkedBikeX = 0;

      // Transition choreography state
      this.transTime = 0;
      this.transBikeX = 0;
      this.transCarX = 0;
      this.transRoadYaw = 0;
      this.transAudioFlags = {};

      // Player keyboard & touch input state
      this.input = {
        gas: false,
        brake: false,
        left: false,
        right: false,
        drift: false,
        nitro: false
      };

      this.bannerTimeout = null;
      this._initThree();
      this._initActors();
      this._bindUI();
      this._bindKeyboard();

      this._finishLoading();
      this._animate();
    }

    _setLoadProgress(pct, msg) {
      const fill = document.getElementById('loading-bar-fill');
      const status = document.getElementById('loading-status');
      if (fill) fill.style.width = `${pct}%`;
      if (status && msg) status.textContent = msg;
    }

    _initThree() {
      const THREE = window.THREE;
      const addons = window.THREE_ADDONS;

      this._setLoadProgress(35, '正在构建电影级 PBR 光影与后处理管线...');

      this.container = document.getElementById('canvas-container');
      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(
        50,
        window.innerWidth / window.innerHeight,
        0.08,
        1400
      );

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.02;
      this.container.appendChild(this.renderer.domElement);

      // Metallic IBL Environment reflections for Hollywood car & chrome sparkle!
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new addons.RoomEnvironment();
      this.scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
      this.scene.environmentIntensity = 0.65;
      roomEnv.dispose();
      pmrem.dispose();

      // Post-processing: RenderPass + UnrealBloomPass + OutputPass
      this.composer = new addons.EffectComposer(this.renderer);
      this.composer.addPass(new addons.RenderPass(this.scene, this.camera));

      this.bloomPass = new addons.UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.30, // crisp cinema bloom strictly on bright emissive lights & sun!
        0.42,
        1.45
      );
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new addons.OutputPass());

      window.addEventListener('resize', () => this._onResize());
    }

    _initActors() {
      this._setLoadProgress(65, '正在搭建太平洋海岸公路与鹈鹕/超跑 3D 骨架...');

      const PC = window.PelicanCinema;
      this.audio = new PC.CinemaAudio();
      this.world = new PC.CinemaWorld(this.scene);
      this.bicycle = new PC.HeroBicycle();
      this.car = new PC.HeroSupercar();
      this.pelican = new PC.PelicanActor();

      this.scene.add(this.bicycle.group);
      this.scene.add(this.car.group);

      // Initially mount Pelican on the Bicycle saddle!
      this._attachPelicanToBike();

      // Keep supercar hidden until summoned for transition
      this.car.group.visible = false;

      // Initial bike position on scenic coastal highway
      this.bikeWorldX = this.world.getRoadCenterX(0) + this.bikeLaneOffset;
      this.bikeYaw = this.world.getRoadYaw(0);
      this.bicycle.group.position.set(this.bikeWorldX, 0, 0);
      this.bicycle.group.rotation.y = this.bikeYaw;

      // Cinema Camera Director
      this.camRig = new PC.CinemaCamera(this.camera, this.renderer.domElement);
      this.camRig.setBikeMode('orbit', new window.THREE.Vector3(this.bikeWorldX, 1.15, 0));

      this.clock = new window.THREE.Clock();
      this._setLoadProgress(100, '电影大片准备就绪 · ACTION!');
    }

    _finishLoading() {
      setTimeout(() => {
        const ls = document.getElementById('loading-screen');
        if (ls) ls.classList.add('fade-out');
      }, 360);
    }

    _onResize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer.setSize(w, h);
      this.bloomPass.setSize(w, h);
    }

    _attachPelicanToBike() {
      this.bicycle.framePivot.add(this.pelican.group);
      this.pelican.group.position.copy(this.bicycle.saddleAnchor);
      this.pelican.group.rotation.set(0, 0, 0);
      this.pelican.group.scale.set(1, 1, 1);
      this.pelican.neckBase.visible = true;
    }

    _attachPelicanToCar() {
      this.car.chassis.add(this.pelican.group);
      this.pelican.group.position.copy(this.car.driverSeatAnchor);
      this.pelican.group.rotation.set(0, 0, 0);
      this.pelican.group.scale.set(0.92, 0.92, 0.92);
    }

    _detachPelicanToScene(worldPos, yaw) {
      this.scene.add(this.pelican.group);
      this.pelican.group.position.copy(worldPos);
      this.pelican.group.rotation.set(0, yaw, 0);
      this.pelican.group.scale.set(1, 1, 1);
      this.pelican.neckBase.visible = true;
    }

    showBanner(tag, text, durationMs = 2600) {
      const banner = document.getElementById('cinema-banner');
      const tagEl = document.getElementById('cinema-banner-tag');
      const textEl = document.getElementById('cinema-banner-text');
      if (!banner) return;
      tagEl.textContent = tag;
      textEl.textContent = text;
      banner.classList.remove('hidden');
      if (this.bannerTimeout) clearTimeout(this.bannerTimeout);
      if (durationMs > 0) {
        this.bannerTimeout = setTimeout(() => {
          banner.classList.add('hidden');
        }, durationMs);
      }
    }

    _updateModeUI() {
      const pillIcon = document.getElementById('mode-pill-icon');
      const pillText = document.getElementById('mode-pill-text');
      const switchBtn = document.getElementById('btn-switch-vehicle');
      const switchIcon = document.getElementById('switch-icon');
      const switchTitle = document.getElementById('switch-title');
      const switchSub = document.getElementById('switch-sub');
      const bikeView = document.getElementById('bike-controls-view');
      const carView = document.getElementById('car-controls-view');
      const bikeCamSec = document.getElementById('bike-camera-section');
      const camHint = document.getElementById('camera-hint');

      if (this.state === 'BIKE_RIDING') {
        pillIcon.textContent = '🚲';
        pillText.textContent = '自行车特技巡航';
        switchBtn.disabled = false;
        switchBtn.classList.remove('car-mode-cta');
        switchIcon.textContent = '🏎️';
        switchTitle.textContent = '换乘汽车 · 进入驾驶位';
        switchSub.textContent = '点击后鹈鹕下自行车并登车开超跑 (E)';
        bikeView.classList.remove('hidden');
        carView.classList.add('hidden');
        bikeCamSec.classList.remove('hidden');
        camHint.textContent = '🖱️ 左键拖动自由移动镜头 · 滚轮缩放 · 右键平移';
      } else if (this.state === 'TRANSITION_TO_CAR') {
        pillIcon.textContent = '🎬';
        pillText.textContent = '好莱坞换乘过场中...';
        switchBtn.disabled = true;
      } else if (this.state === 'TRANSITION_TO_BIKE') {
        pillIcon.textContent = '🎬';
        pillText.textContent = '正在下车返回自行车...';
        switchBtn.disabled = true;
      } else if (this.state === 'CAR_DRIVING') {
        pillIcon.textContent = this.car.autopilot ? '🤖' : '🎮';
        pillText.textContent = this.car.autopilot ? '超跑 AI 自动驾驶中' : '超跑 人工手动接管中';
        switchBtn.disabled = false;
        switchBtn.classList.add('car-mode-cta');
        switchIcon.textContent = '🚲';
        switchTitle.textContent = '下车 · 切回自行车';
        switchSub.textContent = '鹈鹕停稳超跑并重新骑上自行车 (E)';
        bikeView.classList.add('hidden');
        carView.classList.remove('hidden');
        bikeCamSec.classList.add('hidden');
        camHint.textContent = this.camRig.isInteriorCarView()
          ? '🖱️ 车内按住拖动可环视座舱 · 双击镜头回正'
          : '🖱️ 拖动可自由调整车外镜头角度 · 自由模式支持360°缩放';
      }

      // Sync autopilot/manual UI panels
      const autoBtn = document.getElementById('btn-mode-autopilot');
      const manBtn = document.getElementById('btn-mode-manual');
      const autoRow = document.getElementById('autopilot-speed-row');
      const manPad = document.getElementById('manual-pad');
      if (autoBtn && manBtn) {
        autoBtn.classList.toggle('active', this.car.autopilot);
        manBtn.classList.toggle('active', !this.car.autopilot);
      }
      if (autoRow && manPad) {
        autoRow.classList.toggle('hidden', !this.car.autopilot);
        manPad.classList.toggle('hidden', this.car.autopilot);
      }
    }

    startTransitionToCar() {
      if (this.state !== 'BIKE_RIDING') return;
      this.state = 'TRANSITION_TO_CAR';
      this.transTime = 0;
      this.transAudioFlags = {};
      this.bicycle.activeStunt = 'none';
      this.bikeBoosting = false;

      const roadCenter = this.world.getRoadCenterX(this.progress);
      this.transRoadYaw = this.world.getRoadYaw(this.progress);
      this.transBikeX = roadCenter - 1.8;
      this.transCarX = this.transBikeX + 3.65; // Car stops right beside bike so left driver door faces bike!

      this.car.group.visible = true;
      this.car.setDoors(0, 0);
      this.car.speedMs = 24;
      this.car.steerAngle = 0;
      this.car.driftAngle = 0;

      this._updateModeUI();
      this.showBanner('ACTION SEQUENCE · 换乘超跑', '超跑正在切入车道靠边停稳...', 0);
    }

    startTransitionToBike() {
      if (this.state !== 'CAR_DRIVING') return;
      this.state = 'TRANSITION_TO_BIKE';
      this.transTime = 0;
      this.transAudioFlags = {};
      this.car.boosting = false;
      this.pelican.neckBase.visible = true;

      const roadCenter = this.world.getRoadCenterX(this.progress);
      this.transRoadYaw = this.world.getRoadYaw(this.progress);
      this.transCarX = Math.max(roadCenter - 1.0, Math.min(roadCenter + 3.5, this.car.worldX));
      this.transBikeX = this.transCarX - 3.65;

      this.bicycle.group.visible = true;
      this.bicycle.activeStunt = 'none';
      this.bicycle.group.position.set(this.transBikeX, 0, 0);
      this.bicycle.group.rotation.y = this.transRoadYaw;

      this._updateModeUI();
      this.showBanner('RETURN TO BIKE · 返回骑行', '超跑制动停稳，鸥翼门即将升起...', 0);
    }

    setCarDriveMode(isAutopilot, showToast = true) {
      this.car.autopilot = isAutopilot;
      if (isAutopilot) {
        const roadCenter = this.world.getRoadCenterX(this.progress);
        this.car.aiLaneOffset = Math.max(-5.2, Math.min(5.2, this.car.worldX - roadCenter));
      }
      this._updateModeUI();
      if (showToast) {
        this.showBanner(
          isAutopilot ? 'AUTOPILOT ENGAGED' : 'MANUAL OVERRIDE',
          isAutopilot ? '🤖 已切回 AI 智能自动驾驶巡航' : '🎮 已切入人工手动驾驶 — 使用 WASD / 方向键操控！',
          2400
        );
      }
    }

    _triggerFlash() {
      const fl = document.getElementById('flash-overlay');
      if (!fl) return;
      fl.style.background = 'rgba(255, 240, 210, 0.28)';
      setTimeout(() => { fl.style.background = 'rgba(255, 248, 230, 0)'; }, 120);
    }

    _bindUI() {
      // Environment grade switcher
      document.querySelectorAll('#env-group .seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('#env-group .seg-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.world.setEnvironment(btn.dataset.env);
          const names = { sunset: '🌅 黄金日落大片色调', night: '🌃 赛博霓虹夜战模式', storm: '⛈️ 风暴雷电湿滑路面' };
          this.showBanner('COLOR GRADING', names[btn.dataset.env] || '', 1800);
        });
      });

      // Letterbox toggle
      const letterBtn = document.getElementById('btn-letterbox');
      letterBtn.addEventListener('click', () => {
        const off = document.body.classList.toggle('no-letterbox');
        letterBtn.classList.toggle('active', !off);
      });

      // Bullet-time slow-mo toggle
      const btBtn = document.getElementById('btn-bullettime');
      btBtn.addEventListener('click', () => this._toggleBulletTime());

      // Audio toggle
      const audioBtn = document.getElementById('btn-audio');
      audioBtn.addEventListener('click', () => {
        const next = !this.audio.enabled;
        this.audio.setEnabled(next);
        audioBtn.classList.toggle('active', next);
        audioBtn.textContent = next ? '🔊 音效开' : '🔇 音效';
        if (next) this.audio.playPelicanSquawk();
      });

      // Hide/Restore UI
      const hideBtn = document.getElementById('btn-hide-ui');
      const restoreBtn = document.getElementById('btn-restore-ui');
      const toggleUI = (hide) => {
        document.getElementById('hud-layer').classList.toggle('hud-hidden', hide);
        restoreBtn.classList.toggle('hidden', !hide);
      };
      hideBtn.addEventListener('click', () => toggleUI(true));
      restoreBtn.addEventListener('click', () => toggleUI(false));
      this._toggleUI = () => {
        const isHidden = document.getElementById('hud-layer').classList.contains('hud-hidden');
        toggleUI(!isHidden);
      };

      // HERO VEHICLE SWITCH BUTTON
      document.getElementById('btn-switch-vehicle').addEventListener('click', () => {
        if (this.state === 'BIKE_RIDING') {
          this.startTransitionToCar();
        } else if (this.state === 'CAR_DRIVING') {
          this.startTransitionToBike();
        }
      });

      // Bike Stunt buttons
      document.querySelectorAll('.stunts-grid .act-btn').forEach((btn) => {
        btn.addEventListener('click', () => this._triggerBikeStunt(btn.dataset.stunt, btn));
      });

      // Bike Pace group
      document.querySelectorAll('#bike-pace-group .seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('#bike-pace-group .seg-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.bikePace = btn.dataset.pace;
          const map = { cruise: 35, fast: 62, nitro: 100 };
          const slider = document.getElementById('bike-speed-slider');
          slider.value = map[this.bikePace];
          document.getElementById('bike-speed-val').textContent = `${slider.value}%`;
          this.bikeBoosting = this.bikePace === 'nitro';
          if (this.bikeBoosting) {
            this.pelican.triggerSquawk(0.6);
            this.audio.playPelicanSquawk();
            this.camRig.addShake(0.08);
          }
        });
      });

      // Bike speed slider
      const speedSlider = document.getElementById('bike-speed-slider');
      speedSlider.addEventListener('input', () => {
        document.getElementById('bike-speed-val').textContent = `${speedSlider.value}%`;
      });

      // Bike mini buttons
      document.getElementById('btn-bike-squawk').addEventListener('click', () => {
        this.pelican.triggerSquawk(0.75);
        this.audio.playPelicanSquawk();
      });

      const bikeLightBtn = document.getElementById('btn-bike-lights');
      bikeLightBtn.addEventListener('click', () => {
        const next = !this.bicycle.lightsOn;
        this.bicycle.setLights(next);
        bikeLightBtn.classList.toggle('active', next);
      });

      const weaveBtn = document.getElementById('btn-bike-autopilot-weave');
      weaveBtn.addEventListener('click', () => {
        this.bikeAutoWeave = !this.bikeAutoWeave;
        weaveBtn.classList.toggle('active', this.bikeAutoWeave);
      });

      // Bike Camera presets
      document.querySelectorAll('[data-bikecam]').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('[data-bikecam]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.camRig.setBikeMode(
            btn.dataset.bikecam,
            new window.THREE.Vector3(this.bicycle.group.position.x, 1.15, 0)
          );
        });
      });

      // Car Drive Mode Switch (Autopilot vs Manual)
      document.querySelectorAll('[data-drive]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.setCarDriveMode(btn.dataset.drive === 'autopilot', true);
        });
      });

      // Car Interior & Exterior Camera Chips
      document.querySelectorAll('[data-carcam]').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('[data-carcam]').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.camRig.setCarMode(
            btn.dataset.carcam,
            new window.THREE.Vector3(this.car.group.position.x, 1.05, 0)
          );
          // Hide pelican's head mesh ONLY in Driver First-Person POV so zero cranium clipping occurs while keeping feathered wings visible on steering wheel!
          this.pelican.neckBase.visible = btn.dataset.carcam !== 'interior_pov';
          this._updateModeUI();
        });
      });

      // Car Autopilot cruise speed slider
      const cruiseSlider = document.getElementById('car-cruise-slider');
      cruiseSlider.addEventListener('input', () => {
        this.car.cruiseTargetKmh = Number(cruiseSlider.value);
        document.getElementById('car-cruise-val').textContent = `${cruiseSlider.value} km/h`;
      });

      // Car Mini Actions
      const carNitroBtn = document.getElementById('btn-car-nitro');
      const bindHoldAction = (el, key) => {
        const down = (e) => { e.preventDefault(); this.input[key] = true; el.classList.add('active', 'pressed'); };
        const up = () => { this.input[key] = false; el.classList.remove('active', 'pressed'); };
        el.addEventListener('pointerdown', down);
        window.addEventListener('pointerup', up);
        el.addEventListener('pointerleave', up);
      };
      bindHoldAction(carNitroBtn, 'nitro');
      bindHoldAction(document.getElementById('btn-car-drift'), 'drift');

      document.getElementById('btn-car-horn').addEventListener('click', () => {
        this.audio.playCarHorn();
        this.pelican.triggerSquawk(0.6);
        this.audio.playPelicanSquawk();
      });

      const carLightBtn = document.getElementById('btn-car-lights');
      carLightBtn.addEventListener('click', () => {
        const next = !this.car.lightsOn;
        this.car.setLights(next);
        carLightBtn.classList.toggle('active', next);
      });

      // Touch/Mouse Manual Driving Pad Buttons
      document.querySelectorAll('[data-hold]').forEach((btn) => {
        bindHoldAction(btn, btn.dataset.hold);
      });
    }

    _toggleBulletTime() {
      this.bulletTime = !this.bulletTime;
      const btBtn = document.getElementById('btn-bullettime');
      if (btBtn) btBtn.classList.toggle('active', this.bulletTime);
      this.showBanner(
        this.bulletTime ? 'BULLET TIME · 0.25X' : 'REAL-TIME SPEED',
        this.bulletTime ? '⏱️ 子弹时间慢动作已激活 — 拖动镜头环绕特写！' : '恢复正常好莱坞播放速度',
        1800
      );
    }

    _triggerBikeStunt(stuntName, btnEl) {
      if (this.state !== 'BIKE_RIDING') return;
      this.bicycle.triggerStunt(stuntName);
      this.pelican.triggerSquawk(0.75);
      this.audio.playPelicanSquawk();
      this.camRig.addShake(0.06);

      const labels = {
        wheelie: '🔥 翘头特技 WHEELIE',
        jump: '🦅 腾空兔跳 BUNNY HOP',
        stoppie: '⚡ 翘尾急刹 STOPPIE',
        drift: '💨 甩尾漂移 POWER DRIFT',
        nohands: '🪽 撒把展翅欢呼',
        spin360: '🌀 360° 空中转体特技'
      };
      this.showBanner('STUNT PERFORMED', labels[stuntName] || stuntName, 1600);

      document.querySelectorAll('.stunts-grid .act-btn').forEach((b) => b.classList.remove('active'));
      if (btnEl) {
        btnEl.classList.add('active');
        setTimeout(() => btnEl.classList.remove('active'), 1600);
      }
    }

    _bindKeyboard() {
      window.addEventListener('keydown', (e) => {
        if (e.repeat && ['KeyE', 'KeyB', 'KeyU', 'KeyH', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(e.code)) {
          return;
        }
        const code = e.code;

        if (code === 'KeyU') { this._toggleUI(); return; }
        if (code === 'KeyB') { this._toggleBulletTime(); return; }
        if (code === 'KeyE') {
          if (this.state === 'BIKE_RIDING') this.startTransitionToCar();
          else if (this.state === 'CAR_DRIVING') this.startTransitionToBike();
          return;
        }
        if (code === 'KeyH') {
          this.pelican.triggerSquawk(0.7);
          this.audio.playPelicanSquawk();
          if (this.state === 'CAR_DRIVING') this.audio.playCarHorn();
          return;
        }

        // Bike hotkeys 1-6
        if (this.state === 'BIKE_RIDING') {
          const stuntMap = {
            Digit1: 'wheelie',
            Digit2: 'jump',
            Digit3: 'stoppie',
            Digit4: 'drift',
            Digit5: 'nohands',
            Digit6: 'spin360'
          };
          if (stuntMap[code]) {
            const btn = document.querySelector(`[data-stunt="${stuntMap[code]}"]`);
            this._triggerBikeStunt(stuntMap[code], btn);
            return;
          }
          if (code === 'Space') {
            e.preventDefault();
            this._triggerBikeStunt('jump', document.querySelector('[data-stunt="jump"]'));
            return;
          }
        }

        // Driving controls (Instant smart manual takeover if user presses WASD / Arrow keys while in Car Autopilot!)
        const isDriveKey = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code);
        if (this.state === 'CAR_DRIVING' && isDriveKey && this.car.autopilot) {
          this.setCarDriveMode(false, true);
        }

        if (code === 'KeyW' || code === 'ArrowUp') this.input.gas = true;
        if (code === 'KeyS' || code === 'ArrowDown') this.input.brake = true;
        if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = true;
        if (code === 'KeyD' || code === 'ArrowRight') this.input.right = true;
        if (code === 'Space') { e.preventDefault(); this.input.drift = true; }
        if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.nitro = true;
      });

      window.addEventListener('keyup', (e) => {
        const code = e.code;
        if (code === 'KeyW' || code === 'ArrowUp') this.input.gas = false;
        if (code === 'KeyS' || code === 'ArrowDown') this.input.brake = false;
        if (code === 'KeyA' || code === 'ArrowLeft') this.input.left = false;
        if (code === 'KeyD' || code === 'ArrowRight') this.input.right = false;
        if (code === 'Space') this.input.drift = false;
        if (code === 'ShiftLeft' || code === 'ShiftRight') this.input.nitro = false;
      });
    }

    _updateBikeRiding(dt) {
      const THREE = window.THREE;
      const sliderVal = Number(document.getElementById('bike-speed-slider').value) / 100;
      const wantNitro = (this.bikePace === 'nitro' || this.input.nitro) && this.bikeNitro > 0.03;

      if (wantNitro) {
        this.bikeBoosting = true;
        this.bikeNitro = Math.max(0, this.bikeNitro - dt * 0.22);
      } else {
        this.bikeBoosting = false;
        this.bikeNitro = Math.min(1, this.bikeNitro + dt * 0.14);
      }

      const maxBaseMs = 24; // ~86 km/h sprint
      this.bikeTargetSpeedMs = this.bikeBoosting ? 31 : sliderVal * maxBaseMs;
      if (this.input.gas) this.bikeTargetSpeedMs = Math.min(30, this.bikeTargetSpeedMs + 6);
      if (this.input.brake) this.bikeTargetSpeedMs = Math.max(0, this.bikeTargetSpeedMs - 14);

      this.bikeSpeedMs += (this.bikeTargetSpeedMs - this.bikeSpeedMs) * Math.min(1, dt * 4.2);

      // Lane positioning + manual A/D or auto coastal carve!
      const roadCenter = this.world.getRoadCenterX(this.progress);
      const roadYaw = this.world.getRoadYaw(this.progress);

      let manualSteer = (this.input.left ? -1 : 0) + (this.input.right ? 1 : 0);
      if (manualSteer !== 0) {
        this.bikeLaneOffset = Math.max(-6.6, Math.min(6.6, this.bikeLaneOffset + manualSteer * dt * 5.2));
      } else if (this.bikeAutoWeave) {
        this.bikeLaneOffset = Math.sin(this.elapsedTime * 0.85) * 4.2;
      }

      const desiredX = roadCenter + this.bikeLaneOffset;
      const lateralErr = desiredX - this.bikeWorldX;
      this.bikeWorldX += lateralErr * Math.min(1, dt * 4.8);

      const steerInput = Math.max(-0.85, Math.min(0.85, -lateralErr * 0.28 + (this.world.getRoadSlope(this.progress) * -0.5)));
      this.bikeSteer += (steerInput - this.bikeSteer) * Math.min(1, dt * 7);
      this.bikeYaw = roadYaw + this.bikeSteer * 0.22;

      this.progress += this.bikeSpeedMs * dt;

      this.bicycle.group.position.set(this.bikeWorldX, 0, 0);
      this.bicycle.group.rotation.y = this.bikeYaw;

      const bikeInfo = this.bicycle.update(dt, {
        speedMs: this.bikeSpeedMs,
        steer: this.bikeSteer,
        boosting: this.bikeBoosting,
        parked: false
      });

      this.pelican.updateCycling(dt, {
        leftPedalLocal: bikeInfo.pedals.left,
        rightPedalLocal: bikeInfo.pedals.right,
        speedMs: this.bikeSpeedMs,
        steer: this.bikeSteer,
        stunt: bikeInfo.stunt,
        stuntT: bikeInfo.stuntT,
        boosting: this.bikeBoosting,
        cadencePhase: -this.bicycle.crankAngle
      });

      // Spawn drift smoke & wheelie/nitro sparks!
      if ((bikeInfo.isDrifting || this.bikeBoosting) && Math.random() < 0.45) {
        const rearPos = new THREE.Vector3(this.bikeWorldX, 0.14, 0.65);
        this.world.spawnParticle(
          bikeInfo.isDrifting ? 'smoke' : 'spark',
          rearPos,
          new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.7 + Math.random(), 2.2)
        );
      }

      this.camRig.updateBike(dt, this.elapsedTime, this.bicycle.group, this.bikeSpeedMs, this.bikeBoosting);
      this._updateTelemetryHUD(this.bikeSpeedMs * 3.6, bikeInfo.stunt !== 'none' ? bikeInfo.stunt.toUpperCase() : 'PEDAL', this.bikeNitro, this.bikeBoosting);
      this.audio.updateContinuous({
        mode: 'bike',
        speedKmh: this.bikeSpeedMs * 3.6,
        boosting: this.bikeBoosting,
        drifting: bikeInfo.isDrifting
      });
    }

    _updateTransitionToCar(dt) {
      const THREE = window.THREE;
      this.transTime += dt;
      const t = this.transTime;

      const roadYaw = this.transRoadYaw;
      const rightDir = new THREE.Vector3(Math.cos(roadYaw), 0, Math.sin(roadYaw)); // Vehicle local +X in world!
      const fwdDir = new THREE.Vector3(-Math.sin(roadYaw), 0, -Math.cos(roadYaw));

      // Phase 0 (0 -> 1.35s): Bike brakes to stop & Supercar sweeps in beside it!
      if (t < 1.35) {
        const p = Math.min(1, t / 1.35);
        const ease = 1 - Math.pow(1 - p, 3);

        this.bikeSpeedMs = (1 - ease) * 10;
        this.progress += this.bikeSpeedMs * dt;
        const roadCenter = this.world.getRoadCenterX(this.progress);
        this.transRoadYaw = this.world.getRoadYaw(this.progress);
        this.transBikeX = roadCenter - 1.8;
        this.transCarX = this.transBikeX + 3.65;

        this.bicycle.group.position.set(this.transBikeX, 0, 0);
        this.bicycle.group.rotation.y = this.transRoadYaw;
        const bikeInfo = this.bicycle.update(dt, { speedMs: this.bikeSpeedMs, steer: 0, boosting: false, parked: p > 0.85 });
        this.pelican.updateCycling(dt, {
          leftPedalLocal: bikeInfo.pedals.left,
          rightPedalLocal: bikeInfo.pedals.right,
          speedMs: this.bikeSpeedMs,
          steer: 0,
          cadencePhase: -this.bicycle.crankAngle
        });

        // Car sweeps in from behind (+24m -> 0m) and brakes smoothly!
        const carZ = (1 - ease) * 24;
        this.car.speedMs = (1 - ease) * 26;
        this.car.worldX = this.transCarX;
        this.car.yaw = this.transRoadYaw;
        this.car.group.position.set(this.transCarX, 0, carZ);
        this.car.group.rotation.y = this.transRoadYaw;
        this.car.updateVisuals(dt, this.elapsedTime, 0, true);

        this.camRig.updateTransition(dt, this.elapsedTime, new THREE.Vector3((this.transBikeX + this.transCarX) * 0.5, 0, 0), t, true, this.transRoadYaw);
        return;
      }

      // Freeze bike & car parked side by side
      this.bikeSpeedMs = 0;
      this.car.speedMs = 0;
      this.bicycle.group.position.set(this.transBikeX, 0, 0);
      this.bicycle.group.rotation.y = this.transRoadYaw;
      this.bicycle.update(dt, { speedMs: 0, steer: 0, parked: true });

      this.car.group.position.set(this.transCarX, 0, 0);
      this.car.group.rotation.y = this.transRoadYaw;

      const bikePos = this.bicycle.group.position;
      const carPos = this.car.group.position;
      const hopLandPos = bikePos.clone().addScaledVector(rightDir, 0.95).addScaledVector(fwdDir, -0.2);
      const doorOutsidePos = carPos.clone().addScaledVector(rightDir, -1.32).addScaledVector(fwdDir, -0.22);

      // Phase 1 (1.35 -> 2.35s): Pelican dismounts bicycle onto asphalt!
      if (t < 2.35) {
        if (!this.transAudioFlags.dismount) {
          this.transAudioFlags.dismount = true;
          this.pelican.triggerSquawk(0.6);
          this.audio.playPelicanSquawk();
          this.showBanner('SCENE 02 · 下车', '鹈鹕从自行车上帅气跃下！', 0);
          const startWorld = new THREE.Vector3();
          this.pelican.group.getWorldPosition(startWorld);
          this._detachPelicanToScene(startWorld, this.transRoadYaw);
          this._dismountStart = startWorld.clone();
        }
        const p = (t - 1.35) / 1.0;
        const ease = p * p * (3 - 2 * p);
        const pos = new THREE.Vector3().lerpVectors(this._dismountStart, hopLandPos, ease);
        pos.y = (1 - ease) * 0.95 + Math.sin(p * Math.PI) * 0.35;
        this.pelican.group.position.copy(pos);
        // Turn toward supercar (+X direction = roadYaw - PI/2)
        this.pelican.group.rotation.y = this.transRoadYaw - ease * (Math.PI * 0.5);
        this.pelican.updateWalking(dt, p * Math.PI * 2, 0.6);
        this.car.updateVisuals(dt, this.elapsedTime, 0, false);

        this.camRig.updateTransition(dt, this.elapsedTime, pos, t, true, this.transRoadYaw);
        return;
      }

      // Phase 2 (2.35 -> 3.65s): Gullwing door swings up & Pelican struts to driver doorway!
      if (t < 3.65) {
        if (!this.transAudioFlags.doorOpen) {
          this.transAudioFlags.doorOpen = true;
          this.car.setDoors(1, 0);
          this.audio.playDoorServo(false);
          this.showBanner('SCENE 03 · 鸥翼门升起', '鸥翼门开启 · 鹈鹕走向超跑驾驶位...', 0);
        }
        const p = (t - 2.35) / 1.3;
        const pos = new THREE.Vector3().lerpVectors(hopLandPos, doorOutsidePos, p);
        this.pelican.group.position.copy(pos);
        this.pelican.group.rotation.y = this.transRoadYaw - Math.PI * 0.5;
        this.pelican.updateWalking(dt, p * Math.PI * 5.0, 1.0);
        this.car.updateVisuals(dt, this.elapsedTime, 0, false);

        this.camRig.updateTransition(dt, this.elapsedTime, pos, t, true, this.transRoadYaw);
        return;
      }

      // Phase 3 (3.65 -> 5.0s): Pelican climbs into driver seat, gullwing shuts, V10 engine roars!
      if (t < 5.0) {
        const p = (t - 3.65) / 1.35;
        const seatWorld = this.car.driverSeatAnchor.clone().applyMatrix4(this.car.chassis.matrixWorld);

        if (p < 0.52) {
          const ep = p / 0.52;
          const smooth = ep * ep * (3 - 2 * ep);
          const pos = new THREE.Vector3().lerpVectors(doorOutsidePos, seatWorld, smooth);
          pos.y += Math.sin(ep * Math.PI) * 0.25;
          this.pelican.group.position.copy(pos);
          // Turn forward to face steering wheel!
          this.pelican.group.rotation.y = (this.transRoadYaw - Math.PI * 0.5) + smooth * (Math.PI * 0.5);
          this.pelican.updateWalking(dt, ep * Math.PI * 2, 0.4);
        } else {
          if (!this.transAudioFlags.seated) {
            this.transAudioFlags.seated = true;
            this._attachPelicanToCar();
            this.car.setDoors(0, 0);
            this.audio.playDoorServo(true);
            this.showBanner('SCENE 04 · 登车点火', '鹈鹕进入驾驶位 · V10 双涡轮引擎咆哮启动！', 2200);
          }
          if (p > 0.78 && !this.transAudioFlags.ignition) {
            this.transAudioFlags.ignition = true;
            this.audio.playIgnitionRoar();
            this.pelican.triggerSquawk(0.65);
            this.car.boosting = true;
            this.camRig.addShake(0.12);
            this._triggerFlash();
          }
          this.pelican.updateDriving(dt, { steer: 0, speedMs: 0, throttle: p > 0.78 ? 1 : 0, boosting: p > 0.78, time: this.elapsedTime });
        }

        this.car.updateVisuals(dt, this.elapsedTime, p > 0.78 ? 1 : 0, false);
        this.camRig.updateTransition(dt, this.elapsedTime, carPos, t, true, this.transRoadYaw);
        return;
      }

      // Transition Complete -> Enter CAR_DRIVING!
      this.car.boosting = false;
      this.car.speedMs = 14;
      this.car.worldX = this.transCarX;
      this.car.yaw = this.transRoadYaw;
      this.parkedBikeProgress = this.progress;
      this.parkedBikeX = this.transBikeX;

      this.state = 'CAR_DRIVING';
      // Honor currently selected car camera button
      const activeCamBtn = document.querySelector('[data-carcam].active');
      const camId = activeCamBtn ? activeCamBtn.dataset.carcam : 'ext_chase';
      this.camRig.setCarMode(camId, new THREE.Vector3(this.car.worldX, 1.05, 0));
      this.pelican.neckBase.visible = camId !== 'interior_pov';
      this._updateModeUI();
      this.showBanner(
        this.car.autopilot ? 'CAR MODE · AI 自动驾驶' : 'CAR MODE · 人工接管',
        '切换车内/车外多种视角，或按 WASD 随时接管驾驶！',
        3200
      );
    }

    _updateTransitionToBike(dt) {
      const THREE = window.THREE;
      this.transTime += dt;
      const t = this.transTime;

      const roadYaw = this.transRoadYaw;
      const rightDir = new THREE.Vector3(Math.cos(roadYaw), 0, Math.sin(roadYaw));
      const fwdDir = new THREE.Vector3(-Math.sin(roadYaw), 0, -Math.cos(roadYaw));

      // Phase 0 (0 -> 1.0s): Supercar brakes smoothly to 0
      if (t < 1.0) {
        const p = t / 1.0;
        const ease = 1 - Math.pow(1 - p, 3);
        this.car.speedMs = this.car.speedMs * Math.max(0, 1 - dt * 5);
        this.progress += this.car.speedMs * dt;
        const roadCenter = this.world.getRoadCenterX(this.progress);
        this.transRoadYaw = this.world.getRoadYaw(this.progress);
        this.transCarX = roadCenter + 1.8;
        this.transBikeX = this.transCarX - 3.65;

        this.car.worldX += (this.transCarX - this.car.worldX) * Math.min(1, dt * 5);
        this.car.yaw += (this.transRoadYaw - this.car.yaw) * Math.min(1, dt * 5);
        this.car.group.position.set(this.car.worldX, 0, 0);
        this.car.group.rotation.y = this.car.yaw;
        this.car.updateVisuals(dt, this.elapsedTime, 0, true);

        this.bicycle.group.position.set(this.transBikeX, 0, -(1 - ease) * 14);
        this.bicycle.group.rotation.y = this.transRoadYaw;
        this.bicycle.update(dt, { speedMs: 0, parked: true });
        this.pelican.updateDriving(dt, { steer: 0, speedMs: 0, throttle: 0, time: this.elapsedTime });
        this.camRig.updateTransition(dt, this.elapsedTime, this.car.group.position, t, false, this.transRoadYaw);
        return;
      }

      this.car.speedMs = 0;
      this.car.group.position.set(this.transCarX, 0, 0);
      this.car.group.rotation.y = this.transRoadYaw;
      this.bicycle.group.position.set(this.transBikeX, 0, 0);
      this.bicycle.group.rotation.y = this.transRoadYaw;
      this.bicycle.update(dt, { speedMs: 0, parked: true });

      const carPos = this.car.group.position;
      const bikePos = this.bicycle.group.position;
      const doorOutsidePos = carPos.clone().addScaledVector(rightDir, -1.32).addScaledVector(fwdDir, -0.22);
      const bikeSidePos = bikePos.clone().addScaledVector(rightDir, 0.92).addScaledVector(fwdDir, -0.2);

      // Phase 1 (1.0 -> 2.1s): Open gullwing & step out
      if (t < 2.1) {
        if (!this.transAudioFlags.exitOpen) {
          this.transAudioFlags.exitOpen = true;
          this.car.setDoors(1, 0);
          this.audio.playDoorServo(false);
          const seatWorld = new THREE.Vector3();
          this.pelican.group.getWorldPosition(seatWorld);
          this._detachPelicanToScene(seatWorld, this.transRoadYaw);
          this._exitStart = seatWorld.clone();
          this.showBanner('EXIT SUPERCAR', '鸥翼门开启 · 鹈鹕步出超跑', 0);
        }
        const p = (t - 1.0) / 1.1;
        const pos = new THREE.Vector3().lerpVectors(this._exitStart, doorOutsidePos, p);
        pos.y = (1 - p) * 0.48 + Math.sin(p * Math.PI) * 0.22;
        this.pelican.group.position.copy(pos);
        this.pelican.group.rotation.y = this.transRoadYaw + p * (Math.PI * 0.5);
        this.pelican.updateWalking(dt, p * Math.PI * 2, 0.5);
        this.car.updateVisuals(dt, this.elapsedTime, 0, false);
        this.camRig.updateTransition(dt, this.elapsedTime, pos, t, false, this.transRoadYaw);
        return;
      }

      // Phase 2 (2.1 -> 3.3s): Walk back to bike & close door
      if (t < 3.3) {
        if (!this.transAudioFlags.walkBike) {
          this.transAudioFlags.walkBike = true;
          this.car.setDoors(0, 0);
          this.audio.playDoorServo(true);
        }
        const p = (t - 2.1) / 1.2;
        const pos = new THREE.Vector3().lerpVectors(doorOutsidePos, bikeSidePos, p);
        this.pelican.group.position.copy(pos);
        this.pelican.group.rotation.y = this.transRoadYaw + Math.PI * 0.5;
        this.pelican.updateWalking(dt, p * Math.PI * 4.5, 1.0);
        this.car.updateVisuals(dt, this.elapsedTime, 0, false);
        this.camRig.updateTransition(dt, this.elapsedTime, pos, t, false, this.transRoadYaw);
        return;
      }

      // Phase 3 (3.3 -> 4.1s): Hop back onto bicycle saddle!
      if (t < 4.1) {
        const p = (t - 3.3) / 0.8;
        const saddleWorld = this.bicycle.saddleAnchor.clone().applyMatrix4(this.bicycle.framePivot.matrixWorld);
        const pos = new THREE.Vector3().lerpVectors(bikeSidePos, saddleWorld, p);
        pos.y += Math.sin(p * Math.PI) * 0.36;
        this.pelican.group.position.copy(pos);
        this.pelican.group.rotation.y = (this.transRoadYaw + Math.PI * 0.5) - p * (Math.PI * 0.5);
        this.pelican.updateWalking(dt, p * Math.PI * 2, 0.4);
        this.car.updateVisuals(dt, this.elapsedTime, 0, false);
        this.camRig.updateTransition(dt, this.elapsedTime, bikePos, t, false, this.transRoadYaw);
        return;
      }

      // Complete -> Back to BIKE_RIDING!
      this._attachPelicanToBike();
      this.car.group.visible = false;
      this.bikeWorldX = this.transBikeX;
      this.bikeLaneOffset = this.bikeWorldX - this.world.getRoadCenterX(this.progress);
      this.bikeSpeedMs = 12;
      this.state = 'BIKE_RIDING';
      this.pelican.triggerSquawk(0.6);
      this.audio.playPelicanSquawk();

      const activeBikeCam = document.querySelector('[data-bikecam].active');
      const bCamId = activeBikeCam ? activeBikeCam.dataset.bikecam : 'orbit';
      this.camRig.setBikeMode(bCamId, new THREE.Vector3(this.bikeWorldX, 1.15, 0));
      this._updateModeUI();
      this.showBanner('BIKE MODE RESUMED', '🚲 鹈鹕重返特技自行车！', 2200);
    }

    _updateCarDriving(dt) {
      const THREE = window.THREE;
      const result = this.car.updateDrivingPhysics(dt, this.world, this.progress, this.input, this.elapsedTime);
      this.progress = result.newProgress;

      // Keep the left-behind parked bicycle scrolling naturally behind until out of sight
      if (this.bicycle.group.visible) {
        const bikeLocalZ = -(this.parkedBikeProgress - this.progress);
        if (bikeLocalZ > 72) {
          this.bicycle.group.visible = false;
        } else {
          this.bicycle.group.position.set(this.parkedBikeX, 0, bikeLocalZ);
          this.bicycle.update(dt, { speedMs: 0, parked: true });
        }
      }

      // Update Pelican seated inside driver's seat gripping the turning steering wheel!
      this.pelican.updateDriving(dt, {
        steer: this.car.steerAngle,
        speedMs: Math.abs(this.car.speedMs),
        throttle: result.throttle,
        boosting: this.car.boosting,
        time: this.elapsedTime
      });

      // Spawn tire smoke on drift / heavy brake and sparks on guardrail scrape!
      if ((this.car.isDrifting || (result.braking && Math.abs(this.car.speedMs) > 26)) && Math.random() < 0.65) {
        [-1.0, 1.0].forEach((side) => {
          const wp = new THREE.Vector3(side, 0.16, 1.55).applyMatrix4(this.car.group.matrixWorld);
          this.world.spawnParticle('smoke', wp, new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.6 + Math.random() * 0.6, 1.5));
        });
      }
      if (result.hitRail && Math.random() < 0.85) {
        const side = this.car.worldX > this.world.getRoadCenterX(this.progress) ? 1.1 : -1.1;
        const sp = new THREE.Vector3(side, 0.55, -0.5).applyMatrix4(this.car.group.matrixWorld);
        this.world.spawnParticle('spark', sp, new THREE.Vector3(-side * 2.5, 2.5 + Math.random() * 2, 3.0));
        this.camRig.addShake(0.08);
      }
      if (this.car.boosting) {
        this.camRig.addShake(0.025);
      }

      this.camRig.updateCar(dt, this.elapsedTime, this.car);
      this._updateTelemetryHUD(
        result.telemetry.speedKmh,
        `GEAR ${result.telemetry.gear}`,
        this.car.nitro,
        this.car.boosting
      );

      this.audio.updateContinuous({
        mode: 'car',
        speedKmh: result.telemetry.speedKmh,
        rpm: result.telemetry.rpm,
        boosting: this.car.boosting,
        drifting: this.car.isDrifting
      });
    }

    _updateTelemetryHUD(speedKmh, gearText, nitroVal, boosting) {
      const spEl = document.getElementById('hud-speed');
      const gEl = document.getElementById('hud-gear');
      const nEl = document.getElementById('hud-nitro-fill');
      const sEl = document.getElementById('hud-status-mini');
      const speedLines = document.getElementById('speed-lines-overlay');

      if (spEl) spEl.textContent = String(Math.round(Math.abs(speedKmh)));
      if (gEl) gEl.textContent = gearText;
      if (nEl) nEl.style.width = `${Math.round(nitroVal * 100)}%`;
      if (sEl) sEl.textContent = boosting ? 'BOOSTING!' : (nitroVal > 0.95 ? 'READY' : 'RECHARGING');

      if (speedLines) {
        const lineOpacity = boosting ? 0.52 : Math.max(0, (speedKmh - 140) / 260);
        speedLines.style.opacity = lineOpacity.toFixed(2);
      }
    }

    _animate() {
      requestAnimationFrame(() => this._animate());

      const rawDt = Math.min(0.05, this.clock.getDelta());
      const dt = this.bulletTime ? rawDt * 0.25 : rawDt;
      this.elapsedTime += dt;

      let heroX = this.bikeWorldX;
      let heroSpeedMs = this.bikeSpeedMs;

      if (this.state === 'BIKE_RIDING') {
        this._updateBikeRiding(dt);
        heroX = this.bikeWorldX;
        heroSpeedMs = this.bikeSpeedMs;
      } else if (this.state === 'TRANSITION_TO_CAR') {
        this._updateTransitionToCar(dt);
        heroX = (this.transBikeX + this.transCarX) * 0.5;
        heroSpeedMs = this.bikeSpeedMs;
      } else if (this.state === 'CAR_DRIVING') {
        this._updateCarDriving(dt);
        heroX = this.car.worldX;
        heroSpeedMs = Math.abs(this.car.speedMs);
      } else if (this.state === 'TRANSITION_TO_BIKE') {
        this._updateTransitionToBike(dt);
        heroX = (this.transBikeX + this.transCarX) * 0.5;
        heroSpeedMs = Math.abs(this.car.speedMs);
      }

      this.world.update(dt, this.elapsedTime, this.progress, heroX, heroSpeedMs);
      this.composer.render();
    }
  }

  function boot() {
    if (window.__THREE_LOADED__) {
      window.pelicanApp = new PelicanOverdriveApp();
    } else {
      window.addEventListener('three-ready', () => {
        window.pelicanApp = new PelicanOverdriveApp();
      }, { once: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
