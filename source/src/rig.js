import * as THREE from 'three';
import { Bicycle } from './bicycle.js';
import { Car, CAR } from './car.js';
import { clamp, damp, dampAngle, lerp, smoothstep, ease, V3 } from './util.js';

export const MODE = {
  BIKE: 'bike',
  TRANSITION: 'transition',
  CAR: 'car',
  GETTING_OUT: 'getting_out',
};

const ROAD_Y = 0.02;
// pelican pelvis sits here in bicycle-frame space (saddle top ~1.004)
const SADDLE_Y = 1.045;
const SADDLE_Z = 0.235;
// The bird is scaled down slightly to sit in the roadster's bucket seat.
const CAR_PELICAN_SCALE = 0.82;

export class Rig {
  constructor(scene, pelican) {
    this.scene = scene;
    this.pelican = pelican;

    this.bicycle = new Bicycle();
    scene.add(this.bicycle.group);

    this.car = new Car();
    this.car.group.visible = false;
    scene.add(this.car.group);

    this.mode = MODE.BIKE;
    this.subMode = 'ride';
    this.t = 0;
    this.pedalPhase = 0;
    this.wheelSpin = 0;
    this.speed = 0;
    this.targetSpeed = 10.5;
    this.lean = 0;
    this.autoBike = true;

    this.bikePos = V3(0, ROAD_Y, 0);
    this.bikeHeading = 0;

    this.carState = {
      pos: V3(2.6, ROAD_Y, -30),
      heading: 0,
      speed: 0,
      steer: 0,
      thr: 0,
      brk: 0,
      autopilot: true,
      wheelSpin: 0,
    };

    this.actions = { cruise: 0, stand: 0, cheer: 0, sprint: 0, wheelie: 0, wobble: 0, drift: 0 };
    this.doorOpen = 0;
    this.tr = null;
    this.handTargets = null;
    this.footTargets = null;
    this.subjectSpeed = 0;
    this.controls = { throttle: 0, brake: 0, steer: 0 };
    this.parked = false;
    this.hornT = 0;
    this.night = 0;
    this.boostT = 0;
    this.driftT = 0;

    this.smoothing = 0;
  }

  setNight(v) { this.night = clamp(v, 0, 1); }

  /* ---------------------------------------------------------- input */

  doAction(name) {
    switch (name) {
      case 'stand': this.actions.stand = 1; break;
      case 'cheer': this.actions.cheer = 1; break;
      case 'sprint': this.actions.sprint = 1; this.targetSpeed = 18; this.autoBike = false; break;
      case 'wheelie': this.actions.wheelie = 1; break;
      case 'wobble': this.actions.wobble = 1; break;
      case 'drift': this.actions.drift = 1; this.driftT = 1.5; break;
      case 'boost': this.boostT = 2.2; break;
      case 'cruise': this.actions.cruise = 1 - this.actions.cruise; break;
    }
  }

  /* ------------------------------------------------------- sequence */

  enterCar() {
    if (this.mode !== MODE.BIKE) return false;
    this.mode = MODE.TRANSITION;
    this.tr = { t: 0, phase: 'brake' };
    this.autoBike = false;
    this.targetSpeed = 0;

    // park the car just ahead and to the right, facing the same way
    const side = V3(1, 0, 0);
    const c = this.carState;
    c.pos.copy(this.bikePos)
      .addScaledVector(side, 4.6)
      .add(V3(0, 0, -7.5));
    c.pos.y = ROAD_Y;
    c.heading = this.bikeHeading;
    c.speed = 0;
    c.steer = 0;
    this.car.group.position.copy(c.pos);
    this.car.group.rotation.set(0, c.heading, 0);
    this.car.group.visible = true;
    this.doorOpen = 0;
    return true;
  }

