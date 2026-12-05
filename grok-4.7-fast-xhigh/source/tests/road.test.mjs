import assert from "node:assert/strict";
import * as THREE from "three";
import { buildRoad, createGroundGeometry } from "../js/world.js";

function triNormal(geo, tri) {
  const p = geo.attributes.position;
  const idx = geo.index.array;
  const a = new THREE.Vector3().fromBufferAttribute(p, idx[tri * 3]);
  const b = new THREE.Vector3().fromBufferAttribute(p, idx[tri * 3 + 1]);
  const c = new THREE.Vector3().fromBufferAttribute(p, idx[tri * 3 + 2]);
  return b.clone().sub(a).cross(c.clone().sub(a)).normalize();
}

const curve = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -10),
    new THREE.Vector3(0, 0, -20),
    new THREE.Vector3(0, 0, -30),
    new THREE.Vector3(0, 0, -40),
  ],
  false,
);
const road = buildRoad(curve, { samples: 16, half: 3, closed: false });
const n = triNormal(road.top, 0);
assert.ok(n.y > 0.8, `road should face up, ny=${n.y}`);

const sn = triNormal(road.skirt, 0);
const p = road.skirt.attributes.position;
const idx = road.skirt.index.array;
const centroid = new THREE.Vector3()
  .fromBufferAttribute(p, idx[0])
  .add(new THREE.Vector3().fromBufferAttribute(p, idx[1]))
  .add(new THREE.Vector3().fromBufferAttribute(p, idx[2]))
  .multiplyScalar(1 / 3);
assert.ok(Math.abs(sn.y) < 0.5, `skirt should be a wall, ny=${sn.y}`);
assert.ok(sn.x * centroid.x > 0, `skirt should face outward, nx=${sn.x} cx=${centroid.x}`);

const ground = createGroundGeometry();
const normals = ground.attributes.normal;
let sum = 0;
for (let i = 0; i < normals.count; i++) sum += normals.getY(i);
assert.ok(sum / normals.count > 0.5, `ground normals should point up, avg=${sum / normals.count}`);

console.log("road ok");
