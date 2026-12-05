import assert from "node:assert/strict";
import * as THREE from "three";
import { createBicycle, createPelican } from "../js/actors.js";
import { applyVehicleBasis } from "../js/drive.js";

const bike = createBicycle();
const pelican = createPelican();
bike.seat.add(pelican.root);
pelican.setPose("ride");
for (let i = 0; i < 40; i++) pelican.update(0.1, 8);
applyVehicleBasis(bike.root, 0, 0, -1);
bike.root.updateMatrixWorld(true);

const head = new THREE.Vector3();
const tip = new THREE.Vector3();
pelican.headAnchor.getWorldPosition(head);
pelican.beakTip.getWorldPosition(tip);
const beakDir = tip.sub(head).normalize();
const fwd = new THREE.Vector3();
bike.root.getWorldDirection(fwd).negate();
const dot = beakDir.dot(fwd);
assert.ok(dot > 0.35, `beak should face bike forward, dot=${dot.toFixed(3)} beak=${beakDir.toArray()} fwd=${fwd.toArray()}`);

const obj = new THREE.Object3D();
obj.rotation.y = 0;
obj.updateMatrixWorld(true);
const d = new THREE.Vector3();
obj.getWorldDirection(d).negate();
assert.ok(d.z < -0.99, `yaw 0 nose should be -Z, got ${d.toArray()}`);

console.log("mount ok");
