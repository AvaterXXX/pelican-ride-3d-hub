import * as THREE from 'three';
import { V3 } from './util.js';

/* Procedural road bicycle, ~1.05m wheel radius scaled to rider. */

export class Bicycle {
  constructor() {
    this.group = new THREE.Group();
    const mat = {
      frame: new THREE.MeshStandardMaterial({ color: 0x1b6b8a, roughness: 0.28, metalness: 0.65 }),
      accent: new THREE.MeshStandardMaterial({ color: 0xd94f2b, roughness: 0.35, metalness: 0.45 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.16, metalness: 1.0 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.92, metalness: 0.0 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xb9bfc6, roughness: 0.25, metalness: 0.9 }),
      seat: new THREE.MeshStandardMaterial({ color: 0x18181c, roughness: 0.55, metalness: 0.1 }),
      light: new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffd27a, emissiveIntensity: 2.2, roughness: 0.3 }),
      tail: new THREE.MeshStandardMaterial({ color: 0xff4433, emissive: 0xff2211, emissiveIntensity: 1.8, roughness: 0.4 }),
    };
    this.mat = mat;

    const R = 0.345;           // wheel radius
    this.R = R;
    const wheelbase = 1.02;
    this.wheelbase = wheelbase;

    // rear wheel at z = +wheelbase/2 (back), front at -wheelbase/2
    const rearZ = wheelbase * 0.5;
    const frontZ = -wheelbase * 0.5;

    this.frame = new THREE.Group();
    this.group.add(this.frame);

    const tube = (a, b, r, m) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      const g = new THREE.CylinderGeometry(r, r, len, 10, 1, false);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.copy(a).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      mesh.castShadow = true;
      this.frame.add(mesh);
      return mesh;
    };

    const bb = V3(0, 0.28, 0.02);         // bottom bracket
    const seatTop = V3(0, 0.82, 0.20);    // seat cluster
    const headTop = V3(0, 0.86, -0.42);   // head tube top
    const headBot = V3(0, 0.60, -0.46);   // head tube bottom
    const rearHub = V3(0, R, rearZ);
    const frontHub = V3(0, R, frontZ);
    this.bb = bb;

    tube(bb, seatTop, 0.022, mat.frame);                    // seat tube
    tube(headTop, headBot, 0.026, mat.accent);              // head tube
    tube(bb, headBot, 0.026, mat.frame);                    // down tube
    tube(seatTop, headTop, 0.023, mat.frame);               // top tube
    // stays
    const stayL = tube(bb, V3(0.055, R + 0.02, rearZ), 0.013, mat.frame);
    const stayR = tube(bb, V3(-0.055, R + 0.02, rearZ), 0.013, mat.frame);
    tube(seatTop, V3(0.055, R + 0.02, rearZ), 0.011, mat.frame);
    tube(seatTop, V3(-0.055, R + 0.02, rearZ), 0.011, mat.frame);
    // fork
    tube(headBot, V3(0.05, R + 0.01, frontZ), 0.014, mat.chrome);
    tube(headBot, V3(-0.05, R + 0.01, frontZ), 0.014, mat.chrome);

    // seat post + saddle
    tube(seatTop, V3(0, 0.95, 0.236), 0.016, mat.chrome);
    const saddle = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), mat.seat);
    saddle.scale.set(0.62, 0.34, 1.55);
    saddle.position.set(0, 0.975, 0.27);
    saddle.castShadow = true;
    this.frame.add(saddle);
    // saddle nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), mat.seat);
    nose.scale.set(0.7, 0.45, 1.7);
    nose.position.set(0, 0.968, 0.16);
    this.frame.add(nose);

    // handlebar: stem + drop bar
    const stemTop = V3(0, 0.93, -0.50);
    tube(headTop, stemTop, 0.018, mat.chrome);
    const bar = new THREE.Group();
    bar.position.copy(stemTop);
    this.frame.add(bar);
    this.bar = bar;
    // top bar across
    const barGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.44, 8, 1, false);
    barGeo.rotateZ(Math.PI / 2);
    const barMesh = new THREE.Mesh(barGeo, mat.chrome);
    barMesh.castShadow = true;
    bar.add(barMesh);
    // drops curving down/back each side
    for (const s of [1, -1]) {
      const curve = new THREE.CatmullRomCurve3([
        V3(s * 0.22, 0, 0),
        V3(s * 0.23, -0.01, 0.04),
        V3(s * 0.225, -0.09, 0.13),
        V3(s * 0.21, -0.15, 0.22),
      ]);
      const g = new THREE.TubeGeometry(curve, 16, 0.013, 8, false);
      const m = new THREE.Mesh(g, mat.chrome);
      m.castShadow = true;
      bar.add(m);
    }
    // grips
    this.grips = [];
    for (const s of [1, -1]) {
      const grip = new THREE.Group();
      grip.position.set(s * 0.2, 0.0, 0.0);
      bar.add(grip);
      this.grips.push(grip);
    }

    // brake levers + headlight
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 12), mat.chrome);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.905, -0.56);
    this.frame.add(hl);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.028, 16), mat.light);
    lens.position.set(0, 0.905, -0.586);
    lens.rotation.y = Math.PI;
    this.frame.add(lens);
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), mat.tail);
    tail.position.set(0, 0.62, 0.44);
    this.frame.add(tail);

    // Practical front light for riding after dark.
    this.headlight = new THREE.SpotLight(0xffe8c4, 0, 42, 0.48, 0.55, 1.4);
    this.headlight.position.set(0, 0.91, -0.60);
    this.headlight.target.position.set(0, 0.05, -13);
    this.frame.add(this.headlight, this.headlight.target);
    this.lampMat = mat.light;

    // chainring + crank
    const crank = new THREE.Group();
    crank.position.copy(bb);
    this.frame.add(crank);
    this.crank = crank;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.008, 6, 32), mat.chrome);
    ring.rotation.y = Math.PI / 2;
    crank.add(ring);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.09, 0.012), mat.chrome);
      sp.position.set(0, Math.sin(a) * 0.05, Math.cos(a) * 0.05);
      sp.rotation.x = -a;
      crank.add(sp);
    }

    this.pedalPos = {
      L: new THREE.Vector3(),
      R: new THREE.Vector3(),
    };
    const crankArmLen = 0.175;
    this.crankArmLen = crankArmLen;
    this.pedals = {};
    for (const s of [1, -1]) {
      const key = s > 0 ? 'L' : 'R';
      const pedal = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.016, 0.055), mat.rubber);
      ped.castShadow = true;
      pedal.add(ped);
      this.frame.add(pedal);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, crankArmLen), mat.chrome);
      arm.castShadow = true;
      this.frame.add(arm);
      this.pedals[key] = { arm, pedal, side: s };
    }

    // ---- wheels ----
    this.wheels = {};
    const makeWheel = (z, isFront) => {
      const g = new THREE.Group();
      g.position.set(0, R, z);
      const tyre = new THREE.Mesh(new THREE.TorusGeometry(R - 0.028, 0.028, 8, 40), mat.rubber);
      tyre.rotation.y = Math.PI / 2;
      tyre.castShadow = true;
      g.add(tyre);
      const rimGeo = new THREE.TorusGeometry(R - 0.055, 0.010, 6, 40);
      const rim = new THREE.Mesh(rimGeo, mat.rim);
      rim.rotation.y = Math.PI / 2;
      g.add(rim);
      // spokes
      const spokeGeo = new THREE.CylinderGeometry(0.0022, 0.0022, R - 0.055, 4, 1, true);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2;
        const sp = new THREE.Mesh(spokeGeo, mat.chrome);
        sp.position.set(0, Math.cos(a) * (R - 0.055) * 0.5, Math.sin(a) * (R - 0.055) * 0.5);
        sp.rotation.x = a;
        sp.rotation.z = (i % 2 ? 1 : -1) * 0.18;
        g.add(sp);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.09, 12), mat.chrome);
      hub.rotation.z = Math.PI / 2;
      g.add(hub);
      // valve + reflector
      const ref = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.05), new THREE.MeshStandardMaterial({ color: 0xff9900, emissive: 0x552200, emissiveIntensity: 0.6 }));
      ref.position.set(0.03, 0.12, 0);
      g.add(ref);
      this.frame.add(g);
      return g;
    };
    this.wheels.rear = makeWheel(rearZ, false);
    this.wheels.front = makeWheel(frontZ, true);

    // ---- rack + pannier detail ----
    const rack = new THREE.Group();
    for (const s of [1, -1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.34), mat.chrome);
      r.position.set(s * 0.1, R + 0.11, rearZ - 0.05);
      rack.add(r);
    }
    this.frame.add(rack);

    // rear derailleur hint
    const der = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.04), mat.chrome);
    der.position.set(-0.06, R - 0.06, rearZ + 0.02);
    this.frame.add(der);

    // chain
    const chainCurve = new THREE.CatmullRomCurve3([
      V3(0.055, bb.y + 0.105, bb.z),
      V3(0.035, bb.y + 0.02, rearZ - 0.02),
      V3(0.03, R - 0.02, rearZ),
      V3(0.035, R - 0.06, rearZ - 0.02),
      V3(0.055, bb.y - 0.105, bb.z),
      V3(0.055, bb.y + 0.105, bb.z),
    ], true);
    const chain = new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 60, 0.005, 4, true), mat.chrome);
    this.frame.add(chain);

    this.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  }

  /** pedalPhase in radians; wheels spin from distance travelled */
  update(dt, { pedalPhase = 0, wheelSpin = 0, lean = 0, steer = 0 }) {
    const arr = [[this.pedals.L, pedalPhase], [this.pedals.R, pedalPhase + Math.PI]];
    for (const [p, ang] of arr) {
      const y = Math.sin(ang) * this.crankArmLen;
      const z = Math.cos(ang) * this.crankArmLen;
      p.pedal.position.set(p.side * 0.115, this.bb.y + y, this.bb.z + z);
      p.arm.position.set(p.side * 0.088, this.bb.y + y * 0.5, this.bb.z + z * 0.5);
      p.arm.rotation.x = ang;
    }
    this.wheels.rear.rotation.x = wheelSpin;
    this.wheels.front.rotation.x = wheelSpin;
    this.crank.rotation.x = -pedalPhase + Math.PI * 0.5;
    this.frame.rotation.z = -lean;
    this.wheels.front.rotation.y = steer;
  }

  /** world-space centre of a pedal's top surface (where a foot rests) */
  pedalWorld(side) {
    return this.pedals[side].pedal.localToWorld(new THREE.Vector3(0, 0.012, 0));
  }

  setHeadlight(on) {
    this.headlight.intensity = on ? 38 : 0;
    this.lampMat.emissiveIntensity = on ? 4.2 : 1.1;
  }
}
