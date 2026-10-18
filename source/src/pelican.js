import * as THREE from 'three';
import { buildLoft, clamp, lerp, damp, solveIK2, mulberry32 } from './util.js';

/* ------------------------------------------------------------------ */
/*  A great white pelican, rigged for sitting on a bicycle saddle.      */
/*  Forward = -Z, up = +Y. Pelvis (root origin) = saddle contact point.  */
/* ------------------------------------------------------------------ */

function makeMaterials() {
  const feather = new THREE.MeshStandardMaterial({
    color: 0xfcf7ee, roughness: 0.84, metalness: 0.0,
    emissive: 0x4a3524, emissiveIntensity: 0.16,
  });
  const featherWarm = new THREE.MeshStandardMaterial({
    color: 0xf4ead8, roughness: 0.88, metalness: 0.0,
    emissive: 0x4a3524, emissiveIntensity: 0.16,
  });
  const primary = new THREE.MeshStandardMaterial({
    color: 0x2b2b33, roughness: 0.74, metalness: 0.03, side: THREE.DoubleSide,
  });
  const billMat = new THREE.MeshStandardMaterial({
    color: 0xf2a83e, roughness: 0.30, metalness: 0.02,
    emissive: 0x3a1c00, emissiveIntensity: 0.30,
  });
  const billBase = new THREE.MeshStandardMaterial({
    color: 0xf0d69a, roughness: 0.44, metalness: 0.0,
  });
  const pouchMat = new THREE.MeshStandardMaterial({
    color: 0xe8933f, roughness: 0.50, metalness: 0.0,
    emissive: 0x3a1a00, emissiveIntensity: 0.34, side: THREE.DoubleSide,
  });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe08a3c, roughness: 0.60, metalness: 0.0 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf8f1e2, roughness: 0.18 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x18120f, roughness: 0.08, metalness: 0.2 });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xf2e7d2, roughness: 0.85, side: THREE.DoubleSide });
  return { feather, featherWarm, primary, billMat, billBase, pouchMat, skin, eyeWhite, iris, glint, lidMat };
}

/* ---------------------------------------------------------- feathers */

/* Feather geometry built along +Z (root at origin, tip at +len).
   Callers orient it explicitly with lookAt-style rotation. */
