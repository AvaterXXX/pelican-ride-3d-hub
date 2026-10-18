import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, V3 } from './util.js';
import { CAR } from './car.js';

export const CAM = {
  bike: [
    { id: 'cinematic', label: '电影运镜', hint: '自动切换机位' },
    { id: 'orbit', label: '环绕轨道', hint: '拖拽旋转' },
    { id: 'low', label: '低角度追踪', hint: '贴地仰拍' },
    { id: 'front', label: '正面倒追', hint: '冲脸而来' },
    { id: 'tracking', label: '长焦跟拍', hint: '压缩空间' },
    { id: 'aerial', label: '航拍俯瞰', hint: '大场面' },
    { id: 'wheel', label: '轮组微距', hint: '细节特写' },
    { id: 'chase', label: '后方追车', hint: '游戏感' },
  ],
  car: [
    { id: 'cockpit', label: '车内 · 驾驶位', hint: '第一人称' },
    { id: 'cockpitFar', label: '车内 · 后排', hint: '过肩视角' },
    { id: 'cockpitDash', label: '车内 · 仪表台', hint: '内饰特写' },
    { id: 'hood', label: '引擎盖', hint: '车外视点' },
    { id: 'chase', label: '后方追车', hint: '游戏感' },
    { id: 'side', label: '侧面跟拍', hint: '速度感' },
    { id: 'front', label: '正面倒追', hint: '冲脸而来' },
    { id: 'heli', label: '直升机位', hint: '纵横大场面' },
    { id: 'orbit', label: '环绕视角', hint: '拖拽旋转' },
  ],
};

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.mode = 'cinematic';
    this.subject = 'bike';

    this.pos = new THREE.Vector3(0, 2.4, 6);
    this.look = new THREE.Vector3(0, 1.2, 0);
    this.vel = new THREE.Vector3();

    this.shake = 0;
    this.fov = 42;
    this.time = 0;
    this.firstFrame = true;
    this._roll = 0;

    this.orbit = { az: 0.9, el: 0.20, dist: 6.2, distTarget: 6.2, drag: false, lastX: 0, lastY: 0, idle: 0 };
    this.cine = { shot: 0, t: 0, dur: 5.6 };

    this._bind();
  }

  _bind() {
    const el = this.dom;
    const o = this.orbit;

    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      o.drag = true;
      o.lastX = e.clientX;
      o.lastY = e.clientY;
      o.idle = 0;
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('dragging');
    });
    el.addEventListener('pointermove', (e) => {
      if (!o.drag) return;
      const dx = e.clientX - o.lastX;
      const dy = e.clientY - o.lastY;
      o.lastX = e.clientX;
      o.lastY = e.clientY;
      o.az -= dx * 0.006;
      o.el = clamp(o.el + dy * 0.005, -0.35, 1.25);
      o.idle = 0;
      if (this.mode !== 'orbit') this.setMode('orbit');
    });
    const end = () => { o.drag = false; el.classList.remove('dragging'); };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      o.distTarget = clamp(o.distTarget * (1 + Math.sign(e.deltaY) * 0.14), 1.6, 40);
      o.idle = 0;
      if (this.mode !== 'orbit') this.setMode('orbit');
    }, { passive: false });

    // pinch zoom
    let pinchStart = 0;
    el.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 2) return;
      const d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      if (!pinchStart) pinchStart = d;
      o.distTarget = clamp(o.distTarget * (pinchStart / d), 1.6, 40);
      pinchStart = d;
    }, { passive: true });
    el.addEventListener('touchend', () => { pinchStart = 0; });
  }

  setMode(id) {
    const changed = id !== this.mode;
    this.mode = id;
    if (changed) this.firstFrame = true;
    if (id === 'orbit') {
      this.orbit.distTarget = this.subject === 'car' ? 11 : 6.2;
      this.orbit.el = 0.20;
    }
  }

  setSubject(kind) { this.subject = kind; }

  addShake(v) { this.shake = Math.min(1.6, this.shake + v); }

  update(dt, ctx) {
    this.time += dt;
    const { subjectPos: rawSubject, subjectQuat, speed = 0, subjectKind = 'bike', carMatrix } = ctx;
    const cam = this.camera;
    const o = this.orbit;
    const isCar = subjectKind === 'car';
    const speedN = clamp(speed / 40, 0, 1);

    // Focus point = what the camera actually wants to frame.
    // The bike group's origin sits at road level, so lift the focus to the rider.
    const focusH = isCar ? 0.80 : 1.46;
    const subjectPos = rawSubject.clone();
    subjectPos.y += focusH;

    o.dist = damp(o.dist, o.distTarget, 6, dt);
    if (!o.drag) o.idle += dt;
    // slow auto-orbit when idle
    if (!o.drag && o.idle > 2.5 && (this.mode === 'orbit')) o.az += 0.10 * dt;

    const fwd = V3(0, 0, -1).applyQuaternion(subjectQuat);
    const right = V3(1, 0, 0).applyQuaternion(subjectQuat);
    const flatFwd = V3(fwd.x, 0, fwd.z).normalize();
    const flatRight = V3(right.x, 0, right.z).normalize();

    const p = new THREE.Vector3();
    const l = new THREE.Vector3();
    let fovT = 42;
    let rollT = 0;
    let snap = false;

    const local = (v) => {
      if (!carMatrix) return v.clone().add(subjectPos);
      return v.clone().applyMatrix4(carMatrix);
    };

    switch (this.mode) {
      /* ---------------- scripted vehicle change ---------------- */
      case 'transition': {
        const c = ctx.transitionCenter || subjectPos;
        const a = this.time * 0.055;
        p.set(c.x - 6.1 + Math.sin(a) * 0.28, c.y + 2.55, c.z + 5.7 + Math.cos(a) * 0.22);
        // Aim at road level+chest height, otherwise the car and bird sit low
        // in the frame beneath empty sky.
        l.copy(c).add(V3(0, 0.08, 0));
        fovT = 40;
        break;
      }
      /* ---------------- bike views ---------------- */
      case 'orbit': {
        const ce = Math.cos(o.el);
        p.set(
          subjectPos.x + Math.sin(o.az) * ce * o.dist,
          subjectPos.y + Math.sin(o.el) * o.dist + 0.20,
          subjectPos.z + Math.cos(o.az) * ce * o.dist
        );
        p.y = Math.max(p.y, 0.22);
        l.copy(subjectPos);
        fovT = 40;
        break;
      }
      case 'cinematic': {
        const c = this.cine;
        c.t += dt;
        if (c.t > c.dur) {
          c.t = 0;
          c.shot = (c.shot + 1 + Math.floor(Math.random() * 2)) % 7;
          snap = true;
        }
        const t = this.time;
        const b = isCar ? 0.0 : -0.25;   // extra offset for bike framing
        const s = isCar ? ['chase', 'side', 'front', 'heli', 'low', 'tracking', 'aerial'][c.shot % 7]
                        : ['low', 'front', 'tracking', 'aerial', 'chase', 'wheel', 'vista'][c.shot % 7];
        if (s === 'low') {
          p.copy(subjectPos)
            .addScaledVector(flatRight, isCar ? 5.4 : 3.4)
            .addScaledVector(flatFwd, isCar ? 3.0 : 2.2);
          p.y = isCar ? 0.55 : 0.30;
          l.copy(subjectPos).addScaledVector(flatFwd, isCar ? 1.3 : 0.6).add(V3(0, b, 0));
          fovT = isCar ? 30 : 38;
        } else if (s === 'front') {
          p.copy(subjectPos).addScaledVector(flatFwd, isCar ? 9 : 4.8);
          p.y = subjectPos.y + (isCar ? 0.6 : 0.30);
          l.copy(subjectPos).add(V3(0, b, 0));
          fovT = isCar ? 46 : 34;
        } else if (s === 'tracking') {
          p.copy(subjectPos).addScaledVector(flatRight, isCar ? 12 : 8.5).addScaledVector(flatFwd, -1.0);
          p.y = subjectPos.y + 0.55;
          l.copy(subjectPos).addScaledVector(flatFwd, 0.8).add(V3(0, b, 0));
          fovT = isCar ? 22 : 17;
        } else if (s === 'aerial' || s === 'heli') {
          const a = t * 0.15;
          p.copy(subjectPos).add(V3(Math.cos(a) * 8.5, isCar ? 15 : 10.0, Math.sin(a) * 8.5 - 4));
          l.copy(subjectPos).addScaledVector(flatFwd, 3);
          fovT = 40;
        } else if (s === 'chase') {
          const back = isCar ? 7.0 : 3.4;
          p.copy(subjectPos).addScaledVector(flatFwd, -back).addScaledVector(flatRight, isCar ? 0.2 : 0.0);
          p.y = subjectPos.y + (isCar ? 1.5 : 0.70);
          l.copy(subjectPos).addScaledVector(flatFwd, isCar ? 14 : 4).add(V3(0, b * 0.5, 0));
          fovT = (isCar ? 52 : 44) + speedN * 10;
        } else if (s === 'wheel') {
          p.copy(subjectPos).addScaledVector(flatRight, 1.25).addScaledVector(flatFwd, -0.55);
          p.y = 0.40;
          l.copy(rawSubject).add(V3(0, 0.55, 0)).addScaledVector(flatFwd, -0.55).addScaledVector(flatRight, 0.4);
          fovT = 50;
        } else {
          // vista
          p.copy(subjectPos).addScaledVector(flatRight, -13).addScaledVector(flatFwd, -7);
          p.y = 1.0;
          l.copy(subjectPos).add(V3(0, b, 0));
          fovT = 27;
        }
        if (snap) this.firstFrame = true;
        break;
      }
      case 'low':
        p.copy(subjectPos).addScaledVector(flatRight, isCar ? 3.0 : 2.0).addScaledVector(flatFwd, 0.9);
        p.y = isCar ? 0.42 : 0.24;
        l.copy(subjectPos).add(V3(0, isCar ? 0 : -0.30, 0));
        fovT = isCar ? 40 : 42;
        break;
      case 'front':
        p.copy(subjectPos).addScaledVector(flatFwd, isCar ? 10 : 4.8);
        p.y = subjectPos.y + (isCar ? 0.6 : 0.28);
        l.copy(subjectPos).add(V3(0, isCar ? 0 : -0.25, 0));
        fovT = isCar ? 48 : 34;
        break;
      case 'tracking':
        p.copy(subjectPos).addScaledVector(flatRight, isCar ? 12 : 8.0).addScaledVector(flatFwd, -0.8);
        p.y = subjectPos.y + 0.5;
        l.copy(subjectPos).add(V3(0, isCar ? 0 : -0.25, 0));
        fovT = isCar ? 22 : 18;
        break;
      case 'aerial':
        p.copy(subjectPos).addScaledVector(flatFwd, -5).add(V3(2, isCar ? 15 : 9.5, 3));
        l.copy(subjectPos).addScaledVector(flatFwd, 1);
        fovT = 40;
        break;
      case 'heli':
        { const a = this.time * 0.1;
          p.copy(subjectPos).addScaledVector(flatFwd, -3).add(V3(Math.cos(a) * 9.5, 8.5, Math.sin(a) * 9.5));
          l.copy(subjectPos).addScaledVector(flatFwd, 4.0);
          fovT = 42; }
        break;
      case 'wheel':
        p.copy(subjectPos).addScaledVector(flatRight, 1.05).addScaledVector(flatFwd, -0.42);
        p.y = 0.30;
        l.copy(rawSubject).add(V3(0, 0.55, 0)).addScaledVector(flatFwd, -0.45).addScaledVector(flatRight, 0.35);
        fovT = 52;
        break;
      case 'chase': {
        const back = isCar ? 7.6 : 5.4;
        p.copy(subjectPos).addScaledVector(flatFwd, -back);
        p.y = subjectPos.y + (isCar ? 1.55 : 1.05);
        l.copy(subjectPos).addScaledVector(flatFwd, isCar ? 14 : 7.0).add(V3(0, isCar ? 0 : -0.35, 0));
        fovT = (isCar ? 54 : 44) + speedN * 12;
        break;
      }
      case 'side':
        p.copy(subjectPos).addScaledVector(flatRight, isCar ? 6.9 : 4.2).addScaledVector(flatFwd, -0.5);
        p.y = subjectPos.y + 0.30;
        l.copy(subjectPos).addScaledVector(flatFwd, 0.8);
        fovT = 42 + speedN * 8;
        break;
      /* ---------------- car interior ---------------- */
      case 'cockpit':
        // Driver's eye line, above the low screen and looking down the road.
        // The car skin is cut away in this mode, so the dash and wheel read
        // clearly through the bottom of the frame.
        p.copy(local(V3(CAR.driverX, CAR.eyeY, CAR.eyeZ)));
        l.copy(local(V3(CAR.driverX - 0.015, 0.74, CAR.driverZ - 9.0)));
        fovT = 72;
        break;
      case 'cockpitFar':
        // Elevated over-the-shoulder framing from the rear deck. The actual
        // cut-open cockpit is visible here, so the body stays on.
        p.copy(local(V3(0.68, 1.68, 2.14)));
        l.copy(local(V3(-0.48, 1.02, 0.02)));
        fovT = 54;
        break;
      case 'cockpitDash':
        // Passenger-side dashboard close-up, aimed across the wheel.
        p.copy(local(V3(0.22, 1.22, CAR.driverZ + 0.04)));
        l.copy(local(V3(-0.38, 0.86, -0.52)));
        fovT = 58;
        break;
      case 'hood':
        p.copy(local(V3(0, 1.22, -1.35)));
        l.copy(local(V3(0, 0.95, -16)));
        fovT = 66;
        break;
      default:
        p.copy(subjectPos).add(V3(0, 2.4, 6));
        l.copy(subjectPos);
        fovT = 42;
    }

    // interior shots are rigidly attached — no smoothing
    const rigid = this.mode === 'cockpit' || this.mode === 'cockpitFar' ||
                  this.mode === 'cockpitDash' || this.mode === 'hood';

    if (rigid || this.firstFrame) {
      this.pos.copy(p);
      this.look.copy(l);
      this.firstFrame = false;
      // seed the velocity tracker on the first frame and after every cut
      if (!this._prevSubj) this._prevSubj = rawSubject.clone();
      this._prevSubj.copy(rawSubject);
      if (this._subjVel) this._subjVel.set(0, 0, 0);
    } else {
      // Velocity compensation: a plain exponential lerp trails a moving subject
      // by roughly v/lambda metres. Extrapolate the goal by that lag so the
      // camera stays smooth AND locked on the rider.
      const isCine = this.mode === 'cinematic';
      const lamP = isCine ? 2.6 : 6.0;
      const lamL = isCine ? 3.4 : 8.0;
      if (!this._prevSubj) this._prevSubj = rawSubject.clone();
      if (!this._subjVel) this._subjVel = new THREE.Vector3();
      if (dt > 1e-4) {
        const inst = rawSubject.clone().sub(this._prevSubj).divideScalar(dt);
        if (inst.length() < 150) this._subjVel.lerp(inst, 1 - Math.exp(-8 * dt));
      }
      this._prevSubj.copy(rawSubject);
      const lagP = this._subjVel.clone().multiplyScalar(1 / lamP);
      const lagL = this._subjVel.clone().multiplyScalar(1 / lamL);
      this.pos.lerp(p.clone().add(lagP), 1 - Math.exp(-lamP * dt));
      this.look.lerp(l.clone().add(lagL), 1 - Math.exp(-lamL * dt));
    }

    // shake
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const sh = this.shake * this.shake;
    const t = this.time;
    const off = V3(
      Math.sin(t * 47.3) * 0.055 + Math.sin(t * 91.7) * 0.028,
      Math.sin(t * 53.1) * 0.045 + Math.sin(t * 77.9) * 0.022,
      Math.cos(t * 61.7) * 0.035
    ).multiplyScalar(sh * (rigid ? 2.2 : 1.3));

    cam.position.copy(this.pos).add(off);
    cam.lookAt(this.look.clone().add(off.clone().multiplyScalar(0.4)));

    this.fov = damp(this.fov, fovT, rigid ? 8 : 4.5, dt);
    if (Math.abs(cam.fov - this.fov) > 0.02) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }

    // subtle roll
    rollT = this.mode === 'cinematic' ? Math.sin(t * 0.27) * 0.010 : 0;
    this._roll = damp(this._roll, rollT, 3, dt);
    if (Math.abs(this._roll) > 1e-5) cam.rotateZ(this._roll);
  }
}
