// 路上的其他车辆（双向车流），会避让前车与鹈鹕
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { damp, mulberry32 } from './util.js';
import { roadX, roadDX, roadY, roadHeading, arcScale, LANE_IN, LANE_OUT } from './road.js';

function buildTrafficCar(color, van) {
  const g = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.4, envMapIntensity: 1 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x0c1016, metalness: 0.8, roughness: 0.15, envMapIntensity: 1.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.8 });
  const head = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 6 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xc0101a, emissive: 0xff1408, emissiveIntensity: 4 });
  const L = van ? 5.0 : 4.3, W = van ? 1.95 : 1.78, H = van ? 1.5 : 0.62;
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, H, L, 3, 0.12), paint);
  body.position.y = 0.3 + H / 2;
  body.castShadow = true;
  g.add(body);
  if (van) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.45, 0.06), glass);
    win.position.set(0, 1.35, -L / 2 - 0.01);
    g.add(win);
  } else {
    const cab = new THREE.Mesh(new RoundedBoxGeometry(W * 0.86, 0.5, L * 0.5, 3, 0.14), glass);
    cab.position.set(0, 0.3 + H + 0.2, 0.2);
    cab.castShadow = true;
    g.add(cab);
  }
  const wheels = [];
  const wg = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14).rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const w = new THREE.Mesh(wg, dark);
      w.position.set(sx * (W / 2 - 0.1), 0.33, sz * L * 0.32);
      w.castShadow = true;
      g.add(w);
      wheels.push(w);
    }
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.04), head);
    hl.position.set(sx * W * 0.33, 0.62, -L / 2 - 0.01);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.04), tail);
    tl.position.set(sx * W * 0.33, 0.66, L / 2 + 0.01);
    g.add(hl, tl);
  }
  g.userData.wheels = wheels;
  return g;
}

export class Traffic {
  constructor(scene, count = 8) {
    this.cars = [];
    const colors = [0x2b4a7a, 0xd9d4c8, 0x1f1f24, 0x7a8b99, 0x8a3b2a, 0x3f6b4f, 0xc9a23a, 0x5a3f6b];
    for (let i = 0; i < count; i++) {
      const van = i % 4 === 3;
      const root = buildTrafficCar(colors[i % colors.length], van);
      scene.add(root);
      this.cars.push({ root, z: 0, d: 0, v: 18, dir: 1, targetD: 0, half: van ? 2.5 : 2.15, wid: van ? 0.98 : 0.9, rnd: mulberry32(100 + i * 17), wheels: root.userData.wheels });
    }
  }

  reset(zFocus, far = false) {
    for (const c of this.cars) this._respawn(c, zFocus, true, far);
  }

  _respawn(c, zFocus, initial, far) {
    const r = c.rnd;
    c.dir = r() < 0.55 ? 1 : -1;
    const lane = r() < 0.5 ? LANE_IN : LANE_OUT;
    c.d = c.targetD = c.dir > 0 ? lane : -lane;
    c.v = c.dir > 0 ? 15 + r() * 9 : 17 + r() * 9;
    const ahead = r() < 0.6;
    const dist = far ? 240 + r() * 380 : initial ? 130 + r() * 470 : 520 + r() * 170;
    c.z = zFocus + (ahead ? -dist : dist);
  }

  update(dt, zFocus, obstacles) {
    for (const c of this.cars) {
      if (c.dir > 0) {
        let blocked = null, gap = 1e9;
        for (const o of obstacles) {
          if (o === c || o.dir !== 1) continue;
          if (Math.abs(o.d - c.d) < 2.0) {
            const g = c.z - o.z;
            if (g > 0 && g < gap) {
              gap = g;
              blocked = o;
            }
          }
        }
        if (blocked && gap < 18 + c.v * 2.2) {
          const other = Math.abs(c.targetD - LANE_IN) < 0.5 ? LANE_OUT : LANE_IN;
          let free = true;
          for (const o of obstacles) {
            if (o === c || o.dir !== 1) continue;
            if (Math.abs(o.d - other) < 2.0 && Math.abs(o.z - c.z) < 28) {
              free = false;
              break;
            }
          }
          if (free && Math.abs(c.targetD - c.d) < 0.3) c.targetD = other;
          else if (!free) c.v = damp(c.v, Math.max(4, blocked.v - 1), 2.5, dt);
        }
      }
      c.d = damp(c.d, c.targetD, 1.1, dt);
      c.z -= (c.dir * c.v * dt) / arcScale(c.z);
      const rel = c.z - zFocus;
      if (rel > 720 || rel < -720) this._respawn(c, zFocus, false, false);
      const dx = roadDX(c.z), inv = 1 / Math.sqrt(1 + dx * dx), h = roadHeading(c.z);
      c.root.position.set(roadX(c.z) + c.d * inv, roadY(c.z), c.z + c.d * dx * inv);
      c.root.rotation.y = c.dir > 0 ? -h : -h + Math.PI;
      for (const w of c.wheels) w.rotation.x -= (c.v * dt) / 0.33;
    }
  }
}
