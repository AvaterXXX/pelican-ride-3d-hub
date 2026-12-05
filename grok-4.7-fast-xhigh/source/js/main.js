import * as THREE from "three";
import { createBicycle, createCar, createHeli, createPelican } from "./actors.js";
import {
  applyVehicleBasis,
  nearestOnCurve,
  pointAhead,
  seekSteer,
  stepManual,
  stepPath,
} from "./drive.js";
import { clamp, forwardFromYaw, rightFromForward, yawOfDirection, yawToFace } from "./frame.js";
import { createWorld } from "./world.js";

const state = {
  mode: "bike",
  bikeDrive: "path",
  trick: "cruise",
  trickT: 0,
  carDrive: "auto",
  cam: "follow",
  camLock: false,
  weather: "gold",
  muted: false,
  slow: false,
  hideUi: false,
  az: 0.25,
  polar: 0.42,
  dist: 9,
  azUser: 0,
  polarUser: 0,
  distUser: 0,
  lookYaw: 0,
  lookPitch: 0,
  lastSteer: 0,
  lastThrottle: 0,
  horn: 0,
  intro: 6,
  userAimed: false,
  summonT: 0,
  catchT: 0,
  carMayDrive: false,
  seqSteps: null,
  seqIndex: 0,
  seqT: 0,
  stepFlags: {},
  onSeqDone: null,
};

const keys = {};
const holds = new Set();
const bikeState = { u: 0.02, yaw: 0, speed: 7, onSpline: true };
const carState = { u: 0.08, yaw: 0, speed: 0, onSpline: false };

const raycaster = new THREE.Raycaster();
const rayOrigin = new THREE.Vector3();
const down = new THREE.Vector3(0, -1, 0);
const identityQ = new THREE.Quaternion();
const camDesired = new THREE.Vector3();
const camLook = new THREE.Vector3();
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);

const TO_CAR = [
  { name: "dismount", dur: 0.95 },
  { name: "walk", dur: 1.35 },
  { name: "open", dur: 0.42 },
  { name: "enter", dur: 0.95 },
  { name: "close", dur: 0.38 },
  { name: "launch", dur: 1.05 },
];
const TO_BIKE = [
  { name: "open", dur: 0.4 },
  { name: "exit", dur: 0.75 },
  { name: "walkBike", dur: 1.15 },
  { name: "mount", dur: 0.85 },
  { name: "close", dur: 0.35 },
];

const LINES = {
  cruise: "佩利沿着金湾公路滑行。",
  manual: "自由骑行。WASD 控制方向和速度。",
  sprint: "再快一点。日落不会等他。",
  wheelie: "前轮离地。",
  jump: "他飞起来了——用的是自行车。",
  drift: "轮胎在唱歌。",
  brake: "停。",
  spin: "这不在教练手册里。",
  summon: "他锁住刹车。车子抄近路驶来。",
  incar: "他坐进驾驶位。引擎比心跳更响。",
  auto: "金湾公路，交给车子。",
  hand: "他握住方向盘。WASD 驾驶，空格手刹。",
  back: "车子折返。单车还停在路边。",
  bikeback: "他又跨上了单车。",
  gold: "黄金时刻。",
  storm: "暴雨追逐。",
  interior: "挡风玻璃上全是日落。",
  needcar: "他还在自行车上。上车之后才能看车内。",
  needbike: "先把车停回单车旁边。",
};

let renderer;
let scene;
let camera;
let world;
let pelican;
let bike;
let car;
let heli;
let clock;
let doorTarget = 0;
let audioCtx = null;
let engine = null;

const camNames = {
  follow: "跟拍",
  side: "侧面",
  aerial: "航拍",
  free: "自由",
  hood: "车头",
  interior: "车内驾驶",
  passenger: "看驾驶员",
};

function $(id) {
  return document.getElementById(id);
}

function say(text) {
  const el = $("subtitle");
  el.textContent = text;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}

function damp(current, target, dt, lambda = 8) {
  return current + (target - current) * (1 - Math.exp(-dt * lambda));
}

function ease(k) {
  return k * k * (3 - 2 * k);
}

function groundY(x, z) {
  rayOrigin.set(x, 70, z);
  raycaster.set(rayOrigin, down);
  const hits = raycaster.intersectObjects(world.colliders, false);
  if (hits.length) return hits[0].point.y;
  return world.sampleGround(x, z);
}

function stick(root, dt) {
  const y = groundY(root.position.x, root.position.z);
  let target = y;
  if (target < -0.85) target = -0.85;
  root.position.y = damp(root.position.y, target, dt, 12);
  if (y < -0.15) {
    const st = root === car.root ? carState : bikeState;
    st.speed *= Math.exp(-dt * 1.6);
  }
}

function applyManual(st, root, dt, throttle, steer, cfg) {
  state.lastThrottle = throttle;
  state.lastSteer = steer;
  const r = stepManual({
    yaw: st.yaw,
    speed: st.speed,
    x: root.position.x,
    z: root.position.z,
    throttle,
    steer,
    dt,
    accel: cfg.accel,
    maxSpeed: cfg.maxSpeed,
    drag: cfg.drag,
    turnRate: cfg.turnRate,
    minSpeed: cfg.minSpeed,
  });
  st.yaw = r.yaw;
  st.speed = r.speed;
  root.position.x = r.x;
  root.position.z = r.z;
  root.rotation.set(0, r.yaw, 0);
}

