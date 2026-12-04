import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const sphereGeometry = new THREE.SphereGeometry(1, 32, 24);
const up = new THREE.Vector3(0, 1, 0);
const tempDirection = new THREE.Vector3();

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...options });
}

function mesh(geometry, surface, parent, position = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent?.add(object);
  return object;
}

function ellipsoid(parent, surface, position, scale, rotation = 0) {
  const object = mesh(sphereGeometry, surface, parent, position);
  object.scale.set(...scale);
  object.rotation.z = rotation;
  return object;
}

function box(parent, surface, position, scale, radius = 0.04) {
  return mesh(new RoundedBoxGeometry(...scale, 3, radius), surface, parent, position);
}

function bone(parent, surface, start, end, radius, radiusEnd = radius) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const object = mesh(new THREE.CylinderGeometry(radiusEnd, radius, 1, 12), surface, parent);
  placeBone(object, a, b);
  return object;
}

function placeBone(object, a, b) {
  tempDirection.subVectors(b, a);
  object.position.copy(a).add(b).multiplyScalar(0.5);
  object.scale.y = tempDirection.length();
  object.quaternion.setFromUnitVectors(up, tempDirection.normalize());
}

function tube(parent, surface, points, radius = 0.035) {
  const curve = new THREE.CatmullRomCurve3(points.map((point) => new THREE.Vector3(...point)));
  return mesh(new THREE.TubeGeometry(curve, 32, radius, 8, false), surface, parent);
}

function createFoot(parent, surface, position) {
  const foot = new THREE.Group();
  foot.position.set(...position);
  parent.add(foot);
  ellipsoid(foot, surface, [0.08, 0, 0], [0.23, 0.06, 0.115]);
  for (let i = -1; i <= 1; i += 1) {
    const toe = ellipsoid(foot, surface, [0.23, -0.006, i * 0.065], [0.17, 0.035, 0.035]);
    toe.rotation.y = -i * 0.27;
  }
  return foot;
}

