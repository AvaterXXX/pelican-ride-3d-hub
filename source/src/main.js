import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createWorld, SUN_DIR } from './world.js';
import { Pelican } from './pelican.js';
import { Rig, MODE } from './rig.js';
import { CameraRig, CAM } from './camera.js';
import { DustSystem, SpeedFX, Tumbleweeds } from './fx.js';
import { UI } from './ui.js';
import { AudioEngine } from './audio.js';
import { clamp, damp, lerp, V3 } from './util.js';

/* ------------------------------------------------------------ grade shader */

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.85 },
    uGrain: { value: 0.032 },
    uAberration: { value: 0.45 },
    uSaturation: { value: 1.04 },
    uContrast: { value: 1.02 },
    uTint: { value: new THREE.Vector3(1.03, 1.0, 0.965) },
    uLetterbox: { value: 0.0 },
    uLift: { value: new THREE.Vector3(0.010, 0.007, 0.004) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,
  fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uAberration, uSaturation, uContrast, uLetterbox;
    uniform vec3 uTint, uLift;
    varying vec2 vUv;

    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }

    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);

      float ab = uAberration * 0.0012 * (0.25 + r2 * 2.0);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * ab).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * ab).b;

      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      col *= uTint;
      // warm shadow lift, cool highlights — desert look, no magenta cast
      col += uLift * (1.0 - smoothstep(0.0, 0.40, luma));
      col.b -= (1.0 - smoothstep(0.0, 0.30, luma)) * 0.012;

      float vig = 1.0 - uVignette * 0.55 * smoothstep(0.10, 0.80, r2 * 2.0);
      col *= vig;

      float g = hash(uv * 1024.0 + vec2(uTime * 37.0, uTime * 21.0)) - 0.5;
      col += g * uGrain * (0.55 + 0.45 * (1.0 - luma));

      float lb = uLetterbox;
      float bar = step(uv.y, lb) + step(1.0 - lb, uv.y);
      col = mix(col, vec3(0.0), bar);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

/* ------------------------------------------------------------ app */