  exitCar() {
    if (this.mode !== MODE.CAR) return false;
    // Always allow it: the car pulls itself to a stop first, then the door
    // opens. Waiting for the human to brake would just feel broken.
    this.mode = MODE.GETTING_OUT;
    this.tr = { t: 0, phase: 'stop' };
    this.carState.autopilot = false;
    this.carState.thr = 0;
    this.carState.brk = 1;
    return true;
  }

  /* --------------------------------------------------------- update */

  update(dt) {
    this.t += dt;

    // decay one-shot actions
    const decay = dt / 3.0;
    for (const k of ['stand', 'cheer', 'sprint', 'wheelie', 'wobble', 'drift']) {
      this.actions[k] = Math.max(0, this.actions[k] - decay);
    }

    switch (this.mode) {
      case MODE.BIKE: this._updateBike(dt); break;
      case MODE.TRANSITION: this._updateTransition(dt); break;
      case MODE.CAR: this._updateCar(dt); break;
      case MODE.GETTING_OUT: this._updateGettingOut(dt); break;
    }

    this.bicycle.update(dt, {
      pedalPhase: this.pedalPhase,
      wheelSpin: this.wheelSpin,
      lean: this.lean,
      steer: this.carState.steer * 0 + this.lean * 0.4,
    });
    this.bicycle.setHeadlight(this.night > 0.32 && this.mode !== MODE.CAR);
    this.car.update(dt, {
      steerInput: this.carState.steer,
      wheelSpin: this.carState.wheelSpin,
      brake: this.carState.brk > 0.35,
      doorOpen: this.doorOpen,
      headlightsOn: this.night > 0.32,
      night: this.night,
    });
    this._updatePelican(dt);
  }

  /* ----------------------------------------------------------- bike */

  _updateBike(dt) {
    const A = this.actions;
    const sprint = A.sprint;
    const stand = A.stand;
    const cheer = A.cheer;

    if (A.cruise && A.sprint < 0.1) {
      this.targetSpeed = 14.2;
    } else if (this.autoBike && A.sprint < 0.1) {
      this.targetSpeed = 10.0 + Math.sin(this.t * 0.28) * 1.6;
    }

    // smooth speed toward target with rider-dependent modifiers
    const modifier = 1 + sprint * 0.55 - stand * 0.55 - cheer * 0.7;
    const target = this.targetSpeed * modifier;
    this.speed = damp(this.speed, target, 1.4, dt);

    const v = this.speed;
    this.wheelSpin += (v / 0.345) * dt;

    const pedaling = clamp(v / 4, 0, 1) * (1 - stand * 0.85) * (1 - cheer * 0.9);
    const cadence = 0.9 + clamp(v / 12, 0, 1) * 0.85 + sprint * 0.75;
    this.pedalPhase += dt * cadence * Math.PI * 2 * (0.35 + 0.65 * pedaling);

    // gentle lane drift so the shot has parallax
    const drift = Math.sin(this.t * 0.26) * 2.2 + Math.sin(this.t * 0.11 + 2) * 1.1 + A.wobble * Math.sin(this.t * 5.5) * 2.2;
    const lateral = damp(this.bikePos.x, drift, 1.6, dt);
    const dLat = (lateral - this.bikePos.x) / Math.max(dt, 1e-4);
    this.bikePos.x = lateral;
    this.bikePos.z -= v * dt;

    // lean into the turn + a small high-speed wobble
    const leanTarget = clamp(dLat * 0.075, -0.32, 0.32) + A.wobble * Math.sin(this.t * 6.8) * 0.16 + this.actions.wheelie * 0.05;
    this.lean = damp(this.lean, leanTarget, 4.5, dt);

    const g = this.bicycle.group;
    g.position.copy(this.bikePos);
    g.rotation.set(0, this.bikeHeading, 0);
    this.bicycle.frame.rotation.z = -this.lean;
    // Wheelie: positive pitch lifts the front wheel. Compensate the rear
    // contact point so the rear tyre doesn't sink through the road.
    const wl = A.wheelie * 0.50;
    this.bicycle.frame.rotation.x = wl;
    this.bicycle.frame.position.set(0, Math.sin(wl) * 0.52, 0);

    // ---- pelican on the saddle ----
    const root = this.pelican.root;
    if (root.parent !== this.bicycle.frame) this.bicycle.frame.add(root);
    const standLift = stand * 0.095 + cheer * 0.03;
    const bob = Math.sin(this.pedalPhase * 2) * 0.008 * pedaling;
    root.scale.setScalar(1);
    root.position.set(0, SADDLE_Y + bob + standLift, SADDLE_Z);
    root.rotation.set(0, 0, -this.lean * 0.55);

    // feet follow the pedals (WORLD space — pelican IK expects world points)
    this.bicycle.frame.updateMatrixWorld(true);
    const pL = this.bicycle.pedalWorld('L');
    const pR = this.bicycle.pedalWorld('R');
    this.footTargets = {
      L: pL.clone().add(V3(-0.028, 0.030, 0)),
      R: pR.clone().add(V3(0.028, 0.030, 0)),
      pedalAngleL: this.pedalPhase,
      pedalAngleR: this.pedalPhase + Math.PI,
    };
    this.handTargets = null;

    // Standing on the pedals is a real pose, not just a speed reduction.
    this.subjectSpeed = v;
    this.pelicanMode = stand > 0.18 ? 'stand' : 'ride';
    this.pelicanStanding = stand;
  }