function placeOnPath(root, st, u, lateral = 0) {
  const s = pointAhead(world.curve, u, 0);
  const yaw = yawOfDirection(s.tangent.x, s.tangent.y, s.tangent.z);
  const f = forwardFromYaw(yaw);
  const r = rightFromForward(f.x, f.y, f.z);
  root.position.set(s.x + r.x * lateral, s.y, s.z + r.z * lateral);
  applyVehicleBasis(root, s.tangent.x, s.tangent.y, s.tangent.z);
  if (lateral !== 0) root.rotation.set(0, yaw, 0);
  st.u = u;
  st.yaw = yaw;
  root.position.y = groundY(root.position.x, root.position.z);
}

function driveBikePath(dt, speed) {
  bikeState.onSpline = true;
  bikeState.speed = speed;
  const s = stepPath(world.curve, bikeState.u, Math.max(speed, 0), dt);
  bikeState.u = s.u;
  bike.root.position.set(s.x, s.y, s.z);
  applyVehicleBasis(bike.root, s.tangent.x, s.tangent.y, s.tangent.z);
  bikeState.yaw = yawOfDirection(s.tangent.x, s.tangent.y, s.tangent.z);
}

function driveBike(dt, input, braking) {
  if (state.bikeDrive === "manual" && state.mode === "bike" && !braking) {
    bikeState.onSpline = false;
    let throttle = input.throttle;
    let steer = input.steer;
    if (["sprint", "wheelie", "drift", "jump", "spin"].includes(state.trick)) throttle = Math.max(throttle, 1);
    if (state.trick === "brake") throttle = -1;
    applyManual(bikeState, bike.root, dt, throttle, steer, {
      accel: state.trick === "sprint" ? 22 : 14,
      maxSpeed: state.trick === "sprint" ? 20 : 14,
      drag: state.trick === "brake" ? 2.4 : 0.4,
      turnRate: state.trick === "drift" ? 2.5 : 1.75,
      minSpeed: -3,
    });
    stick(bike.root, dt);
  } else {
    let target = 8;
    if (braking || state.mode !== "bike") target = 0;
    else if (state.trick === "sprint") target = 16;
    else if (state.trick === "wheelie") target = 11;
    else if (state.trick === "drift") target = 14;
    else if (state.trick === "jump" || state.trick === "spin") target = 12;
    else if (state.trick === "brake") target = 1.2;
    const next = damp(bikeState.speed, target, dt, braking ? 4 : 2.4);
    if (bikeState.onSpline) driveBikePath(dt, next);
    else {
      bikeState.speed = next * Math.exp(-dt * 1.5);
      stick(bike.root, dt);
      bike.root.rotation.set(0, bikeState.yaw, 0);
    }
  }

  const riding = state.mode === "bike";
  const wheelie = riding && state.trick === "wheelie" ? 0.58 : 0;
  let lean = riding && state.trick === "drift" ? Math.sin(clock.elapsedTime * 3.2) * 0.32 : 0;
  if (state.bikeDrive === "manual" && riding) lean += -state.lastSteer * 0.14;
  bike.tilt.rotation.x = damp(bike.tilt.rotation.x, wheelie, dt, 6);
  bike.tilt.rotation.z = damp(bike.tilt.rotation.z, lean, dt, 6);

  if (riding && state.trick === "jump") {
    state.trickT += dt;
    const p = Math.min(state.trickT / 0.85, 1);
    bike.hop.position.y = Math.sin(p * Math.PI) * 1.65;
    if (state.trickT >= 0.85) {
      state.trick = "cruise";
      state.trickT = 0;
    }
  } else if (riding && state.trick === "spin") {
    state.trickT += dt;
    const p = Math.min(state.trickT / 0.95, 1);
    bike.hop.position.y = Math.sin(p * Math.PI) * 1.25;
    bike.hop.rotation.y = p * Math.PI * 2;
    if (state.trickT >= 0.95) {
      state.trick = "cruise";
      state.trickT = 0;
      bike.hop.rotation.y = 0;
    }
  } else if (riding && state.trick === "brake") {
    state.trickT += dt;
    if (state.trickT > 0.8) {
      state.trick = "cruise";
      state.trickT = 0;
    }
  } else {
    bike.hop.position.y = damp(bike.hop.position.y, 0, dt, 8);
    bike.hop.rotation.y = damp(bike.hop.rotation.y, 0, dt, 8);
  }

  bike.setPedal(clock.elapsedTime * (2.4 + Math.abs(bikeState.speed) * 0.55));
  const spin = bikeState.speed * dt / bike.radius;
  bike.wheelF.rotation.x -= spin;
  bike.rearWheel.rotation.x -= spin;
  const fork = state.bikeDrive === "manual" && riding ? state.lastSteer * 0.45 : 0;
  bike.fork.rotation.y = damp(bike.fork.rotation.y, fork, dt, 8);
}

function driveCarAuto(dt) {
  const cruise = 27;
  if (!carState.onSpline) {
    const near = nearestOnCurve(world.curve, car.root.position.x, car.root.position.z);
    const ahead = pointAhead(world.curve, near.u, 10);
    const sk = seekSteer(car.root.position.x, car.root.position.z, carState.yaw, ahead.x, ahead.z);
    applyManual(carState, car.root, dt, Math.max(sk.throttle, 0.55), sk.steer, {
      accel: 18,
      maxSpeed: 32,
      drag: 0.2,
      turnRate: 1.7,
      minSpeed: 0,
    });
    stick(car.root, dt);
    if (near.dist < 1.35) {
      carState.onSpline = true;
      carState.u = near.u;
    }
    return;
  }
  const s = stepPath(world.curve, carState.u, cruise, dt);
  const prev = carState.yaw;
  carState.u = s.u;
  carState.speed = cruise;
  car.root.position.set(s.x, s.y, s.z);
  applyVehicleBasis(car.root, s.tangent.x, s.tangent.y, s.tangent.z);
  carState.yaw = yawOfDirection(s.tangent.x, s.tangent.y, s.tangent.z);
  let dy = carState.yaw - prev;
  dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  state.lastSteer = clamp(dy / Math.max(dt, 0.001) / 1.4, -1, 1);
  state.lastThrottle = 1;
}

