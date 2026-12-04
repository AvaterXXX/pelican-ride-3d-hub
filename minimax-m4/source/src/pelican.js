// 鹈鹕：程序化建模 + 姿态动画（翅膀两段 IK、脖子动态曲面、喙与喉囊、腿 IK、围巾飘动）
import * as THREE from 'three';
import { clamp, lerp, damp } from './util.js';

const V3 = THREE.Vector3;
const L1 = 0.36, L2 = 0.44; // 翅膀两段臂长
const LT = 0.4, LS = 0.42; // 大腿 / 小腿
const TAU = Math.PI * 2;
const UP = new V3(0, 1, 0), XA = new V3(1, 0, 0), ZA = new V3(0, 0, 1);

const _X = new V3(), _Y = new V3(), _Z = new V3(), _m = new THREE.Matrix4();
const _p = new V3(), _t = new V3(), _n = new V3(), _b = new V3();
const _E = new V3(), _G = new V3(), _chord = new V3(), _pole = new V3(), _A = new V3();
const _nb = new V3(), _shR = new V3(), _shL = new V3(), _hipR = new V3(), _hipL = new V3(), _hp = new V3();
const _P0 = new V3(), _P1 = new V3(), _P2 = new V3(), _P3 = new V3(), _hf = new V3(), _fwd = new V3(), _bup = new V3();
const _d = new V3(), _s1 = new V3(), _s2 = new V3(), _w = new V3();

function ellipsoid(rx, ry, rz, mat, seg = 18) {
  const g = new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.7)));
  g.scale(rx, ry, rz);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}
function orient(obj, from, to, chord) {
  _X.subVectors(to, from).normalize();
  _Z.copy(chord).addScaledVector(_X, -chord.dot(_X));
  if (_Z.lengthSq() < 1e-6) _Z.set(0, 0, 1).addScaledVector(_X, -_X.z);
  _Z.normalize();
  _Y.crossVectors(_Z, _X);
  _m.makeBasis(_X, _Y, _Z);
  obj.quaternion.setFromRotationMatrix(_m);
  obj.position.copy(from);
}