  /* ----------------------------------------------------- transition */

  _updateTransition(dt) {
    const tr = this.tr;
    tr.t += dt;
    const pel = this.pelican;
    const root = pel.root;

    if (tr.phase === 'brake') {
      this.speed = damp(this.speed, 0, 2.8, dt);
      this.bikePos.z -= this.speed * dt;
      this.wheelSpin += (this.speed / 0.345) * dt;
      this.pedalPhase += dt * Math.PI * 2 * 0.5 * clamp(this.speed / 4, 0, 1);
      this.lean = damp(this.lean, 0, 3, dt);
      this.bicycle.group.position.copy(this.bikePos);
      this.bicycle.frame.rotation.set(0, 0, -this.lean);
      this.bicycle.frame.position.set(0, 0, 0);
      if (root.parent !== this.bicycle.frame) this.bicycle.frame.add(root);
      root.position.set(0, SADDLE_Y + Math.sin(this.pedalPhase * 2) * 0.008, SADDLE_Z);
      root.rotation.set(0, 0, -this.lean * 0.55);

      this.bicycle.frame.updateMatrixWorld(true);
      this.footTargets = {
        L: this.bicycle.pedalWorld('L').add(V3(0, 0.05, 0)),
        R: this.bicycle.pedalWorld('R').add(V3(0, 0.05, 0)),
        pedalAngleL: this.pedalPhase,
        pedalAngleR: this.pedalPhase + Math.PI,
      };
      this.pelicanMode = 'ride';
      this.subjectSpeed = this.speed;

      if (this.speed < 0.25 && tr.t > 1.1) {
        tr.phase = 'hopOff';
        tr.t = 0;
        this.bicycle.group.updateMatrixWorld(true);
        tr.fromWorld = root.getWorldPosition(new THREE.Vector3());
        tr.standPos = this.bikePos.clone().add(V3(1.5, 0, 0.9));
        tr.standPos.y = ROAD_Y;
        // stop leaning the bike; drop it onto the stand
        this.stance = 'road';
        root.rotation.set(0, 0, 0);
      }
      return;
    }

    if (tr.phase === 'hopOff') {
      const u = clamp(tr.t / 1.55, 0, 1);
      const e = ease.inOutCubic(u);
      // detach to world space
      if (root.parent !== this.scene) this.scene.add(root);

      const dest = tr.standPos.clone();
      dest.y = ROAD_Y + 0.72;
      root.position.lerpVectors(tr.fromWorld, dest, e);
      root.position.y += Math.sin(u * Math.PI) * 0.34;
      // face the direction of travel / car
      const toCar = this.car.group.position.clone().sub(root.position);
      const hopYaw = Math.atan2(toCar.x, toCar.z);
      root.rotation.set(0, dampAngle(root.rotation.y, hopYaw, 4.5, dt), 0);
      this.bicycle.frame.rotation.set(0, 0, -e * 0.16);
      this.bicycle.frame.position.set(0, 0, 0);

      this.footTargets = null;
      this.handTargets = null;
      this.pelicanMode = 'dismount';
      this.subjectSpeed = 0;

      if (u >= 1) {
        tr.phase = 'walk';
        tr.t = 0;
        tr.walkFrom = root.position.clone();
        this.car.group.updateMatrixWorld(true);
        // Driver side is local -X. The old path targeted the far door and
        // walked through the whole car before boarding.
        tr.walkTo = this.car.group.localToWorld(V3(-1.28, 0, -0.20));
        tr.walkTo.y = ROAD_Y + 0.70;
      }
      return;
    }

    if (tr.phase === 'walk') {
      const u = clamp(tr.t / 2.0, 0, 1);
      const e = ease.inOutCubic(u);
      root.position.lerpVectors(tr.walkFrom, tr.walkTo, e);
      // bouncy walk
      root.position.y = lerp(tr.walkFrom.y, tr.walkTo.y, e) + Math.abs(Math.sin(u * Math.PI * 4)) * 0.055;
      const dir = tr.walkTo.clone().sub(tr.walkFrom);
      const targetYaw = Math.atan2(dir.x, dir.z);
      root.rotation.y = dampAngle(root.rotation.y, targetYaw, 8, dt);
      root.rotation.z = Math.sin(u * Math.PI * 4) * 0.06;
      this.doorOpen = smoothstep(0.25, 0.95, u);
      this.pelicanMode = 'walk';
      this.subjectSpeed = 0;
      if (u >= 1) {
        tr.phase = 'board';
        tr.t = 0;
        this.car.group.updateMatrixWorld(true);
        tr.boardTo = this.car.seats[0].group.localToWorld(V3(0, 0.10, 0.14));
        tr.boardAttached = false;
      }
      return;
    }

    if (tr.phase === 'board') {
      const u = clamp(tr.t / 1.45, 0, 1);
      const e = ease.inOutCubic(u);
      if (root.parent !== this.car.group) {
        // Attaching preserves the world transform. Capture the resulting local
        // pose once, then animate from that — not from world coordinates.
        this.car.group.attach(root);
        tr.boardFromLocal = root.position.clone();
        tr.boardQuatLocal = root.quaternion.clone();
        tr.boardAttached = true;
      }
      const to = this.car.group.worldToLocal(tr.boardTo.clone());
      root.position.lerpVectors(tr.boardFromLocal, to, e);
      // The tub is a closed side shell; hop cleanly over the door line instead
      // of sliding the bird's hips through bodywork.
      root.position.y += Math.sin(u * Math.PI) * 0.56;
      root.quaternion.slerpQuaternions(tr.boardQuatLocal, _identQ, e);
      root.scale.setScalar(lerp(1, CAR_PELICAN_SCALE, e));
      this.doorOpen = 1 - smoothstep(0.74, 1.0, u);
      this.pelicanMode = 'sit';
      this.subjectSpeed = 0;
      this.footTargets = null;
      this.handTargets = null;

      if (u >= 1) {
        this.mode = MODE.CAR;
        this.carState.autopilot = true;
        this.carState.speed = 0;
        this.doorOpen = 0;
        this.tr = null;
        this.pelicanMode = 'drive';
        root.scale.setScalar(CAR_PELICAN_SCALE);
        // park the bicycle on the shoulder
        this.bicycle.frame.rotation.set(0, 0, -0.20);
        this.bicycle.frame.position.set(0, 0, 0);
        this.bicycle.group.position.copy(this.bikePos).add(V3(-3.2, 0, 1.5));
        this.parkedBike = this.bicycle.group.position.clone();
        this.parked = true;
      }
    }
  }

