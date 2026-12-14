import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  clamp, lerp, damp, smoothstep, TAU, UNIT_CYL, UNIT_SPHERE,
  makeFeatherGeometry, makeTaperedTube, paintGeometryBy, paintGeometryZ, mesh, setTube,
} from './utils.js';

export const HIP_Y = 0.88;
export const THIGH = 0.44;
export const SHIN = 0.44;

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _k = new THREE.Vector3();

/* ------------------------------------------------------------------ *
 *  Pose helpers
 * ------------------------------------------------------------------ */
export const POSE_KEYS = [
  'torsoLean', 'torsoRoll', 'torsoYaw',
  'neckY', 'neckZ', 'neckRotX', 'neckRotZ', 'neckScaleY',
  'headRotX', 'headRotY', 'headRotZ',
  'sl_rx', 'sl_ry', 'sl_rz', 'el_rx', 'el_ry', 'el_rz',
  'sr_rx', 'sr_ry', 'sr_rz', 'er_rx', 'er_ry', 'er_rz',
];

export function wingKeys(side, rx, rzOut, ex, ezOut, ry = 0, ey = 0) {
  const s = side > 0 ? 'sl' : 'sr';
  const e = side > 0 ? 'el' : 'er';
  return {
    [`${s}_rx`]: rx,
    [`${s}_ry`]: ry,
    [`${s}_rz`]: rzOut * side,
    [`${e}_rx`]: ex,
    [`${e}_ry`]: ey,
    [`${e}_rz`]: ezOut * side,
  };
}

export function wingsBoth(rx, rzOut, ex, ezOut, ry = 0, ey = 0) {
  return { ...wingKeys(1, rx, rzOut, ex, ezOut, ry, ey), ...wingKeys(-1, rx, rzOut, ex, ezOut, ry, ey) };
}

export const DEFAULT_POSE = {
  torsoLean: 0.03, torsoRoll: 0, torsoYaw: 0,
  neckY: 0.54, neckZ: 0.16, neckRotX: 0.0, neckRotZ: 0, neckScaleY: 1,
  headRotX: 0, headRotY: 0, headRotZ: 0,
  ...wingsBoth(0.12, 0.10, 0.55, 0.05),
};

export const PELICAN_POSES = {
  stand: {
    ...DEFAULT_POSE,
    torsoLean: 0.03,
    ...wingsBoth(0.12, 0.14, 0.58, 0.05),
  },
  walk: {
    ...DEFAULT_POSE,
    torsoLean: 0.07,
    neckRotX: -0.03,
    headRotX: 0.02,
    ...wingsBoth(0.10, 0.26, 0.50, 0.09),
  },
  ride: {
    ...DEFAULT_POSE,
    torsoLean: 0.13,
    neckRotX: -0.07,
    neckY: 0.54,
    headRotX: 0.05,
    ...wingsBoth(0.04, 0.50, -0.10, 0.22),
  },
  sprint: {
    ...DEFAULT_POSE,
    torsoLean: 0.28,
    neckRotX: -0.12,
    neckY: 0.52,
    headRotX: 0.10,
    ...wingsBoth(0.36, 0.32, 0.46, 0.20),
  },
  wheelie: {
    ...DEFAULT_POSE,
    torsoLean: -0.12,
    neckRotX: 0.02,
    headRotX: -0.04,
    ...wingsBoth(-0.06, 1.04, -0.04, 0.10),
  },
  soar: {
    ...DEFAULT_POSE,
    torsoLean: 0.03,
    neckRotX: -0.05,
    headRotX: 0.02,
    ...wingsBoth(0.02, 0.94, 0.02, 0.07),
  },
  car: {
    ...DEFAULT_POSE,
    torsoLean: 0.32,
    neckY: 0.40,
    neckZ: 0.24,
    neckRotX: 0.52,
    neckScaleY: 0.73,
    headRotX: -0.40,
    ...wingsBoth(-1.05, -0.32, 0.85, 0.05),
  },
  carLook: {
    torsoLean: 0.29,
    neckY: 0.42,
    neckZ: 0.24,
    neckRotX: 0.42,
    neckScaleY: 0.80,
    headRotX: -0.24,
    headRotY: -0.68,
    headRotZ: 0.05,
    ...wingsBoth(-1.05, -0.32, 0.85, 0.05),
  },
};