export class Pelican {
  constructor() {
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = false;
    this.time = 0;
    this.flapPh = 0;
    this.flapSpeed = 8;
    this.flapAmp = 0.2;
    this.squash = 0;
    this.wind = new V3();
    this.scarfPos = new V3();
    this.scarfTan = new V3(0, 1, 0);
    const M = (this.M = {
      feather: new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.82, envMapIntensity: 0.7 }),
      featherShade: new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.85, envMapIntensity: 0.6 }),
      black: new THREE.MeshStandardMaterial({ color: 0x1b1b20, roughness: 0.55, envMapIntensity: 0.8 }),
      beak: new THREE.MeshStandardMaterial({ color: 0xf2a02e, roughness: 0.42, envMapIntensity: 0.8 }),
      beakTip: new THREE.MeshStandardMaterial({ color: 0xe2582a, roughness: 0.4 }),
      pouch: new THREE.MeshStandardMaterial({ color: 0xf5a54a, roughness: 0.5, emissive: 0x8a3200, emissiveIntensity: 0.35, side: THREE.DoubleSide }),
      leg: new THREE.MeshStandardMaterial({ color: 0xf08a3c, roughness: 0.6 }),
      eyeRing: new THREE.MeshStandardMaterial({ color: 0xf7c948, roughness: 0.5 }),
      pupil: new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.15 }),
      glint: new THREE.MeshBasicMaterial({ color: 0xffffff }),
      lens: new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, metalness: 1, roughness: 0.05, envMapIntensity: 3.2, clearcoat: 1, clearcoatRoughness: 0.03 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.22, envMapIntensity: 1.5 }),
      scarf: new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.8, side: THREE.DoubleSide }),
      neck: new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.82, envMapIntensity: 0.7, side: THREE.DoubleSide }),
    });
    this._buildBody(M);
    this._buildWings(M);
    this._buildLegs(M);
    this._buildNeck(M);
    this._buildHead(M);
    this._buildScarf(M);

    // 当前姿态 p 与目标姿态 tg
    const pose = () => ({
      body: new V3(0, 1.1, 0.22), tilt: 0.5, roll: 0, yaw: 0, neck: new V3(0, 0.36, -0.08),
      headYaw: 0, headPitch: 0.42, headRoll: 0, beak: 0, pouch: 0, spread: 0,
      wing: 'grip', gripL: new V3(-0.26, 1.0, -0.29), gripR: new V3(0.26, 1.0, -0.29),
      leg: 'pedal', footL: new V3(-0.12, 0.4, 0.1), footR: new V3(0.12, 0.4, 0.1), footPitchL: 0, footPitchR: 0, walkPh: 0,
    });
    this.p = pose();
    this.tg = pose();
    this.blinkT = 2;
    this.blink = 0;
    this.setGlasses(true);
    this.setScarf(true);
    this.update(0.016);
  }

  _buildBody(M) {
    this.body = new THREE.Group();
    this.body.rotation.order = 'YXZ';
    this.root.add(this.body);
    const pts = [[0.001, -0.5], [0.1, -0.47], [0.19, -0.38], [0.265, -0.22], [0.3, -0.04], [0.305, 0.1], [0.28, 0.24], [0.22, 0.37], [0.13, 0.46], [0.05, 0.51], [0.001, 0.52]].map(([r, y]) => new THREE.Vector2(r, y));
    const torsoGeo = new THREE.LatheGeometry(pts, 28);
    torsoGeo.rotateX(Math.PI / 2);
    torsoGeo.scale(1, 1.06, 1);
    const torso = new THREE.Mesh(torsoGeo, M.feather);
    torso.castShadow = true;
    this.body.add(torso);
    const bib = ellipsoid(0.15, 0.15, 0.13, M.feather, 16);
    bib.position.set(0, 0.05, -0.38);
    this.body.add(bib);
    for (let i = 0; i < 5; i++) {
      const f = ellipsoid(0.05, 0.012, 0.16, M.feather, 10);
      const a = (i - 2) * 0.24;
      f.position.set(Math.sin(a) * 0.1, 0.03, 0.5 + Math.cos(a) * 0.06);
      f.rotation.set(-0.12, a, 0, 'YXZ');
      this.body.add(f);
    }
  }

  _buildWings(M) {
    this.wings = [];
    for (const side of [1, -1]) {
      const inner = new THREE.Group(), outer = new THREE.Group();
      const arm1 = ellipsoid(L1 * 0.62, 0.05, 0.09, M.feather, 14);
      arm1.position.x = L1 * 0.45;
      inner.add(arm1);
      const arm2 = ellipsoid(L2 * 0.6, 0.042, 0.075, M.feather, 14);
      arm2.position.x = L2 * 0.45;
      outer.add(arm2);
      const feathers = [];
      const add = (parent, x, len, wid, ang, mat) => {
        const piv = new THREE.Group();
        piv.position.set(x, 0, 0);
        const f = ellipsoid(wid, 0.009, len * 0.5, mat, 10);
        f.position.z = len * 0.5 - 0.03;
        piv.add(f);
        parent.add(piv);
        feathers.push({ piv, ang });
      };
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        add(inner, 0.03 + t * (L1 - 0.02), 0.3 + 0.04 * Math.sin(t * 3), 0.062, lerp(1.05, 0.8, t), M.feather);
      }
      for (let i = 0; i < 8; i++) {
        const t = i / 7;
        add(outer, 0.02 + t * (L2 - 0.02), 0.34 + 0.12 * t, 0.055 - 0.012 * t, lerp(0.8, 0.12, t), i < 2 ? M.featherShade : M.black);
      }
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        add(inner, 0.05 + t * (L1 - 0.06), 0.16, 0.07, lerp(1.0, 0.8, t), M.featherShade);
        add(outer, 0.04 + t * (L2 - 0.08), 0.17, 0.065, lerp(0.8, 0.3, t), M.featherShade);
      }
      this.root.add(inner, outer);
      this.wings.push({ side, inner, outer, feathers, E: new V3(), G: new V3(), chord: new V3(0, 0, 1), open: 0.1, init: false });
    }
  }

  _buildLegs(M) {
    this.legs = [];
    for (const side of [1, -1]) {
      const thigh = new THREE.Group();
      const th = ellipsoid(0.058, 0.5, 0.07, M.feather, 12);
      th.position.y = 0.5;
      thigh.add(th);
      const shin = new THREE.Group();
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.024, 1, 8).translate(0, 0.5, 0), M.leg);
      sh.castShadow = true;
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), M.leg);
      shin.add(sh, knee);
      const foot = new THREE.Group();
      foot.rotation.order = 'YXZ';
      const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), M.leg);
      const shp = new THREE.Shape();
      shp.moveTo(0, 0);
      shp.lineTo(-0.03, 0.0);
      shp.lineTo(-0.106, 0.17);
      shp.lineTo(-0.041, 0.144);
      shp.lineTo(0, 0.2);
      shp.lineTo(0.041, 0.144);
      shp.lineTo(0.106, 0.17);
      shp.lineTo(0.03, 0.0);
      shp.closePath();
      const fg = new THREE.ExtrudeGeometry(shp, { depth: 0.014, bevelEnabled: false });
      fg.rotateX(-Math.PI / 2);
      fg.translate(0, -0.02, 0);
      const web = new THREE.Mesh(fg, M.leg);
      web.castShadow = true;
      foot.add(ankle, web);
      this.root.add(thigh, shin, foot);
      this.legs.push({ side, thigh, shin, foot, A: new V3(), init: false });
    }
  }

  _buildNeck(M) {
    const N = (this.neckN = 14), R = (this.neckM = 10);
    const g = new THREE.BufferGeometry();
    this.neckPos = new Float32Array((N + 1) * R * 3);
    this.neckNor = new Float32Array((N + 1) * R * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.neckPos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.neckNor, 3));
    const idx = [];
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < R; j++) {
        const a = i * R + j, b = i * R + ((j + 1) % R), c = a + R, d = b + R;
        idx.push(a, c, b, b, c, d);
      }
    }
    g.setIndex(idx);
    this.neck = new THREE.Mesh(g, M.neck);
    this.neck.castShadow = true;
    this.neck.frustumCulled = false;
    this.root.add(this.neck);
    this.scarfRing = 3;
  }

  _buildHead(M) {
    this.head = new THREE.Group();
    this.head.rotation.order = 'YXZ';
    this.root.add(this.head);
    this.head.add(ellipsoid(0.105, 0.108, 0.125, M.feather, 22));
    for (let i = 0; i < 4; i++) {
      const f = ellipsoid(0.018, 0.012, 0.075, M.feather, 8);
      f.position.set((i - 1.5) * 0.02, 0.085 - Math.abs(i - 1.5) * 0.012, 0.105);
      f.rotation.set(-0.5 - i * 0.08, (i - 1.5) * 0.18, 0, 'YXZ');
      this.head.add(f);
    }
    this.lids = [];
    for (const s of [-1, 1]) {
      const ring = ellipsoid(0.014, 0.038, 0.038, M.eyeRing, 14);
      ring.position.set(s * 0.094, 0.03, -0.062);
      const pupil = ellipsoid(0.016, 0.016, 0.016, M.pupil, 12);
      pupil.position.set(s * 0.103, 0.03, -0.066);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), M.glint);
      glint.position.set(s * 0.116, 0.04, -0.074);
      const lid = ellipsoid(0.02, 0.04, 0.04, M.feather, 12);
      lid.position.set(s * 0.097, 0.03, -0.063);
      lid.scale.y = 0.02;
      this.head.add(ring, pupil, glint, lid);
      this.lids.push(lid);
    }
    // 上喙
    const up = new THREE.CylinderGeometry(0.014, 0.05, 0.44, 12, 4);
    up.rotateX(-Math.PI / 2);
    up.translate(0, 0.012, -0.3);
    up.scale(1, 0.5, 1);
    const upM = new THREE.Mesh(up, M.beak);
    upM.castShadow = true;
    this.head.add(upM);
    const tip = ellipsoid(0.015, 0.02, 0.028, M.beakTip, 8);
    tip.position.set(0, -0.004, -0.522);
    this.head.add(tip);
    // 下喙 + 喉囊
    this.jaw = new THREE.Group();
    this.jaw.position.set(0, -0.012, -0.07);
    this.head.add(this.jaw);
    const low = new THREE.CylinderGeometry(0.01, 0.04, 0.41, 10, 1);
    low.rotateX(-Math.PI / 2);
    low.translate(0, -0.004, -0.205);
    low.scale(1, 0.3, 1);
    const lowM = new THREE.Mesh(low, M.beak);
    lowM.castShadow = true;
    this.jaw.add(lowM);
    const pg = new THREE.SphereGeometry(1, 18, 10, 0, TAU, Math.PI / 2, Math.PI / 2);
    this.pouch = new THREE.Mesh(pg, M.pouch);
    this.pouch.position.set(0, -0.006, -0.2);
    this.pouch.scale.set(0.046, 0.1, 0.19);
    this.pouch.castShadow = true;
    this.jaw.add(this.pouch);
    // 飞行员墨镜
    this.glasses = new THREE.Group();
    this.head.add(this.glasses);
    for (const s of [-1, 1]) {
      const g = new THREE.Group();
      const lens = ellipsoid(0.056, 0.045, 0.008, M.lens, 16);
      lens.castShadow = false;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.0042, 6, 28), M.gold);
      rim.scale.set(1.14, 0.92, 1);
      g.add(lens, rim);
      g.position.set(s * 0.064, 0.036, -0.112);
      g.rotation.set(0, -s * 0.5, s * 0.08, 'YXZ');
      this.glasses.add(g);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.006, 0.15), M.gold);
      temple.position.set(s * 0.112, 0.04, -0.045);
      temple.rotation.y = s * 0.12;
      this.glasses.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.03, 6), M.gold);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.05, -0.128);
    this.glasses.add(bridge);
  }

  _buildScarf(M) {
    this.scarf = new THREE.Group();
    this.root.add(this.scarf);
    this.band = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.03, 8, 20), M.scarf);
    this.band.castShadow = true;
    this.knot = ellipsoid(0.035, 0.035, 0.03, M.scarf, 10);
    this.scarf.add(this.band, this.knot);
    this.ribbons = [];
    const ROWS = (this.ribRows = 10);
    for (let n = 0; n < 2; n++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ROWS + 1) * 2 * 3), 3));
      const idx = [];
      for (let i = 0; i < ROWS; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, b, d, c);
      }
      g.setIndex(idx);
      const mesh = new THREE.Mesh(g, M.scarf);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.scarf.add(mesh);
      this.ribbons.push({ geo: g, mesh });
    }
  }

  setGlasses(on) {
    this.glasses.visible = on;
  }
  setScarf(on) {
    this.scarf.visible = on;
  }
  setFrame(m) {
    this.root.matrix.copy(m);
    this.root.matrixWorldNeedsUpdate = true;
  }
  headWorld(out) {
    return this.head.getWorldPosition(out);
  }

  // ---------------- 姿态预设 ----------------
  poseRide(o) {
    const tg = this.tg;
    const sp = o.sprint || 0, wh = o.wheelie || 0, st = o.stoppie || 0, spread = o.spread ? 1 : 0;
    const crank = o.crank || 0;
    const bob = Math.sin(crank * 2) * 0.012 * (1 + sp);
    tg.body.set(Math.sin(crank) * 0.02 * (1 + sp * 2), 1.1 + sp * 0.15 + bob + spread * 0.04, 0.22 - sp * 0.16 + wh * 0.1);
    tg.tilt = 0.5 - sp * 0.22 + wh * 0.5 - st * 0.25 + spread * 0.35;
    tg.roll = Math.sin(crank) * 0.035 * (1 + sp * 2.5);
    tg.yaw = 0;
    tg.neck.set(0, 0.36 - sp * 0.04 + spread * 0.05, -0.08 + wh * 0.05);
    tg.headPitch = 0.42 - spread * 0.3 - wh * 0.1 + (o.flap ? -0.1 : 0);
    tg.headYaw = o.lookYaw || 0;
    tg.headRoll = (o.lookYaw || 0) * -0.1;
    tg.beak = o.beak || (spread ? 0.55 : 0);
    tg.pouch = o.beak ? 0.8 : 0;
    tg.wing = spread || o.flap ? 'spread' : 'grip';
    tg.spread = spread ? 1 : o.flap ? 0.55 : 0;
    this.flapSpeed = o.flap ? 13 : 6.5;
    this.flapAmp = o.flap ? 0.75 : 0.18;
    if (o.fly) this.flapSpeed = 15;
    tg.leg = o.coast ? 'coast' : 'pedal';
    if (o.pedalL) tg.footL.copy(o.pedalL);
    if (o.pedalR) tg.footR.copy(o.pedalR);
    tg.footPitchL = Math.sin(crank) * 0.25;
    tg.footPitchR = -Math.sin(crank) * 0.25;
  }

  poseWalk(phase, amt = 1) {
    const tg = this.tg;
    tg.body.set(0, 0.78 + Math.abs(Math.sin(phase * TAU)) * 0.04 * amt, 0);
    tg.tilt = 0.92;
    tg.roll = Math.sin(phase * TAU) * 0.11 * amt;
    tg.yaw = 0;
    tg.neck.set(0, 0.4, -0.1 - Math.sin(phase * TAU * 2) * 0.035 * amt);
    tg.headPitch = 0.36;
    tg.headYaw = 0;
    tg.headRoll = 0;
    tg.beak = 0;
    tg.pouch = 0;
    tg.wing = 'fold';
    tg.spread = 0.12 * amt;
    tg.leg = 'walk';
    tg.walkPh = phase;
  }

  poseAir() {
    const tg = this.tg;
    tg.tilt = 0.75;
    tg.roll = 0;
    tg.neck.set(0, 0.4, -0.1);
    tg.headPitch = 0.2;
    tg.beak = 0.6;
    tg.wing = 'spread';
    tg.spread = 0.85;
    this.flapSpeed = 16;
    this.flapAmp = 0.55;
    tg.leg = 'air';
  }

  poseDrive(o) {
    const tg = this.tg;
    tg.body.set(-0.42, 0.8, 0.44);
    tg.tilt = 0.87;
    tg.roll = -(o.steer || 0) * 0.07;
    tg.yaw = 0;
    tg.neck.set(0, 0.27, -0.15);
    tg.headPitch = 0.3;
    tg.headYaw = o.lookYaw || 0;
    tg.headRoll = -(o.steer || 0) * 0.08;
    tg.beak = o.beak || 0;
    tg.pouch = o.beak ? 0.8 : 0;
    tg.wing = o.panic ? 'spread' : 'grip';
    tg.spread = o.panic ? 0.9 : 0;
    this.flapSpeed = 18;
    this.flapAmp = 0.7;
    tg.leg = 'sit';
    tg.footL.set(-0.55, 0.4, -0.12);
    tg.footR.set(-0.29, 0.4, -0.12);
    tg.footPitchL = -0.5;
    tg.footPitchR = -0.5;
    if (o.gripL) tg.gripL.copy(o.gripL);
    if (o.gripR) tg.gripR.copy(o.gripR);
  }

  // ---------------- 求解 ----------------
  _ik2(S, G, l1, l2, pole, outE, outG) {
    _d.subVectors(G, S);
    const len = _d.length();
    const dist = clamp(len, 0.06, l1 + l2 - 0.004);
    _d.multiplyScalar(1 / Math.max(len, 1e-5));
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
    _s1.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_s1.lengthSq() < 1e-6) _s1.set(0, -1, 0);
    _s1.normalize();
    outE.copy(S).addScaledVector(_d, a).addScaledVector(_s1, h);
    outG.copy(S).addScaledVector(_d, dist);
  }

  _applyWing(w, S, E, G, chord, open, dt, lam) {
    if (!w.init) {
      w.E.copy(E);
      w.G.copy(G);
      w.chord.copy(chord);
      w.open = open;
      w.init = true;
    } else {
      const k = 1 - Math.exp(-lam * dt);
      w.E.lerp(E, k);
      w.G.lerp(G, k);
      w.chord.lerp(chord, k).normalize();
      w.open = damp(w.open, open, 12, dt);
    }
    orient(w.inner, S, w.E, w.chord);
    orient(w.outer, w.E, w.G, w.chord);
    for (const f of w.feathers) {
      f.piv.rotation.y = lerp(0.06, f.ang, w.open);
      f.piv.scale.z = lerp(0.5, 1, w.open);
    }
  }

  _applyLeg(lg, H, A, pole, pitch) {
    _d.subVectors(A, H);
    const len = _d.length();
    const dist = clamp(len, 0.08, LT + LS - 0.004);
    _d.multiplyScalar(1 / Math.max(len, 1e-5));
    const a = (LT * LT - LS * LS + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(LT * LT - a * a, 0));
    _s1.copy(pole).addScaledVector(_d, -pole.dot(_d));
    if (_s1.lengthSq() < 1e-6) _s1.set(0, 0, -1);
    _s1.normalize();
    _E.copy(H).addScaledVector(_d, a).addScaledVector(_s1, h); // 膝盖
    _G.copy(H).addScaledVector(_d, dist); // 脚踝
    _t.subVectors(_E, H).normalize();
    lg.thigh.position.copy(H);
    lg.thigh.quaternion.setFromUnitVectors(UP, _t);
    lg.thigh.scale.set(1, LT, 1);
    _t.subVectors(_G, _E).normalize();
    lg.shin.position.copy(_E);
    lg.shin.quaternion.setFromUnitVectors(UP, _t);
    lg.shin.scale.set(1, LS, 1);
    lg.foot.position.copy(_G);
    lg.foot.rotation.set(pitch, 0, 0);
  }

  _updateNeck() {
    const N = this.neckN, R = this.neckM, pos = this.neckPos, nor = this.neckNor;
    const P0 = _P0, P1 = _P1, P2 = _P2, P3 = _P3;
    let o = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N, it = 1 - t;
      const b0 = it * it * it, b1 = 3 * it * it * t, b2 = 3 * it * t * t, b3 = t * t * t;
      _p.set(
        b0 * P0.x + b1 * P1.x + b2 * P2.x + b3 * P3.x,
        b0 * P0.y + b1 * P1.y + b2 * P2.y + b3 * P3.y,
        b0 * P0.z + b1 * P1.z + b2 * P2.z + b3 * P3.z
      );
      _t.set(
        3 * it * it * (P1.x - P0.x) + 6 * it * t * (P2.x - P1.x) + 3 * t * t * (P3.x - P2.x),
        3 * it * it * (P1.y - P0.y) + 6 * it * t * (P2.y - P1.y) + 3 * t * t * (P3.y - P2.y),
        3 * it * it * (P1.z - P0.z) + 6 * it * t * (P2.z - P1.z) + 3 * t * t * (P3.z - P2.z)
      ).normalize();
      _n.set(1, 0, 0).addScaledVector(_t, -_t.x);
      if (_n.lengthSq() < 1e-4) _n.set(0, 0, 1).addScaledVector(_t, -_t.z);
      _n.normalize();
      _b.crossVectors(_t, _n);
      const r = lerp(0.088, 0.05, Math.pow(t, 0.8));
      if (i === this.scarfRing) {
        this.scarfPos.copy(_p);
        this.scarfTan.copy(_t);
      }
      for (let j = 0; j < R; j++) {
        const a = (j / R) * TAU, c = Math.cos(a), s = Math.sin(a);
        const nx = c * _n.x + s * _b.x, ny = c * _n.y + s * _b.y, nz = c * _n.z + s * _b.z;
        pos[o] = _p.x + r * nx;
        pos[o + 1] = _p.y + r * ny;
        pos[o + 2] = _p.z + r * nz;
        nor[o] = nx;
        nor[o + 1] = ny;
        nor[o + 2] = nz;
        o += 3;
      }
    }
    this.neck.geometry.attributes.position.needsUpdate = true;
    this.neck.geometry.attributes.normal.needsUpdate = true;
  }

  _updateScarf() {
    const t = this.time;
    this.band.position.copy(this.scarfPos);
    this.band.quaternion.setFromUnitVectors(ZA, this.scarfTan);
    const ws = this.wind.length();
    const k = clamp(ws / 5, 0, 1);
    _A.set(0, -1, 0.12).normalize();
    if (ws > 1e-3) _A.lerp(_w.copy(this.wind).multiplyScalar(1 / ws), k);
    _A.normalize();
    _s1.crossVectors(_A, XA);
    if (_s1.lengthSq() < 1e-4) _s1.set(0, 0, 1);
    _s1.normalize();
    _s2.crossVectors(_A, _s1);
    const bx = this.scarfPos.x, by = this.scarfPos.y, bz = this.scarfPos.z + 0.075;
    this.knot.position.set(bx, by, bz);
    const ROWS = this.ribRows;
    for (let n = 0; n < 2; n++) {
      const arr = this.ribbons[n].geo.attributes.position.array;
      const ph = n * 1.7, len = 0.5 + n * 0.08;
      for (let i = 0; i <= ROWS; i++) {
        const s = i / ROWS;
        const amp = (0.015 + 0.06 * k) * s;
        const wv = Math.sin(s * 9 - t * (6 + 10 * k) + ph) * amp;
        const wv2 = Math.cos(s * 7 - t * (5 + 8 * k) + ph * 1.3) * amp * 0.7 - n * 0.05 * s;
        const cx = bx + _A.x * s * len + _s1.x * wv + _s2.x * wv2;
        const cy = by + _A.y * s * len + _s1.y * wv + _s2.y * wv2;
        const cz = bz + _A.z * s * len + _s1.z * wv + _s2.z * wv2;
        const tw = s * 5 + t * (2 + 5 * k) + ph;
        const c = Math.cos(tw) * 0.045, sn = Math.sin(tw) * 0.045;
        const wx = c * _s1.x + sn * _s2.x, wy = c * _s1.y + sn * _s2.y, wz = c * _s1.z + sn * _s2.z;
        const o = i * 6;
        arr[o] = cx - wx;
        arr[o + 1] = cy - wy;
        arr[o + 2] = cz - wz;
        arr[o + 3] = cx + wx;
        arr[o + 4] = cy + wy;
        arr[o + 5] = cz + wz;
      }
      this.ribbons[n].geo.attributes.position.needsUpdate = true;
      this.ribbons[n].geo.computeVertexNormals();
    }
  }

  update(dt) {
    this.time += dt;
    const p = this.p, tg = this.tg, lam = 14;
    const k = 1 - Math.exp(-lam * dt);
    p.body.lerp(tg.body, k);
    p.tilt = damp(p.tilt, tg.tilt, lam, dt);
    p.roll = damp(p.roll, tg.roll, lam, dt);
    p.yaw = damp(p.yaw, tg.yaw, lam, dt);
    p.neck.lerp(tg.neck, k);
    p.headYaw = damp(p.headYaw, tg.headYaw, 9, dt);
    p.headPitch = damp(p.headPitch, tg.headPitch, 9, dt);
    p.headRoll = damp(p.headRoll, tg.headRoll, 9, dt);
    p.beak = damp(p.beak, tg.beak, 16, dt);
    p.pouch = damp(p.pouch, tg.pouch, 10, dt);
    p.spread = damp(p.spread, tg.spread, 9, dt);
    this.flapPh += dt * this.flapSpeed;
    this.squash = damp(this.squash, 0, 9, dt);

    this.body.position.copy(p.body);
    this.body.position.y -= this.squash * 0.12;
    this.body.rotation.set(p.tilt, p.yaw, -p.roll, 'YXZ');
    this.body.scale.set(1 + this.squash * 0.12, 1 - this.squash * 0.18, 1 + this.squash * 0.12);
    this.body.updateMatrix();
    const bm = this.body.matrix;

    _nb.set(0, 0.1, -0.44).applyMatrix4(bm);
    _shR.set(0.225, 0.16, -0.2).applyMatrix4(bm);
    _shL.set(-0.225, 0.16, -0.2).applyMatrix4(bm);
    _hipR.set(0.13, -0.22, 0.1).applyMatrix4(bm);
    _hipL.set(-0.13, -0.22, 0.1).applyMatrix4(bm);

    // 头
    const idleYaw = Math.sin(this.time * 0.9) * 0.05 + Math.sin(this.time * 2.3) * 0.025;
    const idlePitch = Math.sin(this.time * 1.3) * 0.03;
    _hp.copy(_nb).add(p.neck);
    _hp.y += Math.sin(this.time * 2.1) * 0.006;
    this.head.position.copy(_hp);
    this.head.rotation.set(-(p.headPitch + idlePitch), p.headYaw + idleYaw, p.headRoll, 'YXZ');
    this.head.updateMatrix();
    _hf.set(0, 0, -1).applyQuaternion(this.head.quaternion);
    _fwd.set(0, Math.sin(p.tilt), -Math.cos(p.tilt));
    _bup.set(0, Math.cos(p.tilt), Math.sin(p.tilt));
    _P0.copy(_nb).addScaledVector(_fwd, -0.05);
    _P1.copy(_nb).addScaledVector(_fwd, 0.2).addScaledVector(UP, 0.1);
    _P3.copy(_hp).addScaledVector(_hf, -0.05);
    _P3.y -= 0.035;
    _P2.copy(_P3).addScaledVector(_hf, -0.1);
    _P2.y -= 0.24;
    this._updateNeck();

    // 喙与喉囊
    this.jaw.rotation.x = -p.beak * 0.5;
    const wob = 1 + Math.sin(this.time * 9.0) * 0.05 * clamp(this.wind.length() / 6, 0, 1) + Math.sin(this.time * 23) * 0.02;
    this.pouch.scale.y = lerp(0.1, 0.19, p.pouch) * wob;
    this.pouch.scale.x = 0.046 * (1 + p.beak * 0.5);

    // 眨眼
    this.blinkT -= dt;
    if (this.blinkT < 0) this.blinkT = 2.2 + Math.random() * 3.2;
    const bl = this.blinkT < 0.13 ? 1 : 0;
    this.blink = damp(this.blink, bl, 40, dt);
    for (const lid of this.lids) lid.scale.y = lerp(0.02, 1, this.blink);

    // 翅膀
    for (const w of this.wings) {
      const s = w.side;
      const S = s > 0 ? _shR : _shL;
      let open;
      if (tg.wing === 'grip') {
        this._ik2(S, s > 0 ? tg.gripR : tg.gripL, L1, L2, _pole.set(s * 0.7, -0.55, 0.45), _E, _G);
        _chord.set(0, -0.45, 0.9);
        open = 0.1 + 0.05 * p.spread;
      } else if (tg.wing === 'spread') {
        const amp = this.flapAmp;
        const a1 = 0.12 + amp * Math.sin(this.flapPh), a2 = 0.12 + amp * 1.25 * Math.sin(this.flapPh - 0.9);
        _E.set(s * Math.cos(a1), Math.sin(a1), 0.14).normalize().multiplyScalar(L1).add(S);
        _G.set(s * Math.cos(a2), Math.sin(a2), 0.04).normalize().multiplyScalar(L2).add(_E);
        _chord.set(0, 0, 1);
        open = lerp(0.15, 1, p.spread);
      } else {
        _E.set(s * 0.22, -0.28, 1).normalize().multiplyScalar(L1).add(S);
        _G.set(-s * 0.1, 0.06, 1).normalize().multiplyScalar(L2).add(_E);
        _chord.set(0, -1, 0.25);
        open = 0.04 + 0.1 * p.spread;
      }
      this._applyWing(w, S, _E, _G, _chord, open, dt, tg.wing === 'grip' ? 30 : 16);
    }

    // 腿
    for (const lg of this.legs) {
      const s = lg.side;
      const H = s > 0 ? _hipR : _hipL;
      let pitch = 0;
      _pole.set(0, 0.15, -1);
      if (tg.leg === 'pedal' || tg.leg === 'sit') {
        _A.copy(s > 0 ? tg.footR : tg.footL);
        pitch = s > 0 ? tg.footPitchR : tg.footPitchL;
      } else if (tg.leg === 'coast') {
        _A.set(H.x + s * 0.2, H.y - 0.4, H.z - 0.22);
        pitch = -0.5;
      } else if (tg.leg === 'air') {
        _A.set(H.x + s * 0.03, H.y - 0.52, H.z - 0.12);
        pitch = 0.5;
      } else {
        const ph = (tg.walkPh + (s > 0 ? 0.5 : 0)) % 1;
        if (ph < 0.5) {
          _A.set(H.x, 0.03, lerp(-0.17, 0.17, ph / 0.5));
        } else {
          const q = (ph - 0.5) / 0.5;
          const e = q * q * (3 - 2 * q);
          _A.set(H.x, 0.03 + Math.sin(q * Math.PI) * 0.13, lerp(0.17, -0.17, e));
          pitch = -Math.sin(q * Math.PI) * 0.5;
        }
      }
      if (!lg.init) {
        lg.A.copy(_A);
        lg.init = true;
      } else {
        lg.A.lerp(_A, 1 - Math.exp(-24 * dt));
      }
      this._applyLeg(lg, H, lg.A, _pole, pitch);
    }

    if (this.scarf.visible) this._updateScarf();
  }
}