  /* ------------------------------------------------------------ car */

  _updateCar(dt) {
    const c = this.carState;
    const ctrl = this.controls;

    if (c.autopilot) {
      this._autopilot(dt);
    } else {
      c.thr = damp(c.thr, ctrl.throttle, 7, dt);
      c.brk = damp(c.brk, ctrl.brake, 9, dt);
      c.steer = damp(c.steer, ctrl.steer, 6, dt);
    }

    // Stunt modes work whether the AI or the player is at the wheel.
    if (this.driftT > 0) {
      this.driftT = Math.max(0, this.driftT - dt);
      c.thr = Math.max(c.thr, 0.62);
      c.brk = 0;
      const flick = Math.sin(this.t * 8.6) * 0.42 + 0.30;
      c.steer = damp(c.steer, flick, 8, dt);
    }
    const boosting = this.boostT > 0;
    if (boosting) {
      this.boostT = Math.max(0, this.boostT - dt);
      c.thr = Math.max(c.thr, 0.94);
      c.brk = 0;
    }

    const maxSpeed = boosting ? 76 : 62;
    // The old 17 N engine could not overcome its own drag at autopilot speed.
    // This curve feels like a big-capacity road car: strong pull, real top end.
    const engine = c.thr * 30.0 * (1 - clamp(c.speed / maxSpeed, 0, 0.90)) + (boosting ? 24 : 0);
    const drag = 0.0075 * c.speed * c.speed + 0.45;
    const brakeF = c.brk * 24;
    c.speed += (engine - drag - brakeF) * dt;
    c.speed = clamp(c.speed, 0, maxSpeed);
    if (c.speed < 0.02 && c.thr < 0.05) c.speed = 0;
    this.carBoost = boosting;

    // Speed-sensitive steering lock: a road car needs far less angle at
    // 90 km/h than at parking speed, otherwise a tap on A/D is a spin.
    const maxSteer = Math.max(0.055, 0.46 / (1 + c.speed * 0.185));
    const steerAngle = c.steer * maxSteer;
    if (c.speed > 0.25) {
      const yawRate = (c.speed / CAR.wheelbase) * Math.tan(steerAngle);
      c.heading += yawRate * dt;
    } else {
      c.heading = dampAngle(c.heading, c.heading, 1, dt);
    }

    c.pos.x += -Math.sin(c.heading) * c.speed * dt;
    c.pos.z += -Math.cos(c.heading) * c.speed * dt;
    c.wheelSpin += (c.speed / CAR.wheelR) * dt;

    // soft road boundary
    const lateral = Math.abs(c.pos.x);
    if (lateral > 14) {
      const k = clamp((lateral - 14) / 10, 0, 1);
      c.speed *= 1 - k * 0.4 * dt * 10;
      c.heading = dampAngle(c.heading, c.heading * 0.85, 2 * k, dt);
    }

    const g = this.car.group;
    g.position.set(c.pos.x, ROAD_Y, c.pos.z);
    g.rotation.y = c.heading;
    // body roll and pitch from load
    const roll = -c.steer * clamp(c.speed / 45, 0, 1) * 0.055;
    const pitch = -clamp(engine / 17, 0, 1) * 0.012 + c.brk * 0.02;
    g.rotation.z = roll;
    g.rotation.x = pitch;

    this.doorOpen = 0;

    // Seat the bird a touch high and forward so its head clears the low screen
    // while the legs remain hidden inside the footwell.
    const root = this.pelican.root;
    if (root.parent !== this.car.seats[0].group) {
      this.car.seats[0].group.add(root);
    }
    root.scale.setScalar(CAR_PELICAN_SCALE);
    root.position.set(0, 0.10, 0.14);
    root.rotation.set(0, 0, 0);

    // hands to the wheel rim (in pelican-local space)
    this.car.group.updateMatrixWorld(true);
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const sw = this.car.steerWheel;
    const lh = sw.localToWorld(V3(-0.165, 0.02, 0)).applyMatrix4(inv);
    const rh = sw.localToWorld(V3(0.165, -0.02, 0)).applyMatrix4(inv);
    this.handTargets = { L: lh, R: rh };
    this.footTargets = null;
    this.pelicanMode = 'drive';
    this.subjectSpeed = c.speed;

    // head glances at the mirrors sometimes
    if (!this._mirrorT || this._mirrorT <= 0) {
      this._mirrorTimer = (this._mirrorTimer || 0) - dt;
      if (this._mirrorTimer <= 0) {
        this._mirrorT = 1.4;
        this._mirrorTimer = 5 + Math.random() * 6;
        this._mirrorSide = Math.random() > 0.5 ? 1 : -1;
      }
    }
  }

