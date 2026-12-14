import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  clamp, lerp, rng, mesh, noShadow,
  UNIT_CYL, UNIT_CYL_HI,
  canvasTexture, makeCanvas, makeAsphaltTexture, makeConcreteTexture, makeStoneTexture, makeBikeLaneTexture,
  makeFacadeSet, makeBillboardTexture, makeRoadSignTexture, makeBikeIconTexture,
  roundRect,
} from './utils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const TILE = 96;
export const ROAD = {
  tile: TILE,
  halfWidth: 13.8,
  bikeCenter: -12.85,
  outerLane: -8.0,
  innerLane: -4.1,
  oncInner: 4.1,
  oncOuter: 8.1,
  curbOcean: -14.0,
  curbCity: 14.0,
  promenadeEdge: -19.76,
};

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function placeGeo(geometry, position = [0, 0, 0], rotation = null, scale = null) {
  const g = geometry.clone();
  const q = new THREE.Quaternion();
  if (rotation) q.setFromEuler(new THREE.Euler(rotation[0], rotation[1], rotation[2]));
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(position[0], position[1], position[2]),
    q,
    new THREE.Vector3(scale ? scale[0] : 1, scale ? scale[1] : 1, scale ? scale[2] : 1),
  );
  g.applyMatrix4(m);
  return g;
}

function tubeGeo(geometry, a, b, radius) {
  const g = geometry.clone();
  _v1.subVectors(b, a);
  const len = _v1.length();
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(_up, _v1.clone().normalize());
  const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(radius, len, radius));
  g.applyMatrix4(m);
  return g;
}

