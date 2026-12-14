import * as THREE from 'three';
import { clamp, damp, lerp } from './utils.js';
import { CAR_COCKPIT_EYE, CAR_COCKPIT_LOOK, CAR_CABIN_EYE, CAR_CABIN_LOOK } from './car.js';

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _left = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _tmp = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _deltaPos = new THREE.Vector3();
const _deltaLook = new THREE.Vector3();

const BIKE_VIEWS = {
  orbit: { label: '电影环绕' },
  hero: { label: '低机位英雄' },
  chase: { label: '追随' },
  free: { label: '自由运镜' },
};

const CAR_VIEWS = {
  chase: { label: '追尾', interior: false },
  cinematic: { label: '电影环绕', interior: false },
  low: { label: '低机位', interior: false },
  cockpit: { label: '驾驶舱', interior: true },
  cabin: { label: '座舱侧窗', interior: true },
};

export class CameraDirector {
  constructor(camera, domElement) {
    this.camera = camera;
    this.dom = domElement;
    this.phase = 'bike';
    this.view = 'orbit';
    this.scripted = false;
    this.inputEnabled = true;
    this.snapNext = true;
    this.userAz = 0;
    this.userEl = 0;
    this.userZoom = 1;
    this.free = { az: 1.03, el: 0.11, R: 7.3 };
    this.currentPos = new THREE.Vector3();
    this.currentLook = new THREE.Vector3();
    this.fov = 40;
    this.currentSph = { az: 1.03, el: 0.11, R: 7.3 };
    this.dragging = false;
    this._lastX = 0;
    this._lastY = 0;
    this._pointerId = null;
    this._scriptedPos = new THREE.Vector3();
    this._scriptedLook = new THREE.Vector3();
    this._scriptedFov = 45;
    this._dampLambda = 7.5;
    this.prevBasePos = new THREE.Vector3();
    this.prevBaseLook = new THREE.Vector3();
    this.blendLeft = 0;

    this._onDown = this._onDown.bind(this);
    this._onMove = this._onMove.bind(this);
    this._onUp = this._onUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onDbl = this._onDbl.bind(this);
    domElement.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove);
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
    domElement.addEventListener('wheel', this._onWheel, { passive: false });
    domElement.addEventListener('dblclick', this._onDbl);
    domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  setPhase(phase) {
    this.phase = phase;
  }

  setScripted(pos, look, fov = 45, { snap = false, lambda = 6 } = {}) {
    this.scripted = true;
    this.inputEnabled = false;
    this._scriptedPos.copy(pos);
    this._scriptedLook.copy(look);
    this._scriptedFov = fov;
    this._dampLambda = lambda;
    if (snap) this.snapNext = true;
  }

  setView(view, { snap = false } = {}) {
    const prevInterior = this.phase === 'car' && CAR_VIEWS[this.view]?.interior;
    this.scripted = false;
    this.inputEnabled = true;
    this._dampLambda = 7.5;
    const changed = view !== this.view || this.phase !== this._lastPhaseForView;
    this._lastPhaseForView = this.phase;
    if (view === 'free' && changed) {
      this.free.az = this.currentSph.az;
      this.free.el = this.currentSph.el;
      this.free.R = this.currentSph.R;
    }
    this.view = view;
    this.userAz = 0;
    this.userEl = 0;
    this.userZoom = 1;
    const nowInterior = this.phase === 'car' && CAR_VIEWS[view]?.interior;
    if (snap || (changed && (nowInterior || prevInterior))) {
      this.snapNext = true;
      this.blendLeft = 0;
    } else if (changed) {
      this.blendLeft = 0.65;
    }
  }

  resetViewOffset() {
    if (this.view === 'free') {
      this.free.az = 1.03;
      this.free.el = 0.11;
      this.free.R = 7.3;
    }
    this.userAz = 0;
    this.userEl = 0;
    this.userZoom = 1;
    this.blendLeft = 0.55;
  }

  snap() {
    this.snapNext = true;
  }

  _isInterior() {
    return this.phase === 'car' && (this.view === 'cockpit' || this.view === 'cabin');
  }