function parkPoint() {
  const f = forwardFromYaw(bikeState.yaw);
  const r = rightFromForward(f.x, f.y, f.z);
  return {
    x: bike.root.position.x + r.x * 3.7,
    z: bike.root.position.z + r.z * 3.7,
    yaw: bikeState.yaw,
  };
}

function carArrived(park) {
  const dist = Math.hypot(car.root.position.x - park.x, car.root.position.z - park.z);
  const yawErr = Math.atan2(Math.sin(park.yaw - carState.yaw), Math.cos(park.yaw - carState.yaw));
  return dist < 0.85 && Math.abs(yawErr) < 0.28 && Math.abs(carState.speed) < 1.4;
}

function driveCarSeek(dt, park) {
  carState.onSpline = false;
  const dist = Math.hypot(car.root.position.x - park.x, car.root.position.z - park.z);
  const yawErr = Math.atan2(Math.sin(park.yaw - carState.yaw), Math.cos(park.yaw - carState.yaw));
  if (dist < 2.4) {
    const k = 1 - Math.exp(-dt * 3.2);
    car.root.position.x += (park.x - car.root.position.x) * k;
    car.root.position.z += (park.z - car.root.position.z) * k;
    carState.yaw += yawErr * (1 - Math.exp(-dt * 4));
    carState.speed = damp(carState.speed, 0, dt, 4);
    car.root.rotation.set(0, carState.yaw, 0);
    state.lastSteer = clamp(yawErr * 2, -1, 1);
    state.lastThrottle = 0;
    stick(car.root, dt);
    return;
  }
  const sk = seekSteer(car.root.position.x, car.root.position.z, carState.yaw, park.x, park.z);
  let steer = sk.steer;
  if (dist < 9) steer = steer * 0.45 + clamp(yawErr / 0.7, -1, 1) * 0.55;
  applyManual(carState, car.root, dt, dist < 7 ? Math.min(sk.throttle, 0.5) : 1, steer, {
    accel: 24,
    maxSpeed: 30,
    drag: 0.28,
    turnRate: 1.9,
    minSpeed: 0,
  });
  stick(car.root, dt);
}

function holdCar(dt) {
  carState.speed = damp(carState.speed, 0, dt, 5);
  car.root.rotation.set(0, carState.yaw, 0);
  stick(car.root, dt);
  state.lastSteer = 0;
  state.lastThrottle = 0;
}

function driveCarManual(dt, input) {
  carState.onSpline = false;
  applyManual(carState, car.root, dt, input.throttle, input.steer, {
    accel: input.handbrake ? 8 : 20,
    maxSpeed: 42,
    drag: input.handbrake ? 1.7 : 0.18,
    turnRate: input.handbrake ? 2.7 : 1.45,
    minSpeed: -8,
  });
  stick(car.root, dt);
}

function doorWorldPoint() {
  const p = car.doorMarker.getWorldPosition(new THREE.Vector3());
  p.y = groundY(p.x, p.z);
  return p;
}

function bikeSidePoint() {
  const f = forwardFromYaw(bikeState.yaw);
  const r = rightFromForward(f.x, f.y, f.z);
  const p = new THREE.Vector3(bike.root.position.x + r.x * 0.9, 0, bike.root.position.z + r.z * 0.9);
  p.y = groundY(p.x, p.z);
  return p;
}

function faceFlat(from, to) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  if (dx * dx + dz * dz > 1e-4) pelican.root.rotation.set(0, yawToFace(dx, dz), 0);
}

function beginSequence(steps, done) {
  state.seqSteps = steps;
  state.seqIndex = 0;
  state.seqT = 0;
  state.stepFlags = {};
  state.onSeqDone = done;
  state.camLock = true;
}

function updateSequence(dt) {
  const step = state.seqSteps[state.seqIndex];
  state.seqT += dt;
  const k = Math.min(1, state.seqT / step.dur);
  playStep(step.name, k, dt);
  if (state.seqT >= step.dur) {
    state.seqIndex += 1;
    state.seqT = 0;
    state.stepFlags = {};
    if (state.seqIndex >= state.seqSteps.length) {
      const done = state.onSeqDone;
      state.seqSteps = null;
      state.onSeqDone = null;
      done();
    }
  }
}