  _autopilot(dt) {
    const c = this.carState;
    // gentle lane weaving down the highway
    const laneX = 2.9 + Math.sin(this.t * 0.16) * 1.6 + Math.sin(this.t * 0.06 + 1.1) * 1.2;
    const ahead = 16 + c.speed * 1.5;
    const targetZ = c.pos.z - ahead;

    const desired = Math.atan2(-(laneX - c.pos.x), -(targetZ - c.pos.z));
    let err = desired - c.heading;
    err = ((err + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    c.steer = damp(c.steer, clamp(err * 1.6, -1, 1), 2.6, dt);

    const cruise = 38;
    const err2 = cruise - c.speed;
    c.thr = damp(c.thr, clamp(err2 * 0.3, 0.12, 1), 2.0, dt);
    c.brk = damp(c.brk, clamp(-err2 * 0.2, 0, 1), 3, dt);
  }

  /* ------------------------------------------------------ getting out */

  _updateGettingOut(dt) {
    const tr = this.tr;
    tr.t += dt;
    const c = this.carState;
    // Phase 'stop': haul the car down from whatever speed it was doing, then
    // open the door. No waiting for the player to brake manually.
    c.speed = Math.max(0, c.speed - 14 * dt);
    c.thr = 0;
    c.brk = 1;
    c.steer = damp(c.steer, 0, 4, dt);
    if (c.speed > 0.05) {
      c.pos.x += -Math.sin(c.heading) * c.speed * dt;
      c.pos.z += -Math.cos(c.heading) * c.speed * dt;
      c.wheelSpin += (c.speed / CAR.wheelR) * dt;
      this.car.group.position.set(c.pos.x, ROAD_Y, c.pos.z);
      this.car.group.rotation.y = c.heading;
      return;
    }
    c.speed = 0;
    c.brk = 0;
    if (tr.phase === 'stop') {
      tr.phase = 'open';
      tr.t = 0;
    }

    const root = this.pelican.root;
    const seat = this.car.seats[0].group;

    if (tr.phase === 'open') {
      this.doorOpen = smoothstep(0, 1, tr.t / 0.55);
      root.position.set(0, 0.10, 0.14);
      root.rotation.set(0, 0, 0);
      root.scale.setScalar(CAR_PELICAN_SCALE);
      this.pelicanMode = 'sit';
      if (tr.t > 0.65) {
        tr.phase = 'climb';
        tr.t = 0;
        this.car.group.updateMatrixWorld(true);
        tr.from = root.getWorldPosition(new THREE.Vector3());
        // step out onto the driver's side of the car
        tr.to = this.car.group.localToWorld(V3(-1.60, 0.72, 0.12));
        this.scene.attach(root);
        // bicycle comes back alongside
        const fwd = V3(-Math.sin(c.heading), 0, -Math.cos(c.heading));
        const right = V3(Math.cos(c.heading), 0, -Math.sin(c.heading));
        this.bikePos.copy(c.pos).addScaledVector(right, 3.9).addScaledVector(fwd, 1.0);
        this.bikePos.y = ROAD_Y;
        this.bikeHeading = c.heading;
        this.autoBike = false;
        this.targetSpeed = 0;
        this.speed = 0;
        this.bicycle.group.position.copy(this.bikePos);
        this.bicycle.group.rotation.set(0, c.heading, 0);
        this.bicycle.frame.rotation.set(0, 0, 0);
      }
      return;
    }

    if (tr.phase === 'climb') {
      const u = clamp(tr.t / 1.0, 0, 1);
      const e = ease.inOutCubic(u);
      root.position.lerpVectors(tr.from, tr.to, e);
      // Hop out over the sill rather than clipping through the body side.
      root.position.y += Math.sin(u * Math.PI) * 0.52;
      root.rotation.set(0, c.heading, 0);
      root.scale.setScalar(lerp(CAR_PELICAN_SCALE, 1, smoothstep(0.05, 0.8, u)));
      this.doorOpen = 1 - smoothstep(0.45, 1, u);
      this.pelicanMode = 'walk';
      if (u >= 1) {
        tr.phase = 'remount';
        tr.t = 0;
        tr.mountFrom = root.position.clone();
        this.bicycle.group.updateMatrixWorld(true);
        // stand next to the bike
        tr.mountTo = this.bikePos.clone().add(V3(1.15, 0.70, 0.7));
      }
      return;
    }

    if (tr.phase === 'remount') {
      const u = clamp(tr.t / 0.9, 0, 1);
      const e = ease.inOutCubic(u);
      root.position.lerpVectors(tr.mountFrom, tr.mountTo, e);
      root.position.y += Math.sin(u * Math.PI) * 0.10;
      root.scale.setScalar(1);
      this.pelicanMode = 'walk';
      if (u >= 1) {
        tr.phase = 'seat';
        tr.t = 0;
        tr.seatFrom = root.position.clone();
        this.bicycle.frame.attach(root);
        root.position.set(0, SADDLE_Y, SADDLE_Z);
        root.rotation.set(0, 0, 0);
        tr.seatTo = root.position.clone();
        root.position.copy(tr.seatFrom);
      }
      return;
    }

    if (tr.phase === 'seat') {
      const u = clamp(tr.t / 0.55, 0, 1);
      const e = ease.inOutCubic(u);
      root.position.lerpVectors(tr.seatFrom, tr.seatTo, e);
      root.rotation.set(0, 0, 0);
      this.pelicanMode = 'ride';
      if (u >= 1) {
        this.mode = MODE.BIKE;
        this.tr = null;
        this.autoBike = true;
        this.targetSpeed = 10.5;
        this.car.group.visible = true;
        this.parked = false;
      }
    }
  }

  /* -------------------------------------------------------- pelican */

  _updatePelican(dt) {
    const pel = this.pelican;
    const inv = new THREE.Matrix4().copy(pel.root.matrixWorld).invert();

    let footL = null, footR = null;
    if (this.footTargets) {
      footL = this.footTargets.L.clone();
      footR = this.footTargets.R.clone();
    }

    let lookAt = null;
    if (this.mode === MODE.CAR) {
      lookAt = null;
    }

    const wingOpen = Math.max(this.actions.cheer, 0) * 1.0;
    pel.update(dt, {
      mode: this.pelicanMode || 'ride',
      pedaling: clamp(this.speed / 5, 0, 1),
      pedalPhase: this.pedalPhase,
      speed: this.mode === MODE.CAR ? this.carState.speed : this.speed,
      footL,
      footR,
      pedalAngleL: this.footTargets ? this.footTargets.pedalAngleL : 0,
      pedalAngleR: this.footTargets ? this.footTargets.pedalAngleR : 0,
      wingOpen,
      jaw: this.actions.cheer > 0.25 ? 0.45 : 0.0,
      lookAt,
      driving: this.mode === MODE.CAR,
    });
  }
}

const _identQ = new THREE.Quaternion();