/* ------------------------------------------------------------------ *
 *  Dynamic scarf (world-space ribbon)
 * ------------------------------------------------------------------ */
export class Scarf {
  constructor(scene) {
    this.N = 16;
    const count = (this.N + 1) * 2;
    this.positions = new Float32Array(count * 3);
    this.colors = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const indices = [];
    for (let i = 0; i <= this.N; i++) {
      uvs[i * 4] = i / this.N; uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = i / this.N; uvs[i * 4 + 3] = 1;
      if (i < this.N) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.56, metalness: 0.0, side: THREE.DoubleSide,
      emissive: 0x3c0e05, emissiveIntensity: 0.35, envMapIntensity: 0.4,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.cBase = new THREE.Color(0xd03a22);
    this.cMid = new THREE.Color(0xf87932);
    this.cTip = new THREE.Color(0xffc266);
    this._c = new THREE.Color();
    this._side = new THREE.Vector3();
    this._center = new THREE.Vector3();
  }

  /** anchor is world-space; trailDir is the pelican's forward direction (unit, world). */
  update(anchor, trailDir, speedNorm, time, visible = true) {
    this.mesh.visible = visible;
    if (!visible) return;
    const N = this.N;
    const pos = this.positions;
    const col = this.colors;
    // stable side direction: perpendicular to travel direction and world up
    this._side.crossVectors(UP, trailDir).normalize();
    const sn = clamp(speedNorm, 0, 1);
    const length = lerp(1.25, 2.35, sn);
    const lift = lerp(-0.82, 0.28, smoothstep(0.12, 0.9, sn));
    const droop = lerp(0.16, 0.26, sn);
    const ampSide = lerp(0.10, 0.28, sn);
    const ampUp = lerp(0.05, 0.14, sn);
    const waveSpeed = lerp(5.0, 7.8, sn);
    const twist = lerp(0.7, 1.2, sn);

    const center = this._center;
    const tangents = Scarf._tangents || (Scarf._tangents = []);
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const dist = t * length;
      const wave = Math.sin(time * waveSpeed - t * 6.2) * Math.pow(t, 0.75);
      const wave2 = Math.sin(time * waveSpeed * 0.72 - t * 4.1 + 1.3) * Math.pow(t, 0.9);
      // centerline
      center.copy(anchor)
        .addScaledVector(trailDir, -dist)
        .addScaledVector(UP, lift * t - droop * t * t + (wave * ampUp + wave2 * ampUp * 0.45))
        .addScaledVector(this._side, (wave * ampSide + wave2 * ampSide * 0.35));
      if (!tangents[i]) tangents[i] = new THREE.Vector3();
      tangents[i].copy(center);
      const width = lerp(0.20, 0.10, Math.pow(t, 1.1)) * (1 + 0.08 * Math.sin(time * waveSpeed - t * 6.2 + 1.2));
      const tw = Math.sin(t * 3.2 - time * waveSpeed * 0.4) * 0.32 * t;
      // width direction: mostly horizontal, slight twist around the trail direction
      _p.copy(this._side).multiplyScalar(Math.cos(tw)).addScaledVector(UP, Math.sin(tw) * twist);
      _p.normalize();
      const ax = center.x + _p.x * width * 0.5;
      const ay = center.y + _p.y * width * 0.5;
      const az = center.z + _p.z * width * 0.5;
      const bx = center.x - _p.x * width * 0.5;
      const by = center.y - _p.y * width * 0.5;
      const bz = center.z - _p.z * width * 0.5;
      pos[i * 6] = ax; pos[i * 6 + 1] = ay; pos[i * 6 + 2] = az;
      pos[i * 6 + 3] = bx; pos[i * 6 + 4] = by; pos[i * 6 + 5] = bz;
      // colours: deep rust at the knot, golden edge at the tail, with a woven stripe
      const k = Math.pow(t, 1.25);
      this._c.copy(this.cBase).lerp(this.cMid, smoothstep(0.0, 0.55, t)).lerp(this.cTip, smoothstep(0.55, 1.0, t) * 0.75);
      if (t > 0.72) this._c.multiplyScalar(lerp(1, 0.72, smoothstep(0.72, 1, t)));
      const stripe = Math.sin(t * 32) > 0.82 ? 0.82 : 1;
      col[i * 6] = this._c.r * stripe; col[i * 6 + 1] = this._c.g * stripe; col[i * 6 + 2] = this._c.b * stripe;
      col[i * 6 + 3] = this._c.r * stripe * 0.8; col[i * 6 + 4] = this._c.g * stripe * 0.8; col[i * 6 + 5] = this._c.b * stripe * 0.8;
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }
}

/* ------------------------------------------------------------------ *
 *  Geometry builders
 * ------------------------------------------------------------------ */
function makeFootGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.055, -0.075);
  s.lineTo(0.055, -0.075);
  s.lineTo(0.16, 0.10);
  s.lineTo(0.135, 0.215);
  s.lineTo(0.055, 0.185);
  s.lineTo(0.028, 0.235);
  s.lineTo(0.0, 0.195);
  s.lineTo(-0.028, 0.235);
  s.lineTo(-0.055, 0.185);
  s.lineTo(-0.135, 0.215);
  s.lineTo(-0.16, 0.10);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2, curveSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function makeBodyGeometry() {
  const geo = new THREE.SphereGeometry(1, 40, 28);
  geo.scale(0.345, 0.39, 0.455);
  geo.translate(0, 0.34, 0.02);
  paintGeometryBy(geo, (p, c) => {
    const k = smoothstep(0.02, 0.72, p.y);
    c.set(0xe4d1b7).lerp(new THREE.Color(0xfffaf2), k);
    // warm a little near the back / side
    c.lerp(new THREE.Color(0xf4e6d3), smoothstep(0.0, -0.35, p.z) * 0.2);
    c.multiplyScalar(0.96 + 0.06 * smoothstep(-0.2, 0.2, p.z));
  });
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ *
 *  Pelican
 * ------------------------------------------------------------------ */
export class Pelican {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'pelican';
    scene.add(this.root);

    this.pose = { ...DEFAULT_POSE };
    this.targetPose = { ...DEFAULT_POSE };
    this.legTargetL = new THREE.Vector3(0.17, 0.06, 0);
    this.legTargetR = new THREE.Vector3(-0.17, 0.06, 0);
    this.footPitchL = 0;
    this.footPitchR = 0;
    this._blinkTimer = 0;

    this._initMaterials();

    // ----- torso / upper body (pivot at hip) -----
    this.torso = new THREE.Group();
    this.torso.name = 'pelican-torso';
    this.torso.position.set(0, HIP_Y, 0);
    this.root.add(this.torso);
    this.torsoDecor = [];

    const body = new THREE.Mesh(makeBodyGeometry(), this.mats.body);
    body.castShadow = true;
    this.torso.add(body);
    this.bodyMesh = body;

    // chest fluff (soft layered plates)
    const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), this.mats.creamFlat);
    chest.scale.set(0.26, 0.30, 0.22);
    chest.position.set(0, 0.31, 0.23);
    chest.castShadow = true;
    this.torso.add(chest);
    this.torsoDecor.push(chest);
    // thigh fluff under body
    for (const side of [-1, 1]) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), this.mats.creamFlat);
      tuft.scale.set(0.135, 0.19, 0.20);
      tuft.position.set(side * 0.18, 0.09, 0.005);
      tuft.rotation.z = side * 0.12;
      tuft.castShadow = true;
      this.torso.add(tuft);
      this.torsoDecor.push(tuft);
    }

    // tail fan
    const tailRoot = new THREE.Group();
    tailRoot.position.set(0, 0.22, -0.39);
    this.torso.add(tailRoot);
    this.torsoDecor.push(tailRoot);
    const tailDeg = [-0.28, -0.1, 0.08, 0.26];
    const tailLen = [0.34, 0.42, 0.43, 0.35];
    for (let i = 0; i < 4; i++) {
      const geo = makeFeatherGeometry(tailLen[i], 0.075, 0xf5eddf, 0xb9a68f, 0);
      const f = new THREE.Mesh(geo, this.mats.feather);
      f.position.z = -0.01 * i;
      f.rotation.x = 1.25;
      f.rotation.z = tailDeg[i];
      f.castShadow = true;
      tailRoot.add(f);
    }

    // scarf knot / neckerchief (stays when the trailing scarf is hidden in the car)
    const knot = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.043, 10, 30), this.mats.scarfKnot);
    knot.rotation.x = Math.PI / 2;
    knot.scale.set(1.0, 1.0, 0.96);
    knot.position.set(0, 0.555, 0.165);
    knot.castShadow = true;
    this.torso.add(knot);
    this.torsoDecor.push(knot);
    const knotBump = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), this.mats.scarfKnot);
    knotBump.scale.set(1.0, 0.85, 0.85);
    knotBump.position.set(0.05, 0.555, 0.005);
    this.torso.add(knotBump);
    this.torsoDecor.push(knotBump);
    const tailRibbon = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.34, 0.025, 2, 0.012), this.mats.scarfKnot);
    tailRibbon.position.set(0.065, 0.39, -0.005);
    tailRibbon.rotation.set(0.15, 0, -0.12);
    this.torso.add(tailRibbon);
    this.torsoDecor.push(tailRibbon);
    const tailRibbon2 = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.26, 0.025, 2, 0.012), this.mats.scarfKnot);
    tailRibbon2.position.set(-0.045, 0.43, 0.0);
    tailRibbon2.rotation.set(0.1, 0, 0.16);
    this.torso.add(tailRibbon2);
    this.torsoDecor.push(tailRibbon2);

    // ----- wings -----
    this.wingL = this._buildWing(1);
    this.wingR = this._buildWing(-1);
    this.torso.add(this.wingL.shoulder, this.wingR.shoulder);
    this.leftShoulder = this.wingL.shoulder;
    this.leftElbow = this.wingL.elbow;
    this.rightShoulder = this.wingR.shoulder;
    this.rightElbow = this.wingR.elbow;

    // ----- neck & head -----
    this.neckGroup = new THREE.Group();
    this.neckGroup.position.set(0, this.pose.neckY, this.pose.neckZ);
    this.torso.add(this.neckGroup);
    const neckPts = [
      new THREE.Vector3(0, -0.02, -0.015),
      new THREE.Vector3(0.012, 0.085, 0.02),
      new THREE.Vector3(0.008, 0.18, 0.07),
      new THREE.Vector3(0, 0.255, 0.125),
    ];
    const neckGeo = makeTaperedTube(neckPts, [0.168, 0.15, 0.125, 0.112], 18);
    paintGeometryBy(neckGeo, (p, c) => {
      const k = smoothstep(-0.02, 0.24, p.y);
      c.set(0xe8d6be).lerp(new THREE.Color(0xfff9ef), k);
    });
    const neck = new THREE.Mesh(neckGeo, this.mats.body);
    neck.castShadow = true;
    this.neckGroup.add(neck);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.25, 0.16);
    this.neckGroup.add(this.headGroup);
    this._buildHead();
    this._buildBeak();

    // ----- legs (IK meshes live in root space) -----
    this._buildLegs();
    this._buildLegMeshes();

    // shadow flags & subtle details
    this.root.traverse((o) => {
      if (o.isMesh && o.material !== this.mats.scarfKnot) o.castShadow = true;
    });

    // scarf
    this.scarf = new Scarf(scene);
    this.scarfAnchor = new THREE.Vector3();
    this.scarf.mesh.visible = true;

    this.applyPose(0, true);
  }

  _initMaterials() {
    this.mats = {
      body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.0, envMapIntensity: 0.32 }),
      creamFlat: new THREE.MeshStandardMaterial({ color: 0xf7efe2, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.25 }),
      feather: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.80, metalness: 0.0, envMapIntensity: 0.25, side: THREE.DoubleSide }),
      beakUpper: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.0, clearcoat: 0.45, clearcoatRoughness: 0.35, envMapIntensity: 0.5 }),
      beakPouch: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.40, metalness: 0.0, clearcoat: 0.35, clearcoatRoughness: 0.4, sheen: 0.7, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffc28a), envMapIntensity: 0.45 }),
      beakTip: new THREE.MeshStandardMaterial({ color: 0xc85228, roughness: 0.45 }),
      eye: new THREE.MeshPhysicalMaterial({ color: 0x07080b, roughness: 0.08, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.04 }),
      eyeGlow: new THREE.MeshBasicMaterial({ color: 0xfff6e5 }),
      eyeSkin: new THREE.MeshStandardMaterial({ color: 0xf0c38f, roughness: 0.62 }),
      eyelid: new THREE.MeshStandardMaterial({ color: 0xf8f1e5, roughness: 0.8 }),
      leg: new THREE.MeshStandardMaterial({ color: 0xe58c41, roughness: 0.58, metalness: 0.0 }),
      foot: new THREE.MeshStandardMaterial({ color: 0xe27a33, roughness: 0.62 }),
      claw: new THREE.MeshStandardMaterial({ color: 0x4b3322, roughness: 0.5 }),
      scarfKnot: new THREE.MeshStandardMaterial({ color: 0xb93a24, roughness: 0.58, metalness: 0.0, envMapIntensity: 0.3 }),
      nostril: new THREE.MeshStandardMaterial({ color: 0x9e4d27, roughness: 0.6 }),
      seam: new THREE.MeshStandardMaterial({ color: 0x8b4420, roughness: 0.6 }),
    };
  }

  _buildWing(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.315, 0.485, 0.055);
    shoulder.name = side > 0 ? 'wing-left' : 'wing-right';
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.255, 0);
    shoulder.add(elbow);

    // layered upper-wing coverts
    const upperDefs = [
      { len: 0.31, w: 0.095, angle: 0.24, z: 0.050, x: 0.0, y: 0.010, curve: 0.02 },
      { len: 0.36, w: 0.10, angle: 0.10, z: 0.040, x: 0.0, y: 0.005, curve: 0.03 },
      { len: 0.35, w: 0.095, angle: -0.04, z: 0.030, x: 0.0, y: 0.0, curve: 0.03 },
      { len: 0.30, w: 0.09, angle: -0.18, z: 0.020, x: 0.0, y: 0.0, curve: 0.02 },
      { len: 0.19, w: 0.075, angle: 0.34, z: 0.062, x: 0.01, y: 0.03, curve: 0.0 },
    ];
    for (const d of upperDefs) {
      const geo = makeFeatherGeometry(d.len, d.w, 0xfaf5ec, 0xcebda6, d.curve);
      const f = new THREE.Mesh(geo, this.mats.feather);
      f.position.set(side * d.x, d.y, d.z);
      f.rotation.z = side * d.angle;
      f.castShadow = true;
      shoulder.add(f);
    }

    // primary flight feathers (white with dark pelican wingtips)
    const primaryDefs = [
      { len: 0.43, w: 0.07, angle: 0.32, z: 0.075, curve: 0.035 },
      { len: 0.51, w: 0.074, angle: 0.20, z: 0.062, curve: 0.045 },
      { len: 0.56, w: 0.076, angle: 0.08, z: 0.050, curve: 0.05 },
      { len: 0.58, w: 0.075, angle: -0.04, z: 0.038, curve: 0.05 },
      { len: 0.53, w: 0.072, angle: -0.16, z: 0.028, curve: 0.045 },
      { len: 0.45, w: 0.068, angle: -0.28, z: 0.018, curve: 0.035 },
    ];
    for (const d of primaryDefs) {
      const geo = makeFeatherGeometry(d.len, d.w, 0xf3eee4, 0x2e3440, d.curve);
      const f = new THREE.Mesh(geo, this.mats.feather);
      f.position.set(side * 0.004, 0.015, d.z);
      f.rotation.z = side * d.angle;
      f.castShadow = true;
      elbow.add(f);
    }
    // secondary coverts at the elbow
    const secondDefs = [
      { len: 0.27, w: 0.082, angle: 0.20, z: 0.088, curve: 0.015 },
      { len: 0.30, w: 0.085, angle: 0.06, z: 0.080, curve: 0.02 },
      { len: 0.28, w: 0.082, angle: -0.08, z: 0.072, curve: 0.02 },
    ];
    for (const d of secondDefs) {
      const geo = makeFeatherGeometry(d.len, d.w, 0xfaf4ea, 0xc0ae98, d.curve);
      const f = new THREE.Mesh(geo, this.mats.feather);
      f.position.set(side * 0.002, 0.0, d.z);
      f.rotation.z = side * d.angle;
      f.castShadow = true;
      elbow.add(f);
    }
    return { shoulder, elbow };
  }

  _buildHead() {
    const hg = this.headGroup;
    // head
    const headGeo = new THREE.SphereGeometry(1, 32, 24);
    headGeo.scale(0.225, 0.205, 0.235);
    headGeo.translate(0, 0.035, 0.03);
    paintGeometryBy(headGeo, (p, c) => {
      const k = smoothstep(-0.12, 0.2, p.y);
      c.set(0xead8c0).lerp(new THREE.Color(0xfffaf1), k);
    });
    headGeo.computeVertexNormals();
    const head = new THREE.Mesh(headGeo, this.mats.body);
    head.castShadow = true;
    hg.add(head);
    this.headMesh = head;

    // crest feathers
    for (const [x, ang, len] of [[0.0, 2.05, 0.25], [0.055, 2.0, 0.21], [-0.055, 2.08, 0.22], [0.02, 1.82, 0.19]]) {
      const geo = makeFeatherGeometry(len, 0.045, 0xfbf5eb, 0xe2b071, 0.0);
      const f = new THREE.Mesh(geo, this.mats.feather);
      f.position.set(x, 0.155, 0.05);
      f.rotation.x = ang;
      f.rotation.z = x * 4.0;
      f.castShadow = true;
      hg.add(f);
    }

    // eyes (groups so they can blink)
    this.eyes = [];
    for (const side of [-1, 1]) {
      const skin = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), this.mats.eyeSkin);
      skin.scale.set(0.062, 0.066, 0.042);
      skin.position.set(side * 0.160, 0.065, 0.125);
      skin.rotation.y = side * 0.32;
      hg.add(skin);

      const eye = new THREE.Group();
      eye.position.set(side * 0.175, 0.068, 0.148);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.046, 20, 16), this.mats.eye);
      eye.add(ball);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 10, 8), this.mats.eyeGlow);
      glint.position.set(side * 0.012, 0.016, 0.032);
      eye.add(glint);
      const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), this.mats.eyeGlow);
      glint2.position.set(side * -0.016, -0.013, 0.037);
      eye.add(glint2);
      // confident half-lidded eyelid
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.049, 20, 12, 0, TAU, 0, Math.PI * 0.38), this.mats.eyelid);
      lid.position.set(side * -0.006, 0.006, 0.008);
      lid.rotation.z = side * -0.12;
      lid.rotation.x = -0.12;
      eye.add(lid);
      hg.add(eye);
      this.eyes.push(eye);
    }
  }

  _buildBeak() {
    const hg = this.headGroup;
    const beakRoot = new THREE.Group();
    beakRoot.position.set(0, 0.005, 0.155);
    hg.add(beakRoot);
    this.beakRoot = beakRoot;

    // upper mandible: a long, flattened, gently tapered blade
    const upGeo = new THREE.SphereGeometry(1, 32, 20);
    upGeo.scale(0.100, 0.060, 0.475);
    upGeo.translate(0, 0.034, 0.40);
    paintGeometryZ(upGeo, [
      [0.0, new THREE.Color(0xffc866)],
      [0.42, new THREE.Color(0xffd87e)],
      [0.78, new THREE.Color(0xffb554)],
      [1.0, new THREE.Color(0xf19840)],
    ]);
    upGeo.computeVertexNormals();
    const upper = new THREE.Mesh(upGeo, this.mats.beakUpper);
    upper.castShadow = true;
    beakRoot.add(upper);

    // gular pouch: a deep, sagging sac suspended under the mandible
    const profile = [
      [0.060, 0.0], [0.110, 0.075], [0.155, 0.19], [0.176, 0.33], [0.170, 0.46],
      [0.140, 0.58], [0.095, 0.69], [0.052, 0.79], [0.020, 0.855], [0.001, 0.88],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    const pouchGeo = new THREE.LatheGeometry(profile, 36);
    pouchGeo.rotateX(Math.PI / 2);
    pouchGeo.scale(0.82, 1.0, 1.0);
    pouchGeo.translate(0, -0.148, 0.060);
    paintGeometryBy(pouchGeo, (p, c) => {
      const t = clamp((p.z - 0.060) / 0.88, 0, 1);
      const yy = clamp((p.y + 0.148) / 0.176, -1, 1);
      const top = smoothstep(-0.8, 1.0, yy);
      c.set(0xee8645).lerp(new THREE.Color(0xffd692), top * 0.82 + 0.18);
      c.lerp(new THREE.Color(0xf6a35c), smoothstep(0.5, 1.0, t) * 0.4);
      // soft warm shading toward the back and underside
      c.multiplyScalar(0.93 + 0.12 * smoothstep(0.02, 0.72, t));
    });
    pouchGeo.computeVertexNormals();
    const pouch = new THREE.Mesh(pouchGeo, this.mats.beakPouch);
    pouch.castShadow = true;
    beakRoot.add(pouch);

    // nostrils on the upper surface of the mandible
    for (const side of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), this.mats.nostril);
      n.scale.set(0.014, 0.005, 0.034);
      n.position.set(side * 0.030, 0.086, 0.30);
      n.rotation.x = -0.12;
      beakRoot.add(n);
    }
  }

  _buildLegs() {
    this.hips = [new THREE.Vector3(0.17, HIP_Y, 0.0), new THREE.Vector3(-0.17, HIP_Y, 0.0)];
    this.footGeo = makeFootGeometry();
    this.legRigs = [];
  }

  _buildLegMeshes() {
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const upper = new THREE.Mesh(UNIT_CYL, this.mats.leg);
      upper.castShadow = true;
      const lower = new THREE.Mesh(UNIT_CYL, this.mats.leg);
      lower.castShadow = true;
      const knee = new THREE.Mesh(UNIT_SPHERE, this.mats.leg);
      knee.scale.setScalar(0.056);
      knee.castShadow = true;
      const foot = new THREE.Group();
      const footMesh = new THREE.Mesh(this.footGeo, this.mats.foot);
      footMesh.castShadow = true;
      foot.add(footMesh);
      // three little claws at the toe tips
      for (const [cx, cz] of [[-0.11, 0.19], [0.0, 0.225], [0.11, 0.19]]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 6), this.mats.claw);
        claw.position.set(cx, -0.012, cz);
        claw.rotation.x = Math.PI / 2 + 0.25;
        foot.add(claw);
      }
      this.root.add(upper, lower, knee, foot);
      this.legRigs.push({ side, upper, lower, knee, foot, hipIndex: i });
    }
  }

  /* ---------------- pose blending ---------------- */
  setPoseTarget(partial) {
    Object.assign(this.targetPose, partial);
  }

  setHeadVisible(visible) {
    this.neckGroup.visible = visible;
  }

  /**
   * First-person cockpit mode: keep the wings (so they rest on the steering
   * wheel) but hide the head, body, chest, tail and scarf knot that would
   * otherwise surround the camera.
   */
  setCockpitView(hidden) {
    this.neckGroup.visible = !hidden;
    if (this.bodyMesh) this.bodyMesh.visible = !hidden;
    if (this.torsoDecor) for (const d of this.torsoDecor) d.visible = !hidden;
  }

  snapPose(pose = null) {
    if (pose) {
      this.targetPose = { ...this.targetPose, ...pose };
      this.pose = { ...this.pose, ...pose };
    } else {
      this.pose = { ...this.targetPose };
    }
    this.applyPose(0, true);
  }

  applyPose(dt, snap = false) {
    const p = this.pose, t = this.targetPose;
    const a = snap ? 1 : 1 - Math.exp(-7.5 * (dt || 0.016));
    for (const k of POSE_KEYS) {
      const target = t[k] !== undefined ? t[k] : DEFAULT_POSE[k];
      p[k] = snap ? target : (p[k] !== undefined ? p[k] + (target - p[k]) * a : target);
    }
    this.torso.rotation.set(p.torsoLean, p.torsoYaw, p.torsoRoll);
    this.neckGroup.position.set(0, p.neckY, p.neckZ);
    this.neckGroup.rotation.set(p.neckRotX, 0, p.neckRotZ);
    this.neckGroup.scale.set(1, p.neckScaleY, 1);
    this.headGroup.rotation.set(p.headRotX, p.headRotY, p.headRotZ);
    this.leftShoulder.rotation.set(p.sl_rx, p.sl_ry, p.sl_rz);
    this.leftElbow.rotation.set(p.el_rx, p.el_ry, p.el_rz);
    this.rightShoulder.rotation.set(p.sr_rx, p.sr_ry, p.sr_rz);
    this.rightElbow.rotation.set(p.er_rx, p.er_ry, p.er_rz);
  }

  update(dt, time, { scarfDir = new THREE.Vector3(0, 0, 1), speedNorm = 0.5, scarfVisible = true } = {}) {
    this.applyPose(dt, false);

    // blink
    this._blinkTimer += dt;
    const cycle = this._blinkTimer % 4.6;
    let blink = 1;
    if (cycle > 4.36 && cycle < 4.50) {
      const u = (cycle - 4.36) / 0.14;
      blink = 1 - Math.sin(u * Math.PI) * 0.88;
    } else if (this._blinkTimer < 0.8) {
      // initial blink shortly after load
      const u = clamp(this._blinkTimer / 0.8, 0, 1);
      if (u > 0.25 && u < 0.7) blink = 1 - Math.sin(((u - 0.25) / 0.45) * Math.PI) * 0.85;
    }
    for (const eye of this.eyes) eye.scale.y = blink;

    // scarf follows the world-space anchor at the back of the neck
    this.torso.updateWorldMatrix(true, false);
    _v.set(0, 0.575, 0.03);
    this.torso.localToWorld(_v);
    this.scarf.update(_v, scarfDir, speedNorm, time, scarfVisible);
  }

  /* ---------------- legs ---------------- */
  setLegTargets(left, right, pitchL = 0, pitchR = 0) {
    this.legTargetL.copy(left);
    this.legTargetR.copy(right);
    this.footPitchL = pitchL;
    this.footPitchR = pitchR;
  }

  solveLegs() {
    for (const rig of this.legRigs) {
      const target = rig.side > 0 ? this.legTargetL : this.legTargetR;
      const pitch = rig.side > 0 ? this.footPitchL : this.footPitchR;
      const hip = this.hips[rig.hipIndex];
      _d.subVectors(target, hip);
      let dist = _d.length();
      const maxReach = THIGH + SHIN - 0.006;
      const minReach = Math.abs(THIGH - SHIN) + 0.04;
      if (dist < 0.0001) { _d.set(0, -1, 0); dist = 1; }
      _d.multiplyScalar(1 / dist);
      dist = clamp(dist, minReach, maxReach);
      // pole hint: knees bend forward (+Z) and slightly outward
      _q.set(rig.side * 0.16, -0.05, 1.0);
      _q.addScaledVector(_d, -_q.dot(_d));
      if (_q.lengthSq() < 1e-5) _q.set(0, 0, 1);
      _q.normalize();
      const cosH = clamp((THIGH * THIGH + dist * dist - SHIN * SHIN) / (2 * THIGH * dist), -1, 1);
      const sinH = Math.sqrt(1 - cosH * cosH);
      _k.copy(hip).addScaledVector(_d, cosH * THIGH).addScaledVector(_q, sinH * THIGH);
      _p.copy(hip).addScaledVector(_d, dist);

      setTube(rig.upper, hip, _k, 0.047);
      setTube(rig.lower, _k, _p, 0.035);
      rig.knee.position.copy(_k);
      rig.foot.position.copy(_p);
      rig.foot.rotation.set(pitch, 0, rig.side * -0.06);
    }
  }
}