/** Palm frond geometry extending along +X with a raised spine and drooping tip. */
function makeFrondGeometry(length, width, droop, baseColor, tipColor) {
  const seg = 10;
  const positions = [];
  const colors = [];
  const uvs = [];
  const indices = [];
  const cBase = new THREE.Color(baseColor);
  const cTip = new THREE.Color(tipColor);
  const c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const cx = t * length;
    const cy = 0.62 * Math.sin(t * Math.PI * 0.82) - droop * t * t;
    const w = width * Math.pow(Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5), 0.7) * (1 - t * 0.72) + 0.03;
    for (let s = -1; s <= 1; s++) {
      const z = s * w;
      const y = cy - Math.abs(s) * 0.13 * w - t * t * 0.15;
      positions.push(cx, y, z);
      uvs.push(t, (s + 1) * 0.5);
      const shade = s === 0 ? 0.82 : 1.0;
      c.copy(cBase).lerp(cTip, Math.pow(t, 1.35));
      c.multiplyScalar(shade * (0.82 + t * 0.35));
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < seg; i++) {
    for (let k = 0; k < 2; k++) {
      const a = i * 3 + k;
      const b = a + 3;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function makeTrafficVehicle({ color = 0xb8b5ad, kind = 'car' } = {}) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0.6, clearcoat: 0.9, clearcoatRoughness: 0.12, envMapIntensity: 1.0 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x08131c, roughness: 0.08, metalness: 0.4, clearcoat: 1.0, envMapIntensity: 1.2 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0d, roughness: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.0, 3.2, 1.7) });
  const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 0.25, 0.12) });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.24, metalness: 0.95 });

  if (kind === 'bus') {
    const body = new THREE.Mesh(new RoundedBoxGeometry(2.55, 2.55, 9.2, 4, 0.3), paint);
    body.position.y = 1.65;
    g.add(body);
    const roof = new THREE.Mesh(new RoundedBoxGeometry(2.35, 0.25, 8.9, 3, 0.12), new THREE.MeshStandardMaterial({ color: 0xd7c7a5, roughness: 0.5 }));
    roof.position.y = 3.02;
    g.add(roof);
    // long lit window band
    const winMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.15, 0.62) });
    for (const side of [-1, 1]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 7.8), winMat);
      band.position.set(side * 1.285, 2.12, -0.15);
      g.add(band);
      const pillarDark = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.0, 8.0), glass);
      pillarDark.position.set(side * 1.27, 2.12, -0.15);
      pillarDark.scale.set(1, 1.0, 1.0);
      g.add(pillarDark);
      // window mullions
      for (let i = -3; i <= 3; i++) {
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.04, 0.14), paint);
        mullion.position.set(side * 1.33, 2.12, i * 1.1 - 0.15);
        g.add(mullion);
      }
    }
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.15, 0.07), glass);
    windshield.position.set(0, 2.22, 4.58);
    windshield.rotation.x = -0.08;
    g.add(windshield);
    const routeSign = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 0.07), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.5) }));
    routeSign.position.set(0, 2.8, 4.56);
    g.add(routeSign);
    for (const z of [-3.0, 2.9]) {
      for (const x of [-1.2, 1.2]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.3, 18), tireMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(x, 0.47, z);
        g.add(wheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 14), chrome);
        hub.rotation.z = Math.PI / 2;
        hub.position.copy(wheel.position);
        g.add(hub);
      }
    }
    for (const x of [-0.82, 0.82]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), headMat);
      hl.scale.set(1.2, 0.8, 0.6);
      hl.position.set(x, 0.95, 4.6);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.06), tailMat);
      tl.position.set(x, 1.1, -4.61);
      g.add(tl);
    }
    // destination glow
    const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.22), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.6, 0.5) }));
    dest.position.set(0, 2.75, 4.61);
    g.add(dest);
    return g;
  }

  const body = new THREE.Mesh(new RoundedBoxGeometry(1.82, 0.56, 4.35, 4, 0.24), paint);
  body.position.y = 0.62;
  g.add(body);
  const hood = new THREE.Mesh(new RoundedBoxGeometry(1.62, 0.16, 1.3, 3, 0.1), paint);
  hood.position.set(0, 0.91, 1.34);
  g.add(hood);
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.54, 0.5, 2.15, 3, 0.24), glass);
  cabin.position.set(0, 1.07, -0.25);
  g.add(cabin);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.28, 0.06, 1.35, 3, 0.04), paint);
  roof.position.set(0, 1.33, -0.34);
  g.add(roof);
  // side windows get bright reflections
  for (const side of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 1.55), new THREE.MeshStandardMaterial({ color: 0x23374e, roughness: 0.1, metalness: 0.5 }));
    strip.position.set(side * 0.782, 1.08, -0.26);
    strip.rotation.z = side * 0.12;
    g.add(strip);
  }
  for (const z of [-1.35, 1.36]) {
    for (const x of [-0.82, 0.82]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.23, 18), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.32, z);
      g.add(wheel);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.245, 14), chrome);
      hub.rotation.z = Math.PI / 2;
      hub.position.copy(wheel.position);
      g.add(hub);
    }
  }
  for (const x of [-0.6, 0.6]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), headMat);
    hl.scale.set(1.25, 0.72, 0.5);
    hl.position.set(x, 0.72, 2.15);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.05), tailMat);
    tl.position.set(x, 0.77, -2.18);
    g.add(tl);
  }
  const bumper = new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.16, 0.16, 2, 0.06), chrome);
  bumper.position.set(0, 0.4, -2.13);
  g.add(bumper);
  const flBumper = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.14, 0.14, 2, 0.06), chrome);
  flBumper.position.set(0, 0.4, 2.12);
  g.add(flBumper);
  return g;
}

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'road-tiles';
    scene.add(this.group);

    this.tiles = [];
    this.assignment = new Map(); // tileIndex -> slot group
    this.freeSlots = [];
    this.poolSize = 8;
    this.behind = 2;
    this.ahead = 5;

    this.traffic = [];
    this.trafficGroup = new THREE.Group();
    this.trafficGroup.name = 'traffic';
    scene.add(this.trafficGroup);

    this._initTextures();
    this._initMaterials();

    for (let i = 0; i < this.poolSize; i++) {
      const slot = this._buildTile(i);
      this.group.add(slot);
      this.tiles.push(slot);
    }
    this.freeSlots = [...this.tiles];
    this._initTraffic();
  }

  _initTextures() {
    const asphalt = makeAsphaltTexture();
    asphalt.repeat.set(5.5, 20);
    const bikeLane = makeBikeLaneTexture();
    bikeLane.repeat.set(1.6, 40);
    const concrete = makeConcreteTexture();
    concrete.repeat.set(5.2, 15);
    const concreteCity = concrete.clone();
    concreteCity.repeat.set(4.6, 15);
    concreteCity.needsUpdate = true;
    const stone = makeStoneTexture();
    stone.repeat.set(4, 18);
    const icon = makeBikeIconTexture();
    icon.center.set(0.5, 0.5);
    icon.rotation = Math.PI;

    this.tex = { asphalt, bikeLane, concrete, concreteCity, stone, icon };
    this.facades = makeFacadeSet();
    this.billboards = [0, 1, 2, 3, 4].map((k) => makeBillboardTexture(k));
    this.roadSignTex = makeRoadSignTexture();
    this.frondGeos = [
      makeFrondGeometry(3.5, 0.42, 1.15, 0x163f2b, 0x6e7a36),
      makeFrondGeometry(4.3, 0.5, 1.5, 0x143a29, 0x79813a),
      makeFrondGeometry(2.9, 0.38, 0.95, 0x1a4630, 0x5f7234),
      makeFrondGeometry(3.9, 0.46, 1.7, 0x123724, 0x6f7634),
    ];
  }

  _initMaterials() {
    const t = this.tex;
    const roadMat = new THREE.MeshStandardMaterial({
      map: t.asphalt, color: 0xffffff, roughness: 0.46, metalness: 0.34, envMapIntensity: 0.55,
    });
    const bikeLaneMat = new THREE.MeshStandardMaterial({ map: t.bikeLane, roughness: 0.86, metalness: 0.02 });
    const concreteMat = new THREE.MeshStandardMaterial({ map: t.concrete, color: 0xdad3c6, roughness: 0.82, metalness: 0.02 });
    const concreteCityMat = new THREE.MeshStandardMaterial({ map: t.concreteCity, color: 0xcfc8bc, roughness: 0.84, metalness: 0.02 });
    const plazaMat = new THREE.MeshStandardMaterial({ color: 0x1c202a, roughness: 0.86, metalness: 0.05 });
    const seaWallMat = new THREE.MeshStandardMaterial({ color: 0x5e5a5c, roughness: 0.9 });
    const whitePaint = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.62, metalness: 0.0 });
    const yellowPaint = new THREE.MeshStandardMaterial({ color: 0xe2ae3f, roughness: 0.62, metalness: 0.0 });
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xbab2a4, roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x25262d, roughness: 0.42, metalness: 0.85, envMapIntensity: 0.9 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xa58455, roughness: 0.35, metalness: 0.8, envMapIntensity: 0.9 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x594334, roughness: 0.95 });
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.95 });
    const frondMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.25 });
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 3.0, 1.45) });
    const neonWarm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.0, 2.2, 0.7) });
    const neonCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 3.4, 4.0) });
    const neonRose = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.0, 1.1, 2.3) });
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 0.35, 0.2) });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x141720, roughness: 0.8, metalness: 0.2 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6a4329, roughness: 0.8 });
    const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x153526, roughness: 0.95 });
    const glassRailMat = new THREE.MeshPhysicalMaterial({ color: 0x9fcfdf, roughness: 0.05, metalness: 0.0, transparent: true, opacity: 0.17, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.1 });
    const iconMat = new THREE.MeshBasicMaterial({ map: t.icon, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: true });
    const signMat = new THREE.MeshStandardMaterial({ map: this.roadSignTex, roughness: 0.55, metalness: 0.15, emissive: 0x0c1b13, emissiveIntensity: 0.6, side: THREE.DoubleSide });

    const facadeMats = this.facades.map((f) => new THREE.MeshStandardMaterial({
      map: f.map,
      emissiveMap: f.emissiveMap,
      emissive: 0xffffff,
      emissiveIntensity: 0.95,
      roughness: 0.42,
      metalness: 0.36,
      envMapIntensity: 0.6,
    }));

    const billboardMats = this.billboards.map((tex) => new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0xffffff,
      emissiveIntensity: 0.82,
      roughness: 0.5,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }));

    this.mats = {
      road: roadMat, bikeLane: bikeLaneMat, concrete: concreteMat, concreteCity: concreteCityMat,
      plaza: plazaMat, seaWall: seaWallMat, whitePaint, yellowPaint, curb: curbMat, metal, brass,
      trunk: trunkMat, crown: crownMat, frond: frondMat, lamp: lampMat, neonWarm, neonCyan, neonRose,
      beacon: beaconMat, roof: roofMat, wood: woodMat, hedge: hedgeMat, glassRail: glassRailMat,
      icon: iconMat, sign: signMat, facades: facadeMats, billboards: billboardMats,
    };
  }

  *walk(y, bucketName, geometry, material, position = [0, 0, 0], rotation = null, scale = null) {
    // Included for API symmetry; tiles use local buckets directly.
    yield null;
  }

  _bucket(buckets, material) {
    let arr = buckets.get(material);
    if (!arr) {
      arr = [];
      buckets.set(material, arr);
    }
    return arr;
  }

  _buildTile(slotIndex) {
    const rand = rng(7919 * (slotIndex + 3) + 17);
    const g = new THREE.Group();
    g.name = `tile-slot-${slotIndex}`;
    const buckets = new Map();
    const add = (material, geometry) => {
      this._bucket(buckets, material).push(geometry);
    };
    const m = this.mats;

    // ---------- road surface & ground strips ----------
    const road = new THREE.Mesh(new THREE.PlaneGeometry(27.6, TILE), m.road);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, TILE / 2);
    road.receiveShadow = true;
    g.add(road);

    const bikeLane = new THREE.Mesh(new THREE.PlaneGeometry(1.9, TILE), m.bikeLane);
    bikeLane.rotation.x = -Math.PI / 2;
    bikeLane.position.set(ROAD.bikeCenter, 0.008, TILE / 2);
    bikeLane.receiveShadow = true;
    g.add(bikeLane);

    // ocean-side promenade
    const prom = new THREE.Mesh(new THREE.BoxGeometry(5.76, 0.24, TILE), m.concrete);
    prom.position.set(-16.88, 0.10, TILE / 2);
    prom.receiveShadow = true;
    g.add(prom);
    // city-side sidewalk
    const sideCity = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, TILE), m.concreteCity);
    sideCity.position.set(16.3, 0.10, TILE / 2);
    sideCity.receiveShadow = true;
    g.add(sideCity);
    // city plaza/base
    const plaza = new THREE.Mesh(new THREE.BoxGeometry(72, 0.24, TILE), m.plaza);
    plaza.position.set(18.6 + 36, 0.03, TILE / 2);
    plaza.receiveShadow = true;
    g.add(plaza);
    // low sea wall above and below the promenade
    const seaWall = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.5, TILE), m.seaWall);
    seaWall.position.set(-19.86, -0.55, TILE / 2);
    g.add(seaWall);
    // curbs
    add(m.curb, placeGeo(new THREE.BoxGeometry(0.26, 0.18, TILE), [-14.0, 0.11, TILE / 2]));
    add(m.curb, placeGeo(new THREE.BoxGeometry(0.26, 0.18, TILE), [14.0, 0.11, TILE / 2]));

    // ---------- lane markings ----------
    const markY = 0.018;
    const planeMark = new THREE.PlaneGeometry(1, 1);
    planeMark.rotateX(-Math.PI / 2);
    const line = (mat, x, z, w, l) => add(mat, placeGeo(planeMark, [x, markY, z], null, [w, 1, l]));
    // edge lines
    line(m.whitePaint, -11.72, TILE / 2, 0.15, TILE);
    line(m.whitePaint, 13.35, TILE / 2, 0.15, TILE);
    // double yellow centre
    line(m.yellowPaint, -0.11, TILE / 2, 0.13, TILE);
    line(m.yellowPaint, 0.11, TILE / 2, 0.13, TILE);
    // dashed lane dividers
    for (let z = 2; z < TILE; z += 12) {
      line(m.whitePaint, -6.0, z + 2.6, 0.14, 5.0);
      line(m.whitePaint, 6.0, z + 2.6, 0.14, 5.0);
    }

    // ---------- icon decals on bike lane ----------
    const iconGeo = new THREE.PlaneGeometry(1.18, 2.36);
    iconGeo.rotateX(-Math.PI / 2);
    for (const z of [17, 49, 81]) add(m.icon, placeGeo(iconGeo, [ROAD.bikeCenter, 0.021, z]));

    // ---------- promenade glass balustrade ----------
    const railX = -19.28;
    for (let z = 0.9; z < TILE; z += 4.8) {
      add(m.metal, placeGeo(new THREE.BoxGeometry(0.075, 1.08, 0.075), [railX, 0.76, z]));
      add(m.metal, placeGeo(new THREE.BoxGeometry(0.11, 0.05, 4.74), [railX, 1.30, z + 2.37]));
      add(m.glassRail, placeGeo(new THREE.BoxGeometry(0.025, 0.92, 4.62), [railX, 0.78, z + 2.37]));
      add(m.metal, placeGeo(new THREE.BoxGeometry(0.04, 0.05, 4.7), [railX, 0.29, z + 2.37]));
    }

    // ---------- benches & planters ----------
    const benchZ = 44 + rand() * 8;
    for (let i = 0; i < 3; i++) {
      add(m.wood, placeGeo(new THREE.BoxGeometry(0.15, 0.055, 2.3), [-15.35 - i * 0.16, 0.6, benchZ]));
    }
    for (let i = 0; i < 2; i++) {
      add(m.wood, placeGeo(new THREE.BoxGeometry(0.055, 0.14, 2.3), [-15.82, 0.88 + i * 0.22, benchZ], [0, 0, 0.18]));
    }
    for (const dz of [-0.92, 0.92]) {
      add(m.metal, placeGeo(new THREE.BoxGeometry(0.48, 0.38, 0.07), [-15.52, 0.36, benchZ + dz]));
      add(m.metal, placeGeo(new THREE.BoxGeometry(0.07, 0.68, 0.07), [-15.82, 0.58, benchZ + dz]));
    }
    // planters with clipped hedges along city sidewalk
    for (let i = 0; i < 3; i++) {
      const pz = 12 + i * 30 + rand() * 4;
      add(m.metal, placeGeo(new THREE.BoxGeometry(0.9, 0.45, 5.2), [18.35, 0.46, pz]));
      add(m.hedge, placeGeo(new THREE.BoxGeometry(0.78, 0.68, 4.9), [18.35, 0.95, pz]));
    }

    // ---------- palm trees ----------
    const trunkGeo = new THREE.CylinderGeometry(0.72, 1.0, 1, 8);
    const palmPositions = [10 + rand() * 5, 42 + rand() * 6, 72 + rand() * 8];
    for (const pz of palmPositions) {
      const baseX = -16.35 + (rand() - 0.5) * 0.5;
      const height = 7.2 + rand() * 3.2;
      const lean = 0.9 + rand() * 0.9;
      const segs = 7;
      let prev = new THREE.Vector3(baseX, 0.22, pz);
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const next = new THREE.Vector3(baseX - Math.pow(t, 1.7) * lean, 0.22 + t * height, pz + Math.sin(t * 2.0 + rand() * 0.3) * 0.12);
        const rBottom = lerp(0.24, 0.125, (i - 1) / segs);
        const rTop = lerp(0.24, 0.125, t);
        const geo = trunkGeo.clone();
        const dir = new THREE.Vector3().subVectors(next, prev);
        const len = dir.length();
        const q = new THREE.Quaternion().setFromUnitVectors(_up, dir.clone().normalize());
        const mat4 = new THREE.Matrix4().compose(prev.clone().addScaledVector(dir, 0.5), q, new THREE.Vector3(rBottom, len, rBottom));
        geo.applyMatrix4(mat4);
        add(m.trunk, geo);
        prev = next;
      }
      // crown bulb
      add(m.crown, placeGeo(new THREE.SphereGeometry(0.42, 8, 6), [prev.x, prev.y + 0.02, prev.z]));
      // fronds
      const frondCount = 10 + Math.floor(rand() * 3);
      const baseAngle = rand() * Math.PI * 2;
      for (let i = 0; i < frondCount; i++) {
        const fg = this.frondGeos[Math.floor(rand() * this.frondGeos.length)];
        const angle = baseAngle + (i / frondCount) * Math.PI * 2 + (rand() - 0.5) * 0.35;
        const tilt = (rand() - 0.5) * 0.34;
        const scale = 0.82 + rand() * 0.34;
        const geo = fg.clone();
        geo.applyMatrix4(new THREE.Matrix4().compose(
          new THREE.Vector3(prev.x, prev.y, prev.z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, angle, tilt)),
          new THREE.Vector3(scale, scale, scale),
        ));
        add(m.frond, geo);
      }
      // a couple of warm up-lights in the palm crown (as tiny emissive lanterns)
      if (rand() < 0.4) {
        add(m.neonWarm, placeGeo(new THREE.SphereGeometry(0.06, 6, 5), [prev.x + 0.3, prev.y - 0.4, prev.z + 0.2]));
      }
    }

    // ---------- street lamps ----------
    const lampPositions = [
      { x: -14.55, z: 26, side: 1, h: 5.6 },
      { x: -14.55, z: 74, side: 1, h: 5.6 },
      { x: 14.55, z: 8, side: -1, h: 5.8 },
      { x: 14.55, z: 56, side: -1, h: 5.8 },
    ];
    for (const L of lampPositions) {
      add(m.metal, placeGeo(new THREE.CylinderGeometry(0.13, 0.2, 0.5, 10), [L.x, 0.38, L.z]));
      add(m.metal, placeGeo(new THREE.CylinderGeometry(0.065, 0.1, L.h, 10), [L.x, 0.25 + L.h / 2, L.z]));
      // gently curved arm (three short cylinders)
      const pts = [
        new THREE.Vector3(L.x, 0.25 + L.h, L.z),
        new THREE.Vector3(L.x + L.side * 0.45, 0.25 + L.h + 0.35, L.z),
        new THREE.Vector3(L.x + L.side * 1.05, 0.25 + L.h + 0.48, L.z),
        new THREE.Vector3(L.x + L.side * 1.65, 0.25 + L.h + 0.42, L.z),
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        add(m.metal, tubeGeo(UNIT_CYL_HI, pts[i], pts[i + 1], 0.055));
      }
      add(m.metal, placeGeo(new THREE.BoxGeometry(0.62, 0.1, 0.26), [pts[3].x + L.side * 0.12, pts[3].y - 0.06, L.z]));
      add(m.lamp, placeGeo(new THREE.BoxGeometry(0.46, 0.075, 0.19), [pts[3].x + L.side * 0.12, pts[3].y - 0.13, L.z]));
    }

    // ---------- buildings ----------
    const frontDefs = [
      { z: 16, w: 29, front: 21.2 + rand() * 1.2, depth: 15 + rand() * 4, h: 24 + rand() * 16, kind: Math.floor(rand() * 10) },
      { z: 48, w: 31, front: 21.8 + rand() * 1.4, depth: 15 + rand() * 5, h: 38 + rand() * 24, kind: Math.floor(rand() * 10) },
      { z: 80, w: 29, front: 21.0 + rand() * 1.6, depth: 14 + rand() * 4, h: 28 + rand() * 18, kind: Math.floor(rand() * 10) },
    ];
    const box = new THREE.BoxGeometry(1, 1, 1);
    const buildTower = (def, isBack) => {
      const xCenter = def.front + def.depth / 2;
      const facadeMat = m.facades[def.kind];
      add(facadeMat, placeGeo(box, [xCenter, 0.15 + def.h / 2, def.z], null, [def.depth, def.h, def.w]));
      add(m.roof, placeGeo(box, [xCenter, def.h + 0.4, def.z], null, [def.depth + 0.5, 0.5, def.w + 0.5]));
      // stepped art-deco crown on some towers
      if (def.h > 40 && rand() < 0.72) {
        const tierH = 5 + rand() * 7;
        add(facadeMat, placeGeo(box, [xCenter + rand() * 1.5, def.h + 0.65 + tierH / 2, def.z], null, [def.depth * 0.6, tierH, def.w * 0.6]));
        add(m.roof, placeGeo(box, [xCenter, def.h + tierH + 0.95, def.z], null, [def.depth * 0.62, 0.4, def.w * 0.62]));
      }
      // rooftop mechanical plant
      add(m.roof, placeGeo(box, [xCenter + def.depth * 0.12, def.h + 1.35, def.z - def.w * 0.18], null, [def.depth * 0.32, 1.6, def.w * 0.24]));
      // antenna & beacon
      const topY = def.h + 2.1 + (rand() * 4);
      add(m.metal, placeGeo(new THREE.CylinderGeometry(0.09, 0.14, 6, 6), [xCenter - def.depth * 0.15, def.h + 3.0, def.z + def.w * 0.14]));
      add(m.beacon, placeGeo(new THREE.SphereGeometry(0.24, 8, 6), [xCenter - def.depth * 0.15, def.h + 6.1, def.z + def.w * 0.14]));
      if (isBack) return;
      // vertical neon strips near the facade corners
      if (rand() < 0.7) {
        const neon = rand() < 0.45 ? m.neonCyan : (rand() < 0.55 ? m.neonWarm : m.neonRose);
        const stripH = def.h * (0.45 + rand() * 0.3);
        const sx = def.front - 0.14;
        add(neon, placeGeo(box, [sx, def.h * 0.55, def.z - def.w * 0.5 + 0.55], null, [0.18, stripH, 0.18]));
        if (rand() < 0.55) add(neon, placeGeo(box, [sx, def.h * 0.55, def.z + def.w * 0.5 - 0.55], null, [0.18, stripH, 0.18]));
      }
    };
    for (const def of frontDefs) buildTower(def, false);
    // back towers for skyline depth
    const backCount = 2;
    for (let i = 0; i < backCount; i++) {
      const def = {
        z: 30 + i * 36 + rand() * 8,
        w: 21 + rand() * 9,
        front: 41 + rand() * 10,
        depth: 18 + rand() * 5,
        h: 58 + rand() * 42,
        kind: Math.floor(rand() * 10),
      };
      buildTower(def, true);
    }

    // ---------- billboards ----------
    const signIndex = (slotIndex * 2 + 1) % 5;
    const signW = 11.5, signH = 5.75;
    const signDefs = [
      { tex: signIndex, y: 0.58, z: 48, x: 21.6, building: frontDefs[1] },
      { tex: (signIndex + 2) % 5, y: 0.62, z: 16, x: 21.0, building: frontDefs[0] },
    ];
    for (const s of signDefs) {
      const b = s.building;
      const top = b.h;
      let cy = Math.min(Math.max(b.h * 0.56, 9.5), top - signH * 0.5 - 2.2);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(signW, signH), m.billboards[s.tex]);
      plane.rotation.y = -Math.PI / 2;
      plane.position.set(b.front - 0.32, cy, s.z);
      g.add(plane);
      // frame & mounts
      add(m.metal, placeGeo(box, [b.front - 0.18, cy, s.z], null, [0.18, signH + 0.45, signW + 0.45]));
      add(m.metal, placeGeo(box, [b.front - 0.36, cy + signH * 0.5 + 0.2, s.z], null, [0.16, 0.16, signW + 0.2]));
      add(m.metal, placeGeo(box, [b.front - 0.36, cy - signH * 0.5 - 0.2, s.z], null, [0.16, 0.16, signW + 0.2]));
    }

    // ---------- overhead road sign gantry ----------
    if (slotIndex % 2 === 0) {
      const gz = 66;
      const postL = -14.5, postR = 14.5;
      add(m.metal, placeGeo(new THREE.CylinderGeometry(0.16, 0.2, 6.6, 10), [postL, 3.4, gz]));
      add(m.metal, placeGeo(new THREE.CylinderGeometry(0.16, 0.2, 6.6, 10), [postR, 3.4, gz]));
      add(m.metal, tubeGeo(UNIT_CYL_HI, new THREE.Vector3(postL, 6.7, gz), new THREE.Vector3(postR, 6.7, gz), 0.13));
      add(m.metal, tubeGeo(UNIT_CYL_HI, new THREE.Vector3(postL, 6.2, gz), new THREE.Vector3(-2.8, 6.2, gz), 0.06));
      const signBig = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 2.62), m.sign);
      signBig.rotation.y = Math.PI;
      signBig.position.set(-3.0, 6.2, gz - 0.16);
      g.add(signBig);
      add(m.metal, placeGeo(box, [-3.0, 6.2, gz - 0.05], null, [8.6, 2.82, 0.12]));
      // small secondary sign
      const smallC = makeCanvas(512, 160);
      const c = smallC.getContext('2d');
      c.fillStyle = '#0c4a35'; c.fillRect(0, 0, 512, 160);
      c.strokeStyle = '#f2eee1'; c.lineWidth = 5; roundRect(c, 9, 9, 494, 142, 16); c.stroke();
      c.fillStyle = '#f3f0e5'; c.textAlign = 'center'; c.font = '700 56px "Manrope", sans-serif';
      c.fillText('OCEAN DRIVE', 256, 82);
      c.font = '600 30px "Manrope", sans-serif'; c.fillStyle = '#f0d08b'; c.fillText('EXIT  07', 256, 126);
      const tex = canvasTexture(smallC, { wrap: false, aniso: 16 });
      const smallMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x0a1510, emissiveIntensity: 0.5 });
      const smallSign = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.25), smallMat);
      smallSign.rotation.y = Math.PI;
      smallSign.position.set(7.8, 6.3, gz - 0.17);
      g.add(smallSign);
      add(m.metal, placeGeo(box, [7.8, 6.3, gz - 0.05], null, [4.2, 1.42, 0.12]));
      globalThis.__keepMats = globalThis.__keepMats || [];
      globalThis.__keepMats.push(tex, smallMat);
    }

    // ---------- merge all static geometry buckets ----------
    for (const [material, geos] of buckets) {
      if (!geos.length) continue;
      const merged = mergeGeometries(geos, false);
      if (!merged) {
        console.warn('[environment] merge failed for material', material);
        continue;
      }
      const msh = new THREE.Mesh(merged, material);
      if (material === m.glassRail) {
        msh.renderOrder = 3;
      }
      g.add(msh);
    }

    return g;
  }

  _initTraffic() {
    const defs = [
      // oncoming lanes
      { lane: ROAD.oncOuter, dir: -1, speed: 25.5, kind: 'bus', color: 0xc76a2d, offset: 48 },
      { lane: ROAD.oncOuter, dir: -1, speed: 27.0, color: 0xd8d3ca, offset: 122 },
      { lane: ROAD.oncOuter, dir: -1, speed: 29.0, color: 0x26324d, offset: 205 },
      { lane: ROAD.oncInner, dir: -1, speed: 30.0, color: 0xbb3a2f, offset: 80 },
      { lane: ROAD.oncInner, dir: -1, speed: 31.5, color: 0x171a22, offset: 165 },
      { lane: ROAD.oncInner, dir: -1, speed: 28.5, color: 0xd2b25c, offset: 250 },
      // same direction inner lane
      { lane: ROAD.innerLane, dir: 1, speed: 31.0, color: 0xbfc0bc, offset: 70 },
      { lane: ROAD.innerLane, dir: 1, speed: 35.0, color: 0x314a5a, offset: 200 },
    ];
    this.trafficSpan = 380;
    this.trafficBack = 95;
    this.trafficFront = 285;
    for (const d of defs) {
      const veh = makeTrafficVehicle(d);
      veh.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = true; } });
      this.trafficGroup.add(veh);
      this.traffic.push({
        ...d,
        obj: veh,
        z: d.offset,
        phase: Math.random() * 6.28,
      });
    }
  }

  _updateTraffic(dt, heroZ) {
    for (const car of this.traffic) {
      car.z += car.dir * car.speed * dt;
      if (car.z < heroZ - this.trafficBack) car.z += this.trafficSpan;
      if (car.z > heroZ + this.trafficFront) car.z -= this.trafficSpan;
      // gentle lane weave and body bob for life
      const lat = Math.sin(car.z * 0.025 + car.phase) * 0.12;
      car.obj.position.set(car.lane + lat, 0.0, car.z);
      car.obj.rotation.y = car.dir === 1 ? 0 : Math.PI;
      car.obj.rotation.z = Math.sin(car.z * 0.04 + car.phase) * 0.004;
    }
  }

  setTrafficVisible(visible) {
    this.trafficGroup.visible = visible;
  }

  /** Hide/show the same-direction inner-lane traffic (used while the camera crosses the lane). */
  setNearTrafficVisible(visible) {
    for (const car of this.traffic) {
      if (car.lane === ROAD.innerLane) car.obj.visible = visible;
    }
  }

  update(dt, heroZ, time = 0) {
    const base = Math.floor(heroZ / TILE);
    // Which tile indices should be resident?
    const wanted = [];
    for (let i = -this.behind; i <= this.ahead; i++) wanted.push(base + i);

    // release slots that are no longer needed
    for (const [idx, slot] of [...this.assignment.entries()]) {
      if (!wanted.includes(idx)) {
        this.assignment.delete(idx);
        this.freeSlots.push(slot);
      }
    }
    // assign free slots to missing tile indices
    for (const idx of wanted) {
      if (this._hasTile(idx)) continue;
      const slot = this.freeSlots.pop();
      if (!slot) continue;
      this.assignment.set(idx, slot);
      slot.position.z = idx * TILE;
      slot.userData.tileIndex = idx;
    }
    this._updateTraffic(dt, heroZ);
  }

  _hasTile(idx) {
    for (const key of this.assignment.keys()) if (key === idx) return true;
    return false;
  }

  resetForHero(heroZ) {
    // Re-seat all slots around a new hero position (used when restarting the film).
    const allSlots = [...this.tiles];
    this.assignment.clear();
    this.freeSlots = [];
    const base = Math.floor(heroZ / TILE);
    let i = 0;
    for (let k = -this.behind; k <= this.ahead && i < allSlots.length; k++, i++) {
      const slot = allSlots[i];
      const idx = base + k;
      this.assignment.set(idx, slot);
      slot.position.z = idx * TILE;
    }
    for (; i < allSlots.length; i++) this.freeSlots.push(allSlots[i]);
  }
}
