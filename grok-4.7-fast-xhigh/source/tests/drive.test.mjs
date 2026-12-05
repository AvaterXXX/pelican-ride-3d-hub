import assert from "node:assert/strict";
import * as THREE from "three";
import { forwardFromYaw } from "../js/frame.js";
import {
  applyVehicleBasis,
  pointAhead,
  seekSteer,
  stepManual,
  stepPath,
} from "../js/drive.js";

function forwardOf(object) {
  const d = new THREE.Vector3();
  object.updateMatrixWorld(true);
  // Object3D.getWorldDirection is local +Z. The vehicle nose is local -Z.
  object.getWorldDirection(d);
  return d.negate();
}

const cfg = {
  accel: 20,
  maxSpeed: 30,
  drag: 0.15,
  turnRate: 1.7,
  minSpeed: 0,
};

{
  let s = { yaw: 0, speed: 0, x: 0, z: 0 };
  for (let i = 0; i < 60; i++) {
    s = stepManual({ ...s, ...cfg, throttle: 1, steer: 0, dt: 1 / 60 });
  }
  assert.ok(s.z < -1, `W should move toward -Z, z=${s.z}`);
  assert.ok(Math.abs(s.x) < 0.05, `W should not slide sideways, x=${s.x}`);
  const f = forwardFromYaw(s.yaw);
  assert.ok(Math.abs(s.fx - f.x) < 1e-6 && Math.abs(s.fz - f.z) < 1e-6);
}

{
  let s = { yaw: 0, speed: 8, x: 0, z: 0 };
  for (let i = 0; i < 90; i++) {
    s = stepManual({ ...s, ...cfg, throttle: 1, steer: 1, dt: 1 / 60 });
  }
  assert.ok(s.x < -0.4, `steer +1 (left) should move toward -X, x=${s.x}`);
  assert.ok(s.yaw > 0.2, `left steer should increase yaw, yaw=${s.yaw}`);
}

{
  let s = { yaw: 0, speed: 8, x: 0, z: 0 };
  for (let i = 0; i < 90; i++) {
    s = stepManual({ ...s, ...cfg, throttle: 1, steer: -1, dt: 1 / 60 });
  }
  assert.ok(s.x > 0.4, `steer -1 (right) should move toward +X, x=${s.x}`);
}

{
  const ahead = seekSteer(0, 0, 0, 0, -10);
  assert.ok(Math.abs(ahead.steer) < 0.05, `target ahead steer ${ahead.steer}`);
  const right = seekSteer(0, 0, 0, 6, -10);
  assert.ok(right.signed > 0 && right.steer < 0, `target on the right should steer right (${right.steer})`);
  const left = seekSteer(0, 0, 0, -6, -10);
  assert.ok(left.signed < 0 && left.steer > 0, `target on the left should steer left (${left.steer})`);
}

{
  let s = { yaw: 0, speed: 0, x: 0, z: 0 };
  const tx = 8;
  const tz = -4;
  for (let i = 0; i < 300; i++) {
    const sk = seekSteer(s.x, s.z, s.yaw, tx, tz);
    s = stepManual({ ...s, ...cfg, throttle: sk.dist < 1.2 ? 0 : sk.throttle, steer: sk.steer, dt: 1 / 60, drag: 0.8 });
  }
  const dist = Math.hypot(s.x - tx, s.z - tz);
  assert.ok(dist < 2.5, `seek should arrive, dist=${dist} pos=${s.x},${s.z}`);
}

{
  const obj = new THREE.Object3D();
  for (const dir of [
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
    [-0.6, 0.2, -0.5],
  ]) {
    applyVehicleBasis(obj, dir[0], dir[1], dir[2]);
    const d = forwardOf(obj);
    const len = Math.hypot(dir[0], dir[1], dir[2]);
    const dot = (d.x * dir[0] + d.y * dir[1] + d.z * dir[2]) / len;
    assert.ok(dot > 0.999, `basis forward dot ${dot} for ${dir}`);
  }
}

{
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -20),
      new THREE.Vector3(10, 1, -40),
      new THREE.Vector3(30, 0, -30),
      new THREE.Vector3(20, 0, 0),
    ],
    true,
    "catmullrom",
    0.2,
  );
  let u = 0.05;
  const start = pointAhead(curve, u, 0);
  let last = start;
  let moved = 0;
  for (let i = 0; i < 180; i++) {
    const s = stepPath(curve, u, 12, 1 / 60);
    moved += Math.hypot(s.x - last.x, s.z - last.z);
    u = s.u;
    last = s;
    const obj = new THREE.Object3D();
    applyVehicleBasis(obj, s.tangent.x, s.tangent.y, s.tangent.z);
    const d = forwardOf(obj);
    const tlen = Math.hypot(s.tangent.x, s.tangent.y, s.tangent.z);
    const dot = (d.x * s.tangent.x + d.y * s.tangent.y + d.z * s.tangent.z) / tlen;
    assert.ok(dot > 0.999, `path facing dot ${dot}`);
  }
  assert.ok(moved > 5, `path should move, moved=${moved}`);
}

console.log("drive ok");