export function createPelican() {
  const root = new THREE.Group();
  const ivory = material('#eee9d8', { roughness: 0.94 });
  const warmWhite = material('#fff4de', { roughness: 0.9 });
  const featherWhite = material('#d8dfcf', { roughness: 0.92 });
  const darkFeather = material('#3c4c49', { roughness: 0.92 });
  const beak = material('#edac55', { roughness: 0.65 });
  const pouch = material('#df9360', { roughness: 0.8 });
  const feet = material('#d8814f', { roughness: 0.85 });
  const scarf = material('#b84f35', { roughness: 1, side: THREE.DoubleSide });
  const black = material('#111c1a', { roughness: 0.25 });
  const eyeRing = material('#f3d8a4');
  const torso = new THREE.Group();
  root.add(torso);

  ellipsoid(torso, ivory, [-0.12, 2.32, 0], [0.53, 0.76, 0.47], -0.17);
  ellipsoid(torso, warmWhite, [0.16, 2.35, 0], [0.37, 0.59, 0.39], -0.1);
  ellipsoid(torso, featherWhite, [-0.48, 2.09, 0], [0.34, 0.34, 0.34], 0.25);
  for (let i = 0; i < 4; i += 1) {
    ellipsoid(torso, ivory, [-0.52 - i * 0.055, 1.98 - i * 0.055, (i - 1.5) * 0.09], [0.3, 0.11, 0.085], 0.5);
  }

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.1, 2.65, 0),
    new THREE.Vector3(-0.25, 3.0, 0),
    new THREE.Vector3(-0.18, 3.35, 0),
    new THREE.Vector3(-0.06, 3.55, 0),
  ]);
  mesh(new THREE.TubeGeometry(neckCurve, 32, 0.24, 16, false), warmWhite, torso);
  ellipsoid(torso, ivory, [-0.11, 2.91, 0], [0.29, 0.46, 0.29], -0.15);

  const head = new THREE.Group();
  head.position.set(-0.055, 3.56, 0);
  torso.add(head);
  ellipsoid(head, warmWhite, [0, 0.04, 0], [0.34, 0.39, 0.3], -0.1);
  ellipsoid(head, ivory, [-0.2, 0.0, 0], [0.23, 0.26, 0.28], -0.3);
  const upperBeak = mesh(new THREE.ConeGeometry(0.18, 1.34, 4), beak, head, [0.85, -0.015, 0]);
  upperBeak.rotation.z = -Math.PI / 2;
  upperBeak.rotation.x = Math.PI / 4;
  upperBeak.scale.set(0.68, 1, 1.04);
  ellipsoid(head, pouch, [0.64, -0.16, 0], [0.67, 0.18, 0.15], -0.08);
  ellipsoid(head, beak, [0.34, -0.075, 0], [0.32, 0.095, 0.17]);
  tube(head, material('#c57e43'), [[0.24, -0.07, 0.164], [0.65, -0.06, 0.14], [1.27, -0.02, 0.03]], 0.009);
  tube(head, material('#c57e43'), [[0.24, -0.07, -0.164], [0.65, -0.06, -0.14], [1.27, -0.02, -0.03]], 0.009);
  ellipsoid(head, material('#9a663b'), [0.39, 0.07, 0.118], [0.055, 0.019, 0.018], -0.15);

  for (const side of [-1, 1]) {
    ellipsoid(head, eyeRing, [0.105, 0.16, side * 0.268], [0.099, 0.105, 0.025]);
    ellipsoid(head, black, [0.129, 0.167, side * 0.29], [0.048, 0.058, 0.016]);
    ellipsoid(head, warmWhite, [0.142, 0.188, side * 0.303], [0.013, 0.015, 0.006]);
    tube(head, ivory, [[-0.015, 0.263, side * 0.276], [0.095, 0.28, side * 0.276], [0.197, 0.243, side * 0.256]], 0.028);
  }
  for (let i = 0; i < 3; i += 1) {
    ellipsoid(head, ivory, [-0.23 - i * 0.04, 0.31 - i * 0.025, (i - 1) * 0.065], [0.08, 0.23, 0.045], 0.65 + i * 0.1);
  }

  const scarfBand = mesh(new THREE.TorusGeometry(0.245, 0.075, 10, 32), scarf, torso, [-0.18, 3.15, 0]);
  scarfBand.rotation.x = Math.PI / 2;
  scarfBand.scale.set(1, 1, 1.25);
  const scarfTails = [];
  for (let i = 0; i < 2; i += 1) {
    const geometry = new THREE.PlaneGeometry(0.83, 0.145, 8, 1);
    geometry.translate(-0.4, 0, 0);
    const tail = mesh(geometry, scarf, torso, [-0.21, 3.12 - i * 0.09, -0.12 + i * 0.22]);
    tail.rotation.z = -0.16 + i * 0.13;
    tail.userData.original = Float32Array.from(geometry.attributes.position.array);
    scarfTails.push(tail);
  }

  const wings = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(0.03, 2.69, side * 0.38);
    torso.add(wing);
    ellipsoid(wing, ivory, [0.03, -0.25, side * 0.075], [0.34, 0.6, 0.16], 0.3);
    ellipsoid(wing, warmWhite, [0.16, -0.13, side * 0.1], [0.23, 0.37, 0.12], 0.48);
    for (let i = 0; i < 6; i += 1) {
      const feather = ellipsoid(wing, i > 3 ? darkFeather : featherWhite, [-0.22 + i * 0.083, -0.56 + Math.abs(i - 2) * 0.015, side * 0.07], [0.105, 0.4 - i * 0.015, 0.065], 0.25 + i * 0.095);
      feather.rotation.x = side * 0.12;
    }
    wings.push(wing);
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const upper = bone(root, ivory, [0, 0, 0], [0, 1, 0], 0.105, 0.13);
    const lower = bone(root, feet, [0, 0, 0], [0, 1, 0], 0.055, 0.065);
    const foot = createFoot(root, feet, [0, 0.88, side * 0.25]);
    legs.push({ upper, lower, foot, side });
  }

  root.userData.rig = { torso, head, wings, legs, scarfTails };
  root.userData.kind = 'pelican';
  animatePelican(root, 0, 'pedal', 1);
  return root;
}

