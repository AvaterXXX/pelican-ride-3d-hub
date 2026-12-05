import * as THREE from "three";

function mesh(geo, mat, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function strut(parent, ax, ay, az, bx, by, bz, radius, mat) {
  const a = new THREE.Vector3(ax, ay, az);
  const b = new THREE.Vector3(bx, by, bz);
  const d = b.clone().sub(a);
  const len = Math.max(d.length(), 0.001);
  const m = mesh(new THREE.CylinderGeometry(radius, radius, len, 7), mat, parent);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

function makeWheel(radius, tireMat, rimMat) {
  const pivot = new THREE.Group();
  const tire = mesh(new THREE.TorusGeometry(radius, radius * 0.15, 8, 20), tireMat, pivot);
  tire.rotation.y = Math.PI / 2;
  const rim = mesh(new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, 0.1, 14), rimMat, pivot);
  rim.rotation.z = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const spoke = mesh(new THREE.BoxGeometry(0.02, radius * 1.02, 0.025), rimMat, pivot);
    spoke.rotation.x = (i / 8) * Math.PI;
  }
  return pivot;
}

function glowSprite(hex, size) {
  if (typeof document === "undefined") return new THREE.Group();
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,0.95)");
  grd.addColorStop(0.25, hex);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  s.scale.set(size, size, 1);
  return s;
}

const dampK = (current, target, dt, lambda = 10) =>
  current + (target - current) * (1 - Math.exp(-dt * lambda));

