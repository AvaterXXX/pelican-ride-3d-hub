// 镜头系统：导演模式（自动分镜）、固定机位、车载机位；所有机位都可用鼠标拖动 / 滚轮调整
import * as THREE from 'three';
import { clamp, lerp, damp } from './util.js';
import { groundHeight } from './road.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const _o = new V3(), _t = new V3(), _look = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const PI = Math.PI;

export const CAM_MODES = {
  bike: [
    ['director', '导演'], ['orbit', '环绕'], ['chase', '跟拍'], ['low', '低角度'], ['front', '正面'], ['drone', '航拍'], ['wheel', '车轮特写'], ['free', '自由'],
  ],
  car: [
    ['director', '导演'], ['chase', '追尾'], ['orbit', '环绕'], ['side', '侧面跟拍'], ['low', '车头低角度'], ['drone', '航拍'], ['wheel', '车轮特写'],
    ['driver', '车内·驾驶位'], ['passenger', '车内·副驾'], ['rear', '车内·后座'], ['hood', '引擎盖'], ['free', '自由'],
  ],
  pelican: [['director', '导演'], ['orbit', '环绕'], ['chase', '跟拍'], ['low', '低角度'], ['free', '自由']],
};

// yaw: 0 = 镜头在目标正后方；PI/2 = 右侧；PI = 正前方
const MODES = {
  bike: {
    chase: { yaw: 0.22, pitch: 0.17, dist: 6.6, fov: 50, h: 1.05, lam: 8 },
    orbit: { yaw: null, pitch: 0.2, dist: 7.6, fov: 46, h: 1.0, lam: 6, spin: 0.22 },
    low: { yaw: 2.35, pitch: 0.035, dist: 4.6, fov: 34, h: 0.7, lam: 8 },
    front: { yaw: PI, pitch: 0.07, dist: 5.6, fov: 30, h: 1.3, lam: 8 },
    drone: { yaw: 0.6, pitch: 0.72, dist: 17, fov: 40, h: 1.0, lam: 5 },
    wheel: { yaw: 1.72, pitch: 0.04, dist: 2.3, fov: 42, h: 0.4, offZ: -0.1, lam: 12 },
    free: { yaw: 0.5, pitch: 0.2, dist: 7, fov: 50, h: 1.0, lam: 10 },
  },
  car: {
    chase: { yaw: 0, pitch: 0.2, dist: 9.5, fov: 56, h: 0.95, lam: 7 },
    orbit: { yaw: null, pitch: 0.18, dist: 10.5, fov: 48, h: 0.8, lam: 6, spin: 0.2 },
    side: { yaw: PI / 2, pitch: 0.06, dist: 7.6, fov: 36, h: 0.8, lam: 9 },
    low: { yaw: 2.8, pitch: 0.03, dist: 7.2, fov: 34, h: 0.6, lam: 9 },
    drone: { yaw: 0.5, pitch: 0.8, dist: 24, fov: 40, h: 0.8, lam: 5 },
    wheel: { yaw: 1.25, pitch: 0.035, dist: 3.1, fov: 40, h: 0.42, offZ: -1.4, offX: 0.6, lam: 14 },
    driver: { int: 'driver', lookYaw: 0, lookPitch: -0.3, fov: 70 },
    passenger: { int: 'passenger', lookYaw: 0.45, lookPitch: -0.12, fov: 66 },
    rear: { int: 'rear', lookYaw: 0.25, lookPitch: -0.12, fov: 62 },
    hood: { int: 'hood', lookYaw: 0, lookPitch: -0.03, fov: 66 },
    free: { yaw: 0.4, pitch: 0.18, dist: 10, fov: 50, h: 0.9, lam: 10 },
  },
  pelican: {
    chase: { yaw: 0.3, pitch: 0.15, dist: 5, fov: 45, h: 0.9, lam: 8 },
    orbit: { yaw: null, pitch: 0.18, dist: 5.5, fov: 45, h: 0.9, lam: 6, spin: 0.25 },
    low: { yaw: 2.4, pitch: 0.04, dist: 3.8, fov: 36, h: 0.7, lam: 8 },
    free: { yaw: 0.5, pitch: 0.2, dist: 5, fov: 48, h: 0.9, lam: 10 },
  },
};