export function animatePelican(pelican, time, action = 'pedal', speed = 1, driving = false) {
  const rig = pelican.userData.rig;
  if (!rig) return;
  const phase = time * (3.4 + speed * 2.8);
  const standing = action === 'stand' && !driving;
  const coasting = action === 'coast' && !driving;
  const waving = action === 'wave' && !driving;
  const walking = action === 'walk' && !driving;
  const bodyHeight = walking ? -0.53 + Math.abs(Math.sin(phase)) * 0.025 : standing ? 0.43 : Math.sin(phase * 2) * 0.025;
  rig.torso.position.y = THREE.MathUtils.lerp(rig.torso.position.y, bodyHeight, 0.12);
  rig.torso.rotation.z = standing ? -0.13 : Math.sin(phase) * 0.018;
  rig.head.rotation.z = Math.sin(time * 1.35) * 0.035 + (waving ? -0.12 : 0);
  rig.head.rotation.y = Math.sin(time * 0.75) * 0.04;

  rig.wings.forEach((wing, index) => {
    const side = index === 0 ? -1 : 1;
    let openness = driving ? 0.22 : walking ? 0.45 : 0.08;
    let forward = driving ? -0.75 : walking ? -0.3 + Math.sin(phase + index * Math.PI) * 0.22 : -0.3;
    if (coasting) {
      openness = 1.32 + Math.sin(time * 3.3) * 0.17;
      forward = -0.1;
    }
    if (waving && side === 1) {
      openness = 1.6 + Math.sin(time * 7) * 0.24;
      forward = -1.0;
    }
    wing.rotation.x = THREE.MathUtils.lerp(wing.rotation.x, side * -openness, 0.12);
    wing.rotation.z = THREE.MathUtils.lerp(wing.rotation.z, forward + Math.sin(phase) * 0.025, 0.12);
  });

  rig.legs.forEach((leg) => {
    const angle = phase + (leg.side === 1 ? 0 : Math.PI);
    const hip = new THREE.Vector3(-0.12, 1.96 + rig.torso.position.y, leg.side * 0.28);
    let ankle;
    if (driving) {
      ankle = new THREE.Vector3(0.55, 0.67, leg.side * 0.28);
    } else if (walking) {
      ankle = new THREE.Vector3(0.15 + Math.sin(angle) * 0.32, 0.13 + Math.max(0, Math.cos(angle)) * 0.14, leg.side * 0.25);
    } else if (coasting || waving) {
      ankle = new THREE.Vector3(0.42, 1.08, leg.side * 0.42);
    } else {
      const radius = 0.23;
      ankle = new THREE.Vector3(-0.12 + Math.cos(angle) * radius, 0.9 - Math.sin(angle) * radius, leg.side * 0.23);
    }
    const knee = hip.clone().lerp(ankle, 0.52);
    knee.x += driving ? 0.34 : 0.29;
    placeBone(leg.upper, hip, knee);
    placeBone(leg.lower, knee, ankle);
    leg.foot.position.copy(ankle);
    leg.foot.rotation.z = driving ? -0.35 : walking ? -0.08 : Math.sin(angle) * 0.13;
  });

  rig.scarfTails.forEach((tail, tailIndex) => {
    const positions = tail.geometry.attributes.position;
    const original = tail.userData.original;
    for (let i = 0; i < positions.count; i += 1) {
      const x = original[i * 3];
      const strength = Math.abs(x) * (0.13 + speed * 0.06);
      positions.setZ(i, Math.sin(time * 7 + x * 9 + tailIndex) * strength);
      positions.setY(i, original[i * 3 + 1] + Math.sin(time * 5 + x * 7) * strength * 0.3);
    }
    positions.needsUpdate = true;
    tail.geometry.computeVertexNormals();
  });
}

function createWheel(radius, width, surface, rimSurface, spokes = 16) {
  const wheel = new THREE.Group();
  const tire = mesh(new THREE.TorusGeometry(radius, width, 12, 48), surface, wheel);
  const rim = mesh(new THREE.TorusGeometry(radius - width * 0.85, width * 0.22, 8, 48), rimSurface, wheel);
  const spokePoints = [];
  for (let i = 0; i < spokes; i += 1) {
    const angle = (i / spokes) * Math.PI * 2;
    spokePoints.push(0, 0, 0, Math.cos(angle) * (radius - width), Math.sin(angle) * (radius - width), 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(spokePoints, 3));
  const spokeMesh = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: '#adb1a2', transparent: true, opacity: 0.7 }));
  wheel.add(spokeMesh);
  bone(wheel, rimSurface, [0, 0, -0.15], [0, 0, 0.15], 0.07);
  return wheel;
}

