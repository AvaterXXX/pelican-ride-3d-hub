// 游戏主逻辑：骑行、上下车过场、驾驶（自动驾驶 / 人工接管）、碰撞、镜头主体、特效与声音驱动
import * as THREE from 'three';
import { clamp, damp, smoothstep } from './util.js';
import { roadX, roadDX, roadY, roadCurv, arcScale, roadPitch, terrainHeight, LANE_IN, LANE_OUT, SHOULDER_D } from './road.js';
import { Pelican } from './pelican.js';
import { Bike, WHEEL_R } from './bike.js';
import { Car, CAR_WHEEL_R } from './car.js';
import { Traffic } from './traffic.js';
import { Particles, Streaks, LensFlare } from './fx.js';

const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0), ONE = new V3(1, 1, 1);
const _v = new V3(), _v2 = new V3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler();
const _gL = new V3(), _gR = new V3(), _pL = new V3(), _pR = new V3();
const _hp = new V3(), _hq = new THREE.Quaternion(), _hs = new V3(), _fwd = new V3(), _right = new V3();
const BIKE_WB = 1.07;
const GEARS = [0, 13, 26, 40, 55, 72, 96];

export class Game {
  constructor(ctx) {
    Object.assign(this, ctx); // scene, world, camera, rig, audio, post, renderer, canvas
    this.ui = null;
    this.state = 'idle';
    this.time = 0;
    this.timeScale = 1;
    this.slowmo = false;
    this.radial = 0;
    this.radialT = 0;
    this.paint = '#b5121b';
    this.scarfOn = true;
    this.pelican = new Pelican();
    this.bike = new Bike();
    this.car = new Car();
    this.scene.add(this.pelican.root, this.bike.root, this.car.root);
    this.car.root.visible = false;
    this.bs = { z: 0, d: LANE_OUT, psi: 0, v: 7, steer: 0, lean: 0, wheelie: 0, stoppie: 0, alt: 0, hopPitch: 0, crank: 0, wheel: 0, parked: 0, headlight: 0 };
    this.cs = { z: 0, d: SHOULDER_D, psi: 0, v: 0, steer: 0, wheel: 0, roll: 0, pitch: 0, bounce: 0, door: 0, lights: 0, beam: 0, brake: 0, nitro: false, shake: 0, accel: 0, yawRate: 0, slip: 0, engine: false, gear: 0 };
    this.act = { sprint: false, wheelie: false, stoppie: false, spread: false, flap: false, coast: false, weave: false, fly: false };
    this.drive = { auto: true, target: 140 / 3.6, lane: LANE_IN };
    this.cruise = 26 / 3.6;
    this.keys = {};
    this.touch = { left: false, right: false, gas: false, brake: false, nitro: false };
    this.hopT = -1;
    this.brakeT = 0;
    this.weavePh = 0;
    this.lookT = 0;
    this.beakT = 0;
    this.hop = null;
    this.walk = null;
    this.seq = null;
    this.crashT = 0;
    this.forcedT = 0;
    this.rpm = 900;
    this.pelFwd = new V3(0, 0, -1);
    this.smoke = new Particles(this.scene, 420, false);
    this.sparks = new Particles(this.scene, 260, true);
    this.streaks = new Streaks(this.scene);
    this.flare = new LensFlare(this.scene);
    this.traffic = new Traffic(this.scene, 8);
    this.subj = { kind: 'bike', pos: new V3(), fwd: new V3(0, 0, -1), right: new V3(1, 0, 0), speed: 0, anchors: this.car.anchors, boost: 0, rough: 0 };
    this.focus = new V3();
    this.vel = new V3();
    this.playerObs = { z: 0, d: 0, v: 0, dir: 1, isPlayer: true };
    this.obstacles = [];
    this.audioState = { car: false, speed: 0, rpm: 900, throttle: 0, skid: 0, rough: 0, coast: false, fly: false, nitro: false };
    this._place(this.bike.root, this.bs);
    this._bike(0.016, 0.016);
    this.traffic.reset(this.bs.z);
  }

  start() {
    this.state = 'bike';
  }

  // ---------------- 公共接口（给界面用） ----------------
  setAct(name, on) {
    if (this.state !== 'bike') on = false;
    this.act[name] = on;
    if (name === 'fly' && on) this.audio.flap();
    if (name === 'flap' && on) this.audio.flap();
  }

  trigger(name) {
    if (this.state !== 'bike') return;
    switch (name) {
      case 'hop':
        if (this.hopT < 0 && !this.act.fly && this.bs.alt < 0.05) {
          this.hopT = 0;
          this.audio.flap();
        }
        break;
      case 'brake':
        this.brakeT = 2.4;
        this.audio.skidBurst();
        break;
      case 'bell':
        this.audio.bell();
        this.beakT = 0.2;
        break;
      case 'squawk':
        this.beakT = 0.6;
        this.audio.squawk();
        break;
      case 'look':
        this.lookT = 1.8;
        break;
    }
  }

  toggleVehicle() {
    if (this.state === 'bike') this.startToCar();
    else if (this.state === 'car') this.startToBike();
  }

  setDrive(mode) {
    this.drive.auto = mode === 'auto';
    if (this.ui) this.ui.sync();
  }

  setCam(mode) {
    this.rig.setMode(mode);
    this.forcedT = 0;
  }

  setPaint(hex) {
    this.paint = hex;
    this.car.setPaint(hex);
  }

  // ---------------- 工具 ----------------
  _place(root, s, extraYaw = 0) {
    const dx = roadDX(s.z), inv = 1 / Math.sqrt(1 + dx * dx);
    root.position.set(roadX(s.z) + s.d * inv, roadY(s.z), s.z + s.d * dx * inv);
    root.rotation.set(roadPitch(s.z), -(Math.atan(dx) + s.psi + extraYaw), 0, 'YXZ');
  }