function playStep(name, k, dt) {
  const flags = state.stepFlags;
  const ek = ease(k);
  if (name === "dismount") {
    setDoor(false);
    if (!flags.ready) {
      flags.ready = true;
      scene.attach(pelican.root);
      flags.from = pelican.root.position.clone();
      flags.to = bikeSidePoint();
    }
    pelican.root.position.lerpVectors(flags.from, flags.to, ek);
    faceFlat(flags.from, flags.to);
    pelican.setPose(k < 0.3 ? "ride" : "stand");
  } else if (name === "walk") {
    setDoor(k > 0.55);
    if (!flags.ready) {
      flags.ready = true;
      flags.from = pelican.root.position.clone();
    }
    const target = doorWorldPoint();
    pelican.root.position.lerpVectors(flags.from, target, ek);
    faceFlat(flags.from, target);
    pelican.setPose("walk");
  } else if (name === "open") {
    setDoor(true);
    pelican.setPose(pelican.root.parent === car.seat ? "drive" : "stand");
  } else if (name === "enter") {
    setDoor(true);
    if (!flags.ready) {
      flags.ready = true;
      car.seat.attach(pelican.root);
      flags.from = pelican.root.position.clone();
      flags.fromQ = pelican.root.quaternion.clone();
    }
    pelican.root.position.lerpVectors(flags.from, tmp.set(0, 0, 0), ek);
    pelican.root.position.y += Math.sin(ek * Math.PI) * 0.28;
    pelican.root.quaternion.slerpQuaternions(flags.fromQ, identityQ, ek);
    pelican.setPose("drive");
  } else if (name === "close") {
    setDoor(false);
    pelican.setPose(state.mode === "toBike" ? "ride" : "drive");
  } else if (name === "launch") {
    setDoor(false);
    state.carMayDrive = true;
    pelican.setPose("drive");
  } else if (name === "exit") {
    setDoor(true);
    if (!flags.ready) {
      flags.ready = true;
      scene.attach(pelican.root);
      flags.from = pelican.root.position.clone();
      flags.to = doorWorldPoint();
    }
    pelican.root.position.lerpVectors(flags.from, flags.to, ek);
    faceFlat(flags.from, flags.to);
    pelican.setPose(k < 0.25 ? "drive" : "stand");
  } else if (name === "walkBike") {
    setDoor(true);
    if (!flags.ready) {
      flags.ready = true;
      flags.from = pelican.root.position.clone();
    }
    const target = bikeSidePoint();
    pelican.root.position.lerpVectors(flags.from, target, ek);
    faceFlat(flags.from, target);
    pelican.setPose("walk");
  } else if (name === "mount") {
    setDoor(false);
    if (!flags.ready) {
      flags.ready = true;
      bike.seat.attach(pelican.root);
      flags.from = pelican.root.position.clone();
      flags.fromQ = pelican.root.quaternion.clone();
    }
    pelican.root.position.lerpVectors(flags.from, tmp.set(0, 0, 0), ek);
    pelican.root.position.y += Math.sin(ek * Math.PI) * 0.2;
    pelican.root.quaternion.slerpQuaternions(flags.fromQ, identityQ, ek);
    pelican.setPose(k > 0.45 ? "ride" : "stand");
  }
  pelican.update(dt, name === "walk" || name === "walkBike" ? 3 : 0);
}

function setDoor(open) {
  doorTarget = open ? -1.15 : 0;
}

function updateDoor(dt) {
  car.door.rotation.y = damp(car.door.rotation.y, doorTarget, dt, 7);
}

function finishToCar() {
  state.mode = "car";
  state.carDrive = "auto";
  state.carMayDrive = false;
  carState.onSpline = false;
  state.cam = "follow";
  state.camLock = false;
  say(LINES.incar);
}

function finishToBike() {
  state.mode = "bike";
  state.bikeDrive = "path";
  state.trick = "cruise";
  state.cam = "follow";
  state.camLock = false;
  const near = nearestOnCurve(world.curve, bike.root.position.x, bike.root.position.z);
  bikeState.u = near.u;
  bikeState.onSpline = true;
  bikeState.speed = 6;
  say(LINES.bikeback);
}

function snapCar(park) {
  car.root.position.x = park.x;
  car.root.position.z = park.z;
  carState.yaw = park.yaw;
  carState.speed = 0;
  car.root.rotation.set(0, park.yaw, 0);
  stick(car.root, 1);
}

function noseDirection(object, target) {
  object.updateMatrixWorld(true);
  object.getWorldDirection(target);
  return target.negate();
}

function subjectRoot() {
  if (state.mode === "toCar" && !state.carMayDrive) return pelican.root;
  if (state.mode === "toBike") return pelican.root;
  if (state.mode === "car" || state.mode === "catchBike" || state.carMayDrive) return car.root;
  return bike.root;
}

function updateHeli(dt) {
  const subject = subjectRoot();
  noseDirection(subject, fwd);
  tmp.copy(subject.position).addScaledVector(fwd, -12);
  tmp.y += 8;
  tmp.addScaledVector(right.set(1, 0, 0), -2.5);
  heli.root.position.lerp(tmp, 1 - Math.exp(-dt * 1.2));
  heli.root.quaternion.slerp(subject.quaternion, 1 - Math.exp(-dt * 2));
  heli.update(dt);
  heli.root.visible = state.cam !== "aerial" && state.cam !== "interior" && state.cam !== "hood";
  heli.lamp.intensity = state.weather === "storm" ? 70 : 22;
}

function updateWheels(dt) {
  const spin = carState.speed * dt / car.wheelR;
  car.wheels.forEach((w) => {
    w.rotation.x -= spin;
  });
  car.mounts.forEach((m) => {
    if (m.steered) m.mount.rotation.y = damp(m.mount.rotation.y, state.lastSteer * 0.34, dt, 8);
  });
  car.steerWheel.rotation.z = damp(car.steerWheel.rotation.z, -state.lastSteer * 1.5, dt, 10);
  const rolling = state.mode === "car" || state.mode === "catchBike" || state.carMayDrive;
  car.chassis.rotation.z = damp(car.chassis.rotation.z, rolling ? state.lastSteer * 0.07 : 0, dt, 6);
  const braking = state.lastThrottle < -0.15 && carState.speed > 1;
  car.brakeMat.emissiveIntensity = braking || state.horn > 0 ? 2.6 : 0.45;
  car.lampMat.emissiveIntensity = 2.3 + (state.horn > 0 ? 2.5 : 0);
  if (state.horn > 0) state.horn -= dt;
}