  _onDown(e) {
    if (!this.inputEnabled || this.scripted) return;
    if (e.button !== undefined && e.button !== 0) return;
    this.dragging = true;
    this._pointerId = e.pointerId;
    this._lastX = e.clientX;
    this._lastY = e.clientY;
    try { this.dom.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    this.dom.classList.add('grabbing');
    e.preventDefault();
  }

  _onMove(e) {
    if (!this.dragging || !this.inputEnabled) return;
    if (this._pointerId !== null && e.pointerId !== this._pointerId) return;
    const dx = e.clientX - this._lastX;
    const dy = e.clientY - this._lastY;
    this._lastX = e.clientX;
    this._lastY = e.clientY;
    if (this._isInterior()) {
      const sens = this.view === 'cockpit' ? 0.0028 : 0.0024;
      this.userAz = clamp(this.userAz - dx * sens, this.view === 'cockpit' ? -1.15 : -0.95, this.view === 'cockpit' ? 1.15 : 0.95);
      this.userEl = clamp(this.userEl + dy * sens * 0.8, -0.40, 0.42);
    } else if (this.view === 'free' && !this.scripted) {
      this.free.az -= dx * 0.0042;
      this.free.el = clamp(this.free.el + dy * 0.003, 0.02, 1.15);
    } else {
      this.userAz -= dx * 0.0042;
      this.userEl = clamp(this.userEl + dy * 0.003, -0.8, 0.8);
    }
    e.preventDefault();
  }

  _onUp(e) {
    if (!this.dragging) return;
    if (this._pointerId !== null && e.pointerId !== undefined && e.pointerId !== this._pointerId) return;
    this.dragging = false;
    this._pointerId = null;
    this.dom.classList.remove('grabbing');
    try { this.dom.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  _onWheel(e) {
    if (!this.inputEnabled || this.scripted) return;
    e.preventDefault();
    const delta = e.deltaY;
    if (this.view === 'free' && this.phase === 'bike') {
      this.free.R = clamp(this.free.R * Math.exp(delta * 0.0011), 3.4, 16);
    } else {
      this.userZoom = clamp(this.userZoom * Math.exp(-delta * 0.0010), 0.72, 1.45);
    }
  }

  _onDbl(e) {
    if (!this.inputEnabled) return;
    this.resetViewOffset();
    e.preventDefault();
  }

  /**
   * ctx: { bike, bikeRoot, car, bikeLean, styleShake, speedNorm, extraShake }
   */
  update(dt, time, ctx) {
    let basePos = _pos, baseLook = _look, fov = 45;
    if (this.scripted) {
      basePos.copy(this._scriptedPos);
      baseLook.copy(this._scriptedLook);
      fov = this._scriptedFov;
    } else if (this.phase === 'bike' || ctx.phase === 'bike') {
      const bike = ctx.bike;
      const bx = bike.root.position.x, bz = bike.root.position.z;
      const view = this.view;
      let lead = 0.15, focusY = 1.34, fw = 38;
      let az, el, R;
      if (view === 'free') {
        az = this.free.az; el = clamp(this.free.el, 0.02, 1.15); R = this.free.R;
        lead = 0.15; focusY = 1.34; fw = 38;
      } else if (view === 'hero') {
        az = 2.44 + 0.08 * Math.sin(time * 0.12);
        el = 0.045 + 0.012 * Math.sin(time * 0.18);
        R = 6.25 + 0.25 * Math.sin(time * 0.2);
        lead = 0.15; focusY = 1.22; fw = 34;
      } else if (view === 'chase') {
        az = 0.24 + 0.055 * Math.sin(time * 0.24);
        el = 0.225 + 0.015 * Math.sin(time * 0.31);
        R = 8.2 + 0.25 * Math.sin(time * 0.17);
        lead = 1.55; focusY = 1.28; fw = 48;
      } else {
        // default cinematic orbit
        az = 1.03 + 0.28 * Math.sin(time * 0.095 - 0.5);
        el = 0.085 + 0.022 * Math.sin(time * 0.17);
        R = 7.4 + 0.3 * Math.sin(time * 0.09);
        lead = 0.2; focusY = 1.34; fw = 38;
      }
      if (view !== 'free') {
        az += this.userAz;
        el = clamp(el + this.userEl, 0.02, 1.15);
        R = R / this.userZoom;
      }
      el = clamp(el, 0.02, 1.15);
      const ce = Math.cos(el), se = Math.sin(el);
      const fx = 0, fz = 1; // bike heads +Z; tiny yaw is ignored for framing
      basePos.set(
        bx + Math.sin(az) * R * ce,
        focusY + se * R,
        bz - Math.cos(az) * R * ce,
      );
      baseLook.set(bx, focusY + 0.05, bz + lead);
      fov = fw;
      // tiny dynamic lean of the framing with style speed
      if (ctx.bikeFocusYShift) baseLook.y += ctx.bikeFocusYShift;
      this.currentSph.az = az; this.currentSph.el = el; this.currentSph.R = R;
    } else {
      // car exterior / interior views
      const car = ctx.car;
      const h = car.root.rotation.y;
      _forward.set(Math.sin(h), 0, Math.cos(h));
      _left.set(Math.cos(h), 0, -Math.sin(h));
      const cx = car.root.position.x, cz = car.root.position.z;
      const view = this.view;
      if (view === 'cockpit' || view === 'cabin') {
        const eyeLocal = view === 'cockpit' ? _eye.copy(CAR_COCKPIT_EYE) : _eye.copy(CAR_CABIN_EYE);
        let yaw, pitch;
        if (view === 'cockpit') {
          yaw = this.userAz - 0.0;
          pitch = -0.10 + this.userEl;
          // subtle road vibration / body motion
          const sn = clamp(Math.abs(car.speed) / 40, 0, 1);
          eyeLocal.y += Math.sin(time * 17.0) * 0.0016 * sn + car.body.position.y * 0.6;
          _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
          _tmp.copy(eyeLocal).addScaledVector(_dir, 8);
          fov = 62 / this.userZoom;
        } else {
          _dir.copy(CAR_CABIN_LOOK).sub(CAR_CABIN_EYE).normalize();
          const baseYaw = Math.atan2(_dir.x, _dir.z);
          const basePitch = Math.asin(clamp(_dir.y, -1, 1));
          yaw = baseYaw + this.userAz;
          pitch = clamp(basePitch + this.userEl * 0.75, -0.45, 0.45);
          _dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
          _tmp.copy(CAR_CABIN_EYE).addScaledVector(_dir, 6);
          fov = 34 / this.userZoom;
        }
        fov = clamp(fov, 34, 86);
        // convert local points through the car's current matrix
        this.camera.updateMatrixWorld();
        car.root.updateMatrixWorld(true);
        // root rotation only affects yaw; use explicit transform for speed
        const cosH = Math.cos(h), sinH = Math.sin(h);
        const toWorld = (src, dst) => dst.set(cx + src.x * cosH + src.z * sinH, src.y, cz - src.x * sinH + src.z * cosH);
        toWorld(eyeLocal, basePos);
        toWorld(_tmp, baseLook);
      } else {
        let az, el, R, lead, focusY, fw;
        if (view === 'cinematic') {
          // Pure side-on / slightly front-quarter tracking shot. Keeping the
          // camera axis more than 30 degrees off the sun bearing prevents the
          // solar glare from ever washing out the car as the orbit drifts.
          az = 1.60 + 0.14 * Math.sin(time * 0.105);
          el = 0.116 + 0.015 * Math.sin(time * 0.16);
          R = 8.1 + 0.35 * Math.sin(time * 0.08);
          lead = 0.55; focusY = 0.84; fw = 38;
        } else if (view === 'low') {
          az = 2.36 + 0.06 * Math.sin(time * 0.22);
          el = 0.038 + 0.008 * Math.sin(time * 0.3);
          R = 6.5 + 0.2 * Math.sin(time * 0.15);
          lead = 0.35; focusY = 0.72; fw = 35;
        } else {
          // chase
          az = 0.18 + 0.04 * Math.sin(time * 0.21);
          el = 0.205 + 0.015 * Math.sin(time * 0.3);
          R = 8.8 + 0.3 * Math.sin(time * 0.13);
          lead = 2.0; focusY = 1.0; fw = 51;
        }
        az += this.userAz;
        el = clamp(el + this.userEl, 0.022, 1.1);
        R = R / this.userZoom;
        const ce = Math.cos(el), se = Math.sin(el);
        const focusX = cx + _forward.x * lead;
        const focusZ = cz + _forward.z * lead;
        basePos.set(
          focusX + _left.x * Math.sin(az) * R * ce - _forward.x * Math.cos(az) * R * ce,
          focusY + se * R,
          focusZ + _left.z * Math.sin(az) * R * ce - _forward.z * Math.cos(az) * R * ce,
        );
        baseLook.set(focusX, focusY + 0.08, focusZ);
        fov = fw;
        this.currentSph.az = az; this.currentSph.el = el; this.currentSph.R = R;
      }
    }

    // snap or damp camera
    const snap = this.snapNext;
    if (snap) {
      this.currentPos.copy(basePos);
      this.currentLook.copy(baseLook);
      this.fov = fov;
      this.snapNext = false;
      this.blendLeft = 0;
      this.prevBasePos.copy(basePos);
      this.prevBaseLook.copy(baseLook);
    } else if (this.scripted) {
      const a = 1 - Math.exp(-this._dampLambda * dt);
      this.currentPos.lerp(basePos, a);
      this.currentLook.lerp(baseLook, a);
      this.fov = lerp(this.fov, fov, 1 - Math.exp(-4.2 * dt));
    } else {
      if (this.blendLeft > 0) {
        // View switch: ease from the old framing into the new one.
        const a = 1 - Math.exp(-this._dampLambda * dt);
        this.currentPos.lerp(basePos, a);
        this.currentLook.lerp(baseLook, a);
        this.blendLeft -= dt;
      } else {
        // Tracking: feed the camera rig's motion straight through so a 100+ km/h
        // hero never drifts off its intended composition, while drag/orbit inputs
        // remain immediate.
        _deltaPos.subVectors(basePos, this.prevBasePos);
        _deltaLook.subVectors(baseLook, this.prevBaseLook);
        this.currentPos.add(_deltaPos);
        this.currentLook.add(_deltaLook);
      }
      // keep any residual error from accumulating
      const a = 1 - Math.exp(-16 * dt);
      this.currentPos.lerp(basePos, a);
      this.currentLook.lerp(baseLook, a);
      this.fov = lerp(this.fov, fov, 1 - Math.exp(-4.2 * dt));
    }
    this.prevBasePos.copy(basePos);
    this.prevBaseLook.copy(baseLook);

    // camera shake (applied at render time, not accumulated)
    let amp = ctx.shake || 0;
    if (this.phase === 'bike' && !this.scripted && ctx.phase === 'bike') amp += ctx.styleShake || 0;
    if (this.phase === 'car' && !this.scripted) {
      amp += 0.025 * clamp(Math.abs(ctx.car.speed) / 45, 0, 1);
      if (this._isInterior()) amp *= 0.55;
    }
    const t = time;
    const sx = (Math.sin(t * 11.3) + Math.sin(t * 23.1 + 1.3) * 0.5) * amp;
    const sy = (Math.sin(t * 13.7 + 0.6) + Math.sin(t * 19.9 + 2.1) * 0.5) * amp;
    const sz = (Math.sin(t * 9.9 + 1.7) + Math.sin(t * 27.3) * 0.4) * amp;
    _tmp.copy(this.currentPos);
    _tmp.x += sx; _tmp.y += sy; _tmp.z += sz;
    this.camera.position.copy(_tmp);
    this.camera.lookAt(this.currentLook.x + sx * 0.25, this.currentLook.y + sy * 0.25, this.currentLook.z + sz * 0.25);
    if (Math.abs(this.camera.fov - this.fov) > 0.001) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
    // (currentPos deliberately stays shake-free so effects don't accumulate.)
  }
}

export { BIKE_VIEWS, CAR_VIEWS };