export function createBicycle() {
  const root = new THREE.Group();
  const paint = material('#c96540', { metalness: 0.5, roughness: 0.4 });
  const metal = material('#a6aaa0', { metalness: 0.85, roughness: 0.28 });
  const dark = material('#1b2724', { roughness: 0.8 });
  const leather = material('#563f2d', { roughness: 0.95 });
  const wheels = [];
  for (const x of [-1.2, 1.2]) {
    const wheel = createWheel(0.79, 0.055, dark, metal, 20);
    wheel.position.set(x, 0.83, 0);
    root.add(wheel);
    wheels.push(wheel);
  }
  const points = {
    rear: [-1.2, 0.83, 0], crank: [-0.12, 0.88, 0], seat: [-0.42, 1.68, 0],
    handle: [0.72, 1.76, 0], front: [1.2, 0.83, 0],
  };
  for (const [a, b] of [['rear', 'crank'], ['rear', 'seat'], ['seat', 'crank'], ['seat', 'handle'], ['handle', 'crank'], ['handle', 'front']]) {
    bone(root, paint, points[a], points[b], 0.036);
  }
  for (const side of [-1, 1]) {
    bone(root, metal, [0.72, 1.72, side * 0.04], [1.2, 0.83, side * 0.11], 0.024);
    bone(root, paint, [-1.2, 0.83, side * 0.075], [-0.42, 1.68, side * 0.035], 0.024);
  }
  bone(root, metal, [-0.42, 1.61, 0], [-0.47, 1.84, 0], 0.028);
  const saddle = box(root, leather, [-0.51, 1.83, 0], [0.49, 0.09, 0.28], 0.05);
  saddle.rotation.z = -0.08;
  bone(root, metal, [0.72, 1.68, 0], [0.67, 2.02, 0], 0.025);
  tube(root, metal, [[0.67, 2.02, -0.46], [0.72, 2.03, -0.3], [0.67, 2.02, 0], [0.72, 2.03, 0.3], [0.67, 2.02, 0.46]], 0.025);
  for (const side of [-1, 1]) {
    bone(root, leather, [0.67, 2.02, side * 0.32], [0.67, 2.02, side * 0.49], 0.036);
  }
  const chainRing = mesh(new THREE.TorusGeometry(0.185, 0.023, 8, 32), metal, root, [-0.12, 0.88, 0.1]);
  mesh(new THREE.TorusGeometry(0.09, 0.015, 8, 24), metal, root, [-1.2, 0.83, 0.09]);
  tube(root, dark, [[-1.2, 0.91, 0.09], [-0.12, 1.065, 0.1], [0.07, 0.88, 0.1], [-0.12, 0.695, 0.1], [-1.2, 0.75, 0.09], [-1.29, 0.83, 0.09]], 0.009);
  const crank = new THREE.Group();
  crank.position.set(-0.12, 0.88, 0);
  root.add(crank);
  for (const side of [-1, 1]) {
    bone(crank, metal, [0, 0, side * 0.13], [side * 0.23, 0, side * 0.13], 0.018);
    box(crank, dark, [side * 0.23, 0, side * 0.23], [0.19, 0.045, 0.13], 0.01);
  }
  const lamp = mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.13, 20), metal, root, [0.89, 1.69, 0]);
  lamp.rotation.z = Math.PI / 2;
  const lens = material('#ffe4a1', { emissive: '#ffc86c', emissiveIntensity: 1.2 });
  ellipsoid(root, lens, [0.96, 1.69, 0], [0.025, 0.077, 0.077]);
  const bottle = mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.32, 16), material('#dfd7b9'), root, [-0.28, 1.18, 0.11]);
  bottle.rotation.z = -0.28;
  root.userData = { wheels, crank, chainRing };
  return root;
}

function quad(parent, surface, vertices) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  return mesh(geometry, surface, parent);
}

function licensePlate(parent) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.fillStyle = '#e9dfbd';
  context.fillRect(0, 0, 256, 96);
  context.strokeStyle = '#3b4b43';
  context.lineWidth = 5;
  context.strokeRect(5, 5, 246, 86);
  context.fillStyle = '#314239';
  context.textAlign = 'center';
  context.font = 'bold 42px sans-serif';
  context.fillText('PEL·001', 128, 60);
  context.font = '13px sans-serif';
  context.fillText('ODYSSEY', 128, 82);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const plate = mesh(new THREE.PlaneGeometry(0.64, 0.24), new THREE.MeshBasicMaterial({ map: texture }), parent, [-2.585, 0.89, 0]);
  plate.rotation.y = -Math.PI / 2;
}