const SHOTS = {
  bike: [
    { yaw: [2.55, 2.2], pitch: [0.03, 0.06], dist: [5.4, 4.3], fov: [34, 30], h: 0.75, dur: 6 },
    { yaw: [1.45, 1.72], pitch: [0.07, 0.1], dist: [4.8, 3.9], fov: [40, 38], h: 1.1, dur: 6 },
    { yaw: [-0.35, 0.25], pitch: [0.42, 0.2], dist: [9.5, 6.8], fov: [46, 44], h: 1.0, dur: 7 },
    { yaw: [1.95, 1.62], pitch: [0.02, 0.04], dist: [2.5, 2.1], fov: [42, 40], h: 0.42, offZ: -0.2, dur: 5 },
    { yaw: [3.05, 2.85], pitch: [0.06, 0.1], dist: [4.4, 3.3], fov: [22, 20], h: 1.75, dur: 6 },
    { yaw: [0.4, 1.3], pitch: [0.8, 0.62], dist: [18, 13], fov: [40, 38], h: 1.0, dur: 8 },
    { yaw: [-2.3, -2.75], pitch: [0.02, 0.05], dist: [3.8, 3.1], fov: [28, 26], h: 1.2, dur: 6 },
    { yaw: [0.0, 0.6], pitch: [1.35, 1.2], dist: [9.5, 8], fov: [40, 40], h: 0.8, dur: 5 },
  ],
  car: [
    { yaw: [2.7, 2.35], pitch: [0.03, 0.05], dist: [8.5, 6.5], fov: [34, 30], h: 0.6, dur: 5 },
    { yaw: [1.5, 1.68], pitch: [0.06, 0.09], dist: [8.2, 6.8], fov: [38, 36], h: 0.8, dur: 5 },
    { yaw: [0.0, 0.12], pitch: [0.3, 0.2], dist: [12, 9], fov: [52, 48], h: 0.9, dur: 5 },
    { yaw: [1.2, 1.05], pitch: [0.03, 0.04], dist: [3.4, 2.9], fov: [40, 38], h: 0.42, offZ: -1.4, offX: 0.7, dur: 4 },
    { yaw: [0.4, 1.3], pitch: [0.85, 0.65], dist: [26, 19], fov: [40, 38], h: 0.8, dur: 7 },
    { yaw: [-2.5, -2.9], pitch: [0.02, 0.05], dist: [7.5, 6], fov: [30, 28], h: 0.7, dur: 5 },
    { int: 'driver', lookYaw: 0, lookPitch: -0.3, fov: 70, dur: 4 },
    { int: 'passenger', lookYaw: 0.45, lookPitch: -0.12, fov: 66, dur: 4 },
    { int: 'rear', lookYaw: 0.25, lookPitch: -0.12, fov: 62, dur: 4 },
    { int: 'hood', lookYaw: 0, lookPitch: -0.03, fov: 66, dur: 3.5 },
  ],
  pelican: [
    { yaw: [-1.5, -1.3], pitch: [0.06, 0.08], dist: [4.6, 3.8], fov: [40, 38], h: 0.85, dur: 4 },
    { yaw: [0.4, 0.1], pitch: [0.14, 0.12], dist: [5, 4], fov: [40, 38], h: 0.9, dur: 4 },
    { yaw: [2.6, 2.3], pitch: [0.04, 0.06], dist: [4, 3.2], fov: [34, 32], h: 0.9, dur: 4 },
  ],
};

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'director';
    this.u = { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0, pz: 0 };
    this.ut = { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0, pz: 0 };
    this.off = new V3(0, 2, 7);
    this.tgt = new V3(0, 1, 0);
    this.fov = 50;
    this.shot = null;
    this.shotT = 0;
    this.shotDur = 5;
    this.lastShot = -1;
    this.forced = false;
    this.snap = true;
    this.time = 0;
    this.extraShake = 0;
    this.autoYaw = 0;
    this.idle = 0;
    this.interior = false;
    this.intAnchor = null;
    this.ly = 0;
    this.lp = 0;
    this.lyInit = false;
  }

  setMode(m) {
    this.mode = m;
    this.resetUser();
    this.shot = null;
    this.forced = false;
    this.snap = true;
  }

  resetUser() {
    const ut = this.ut;
    ut.yaw = ut.pitch = ut.px = ut.py = ut.pz = 0;
    ut.zoom = 1;
    this.idle = 0;
  }

  // 用户输入：旋转 / 俯仰 / 缩放 / 平移
  input(dYaw, dPitch, zoomMul) {
    const ut = this.ut;
    ut.yaw += dYaw;
    ut.pitch += dPitch;
    if (zoomMul !== 1) ut.zoom = clamp(ut.zoom * zoomMul, 0.25, 4);
    this.idle = 0;
  }

  pan(dx, dy, dz) {
    const ut = this.ut;
    ut.px = clamp(ut.px + dx, -40, 40);
    ut.py = clamp(ut.py + dy, -1.5, 30);
    ut.pz = clamp(ut.pz + dz, -60, 60);
    this.idle = 0;
  }

  playShot(shot, dur) {
    this.shot = shot;
    this.shotT = 0;
    this.shotDur = dur || shot.dur || 5;
    this.forced = true;
    this.snap = true;
    this.resetUser();
  }

  endForced() {
    this.forced = false;
    this.shot = null;
  }

  _pick(kind) {
    const list = SHOTS[kind] || SHOTS.bike;
    let i;
    do {
      i = Math.floor(Math.random() * list.length);
    } while (list.length > 1 && i === this.lastShot);
    this.lastShot = i;
    this.shot = list[i];
    this.shotT = 0;
    this.shotDur = (this.shot.dur || 5) * (0.85 + Math.random() * 0.3);
    this.snap = true;
  }

  update(dt, subj) {
    this.time += dt;
    this.idle += dt;
    const u = this.u, ut = this.ut;
    if (this.mode === 'director' && !this.forced && this.idle > 2.5) {
      const k = Math.exp(-1.4 * dt);
      ut.yaw *= k;
      ut.pitch *= k;
      ut.zoom = lerp(ut.zoom, 1, 1 - k);
    }
    u.yaw = damp(u.yaw, ut.yaw, 12, dt);
    u.pitch = damp(u.pitch, ut.pitch, 12, dt);
    u.zoom = damp(u.zoom, ut.zoom, 10, dt);
    u.px = damp(u.px, ut.px, 10, dt);
    u.py = damp(u.py, ut.py, 10, dt);
    u.pz = damp(u.pz, ut.pz, 10, dt);

    const kind = subj.kind;
    let spec;
    if (this.mode === 'director') {
      if (!this.shot) this._pick(kind);
      this.shotT += dt;
      if (this.shotT > this.shotDur && !this.forced) this._pick(kind);
      const s = this.shot, k = clamp(this.shotT / this.shotDur, 0, 1);
      spec = s.int
        ? { int: s.int, lookYaw: s.lookYaw, lookPitch: s.lookPitch, fov: s.fov }
        : { yaw: lerp(s.yaw[0], s.yaw[1], k), pitch: lerp(s.pitch[0], s.pitch[1], k), dist: lerp(s.dist[0], s.dist[1], k), fov: lerp(s.fov[0], s.fov[1], k), h: s.h, offX: s.offX || 0, offZ: s.offZ || 0, lam: 10 };
    } else {
      const tbl = MODES[kind] || MODES.bike;
      const m = tbl[this.mode] || tbl.chase || tbl.orbit;
      if (m.int) {
        spec = { int: m.int, lookYaw: m.lookYaw, lookPitch: m.lookPitch, fov: m.fov };
      } else {
        if (m.yaw === null) this.autoYaw += dt * (m.spin || 0.2);
        spec = { yaw: m.yaw === null ? this.autoYaw : m.yaw, pitch: m.pitch, dist: m.dist, fov: m.fov, h: m.h, offX: m.offX || 0, offZ: m.offZ || 0, lam: m.lam || 8 };
      }
    }

    const cam = this.camera;
    const shake = this.extraShake + Math.min(subj.speed * 0.0011, 0.055) + (subj.rough || 0);
    this.extraShake = damp(this.extraShake, 0, 5, dt);
    const t = this.time;
    const sx = (Math.sin(t * 31.1) + Math.sin(t * 17.3 + 1.3)) * 0.5 * shake;
    const sy = (Math.sin(t * 27.7 + 2.1) + Math.sin(t * 13.9)) * 0.5 * shake;
    const sz = Math.sin(t * 9.3 + 0.7) * shake * 0.5;

    // 车内机位
    if (spec.int && subj.anchors && subj.anchors[spec.int]) {
      const a = subj.anchors[spec.int];
      if (!this.interior || this.snap || this.intAnchor !== spec.int || !this.lyInit) {
        this.ly = spec.lookYaw;
        this.lp = spec.lookPitch;
        this.lyInit = true;
      }
      this.interior = true;
      this.intAnchor = spec.int;
      this.ly = damp(this.ly, spec.lookYaw + u.yaw, 10, dt);
      this.lp = damp(this.lp, spec.lookPitch + u.pitch, 10, dt);
      a.getWorldPosition(cam.position);
      a.getWorldQuaternion(_q);
      _e.set(this.lp, this.ly, 0, 'YXZ');
      cam.quaternion.copy(_q).multiply(_q2.setFromEuler(_e));
      if (shake > 0.0005) {
        cam.rotateX(sx * 0.5);
        cam.rotateY(sy * 0.5);
        cam.rotateZ(sz * 0.5);
      }
      const f = spec.fov * (1 + (u.zoom - 1) * 0.4) + Math.min(subj.speed * 0.05, 5) + (subj.boost || 0) * 0.5;
      this.fov = this.snap ? f : damp(this.fov, f, 6, dt);
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
      this.snap = false;
      return;
    }
    this.interior = false;
    this.intAnchor = null;
    this.lyInit = false;

    // 车外机位：在主体坐标系里平滑，避免高速时的跟随滞后
    const yaw = spec.yaw + u.yaw;
    const pitch = clamp(spec.pitch + u.pitch, -0.08, 1.5);
    const dist = spec.dist * u.zoom;
    const cp = Math.cos(pitch);
    _o.set(Math.sin(yaw) * cp * dist, Math.sin(pitch) * dist, Math.cos(yaw) * cp * dist);
    _t.set((spec.offX || 0) + u.px, (spec.h || 1) + u.py, (spec.offZ || 0) + u.pz);
    if (this.snap) {
      this.off.copy(_o);
      this.tgt.copy(_t);
      this.fov = spec.fov;
    } else {
      const k = 1 - Math.exp(-(spec.lam || 8) * dt);
      this.off.lerp(_o, k);
      this.tgt.lerp(_t, k);
      this.fov = damp(this.fov, spec.fov, 6, dt);
    }
    this.snap = false;
    const f = subj.fwd, r = subj.right;
    _look.copy(subj.pos).addScaledVector(r, this.tgt.x).addScaledVector(UP, this.tgt.y).addScaledVector(f, this.tgt.z);
    cam.position.copy(_look).addScaledVector(r, this.off.x).addScaledVector(UP, this.off.y).addScaledVector(f, -this.off.z);
    const gy = groundHeight(cam.position.x, cam.position.z) + 0.28;
    if (cam.position.y < gy) cam.position.y = gy;
    cam.lookAt(_look);
    if (shake > 0.0005) {
      cam.rotateX(sx * 0.6);
      cam.rotateY(sy * 0.6);
      cam.rotateZ(sz * 0.6);
    }
    cam.fov = this.fov + Math.min(subj.speed * 0.1, 11) + (subj.boost || 0);
    cam.updateProjectionMatrix();
  }
}