class App {
  constructor() {
    const canvas = document.getElementById('gl');
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.85));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(new THREE.Color('#e0b184'), 0.0045);

    this.camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.08, 8000);

    this.world = createWorld(this.scene);
    this.pelican = new Pelican();
    this.scene.add(this.pelican.root);
    this.rig = new Rig(this.scene, this.pelican);
    this.rig.setNight(this.world.env.night);

    this.camRig = new CameraRig(this.camera, canvas);
    this.camRig.setSubject('bike');
    this._lastMode = this.rig.mode;
    this.timeHour = 17.4;

    this.dust = new DustSystem(this.scene, 620);
    this.speedFX = new SpeedFX(this.scene);
    this.tumble = new Tumbleweeds(this.scene, 24);

    this.audio = new AudioEngine();

    /* post */
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.72, 0.82);
    composer.addPass(bloom);
    const grade = new ShaderPass(GradeShader);
    composer.addPass(grade);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.bloom = bloom;
    this.grade = grade;

    this.ui = new UI(this);
    this.clock = new THREE.Clock();
    this.time = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.fps = 60;

    this.dustCooldown = 0;
    this.fade = 1;

    addEventListener('resize', () => this.onResize());
    this.onResize();

    this._loop = this._loop.bind(this);
    this._carMatrix = new THREE.Matrix4();
    // warm up shaders before showing
    this.renderer.compile(this.scene, this.camera);
    requestAnimationFrame(this._loop);

    // Small diagnostic hook used by the visual regression script.
    this._raycaster = new THREE.Raycaster();
  }

  probeNDC(x, y) {
    this._raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
    const hits = this._raycaster.intersectObject(this.scene, true);
    return hits.slice(0, 8).map((h) => {
      const names = [];
      let o = h.object;
      while (o && names.length < 4) { names.push(o.name || o.type); o = o.parent; }
      return {
        dist: +h.distance.toFixed(3),
        point: h.point.toArray().map((n) => +n.toFixed(3)),
        names,
        mat: h.object.material && h.object.material.color ? '#' + h.object.material.color.getHexString() : '',
      };
    });
  }

  onResize() {
    const w = innerWidth, h = innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
  }

  setCameraMode(id) {
    this.camRig.setMode(id);
    this.ui.syncCamButtons();
  }

  /* ------------------------------------------------------ time of day */

  setTimeOfDay(hour) {
    this.timeHour = clamp(hour, 0, 24);
    this.world.setTime(this.timeHour);
    if (this.ui) this.ui.setTime(this.timeHour);
  }

  cycleTimePreset() {
    const presets = [17.4, 12.2, 18.75, 21.4];
    let idx = 0;
    let best = Infinity;
    presets.forEach((h, i) => {
      const d = Math.abs(h - this.timeHour);
      if (d < best) { best = d; idx = i; }
    });
    this.setTimeOfDay(presets[(idx + 1) % presets.length]);
    this.audio.click();
  }

  /* ------------------------------------------------------ actions */

  doAction(name) {
    const r = this.rig;
    switch (name) {
      case 'stand': r.actions.stand = 1; this.audio.bell(); break;
      case 'cheer': r.actions.cheer = 1; this.audio.trumpet(); break;
      case 'sprint': r.actions.sprint = 1; r.targetSpeed = Math.max(r.targetSpeed, 17); break;
      case 'wheelie': r.actions.wheelie = 1; break;
      case 'wobble': r.actions.wobble = 1; r.targetSpeed = Math.max(r.targetSpeed, 12); break;
      case 'drift': r.doAction('drift'); this.audio.whoosh(); break;
      case 'boost': r.doAction('boost'); this.audio.whoosh(); break;
      case 'horn': this.audio.horn(); return;
      case 'cruise': r.doAction('cruise'); break;
    }
    this.audio.click();
  }

  toggleEnterCar() {
    const r = this.rig;
    if (r.mode === MODE.BIKE) {
      if (r.enterCar()) {
        this.audio.whoosh();
        this.setCameraMode('transition');
        this.ui.setScenePhase('transition');
      }
    } else if (r.mode === MODE.CAR) {
      if (r.exitCar()) {
        this.audio.whoosh();
        this.setCameraMode('transition');
        this.ui.setScenePhase('exit');
      } else {
        this.ui.toast('先减速再下车');
      }
    }
  }

  setAutopilot(on) {
    const c = this.rig.carState;
    c.autopilot = !!on;
    if (!c.autopilot) {
      c.thr = 0;
      c.brk = 0.15;
    }
    this.audio.click();
    this.ui.syncAutopilot();
  }

  toggleAutopilot() {
    this.setAutopilot(!this.rig.carState.autopilot);
  }

  /* ------------------------------------------------------ loop */

  _loop() {
    requestAnimationFrame(this._loop);
    let dt = this.clock.getDelta();
    dt = Math.min(dt, 1 / 24);
    this.time += dt;

    const rig = this.rig;
    const c = rig.carState;

    // keyboard / touch input for manual driving
    this.ui.tickInput(dt);
    const input = this.ui.input;

    // Any driving key pressed while the AI is driving hands control over
    // immediately, so "manual takeover" is one keypress away.
    if (rig.mode === MODE.CAR && c.autopilot && input.manualIntent) {
      this.setAutopilot(false);
      this.ui.toast('已接管 · WASD 手动驾驶');
    }

    rig.controls = {
      throttle: c.autopilot ? 0 : input.throttle,
      brake: c.autopilot ? 0 : input.brake,
      steer: c.autopilot ? 0 : input.steer,
    };

    rig.setNight(this.world.env.night);
    rig.update(dt);
    rig.updateCameraSubject = true;

    // camera subject
    const kind = (rig.mode === MODE.CAR || rig.mode === MODE.GETTING_OUT ||
      (rig.mode === MODE.TRANSITION && rig.tr && rig.tr.phase !== 'brake' && rig.tr.phase !== 'hopOff'))
      ? 'car' : 'bike';
    this.camRig.setSubject(kind);

    // A clean cut when the vehicle changes: the car gets a hero chase shot,
    // the bicycle gets the director back.
    if (rig.mode !== this._lastMode) {
      if (rig.mode === MODE.CAR) this.setCameraMode('chase');
      else if (rig.mode === MODE.BIKE) {
        // Returning from the car, orbit from the side away from the parked car.
        // On a fresh load, keep the film camera.
        if (this._lastMode === MODE.GETTING_OUT) {
          this.camRig.orbit.az = 0.9;
          this.camRig.orbit.el = 0.20;
          this.setCameraMode('orbit');
        } else {
          this.setCameraMode('cinematic');
        }
      }
      this._lastMode = rig.mode;
    }
    rig.car.group.updateMatrixWorld(true);
    rig.bicycle.group.updateMatrixWorld(true);
    this._carMatrix.copy(rig.car.group.matrixWorld);

    let subjectPos, subjectQuat;
    if (kind === 'car') {
      subjectPos = rig.car.group.getWorldPosition(new THREE.Vector3());
      subjectQuat = rig.car.group.getWorldQuaternion(new THREE.Quaternion());
    } else {
      subjectPos = rig.bicycle.group.getWorldPosition(new THREE.Vector3());
      subjectQuat = rig.bicycle.group.getWorldQuaternion(new THREE.Quaternion());
    }

    let transitionCenter = null;
    if (rig.mode === MODE.TRANSITION) {
      transitionCenter = rig.bicycle.group.position.clone().lerp(rig.car.group.position, 0.52);
      transitionCenter.y = 1.0;
    } else if (rig.mode === MODE.GETTING_OUT) {
      // During the exit the parked bicycle is still at the old spot until the
      // remount. Frame the car itself so the camera doesn't end up staring at
      // empty road halfway between two distant vehicles.
      transitionCenter = rig.car.group.position.clone();
      transitionCenter.y = 1.0;
    }

    const speed = kind === 'car' ? c.speed : rig.speed;
    this.camRig.update(dt, {
      subjectPos, subjectQuat, speed, subjectKind: kind,
      carMatrix: this._carMatrix,
      transitionCenter,
    });

    // camera rumble from speed
    const rumble = kind === 'car' ? clamp(c.speed / 45, 0, 1) : 0;
    if (rumble > 0.05) this.camRig.addShake(dt * rumble * 0.35);

    /* world */
    this.world.update(dt, subjectPos, this.camera);

    /* fx */
    this.dustCooldown -= dt;
    if (this.dustCooldown <= 0) {
      this.dustCooldown = 0.045;
      if (kind === 'car' && c.speed > 10) {
        const sideX = Math.random() > 0.5 ? 0.92 : -0.92;
        const rear = rig.car.group.localToWorld(V3(sideX, 0.10, 1.45));
        this.dust.spawnBurst(rear, 1, 0.18, 0.55 + c.speed * 0.012, 0.55);
      } else if (kind === 'bike' && rig.actions.sprint > 0.15) {
        const rear = rig.bicycle.group.localToWorld(V3(0, 0.05, 0.52));
        this.dust.spawnBurst(rear, 1, 0.14, 0.7, 0.42);
      }
    }

    this.dust.update(dt, V3(0.55, 0, 0));
    const speedFx = kind === 'car' ? clamp((c.speed - 34) / 28, 0, 1) * 0.75 : clamp((rig.speed - 12) / 10, 0, 1) * 0.3;
    this.speedFX.update(this.camera, speedFx, c.speed);
    this.tumble.update(dt, subjectPos.z, this.camera.position);

    /* visibility: interior shots cut away the outer skin (standard cockpit
       camera cheat), and a true first-person shot hides the player's own head
       and bill so they can never clip into the near plane. */
    const cockpitView = kind === 'car' &&
      (this.camRig.mode === 'cockpit' || this.camRig.mode === 'cockpitDash');
    this.rig.car.setCockpitCutaway(cockpitView);
    const firstPerson = kind === 'car' && this.camRig.mode === 'cockpit';
    this.rig.car.setDrivingHands(false);
    this.pelican.root.visible = !firstPerson;

    /* post */
    this.grade.uniforms.uTime.value = this.time;
    const cine = this.camRig.mode === 'cinematic' || this.camRig.mode === 'transition';
    this.grade.uniforms.uLetterbox.value = damp(this.grade.uniforms.uLetterbox.value, cine || kind === 'car' ? 0.055 : 0.0, 4, dt);
    const cockpit = this.camRig.mode.startsWith('cockpit');
    const night = this.world.env.night;
    this.bloom.strength = damp(this.bloom.strength, (cockpit ? 0.22 : 0.46) + night * 0.20, 3, dt);
    this.grade.uniforms.uVignette.value = damp(this.grade.uniforms.uVignette.value, (cockpit ? 0.55 : 0.9) + night * 0.08, 3, dt);
    this.renderer.toneMappingExposure = damp(this.renderer.toneMappingExposure, this.world.env.exposure, 2.2, dt);

    this.composer.render();

    /* ui */
    this.fpsAccum += dt; this.fpsFrames++;
    if (this.fpsAccum > 0.5) {
      this.fps = this.fpsFrames / this.fpsAccum;
      this.fpsAccum = 0; this.fpsFrames = 0;
      this.ui.updateStats(this.fps);
    }
    this.ui.update(dt, rig, kind);

    /* audio params */
    this.audio.setEngine(kind === 'car' ? c.speed / 58 : 0, rig.controls.throttle);
    this.audio.update(dt);
  }
}

addEventListener('DOMContentLoaded', () => {
  window.__app = new App();
});