function directorMode() {
  if (!state.camLock) return null;
  if (state.mode === "summon" || state.mode === "catchBike") return "aerial";
  if (!state.seqSteps) return null;
  const step = state.seqSteps[state.seqIndex];
  if (!step) return null;
  if (step.name === "launch") return "follow";
  return "side";
}

function updateCamera(dt) {
  const mode = directorMode() || state.cam;
  const subject = subjectRoot();
  subject.updateMatrixWorld(true);
  let fov = 46;
  const speed = Math.abs(state.mode === "car" || state.carMayDrive ? carState.speed : bikeState.speed);

  if (mode === "interior" || mode === "passenger" || mode === "hood") {
    const root = mode === "hood" && (state.mode === "bike" || state.mode === "summon") ? bike.root : car.root;
    root.updateMatrixWorld(true);
    if (mode === "interior") {
      // Cabin center, just under the roof and inside the windshield.
      // The old seat-height point sat inside the pelican's head.
      root.localToWorld(camDesired.set(-0.05, 1.84, -0.22));
      camera.position.copy(camDesired);
      camera.quaternion.copy(root.quaternion);
      camera.rotateX(-0.22 + state.lookPitch);
      camera.rotateY(state.lookYaw);
      fov = 68;
    } else if (mode === "passenger") {
      root.localToWorld(camDesired.set(0.5, 1.58, 0.55));
      car.seat.localToWorld(camLook.set(0, 0.62, -0.15));
      camera.position.copy(camDesired);
      camera.up.set(0, 1, 0);
      camera.lookAt(camLook);
      camera.rotateY(state.lookYaw);
      camera.rotateX(state.lookPitch);
      fov = 58;
    } else {
      const local = root === bike.root ? tmp.set(0, 1.2, -1.05) : tmp.set(0, 0.95, -2.35);
      root.localToWorld(camDesired.copy(local));
      camera.position.copy(camDesired);
      camera.quaternion.copy(root.quaternion);
      camera.rotateX(-0.12 + state.lookPitch);
      camera.rotateY(state.lookYaw);
      fov = 74;
    }
  } else {
    noseDirection(subject, fwd);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    const flat = tmp2.set(fwd.x, 0, fwd.z);
    if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
    flat.normalize();
    right.crossVectors(flat, up).normalize();
    const presets = {
      follow: { az: 0.18, polar: 0.4, dist: 8.4, fov: 44 },
      side: { az: 1.28, polar: 0.26, dist: 6.6, fov: 40 },
      aerial: { az: 0.45, polar: 1.02, dist: 24, fov: 42 },
      free: { az: state.az, polar: state.polar, dist: state.dist, fov: 48 },
    };
    const preset = presets[mode] || presets.follow;
    let az = mode === "free" ? state.az : preset.az + state.azUser;
    let polar = mode === "free" ? state.polar : preset.polar + state.polarUser;
    let dist = mode === "free" ? state.dist : preset.dist + state.distUser;
    if (state.intro > 0 && !state.userAimed && state.mode === "bike") {
      const k = state.intro / 6;
      dist = preset.dist + k * 18;
      polar = preset.polar + k * 0.5;
      az += Math.sin(clock.elapsedTime * 0.28) * 0.55 * k;
    }
    polar = clamp(polar, 0.08, 1.18);
    dist = clamp(dist, 2.4, 52);
    const horiz = Math.cos(polar) * dist;
    const lookY = mode === "side" ? 1.05 : 1.15;
    if ((state.mode === "summon" || state.mode === "catchBike") && mode === "aerial") {
      camLook.copy(bike.root.position).add(car.root.position).multiplyScalar(0.5);
    } else {
      camLook.copy(subject.position);
    }
    camLook.y += lookY;
    if (mode === "free") {
      camDesired.set(Math.sin(az) * horiz, Math.sin(polar) * dist, Math.cos(az) * horiz).add(camLook);
    } else {
      camDesired.copy(camLook);
      camDesired.addScaledVector(right, Math.sin(az) * horiz);
      camDesired.addScaledVector(up, Math.sin(polar) * dist);
      camDesired.addScaledVector(flat, -Math.cos(az) * horiz);
    }
    const gy = groundY(camDesired.x, camDesired.z);
    if (camDesired.y < gy + 0.6) camDesired.y = gy + 0.6;
    const blend = 1 - Math.exp(-dt * (mode === "free" ? 6 : 4));
    camera.position.lerp(camDesired, blend);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
    fov = preset.fov + Math.min(8, speed * 0.22);
  }
  camera.fov = damp(camera.fov, fov, dt, 4);
  camera.updateProjectionMatrix();
}

function activeSpeed() {
  if (state.mode === "car" || state.mode === "catchBike" || state.carMayDrive) return carState.speed;
  return bikeState.speed;
}

