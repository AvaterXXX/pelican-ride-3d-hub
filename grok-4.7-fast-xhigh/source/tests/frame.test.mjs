import assert from "node:assert/strict";
import {
  forwardFromYaw,
  rightFromForward,
  vehicleBasis,
  yawOfDirection,
  yawToFace,
} from "../js/frame.js";

function close(a, b, eps = 1e-6) {
  assert.ok(Math.abs(a - b) < eps, `${a} !== ${b}`);
}

const cases = [
  { dir: [0, -1], yaw: 0 },
  { dir: [1, 0], yaw: -Math.PI / 2 },
  { dir: [0, 1], yaw: Math.PI },
  { dir: [-1, 0], yaw: Math.PI / 2 },
];

for (const c of cases) {
  const yaw = yawToFace(c.dir[0], c.dir[1]);
  close(Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)), 0, 1e-6);
  const f = forwardFromYaw(yaw);
  close(f.x, c.dir[0], 1e-6);
  close(f.z, c.dir[1], 1e-6);
  const r = rightFromForward(f.x, f.y, f.z);
  close(r.x, -f.z, 1e-6);
  close(r.z, f.x, 1e-6);
}

const flat = vehicleBasis(0, 0, -1);
close(flat.right.x, 1);
close(flat.right.z, 0);
close(flat.up.y, 1);
close(flat.back.z, 1);
close(flat.forward.z, -1);

const east = vehicleBasis(1, 0, 0);
close(east.right.z, 1);
close(east.back.x, -1);
close(east.up.y, 1);

function triple(b) {
  const cx = b.up.y * b.back.z - b.up.z * b.back.y;
  const cy = b.up.z * b.back.x - b.up.x * b.back.z;
  const cz = b.up.x * b.back.y - b.up.y * b.back.x;
  return b.right.x * cx + b.right.y * cy + b.right.z * cz;
}

for (const dir of [
  [0, 0, -1],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
  [0.3, 0.4, -0.8],
  [-0.2, 0.5, 0.4],
]) {
  const b = vehicleBasis(dir[0], dir[1], dir[2]);
  close(triple(b), 1, 1e-5);
  const dot = b.forward.x * b.back.x + b.forward.y * b.back.y + b.forward.z * b.back.z;
  close(dot, -1, 1e-5);
}

close(yawOfDirection(0, 0.2, -1), 0, 1e-6);
close(yawOfDirection(1, 0.4, 0), -Math.PI / 2, 1e-6);

console.log("frame ok");