  _frameOf(s, outFwd, outRight) {
    const h = Math.atan(roadDX(s.z)) + s.psi;
    outFwd.set(Math.sin(h), 0, -Math.cos(h));
    outRight.set(Math.cos(h), 0, Math.sin(h));
  }

  _yawQuat(h) {
    return _q.setFromEuler(_e.set(0, -h, 0)).clone();
  }

  _setSubj(kind, pos, h, speed) {
    const s = this.subj;
    s.kind = kind;
    s.pos.copy(pos);
    s.fwd.set(Math.sin(h), 0, -Math.cos(h));
    s.right.set(Math.cos(h), 0, Math.sin(h));
    s.speed = speed;
    this.focus.copy(pos);
    this.vel.copy(s.fwd).multiplyScalar(speed);
  }

  _setSubjPelican(speed = 0) {
    const s = this.subj;
    s.kind = 'pelican';
    this.pelican.root.matrix.decompose(_hp, _hq, _hs);
    s.pos.copy(_hp);
    s.fwd.copy(this.pelFwd);
    s.right.set(-this.pelFwd.z, 0, this.pelFwd.x);
    s.speed = speed;
    this.focus.copy(_hp);
    this.vel.copy(s.fwd).multiplyScalar(speed);
  }

  _dust(x, y, z, n, spread = 0.4, up = 1.2, size = 1) {
    const c = this.world.cur.smoke;
    for (let i = 0; i < n; i++) {
      this.smoke.spawn(
        x + (Math.random() - 0.5) * spread, y + Math.random() * 0.15, z + (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * 1.8, up * (0.4 + Math.random()), (Math.random() - 0.5) * 1.8,
        0.9 + Math.random() * 0.9, 0.35 * size, 1.9 * size, c.r, c.g, c.b, 0.3, 1.6, -0.3
      );
    }
  }

  _spark(x, y, z, n, vx = 0, vz = 0) {
    for (let i = 0; i < n; i++) {
      this.sparks.spawn(x, y, z, vx + (Math.random() - 0.5) * 9, 1 + Math.random() * 6, vz + (Math.random() - 0.5) * 9, 0.35 + Math.random() * 0.5, 0.09, 0.03, 3.0, 1.6, 0.5, 1, 1.2, 12);
    }
  }

  _wheelDust(root, zLocal, n, halfTrack = 0, size = 1) {
    root.updateMatrixWorld();
    if (halfTrack === 0) {
      _v.set(0, 0.08, zLocal).applyMatrix4(root.matrixWorld);
      this._dust(_v.x, _v.y, _v.z, n, 0.3, 1.0, size);
    } else {
      for (const sx of [-halfTrack, halfTrack]) {
        _v.set(sx, 0.15, zLocal).applyMatrix4(root.matrixWorld);
        this._dust(_v.x, _v.y, _v.z, n, 0.5, 1.4, size);
      }
    }
  }

  _bikeSteer(dt, dT) {
    const b = this.bs;
    const psiDes = clamp(Math.atan2(dT - b.d, 2.2 + b.v * 0.35), -0.5, 0.5);
    const kappa = roadCurv(b.z);
    b.steer = damp(b.steer, clamp(Math.atan(-BIKE_WB * kappa) + (psiDes - b.psi) * 1.6, -0.45, 0.45), 8, dt);
    const yawRate = (b.v * Math.tan(b.steer)) / BIKE_WB;
    b.psi = clamp(b.psi + (yawRate + kappa * b.v) * dt, -0.8, 0.8);
    b.d += b.v * Math.sin(b.psi) * dt;
    b.z -= (b.v * Math.cos(b.psi) * dt) / arcScale(b.z);
    return yawRate;
  }

  _carSteerTo(dt, dT, maxPsi = 0.2, c = this.cs) {
    const kappa = roadCurv(c.z);
    const maxYaw = clamp(16 / Math.max(c.v, 1), 0.35, 1.6);
    const psiDes = clamp(Math.atan2(dT - c.d, 5 + c.v * 0.62), -maxPsi, maxPsi);
    c.steer = damp(c.steer, clamp((-kappa * c.v + (psiDes - c.psi) * 2.4) / maxYaw, -1, 1), 6, dt);
    c.yawRate = damp(c.yawRate, c.steer * maxYaw, 10, dt);
    c.psi = clamp(c.psi + (c.yawRate + kappa * c.v) * dt, -1.2, 1.2);
    c.d += c.v * Math.sin(c.psi) * dt;
    c.z -= (c.v * Math.cos(c.psi) * dt) / arcScale(c.z);
  }

  // 靠边停车的一步：真实运行与预演共用，保证预演结果可信
  // 速度按平方衰减到 0；横向还没到位时保留一个最低机动速度（起步时缓慢加速），到位后自然归零
  _pullOverStep(s, dt, t, T0, v0) {
    const k = clamp(t / T0, 0, 1);
    const need = clamp(Math.abs(SHOULDER_D - s.d) / 1.5 + Math.abs(s.psi) / 0.12 - 0.35, 0, 1);
    s.v = Math.max(v0 * (1 - k) * (1 - k), 7 * Math.min(1, t / 0.8) * need);
    this._carSteerTo(dt, SHOULDER_D, 0.45, s);
  }

  // 预演靠边停车，挑一个能把车稳稳停在路肩上的最短用时（低速、离路肩远时会自动拉长）
  _planPullOver() {
    const c = this.cs, dt = 1 / 60;
    let best = null;
    for (let T0 = 2.4; T0 <= 9.01; T0 += 0.2) {
      const s = { z: c.z, d: c.d, psi: c.psi, steer: c.steer, yawRate: c.yawRate, v: c.v };
      for (let t = 0; t < T0; t += dt) this._pullOverStep(s, dt, t, T0, c.v);
      const err = Math.abs(SHOULDER_D - s.d);
      const score = err + Math.abs(s.psi) * 3 + (s.v > 0.15 ? 2 : 0);
      if (!best || score < best.score) best = { T0, z: s.z, score };
      if (s.v <= 0.15 && err < 0.45 && Math.abs(s.psi) < 0.08) break;
    }
    return best;
  }

  _ridePelican() {
    const b = this.bs, a = this.act;
    this.bike.root.updateMatrixWorld(true);
    this.pelican.setFrame(this.bike.frame.matrixWorld);
    this.bike.getGrips(_gL, _gR);
    this.bike.getPedals(_pL, _pR);
    this.pelican.poseRide({
      crank: b.crank, sprint: a.sprint ? 1 : 0, wheelie: b.wheelie / 0.5, stoppie: b.stoppie / 0.4,
      spread: a.spread, flap: a.flap, fly: a.fly, coast: a.coast, pedalL: _pL, pedalR: _pR, gripL: _gL, gripR: _gR,
      lookYaw: this._lookYaw(), beak: this.beakT > 0 ? 1 : 0,
    });
    this.pelican.wind.set(0, 0.12 * b.v, b.v);
  }

  _drivePelican(beak = 0, panic = false) {
    const c = this.cs;
    this.car.root.updateMatrixWorld(true);
    this.pelican.setFrame(this.car.body.matrixWorld);
    this.car.getWheelGrips(_gL, _gR);
    this.pelican.poseDrive({ gripL: _gL, gripR: _gR, steer: c.steer, lookYaw: -c.steer * 0.3 + this._lookYaw() * 0.6, beak, panic });
    this.pelican.wind.set(0, 0.05 * c.v, c.v * 0.55);
  }

  _lookYaw() {
    const t = this.lookT;
    return t <= 0 ? 0 : 2.5 * smoothstep(0, 0.4, 1.8 - t) * smoothstep(0, 0.4, t);
  }

  _startHop(p1, q1, dur, height, onDone) {
    this.pelican.root.matrix.decompose(_hp, _hq, _hs);
    this.walk = null;
    this.hop = { t: 0, dur, height, p0: _hp.clone(), q0: _hq.clone(), p1: p1.clone(), q1: q1.clone(), onDone };
    _v2.subVectors(p1, _hp);
    if (_v2.lengthSq() > 1e-4) this.pelFwd.set(_v2.x, 0, _v2.z).normalize();
  }

  _startWalk(p1, yawEnd, speed, onDone) {
    this.pelican.root.matrix.decompose(_hp, _hq, _hs);
    this.hop = null;
    const dx = p1.x - _hp.x, dz = p1.z - _hp.z;
    const dist = Math.max(0.01, Math.hypot(dx, dz));
    this.pelFwd.set(dx / dist, 0, dz / dist);
    this.walk = { t: 0, speed, dist, ph: 0, p0: _hp.clone(), p1: p1.clone(), yaw: Math.atan2(-dx, -dz), yawEnd, onDone };
  }

  // ---------------- 骑行 ----------------
  _bike(dt) {
    const b = this.bs, a = this.act;
    let vT = this.cruise;
    if (a.sprint) vT *= 1.55;
    if (a.fly) vT *= 1.3;
    if (a.wheelie) vT *= 0.85;
    if (a.stoppie) vT *= 0.6;
    if (a.coast) vT *= 0.9;
    if (this.brakeT > 0) {
      this.brakeT -= dt;
      vT = 0;
    }
    b.v = damp(b.v, vT, vT > b.v ? 1.4 : this.brakeT > 0 ? 5 : 0.8, dt);
    if (this.brakeT > 0 && b.v > 1 && Math.random() < dt * 45) this._wheelDust(this.bike.root, 0.54, 1);
    let dT = LANE_OUT;
    if (a.weave) {
      this.weavePh += dt * 1.5;
      dT += Math.sin(this.weavePh) * 1.75;
    }
    const yawRate = this._bikeSteer(dt, dT);
    b.lean = damp(b.lean, clamp(Math.atan((b.v * yawRate) / 9.81) * 1.15, -0.6, 0.6), 6, dt);
    b.wheel += (b.v * dt) / WHEEL_R;
    if (!a.coast && b.v > 0.3 && this.brakeT <= 0) b.crank += (b.v * dt) / (WHEEL_R * 2.6);
    b.wheelie = damp(b.wheelie, a.wheelie ? 0.5 : 0, 6, dt);
    b.stoppie = damp(b.stoppie, a.stoppie ? 0.4 : 0, 6, dt);
    if (this.hopT >= 0) {
      this.hopT += dt / 0.72;
      const t = this.hopT;
      if (t >= 1) {
        this.hopT = -1;
        b.alt = 0;
        b.hopPitch = 0;
        this.pelican.squash = 0.6;
        this._wheelDust(this.bike.root, 0, 8);
        this.audio.thud();
      } else {
        b.alt = 4 * 0.7 * t * (1 - t);
        b.hopPitch = 0.3 * Math.sin(t * Math.PI * 2);
      }
    }
    if (a.fly) {
      b.alt = damp(b.alt, 4.2 + Math.sin(this.time * 1.7) * 0.35, 1.6, dt);
    } else if (this.hopT < 0 && b.alt > 0) {
      b.alt = damp(b.alt, 0, 3.5, dt);
      if (b.alt < 0.04) {
        b.alt = 0;
        this.pelican.squash = 0.7;
        this._wheelDust(this.bike.root, 0, 10);
        this.audio.thud();
      }
    }
    b.parked = damp(b.parked, 0, 6, dt);
    b.headlight = this.world.cur.head;
    this._place(this.bike.root, b);
    this.bike.update(dt, b);
    this._ridePelican();
    this._setSubj('bike', this.bike.root.position, Math.atan(roadDX(b.z)) + b.psi, b.v);
    this.subj.pos.y += b.alt; // 兔跳 / 起飞时镜头跟着离地高度走
    const as = this.audioState;
    as.car = false;
    as.speed = b.v;
    as.coast = a.coast;
    as.fly = a.fly;
    as.skid = this.brakeT > 0 && b.v > 1 ? 0.8 : 0;
    as.rough = 0;
    as.nitro = false;
    as.throttle = 0;
    this.radialT = 0;
  }

  // ---------------- 上车过场 ----------------
  startToCar() {
    if (this.state !== 'bike') return;
    const b = this.bs, c = this.cs;
    this.state = 'toCar';
    this.forcedT = 0; // 上一段过场遗留的计时器不能掐掉本段的强制镜头
    for (const k in this.act) this.act[k] = false;
    this.hopT = -1;
    this.brakeT = 0;
    const Tb = 2.4;
    const stopZ = b.z - ((b.v * Tb) / 2) / arcScale(b.z);
    this.seq = { t: 0, Tb, Tc: 4.4, v0: b.v, stopZ, carStopZ: stopZ - 3.4, carD: 115, step: 0 };
    Object.assign(c, { d: SHOULDER_D, psi: 0, v: 0, steer: 0, slip: 0, door: 0, lights: 0.7, beam: 0, brake: 0, engine: false, roll: 0, pitch: 0, shake: 0, nitro: false, yawRate: 0, accel: 0, bounce: 0 });
    this.car.root.visible = true;
    this.rig.setMode('director');
    this.rig.playShot({ yaw: [Math.PI - 0.32, Math.PI - 0.12], pitch: [0.05, 0.05], dist: [8.5, 6.5], fov: [36, 34], h: 0.8 }, 2.7);
    this.audio.skidBurst();
    this.audio.setMode('car');
    if (this.ui) {
      this.ui.caption('直到它决定——不再蹬了。', 4);
      this.ui.sync();
    }
  }

  _toCar(dt) {
    const q = this.seq, b = this.bs, c = this.cs;
    q.t += dt;
    const t = q.t;
    // 自行车刹停并靠向路肩
    if (t < q.Tb) {
      b.v = q.v0 * (1 - t / q.Tb);
      const yawRate = this._bikeSteer(dt, 7.9);
      b.lean = damp(b.lean, clamp(Math.atan((b.v * yawRate) / 9.81) * 1.15, -0.6, 0.6), 6, dt);
      if (b.v > 1 && Math.random() < dt * 45) this._wheelDust(this.bike.root, 0.54, 1);
    } else {
      b.v = 0;
      b.lean = damp(b.lean, -0.2, 5, dt);
      b.parked = damp(b.parked, 1, 6, dt);
      b.steer = damp(b.steer, 0.35, 4, dt);
    }
    if (b.alt > 0) b.alt = damp(b.alt, 0, 4, dt);
    b.wheel += (b.v * dt) / WHEEL_R;
    b.crank += (b.v * dt) / (WHEEL_R * 2.6);
    b.wheelie = damp(b.wheelie, 0, 6, dt);
    b.stoppie = damp(b.stoppie, 0, 6, dt);
    b.headlight = this.world.cur.head;
    this._place(this.bike.root, b);
    this.bike.update(dt, b);
    // 汽车从后方驶来并刹停
    const k = 1 - Math.min(t, q.Tc) / q.Tc;
    c.z = q.carStopZ + q.carD * k * k;
    c.v = ((2 * q.carD) / q.Tc) * k;
    c.brake = k < 0.8 ? 1 : 0;
    c.wheel += (c.v * dt) / CAR_WHEEL_R;
    c.pitch = damp(c.pitch, c.brake ? -0.035 : 0, 5, dt);
    c.lights = damp(c.lights, t > 6.0 ? 1 : 0.7, 5, dt);
    c.beam = c.lights * this.world.cur.head;
    c.door = damp(c.door, t > 3.95 && q.step < 5 ? 1 : 0, t > 5.4 ? 10 : 7, dt);
    if (q.step >= 5 && c.door < 0.06 && !q.slam) {
      q.slam = true;
      this.audio.door();
    }
    if (t > 6.0 && !c.engine) {
      c.engine = true;
      this.audio.ignition();
      this.audio.braam(0.15, 36.71, 0.4);
      this.rig.playShot({ int: 'passenger', lookYaw: 1.0, lookPitch: -0.02, fov: 60 }, 1.4);
      if (this.ui) this.ui.caption('引擎，启动。', 2.2);
    }
    c.shake = c.engine && t < 7.4 ? 0.012 : 0;
    c.bounce = c.engine ? Math.sin(this.time * 38) * 0.004 : 0;
    c.steer = damp(c.steer, 0, 6, dt);
    c.roll = damp(c.roll, 0, 6, dt);
    c.nitro = false;
    this._place(this.car.root, c);
    this.car.update(dt, c);
    // 鹈鹕
    if (q.step === 0) {
      this._ridePelican();
      if (t >= 2.5) {
        q.step = 1;
        this._frameOf(b, _fwd, _right);
        _v.copy(this.bike.root.position).addScaledVector(_right, 1.0);
        _v.y = terrainHeight(_v.x, _v.z);
        this._startHop(_v, this._yawQuat(Math.atan(roadDX(b.z)) + b.psi), 0.8, 0.55, () => {
          q.step = 2;
        });
        this.rig.playShot({ yaw: [-1.45, -1.62], pitch: [0.06, 0.08], dist: [4.8, 3.9], fov: [40, 38], h: 0.85 }, 2.2);
        this.audio.flap();
      }
    } else if (q.step === 2) {
      if (!this.walk && !q.walking) {
        q.walking = true;
        const z = q.carStopZ + 0.25, d = SHOULDER_D - 1.8;
        const dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
        _v.set(roadX(z) + d * inv, 0, z + d * dx * inv);
        this._startWalk(_v, -(Math.atan(dx) + Math.PI / 2), 2.6, () => {
          q.step = 3;
        });
      }
    } else if (q.step === 3) {
      q.step = 4;
      this.car.root.updateMatrixWorld(true);
      this.car.body.getWorldPosition(_v);
      this.car.body.getWorldQuaternion(_q);
      this._startHop(_v, _q, 0.85, 0.8, () => {
        q.step = 5;
      });
      this.audio.flap();
      this.rig.playShot({ yaw: [-0.55, -0.3], pitch: [0.14, 0.12], dist: [6.6, 5.8], fov: [42, 40], h: 0.9 }, 1.35);
    } else if (q.step === 5) {
      this._drivePelican(0);
      if (t >= 7.4) {
        this.state = 'car';
        this.seq = null;
        c.v = 1.5;
        this.drive.lane = LANE_OUT;
        this._wheelDust(this.car.root, 1.5, 9, 0.78, 1.5);
        this.audio.braam(0, 36.71, 0.55);
        this.audio.whoosh(1.2, 0.5);
        this.rig.playShot({ yaw: [Math.PI - 0.4, Math.PI + 0.3], pitch: [0.03, 0.04], dist: [9.5, 7], fov: [32, 30], h: 0.6 }, 2.4);
        this.forcedT = 2.4;
        if (this.ui) {
          this.ui.setVehicle('car');
          this.ui.caption('鹈鹕：公路之王', 3);
        }
      }
    }
    // 镜头主体
    if (q.step <= 0) this._setSubj('bike', this.bike.root.position, Math.atan(roadDX(b.z)) + b.psi, b.v);
    else if (q.step <= 2) this._setSubjPelican(this.walk ? 2.6 : 1);
    else this._setSubj('car', this.car.root.position, Math.atan(roadDX(c.z)) + c.psi, c.v);
    const as = this.audioState;
    as.car = t > 5.9;
    as.speed = t < q.Tb ? b.v : c.v;
    as.rpm = c.engine ? (t < 7.4 ? 900 + 3800 * smoothstep(6.2, 7.3, t) * (0.6 + 0.4 * Math.sin(this.time * 9)) : 1200) : 0;
    as.throttle = c.engine && t < 7.4 ? 0.6 : 0;
    as.skid = t < q.Tb && b.v > 1 ? 0.8 : 0;
    as.coast = false;
    as.fly = false;
    as.rough = 0;
    as.nitro = false;
    this.radialT = 0;
  }

  // ---------------- 驾驶 ----------------
  _autopilot(dt) {
    const c = this.cs, dr = this.drive;
    let dT = dr.lane;
    if (c.d > 8.2) dT = LANE_OUT; // 从路肩并入车道
    let block = null, gap = 1e9;
    for (const o of this.obstacles) {
      if (o.isPlayer || o.dir !== 1) continue;
      if (Math.abs(o.d - c.d) < 2.1) {
        const g = c.z - o.z;
        if (g > 0 && g < gap) {
          gap = g;
          block = o;
        }
      }
    }
    let vT = dr.target;
    if (block && gap < 30 + c.v * 2.2) {
      const other = Math.abs(dT - LANE_IN) < 0.5 ? LANE_OUT : LANE_IN;
      let free = true;
      for (const o of this.obstacles) {
        if (o.isPlayer || o.dir !== 1) continue;
        const dz = c.z - o.z;
        if (Math.abs(o.d - other) < 2.1 && dz > -22 && dz < 75) {
          free = false;
          break;
        }
      }
      if (free) dr.lane = other;
      else vT = Math.min(vT, block.v - 1);
    }
    dT = dr.lane;
    const kappa = roadCurv(c.z);
    const maxYaw = clamp(16 / Math.max(c.v, 1), 0.35, 1.6);
    const psiDes = clamp(Math.atan2(dT - c.d, 7 + c.v * 0.6), -0.2, 0.2);
    const st = clamp((-kappa * c.v + (psiDes - c.psi) * 2.4) / maxYaw, -1, 1);
    const thr = c.v < vT ? clamp((vT - c.v) * 0.4, 0.12, 1) : 0;
    const brk = c.v > vT + 1.5 ? clamp((c.v - vT) * 0.15, 0, 0.7) : 0;
    void dt;
    return [thr, brk, st];
  }

  _car(dt) {
    const c = this.cs, k = this.keys, tp = this.touch, dr = this.drive;
    let thr = 0, brk = 0, st = 0, nitro = false, hb = false;
    const manual = k.KeyW || k.ArrowUp || k.KeyS || k.ArrowDown || k.KeyA || k.ArrowLeft || k.KeyD || k.ArrowRight || k.ShiftLeft || k.ShiftRight || k.Space || tp.gas || tp.brake || tp.left || tp.right;
    if (dr.auto && manual) {
      dr.auto = false;
      if (this.ui) {
        this.ui.sync();
        this.ui.caption('人工接管。', 2);
      }
    }
    if (dr.auto) {
      [thr, brk, st] = this._autopilot(dt);
    } else {
      thr = k.KeyW || k.ArrowUp || tp.gas ? 1 : 0;
      brk = k.KeyS || k.ArrowDown || tp.brake ? 1 : 0;
      st = (k.KeyD || k.ArrowRight || tp.right ? 1 : 0) - (k.KeyA || k.ArrowLeft || tp.left ? 1 : 0);
      nitro = !!(k.ShiftLeft || k.ShiftRight || tp.nitro);
      hb = !!k.Space;
    }
    const maxV = nitro ? 84 : 62;
    let acc = thr * (nitro ? 24 : 13) * (1 - (c.v / maxV) * 0.8) - 0.0055 * c.v * c.v - 0.25;
    if (brk > 0) acc -= brk * 20;
    if (hb) acc -= 7;
    const off = Math.abs(c.d) > 8.7;
    if (off) acc -= c.v * 0.3 + 1.5;
    c.v = Math.max(0, c.v + acc * dt);
    c.accel = damp(c.accel, acc, 6, dt);
    c.steer = damp(c.steer, st, st === 0 ? 7 : 5, dt);
    const maxYaw = clamp(16 / Math.max(c.v, 1), 0.35, 1.6) * (hb ? 1.7 : 1);
    let yaw = c.steer * maxYaw;
    const kappa = roadCurv(c.z);
    if (!dr.auto && Math.abs(st) < 0.05 && !hb) yaw += -kappa * c.v - c.psi * 0.9; // 松手时自动回正并沿路行驶
    c.yawRate = damp(c.yawRate, yaw, 10, dt);
    c.psi = clamp(c.psi + (c.yawRate + kappa * c.v) * dt, -1.2, 1.2);
    c.d += c.v * Math.sin(c.psi) * dt;
    c.z -= (c.v * Math.cos(c.psi) * dt) / arcScale(c.z);
    if (c.d < -8.85) {
      c.d = -8.85;
      c.v *= 0.55;
      c.psi = Math.abs(c.psi) * 0.4 + 0.04;
      _v.set(-0.95, 0.5, 0).applyMatrix4(this.car.root.matrixWorld);
      this._spark(_v.x, _v.y, _v.z, 24, this.vel.x * 0.4, this.vel.z * 0.4);
      this.rig.extraShake = 0.06;
      this.audio.impact(0.5);
    }
    if (c.d > 60) {
      c.d = 60;
      c.v *= 0.6;
      c.psi = -0.25;
    }
    c.slip = damp(c.slip, hb ? c.steer * 0.55 * clamp(c.v / 12, 0, 1) : 0, hb ? 5 : 3, dt);
    c.wheel += (c.v * dt) / CAR_WHEEL_R;
    c.roll = damp(c.roll, clamp(c.yawRate * c.v * 0.0035, -0.09, 0.09), 6, dt);
    c.pitch = damp(c.pitch, clamp(c.accel * 0.0022, -0.05, 0.06), 5, dt);
    const rough = off ? clamp(c.v / 14, 0, 1) : 0;
    c.bounce = Math.sin(this.time * 13) * 0.004 * clamp(c.v / 10, 0, 1) + (Math.random() - 0.5) * 0.05 * rough + Math.sin(this.time * 38) * 0.003;
    c.lights = damp(c.lights, 1, 4, dt);
    c.beam = c.lights * this.world.cur.head;
    c.brake = damp(c.brake, brk > 0 ? 1 : 0, 12, dt);
    c.nitro = nitro;
    c.shake = 0;
    this._place(this.car.root, c, c.slip);
    this.car.update(dt, c);
    this._drivePelican(nitro ? 0.7 : this.beakT > 0 ? 1 : 0);
    // 特效
    const spin = thr > 0.8 && c.v < 14;
    if ((hb || spin) && c.v > 0.5 && Math.random() < dt * 70) this._wheelDust(this.car.root, 1.5, 1, 0.78, 1.5);
    if (off && c.v > 3 && Math.random() < dt * 60) this._wheelDust(this.car.root, 1.5, 1, 0.78, 1.8);
    if (nitro && Math.random() < dt * 40) {
      _v.set((Math.random() < 0.5 ? -1 : 1) * 0.52, 0.3, 2.6).applyMatrix4(this.car.root.matrixWorld);
      this._dust(_v.x, _v.y, _v.z, 1, 0.1, 0.6, 0.9);
    }
    // 声音
    let g = c.gear;
    while (g < 5 && c.v > GEARS[g + 1]) g++;
    while (g > 0 && c.v < GEARS[g] - 2) g--;
    c.gear = g;
    this.rpm = damp(this.rpm, 1100 + 5300 * clamp((c.v - GEARS[g]) / (GEARS[g + 1] - GEARS[g]), 0, 1) + thr * 500, 8, dt);
    const as = this.audioState;
    as.car = true;
    as.speed = c.v;
    as.rpm = this.rpm;
    as.throttle = thr;
    as.skid = hb && c.v > 3 ? 1 : spin ? 0.7 : brk > 0.5 && c.v > 5 ? 0.5 : 0;
    as.rough = rough;
    as.coast = false;
    as.fly = false;
    as.nitro = nitro;
    this._setSubj('car', this.car.root.position, Math.atan(roadDX(c.z)) + c.psi + c.slip, c.v);
    this.subj.boost = nitro ? 9 : 0;
    this.subj.rough = rough * 0.035;
    this.radialT = clamp((c.v - 26) / 70, 0, 0.5) + (nitro ? 0.25 : 0);
    // 碰撞
    for (const o of this.traffic.cars) {
      if (Math.abs(c.z - o.z) < 2.2 + o.half && Math.abs(c.d - o.d) < 0.92 + o.wid) {
        this._startCrash(o);
        return;
      }
    }
  }

  _startCrash(o) {
    this.state = 'crash';
    this.crashT = 0;
    this.crashFaded = false;
    this.audio.impact(1);
    this.rig.extraShake = 0.14;
    _v.set(0, 0.6, -2).applyMatrix4(this.car.root.matrixWorld);
    this._spark(_v.x, _v.y, _v.z, 50, this.vel.x * 0.5, this.vel.z * 0.5);
    if (this.ui) this.ui.card('CUT!', '这条重拍');
    void o;
  }

  _crash(dt, dtReal) {
    const c = this.cs;
    this.crashT += dtReal;
    c.v = damp(c.v, 0, 2.5, dtReal);
    c.psi += dtReal * 2.4 * Math.exp(-this.crashT * 0.9);
    c.roll = Math.sin(this.crashT * 14) * 0.05 * Math.exp(-this.crashT);
    c.wheel += (c.v * dtReal) / CAR_WHEEL_R;
    c.brake = 1;
    c.bounce = 0;
    this._place(this.car.root, c);
    this.car.update(dtReal, c);
    this._drivePelican(1, true);
    if (Math.random() < dtReal * 30) {
      _v.set((Math.random() - 0.5) * 1.6, 0.6, (Math.random() - 0.5) * 3).applyMatrix4(this.car.root.matrixWorld);
      this._spark(_v.x, _v.y, _v.z, 4);
    }
    this._setSubj('car', this.car.root.position, Math.atan(roadDX(c.z)) + c.psi, c.v);
    this.subj.boost = 0;
    this.subj.rough = 0;
    this.radialT = 0;
    const as = this.audioState;
    as.car = true;
    as.speed = c.v;
    as.throttle = 0;
    as.skid = 0.6;
    as.nitro = false;
    if (this.crashT > 2.3 && !this.crashFaded) {
      this.crashFaded = true;
      if (this.ui) this.ui.fade(true);
    }
    if (this.crashT > 2.9) {
      Object.assign(c, { d: LANE_IN, psi: 0, v: 12, slip: 0, roll: 0, yawRate: 0, brake: 0 });
      this.drive.lane = LANE_IN;
      this.traffic.reset(c.z, true);
      this.state = 'car';
      if (this.ui) {
        this.ui.fade(false);
        this.ui.caption('再来一条！', 2.5);
        this.ui.sync();
      }
    }
  }

  // ---------------- 下车过场 ----------------
  startToBike() {
    if (this.state !== 'car') return;
    const c = this.cs, b = this.bs;
    this.state = 'toBike';
    this.forcedT = 0; // 上一段过场遗留的计时器不能掐掉本段的强制镜头
    // 先预演一遍：刹车距离要够把车并到路肩，速度越低、离路肩越远，用时越长
    const plan = this._planPullOver();
    const T0 = plan.T0;
    const q = (this.seq = { t: 0, T0, v0: c.v, vPrev: c.v, step: 0, bikeD: 55 });
    q.carFinalZ = plan.z;
    q.bikeStopZ = q.carFinalZ + 4.8;
    Object.assign(b, { d: 9.3, psi: 0, v: 0, lean: 0, wheelie: 0, stoppie: 0, alt: 0, hopPitch: 0, parked: 0, steer: 0, headlight: this.world.cur.head });
    this.bike.root.visible = true;
    this.rig.setMode('director');
    this.rig.playShot({ yaw: [1.2, 1.5], pitch: [0.08, 0.08], dist: [11, 8.5], fov: [38, 36], h: 0.8 }, T0);
    this.audio.skidBurst();
    this.audio.setMode('bike');
    if (this.ui) {
      this.ui.setVehicle('bike');
      this.ui.caption('于是，它又回去蹬车了。', 4);
    }
  }

  _toBike(dt) {
    const q = this.seq, c = this.cs, b = this.bs;
    q.t += dt;
    const t = q.t, T0 = q.T0, Tb = T0 + 2.8;
    // 汽车刹停到路肩
    if (t < T0) {
      this._pullOverStep(c, dt, t, T0, q.v0);
      c.brake = c.v < q.vPrev - 1e-3 ? 1 : 0; // 只有在减速时才亮刹车灯
      q.vPrev = c.v;
    } else {
      c.v = 0;
      c.brake = 0;
      c.steer = damp(c.steer, 0, 6, dt);
      c.yawRate = damp(c.yawRate, 0, 6, dt);
    }
    c.wheel += (c.v * dt) / CAR_WHEEL_R;
    c.roll = damp(c.roll, 0, 6, dt);
    c.pitch = damp(c.pitch, t < T0 ? -0.04 : 0, 5, dt);
    if (t > T0 + 0.5) c.engine = false;
    c.shake = c.engine ? 0.006 : 0;
    c.bounce = 0;
    c.lights = damp(c.lights, t > T0 + 0.7 ? 0 : 1, 5, dt);
    c.beam = c.lights * this.world.cur.head;
    c.door = damp(c.door, t > T0 + 0.2 && q.step < 3 ? 1 : 0, 8, dt);
    c.nitro = false;
    c.slip = 0;
    this._place(this.car.root, c);
    this.car.update(dt, c);
    // 车停稳后，确保自行车停在车尾后方足够远（预演与实际有偏差时缓慢微调）
    if (t >= T0) q.bikeStopZ += clamp(c.z + 3.8 - q.bikeStopZ, 0, 2 * dt);
    // 自行车自己从后面滚过来
    if (t < Tb) {
      const kb = 1 - t / Tb;
      b.z = q.bikeStopZ + q.bikeD * kb * kb;
      b.v = ((2 * q.bikeD) / Tb) * kb;
    } else {
      b.v = 0;
      b.parked = damp(b.parked, 1, 6, dt);
      b.lean = damp(b.lean, -0.2, 5, dt);
      b.steer = damp(b.steer, 0.35, 4, dt);
    }
    b.wheel += (b.v * dt) / WHEEL_R;
    if (t < Tb) b.crank += (b.v * dt) / (WHEEL_R * 2.6);
    b.headlight = this.world.cur.head;
    this._place(this.bike.root, b);
    this.bike.update(dt, b);
    // 鹈鹕
    if (q.step === 0) {
      this._drivePelican(0);
      if (t >= T0 + 0.6) {
        q.step = 1;
        this._frameOf(c, _fwd, _right);
        _v.copy(this.car.root.position).addScaledVector(_right, -1.6);
        _v.y = terrainHeight(_v.x, _v.z);
        this._startHop(_v, this._yawQuat(Math.atan(roadDX(c.z)) + c.psi), 0.8, 0.6, () => {
          q.step = 2;
        });
        this.audio.flap();
        this.rig.playShot({ yaw: [-2.2, -2.0], pitch: [0.04, 0.05], dist: [6, 5], fov: [36, 34], h: 0.7 }, 0.95);
      }
    } else if (q.step === 2) {
      if (!this.walk && !q.walking) {
        q.walking = true;
        const z = q.bikeStopZ + 0.15, d = 9.3 - 0.95;
        const dx = roadDX(z), inv = 1 / Math.sqrt(1 + dx * dx);
        _v.set(roadX(z) + d * inv, 0, z + d * dx * inv);
        this._startWalk(_v, -(Math.atan(dx)), 2.6, () => {
          q.step = 3;
        });
        this.rig.playShot({ yaw: [0.35, 0.15], pitch: [0.12, 0.1], dist: [5, 4], fov: [40, 38], h: 0.9 }, 1.9);
      }
    } else if (q.step === 3) {
      if (t >= Tb + 0.55) {
        q.step = 4;
        this.bike.root.updateMatrixWorld(true);
        this.bike.frame.getWorldPosition(_v);
        this.bike.frame.getWorldQuaternion(_q);
        this._startHop(_v, _q, 0.85, 0.7, () => {
          q.step = 5;
        });
        this.audio.flap();
        this.rig.playShot({ yaw: [1.5, 1.62], pitch: [0.06, 0.08], dist: [4.6, 4], fov: [40, 38], h: 1.0 }, 1.25);
      }
    } else if (q.step === 5) {
      this._ridePelican();
      if (t >= Tb + 1.75) {
        this.state = 'bike';
        this.seq = null;
        b.v = 3;
        this.rig.playShot({ yaw: [2.7, 2.4], pitch: [0.04, 0.06], dist: [6.5, 5], fov: [32, 30], h: 0.9 }, 2.4);
        this.forcedT = 2.4;
        this.audio.braam(0, 36.71, 0.35);
      }
    }
    if (q.step <= 0) this._setSubj('car', this.car.root.position, Math.atan(roadDX(c.z)) + c.psi, c.v);
    else if (q.step <= 3) this._setSubjPelican(this.walk ? 2.6 : 1);
    else this._setSubj('bike', this.bike.root.position, Math.atan(roadDX(b.z)) + b.psi, b.v);
    const as = this.audioState;
    as.car = t < T0 + 0.5;
    as.speed = t < T0 ? c.v : b.v;
    as.rpm = 1000;
    as.throttle = 0;
    as.skid = t < T0 && c.v > 2 ? 0.6 : 0;
    as.coast = false;
    as.fly = false;
    as.rough = 0;
    as.nitro = false;
    this.subj.boost = 0;
    this.subj.rough = 0;
    this.radialT = 0;
  }

  // ---------------- 每帧 ----------------
  _updatePelican(dt) {
    const p = this.pelican;
    if (this.hop) {
      const h = this.hop;
      h.t += dt / h.dur;
      const k = Math.min(1, h.t);
      _v.lerpVectors(h.p0, h.p1, k);
      _v.y += 4 * h.height * k * (1 - k);
      _q.slerpQuaternions(h.q0, h.q1, k);
      p.setFrame(_m.compose(_v, _q, ONE));
      p.poseAir();
      if (h.t >= 1) {
        this.hop = null;
        p.squash = 0.7;
        this.audio.thud();
        this._dust(_v.x, _v.y, _v.z, 6);
        if (h.onDone) h.onDone();
      }
    } else if (this.walk) {
      const w = this.walk;
      w.t += dt;
      const k = Math.min(1, (w.t * w.speed) / w.dist);
      _v.lerpVectors(w.p0, w.p1, k);
      _v.y = terrainHeight(_v.x, _v.z);
      let dy = w.yawEnd - w.yaw;
      dy = ((((dy + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
      const yaw = w.yaw + dy * smoothstep(0.86, 1, k);
      _q.setFromEuler(_e.set(0, yaw, 0));
      p.setFrame(_m.compose(_v, _q, ONE));
      w.ph += (w.speed * dt) / 0.68;
      p.poseWalk(w.ph, 1);
      p.wind.set(0, 0, 0.4);
      if (k >= 1) {
        this.walk = null;
        if (w.onDone) w.onDone();
      }
    }
    p.update(dt);
  }

  update(dtReal) {
    const ts = this.slowmo ? 0.25 : 1;
    this.timeScale = damp(this.timeScale, this.state === 'crash' ? 0.12 : ts, 8, dtReal);
    const dt = dtReal * this.timeScale;
    this.time += dt;
    if (this.lookT > 0) this.lookT -= dt;
    if (this.beakT > 0) this.beakT -= dt;
    if (this.forcedT > 0) {
      this.forcedT -= dtReal;
      if (this.forcedT <= 0) this.rig.endForced();
    }
    switch (this.state) {
      case 'bike':
      case 'idle':
        this._bike(dt);
        break;
      case 'toCar':
        this._toCar(dt);
        break;
      case 'car':
        this._car(dt);
        break;
      case 'toBike':
        this._toBike(dt);
        break;
      case 'crash':
        this._crash(dt, dtReal);
        break;
    }
    this._updatePelican(dt);
    // 驾驶位第一人称：机位在头后方，头、脖子、围巾都隐藏，只留身体和握方向盘的翅膀
    const fp = this.rig.interior && this.rig.intAnchor === 'driver';
    this.pelican.head.visible = !fp;
    this.pelican.neck.visible = !fp;
    this.pelican.scarf.visible = this.scarfOn && !fp;
    // 车流
    const pl = this.state === 'bike' || this.state === 'toCar' || this.state === 'idle' ? this.bs : this.cs;
    this.playerObs.z = pl.z;
    this.playerObs.d = pl.d;
    this.playerObs.v = pl.v;
    this.obstacles.length = 0;
    this.obstacles.push(this.playerObs);
    for (const o of this.traffic.cars) this.obstacles.push(o);
    this.traffic.update(dt, this.focus.z, this.obstacles);
    // 特效
    const cam = this.camera;
    const scale = (this.renderer.domElement.height * 0.5) / Math.tan((cam.fov * Math.PI) / 360);
    this.smoke.update(dt, scale);
    this.sparks.update(dt, scale);
    this.streaks.update(this.focus, this.vel, clamp((this.subj.speed - 6) / 40, 0, 1) * 0.3);
    this.radial = damp(this.radial, this.radialT, 5, dtReal);
    this.audio.update(dtReal, this.audioState);
  }

  // 镜头更新之后调用
  updateFlare(dtReal) {
    this.car.setInterior(this.rig.interior);
    const occl = [this.bike.root, this.pelican.root];
    if (this.car.root.visible) occl.push(this.car.root);
    this.flare.update(dtReal, this.camera, this.world.sunDir, this.world.cur.flare, occl);
  }
}