export function createPelican() {
  const root = new THREE.Group();
  const hips = new THREE.Group();
  root.add(hips);

  const white = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.72, metalness: 0.02, envMapIntensity: 0.28 });
  const wingC = new THREE.MeshStandardMaterial({ color: 0xe7e2d6, roughness: 0.78, metalness: 0.02, envMapIntensity: 0.22 });
  const tipC = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.7, metalness: 0.05 });
  const beakC = new THREE.MeshStandardMaterial({ color: 0xff8616, roughness: 0.42, metalness: 0.05 });
  const pouchC = new THREE.MeshStandardMaterial({ color: 0xffb17a, roughness: 0.55, metalness: 0.02 });
  const legC = new THREE.MeshStandardMaterial({ color: 0xf07820, roughness: 0.58 });
  const scarfC = new THREE.MeshStandardMaterial({ color: 0x9d1c24, roughness: 0.6 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x4a2a1c, roughness: 0.55 });
  const lens = new THREE.MeshStandardMaterial({ color: 0xc8f4ff, roughness: 0.06, metalness: 0.85, envMapIntensity: 1 });
  const pupilC = new THREE.MeshStandardMaterial({ color: 0x090909, roughness: 0.3 });

  const body = mesh(new THREE.SphereGeometry(0.28, 18, 14), white, hips);
  body.scale.set(1.15, 0.95, 1.45);
  body.position.set(0, 0.34, 0.02);

  const neck = new THREE.Group();
  neck.position.set(0, 0.46, -0.12);
  hips.add(neck);
  const neckMesh = mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.28, 8), white, neck);
  neckMesh.position.set(0, 0.1, -0.08);
  neckMesh.rotation.x = 0.55;

  const head = new THREE.Group();
  head.position.set(0, 0.22, -0.2);
  neck.add(head);
  const headMesh = mesh(new THREE.SphereGeometry(0.13, 16, 12), white, head);
  headMesh.scale.set(1, 0.92, 1.15);

  const beak = mesh(new THREE.ConeGeometry(0.075, 0.62, 10), beakC, head);
  beak.rotation.x = -Math.PI / 2;
  beak.position.set(0, -0.02, -0.38);
  const bump = mesh(new THREE.SphereGeometry(0.045, 8, 8), beakC, head);
  bump.position.set(0, 0.045, -0.22);
  bump.scale.set(1, 0.7, 1.4);

  const pouch = mesh(new THREE.SphereGeometry(0.09, 12, 10), pouchC, head);
  pouch.position.set(0, -0.07, -0.32);
  pouch.scale.set(0.85, 0.45, 1.5);

  const headAnchor = new THREE.Object3D();
  head.add(headAnchor);
  const beakTip = new THREE.Object3D();
  beakTip.position.set(0, -0.02, -0.72);
  head.add(beakTip);

  const pupils = [];
  for (const sx of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.032, 10, 8), white, head);
    eye.position.set(0.055 * sx, 0.045, -0.1);
    const pupil = mesh(new THREE.SphereGeometry(0.016, 8, 8), pupilC, eye);
    pupil.position.z = -0.02;
    pupils.push(pupil);
    const goggle = mesh(new THREE.TorusGeometry(0.046, 0.01, 6, 12), leather, head);
    goggle.position.set(0.055 * sx, 0.045, -0.09);
    const glass = mesh(new THREE.CircleGeometry(0.04, 10), lens, head);
    glass.position.set(0.055 * sx, 0.045, -0.11);
  }
  const strap = mesh(new THREE.BoxGeometry(0.28, 0.025, 0.16), leather, head);
  strap.position.set(0, 0.05, 0.02);

  const tail = mesh(new THREE.ConeGeometry(0.08, 0.28, 8), wingC, hips);
  tail.rotation.x = Math.PI / 2;
  tail.position.set(0, 0.32, 0.48);

  function makeWing(side) {
    const pivot = new THREE.Group();
    pivot.position.set(0.18 * side, 0.42, -0.02);
    hips.add(pivot);
    for (let i = 0; i < 3; i++) {
      const feather = mesh(new THREE.BoxGeometry(0.5 - i * 0.08, 0.035, 0.14), i === 2 ? tipC : wingC, pivot);
      feather.position.set(side * (0.28 + i * 0.02), -0.01 * i, -0.05 + i * 0.11);
    }
    return pivot;
  }
  const wingL = makeWing(-1);
  const wingR = makeWing(1);

  function makeLeg(side) {
    const thigh = new THREE.Group();
    thigh.position.set(0.09 * side, 0.08, 0);
    hips.add(thigh);
    const thighMesh = mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.28, 6), legC, thigh);
    thighMesh.position.y = -0.14;
    const shin = new THREE.Group();
    shin.position.y = -0.28;
    thigh.add(shin);
    const shinMesh = mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.26, 6), legC, shin);
    shinMesh.position.y = -0.13;
    const foot = mesh(new THREE.SphereGeometry(0.08, 8, 6), legC, shin);
    foot.scale.set(1.1, 0.28, 1.7);
    foot.position.set(0, -0.28, -0.05);
    return { thigh, shin };
  }
  const legL = makeLeg(-1);
  const legR = makeLeg(1);

  const scarves = [];
  for (let i = 0; i < 3; i++) {
    const s = mesh(new THREE.BoxGeometry(0.08, 0.02, 0.22), scarfC, neck);
    s.position.set(0.02 * (i - 1), 0.02, 0.12 + i * 0.12);
    scarves.push(s);
  }

  let pose = "ride";
  let phase = 0;
  let blink = 2.2;

  function targets(p, ph) {
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const base = {
      hipsY: 0.58,
      hipsX: 0.22,
      thighL: 0,
      thighR: 0,
      shinL: -0.15,
      shinR: -0.15,
      wingLY: 0.35,
      wingRY: -0.35,
      wingLZ: 0.25,
      wingRZ: -0.25,
      neckX: -0.25,
    };
    if (p === "ride" || p === "sprint" || p === "wheelie" || p === "drift") {
      const lean = p === "sprint" ? 0.82 : p === "wheelie" ? 0.2 : p === "drift" ? 0.48 : 0.55;
      return {
        ...base,
        hipsY: 0.16,
        hipsX: lean,
        thighL: 0.45 + s * 0.9,
        thighR: 0.45 - s * 0.9,
        shinL: -0.85 + c * 0.25,
        shinR: -0.85 - c * 0.25,
        wingLY: 0.85,
        wingRY: -0.85,
        wingLZ: 0.55,
        wingRZ: -0.55,
        neckX: -0.45,
      };
    }
    if (p === "air") {
      const flap = Math.sin(ph * 2) * 0.35;
      return {
        ...base,
        hipsY: 0.2,
        hipsX: 0.15,
        thighL: 0.3,
        thighR: 0.15,
        shinL: -0.4,
        shinR: -0.3,
        wingLY: 0.05,
        wingRY: -0.05,
        wingLZ: flap,
        wingRZ: -flap,
        neckX: -0.1,
      };
    }
    if (p === "walk") {
      return {
        ...base,
        hipsY: 0.58 + Math.abs(s) * 0.035,
        hipsX: 0.16,
        thighL: s * 0.65,
        thighR: -s * 0.65,
        shinL: -0.2 - Math.max(0, -s) * 0.7,
        shinR: -0.2 - Math.max(0, s) * 0.7,
        wingLZ: 0.4 + s * 0.12,
        wingRZ: -0.4 - s * 0.12,
        neckX: -0.2,
      };
    }
    if (p === "drive") {
      return {
        ...base,
        hipsY: 0.1,
        hipsX: 0.38,
        thighL: 1.15,
        thighR: 1.15,
        shinL: -1.25,
        shinR: -1.25,
        wingLY: 0.15,
        wingRY: -0.15,
        wingLZ: 0.2,
        wingRZ: -0.2,
        neckX: -0.2,
      };
    }
    return base;
  }

  return {
    root,
    beakTip,
    headAnchor,
    pouch,
    setPose(name) {
      pose = name;
    },
    get pose() {
      return pose;
    },
    update(dt, speed = 0) {
      const rate = Math.abs(speed) * 1.6 + (pose === "walk" ? 7 : pose === "air" ? 8 : 2.2);
      phase += dt * rate;
      const t = targets(pose, phase);
      hips.position.y = dampK(hips.position.y, t.hipsY, dt, 8);
      hips.rotation.x = dampK(hips.rotation.x, t.hipsX, dt, 8);
      legL.thigh.rotation.x = dampK(legL.thigh.rotation.x, t.thighL, dt, 12);
      legR.thigh.rotation.x = dampK(legR.thigh.rotation.x, t.thighR, dt, 12);
      legL.shin.rotation.x = dampK(legL.shin.rotation.x, t.shinL, dt, 12);
      legR.shin.rotation.x = dampK(legR.shin.rotation.x, t.shinR, dt, 12);
      wingL.rotation.y = dampK(wingL.rotation.y, t.wingLY, dt, 8);
      wingR.rotation.y = dampK(wingR.rotation.y, t.wingRY, dt, 8);
      wingL.rotation.z = dampK(wingL.rotation.z, t.wingLZ, dt, 8);
      wingR.rotation.z = dampK(wingR.rotation.z, t.wingRZ, dt, 8);
      neck.rotation.x = dampK(neck.rotation.x, t.neckX, dt, 8);
      const flutter = 0.15 + Math.min(0.45, Math.abs(speed) * 0.03);
      scarves.forEach((s, i) => {
        s.rotation.z = Math.sin(phase * 1.4 + i) * flutter;
        s.rotation.x = Math.sin(phase * 1.1 + i * 0.7) * flutter;
      });
      pouch.scale.y = 0.45 + Math.sin(phase * 0.35) * 0.04;
      blink -= dt;
      const shut = blink < 0 && blink > -0.12;
      pupils.forEach((p) => {
        p.scale.y = shut ? 0.12 : 1;
      });
      if (blink < -0.12) blink = 2.2 + Math.random() * 2.4;
    },
  };
}