export function createCar() {
  const root = new THREE.Group();
  const paint = material('#bb5535', { metalness: 0.48, roughness: 0.3 });
  const paintLight = material('#cf6a43', { metalness: 0.45, roughness: 0.3 });
  const chrome = material('#c3c1ac', { metalness: 0.92, roughness: 0.2 });
  const rubber = material('#131c1a', { roughness: 0.92 });
  const dark = material('#192723', { roughness: 0.75 });
  const leather = material('#6e4730', { roughness: 0.9 });
  const glass = material('#789c9a', { transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.25, side: THREE.DoubleSide, depthWrite: false });
  const light = material('#fff0c4', { emissive: '#ffd99b', emissiveIntensity: 2.3 });
  const redLight = material('#c73221', { emissive: '#ff321d', emissiveIntensity: 1.2 });

  box(root, dark, [0, 0.61, 0], [4.85, 0.25, 1.83], 0.1);
  const profile = new THREE.Shape();
  profile.moveTo(-2.5, 0.64);
  profile.lineTo(2.48, 0.64);
  profile.lineTo(2.65, 1.04);
  profile.lineTo(2.28, 1.26);
  profile.lineTo(0.72, 1.38);
  profile.lineTo(-1.85, 1.33);
  profile.lineTo(-2.52, 1.12);
  profile.closePath();
  const shellGeometry = new THREE.ExtrudeGeometry(profile, { depth: 1.86, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.065, bevelThickness: 0.06 });
  mesh(shellGeometry, paint, root, [0, 0, -0.93]);
  box(root, paintLight, [1.54, 1.34, 0], [1.72, 0.12, 1.82], 0.055).rotation.z = -0.035;
  box(root, paintLight, [-2.03, 1.32, 0], [0.96, 0.13, 1.8], 0.05);
  box(root, paint, [-0.52, 2.2, 0], [1.09, 0.1, 1.75], 0.06);

  quad(root, glass, [[0.77, 1.38, -0.86], [0.77, 1.38, 0.86], [-0.03, 2.15, 0.81], [-0.03, 2.15, -0.81]]);
  quad(root, glass, [[-1.78, 1.34, 0.86], [-1.78, 1.34, -0.86], [-1.02, 2.15, -0.81], [-1.02, 2.15, 0.81]]);
  for (const side of [-1, 1]) {
    quad(root, glass, [[0.7, 1.4, side * 0.94], [-0.06, 2.14, side * 0.87], [-1.0, 2.14, side * 0.87], [-1.73, 1.36, side * 0.94]]);
    tube(root, chrome, [[0.76, 1.35, side * 0.94], [-0.02, 2.18, side * 0.87], [-1.03, 2.18, side * 0.87], [-1.8, 1.34, side * 0.94]], 0.028);
    bone(root, dark, [-0.91, 1.36, side * 0.948], [-0.91, 2.16, side * 0.882], 0.035);
    tube(root, dark, [[0.69, 1.35, side * 0.999], [0.63, 0.75, side * 0.999], [-1.5, 0.75, side * 0.999], [-1.7, 1.32, side * 0.999]], 0.009);
    box(root, chrome, [-0.97, 1.23, side * 1.003], [0.26, 0.035, 0.045], 0.012);
    bone(root, chrome, [0.61, 1.43, side * 0.96], [0.55, 1.5, side * 1.14], 0.02);
    ellipsoid(root, paint, [0.54, 1.52, side * 1.17], [0.16, 0.085, 0.11]);
    box(root, chrome, [0, 0.69, side * 1.005], [4.56, 0.035, 0.035], 0.01);
  }
  bone(root, chrome, [0.78, 1.36, -0.89], [-0.02, 2.18, -0.83], 0.029);
  bone(root, chrome, [0.78, 1.36, 0.89], [-0.02, 2.18, 0.83], 0.029);
  bone(root, chrome, [-1.78, 1.35, -0.89], [-1.02, 2.18, -0.83], 0.025);
  bone(root, chrome, [-1.78, 1.35, 0.89], [-1.02, 2.18, 0.83], 0.025);

  box(root, chrome, [2.58, 0.77, 0], [0.17, 0.12, 2.02], 0.045);
  box(root, chrome, [-2.53, 0.75, 0], [0.16, 0.12, 2.0], 0.04);
  box(root, dark, [2.655, 1.01, 0], [0.035, 0.23, 0.76], 0.015);
  for (let i = 0; i < 6; i += 1) {
    box(root, chrome, [2.679, 1.01, -0.3 + i * 0.12], [0.015, 0.19, 0.018], 0.003);
  }
  const headlights = [];
  for (const side of [-1, 1]) {
    const housing = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.085, 24), chrome, root, [2.48, 1.16, side * 0.69]);
    housing.rotation.z = Math.PI / 2;
    const lamp = mesh(new THREE.CylinderGeometry(0.163, 0.163, 0.092, 24), light, root, [2.51, 1.16, side * 0.69]);
    lamp.rotation.z = Math.PI / 2;
    headlights.push(lamp);
    box(root, redLight, [-2.54, 1.05, side * 0.7], [0.06, 0.19, 0.36], 0.035);
  }
  box(root, chrome, [2.59, 0.92, -0.98], [0.19, 0.18, 0.07], 0.02);
  box(root, chrome, [2.59, 0.92, 0.98], [0.19, 0.18, 0.07], 0.02);
  licensePlate(root);

  const wheels = [];
  for (const x of [-1.66, 1.66]) {
    for (const side of [-1, 1]) {
      const wheel = new THREE.Group();
      wheel.position.set(x, 0.59, side * 0.98);
      root.add(wheel);
      const tire = mesh(new THREE.CylinderGeometry(0.53, 0.53, 0.3, 36), rubber, wheel);
      tire.rotation.x = Math.PI / 2;
      const rim = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.315, 24), chrome, wheel);
      rim.rotation.x = Math.PI / 2;
      const hub = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.325, 24), dark, wheel);
      hub.rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i += 1) {
        const angle = (i / 5) * Math.PI * 2;
        const spoke = box(wheel, chrome, [Math.cos(angle) * 0.13, Math.sin(angle) * 0.13, side * 0.17], [0.29, 0.052, 0.025], 0.01);
        spoke.rotation.z = angle;
      }
      ellipsoid(wheel, chrome, [0, 0, side * 0.183], [0.085, 0.085, 0.027]);
      const fender = mesh(new THREE.TorusGeometry(0.565, 0.046, 8, 32, Math.PI), paint, root, [x, 0.6, side * 1.001]);
      wheels.push(wheel);
    }
  }

  const interior = new THREE.Group();
  root.add(interior);
  box(interior, dark, [-0.44, 0.9, 0], [2.24, 0.15, 1.76], 0.03);
  for (const side of [-1, 1]) {
    box(interior, leather, [-0.65, 1.01, side * 0.46], [0.8, 0.18, 0.67], 0.09);
    const seatBack = box(interior, leather, [-1.08, 1.43, side * 0.46], [0.19, 0.77, 0.69], 0.09);
    seatBack.rotation.z = -0.12;
    for (let i = -1; i <= 1; i += 1) {
      box(interior, material('#8b6142'), [-0.963, 1.43, side * 0.46 + i * 0.17], [0.015, 0.56, 0.014], 0.005).rotation.z = -0.12;
    }
  }
  box(interior, dark, [0.5, 1.45, 0], [0.38, 0.24, 1.75], 0.05);
  box(interior, material('#313e32'), [0.29, 1.53, 0], [0.04, 0.16, 1.45], 0.02);
  for (const z of [0.3, 0.58]) {
    const gauge = mesh(new THREE.TorusGeometry(0.077, 0.009, 8, 24), chrome, interior, [0.259, 1.55, z]);
    gauge.rotation.y = Math.PI / 2;
    bone(interior, light, [0.25, 1.55, z], [0.25, 1.595, z + 0.025], 0.004);
  }
  const steering = new THREE.Group();
  steering.position.set(0.04, 1.53, 0.47);
  steering.rotation.z = -0.2;
  interior.add(steering);
  const steeringWheel = mesh(new THREE.TorusGeometry(0.245, 0.025, 10, 32), dark, steering);
  steeringWheel.rotation.y = Math.PI / 2;
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * Math.PI * 2;
    bone(steering, chrome, [0, 0, 0], [0, Math.cos(angle) * 0.22, Math.sin(angle) * 0.22], 0.012);
  }
  const hub = mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.06, 20), chrome, steering);
  hub.rotation.z = Math.PI / 2;
  bone(interior, dark, [0.08, 1.53, 0.47], [0.48, 1.42, 0.47], 0.035);
  box(interior, chrome, [-0.02, 1.06, 0], [0.24, 0.035, 0.035], 0.01).rotation.z = 0.5;

  const headlightBeam = new THREE.SpotLight('#ffd7a0', 80, 32, 0.36, 0.8, 1.2);
  headlightBeam.position.set(2.45, 1.05, 0);
  headlightBeam.target.position.set(20, 0, 0);
  root.add(headlightBeam, headlightBeam.target);
  root.userData = { wheels, steering, headlights, headlightBeam, interior, paint };
  return root;
}
