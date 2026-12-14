import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  clamp, lerp, damp, smoothstep, TAU, DEG, UNIT_CYL, UNIT_SPHERE,
  makeCanvas, canvasTexture, roundedBox, mesh, makeTube, setTube, drawTrackedText, FONTS, makeNumberDecal,
} from './utils.js';
import { ROAD } from './environment.js';

export const CAR = {
  width: 1.86,
  length: 4.82,
  wheelRadius: 0.36,
  trackHalf: 0.89,
  frontZ: 1.39,
  rearZ: -1.39,
  wheelBase: 2.78,
  seatScale: 0.74,
  seatX: 0.40,
  seatZ: 0.05,
  seatHipY: 0.84,
  seatRootY: 0.84 - 0.88 * 0.74,
  doorOpenAngle: 0.85,
  laneMin: -10.85,
  laneMax: -1.95,
};

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU2 = Math.PI * 2;

function gaugeTexture({ label, unit, max, major, minor, accent = '#ffb05e', redFrom = 0.82, title = '' }) {
  const S = 256;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 124);
  bg.addColorStop(0, '#1a2029');
  bg.addColorStop(0.72, '#090c12');
  bg.addColorStop(1, '#04060a');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, TAU2);
  ctx.fill();
  const angFor = (f) => lerp(-2.18, 2.18, clamp(f, 0, 1));
  // accent redline arc
  ctx.strokeStyle = 'rgba(255,86,52,0.9)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 97, -Math.PI / 2 + angFor(redFrom), -Math.PI / 2 + angFor(1));
  ctx.stroke();
  // main tick arc
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 100, -Math.PI / 2 + angFor(0), -Math.PI / 2 + angFor(1));
  ctx.stroke();
  const totalMajor = Math.round(max / major);
  for (let i = 0; i <= totalMajor * 2; i++) {
    const f = i / (totalMajor * 2);
    const isMajor = i % 2 === 0;
    const a = angFor(f);
    const r0 = 92, r1 = isMajor ? 104 : 99;
    const x0 = cx + Math.sin(a) * r0, y0 = cy - Math.cos(a) * r0;
    const x1 = cx + Math.sin(a) * r1, y1 = cy - Math.cos(a) * r1;
    ctx.strokeStyle = f >= redFrom ? 'rgba(255,112,72,0.95)' : 'rgba(255,247,232,0.82)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    if (isMajor) {
      const v = (i / 2) * major;
      const tx = cx + Math.sin(a) * 79, ty = cy - Math.cos(a) * 79;
      ctx.fillStyle = 'rgba(255,243,225,0.84)';
      ctx.font = `600 18px ${FONTS.FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(v), tx, ty);
    }
  }
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 15px ${FONTS.FONT_SANS}`;
  drawTrackedText(ctx, label, cx, cy + 44, 2.2);
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.font = `500 12px ${FONTS.FONT_SANS}`;
  ctx.fillText(unit, cx, cy + 64);
  if (title) {
    ctx.fillStyle = 'rgba(255,190,116,0.65)';
    ctx.font = `600 11px ${FONTS.FONT_MONO}`;
    ctx.fillText(title, cx, cy - 58);
  }
  return canvasTexture(c, { wrap: false, aniso: 8 });
}

function drawCarEmblem(ctx, x, y, r, color = '#f7e7cb', accent = '#ffb05e') {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU2);
  ctx.stroke();
  // abstract wing / pelican silhouette
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, r * 0.18);
  ctx.quadraticCurveTo(-r * 0.1, -r * 0.52, r * 0.55, -r * 0.18);
  ctx.quadraticCurveTo(r * 0.1, -r * 0.12, -r * 0.06, r * 0.1);
  ctx.quadraticCurveTo(r * 0.18, r * 0.02, r * 0.42, r * 0.1);
  ctx.quadraticCurveTo(r * 0.12, r * 0.38, -r * 0.52, r * 0.18);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(r * 0.38, -r * 0.2);
  ctx.lineTo(r * 0.78, -r * 0.12);
  ctx.lineTo(r * 0.4, r * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPlateTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efe5d1';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#1d2a3a';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#1d2a3a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 68px ${FONTS.FONT_SANS}`;
  drawTrackedText(ctx, 'GOLDEN 07', 256, 66, 4);
  ctx.fillStyle = '#c1512e';
  ctx.font = `700 20px ${FONTS.FONT_SANS}`;
  ctx.fillText('CALIFORNIA  ·  GOLDEN HOUR', 256, 108);
  return canvasTexture(c, { wrap: false, aniso: 8 });
}

/* ------------------------------------------------------------------ *
 *  Car
 * ------------------------------------------------------------------ */
export class Car {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'car';
    scene.add(this.root);
    this.body = new THREE.Group();
    this.root.add(this.body);

    // driving state
    this.x = ROAD.outerLane;
    this.z = 30;
    this.heading = 0;
    this.speed = 0;
    this.steer = 0;
    this.steerInput = 0;
    this.throttleInput = 0;
    this.brakeInput = 0;
    this.accel = 0;
    this.distance = 0;
    this.auto = true;
    this.cruisePreset = 'cruise';
    this.cruiseSpeed = 28;
    this.boost = 0;
    this.doorOpen = 0;
    this.engineLevel = 0;
    this.brakeVis = 0;
    this.time = 0;
    this._screenTimer = 0;
    this._roll = 0;
    this._pitch = 0;
    this._steerVisual = 0;

    this._initMaterials();
    this._buildBody();
    this._buildInterior();
    this._buildWheels();
    this._buildLights();
    this._buildPedals();

    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.heading;