export function createBicycle() {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const hop = new THREE.Group();
  root.add(tilt);
  tilt.add(hop);

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1c6b45, metalness: 0.62, roughness: 0.32, envMapIntensity: 0.85 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xf3e6c8, metalness: 0.25, roughness: 0.4 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xded6c6, metalness: 0.8, roughness: 0.25 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x6b3a22, roughness: 0.62 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.4 });

  const wheelR = 0.34;
  const rear = makeWheel(wheelR, tireMat, rimMat);
  rear.position.set(0, wheelR, 0.7);
  hop.add(rear);
  const fork = new THREE.Group();
  fork.position.set(0, wheelR, -0.82);
  hop.add(fork);
  const front = makeWheel(wheelR, tireMat, rimMat);
  fork.add(front);

  strut(hop, 0, wheelR, 0.7, 0, 0.32, 0.05, 0.035, frameMat);
  strut(hop, 0, 0.32, 0.05, 0, 0.9, 0.08, 0.032, frameMat);
  strut(hop, 0, 0.32, 0.05, 0, 0.95, -0.48, 0.032, frameMat);
  strut(hop, 0, 0.9, 0.08, 0, 0.95, -0.48, 0.028, frameMat);
  strut(fork, 0, 0, 0, 0, 0.62, 0.28, 0.028, frameMat);
  strut(fork, 0.05, 0, 0, 0.05, 0.58, 0.26, 0.02, cream);
  strut(fork, -0.05, 0, 0, -0.05, 0.58, 0.26, 0.02, cream);

  const bar = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 8), cream, fork);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.64, 0.22);
  const gripL = mesh(new THREE.SphereGeometry(0.04, 8, 6), dark, fork);
  gripL.position.set(-0.32, 0.64, 0.22);
  const gripR = gripL.clone();
  gripR.position.x = 0.32;
  fork.add(gripR);

  const saddle = mesh(new THREE.BoxGeometry(0.16, 0.06, 0.38), leather, hop);
  saddle.position.set(0, 0.94, 0.1);

  const seat = new THREE.Group();
  seat.position.set(0, 0.96, 0.08);
  hop.add(seat);

  const crank = new THREE.Group();
  crank.position.set(0, 0.32, 0.05);
  hop.add(crank);
  const arm = mesh(new THREE.BoxGeometry(0.03, 0.03, 0.32), rimMat, crank);
  const pedalL = mesh(new THREE.BoxGeometry(0.12, 0.025, 0.06), dark, crank);
  pedalL.position.set(0.1, 0, 0.16);
  const pedalR = mesh(new THREE.BoxGeometry(0.12, 0.025, 0.06), dark, crank);
  pedalR.position.set(-0.1, 0, -0.16);

  const lamp = mesh(new THREE.BoxGeometry(0.1, 0.08, 0.08), cream, fork);
  lamp.position.set(0, 0.5, -0.05);
  const lampLight = new THREE.MeshStandardMaterial({
    color: 0xfff1c9,
    emissive: 0xffe2a0,
    emissiveIntensity: 2,
  });
  const bulb = mesh(new THREE.BoxGeometry(0.07, 0.05, 0.02), lampLight, lamp);
  bulb.position.z = -0.05;
  lamp.add(glowSprite("#ffd27a", 0.8));

  const spot = new THREE.SpotLight(0xfff0cc, 25, 18, 0.6, 0.5, 1.4);
  spot.position.set(0, 0.55, -0.2);
  spot.target.position.set(0, 0.2, -6);
  fork.add(spot);
  fork.add(spot.target);

  return {
    root,
    tilt,
    hop,
    seat,
    fork,
    wheelF: front,
    rearWheel: rear,
    crank,
    pedalL,
    pedalR,
    radius: wheelR,
    setPedal(phase) {
      crank.rotation.x = phase;
      pedalL.rotation.x = -phase;
      pedalR.rotation.x = -phase;
    },
  };
}