function featherGeo(len, wid, curve = 0.22, twist = 0.0) {
  const N = 6;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = wid * Math.sin(Math.PI * Math.pow(t, 0.52)) * (1 - 0.18 * t);
    const z = t * len;
    const y = -curve * len * Math.pow(t, 2.0);
    const xo = twist * len * t * t;
    pos.push(-w + xo, y, z);
    pos.push(w + xo, y, z);
    if (i < N) {
      const a = i * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* Aim a feather from `from` toward `dir` (unit-ish vector), with roll. */
const _fUp = new THREE.Vector3(0, 1, 0);
const _fDir = new THREE.Vector3();
const _fQ = new THREE.Quaternion();

function aimFeather(mesh, from, dir, roll = 0) {
  _fDir.copy(dir).normalize();
  _fQ.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _fDir);
  mesh.quaternion.copy(_fQ);
  if (roll) mesh.rotateZ(roll);
  if (from) mesh.position.copy(from);
  return mesh;
}

function makeFeather(mat, len, wid, curve, twist = 0) {
  const m = new THREE.Mesh(featherGeo(len, wid, curve, twist), mat);
  m.castShadow = true;
  return m;
}

/* ------------------------------------------------------------- class */

export class Pelican {
  constructor() {
    const M = makeMaterials();
    this.M = M;

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);

    this.pose = {
      bodyPitch: 0, bodyRoll: 0, bodyYaw: 0, bodyLift: 0,
      neck1: 0, neck2: 0, neck3: 0, neckYaw: 0, neckSide: 0,
      headPitch: 0, headYaw: 0, headRoll: 0, jaw: 0,
      wingL: 0, wingR: 0, wingLiftL: 0, wingLiftR: 0,
    };
    this.target = { ...this.pose };
    this.t = 0;
    this.blinkTimer = 2.0;
    this.blink = 0;

    this._buildBody(M);
    this._buildNeckHead(M);
    this._buildWings(M);
    this._buildLegs(M);
    this._buildTail(M);
  }

  /* ------------------------------------------------------------ body */

  _buildBody(M) {
    // Pelvis sits at y=0; the belly extends 0.245 below so the origin is
    // exactly where the body rests on the saddle.
    const st = [
      { z: -0.330, w: 0.040, top: 0.048, bot: -0.048 },
      { z: -0.290, w: 0.110, top: 0.120, bot: -0.130 },
      { z: -0.215, w: 0.172, top: 0.172, bot: -0.190 },
      { z: -0.110, w: 0.212, top: 0.200, bot: -0.224 },
      { z: 0.000, w: 0.228, top: 0.208, bot: -0.245 },
      { z: 0.100, w: 0.220, top: 0.202, bot: -0.252 },
      { z: 0.190, w: 0.194, top: 0.186, bot: -0.244 },
      { z: 0.262, w: 0.150, top: 0.154, bot: -0.214 },
      { z: 0.318, w: 0.096, top: 0.108, bot: -0.164 },
      { z: 0.350, w: 0.040, top: 0.052, bot: -0.086 },
    ];
    const geo = buildLoft(st, 34, 0.80, 0.95);
    const torso = new THREE.Mesh(geo, M.feather);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.body.add(torso);
    this.torso = torso;

    // breast: a warm fuller panel overlapping the front of the hull
    const bs = [
      { z: 0.02, w: 0.050, top: 0.048, bot: -0.055 },
      { z: 0.09, w: 0.152, top: 0.140, bot: -0.190 },
      { z: 0.17, w: 0.176, top: 0.156, bot: -0.230 },
      { z: 0.25, w: 0.150, top: 0.140, bot: -0.212 },
      { z: 0.32, w: 0.080, top: 0.086, bot: -0.140 },
    ];
    const breast = new THREE.Mesh(buildLoft(bs, 30, 0.86, 0.97), M.featherWarm);
    breast.castShadow = true;
    this.body.add(breast);
  }

  /* -------------------------------------------------------- neck/head */

  _buildNeckHead(M) {
    // Thick at the shoulders, tapering steadily to a slim skull. Pelican necks
    // read as slender but muscular, and a strong taper is what sells it.
    const NECK = [
      { len: 0.175, r0: 0.118, r1: 0.093 },
      { len: 0.160, r0: 0.091, r1: 0.078 },
      { len: 0.130, r0: 0.076, r1: 0.069 },
    ];

    const neckRoot = new THREE.Group();
    neckRoot.position.set(0, 0.120, 0.185);
    this.body.add(neckRoot);
    this.neckRoot = neckRoot;

    const mk = (parent, i, y) => {
      const s = NECK[i];
      const g = new THREE.Group();
      g.position.set(0, y, 0);
      // Overlap each segment slightly and add a rounded collar at the joint so
      // the S-curve reads as one continuous neck.
      const ov = 0.030;
      const geo = new THREE.CylinderGeometry(s.r1, s.r0, s.len + ov, 20, 1, true);
      geo.translate(0, (s.len + ov) / 2 - ov * 0.5, 0);
      const m = new THREE.Mesh(geo, M.feather);
      m.castShadow = true;
      g.add(m);
      if (i > 0) {
        const joint = new THREE.Mesh(new THREE.SphereGeometry(s.r0 * 1.02, 16, 12), M.feather);
        joint.position.y = -ov * 0.2;
        g.add(joint);
      }
      parent.add(g);
      return g;
    };
    this.n1 = mk(neckRoot, 0, 0);
    this.n2 = mk(this.n1, 1, NECK[0].len);
    this.n3 = mk(this.n2, 2, NECK[1].len);

    const head = new THREE.Group();
    head.position.set(0, NECK[2].len, 0);
    this.n3.add(head);
    this.head = head;

    const headGeo = new THREE.SphereGeometry(0.118, 24, 20);
    headGeo.scale(1.0, 0.95, 1.14);
    const headMesh = new THREE.Mesh(headGeo, M.feather);
    headMesh.position.set(0, 0.034, -0.016);
    headMesh.castShadow = true;
    head.add(headMesh);
    // nape: fills the neck/head junction
    const nape = new THREE.Mesh(new THREE.SphereGeometry(0.090, 16, 12), M.feather);
    nape.scale.set(0.96, 1.0, 1.05);
    nape.position.set(0, 0.004, 0.030);
    head.add(nape);

    // crest plumes swept back over the nape
    for (let i = 0; i < 3; i++) {
      const f = makeFeather(M.featherWarm, 0.115 + (i % 2) * 0.025, 0.022, 0.85);
      f.position.set((i - 1) * 0.020, 0.088, 0.030);
      f.rotation.set(-0.55, (i - 1) * 0.22, (i - 1) * 0.16);
      head.add(f);
    }

    /* ---- bill: built along +Z, then flipped so it points -Z ---- */
    const billPivot = new THREE.Group();
    billPivot.position.set(0, 0.000, -0.070);
    billPivot.rotation.y = Math.PI;
    head.add(billPivot);
    this.bill = billPivot;

    const upperSt = [
      { z: 0.000, w: 0.072, top: 0.040, bot: -0.005 },
      { z: 0.090, w: 0.070, top: 0.036, bot: -0.010 },
      { z: 0.195, w: 0.065, top: 0.030, bot: -0.014 },
      { z: 0.300, w: 0.055, top: 0.023, bot: -0.016 },
      { z: 0.400, w: 0.040, top: 0.016, bot: -0.015 },
      { z: 0.465, w: 0.023, top: 0.008, bot: -0.010 },
    ];
    const upper = new THREE.Mesh(buildLoft(upperSt, 22, 0.55, 0.62), M.billMat);
    upper.castShadow = true;
    billPivot.add(upper);

    // pale cere at the bill root
    const cere = new THREE.Mesh(new THREE.SphereGeometry(0.070, 18, 14), M.billBase);
    cere.scale.set(1.0, 0.56, 0.78);
    cere.position.set(0, 0.012, 0.022);
    billPivot.add(cere);

    // hooked nail at the tip
    const hook = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 8), M.billMat);
    hook.rotation.x = -Math.PI * 0.58;
    hook.position.set(0, -0.016, 0.482);
    billPivot.add(hook);

    /* ---- lower mandible + pouch ---- */
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.010, 0.0);
    billPivot.add(jaw);
    this.jaw = jaw;

    const lowerSt = [
      { z: 0.000, w: 0.066, top: -0.004, bot: -0.048 },
      { z: 0.095, w: 0.070, top: -0.006, bot: -0.118 },
      { z: 0.200, w: 0.068, top: -0.008, bot: -0.150 },
      { z: 0.305, w: 0.056, top: -0.010, bot: -0.132 },
      { z: 0.395, w: 0.038, top: -0.009, bot: -0.082 },
      { z: 0.462, w: 0.020, top: -0.007, bot: -0.030 },
    ];
    const pouch = new THREE.Mesh(buildLoft(lowerSt, 28, 0.56, 0.92), M.pouchMat);
    pouch.castShadow = true;
    jaw.add(pouch);

    // mandible rims
    const rimPts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      rimPts.push(new THREE.Vector3(0.066 * (1 - t * 0.70) + 0.004, -0.004 - t * 0.004, t * 0.462));
    }
    const rimCurve = new THREE.CatmullRomCurve3(rimPts);
    for (const s of [1, -1]) {
      const rim = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 20, 0.008, 5, false), M.billMat);
      rim.scale.x = s;
      jaw.add(rim);
    }

    /* ---- eyes: on the sides of the skull, proud of the feather line ---- */
    const mkEye = (sx) => {
      const g = new THREE.Group();
      // The skull half-width here is ~0.11, so the eye must sit out at 0.104
      // to be visible from the side at all — buried eyes read as "no face".
      g.position.set(sx * 0.104, 0.030, -0.058);
      // bare skin ring around the eye
      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.050, 18, 14), M.skin);
      patch.scale.set(0.30, 0.95, 1.05);
      patch.position.set(-sx * 0.008, 0.002, 0.010);
      g.add(patch);
      const white = new THREE.Mesh(new THREE.SphereGeometry(0.040, 20, 16), M.eyeWhite);
      white.scale.set(0.80, 1.0, 1.0);
      g.add(white);
      // dark iris fills most of the eye — reads clearly at distance
      const ir = new THREE.Mesh(new THREE.SphereGeometry(0.029, 18, 16), M.iris);
      ir.position.set(sx * 0.016, -0.002, -0.019);
      ir.scale.set(1.0, 1.0, 0.60);
      g.add(ir);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), M.glint);
      gl.position.set(sx * 0.027, 0.013, -0.028);
      g.add(gl);
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.0418, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        M.lidMat
      );
      g.add(lid);
      g.userData.lid = lid;
      head.add(g);
      return g;
    };
    this.eyeL = mkEye(1);
    this.eyeR = mkEye(-1);
  }

  /* ------------------------------------------------------------ wings */

  _buildWings(M) {
    this.wings = {};
    for (const side of [1, -1]) {
      const key = side > 0 ? 'R' : 'L';

      // pivot at the shoulder; the folded wing sweeps backward along the flank
      const pivot = new THREE.Group();
      // sit the wing ON the body surface, not inside it
      pivot.position.set(side * 0.196, 0.020, 0.020);
      pivot.rotation.order = 'YXZ';
      // folded wing hugs the flank: very slight outward cant
      pivot.rotation.z = side * -0.06;
      this.body.add(pivot);

      // one smooth teardrop pod lying against the flank, sweeping BACKWARD (-Z)
      const podSt = [
        { z: 0.020, w: 0.024, top: 0.046, bot: -0.030 },
        { z: -0.040, w: 0.040, top: 0.072, bot: -0.056 },
        { z: -0.120, w: 0.046, top: 0.078, bot: -0.072 },
        { z: -0.205, w: 0.042, top: 0.068, bot: -0.068 },
        { z: -0.285, w: 0.033, top: 0.050, bot: -0.052 },
        { z: -0.355, w: 0.020, top: 0.030, bot: -0.034 },
        { z: -0.405, w: 0.010, top: 0.012, bot: -0.016 },
      ];
      const pod = new THREE.Mesh(buildLoft(podSt, 22, 0.70, 0.88), M.feather);
      pod.castShadow = true;
      pivot.add(pod);

      // covert shingles lying FLAT on the pod
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 4; i++) {
          const t = i / 3;
          const f = makeFeather(row === 1 ? M.featherWarm : M.feather, 0.125 - row * 0.018, 0.046, 0.26);
          aimFeather(
            f,
            new THREE.Vector3(
              side * (0.012 + row * 0.007),
              0.056 - row * 0.028 - t * 0.010,
              -0.010 - t * 0.200 - row * 0.028
            ),
            new THREE.Vector3(side * 0.10, -0.10 - t * 0.05, -1),
            side * 0.03
          );
          pivot.add(f);
        }
      }

      // Primaries: on a folded pelican wing only the trailing tips show dark.
      // Keep them short, tucked under the pod's own silhouette, and angled
      // downward-inward so they never stick out like spikes.
      const primaries = new THREE.Group();
      primaries.position.set(side * 0.002, -0.020, -0.352);
      pivot.add(primaries);
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        const f = makeFeather(M.primary, 0.135 - t * 0.015, 0.024, 0.08);
        aimFeather(
          f,
          new THREE.Vector3(side * (0.002 - t * 0.004), -t * 0.010, 0),
          // mostly downward and slightly inboard, so the tip hides under the belly
          new THREE.Vector3(side * (-0.10 - t * 0.06), -0.72, -0.68),
          side * 0.03
        );
        primaries.add(f);
      }

      // long scapulars that lie over the back, from shoulder toward the rump
      for (let i = 0; i < 4; i++) {
        const t = i / 3;
        const f = makeFeather(M.featherWarm, 0.185 - t * 0.02, 0.048, 0.26);
        f.position.set(side * (0.026 - t * 0.010), 0.076 - t * 0.006, -0.020 - t * 0.060);
        f.rotation.set(-0.05, side * (0.06 - t * 0.02), side * (0.22 - t * 0.03));
        pivot.add(f);
      }

      this.wings[key] = { pivot, pod, primaries, side };
    }
  }

  /* ------------------------------------------------------------- legs */

  _buildLegs(M) {
    this.legs = {};
    for (const side of [1, -1]) {
      const key = side > 0 ? 'R' : 'L';
      const hip = new THREE.Group();
      // hips sit on the outside of the belly so thighs clear the bodywork
      hip.position.set(side * 0.150, -0.150, 0.020);
      this.body.add(hip);

      // Bird legs: feathered, thick at the hip, tapering to a slim tarsus.
      // A strong taper keeps them from reading as scaffolding poles.
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.052, 1, 12, 1, false), M.skin);
      thigh.castShadow = true;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.030, 1, 12, 1, false), M.skin);
      shin.castShadow = true;
      // feathered "trouser" covering the upper third of the thigh
      const trouser = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 1, 12, 1, false), M.feather);
      trouser.castShadow = true;

      // feathered thigh cuff blending into the belly
      const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), M.feather);
      cuff.scale.set(1.0, 0.70, 1.0);
      hip.add(cuff);

      const footGrp = new THREE.Group();
      this.body.add(footGrp);
      const foot = new THREE.Group();
      footGrp.add(foot);

      const toeGeo = new THREE.CylinderGeometry(0.006, 0.014, 0.105, 6, 1, false);
      toeGeo.translate(0, -0.052, 0);
      for (let i = -1; i <= 1; i++) {
        const toe = new THREE.Mesh(toeGeo, M.skin);
        toe.position.set(0, 0.008, 0);
        toe.rotation.x = Math.PI * 0.5;
        toe.rotation.z = i * 0.30;
        toe.rotation.y = i * 0.12;
        toe.castShadow = true;
        foot.add(toe);
      }
      const webMat = new THREE.MeshStandardMaterial({ color: 0xd9772e, roughness: 0.68, side: THREE.DoubleSide });
      const web = new THREE.Mesh(new THREE.CircleGeometry(0.070, 14, -Math.PI * 0.28, Math.PI * 0.56), webMat);
      web.rotation.x = Math.PI * 0.5;
      web.position.set(0, -0.003, -0.022);
      foot.add(web);
      const ankle = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 8), M.skin);
      ankle.position.y = 0.008;
      foot.add(ankle);

      this.body.add(thigh, shin, trouser);
      this.legs[key] = { hip, thigh, shin, trouser, footGrp, foot, side, cuff };
    }
  }

  /* ------------------------------------------------------------- tail */

  _buildTail(M) {
    const tail = new THREE.Group();
    // Rump is at +Z (behind the bird). The tail is a short, broad fan that
    // sticks out past the saddle so it reads in silhouette.
    tail.position.set(0, 0.055, 0.295);
    this.body.add(tail);
    for (let i = 0; i < 7; i++) {
      const t = (i - 3) / 3;
      const f = makeFeather(i % 2 ? M.featherWarm : M.feather, 0.215 - Math.abs(t) * 0.030, 0.052, 0.10);
      aimFeather(
        f,
        new THREE.Vector3(t * 0.042, 0, 0),
        new THREE.Vector3(t * 0.34, 0.16, 1),
        t * 0.05
      );
      tail.add(f);
    }
    this.tail = tail;
  }

  /* ----------------------------------------------------------- update */

  update(dt, ctx) {
    this.t += dt;
    const P = this.pose, T = this.target;
    const { mode = 'ride', pedaling = 0, pedalPhase = 0, speed = 0, wingOpen = 0, jaw = 0, lookAt = null } = ctx;

    // neutral: standing, neck up-ish, relaxed
    Object.assign(T, {
      bodyPitch: 0, bodyRoll: 0, bodyYaw: 0, bodyLift: 0,
      neck1: -0.06, neck2: 0.12, neck3: 0.14, neckYaw: 0, neckSide: 0,
      headPitch: -0.10, headYaw: 0, headRoll: 0, jaw,
      wingL: 0, wingR: 0, wingLiftL: 0, wingLiftR: 0,
    });

    if (mode === 'ride') {
      const bob = Math.sin(pedalPhase * 2);
      T.bodyPitch = 0.13 + speed * 0.0022;
      T.bodyLift = bob * 0.008 * pedaling;
      T.bodyRoll = Math.sin(pedalPhase) * 0.040 * pedaling;
      T.bodyYaw = Math.sin(pedalPhase) * 0.030 * pedaling;
      T.neck1 = -0.18 - speed * 0.0035;
      T.neck2 = 0.26;
      T.neck3 = 0.18;
      T.headPitch = -0.20 - speed * 0.0035 + Math.sin(pedalPhase * 2 + 1.1) * 0.025 * pedaling;
      T.headYaw = Math.sin(this.t * 0.42) * 0.06;
      T.headRoll = Math.sin(this.t * 0.55) * 0.025;
      T.jaw = jaw + Math.sin(this.t * 1.3) * 0.02;
    } else if (mode === 'drive') {
      T.bodyPitch = 0.05;
      T.neck1 = -0.12;
      T.neck2 = 0.20;
      T.neck3 = 0.10;
      T.headPitch = -0.06;
      T.headYaw = Math.sin(this.t * 0.33) * 0.06;
      T.jaw = jaw + Math.sin(this.t * 1.5) * 0.02;
    } else if (mode === 'sit') {
      T.bodyPitch = 0.02;
      T.neck1 = -0.05;
      T.neck2 = 0.12;
      T.neck3 = 0.10;
      T.headPitch = -0.08;
      T.jaw = jaw;
    } else if (mode === 'stand' || mode === 'walk') {
      T.bodyPitch = -0.02;
      T.neck1 = 0.05;
      T.neck2 = 0.06;
      T.neck3 = 0.02;
      T.headPitch = 0.04 + Math.sin(this.t * 3.2) * 0.04;
      T.jaw = jaw;
    } else if (mode === 'dismount') {
      T.bodyPitch = 0.12;
      T.wingL = 0.30;
      T.wingR = 0.30;
      T.wingLiftL = 0.30;
      T.wingLiftR = 0.30;
    } else if (mode === 'cheer') {
      T.bodyPitch = -0.16;
      T.bodyLift = Math.sin(this.t * 4) * 0.015;
      T.neck1 = 0.10;
      T.neck2 = -0.02;
      T.neck3 = -0.14;
      T.headPitch = -0.26;
      T.wingL = 0.95;
      T.wingR = 0.95;
      T.wingLiftL = 0.26 + Math.sin(this.t * 6.0) * 0.22;
      T.wingLiftR = 0.26 + Math.sin(this.t * 6.0 + 0.5) * 0.22;
      T.jaw = 0.5 + Math.sin(this.t * 7) * 0.2;
    }

    if (wingOpen > 0) {
      T.wingL = Math.max(T.wingL, wingOpen);
      T.wingR = Math.max(T.wingR, wingOpen);
      T.wingLiftL += wingOpen * 0.3;
      T.wingLiftR += wingOpen * 0.3;
    }

    // breathing
    T.neck2 += Math.sin(this.t * 1.45) * 0.012;

    // look-at
    if (lookAt) {
      this.root.updateMatrixWorld(true);
      this.head.getWorldPosition(_headW);
      _d.subVectors(lookAt, _headW);
      const yaw = Math.atan2(_d.x, -_d.z);
      const pitch = Math.atan2(_d.y, Math.hypot(_d.x, _d.z));
      T.headYaw = clamp(yaw, -0.8, 0.8) - P.bodyYaw;
      T.headPitch = clamp(-pitch, -0.45, 0.45);
      T.neckYaw = clamp(yaw * 0.35, -0.45, 0.45);
    }

    const lam = mode === 'cheer' ? 9 : 5.5;
    for (const k in T) P[k] = damp(P[k], T[k], lam, dt);

    this.body.rotation.set(P.bodyPitch, P.bodyYaw, P.bodyRoll);
    this.body.position.y = P.bodyLift;

    this.neckRoot.rotation.set(P.neck1 * 0.35, P.neckYaw * 0.30, P.neckSide * 0.35);
    this.n1.rotation.set(P.neck1, P.neckYaw * 0.45, P.neckSide * 0.35);
    this.n2.rotation.set(P.neck2, P.neckYaw * 0.30, P.neckSide * 0.25);
    this.n3.rotation.set(P.neck3, P.neckYaw * 0.25, P.neckSide * 0.20);
    this.head.rotation.set(P.headPitch, P.headYaw, P.headRoll);
    this.jaw.rotation.x = -P.jaw * 0.5;

    /* wings: 0 = folded flat against the body, 1 = spread out sideways */
    for (const side of [1, -1]) {
      const key = side > 0 ? 'R' : 'L';
      const w = this.wings[key];
      const open = P[key === 'R' ? 'wingL' : 'wingR'];
      const lift = P[key === 'R' ? 'wingLiftL' : 'wingLiftR'];
      // The pod is modelled pointing backward. Negative side yaw swings it
      // outward (side +1 => +X); the old positive sign swept both wings
      // through the body, so the cheer anim looked like nothing happened.
      // The z tilt raises both spread wings so the pose reads from any camera,
      // not just from directly above.
      const yaw = -side * Math.PI * 0.5 * open;
      const zTilt = side * (0.06 * (1 - open) + open * 0.30 + lift * 0.52);
      w.pivot.rotation.set(-lift * 0.25, yaw, zTilt);
      w.primaries.rotation.z = side * open * 0.08;
    }

    /* blink */
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blinkTimer = 2.4 + Math.random() * 3.4;
      this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * 7);
    const lidAmt = Math.sin(this.blink * Math.PI);
    for (const e of [this.eyeL, this.eyeR]) {
      e.userData.lid.rotation.x = lerp(-1.6, -0.12, lidAmt);
    }

    /* legs */
    this.root.updateMatrixWorld(true);
    if (ctx.footL && ctx.footR) {
      // ctx.footL is the rider's LEFT foot (bike side +1); legs.R is the +X leg
      this._showLegs(true);
      this._solveLeg(this.legs.R, ctx.footL, ctx.pedalAngleL || 0);
      this._solveLeg(this.legs.L, ctx.footR, ctx.pedalAngleR || 0);
    } else if (mode === 'drive' || mode === 'sit') {
      // Inside the cockpit the legs live in a footwell we cannot see. Hide
      // them instead of letting thighs spear through the floorpan in side
      // shots. The feathered cuffs keep the silhouette looking intentional.
      this._showLegs(false);
    } else if (mode === 'walk') {
      this._showLegs(true);
      const phase = this.t * 9.0;
      _walkFwd.set(0, 0, -1).applyQuaternion(this.root.quaternion).normalize();
      for (const key of ['R', 'L']) {
        const leg = this.legs[key];
        const hip = leg.hip.getWorldPosition(_a);
        const off = key === 'R' ? 0 : Math.PI;
        const stride = Math.sin(phase + off);
        const lift = Math.max(0, Math.cos(phase + off)) * 0.075;
        const target = _b.copy(hip)
          .addScaledVector(_walkFwd, stride * 0.15)
          .add(_c.set(leg.side * 0.015, -0.60 + lift, 0));
        this._solveLeg(leg, target, stride * 0.4);
      }
    } else if (mode === 'stand' || mode === 'dismount') {
      this._showLegs(true);
      for (const key of ['R', 'L']) {
        const leg = this.legs[key];
        const hip = leg.hip.getWorldPosition(_a);
        this._solveLeg(leg, _b.copy(hip).add(_c.set(leg.side * 0.01, -0.62, 0.02)), 0);
      }
    } else {
      this._showLegs(true);
      for (const key of ['R', 'L']) {
        const leg = this.legs[key];
        const hip = leg.hip.getWorldPosition(_a);
        this._solveLeg(leg, _b.copy(hip).add(_c.set(leg.side * 0.01, -0.55, 0.06)), 0);
      }
    }

    this.root.updateMatrixWorld(true);
  }

  _solveLeg(leg, ankleWorld, pedalAngle) {
    const hipW = leg.hip.getWorldPosition(_hip);
    // Knee pole: forward + strongly outboard on the leg's own side. The strong
    // side term keeps the two knees apart so they never cross in side view.
    _pole.set(leg.side * 1.15, 0.08, -1).normalize();
    solveIK2(hipW, ankleWorld, 0.46, 0.50, _pole, _knee);
    placeSeg(leg.thigh, hipW, _knee, this.root);
    placeSeg(leg.shin, _knee, ankleWorld, this.root);
    // feathered trouser sits over the upper part of the thigh
    placeSeg(leg.trouser, hipW, _vT.copy(hipW).lerp(_knee, 0.30), this.root);
    const local = this.root.worldToLocal(ankleWorld.clone());
    leg.footGrp.position.copy(local);
    leg.footGrp.rotation.set(0.05 + Math.cos(pedalAngle) * 0.18, 0, 0);
  }

  _showLegs(on) {
    for (const key of ['R', 'L']) {
      const leg = this.legs[key];
      leg.thigh.visible = on;
      leg.shin.visible = on;
      leg.trouser.visible = on;
      leg.footGrp.visible = on;
    }
  }

  setShadows(on) {
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = on; });
  }
}

/* ------------------------------------------------------------ helpers */

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _hip = new THREE.Vector3();
const _walkFwd = new THREE.Vector3();
const _vT = new THREE.Vector3();
const _knee = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _headW = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _q = new THREE.Quaternion();
const _dir = new THREE.Vector3();

function placeSeg(mesh, a, b, root) {
  const pa = root.worldToLocal(a.clone());
  const pb = root.worldToLocal(b.clone());
  _dir.subVectors(pb, pa);
  const len = _dir.length() || 1e-4;
  mesh.position.copy(pa).addScaledVector(_dir, 0.5);
  _q.setFromUnitVectors(_up, _dir.normalize());
  mesh.quaternion.copy(_q);
  mesh.scale.set(1, len, 1);
}