    this.root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    // only the large body shell and wheels cast shadows (keeps shadow pass fast)
    if (this.shell) this.shell.castShadow = true;
  }

  _initMaterials() {
    const M = (o) => new THREE.MeshStandardMaterial(o);
    const P = (o) => new THREE.MeshPhysicalMaterial(o);
    this.mats = {
      paint: P({ color: 0xb0101c, metalness: 0.68, roughness: 0.22, clearcoat: 1.0, clearcoatRoughness: 0.06, envMapIntensity: 1.45 }),
      paintDark: P({ color: 0x3d060b, metalness: 0.65, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15, envMapIntensity: 1.2 }),
      carbon: M({ color: 0x0b0d12, metalness: 0.55, roughness: 0.38, envMapIntensity: 0.9 }),
      blackTrim: M({ color: 0x07090d, metalness: 0.3, roughness: 0.55 }),
      chrome: M({ color: 0xdad5c8, metalness: 1.0, roughness: 0.14, envMapIntensity: 1.4 }),
      gold: M({ color: 0xc59649, metalness: 0.92, roughness: 0.24, envMapIntensity: 1.25 }),
      // FrontSide is intentional: from outside the canopy reads as a dark glass
      // bubble, while cameras inside the cabin look through the back faces and
      // keep a crystal-clear view of the road.
      glass: P({
        color: 0x061821, metalness: 0.22, roughness: 0.035, transparent: true, opacity: 0.50,
        clearcoat: 1.0, clearcoatRoughness: 0.02, side: THREE.FrontSide, depthWrite: false,
        envMapIntensity: 1.9, reflectivity: 1.0,
      }),
      tire: M({ color: 0x0c0d11, roughness: 0.9, metalness: 0.0 }),
      rim: M({ color: 0x6c727c, metalness: 0.95, roughness: 0.20, envMapIntensity: 1.3 }),
      disc: M({ color: 0x6e7278, metalness: 0.9, roughness: 0.36 }),
      leather: P({ color: 0xb17045, roughness: 0.56, metalness: 0.0, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.45, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xf4c69a), envMapIntensity: 0.35 }),
      leatherDark: M({ color: 0x1c1617, roughness: 0.62, metalness: 0.0 }),
      leatherBlack: M({ color: 0x0c0e13, roughness: 0.7 }),
      wood: P({ color: 0x6a3d22, roughness: 0.34, metalness: 0.0, clearcoat: 0.85, clearcoatRoughness: 0.15, envMapIntensity: 0.55 }),
      carpet: M({ color: 0x101116, roughness: 0.96 }),
      gauge: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true }),
      needle: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.7, 0.25) }),
      ambient: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.0, 1.2) }),
      ambientWarm: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.95, 0.45) }),
      headLens: M({ color: 0x16130f, emissive: 0xffd5a0, emissiveIntensity: 0.12, roughness: 0.2, metalness: 0.1 }),
      headInner: M({ color: 0x15120f, emissive: 0xfff0d0, emissiveIntensity: 0.10, roughness: 0.2, metalness: 0.1 }),
      drl: M({ color: 0x1c1510, emissive: 0xffa757, emissiveIntensity: 0.7, roughness: 0.4 }),
      tail: M({ color: 0x240505, emissive: 0xff220f, emissiveIntensity: 1.0, roughness: 0.35, metalness: 0.1 }),
      startButton: M({ color: 0x390707, emissive: 0xff2a1c, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.2 }),
      doorAperture: M({ color: 0x030405, roughness: 0.9 }),
      mirrorGlass: M({ color: 0x2d4a5c, metalness: 0.9, roughness: 0.08, envMapIntensity: 0.8 }),
      pedal: M({ color: 0x7e8188, metalness: 0.85, roughness: 0.42 }),
      plate: new THREE.MeshStandardMaterial({ map: drawPlateTexture(), roughness: 0.55, metalness: 0.1 }),
      flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.7, 4.2), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }),
      flameOuter: new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 1.7, 0.5), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }),
    };
  }

  /* ---------------- exterior body ---------------- */
  _buildBody() {
    const m = this.mats;
    const bodyG = this.body;

    // sculpted lower body from a side profile, extruded across the width
    const prof = new THREE.Shape();
    const p = [
      [-2.34, 0.31], [-2.39, 0.52], [-2.35, 0.78], [-2.10, 0.91], [-1.55, 0.975],
      [-0.95, 0.985], [-0.25, 0.955], [0.55, 0.93], [1.05, 0.90], [1.55, 0.82],
      [1.98, 0.69], [2.27, 0.55], [2.37, 0.41], [2.34, 0.28], [2.05, 0.20],
      [-1.95, 0.20], [-2.25, 0.22],
    ];
    prof.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length; i++) {
      const prev = p[i - 1], cur = p[i];
      const mx = (prev[0] + cur[0]) / 2, my = (prev[1] + cur[1]) / 2;
      prof.quadraticCurveTo(prev[0], prev[1], mx, my);
    }
    prof.quadraticCurveTo(p[p.length - 1][0], p[p.length - 1][1], p[0][0], p[0][1]);
    const shellGeo = new THREE.ExtrudeGeometry(prof, {
      depth: 1.70, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.075, bevelSegments: 5, curveSegments: 10, steps: 1,
    });
    shellGeo.translate(0, 0, -0.85);
    shellGeo.rotateY(-Math.PI / 2);
    shellGeo.computeVertexNormals();
    this.shell = new THREE.Mesh(shellGeo, m.paint);
    this.shell.receiveShadow = true;
    bodyG.add(this.shell);

    // muscular shoulders above the wheels
    for (const s of [-1, 1]) {
      for (const z of [1.38, -1.37]) {
        const haunch = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 18), m.paint);
        haunch.scale.set(0.19, 0.13, 0.61);
        haunch.position.set(s * 0.82, 0.86, z);
        bodyG.add(haunch);
      }
      // sill / side skirt
      const sill = new THREE.Mesh(roundedBoxGeo(0.07, 0.13, 1.95, 0.03), m.carbon);
      sill.position.set(s * 0.925, 0.285, 0.0);
      bodyG.add(sill);
      // dark wheel arches
      for (const z of [CAR.frontZ, CAR.rearZ]) {
        const arch = new THREE.Mesh(new THREE.RingGeometry(0.365, 0.455, 36, 1, 0, Math.PI), m.blackTrim);
        arch.rotation.y = s * Math.PI / 2;
        arch.position.set(s * 0.933, 0.36, z);
        bodyG.add(arch);
      }
    }

    // canopy: dark glass teardrop
    const canopyGeo = new THREE.SphereGeometry(1, 56, 28, 0, TAU, 0, Math.PI * 0.58);
    canopyGeo.scale(0.805, 0.42, 1.25);
    canopyGeo.translate(0, 0.98, -0.12);
    this.canopy = new THREE.Mesh(canopyGeo, m.glass);
    this.canopy.renderOrder = 5;
    this.canopy.castShadow = false;
    bodyG.add(this.canopy);

    // roof spine (body colour) + headliner
    const roof = new THREE.Mesh(roundedBoxGeo(0.9, 0.045, 0.72, 0.022), m.paint);
    roof.position.set(0, 1.405, -0.23);
    bodyG.add(roof);
    const roofEdge = new THREE.Mesh(roundedBoxGeo(0.98, 0.024, 0.8, 0.012), m.blackTrim);
    roofEdge.position.set(0, 1.38, -0.23);
    bodyG.add(roofEdge);
    const headliner = new THREE.Mesh(roundedBoxGeo(0.82, 0.02, 0.64, 0.01), m.leatherDark);
    headliner.position.set(0, 1.365, -0.23);
    bodyG.add(headliner);

    // pillars / window frame
    const pillarMat = m.blackTrim;
    const addTube = (a, b, r = 0.028, mat = pillarMat) => {
      const t = makeTube(a, b, r, mat);
      t.castShadow = false;
      bodyG.add(t);
    };
    for (const s of [-1, 1]) {
      addTube(V(s * 0.77, 1.0, 0.86), V(s * 0.6, 1.39, 0.10), 0.032);     // A pillar
      addTube(V(s * 0.80, 1.0, -0.26), V(s * 0.63, 1.39, -0.26), 0.028);  // B pillar
      addTube(V(s * 0.785, 1.0, -1.18), V(s * 0.5, 1.38, -0.62), 0.034);  // C pillar
      // chrome beltline trim
      const trim = new THREE.Mesh(roundedBoxGeo(0.022, 0.028, 2.18, 0.008), m.chrome);
      trim.position.set(s * 0.862, 1.005, -0.2);
      bodyG.add(trim);
    }
    // header / windshield top frame
    const header = new THREE.Mesh(roundedBoxGeo(1.27, 0.045, 0.065, 0.02), m.blackTrim);
    header.position.set(0, 1.39, 0.105);
    bodyG.add(header);

    // ---- doors ----
    this.doorL = this._buildDoor(1);
    this.doorR = this._buildDoor(-1);
    bodyG.add(this.doorL, this.doorR);

    // dark door apertures on the monocoque
    for (const s of [-1, 1]) {
      const ap = new THREE.Mesh(roundedBoxGeo(0.03, 0.5, 1.03, 0.03), m.doorAperture);
      ap.position.set(s * 0.932, 0.71, 0.33);
      bodyG.add(ap);
    }

    // hood / deck details
    const vent = new THREE.Mesh(roundedBoxGeo(0.34, 0.035, 0.52, 0.02), m.carbon);
    vent.position.set(0, 0.885, 1.46);
    vent.rotation.x = 0.28;
    bodyG.add(vent);
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.012, 0.025), m.blackTrim);
      slat.position.set(0, 0.906 - i * 0.0, 1.31 + i * 0.085);
      slat.rotation.x = 0.28;
      slat.position.y = 0.905 + i * -0.020;
      bodyG.add(slat);
    }
    const hoodDecal = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), new THREE.MeshStandardMaterial({ map: makeNumberDecal('07'), transparent: true, roughness: 0.55, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    hoodDecal.rotation.x = -Math.PI / 2 + 0.245;
    hoodDecal.position.set(-0.02, 0.905, 1.08);
    bodyG.add(hoodDecal);
    this.hoodDecal = hoodDecal;

    // rear deck emblem + spoiler
    const spoiler = new THREE.Mesh(roundedBoxGeo(1.58, 0.045, 0.26, 0.022), m.carbon);
    spoiler.position.set(0, 1.01, -2.05);
    spoiler.rotation.x = 0.08;
    bodyG.add(spoiler);
    for (const s of [-1, 1]) {
      const support = new THREE.Mesh(roundedBoxGeo(0.045, 0.16, 0.15, 0.02), m.carbon);
      support.position.set(s * 0.55, 0.945, -2.03);
      bodyG.add(support);
    }
    const rearBadge = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshStandardMaterial({ color: 0xd7b073, metalness: 0.9, roughness: 0.25 }));
    rearBadge.rotation.y = Math.PI;
    rearBadge.position.set(0, 0.875, -2.405);
    bodyG.add(rearBadge);

    // ---- front fascia ----
    const grille = new THREE.Mesh(roundedBoxGeo(1.12, 0.22, 0.06, 0.035), m.blackTrim);
    grille.position.set(0, 0.46, 2.38);
    bodyG.add(grille);
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.018, 0.025), m.chrome);
      slat.position.set(0, 0.385 + i * 0.05, 2.415);
      bodyG.add(slat);
    }
    for (const s of [-1, 1]) {
      // large side intakes
      const intake = new THREE.Mesh(roundedBoxGeo(0.42, 0.15, 0.055, 0.03), m.blackTrim);
      intake.position.set(s * 0.66, 0.43, 2.37);
      bodyG.add(intake);
      const intakeSlat = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.15, 0.035), m.chrome);
      intakeSlat.position.set(s * 0.66, 0.43, 2.402);
      bodyG.add(intakeSlat);
      // quad headlamps
      for (const dx of [0.56, 0.76]) {
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 10, 26), m.chrome);
        bezel.position.set(s * dx, 0.70, 2.32);
        bodyG.add(bezel);
        const lens = new THREE.Mesh(new THREE.SphereGeometry(0.062, 20, 14), m.headLens);
        lens.scale.set(1, 1, 0.42);
        lens.position.set(s * dx, 0.70, 2.33);
        bodyG.add(lens);
        this.headLenses = this.headLenses || [];
        this.headLenses.push(lens);
        const inner = new THREE.Mesh(new THREE.SphereGeometry(0.027, 12, 10), m.headInner);
        inner.scale.set(1, 1, 0.3);
        inner.position.set(s * dx, 0.70, 2.36);
        bodyG.add(inner);
        this.headInners = this.headInners || [];
        this.headInners.push(inner);
      }
      // amber DRL blade under the lamps
      const drl = new THREE.Mesh(roundedBoxGeo(0.35, 0.028, 0.028, 0.01), m.drl);
      drl.position.set(s * 0.66, 0.598, 2.365);
      bodyG.add(drl);
      this.drls = this.drls || [];
      this.drls.push(drl);
      // hood vent exhausts on the side (small dark slashes)
      for (let k = 0; k < 3; k++) {
        const slash = new THREE.Mesh(roundedBoxGeo(0.02, 0.035, 0.33, 0.008), m.blackTrim);
        slash.position.set(s * 0.9, 0.75, 0.6 + k * 0.075);
        slash.rotation.x = -0.3;
        bodyG.add(slash);
      }
    }
    const splitter = new THREE.Mesh(roundedBoxGeo(1.9, 0.065, 0.34, 0.03), m.carbon);
    splitter.position.set(0, 0.235, 2.23);
    bodyG.add(splitter);
    // nose badge
    const noseBadge = new THREE.Mesh(new THREE.CircleGeometry(0.052, 24), new THREE.MeshStandardMaterial({ color: 0xe0ba7c, metalness: 0.95, roughness: 0.2 }));
    noseBadge.position.set(0, 0.57, 2.406);
    noseBadge.rotation.x = -0.28;
    bodyG.add(noseBadge);

    // ---- rear fascia ----
    const tailBar = new THREE.Mesh(roundedBoxGeo(1.5, 0.06, 0.04, 0.025), m.tail);
    tailBar.position.set(0, 0.805, -2.398);
    bodyG.add(tailBar);
    this.tailBar = tailBar;
    for (const s of [-1, 1]) {
      const tailV = new THREE.Mesh(roundedBoxGeo(0.05, 0.21, 0.04, 0.02), m.tail);
      tailV.position.set(s * 0.735, 0.74, -2.38);
      bodyG.add(tailV);
      const lightStrip = new THREE.Mesh(roundedBoxGeo(0.55, 0.025, 0.04, 0.008), m.tail);
      lightStrip.position.set(s * 0.36, 0.855, -2.385);
      bodyG.add(lightStrip);
    }
    const diffuser = new THREE.Mesh(roundedBoxGeo(1.55, 0.13, 0.28, 0.04), m.carbon);
    diffuser.position.set(0, 0.26, -2.27);
    bodyG.add(diffuser);
    // exhausts (quad tips) + flames
    this.flameMeshes = [];
    for (const x of [-0.46, -0.34, 0.34, 0.46]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.18, 18, 1, true), m.chrome);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, 0.33, -2.39);
      bodyG.add(pipe);
      const inner = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), m.blackTrim);
      inner.rotation.y = Math.PI;
      inner.position.set(x, 0.33, -2.482);
      bodyG.add(inner);
      // blue flame core
      const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.55, 10, 1, true), m.flame);
      f1.rotation.x = -Math.PI / 2;
      f1.position.set(x, 0.33, -2.76);
      f1.visible = false;
      bodyG.add(f1);
      const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.85, 10, 1, true), m.flameOuter);
      f2.rotation.x = -Math.PI / 2;
      f2.position.set(x, 0.33, -2.91);
      f2.visible = false;
      bodyG.add(f2);
      this.flameMeshes.push({ core: f1, outer: f2 });
    }
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.135), m.plate);
    plate.rotation.y = Math.PI;
    plate.position.set(0, 0.61, -2.405);
    bodyG.add(plate);
    // rear valance lights
    const rearRefl = new THREE.Mesh(roundedBoxGeo(1.3, 0.04, 0.03, 0.012), new THREE.MeshStandardMaterial({ color: 0x4a0707, emissive: 0xff1a0c, emissiveIntensity: 0.5, roughness: 0.4 }));
    rearRefl.position.set(0, 0.39, -2.39);
    bodyG.add(rearRefl);
    this.rearRefl = rearRefl;
  }

  _buildDoor(side) {
    const m = this.mats;
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.945, 0, 0.84);
    const panel = new THREE.Mesh(roundedBoxGeo(0.055, 0.47, 1.02, 0.03), m.paint);
    panel.position.set(0, 0.71, -0.5);
    pivot.add(panel);
    // trim & handle
    const trim = new THREE.Mesh(roundedBoxGeo(0.018, 0.028, 0.94, 0.008), m.chrome);
    trim.position.set(side * 0.033, 0.49, -0.5);
    pivot.add(trim);
    const handle = new THREE.Mesh(roundedBoxGeo(0.03, 0.032, 0.18, 0.012), m.chrome);
    handle.position.set(side * 0.036, 0.835, -0.86);
    pivot.add(handle);
    // interior card
    const card = new THREE.Mesh(roundedBoxGeo(0.025, 0.4, 0.9, 0.04), m.leatherDark);
    card.position.set(-side * 0.042, 0.72, -0.5);
    pivot.add(card);
    const armrest = new THREE.Mesh(roundedBoxGeo(0.035, 0.055, 0.5, 0.02), m.leather);
    armrest.position.set(-side * 0.07, 0.78, -0.43);
    pivot.add(armrest);
    const ambient = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.72), m.ambient);
    ambient.position.set(-side * 0.045, 0.88, -0.5);
    pivot.add(ambient);
    // side mirror
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.045), m.blackTrim);
    stalk.position.set(side * 0.1, 0.975, -0.78);
    stalk.rotation.z = side * -0.3;
    pivot.add(stalk);
    const housing = new THREE.Mesh(roundedBoxGeo(0.2, 0.095, 0.12, 0.04), m.paint);
    housing.position.set(side * 0.21, 1.0, -0.8);
    pivot.add(housing);
    const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.058), m.mirrorGlass);
    mirror.position.set(side * 0.21, 1.0, -0.863);
    mirror.rotation.y = Math.PI;
    pivot.add(mirror);
    // door number roundel (decal)
    const decalMat = new THREE.MeshStandardMaterial({
      map: makeNumberDecal('07'), transparent: true, roughness: 0.55, metalness: 0.0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), decalMat);
    decal.position.set(side * 0.033, 0.745, -0.47);
    decal.rotation.y = side * Math.PI / 2;
    pivot.add(decal);
    pivot.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    return pivot;
  }

  /* ---------------- interior ---------------- */
  _buildInterior() {
    const m = this.mats;
    const g = this.body;

    // carpet floor
    const floor = new THREE.Mesh(roundedBoxGeo(1.5, 0.05, 2.5, 0.02), m.carpet);
    floor.position.set(0, 0.48, -0.25);
    g.add(floor);

    // seats (driver +X is left-hand drive)
    for (const x of [CAR.seatX, -CAR.seatX]) {
      const base = new THREE.Mesh(roundedBoxGeo(0.52, 0.14, 0.6, 0.06), m.leather);
      base.position.set(x, 0.70, 0.02);
      g.add(base);
      const back = new THREE.Mesh(roundedBoxGeo(0.5, 0.62, 0.15, 0.065), m.leather);
      back.position.set(x, 0.99, -0.32);
      back.rotation.x = -0.2;
      g.add(back);
      const bolsterL = new THREE.Mesh(roundedBoxGeo(0.085, 0.52, 0.22, 0.04), m.leatherDark);
      bolsterL.position.set(x + 0.22, 0.97, -0.22);
      bolsterL.rotation.x = -0.2;
      g.add(bolsterL);
      const bolsterR = bolsterL.clone();
      bolsterR.position.x = x - 0.22;
      g.add(bolsterR);
      const headrest = new THREE.Mesh(roundedBoxGeo(0.3, 0.2, 0.12, 0.05), m.leather);
      headrest.position.set(x, 1.305, -0.44);
      headrest.rotation.x = -0.16;
      g.add(headrest);
      // gold piping across the seat back
      const piping = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.014, 0.012), m.gold);
      piping.position.set(x, 1.185, -0.385);
      piping.rotation.x = -0.2;
      g.add(piping);
    }

    // dashboard mass
    const dash = new THREE.Mesh(roundedBoxGeo(1.64, 0.26, 0.38, 0.085), m.leatherDark);
    dash.position.set(0, 0.955, 0.83);
    g.add(dash);
    const dashTop = new THREE.Mesh(roundedBoxGeo(1.58, 0.045, 0.34, 0.03), m.leatherBlack);
    dashTop.position.set(0, 1.083, 0.815);
    g.add(dashTop);
    const woodStrip = new THREE.Mesh(roundedBoxGeo(1.5, 0.052, 0.035, 0.016), m.wood);
    woodStrip.position.set(0, 1.045, 1.005);
    g.add(woodStrip);
    const lowerDash = new THREE.Mesh(roundedBoxGeo(1.55, 0.2, 0.08, 0.03), m.leatherDark);
    lowerDash.position.set(0, 0.86, 0.955);
    g.add(lowerDash);
    // ambient strip under the dash
    const dashAmbient = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.018, 0.025), m.ambientWarm);
    dashAmbient.position.set(0, 0.89, 0.965);
    g.add(dashAmbient);
    this.dashAmbient = dashAmbient;

    // instrument binnacle
    const binnacle = new THREE.Mesh(roundedBoxGeo(0.60, 0.215, 0.24, 0.07), m.leatherBlack);
    binnacle.position.set(CAR.seatX, 1.07, 0.70);
    g.add(binnacle);
    const binnacleHood = new THREE.Mesh(roundedBoxGeo(0.62, 0.035, 0.28, 0.02), m.leatherDark);
    binnacleHood.position.set(CAR.seatX, 1.176, 0.70);
    g.add(binnacleHood);

    // three round gauges facing the driver
    const gaugeDefs = [
      { x: CAR.seatX + 0.145, r: 0.050, tex: gaugeTexture({ label: 'RPM', unit: 'x1000', max: 8, major: 2, minor: 1, title: 'PELICAN V12', redFrom: 0.82 }) },
      { x: CAR.seatX, r: 0.06, tex: gaugeTexture({ label: 'KM/H', unit: 'GOLDEN COAST', max: 280, major: 40, minor: 20, accent: '#ffe2b0', redFrom: 0.86, title: 'SPEED' }) },
      { x: CAR.seatX - 0.135, r: 0.048, tex: gaugeTexture({ label: 'TEMP', unit: 'OIL', max: 8, major: 2, minor: 1, accent: '#8fe9ff', redFrom: 0.78, title: 'STATUS' }) },
    ];
    this.gauges = [];
    for (const d of gaugeDefs) {
      // Faces sit just in front of the binnacle's rear wall (z = 0.58) so they
      // are readable from the driver's seat instead of buried inside it.
      const y = 1.065, z = 0.574;
      const face = new THREE.Mesh(new THREE.CircleGeometry(d.r, 32), new THREE.MeshBasicMaterial({ map: d.tex, color: new THREE.Color(1.22, 1.22, 1.22), toneMapped: true }));
      face.position.set(d.x, y, z);
      face.rotation.y = Math.PI;
      g.add(face);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(d.r + 0.006, 0.008, 8, 32), m.chrome);
      ring.position.set(d.x, y, z - 0.004);
      ring.rotation.y = Math.PI;
      g.add(ring);
      const needlePivot = new THREE.Group();
      needlePivot.position.set(d.x, y, z - 0.012);
      const needle = new THREE.Mesh(new THREE.BoxGeometry(0.006, d.r * 0.85, 0.004), m.needle);
      needle.position.y = d.r * 0.36;
      needlePivot.add(needle);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.012, 12), m.gold);
      cap.rotation.x = Math.PI / 2;
      needlePivot.add(cap);
      needlePivot.rotation.z = -2.2;
      g.add(needlePivot);
      this.gauges.push({ pivot: needlePivot, kind: d.r > 0.055 ? 'speed' : (d.x > CAR.seatX ? 'rpm' : 'temp'), r: d.r });
    }

    // centre touch screen
    this.screenCanvas = makeCanvas(512, 256);
    this.screenCtx = this.screenCanvas.getContext('2d');
    this.screenTex = canvasTexture(this.screenCanvas, { wrap: false, aniso: 8 });
    const screenBezel = new THREE.Mesh(roundedBoxGeo(0.34, 0.2, 0.035, 0.03), m.chrome);
    screenBezel.position.set(-0.06, 1.085, 0.74);
    g.add(screenBezel);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.15), new THREE.MeshBasicMaterial({ map: this.screenTex, color: new THREE.Color(1.15, 1.15, 1.15), toneMapped: true }));
    screen.position.set(-0.06, 1.085, 0.72);
    screen.rotation.y = Math.PI;
    g.add(screen);
    this.screenMesh = screen;
    this._drawScreen(0, true);

    // steering column & wheel
    const column = makeTube(V(CAR.seatX, 0.985, 0.68), V(CAR.seatX, 1.01, 0.42), 0.036, m.leatherBlack);
    g.add(column);
    this.steeringWheel = new THREE.Group();
    this.steeringWheel.position.set(CAR.seatX, 1.005, 0.47);
    this.steeringWheel.rotation.x = -0.30;
    g.add(this.steeringWheel);
    this.steeringSpin = new THREE.Group();
    this.steeringWheel.add(this.steeringSpin);
    const rimMat = m.leatherDark;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.025, 16, 44), rimMat);
    this.steeringSpin.add(rim);
    const rimAccent = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.008, 8, 44), m.gold);
    rimAccent.position.z = 0.013;
    this.steeringSpin.add(rimAccent);
    const spokeL = new THREE.Mesh(roundedBoxGeo(0.15, 0.028, 0.026, 0.012), m.chrome);
    spokeL.position.set(0.092, -0.005, 0);
    const spokeR = spokeL.clone();
    spokeR.position.x = -0.092;
    const spokeD = new THREE.Mesh(roundedBoxGeo(0.028, 0.13, 0.026, 0.012), m.chrome);
    spokeD.position.set(0, -0.095, 0);
    this.steeringSpin.add(spokeL, spokeR, spokeD);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.045, 24), m.blackTrim);
    hub.rotation.x = Math.PI / 2;
    hub.position.z = -0.018;
    this.steeringSpin.add(hub);
    const emblemMat = new THREE.MeshBasicMaterial({ map: makeEmblemTexture(), transparent: true, toneMapped: true });
    const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.04, 24), emblemMat);
    emblem.position.z = 0.012;
    emblem.rotation.y = Math.PI;
    this.steeringSpin.add(emblem);
    const marker = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.05, 0.012), m.gold);
    marker.position.set(0, 0.174, 0.028);
    this.steeringSpin.add(marker);
    // paddle shifters behind the wheel
    for (const s of [-1, 1]) {
      const paddle = new THREE.Mesh(roundedBoxGeo(0.035, 0.13, 0.015, 0.008), m.chrome);
      paddle.position.set(s * 0.105, 0.015, -0.04);
      this.steeringWheel.add(paddle);
    }

    // centre tunnel / console
    const tunnel = new THREE.Mesh(roundedBoxGeo(0.28, 0.34, 1.42, 0.07), m.leatherDark);
    tunnel.position.set(0, 0.67, -0.05);
    g.add(tunnel);
    const consoleTop = new THREE.Mesh(roundedBoxGeo(0.23, 0.03, 1.08, 0.02), m.wood);
    consoleTop.position.set(0, 0.855, -0.02);
    g.add(consoleTop);
    const shifterStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.13, 12), m.chrome);
    shifterStem.position.set(0.0, 0.92, 0.15);
    g.add(shifterStem);
    const shifterKnob = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12), m.leather);
    shifterKnob.position.set(0.0, 0.985, 0.15);
    shifterKnob.scale.set(1, 0.85, 1);
    g.add(shifterKnob);
    // engine start button on the console
    const startRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 24), m.chrome);
    startRing.rotation.x = Math.PI / 2;
    startRing.position.set(-0.06, 0.873, 0.32);
    g.add(startRing);
    const startBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 20), m.startButton);
    startBtn.position.set(-0.06, 0.878, 0.32);
    g.add(startBtn);
    this.startButton = startBtn;
    // cup holder recesses
    for (const z of [-0.15, -0.35]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.008, 8, 20), m.chrome);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.872, z);
      g.add(ring);
    }

    // pedals in the footwell
    for (const [px, pw] of [[0.27, 0.09], [0.50, 0.1], [0.67, 0.08]]) {
      const pedal = new THREE.Mesh(roundedBoxGeo(pw, 0.15, 0.03, 0.012), m.pedal);
      pedal.position.set(px, 0.60, 0.63);
      pedal.rotation.x = -0.5;
      g.add(pedal);
    }

    // rear view mirror
    const mirrorStem = makeTube(V(0, 1.35, 0.35), V(0, 1.315, 0.5), 0.012, m.blackTrim);
    g.add(mirrorStem);
    const mirrorBody = new THREE.Mesh(roundedBoxGeo(0.26, 0.075, 0.04, 0.025), m.blackTrim);
    mirrorBody.position.set(0, 1.31, 0.52);
    g.add(mirrorBody);
    const mirrorFace = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.056), m.mirrorGlass);
    mirrorFace.position.set(0, 1.31, 0.497);
    mirrorFace.rotation.y = Math.PI;
    g.add(mirrorFace);

    // rear shelf
    const shelf = new THREE.Mesh(roundedBoxGeo(1.4, 0.05, 0.55, 0.02), m.leatherBlack);
    shelf.position.set(0, 0.94, -1.08);
    g.add(shelf);
    // subtle cabin trim arcs
    for (const s of [-1, 1]) {
      const doorTop = new THREE.Mesh(roundedBoxGeo(0.05, 0.045, 1.0, 0.015), m.leatherDark);
      doorTop.position.set(s * 0.84, 1.0, -0.12);
      g.add(doorTop);
    }

    // warm cabin lamp: gives the leather, gauges and pelican a soft interior glow
    const cabinLight = new THREE.PointLight(0xffb985, 0.55, 3.6, 2.0);
    cabinLight.position.set(0.0, 1.24, 0.14);
    g.add(cabinLight);
    this.cabinLight = cabinLight;

    // hide interior from shadow pass
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  }

  _drawScreen(speedKmh, auto) {
    if (!this.screenCtx) return;
    const c = this.screenCtx;
    const W = 512, H = 256;
    c.fillStyle = '#050b12';
    c.fillRect(0, 0, W, H);
    const grd = c.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, 'rgba(12,36,48,0.95)');
    grd.addColorStop(0.55, 'rgba(8,16,26,0.95)');
    grd.addColorStop(1, 'rgba(36,20,18,0.95)');
    c.fillStyle = grd;
    c.fillRect(0, 0, W, H);
    // road graphic
    c.strokeStyle = 'rgba(255,175,95,0.85)';
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(335, 256);
    c.bezierCurveTo(335, 190, 250, 170, 262, 92);
    c.bezierCurveTo(268, 52, 315, 40, 355, 0);
    c.stroke();
    c.strokeStyle = 'rgba(120,225,235,0.45)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(340, 256);
    c.bezierCurveTo(340, 190, 256, 170, 268, 92);
    c.bezierCurveTo(274, 52, 321, 40, 361, 0);
    c.stroke();
    // title
    c.fillStyle = 'rgba(255,225,185,0.65)';
    c.font = `600 17px ${FONTS.FONT_SANS}`;
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    drawTrackedTextLeft(c, 'PELICAN  OS', 26, 34, 2.5);
    // speed
    c.fillStyle = '#fff0df';
    c.font = `600 92px ${FONTS.FONT_MONO}`;
    c.textAlign = 'left';
    c.fillText(String(Math.round(speedKmh)), 24, 122);
    c.fillStyle = 'rgba(255,180,105,0.8)';
    c.font = `600 21px ${FONTS.FONT_SANS}`;
    c.fillText('KM/H', 30, 176);
    // mode pill
    const pillColor = auto ? '#7de3c8' : '#ff8b62';
    c.fillStyle = auto ? 'rgba(30,95,82,0.7)' : 'rgba(100,40,28,0.7)';
    roundRect2(c, 26, 200, 176, 34, 17);
    c.fill();
    c.fillStyle = pillColor;
    c.font = `700 17px ${FONTS.FONT_SANS}`;
    c.textAlign = 'center';
    c.fillText(auto ? '●  AUTOPILOT' : '●  MANUAL DRIVE', 114, 218);
    c.fillStyle = 'rgba(255,235,210,0.45)';
    c.font = `500 15px ${FONTS.FONT_MONO}`;
    c.textAlign = 'left';
    c.fillText('OCEAN DRIVE  ·  07', 30, 250);
    // fake minimap dots
    c.fillStyle = 'rgba(255,205,150,0.7)';
    for (let i = 0; i < 5; i++) c.fillRect(436, 30 + i * 18, 4, 8);
    this.screenTex.needsUpdate = true;
  }

  /* ---------------- wheels ---------------- */
  _buildWheels() {
    const m = this.mats;
    this.wheels = [];
    const makeWheel = (x, z, front, side) => {
      const steer = new THREE.Group();
      steer.position.set(x, CAR.wheelRadius, z);
      this.root.add(steer);
      const spin = new THREE.Group();
      steer.add(spin);
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.092, 18, 48), m.tire);
      tire.rotation.y = Math.PI / 2;
      spin.add(tire);
      const sidewall = tire.clone();
      sidewall.scale.set(1.0, 0.99, 0.8);
      spin.add(sidewall);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.238, 0.238, 170 / 1000, 36), m.rim);
      rim.rotation.z = Math.PI / 2;
      spin.add(rim);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.011, 8, 40), m.chrome);
      lip.rotation.y = Math.PI / 2;
      spin.add(lip);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.198, 0.016, 32), m.disc);
      disc.rotation.z = Math.PI / 2;
      spin.add(disc);
      // 10-spoke turbine
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.Mesh(roundedBoxGeo(0.028, 0.43, 0.042, 0.012), m.rim);
        spoke.rotation.x = (i / 5) * Math.PI;
        spoke.position.x = side * 0.012;
        spin.add(spoke);
      }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.21, 20), m.chrome);
      hub.rotation.z = Math.PI / 2;
      spin.add(hub);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 16), m.gold);
      cap.rotation.z = Math.PI / 2;
      spin.add(cap);
      // brake caliper (does not spin, sits inside the wheel)
      const caliper = new THREE.Mesh(roundedBoxGeo(0.055, 0.17, 0.11, 0.02), new THREE.MeshStandardMaterial({ color: 0xc9983e, metalness: 0.7, roughness: 0.35 }));
      caliper.position.set(side * 0.075, 0.055, -0.165);
      steer.add(caliper);
      spin.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
      this.wheels.push({ steer, spin, front, side });
    };
    makeWheel(CAR.trackHalf, CAR.frontZ, true, 1);
    makeWheel(-CAR.trackHalf, CAR.frontZ, true, -1);
    makeWheel(CAR.trackHalf, CAR.rearZ, false, 1);
    makeWheel(-CAR.trackHalf, CAR.rearZ, false, -1);
  }

  _buildLights() {
    // headlight spots & soft volumetric beams
    this.spotLights = [];
    this.beams = [];
    for (const s of [-1, 1]) {
      const spot = new THREE.SpotLight(0xffd2a0, 0, 60, 0.46, 0.75, 1.4);
      spot.position.set(s * 0.66, 0.7, 2.3);
      spot.target.position.set(s * 0.9, -0.1, 24);
      this.root.add(spot, spot.target);
      this.spotLights.push(spot);

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffd6a0, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: true,
      });
      const beam = new THREE.Mesh(new THREE.ConeGeometry(2.3, 12, 28, 1, true), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(s * 0.66, 0.68, 2.34 + 6.0);
      beam.renderOrder = 2;
      // Headlight cones are intentionally not added to the scene: at golden hour
      // the additive cones read as ghostly blobs, while the bloomed lenses and
      // the real SpotLights already sell the headlights beautifully.
      this.beams.push({ mesh: beam, mat: beamMat });
    }
    this.lightLevel = 0;
  }

  _buildPedals() {
    // placeholder hook for any extra mechanical update
  }

  /* ---------------- driving physics ---------------- */
  resetTo(x, z, heading = 0) {
    this.x = x;
    this.z = z;
    this.heading = heading;
    this.speed = 0;
    this.steer = 0;
    this.steerInput = 0;
    this.throttleInput = 0;
    this.brakeInput = 0;
    this.accel = 0;
    this.distance = 0;
    this.auto = true;
    this.doorOpen = 0;
    this.engineLevel = 0;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = heading;
    this._syncVisualImmediate();
  }

  _syncVisualImmediate() {
    this.body.rotation.set(0, 0, 0);
    this.body.position.y = 0;
    this.doorL.rotation.y = 0;
    this.doorR.rotation.y = 0;
    this.steeringSpin.rotation.z = 0;
    for (const w of this.wheels) { w.steer.rotation.y = 0; w.spin.rotation.x = 0; }
    for (const b of this.beams) { b.mat.opacity = 0; }
    for (const f of this.flameMeshes) { f.core.visible = false; f.outer.visible = false; }
    for (const spot of this.spotLights) spot.intensity = 0;
  }

  setCruisePreset(preset) {
    const presets = { breeze: 17, cruise: 28, blaze: 39 };
    this.cruisePreset = preset;
    this.cruiseSpeed = presets[preset] ?? 28;
  }

  setDoorOpen(amount) {
    this.doorOpen = clamp(amount, 0, 1);
  }

  /**
   * input: { auto, cruiseSpeed, throttle, brake, steer(+1 left), boost, handbrake }
   */
  update(dt, input) {
    this.time += dt;
    const prevSpeed = this.speed;
    const auto = input.auto;
    this.auto = auto;

    if (auto) {
      const targetSpeed = input.cruiseSpeed ?? this.cruiseSpeed;
      this.speed = damp(this.speed, targetSpeed, 0.5, dt);
      this.throttleInput = damp(this.throttleInput, targetSpeed > 1 ? 1 : 0, 3, dt);
      this.brakeInput = damp(this.brakeInput, 0, 4, dt);
      this.boost = damp(this.boost, 0, 4, dt);
      // gentle lane-keeping with a slow, filmic drift
      const laneTarget = ROAD.outerLane + Math.sin(this.z * 0.018 + 0.3) * 0.24;
      const desiredHeading = clamp((laneTarget - this.x) * 0.075, -0.085, 0.085);
      const steerCmd = clamp((desiredHeading - this.heading) * 2.8, -1, 1);
      this.steerInput = damp(this.steerInput, steerCmd, 3.0, dt);
      this.steer = this.steerInput;
      this.heading += this.steer * clamp(this.speed / 8, 0, 1) * 0.46 * dt;
      this.heading = damp(this.heading, desiredHeading, 1.8, dt);
      this.x += Math.sin(this.heading) * this.speed * dt;
      this.z += Math.cos(this.heading) * this.speed * dt;
      // No hard lane snap here: if the driver hands control back mid-lane, the
      // autopilot steers smoothly back to the outer lane instead of teleporting.
    } else {
      const steerTarget = clamp(input.steer ?? 0, -1, 1);
      const thr = clamp(input.throttle ?? 0, 0, 1);
      const brk = clamp(input.brake ?? 0, 0, 1);
      const boost = !!input.boost;
      this.throttleInput = damp(this.throttleInput, thr, 9, dt);
      this.brakeInput = damp(this.brakeInput, brk, 10, dt);
      this.steerInput = damp(this.steerInput, steerTarget, 5.5, dt);
      this.steer = this.steerInput;
      this.boost = damp(this.boost, boost && thr > 0.3 ? 1 : 0, 4, dt);

      if (this.throttleInput > 0.01) {
        if (this.speed < -0.4) {
          this.speed += 18 * this.throttleInput * dt;
        } else {
          const accel = (boost ? 16.5 : 8.8) * this.throttleInput;
          this.speed += accel * dt;
        }
      }
      if (this.brakeInput > 0.01) {
        if (this.speed > 0.4) {
          this.speed -= 20 * this.brakeInput * dt;
        } else {
          this.speed -= 6.0 * this.brakeInput * dt;
        }
      }
      if (input.handbrake) {
        this.speed = damp(this.speed, 0, 7, dt);
      }
      // rolling drag when coasting
      if (this.throttleInput < 0.01 && this.brakeInput < 0.01 && !input.handbrake) {
        const drag = 1.05 + this.speed * this.speed * 0.0014;
        const sgn = Math.sign(this.speed);
        this.speed -= sgn * Math.min(Math.abs(this.speed), drag * dt);
      }
      // boost overspeed bleeds off gently
      const top = boost ? 58 : 48;
      if (this.speed > top) this.speed = damp(this.speed, top, 1.5, dt);
      this.speed = clamp(this.speed, -8.0, 58.0);

      // steering & yaw
      if (Math.abs(this.speed) > 0.15) {
        const speedFactor = clamp(Math.abs(this.speed) / 8, 0, 1);
        // Speed-sensitive steering: slower, more planted hands at 150+ km/h.
        const steerGain = 0.5 / (1 + Math.abs(this.speed) * 0.028);
        this.heading += this.steer * speedFactor * steerGain * Math.sign(this.speed) * dt;
      } else {
        this.heading = damp(this.heading, 0, 3.5, dt);
      }
      if (Math.abs(this.steerInput) < 0.06) this.heading = damp(this.heading, 0, 0.75, dt);
      this.heading = clamp(this.heading, -0.36, 0.36);
      this.x += Math.sin(this.heading) * this.speed * dt;
      this.z += Math.cos(this.heading) * Math.sign(Math.abs(this.speed) > 0.001 ? 1 : 0) * Math.abs(this.speed) * dt;
      // soft road boundaries across the two right-hand lanes
      if (this.x < CAR.laneMin) {
        this.x = CAR.laneMin;
        if (this.heading > 0) { this.heading = damp(this.heading, 0, 6, dt); this.speed *= 0.985; }
      }
      if (this.x > CAR.laneMax) {
        this.x = CAR.laneMax;
        if (this.heading < 0) { this.heading = damp(this.heading, 0, 6, dt); this.speed *= 0.985; }
      }
    }

    this.accel = dt > 0 ? (this.speed - prevSpeed) / dt : 0;
    this.distance += this.speed * dt;

    // clamp x for auto
    this.x = clamp(this.x, CAR.laneMin, CAR.laneMax);
    this.root.position.set(this.x, 0, this.z);
    this.root.rotation.y = this.heading;
  }

  setEngine(level) {
    this.engineLevel = clamp(level, 0, 1);
  }

  /** visual updates, called every frame after update() */
  updateVisual(dt, time, { engineOn = true } = {}) {
    const m = this.mats;
    this.lightLevel = damp(this.lightLevel, engineOn ? 1 : 0, 4.5, dt);
    const L = this.lightLevel;

    // wheels
    const spinRate = this.speed / CAR.wheelRadius;
    for (const w of this.wheels) {
      w.spin.rotation.x += spinRate * dt;
      if (w.front) w.steer.rotation.y = damp(w.steer.rotation.y, this.steerInput * 0.48, 12, dt);
    }
    this.steeringSpin.rotation.z = -this.steerInput * 1.9;

    // doors
    const openAngle = this.doorOpen * CAR.doorOpenAngle;
    this.doorL.rotation.y = -openAngle;
    this.doorR.rotation.y = openAngle;

    // body roll & pitch
    const rollTarget = this.steerInput * clamp(Math.abs(this.speed) / 32, 0, 1) * 0.036 * Math.sign(this.speed || 1);
    const pitchTarget = clamp(this.accel * 0.0032, -0.028, 0.03);
    this._roll = damp(this._roll, rollTarget, 5, dt);
    this._pitch = damp(this._pitch, pitchTarget, 4, dt);
    this.body.rotation.z = this._roll;
    this.body.rotation.x = -this._pitch;
    const vib = 0.0016 * Math.sin(time * 64) * L + 0.0008 * Math.sin(time * 43 + 1) * clamp(Math.abs(this.speed) / 30, 0, 1);
    this.body.position.y = vib;

    // lights
    const brakeV = this.brakeInput;
    this.brakeVis = damp(this.brakeVis, brakeV, 10, dt);
    for (const lens of this.headLenses) {
      lens.material.emissiveIntensity = lerp(0.12, 9.0, L);
    }
    for (const inner of this.headInners) {
      inner.material.emissiveIntensity = lerp(0.1, 14.0, L);
    }
    for (const drl of this.drls) {
      // shared material so one update is enough, but keep it explicit
      drl.material.emissiveIntensity = lerp(0.7, 4.0, L);
    }
    m.tail.emissiveIntensity = lerp(0.45, 2.4, L) + this.brakeVis * 4.8;
    this.rearRefl.material.emissiveIntensity = lerp(0.35, 1.6, L) + this.brakeVis * 2.5;
    m.startButton.emissiveIntensity = 0.4 + 0.5 * Math.sin(time * 3.2) * 0.5 + 0.5 + L * 0.8;

    for (let i = 0; i < this.spotLights.length; i++) {
      this.spotLights[i].intensity = L * 340;
    }
    for (const b of this.beams) {
      b.mat.opacity = L * (0.045 + 0.012 * Math.sin(time * 2.7 + 1.0));
    }

    // boost flames
    const flameOn = this.boost > 0.25 && !this.auto;
    for (let i = 0; i < this.flameMeshes.length; i++) {
      const fl = this.flameMeshes[i];
      fl.core.visible = flameOn;
      fl.outer.visible = flameOn;
      if (flameOn) {
        const f = 0.75 + 0.45 * Math.abs(Math.sin(time * 47 + i * 1.7)) * this.boost;
        fl.core.scale.set(1, f, 1);
        fl.outer.scale.set(1, f * 1.05, 1);
      }
    }

    // gauges
    const kmh = Math.abs(this.speed) * 3.6;
    const rpmFrac = clamp(0.11 + (kmh / 280) * 0.78 + (this.throttleInput * 0.08), 0, 1);
    const speedFrac = clamp(kmh / 280, 0, 1);
    const tempFrac = clamp(0.34 + L * 0.16 + Math.sin(time * 0.2) * 0.01, 0, 1);
    for (const g of this.gauges) {
      const f = g.kind === 'rpm' ? rpmFrac : g.kind === 'speed' ? speedFrac : tempFrac;
      g.pivot.rotation.z = lerp(-2.18, 2.18, f);
    }

    // centre screen refresh (5 Hz)
    this._screenTimer -= dt;
    if (this._screenTimer <= 0) {
      this._screenTimer = 0.2;
      this._drawScreen(kmh, this.auto);
    }

    // ambient brightness
    m.ambientWarm.color.setRGB(lerp(0.5, 2.2, L), lerp(0.32, 1.15, L), lerp(0.2, 0.5, L));
    m.ambient.color.setRGB(lerp(0.3, 0.9, L), lerp(0.45, 1.05, L), lerp(0.6, 1.25, L));
  }
}