function syncUi() {
  const status = $("status");
  const trickName = {
    cruise: state.bikeDrive === "manual" ? "自由骑行" : "沿路巡航",
    sprint: "冲刺",
    wheelie: "翘头",
    jump: "跳跃",
    drift: "漂移",
    brake: "急刹",
    spin: "转体",
  }[state.trick];
  const modeName = {
    bike: "单车",
    summon: "接应",
    toCar: "上车",
    car: "驾车",
    catchBike: "折返",
    toBike: "回单车",
  }[state.mode];
  const driveName = state.mode === "car" || state.mode === "catchBike" || state.mode === "toBike"
    ? (state.carDrive === "auto" ? "自动驾驶" : "手动驾驶")
    : trickName;
  status.textContent = `${modeName} · ${driveName} · ${camNames[state.cam]}`;
  status.dataset.mode = state.mode;
  status.dataset.cam = state.cam;
  status.dataset.cardrive = state.carDrive;
  status.dataset.bikedrive = state.bikeDrive;
  status.dataset.trick = state.trick;
  $("speed").textContent = String(Math.round(Math.abs(activeSpeed()) * 3.6));
  $("gear").textContent = state.mode === "car" ? (state.carDrive === "auto" ? "AUTO" : "MANUAL") : "BIKE";
  const cta = $("cta");
  const returning = state.mode === "car" || state.mode === "catchBike" || state.mode === "toBike";
  cta.textContent = returning ? "停车回到单车" : "下车驾车";
  cta.disabled = ["summon", "toCar", "catchBike", "toBike"].includes(state.mode);
  document.querySelectorAll("[data-cam]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.cam === state.cam);
  });
  document.querySelectorAll("[data-trick]").forEach((btn) => {
    const on = btn.dataset.bike === "manual"
      ? state.bikeDrive === "manual" && state.trick === "cruise"
      : btn.dataset.bike === "path"
        ? state.bikeDrive === "path" && state.trick === "cruise"
        : state.trick === btn.dataset.trick && state.mode === "bike";
    btn.classList.toggle("active", on);
  });
  document.querySelectorAll("[data-car]").forEach((btn) => {
    btn.classList.toggle("active", state.carDrive === btn.dataset.car && (state.mode === "car" || state.mode === "catchBike"));
  });
  document.querySelectorAll("[data-weather]").forEach((btn) => {
    btn.classList.toggle("active", state.weather === btn.dataset.weather);
  });
  $("slow").classList.toggle("active", state.slow);
  $("mute").textContent = state.muted ? "声音关" : "声音开";
  const g = $("map").getContext("2d");
  const w = 180;
  const h = 180;
  g.clearRect(0, 0, w, h);
  g.fillStyle = "rgba(8,10,14,0.45)";
  g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(232,194,122,0.85)";
  g.lineWidth = 2;
  g.beginPath();
  world.mapPoints.forEach((p, i) => {
    const sx = w / 2 + p.x * 0.72;
    const sy = h / 2 + p.z * 0.72;
    if (i === 0) g.moveTo(sx, sy);
    else g.lineTo(sx, sy);
  });
  g.closePath();
  g.stroke();
  const drawDot = (x, z, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(w / 2 + x * 0.72, h / 2 + z * 0.72, 4, 0, Math.PI * 2);
    g.fill();
  };
  drawDot(bike.root.position.x, bike.root.position.z, "#f3e6c4");
  drawDot(car.root.position.x, car.root.position.z, "#e23b4a");
}

function ensureAudio() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    osc.type = "sawtooth";
    osc.frequency.value = 48;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    const pad = audioCtx.createOscillator();
    const padGain = audioCtx.createGain();
    pad.type = "sine";
    pad.frequency.value = 92;
    padGain.gain.value = 0.0;
    pad.connect(padGain);
    padGain.connect(audioCtx.destination);
    pad.start();
    engine = { osc, gain, filter, padGain };
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return engine;
}

function updateAudio() {
  if (!engine) return;
  const audible = !state.muted;
  const spd = Math.abs(activeSpeed());
  const inCar = state.mode === "car" || state.mode === "catchBike" || state.carMayDrive;
  engine.osc.frequency.value = (inCar ? 52 : 28) + spd * 3.2;
  engine.gain.gain.value = audible ? Math.min(0.04, (inCar ? 0.012 : 0.006) + spd * 0.0011) : 0;
  engine.padGain.gain.value = audible ? 0.012 : 0;
}

function honk() {
  const node = ensureAudio();
  if (!node || state.muted) {
    state.horn = 0.35;
    return;
  }
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  const inCar = state.mode !== "bike" && state.mode !== "summon";
  osc.type = inCar ? "square" : "triangle";
  osc.frequency.value = inCar ? 174 : 880;
  gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.42);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.45);
  state.horn = 0.35;
}

function setCam(name) {
  if ((name === "interior" || name === "passenger") && state.mode !== "car" && !state.carMayDrive) {
    say(LINES.needcar);
    return;
  }
  state.cam = name;
  state.camLock = false;
  state.userAimed = true;
  state.intro = 0;
  state.azUser = 0;
  state.polarUser = 0;
  state.distUser = 0;
  state.lookYaw = 0;
  state.lookPitch = 0;
  if (name === "interior") say(LINES.interior);
}

function setTrick(name) {
  if (state.mode !== "bike") {
    say(LINES.needbike);
    return;
  }
  state.trick = name;
  state.trickT = 0;
  say(LINES[name] || LINES.cruise);
}

function onCta() {
  ensureAudio();
  if (state.mode === "bike") {
    state.mode = "summon";
    state.summonT = 0;
    state.camLock = true;
    say(LINES.summon);
  } else if (state.mode === "car") {
    state.mode = "catchBike";
    state.catchT = 0;
    state.camLock = true;
    say(LINES.back);
  }
}

