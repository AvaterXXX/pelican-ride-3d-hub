import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  mesh, setTube, makeTube, canvasTexture, makeWickerTexture, paintGeometryBy, UNIT_CYL, UNIT_CYL_HI, clamp, lerp,
} from './utils.js';

export const BIKE = {
  wheelRadius: 0.455,
  rearZ: -0.56,
  frontZ: 0.56,
  seatZ: -0.165,
  riderRootY: 0.185,
  bottomBracket: new THREE.Vector3(0, 0.33, -0.06),
  crankLength: 0.17,
  pedalX: 0.16,
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Bike {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = 'bike';
    scene.add(this.root);

    this.tilt = new THREE.Group();
    this.tilt.position.set(0, 0, BIKE.rearZ);
    this.root.add(this.tilt);
    this.chassis = new THREE.Group();
    this.chassis.position.set(0, 0, -BIKE.rearZ);
    this.tilt.add(this.chassis);

    this._initMaterials();

    this.rear = V(0, 0.46, BIKE.rearZ);
    this.front = V(0, 0.46, BIKE.frontZ);
    this.bb = BIKE.bottomBracket.clone();
    this.seatTop = V(0, 0.965, -0.22);
    this.headTop = V(0, 1.02, 0.36);
    this.headBottom = V(0, 0.84, 0.44);

    this._buildFrame();
    this._buildWheels();
    this._buildDrivetrain();
    this._buildCockpit();
    this._buildBasket();
    this._buildExtras();

    this.riderAnchor = new THREE.Object3D();
    this.riderAnchor.position.set(0, BIKE.riderRootY, BIKE.seatZ);
    this.chassis.add(this.riderAnchor);

    this.root.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
  }

  _initMaterials() {
    const wickerTex = makeWickerTexture();
    wickerTex.repeat.set(2.2, 1.5);
    this.mats = {
      frame: new THREE.MeshPhysicalMaterial({ color: 0x0b8d8c, metalness: 0.52, roughness: 0.26, clearcoat: 0.85, clearcoatRoughness: 0.12, envMapIntensity: 1.15 }),
      frameDeep: new THREE.MeshPhysicalMaterial({ color: 0x076a6c, metalness: 0.5, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.18, envMapIntensity: 1.0 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xdcd8cd, metalness: 1.0, roughness: 0.18, envMapIntensity: 1.3 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: 0x22242b, metalness: 0.85, roughness: 0.42, envMapIntensity: 0.8 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x121318, roughness: 0.88, metalness: 0.0 }),
      cream: new THREE.MeshStandardMaterial({ color: 0xe6d6b8, roughness: 0.82, metalness: 0.0 }),
      leather: new THREE.MeshStandardMaterial({ color: 0x6e4227, roughness: 0.68, metalness: 0.0, envMapIntensity: 0.3 }),
      leatherDark: new THREE.MeshStandardMaterial({ color: 0x44281a, roughness: 0.72 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd1a24b, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.0 }),
      wicker: new THREE.MeshStandardMaterial({ map: wickerTex, roughness: 0.9, metalness: 0.0 }),
      lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.9, 1.5) }),
      tailLamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.0, 0.35, 0.15) }),
      fish: new THREE.MeshPhysicalMaterial({ color: 0x6f9fb9, metalness: 0.65, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 1.2 }),
      fishDark: new THREE.MeshPhysicalMaterial({ color: 0x2d566e, metalness: 0.6, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 1.2 }),
      chain: new THREE.MeshStandardMaterial({ color: 0x2b2b30, metalness: 0.9, roughness: 0.35 }),
    };
  }

  _tube(a, b, r, mat = this.mats.frame) {
    const m = makeTube(a, b, r, mat);
    this.chassis.add(m);
    return m;
  }

  _buildFrame() {
    const m = this.mats;
    const ST = this.seatTop, HT = this.headTop, HB = this.headBottom, BB = this.bb;
    // main triangle
    this._tube(ST, HT, 0.030, m.frame);
    this._tube(HT, HB, 0.039, m.frame);
    this._tube(HB, BB, 0.038, m.frame);
    this._tube(BB, ST, 0.034, m.frame);
    // seat stays & chain stays (pairs)
    for (const s of [-1, 1]) {
      const rearSide = V(s * 0.055, 0.46, BIKE.rearZ);
      const bbSide = V(s * 0.06, 0.33, BB.z);
      const stSide = V(s * 0.022, 0.945, ST.z + 0.005);
      this._tube(rearSide, stSide, 0.019, m.frame);
      this._tube(bbSide, rearSide, 0.022, m.frame);
      // fork legs with a gentle rake
      const crown = V(s * 0.052, 0.84, 0.445);
      const mid = V(s * 0.055, 0.65, 0.515);
      const drop = V(s * 0.055, 0.46, BIKE.frontZ);
      this._tube(crown, mid, 0.023, m.frame);
      this._tube(mid, drop, 0.02, m.frame);
    }
    // bottom bracket shell
    const bbShell = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.16, 20), m.frameDeep);
    bbShell.rotation.z = Math.PI / 2;
    bbShell.position.copy(BB);
    this.chassis.add(bbShell);
    // fork crown
    const crown = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.045, 0.08, 2, 0.02), m.frame);
    crown.position.set(0, 0.84, 0.45);
    this.chassis.add(crown);
    // head badge
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.045, 20), m.gold);
    badge.position.set(0, 0.94, 0.435);
    badge.rotation.x = -0.2;
    this.chassis.add(badge);
  }

  _buildWheels() {
    const m = this.mats;
    const wheelSpeed = [];
    const makeWheel = (center, withGear = false) => {
      const group = new THREE.Group();
      group.position.copy(center);
      this.chassis.add(group);
      const spin = new THREE.Group();
      group.add(spin);

      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.385, 0.07, 18, 52), m.tire);
      tire.rotation.y = Math.PI / 2;
      spin.add(tire);
      // cream sidewalls
      for (const x of [-0.05, 0.05]) {
        const wall = new THREE.Mesh(new THREE.TorusGeometry(0.356, 0.029, 10, 48), m.cream);
        wall.rotation.y = Math.PI / 2;
        wall.position.x = x;
        spin.add(wall);
      }
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.014, 10, 48), m.chrome);
      rim.rotation.y = Math.PI / 2;
      spin.add(rim);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.16, 16), m.chrome);
      hub.rotation.z = Math.PI / 2;
      spin.add(hub);
      // spokes merged into one mesh
      const spokeGeos = [];
      const count = 18;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const side = i % 2 ? 1 : -1;
        const from = V(side * 0.045, Math.sin(a) * 0.044, Math.cos(a) * 0.044);
        const a2 = a + ((i % 3) - 1) * 0.13;
        const to = V(side * 0.012, Math.sin(a2) * 0.30, Math.cos(a2) * 0.30);
        const g = new THREE.CylinderGeometry(0.0055, 0.0055, 1, 5);
        const dir = new THREE.Vector3().subVectors(to, from);
        const len = dir.length();
        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
        const mat = new THREE.Matrix4().compose(from.clone().addScaledVector(dir, 0.5), q, V(1, len, 1));
        g.applyMatrix4(mat);
        spokeGeos.push(g);
      }
      const spokes = new THREE.Mesh(mergeGeometries(spokeGeos, false), m.chrome);
      spin.add(spokes);
      // little brass valve stem
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.055, 6), m.gold);
      valve.position.set(0.0, 0.29, 0);
      spin.add(valve);
      if (withGear) {
        const gear = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.012, 8, 20), m.darkMetal);
        gear.rotation.y = Math.PI / 2;
        gear.position.x = -0.085;
        spin.add(gear);
      }
      return spin;
    };
    this.rearWheel = makeWheel(this.rear, true);
    this.frontWheel = makeWheel(this.front, false);
    this.wheels = [this.rearWheel, this.frontWheel];
  }

  _buildDrivetrain() {
    const m = this.mats;
    const BB = this.bb;
    // chainring + crank arms rotate together
    this.crankGroup = new THREE.Group();
    this.crankGroup.position.copy(BB);
    this.chassis.add(this.crankGroup);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.012, 36), m.gold);
    ring.rotation.z = Math.PI / 2;
    ring.position.x = -0.082;
    this.crankGroup.add(ring);
    const ringTeeth = new THREE.Mesh(new THREE.TorusGeometry(0.094, 0.008, 8, 44), m.darkMetal);
    ringTeeth.rotation.y = Math.PI / 2;
    ringTeeth.position.x = -0.082;
    this.crankGroup.add(ringTeeth);
    // spider arms
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.15, 0.022), m.darkMetal);
      arm.position.set(-0.09, Math.sin(a) * 0.065, Math.cos(a) * 0.065);
      arm.rotation.x = a;
      this.crankGroup.add(arm);
    }
    // crank arms (left up, right down)
    const armL = makeTube(V(0.13, 0, 0), V(0.13, 0.17, 0), 0.018, m.chrome);
    const armR = makeTube(V(-0.13, 0, 0), V(-0.13, -0.17, 0), 0.018, m.chrome);
    this.crankGroup.add(armL, armR);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.32, 14), m.chrome);
    axle.rotation.z = Math.PI / 2;
    this.crankGroup.add(axle);
    const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.025, 16), m.gold);
    capL.rotation.z = Math.PI / 2;
    capL.position.x = 0.15;
    this.crankGroup.add(capL);
    const capR = capL.clone();
    capR.position.x = -0.15;
    this.crankGroup.add(capR);

    // pedals (kept level, positioned each update)
    const makePedal = () => {
      const g = new THREE.Group();
      const platform = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.028, 0.095, 2, 0.012), m.darkMetal);
      g.add(platform);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.012, 0.012), m.gold);
      grip.position.y = 0.02;
      g.add(grip);
      const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.017, 0.006), m.lamp);
      reflector.position.set(0, 0, 0.051);
      g.add(reflector);
      this.chassis.add(g);
      return g;
    };
    this.pedalL = makePedal();
    this.pedalR = makePedal();

    // pedal target anchors used by the leg IK
    this.pedalAnchorL = new THREE.Object3D();
    this.pedalAnchorR = new THREE.Object3D();
    this.chassis.add(this.pedalAnchorL, this.pedalAnchorR);

    // chain (top and bottom runs)
    const topA = V(-0.085, BB.y + 0.085, BB.z + 0.03);
    const topB = V(-0.085, 0.46 + 0.042, BIKE.rearZ + 0.01);
    const botA = V(-0.085, BB.y - 0.085, BB.z - 0.03);
    const botB = V(-0.085, 0.46 - 0.042, BIKE.rearZ - 0.01);
    this._tube(topA, topB, 0.008, m.chain);
    this._tube(botA, botB, 0.008, m.chain);

    this._pedalPosL = new THREE.Vector3();
    this._pedalPosR = new THREE.Vector3();
  }

  _buildCockpit() {
    const m = this.mats;
    // seat post
    this._tube(this.seatTop, V(0, 1.04, -0.225), 0.021, m.chrome);
    // saddle
    const saddle = new THREE.Group();
    saddle.position.set(0, 1.03, -0.19);
    const saddleMain = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), m.leather);
    saddleMain.scale.set(0.115, 0.038, 0.19);
    saddle.add(saddleMain);
    const saddleNose = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 12), m.leather);
    saddleNose.scale.set(0.065, 0.031, 0.16);
    saddleNose.position.set(0, -0.003, 0.19);
    saddle.add(saddleNose);
    const saddleTrim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 26), m.gold);
    saddleTrim.rotation.x = Math.PI / 2;
    saddleTrim.scale.set(0.78, 1.45, 1);
    saddleTrim.position.set(0, -0.026, 0.01);
    saddle.add(saddleTrim);
    for (const s of [-1, 1]) {
      const rail = makeTube(V(s * 0.055, -0.045, -0.2), V(s * 0.035, -0.06, 0.2), 0.009, m.chrome);
      saddle.add(rail);
      // rear coil spring
      const spring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.007, 6, 14), m.chrome);
      spring.position.set(s * 0.06, -0.065, -0.16);
      spring.rotation.y = Math.PI / 2;
      saddle.add(spring);
    }
    this.chassis.add(saddle);

    // steering column, stem & swept handlebar
    this._tube(this.headTop, V(0, 1.085, 0.365), 0.023, m.chrome);
    this._tube(V(0, 1.085, 0.365), V(0, 1.145, 0.385), 0.024, m.chrome);
    const stemCap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.035, 14), m.gold);
    stemCap.position.set(0, 1.15, 0.385);
    this.chassis.add(stemCap);

    const barPts = [
      V(-0.30, 1.135, 0.30), V(-0.27, 1.145, 0.34), V(-0.17, 1.15, 0.385), V(0, 1.152, 0.40),
      V(0.17, 1.15, 0.385), V(0.27, 1.145, 0.34), V(0.30, 1.135, 0.30),
    ];
    for (let i = 0; i < barPts.length - 1; i++) {
      const a = i === 0 || i === barPts.length - 2 ? m.leather : m.chrome;
      if (i === 0) this._tube(barPts[i], V(-0.22, 1.149, 0.36), 0.026, m.leather);
      else if (i === barPts.length - 2) this._tube(V(0.22, 1.149, 0.36), barPts[i + 1], 0.026, m.leather);
      else {
        // middle three chrome sections
        if (i === 1) this._tube(V(-0.22, 1.149, 0.36), V(-0.17, 1.15, 0.385), 0.02, m.chrome);
        if (i === 2) this._tube(V(-0.17, 1.15, 0.385), V(0.17, 1.15, 0.385), 0.02, m.chrome); // straight section through the center
        if (i === 3) this._tube(V(0.17, 1.15, 0.385), V(0.22, 1.149, 0.36), 0.02, m.chrome);
      }
    }
    // brake levers
    for (const s of [-1, 1]) {
      const a = V(s * 0.265, 1.14, 0.345);
      const b = V(s * 0.315, 1.075, 0.335);
      const c = V(s * 0.345, 1.06, 0.32);
      this._tube(a, b, 0.011, m.chrome);
      this._tube(b, c, 0.011, m.chrome);
    }
    // bell
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.043, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), m.gold);
    bell.position.set(0.15, 1.174, 0.42);
    this.chassis.add(bell);
    const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.02, 14), m.chrome);
    bellBase.position.set(0.15, 1.158, 0.42);
    this.chassis.add(bellBase);
    // headlight on fork crown
    const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.085, 20), m.chrome);
    lampBody.rotation.x = Math.PI / 2;
    lampBody.position.set(0, 0.80, 0.505);
    this.chassis.add(lampBody);
    const lampLens = new THREE.Mesh(new THREE.SphereGeometry(0.047, 18, 12), m.lamp);
    lampLens.scale.set(1, 1, 0.35);
    lampLens.position.set(0, 0.80, 0.55);
    this.chassis.add(lampLens);
    const lampBracket = makeTube(V(0, 0.80, 0.48), V(0, 0.85, 0.46), 0.013, m.chrome);
    this.chassis.add(lampBracket);
    // small rear reflector
    const rearRef = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.02), m.tailLamp);
    rearRef.position.set(0, 0.84, -0.29);
    this.chassis.add(rearRef);
  }

  _buildBasket() {
    const m = this.mats;
    // support struts
    for (const s of [-1, 1]) {
      this._tube(V(s * 0.05, 0.87, 0.50), V(s * 0.17, 0.925, 0.68), 0.011, m.chrome);
    }
    const basket = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.28, 0.31, 3, 0.035), m.wicker);
    basket.position.set(0, 1.045, 0.70);
    this.chassis.add(basket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.022, 8, 4), m.leatherDark);
    rim.rotation.x = Math.PI / 2;
    rim.rotation.z = Math.PI / 4;
    rim.scale.set(1.28, 0.9, 1);
    rim.position.set(0, 1.185, 0.70);
    this.chassis.add(rim);

    // a pair of silver fish poking out of the basket
    const makeFish = (len, color, rotZ, pos, rot) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), color);
      body.scale.set(0.04, len * 0.5, 0.07);
      g.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.13, 4), color);
      tail.rotation.x = -Math.PI / 2;
      tail.rotation.z = Math.PI / 4;
      tail.scale.set(1, 1, 0.25);
      tail.position.set(0, len * 0.5 + 0.055, 0);
      g.add(tail);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), m.darkMetal);
      eye.position.set(0.032, len * 0.28, 0.045);
      g.add(eye);
      g.position.set(pos[0], pos[1], pos[2]);
      g.rotation.set(rot[0], rot[1], rot[2]);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      this.chassis.add(g);
      return g;
    };
    makeFish(0.34, m.fish, 0, [0.075, 1.235, 0.69], [0.25, 0.2, -0.35]);
    makeFish(0.28, m.fishDark, 0, [-0.085, 1.225, 0.72], [-0.22, -0.4, 0.38]);
    this.fishA = makeFish(0.2, m.fish, 0, [0.0, 1.215, 0.66], [0.1, 1.2, 0.2]);
  }

  _buildExtras() {
    // kickstand (updated each frame)
    this.kickstand = makeTube(V(0, 0, 0), V(0, 0, 0), 0.012, this.mats.metalDark || this.mats.darkMetal);
    this.chassis.add(this.kickstand);

    // a cute flag pole at the rear for cinematic motion
    const poleA = V(0.11, 0.92, -0.31);
    const poleB = V(0.22, 1.58, -0.44);
    this._tube(poleA, poleB, 0.008, this.mats.chrome);
    // tiny pennant (static, bright)
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      0.215, 1.56, -0.435, 0.215, 1.38, -0.415, 0.44, 1.46, -0.52,
    ], 3));
    flagGeo.setIndex([0, 1, 2]);
    flagGeo.computeVertexNormals();
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: 0xe4562f, roughness: 0.7, side: THREE.DoubleSide, emissive: 0x4a1208, emissiveIntensity: 0.3 }));
    flag.castShadow = true;
    this.chassis.add(flag);
    this.flag = flag;
  }

  /** Update mechanical parts. Options: distance, crankAngle, kickstand (0..1). */
  update(dt, { distance = 0, crankAngle = 0, kickstand = 0 } = {}) {
    const wheelAngle = distance / BIKE.wheelRadius;
    this.wheels[0].rotation.x = wheelAngle;
    this.wheels[1].rotation.x = wheelAngle;
    this.crankGroup.rotation.x = crankAngle;

    const BB = this.bb;
    const L = BIKE.crankLength;
    const px = BIKE.pedalX;
    const c = Math.cos(crankAngle), s = Math.sin(crankAngle);
    // left pedal is on the +X side and 180° out of phase with the right
    this._pedalPosL.set(BB.x + px, BB.y + L * c, BB.z + L * s);
    this._pedalPosR.set(BB.x - px, BB.y - L * c, BB.z - L * s);
    this.pedalL.position.copy(this._pedalPosL);
    this.pedalR.position.copy(this._pedalPosR);
    this.pedalL.rotation.x = 0.0;
    this.pedalR.rotation.x = 0.0;
    this.pedalAnchorL.position.set(this._pedalPosL.x, this._pedalPosL.y + 0.075, this._pedalPosL.z - 0.015);
    this.pedalAnchorR.position.set(this._pedalPosR.x, this._pedalPosR.y + 0.075, this._pedalPosR.z - 0.015);

    // kickstand: 0 = folded along chainstay, 1 = deployed to the ground
    const pivot = V(0.085, 0.33, -0.08);
    const folded = V(0.19, 0.27, -0.39);
    const down = V(0.35, 0.018, -0.15);
    const end = new THREE.Vector3().lerpVectors(folded, down, clamp(kickstand, 0, 1));
    setTube(this.kickstand, pivot, end, 0.013);

    if (this.flag) this.flag.rotation.x = Math.sin(performance.now() * 0.006) * 0.06;
  }

  getRiderTransform(outPos, outQuat) {
    this.riderAnchor.getWorldPosition(outPos);
    this.riderAnchor.getWorldQuaternion(outQuat);
  }
}