/* ------------------------------------------------------------------ *
 *  helpers
 * ------------------------------------------------------------------ */
const _rbCache = new Map();
function roundedBoxGeo(w, h, d, r) {
  const key = `${w}|${h}|${d}|${r}`;
  let g = _rbCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.45));
    _rbCache.set(key, g);
  }
  return g;
}

function makeEmblemTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  drawCarEmblem(ctx, 64, 64, 60);
  return canvasTexture(c, { wrap: false });
}

function drawTrackedTextLeft(ctx, text, x, y, spacing) {
  let cx = x;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.textAlign = prev;
}

function roundRect2(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Helpers for the pelican driver pose. */
export function carSeatLocal(outPos) {
  outPos.set(CAR.seatX, CAR.seatRootY, CAR.seatZ);
  return outPos;
}

export function carFootTargetsLocal(outL, outR) {
  const S = CAR.seatScale;
  outL.set(0.17, (0.60 - CAR.seatRootY) / S, (0.63 - CAR.seatZ) / S);
  outR.set(-0.17, (0.60 - CAR.seatRootY) / S, (0.605 - CAR.seatZ) / S);
  return { left: outL, right: outR };
}

export const CAR_COCKPIT_EYE = V(CAR.seatX + 0.015, 1.275, -0.08);
export const CAR_COCKPIT_LOOK = V(CAR.seatX, 1.05, 2.0);
export const CAR_CABIN_EYE = V(2.50, 1.36, -0.22);
export const CAR_CABIN_LOOK = V(0.28, 1.16, 0.12);