export function createCar() {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const paint = new THREE.MeshPhysicalMaterial({
    color: 0x7a1428,
    metalness: 0.74,
    roughness: 0.28,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1,
  });
  const black = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.55, metalness: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.6, metalness: 0.3 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x3a2418, roughness: 0.7 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd9dde6, metalness: 0.92, roughness: 0.18 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0xc5e8ff,
    transparent: true,
    opacity: 0.16,
    roughness: 0.04,
    metalness: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
    envMapIntensity: 1.2,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d2,
    emissive: 0xfff1c2,
    emissiveIntensity: 2.4,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x3a0000,
    emissive: 0xff1a1a,
    emissiveIntensity: 0.35,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc0c4cc, metalness: 0.85, roughness: 0.22 });

  const box = (w, h, d, x, y, z, mat, parent = chassis) => {
    const m = mesh(new THREE.BoxGeometry(w, h, d), mat, parent);
    m.position.set(x, y, z);
    return m;
  };

  box(2.02, 0.42, 4.5, 0, 0.5, 0.05, paint);
  box(1.82, 0.16, 1.55, 0, 0.78, -1.2, paint);
  box(1.9, 0.28, 1.05, 0, 0.78, 1.72, paint);
  box(2.08, 0.16, 0.28, 0, 0.42, -2.2, black);
  box(2.08, 0.18, 0.24, 0, 0.48, 2.22, black);
  box(1.7, 0.08, 1.7, 0, 0.78, 0.25, dark);
  box(1.55, 0.22, 0.42, 0, 1.02, -0.55, dark);

  const roof = box(1.48, 0.05, 1.35, 0, 2.02, 0.2, glass);
  const windshield = mesh(new THREE.PlaneGeometry(1.5, 0.86), glass, chassis);
  windshield.position.set(0, 1.52, -0.55);
  windshield.rotation.x = 0.38;
  const rearGlass = mesh(new THREE.PlaneGeometry(1.4, 0.7), glass, chassis);
  rearGlass.position.set(0, 1.52, 1.0);
  rearGlass.rotation.x = -0.45;
  for (const sx of [-1, 1]) {
    const sideGlass = mesh(new THREE.PlaneGeometry(1.2, 0.62), glass, chassis);
    sideGlass.position.set(0.86 * sx, 1.52, 0.22);
    sideGlass.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    box(0.06, 0.9, 0.06, 0.78 * sx, 1.5, -0.48, black);
    box(0.06, 0.9, 0.06, 0.78 * sx, 1.5, 0.9, black);
  }

  box(0.46, 0.1, 0.48, -0.42, 0.9, 0.32, leather);
  box(0.46, 0.48, 0.08, -0.42, 1.12, 0.54, leather);
  box(0.46, 0.1, 0.48, 0.42, 0.9, 0.32, leather);
  box(0.46, 0.48, 0.08, 0.42, 1.12, 0.54, leather);

  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(-0.42, 1.08, -0.15);
  chassis.add(wheelGroup);
  const steerWheel = mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 16), chrome, wheelGroup);
  const hub = mesh(new THREE.SphereGeometry(0.045, 8, 8), dark, wheelGroup);
  mesh(new THREE.BoxGeometry(0.015, 0.34, 0.02), chrome, wheelGroup);
  mesh(new THREE.BoxGeometry(0.34, 0.015, 0.02), chrome, wheelGroup);

  const seat = new THREE.Group();
  seat.position.set(-0.42, 0.96, 0.22);
  chassis.add(seat);

  const door = new THREE.Group();
  door.position.set(-1.02, 1.2, -0.35);
  chassis.add(door);
  box(0.06, 0.62, 0.92, 0, -0.05, 0.46, paint, door);
  box(0.02, 0.28, 0.55, -0.04, 0.02, 0.5, glass, door);
  const handle = mesh(new THREE.BoxGeometry(0.04, 0.04, 0.16), chrome, door);
  handle.position.set(-0.05, -0.05, 0.35);

  const doorMarker = new THREE.Object3D();
  doorMarker.position.set(-1.45, 0.2, 0.15);
  root.add(doorMarker);

  const wheelR = 0.36;
  const wheels = [];
  const mounts = [];
  for (const [x, z, steered] of [
    [-0.92, -1.48, true],
    [0.92, -1.48, true],
    [-0.92, 1.42, false],
    [0.92, 1.42, false],
  ]) {
    const mount = new THREE.Group();
    mount.position.set(x, wheelR, z);
    root.add(mount);
    const w = makeWheel(wheelR, tireMat, rimMat);
    mount.add(w);
    wheels.push(w);
    mounts.push({ mount, steered });
  }

  for (const sx of [-1, 1]) {
    const housing = box(0.28, 0.12, 0.08, 0.62 * sx, 0.62, -2.22, lampMat);
    housing.add(glowSprite("#fff1c4", 1.15));
    const spot = new THREE.SpotLight(0xfff2d4, 50, 32, 0.5, 0.45, 1.5);
    spot.position.set(0.62 * sx, 0.68, -2.15);
    spot.target.position.set(0.62 * sx, 0.3, -12);
    chassis.add(spot);
    chassis.add(spot.target);
    const tail = box(0.22, 0.1, 0.06, 0.7 * sx, 0.7, 2.28, brakeMat);
    tail.userData.brake = true;
  }
  box(0.5, 0.06, 0.04, 0, 0.95, 2.3, brakeMat);

  const brakes = [];
  chassis.traverse((obj) => {
    if (obj.material === brakeMat) brakes.push(obj);
  });

  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 96;
    const g = c.getContext("2d");
    g.fillStyle = "#f4f0e4";
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = "#1a2744";
    g.fillRect(0, 0, 256, 22);
    g.fillStyle = "#f4f0e4";
    g.font = "bold 16px sans-serif";
    g.textAlign = "center";
    g.fillText("金湾", 128, 16);
    g.fillStyle = "#141414";
    g.font = "bold 42px sans-serif";
    g.fillText("A · 7L1C", 128, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plate = mesh(
      new THREE.PlaneGeometry(0.52, 0.2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }),
      chassis,
    );
    plate.position.set(0, 0.48, 2.36);
  }

  return {
    root,
    chassis,
    seat,
    door,
    doorMarker,
    wheels,
    mounts,
    steerWheel: wheelGroup,
    brakeMat,
    brakes,
    wheelR,
    roof,
    lampMat,
  };
}

