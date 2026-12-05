import * as THREE from "three";
import {
  clamp,
  forwardFromYaw,
  rightFromForward,
  vehicleBasis,
} from "./frame.js";

const basisX = new THREE.Vector3();
const basisY = new THREE.Vector3();
const basisZ = new THREE.Vector3();
const basisM = new THREE.Matrix4();

/** Point the object's local -Z along (fx, fy, fz). Same basis as vehicleBasis. */
export function applyVehicleBasis(object, fx, fy, fz) {
  const b = vehicleBasis(fx, fy, fz);
  basisX.set(b.right.x, b.right.y, b.right.z);
  basisY.set(b.up.x, b.up.y, b.up.z);
  basisZ.set(b.back.x, b.back.y, b.back.z);
  basisM.makeBasis(basisX, basisY, basisZ);
  object.quaternion.setFromRotationMatrix(basisM);
}

/**
 * Vehicle-relative controls.
 * steer > 0 turns left (yaw increases, +X moves toward -Z).
 * throttle > 0 accelerates along local -Z.
 */
export function stepManual(s) {
  const minSpeed = s.minSpeed ?? -s.maxSpeed * 0.3;
  const response = clamp(1.15 - Math.abs(s.speed) / Math.max(s.maxSpeed, 0.01), 0.45, 1);
  const yaw = s.yaw + s.steer * s.turnRate * response * s.dt;
  let speed = s.speed + s.throttle * s.accel * s.dt;
  speed = clamp(speed, minSpeed, s.maxSpeed);
  speed *= Math.exp(-s.drag * s.dt);
  if (Math.abs(speed) < 0.02) speed = 0;
  const f = forwardFromYaw(yaw);
  return {
    yaw,
    speed,
    x: s.x + f.x * speed * s.dt,
    z: s.z + f.z * speed * s.dt,
    fx: f.x,
    fz: f.z,
  };
}

export function pointAhead(curve, u, meters) {
  const len = Math.max(curve.getLength(), 0.001);
  let nu = u + meters / len;
  nu = ((nu % 1) + 1) % 1;
  const p = curve.getPointAt(nu);
  const t = curve.getTangentAt(nu);
  return {
    u: nu,
    x: p.x,
    y: p.y,
    z: p.z,
    tangent: { x: t.x, y: t.y, z: t.z },
  };
}

export function stepPath(curve, u, speed, dt) {
  return pointAhead(curve, u, speed * dt);
}

export function nearestOnCurve(curve, x, z, divisions = 120) {
  let bestU = 0;
  let bestD = Infinity;
  let best = null;
  for (let i = 0; i <= divisions; i++) {
    const u = i / divisions;
    const p = curve.getPointAt(u);
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      bestU = u;
      best = p;
    }
  }
  for (let i = -6; i <= 6; i++) {
    const u = ((bestU + i * 0.0015) % 1 + 1) % 1;
    const p = curve.getPointAt(u);
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      bestU = u;
      best = p;
    }
  }
  return { u: bestU, x: best.x, y: best.y, z: best.z, dist: Math.sqrt(bestD) };
}

/** signed > 0 means the target is to the right. steer > 0 commands a left turn. */
export function seekSteer(x, z, yaw, tx, tz) {
  const fwd = forwardFromYaw(yaw);
  const right = rightFromForward(fwd.x, fwd.y, fwd.z);
  const dx = tx - x;
  const dz = tz - z;
  const dist = Math.hypot(dx, dz);
  const side = dx * right.x + dz * right.z;
  const ahead = dx * fwd.x + dz * fwd.z;
  const signed = Math.atan2(side, ahead);
  const steer = clamp(-signed / 0.5, -1, 1);
  const facing = ahead / (dist || 1);
  let throttle = clamp(dist / 6, 0.2, 1) * clamp(facing, 0.3, 1);
  if (facing < 0.15) throttle = -0.55;
  if (dist < 0.7) throttle = 0;
  return { steer, throttle, dist, signed };
}