function setCarDrive(mode) {
  if (state.mode !== "car" && !state.carMayDrive) {
    say("上车之后才能切换驾驶。");
    return;
  }
  if (mode === "manual" && state.carDrive !== "manual") {
    carState.onSpline = false;
    car.root.rotation.set(0, carState.yaw, 0);
  }
  state.carDrive = mode;
  say(mode === "auto" ? LINES.auto : LINES.hand);
}

function setWeather(name) {
  state.weather = name;
  world.setWeather(name);
  say(name === "storm" ? LINES.storm : LINES.gold);
}

function bindUi() {
  $("cta").addEventListener("click", onCta);
  document.querySelectorAll("[data-trick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.bike === "manual") {
        if (state.mode !== "bike") return say(LINES.needbike);
        state.bikeDrive = "manual";
        state.trick = "cruise";
        say(LINES.manual);
        return;
      }
      if (btn.dataset.bike === "path") {
        if (state.mode !== "bike") return say(LINES.needbike);
        if (!bikeState.onSpline) {
          const near = nearestOnCurve(world.curve, bike.root.position.x, bike.root.position.z);
          bikeState.u = near.u;
          bikeState.onSpline = true;
        }
        state.bikeDrive = "path";
        state.trick = "cruise";
        say(LINES.cruise);
        return;
      }
      setTrick(btn.dataset.trick);
    });
  });
  document.querySelectorAll("[data-car]").forEach((btn) => {
    btn.addEventListener("click", () => setCarDrive(btn.dataset.car));
  });
  document.querySelectorAll("[data-cam]").forEach((btn) => {
    btn.addEventListener("click", () => setCam(btn.dataset.cam));
  });
  document.querySelectorAll("[data-weather]").forEach((btn) => {
    btn.addEventListener("click", () => setWeather(btn.dataset.weather));
  });
  $("mute").addEventListener("click", () => {
    state.muted = !state.muted;
    ensureAudio();
  });
  $("slow").addEventListener("click", () => {
    state.slow = !state.slow;
    say(state.slow ? "慢动作。" : "恢复正常速度。");
  });
  $("horn").addEventListener("click", honk);
  $("panelToggle").addEventListener("click", () => {
    $("panel").classList.toggle("open");
  });
  document.querySelectorAll("[data-hold]").forEach((btn) => {
    const name = btn.dataset.hold;
    const press = (event) => {
      event.preventDefault();
      holds.add(name);
    };
    const release = () => holds.delete(name);
    btn.addEventListener("pointerdown", press);
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  });
}

function bindKeys() {
  window.addEventListener("keydown", (event) => {
    keys[event.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
    const map = {
      Digit1: () => setTrick("cruise") || true,
      Digit2: () => document.querySelector('[data-bike="manual"]').click(),
      Digit3: () => setTrick("sprint"),
      Digit4: () => setTrick("wheelie"),
      Digit5: () => setTrick("jump"),
      Digit6: () => setTrick("drift"),
      Digit7: () => setTrick("brake"),
      Digit8: () => setTrick("spin"),
      KeyF: onCta,
      KeyV: () => {
        const order = ["follow", "side", "aerial", "hood", "interior", "passenger", "free"];
        const i = order.indexOf(state.cam);
        setCam(order[(i + 1) % order.length]);
      },
      KeyT: () => setCarDrive(state.carDrive === "auto" ? "manual" : "auto"),
      KeyM: () => {
        state.muted = !state.muted;
        ensureAudio();
      },
      KeyH: () => {
        state.hideUi = !state.hideUi;
        document.body.classList.toggle("clean", state.hideUi);
      },
      KeyB: honk,
    };
    if (map[event.code] && !event.repeat) map[event.code]();
  });
  window.addEventListener("keyup", (event) => {
    keys[event.code] = false;
  });
  window.addEventListener("blur", () => {
    Object.keys(keys).forEach((k) => {
      keys[k] = false;
    });
    holds.clear();
  });
}

function bindPointer() {
  const canvas = renderer.domElement;
  let dragging = false;
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    dragging = true;
    state.userAimed = true;
    state.intro = 0;
    canvas.setPointerCapture(event.pointerId);
    ensureAudio();
  });
  canvas.addEventListener("pointerup", () => {
    dragging = false;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const mode = directorMode() || state.cam;
    if (mode === "interior" || mode === "hood" || mode === "passenger") {
      state.lookYaw = clamp(state.lookYaw - event.movementX * 0.0035, -1.2, 1.2);
      state.lookPitch = clamp(state.lookPitch - event.movementY * 0.003, -0.7, 0.55);
    } else if (mode === "free") {
      state.az -= event.movementX * 0.005;
      state.polar = clamp(state.polar - event.movementY * 0.003, 0.08, 1.18);
    } else {
      state.azUser -= event.movementX * 0.005;
      state.polarUser = clamp(state.polarUser - event.movementY * 0.003, -0.45, 0.7);
    }
  });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const delta = Math.sign(event.deltaY) * 0.7;
    const mode = directorMode() || state.cam;
    if (mode === "free") state.dist = clamp(state.dist + delta, 2.4, 52);
    else state.distUser = clamp(state.distUser + delta, -5, 28);
    state.userAimed = true;
    state.intro = 0;
  }, { passive: false });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
}

function installEnv() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, "#1a6a78");
  grd.addColorStop(0.42, "#f0a06a");
  grd.addColorStop(0.55, "#f3d7b0");
  grd.addColorStop(1, "#163044");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "#fff6dd";
  g.beginPath();
  g.arc(78, 62, 10, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
}