export function createHeli() {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x20262e, metalness: 0.5, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x9fd0dd,
    transparent: true,
    opacity: 0.35,
    roughness: 0.1,
    metalness: 0.2,
  });
  const body = mesh(new THREE.SphereGeometry(0.7, 12, 10), bodyMat, root);
  body.scale.set(1, 0.72, 1.8);
  const nose = mesh(new THREE.SphereGeometry(0.38, 10, 8), glass, root);
  nose.position.set(0, 0.05, -0.7);
  const tail = mesh(new THREE.BoxGeometry(0.12, 0.12, 1.6), bodyMat, root);
  tail.position.set(0, 0.15, 1.5);
  const fin = mesh(new THREE.BoxGeometry(0.08, 0.45, 0.35), bodyMat, root);
  fin.position.set(0, 0.4, 2.15);
  const rotor = new THREE.Group();
  rotor.position.y = 0.55;
  root.add(rotor);
  for (let i = 0; i < 4; i++) {
    const blade = mesh(new THREE.BoxGeometry(2.6, 0.03, 0.12), bodyMat, rotor);
    blade.rotation.y = (i / 4) * Math.PI;
  }
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.12, 0.4, 2.15);
  root.add(tailRotor);
  const tb = mesh(new THREE.BoxGeometry(0.02, 0.45, 0.06), bodyMat, tailRotor);
  const lamp = new THREE.SpotLight(0xfff2cc, 30, 40, 0.35, 0.6, 1);
  lamp.position.set(0, -0.2, -0.4);
  lamp.target.position.set(0, -6, -10);
  root.add(lamp);
  root.add(lamp.target);
  return {
    root,
    rotor,
    tailRotor,
    lamp,
    update(dt) {
      rotor.rotation.y += dt * 28;
      tailRotor.rotation.x += dt * 36;
    },
  };
}