function runSelfTest() {
  const fails = [];
  pelican.setPose("ride");
  for (let i = 0; i < 20; i++) pelican.update(0.1, 8);
  bike.root.updateMatrixWorld(true);
  const head = new THREE.Vector3();
  const tip = new THREE.Vector3();
  pelican.headAnchor.getWorldPosition(head);
  pelican.beakTip.getWorldPosition(tip);
  const beak = tip.sub(head).normalize();
  noseDirection(bike.root, fwd);
  if (beak.dot(fwd) < 0.35) fails.push(`喙朝向 ${beak.dot(fwd).toFixed(2)}`);
  let s = { yaw: 0, speed: 0, x: 0, z: 0 };
  for (let i = 0; i < 30; i++) {
    s = stepManual({
      ...s, throttle: 1, steer: 0, dt: 1 / 60, accel: 20, maxSpeed: 30, drag: 0.1, turnRate: 1, minSpeed: 0,
    });
  }
  if (!(s.z < -0.2)) fails.push("前进方向错误");
  const el = $("selftest");
  if (fails.length) {
    el.hidden = false;
    el.textContent = `自检未通过：${fails.join("，")}`;
  }
}

function update(sim, raw) {
  if (state.intro > 0 && !state.userAimed) state.intro -= raw;
  const input = {
    throttle: (keys.KeyW || keys.ArrowUp || holds.has("throttle") ? 1 : 0) - (keys.KeyS || keys.ArrowDown || holds.has("brake") ? 1 : 0),
    steer: (keys.KeyA || keys.ArrowLeft || holds.has("left") ? 1 : 0) - (keys.KeyD || keys.ArrowRight || holds.has("right") ? 1 : 0),
    handbrake: !!keys.Space || holds.has("handbrake"),
  };

  if (state.mode === "bike") {
    driveBike(sim, input, false);
    if (pelican.root.parent === bike.seat) {
      const pose = state.trick === "jump" || state.trick === "spin"
        ? "air"
        : state.trick === "sprint"
          ? "sprint"
          : state.trick === "wheelie"
            ? "wheelie"
            : state.trick === "drift"
              ? "drift"
              : "ride";
      pelican.setPose(pose);
      pelican.update(sim, bikeState.speed);
    }
    holdCar(sim);
    setDoor(false);
  } else if (state.mode === "summon") {
    state.summonT += sim;
    driveBike(sim, input, true);
    const park = parkPoint();
    driveCarSeek(sim, park);
    if (pelican.root.parent === bike.seat) {
      pelican.setPose("ride");
      pelican.update(sim, bikeState.speed);
    }
    if (carArrived(park) || state.summonT > 10) {
      if (!carArrived(park)) snapCar(park);
      state.mode = "toCar";
      state.carMayDrive = false;
      beginSequence(TO_CAR, finishToCar);
    }
  } else if (state.mode === "toCar") {
    driveBike(sim, input, true);
    if (state.carMayDrive) driveCarAuto(sim);
    else holdCar(sim);
    updateSequence(sim);
  } else if (state.mode === "car") {
    driveBike(sim, input, true);
    if (state.carDrive === "auto") driveCarAuto(sim);
    else driveCarManual(sim, input);
    if (pelican.root.parent === car.seat) {
      pelican.setPose("drive");
      pelican.update(sim, carState.speed);
    }
    setDoor(false);
  } else if (state.mode === "catchBike") {
    state.catchT += sim;
    driveBike(sim, input, true);
    const park = parkPoint();
    driveCarSeek(sim, park);
    if (pelican.root.parent === car.seat) {
      pelican.setPose("drive");
      pelican.update(sim, carState.speed);
    }
    if (carArrived(park) || state.catchT > 10) {
      if (!carArrived(park)) snapCar(park);
      state.mode = "toBike";
      beginSequence(TO_BIKE, finishToBike);
    }
  } else if (state.mode === "toBike") {
    driveBike(sim, input, true);
    holdCar(sim);
    updateSequence(sim);
  }

  updateDoor(sim);
  updateWheels(sim);
  updateHeli(sim);
  world.sun.position.copy(subjectRoot().position).add(world.sunOffset);
  world.sunTarget.position.copy(subjectRoot().position);
  world.sunTarget.updateMatrixWorld();
  world.update(sim, clock.elapsedTime, camera);
  updateCamera(raw);
  updateAudio();
  syncUi();
  renderer.render(scene, camera);
}

function loop() {
  requestAnimationFrame(loop);
  const raw = Math.min(0.05, clock.getDelta());
  const sim = raw * (state.slow ? 0.32 : 1);
  update(sim, raw);
}

function init() {
  const canvas = $("view");
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.08, 900);
  world = createWorld(scene);
  installEnv();

  pelican = createPelican();
  bike = createBicycle();
  car = createCar();
  heli = createHeli();
  scene.add(bike.root);
  scene.add(car.root);
  scene.add(heli.root);
  bike.seat.add(pelican.root);

  placeOnPath(bike.root, bikeState, 0.02, 0);
  bikeState.speed = 7;
  placeOnPath(car.root, carState, 0.07, 4.2);
  carState.speed = 0;
  carState.onSpline = false;

  clock = new THREE.Clock();
  bindUi();
  bindKeys();
  bindPointer();
  runSelfTest();
  say(LINES.cruise);
  window.__pelican = { state, bikeState, carState, bike, car, pelican, camera, scene };
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  loop();
}

try {
  init();
} catch (error) {
  const el = document.getElementById("selftest");
  if (el) {
    el.hidden = false;
    el.textContent = `画面没有启动：${error.message}`;
  }
  console.error(error);
}
