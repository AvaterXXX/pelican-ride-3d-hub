import * as THREE from "three";
import { vehicleBasis } from "./frame.js";
import { applyVehicleBasis, nearestOnCurve } from "./drive.js";

export function sampleGround(x, z) {
  const r = Math.hypot(x * 0.92, z);
  let y = Math.sin(x * 0.045) * Math.cos(z * 0.04) * 0.55;
  y += Math.sin(x * 0.012 + z * 0.015) * 0.9;
  y += Math.cos(x * 0.02 - z * 0.018) * 0.35;
  if (r > 92) {
    const t = Math.min(1, (r - 92) / 26);
    y = y * (1 - t) + (-0.15 - t * 2.4) * t;
  }
  return y;
}

export function createTrackCurve() {
  const pts = [];
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let radius = 64 + Math.sin(a * 2) * 10 + Math.cos(a * 3) * 6;
    if (i === 7 || i === 8) radius -= 7;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius * 0.92;
    pts.push(new THREE.Vector3(x, sampleGround(x, z) + 0.28, z));
  }
  return new THREE.CatmullRomCurve3(pts, true, "catmullrom", 0.35);
}

function addQuad(positions, normals, uvs, indices, corners, uv4, desired) {
  const abx = corners[1].x - corners[0].x;
  const aby = corners[1].y - corners[0].y;
  const abz = corners[1].z - corners[0].z;
  const acx = corners[2].x - corners[0].x;
  const acy = corners[2].y - corners[0].y;
  const acz = corners[2].z - corners[0].z;
  const nx = aby * acz - abz * acy;
  const ny = abz * acx - abx * acz;
  const nz = abx * acy - aby * acx;
  const flip = nx * desired.x + ny * desired.y + nz * desired.z < 0;
  const order = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
  const base = positions.length / 3;
  for (let i = 0; i < 4; i++) {
    positions.push(corners[i].x, corners[i].y, corners[i].z);
    normals.push(desired.x, desired.y, desired.z);
    uvs.push(uv4[i][0], uv4[i][1]);
  }
  indices.push(
    base + order[0],
    base + order[1],
    base + order[2],
    base + order[3],
    base + order[4],
    base + order[5],
  );
}

function toGeometry(positions, normals, uvs, indices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  return g;
}

export function buildRoad(curve, { samples = 260, half = 6.6, closed = true } = {}) {
  const top = [[], [], [], []];
  const skirt = [[], [], [], []];
  const marks = [[], [], [], []];
  const pointCount = closed ? samples : samples;
  const frames = [];
  for (let i = 0; i < pointCount; i++) {
    const t = closed ? i / samples : i / Math.max(1, samples - 1);
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const b = vehicleBasis(tan.x, tan.y, tan.z);
    const rightDir = new THREE.Vector3(b.right.x, b.right.y, b.right.z);
    const up = new THREE.Vector3(b.up.x, b.up.y, b.up.z);
    frames.push({
      t,
      left: p.clone().addScaledVector(rightDir, -half),
      rightEdge: p.clone().addScaledVector(rightDir, half),
      up,
      rightDir,
    });
  }
  const segs = closed ? frames.length : frames.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = frames[i];
    const b = frames[closed ? (i + 1) % frames.length : i + 1];
    const up = a.up.clone().add(b.up).normalize();
    const rightDir = a.rightDir.clone().add(b.rightDir).normalize();
    const v0 = a.t * 36;
    const v1 = b.t * 36;
    addQuad(top[0], top[1], top[2], top[3], [a.left, a.rightEdge, b.rightEdge, b.left], [[0, v0], [1, v0], [1, v1], [0, v1]], up);
    const lift = up.clone().multiplyScalar(0.04);
    addQuad(
      marks[0], marks[1], marks[2], marks[3],
      [a.left.clone().add(lift), a.rightEdge.clone().add(lift), b.rightEdge.clone().add(lift), b.left.clone().add(lift)],
      [[0, v0], [1, v0], [1, v1], [0, v1]],
      up,
    );
    const drop = 0.42;
    const al = a.left.clone().addScaledVector(a.up, -drop);
    const ar = a.rightEdge.clone().addScaledVector(a.up, -drop);
    const bl = b.left.clone().addScaledVector(b.up, -drop);
    const br = b.rightEdge.clone().addScaledVector(b.up, -drop);
    addQuad(skirt[0], skirt[1], skirt[2], skirt[3], [a.left, b.left, bl, al], [[0, v0], [1, v1], [1, v1], [0, v0]], rightDir.clone().multiplyScalar(-1));
    addQuad(skirt[0], skirt[1], skirt[2], skirt[3], [a.rightEdge, ar, br, b.rightEdge], [[0, v0], [0, v0], [1, v1], [1, v1]], rightDir);
  }
  return {
    top: toGeometry(...top),
    skirt: toGeometry(...skirt),
    marks: toGeometry(...marks),
  };
}

export function createGroundGeometry() {
  const geo = new THREE.PlaneGeometry(300, 300, 72, 72);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = sampleGround(x, z);
    pos.setY(i, y);
    const r = Math.hypot(x, z);
    let cr;
    let cg;
    let cb;
    if (y < 0.15) {
      cr = 0.74; cg = 0.64; cb = 0.4;
    } else if (r < 16) {
      cr = 0.4; cg = 0.39; cb = 0.36;
    } else {
      cr = 0.15 + Math.min(0.15, y * 0.05);
      cg = 0.36 + Math.min(0.12, y * 0.04);
      cb = 0.18;
    }
    colors[i * 3] = cr;
    colors[i * 3 + 1] = cg;
    colors[i * 3 + 2] = cb;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function labelTexture(lines) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#140c08";
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = "#e8c27a";
  g.lineWidth = 8;
  g.strokeRect(10, 10, 492, 236);
  lines.forEach((line, i) => {
    g.fillStyle = line.color;
    g.font = line.font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(line.text, 256, 78 + i * 70);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorld(scene) {
  const curve = createTrackCurve();
  const roadGeo = buildRoad(curve);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x2a2e36,
    roughness: 0.55,
    metalness: 0.35,
    envMapIntensity: 0.6,
  });
  const road = new THREE.Mesh(roadGeo.top, roadMat);
  road.receiveShadow = true;
  scene.add(road);
  const skirt = new THREE.Mesh(
    roadGeo.skirt,
    new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.9, metalness: 0.05 }),
  );
  scene.add(skirt);
  const marks = new THREE.Mesh(
    roadGeo.marks,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float edge = max(smoothstep(0.05, 0.02, vUv.x), smoothstep(0.05, 0.02, 1.0 - vUv.x));
          float dash = step(0.45, fract(vUv.y));
          float center = (1.0 - smoothstep(0.004, 0.016, abs(vUv.x - 0.5))) * dash;
          float a = max(edge, center);
          if (a < 0.04) discard;
          gl_FragColor = vec4(0.96, 0.88, 0.62, a);
        }
      `,
    }),
  );
  scene.add(marks);

  const ground = new THREE.Mesh(
    createGroundGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02 }),
  );
  ground.receiveShadow = true;
  scene.add(ground);

  const skyUniforms = {
    uHorizon: { value: new THREE.Color("#f2a06a") },
    uZenith: { value: new THREE.Color("#1c6e86") },
    uNadir: { value: new THREE.Color("#c46b3c") },
    uSunDir: { value: new THREE.Vector3(-0.78, 0.32, -0.5).normalize() },
    uSunColor: { value: new THREE.Color("#ffd2a4") },
    uSunStrength: { value: 1 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(480, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uHorizon;
        uniform vec3 uZenith;
        uniform vec3 uNadir;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uSunStrength;
        void main() {
          vec3 dir = normalize(vDir);
          float h = dir.y;
          vec3 col = mix(uHorizon, uZenith, pow(max(h, 0.0), 0.55));
          col = mix(col, uNadir, pow(clamp(-h, 0.0, 1.0), 0.85) * 0.7);
          float d = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * (pow(d, 420.0) * 3.2 + pow(d, 7.0) * 0.75 * smoothstep(0.4, -0.05, h)) * uSunStrength;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  scene.add(sky);

  const waterUniforms = { uTime: { value: 0 } };
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900, 80, 80),
    new THREE.ShaderMaterial({
      uniforms: waterUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vPos;
        void main() {
          vec3 p = position;
          p.z += sin(p.x * 0.05 + uTime * 1.2) * 0.18 + cos(p.y * 0.04 - uTime * 0.8) * 0.12;
          vec4 world = modelMatrix * vec4(p, 1.0);
          vPos = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xz);
          float w = sin(vPos.x * 0.15) * sin(vPos.z * 0.12);
          vec3 deep = vec3(0.02, 0.16, 0.26);
          vec3 shallow = vec3(0.05, 0.42, 0.5);
          vec3 col = mix(deep, shallow, w * 0.5 + 0.5);
          float foam = smoothstep(108.0, 98.0, r) * smoothstep(86.0, 98.0, r);
          col = mix(col, vec3(0.86, 0.9, 0.88), foam * 0.7);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.35;
  scene.add(water);

  const hemi = new THREE.HemisphereLight(0xffc8a0, 0x1d3a42, 0.72);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffc089, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 160;
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  sun.shadow.bias = -0.00035;
  scene.add(sun);
  const sunTarget = new THREE.Object3D();
  scene.add(sunTarget);
  sun.target = sunTarget;
  const rim = new THREE.DirectionalLight(0x8ecbff, 1.35);
  rim.position.set(40, 24, 50);
  scene.add(rim);
  const flash = new THREE.DirectionalLight(0xd7e6ff, 0);
  flash.position.set(0, 40, 0);
  scene.add(flash);

  const rng = mulberry32(11);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2c, roughness: 0.85 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e6a38, roughness: 0.75 });
  const palm = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 4.4, 6), trunkMat);
  trunk.position.y = 2.2;
  trunk.castShadow = true;
  palm.add(trunk);
  for (let i = 0; i < 6; i++) {
    const pivot = new THREE.Group();
    pivot.position.y = 4.3;
    pivot.rotation.y = (i / 6) * Math.PI * 2;
    pivot.rotation.x = 0.55;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 1.7), leafMat);
    leaf.position.z = 0.75;
    pivot.add(leaf);
    palm.add(pivot);
  }
  for (let i = 0; i < 34; i++) {
    const a = rng() * Math.PI * 2;
    const radius = 12 + rng() * 78;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    if (sampleGround(x, z) < 0.2) continue;
    if (nearestOnCurve(curve, x, z).dist < 9) continue;
    const p = palm.clone(true);
    p.position.set(x, sampleGround(x, z), z);
    p.rotation.y = rng() * Math.PI * 2;
    p.scale.setScalar(0.85 + rng() * 0.6);
    scene.add(p);
  }

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6d675e, roughness: 0.95 });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const radius = 8 + rng() * 50;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    if (nearestOnCurve(curve, x, z).dist < 8) continue;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    const s = 0.6 + rng() * 1.8;
    rock.scale.set(s, s * (0.6 + rng() * 0.6), s);
    rock.position.set(x, sampleGround(x, z) + s * 0.3, z);
    rock.rotation.y = rng() * 3;
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.4, 13, 6), rockMat);
  spire.position.set(0, sampleGround(0, 0) + 6, 0);
  spire.castShadow = true;
  scene.add(spire);

  const archU = 0.34;
  const archP = curve.getPointAt(archU);
  const archT = curve.getTangentAt(archU);
  const arch = new THREE.Group();
  applyVehicleBasis(arch, archT.x, archT.y, archT.z);
  arch.position.copy(archP);
  const concrete = new THREE.MeshStandardMaterial({ color: 0xcfc6b6, roughness: 0.8 });
  for (const x of [-7.2, 7.2]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6.4, 0.7), concrete);
    pillar.position.set(x, 3.2, 0);
    pillar.castShadow = true;
    arch.add(pillar);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.7, 1.1), concrete);
  lintel.position.y = 6.5;
  arch.add(lintel);
  scene.add(arch);

  if (typeof document !== "undefined") {
    const sign = labelTexture([
      { text: "金湾公路", font: "bold 72px sans-serif", color: "#f3e6c4" },
      { text: "日落前最后一小时", font: "32px sans-serif", color: "#e8c27a" },
    ]);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 3.5),
      new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6 }),
    );
    const bu = 0.62;
    const bp = curve.getPointAt(bu);
    const bt = curve.getTangentAt(bu);
    const bb = vehicleBasis(bt.x, bt.y, bt.z);
    board.position.set(bp.x + bb.right.x * 9, bp.y + 3.2, bp.z + bb.right.z * 9);
    board.lookAt(bp.x, board.position.y, bp.z);
    scene.add(board);

    const win = document.createElement("canvas");
    win.width = 128;
    win.height = 256;
    const wg = win.getContext("2d");
    wg.fillStyle = "#141820";
    wg.fillRect(0, 0, 128, 256);
    for (let y = 8; y < 250; y += 16) {
      for (let x = 8; x < 120; x += 14) {
        if (rng() > 0.45) {
          wg.fillStyle = rng() > 0.7 ? "#ffd29a" : "#f2b56a";
          wg.fillRect(x, y, 8, 10);
        }
      }
    }
    const winTex = new THREE.CanvasTexture(win);
    winTex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 16; i++) {
      const h = 10 + (i * 17) % 34;
      const w = 4 + (i % 4);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x1a2030,
        map: winTex,
        emissive: 0xffb060,
        emissiveMap: winTex,
        emissiveIntensity: 0.55,
        roughness: 0.8,
      });
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
      const x = 168 + (i % 4) * 9;
      const z = -36 + Math.floor(i / 4) * 10;
      b.position.set(x, h / 2 - 1.2, z);
      scene.add(b);
    }
  }

  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff1cc, emissive: 0xffc56a, emissiveIntensity: 1.6 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3038, roughness: 0.6, metalness: 0.4 });
  for (let i = 0; i < 16; i++) {
    const u = i / 16;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const b = vehicleBasis(t.x, t.y, t.z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6), poleMat);
    pole.position.set(p.x + b.right.x * 7.4, p.y + 2.1, p.z + b.right.z * 7.4);
    scene.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), lightMat);
    bulb.position.set(pole.position.x, p.y + 4.2, pole.position.z);
    scene.add(bulb);
  }

  const lh = new THREE.Group();
  const lhBase = curve.getPointAt(0.18);
  lh.position.set(lhBase.x - 14, sampleGround(lhBase.x - 14, lhBase.z + 6), lhBase.z + 6);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 8, 8), new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: 0.7 }));
  tower.position.y = 4;
  lh.add(tower);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x991818, roughness: 0.5 }));
  cap.position.y = 8.4;
  lh.add(cap);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), lightMat);
  lamp.position.y = 8.4;
  lh.add(lamp);
  const beam = new THREE.SpotLight(0xfff4d2, 40, 90, 0.28, 0.5, 1);
  beam.position.set(0, 8.4, 0);
  const beamTarget = new THREE.Object3D();
  scene.add(beamTarget);
  beam.target = beamTarget;
  lh.add(beam);
  scene.add(lh);

  const gulls = [];
  const gullMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.7 });
  for (let i = 0; i < 8; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), gullMat);
    body.scale.set(0.7, 0.45, 1.3);
    g.add(body);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.22), gullMat);
    g.add(wing);
    scene.add(g);
    gulls.push({ mesh: g, wing, angle: (i / 8) * Math.PI * 2, r: 30 + (i % 3) * 8, y: 12 + (i % 4), sp: 0.25 + (i % 3) * 0.05 });
  }

  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xfff3ea, transparent: true, opacity: 0.38, depthWrite: false });
  for (let i = 0; i < 9; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(4 + k, 8, 6), cloudMat);
      puff.position.set(k * 4, k === 1 ? 1.2 : 0, 0);
      c.add(puff);
    }
    c.position.set((rng() - 0.5) * 220, 28 + rng() * 16, (rng() - 0.5) * 220);
    scene.add(c);
    clouds.push(c);
  }

  const boat = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 5), new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 }));
  boat.add(hull);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 1.6), new THREE.MeshStandardMaterial({ color: 0x1d4e6a, roughness: 0.5 }));
  cabin.position.set(0, 0.5, -0.4);
  boat.add(cabin);
  boat.position.set(108, -1.1, 20);
  boat.rotation.y = 0.6;
  scene.add(boat);

  const rainCount = 1600;
  const rainPositions = new Float32Array(rainCount * 3);
  const rainSpeeds = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 70;
    rainPositions[i * 3 + 1] = Math.random() * 36;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 70;
    rainSpeeds[i] = 16 + Math.random() * 18;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
  const rain = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: 0xd5e2ef, size: 0.07, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  rain.visible = false;
  rain.frustumCulled = false;
  scene.add(rain);

  const mapPoints = [];
  for (let i = 0; i <= 80; i++) mapPoints.push(curve.getPointAt(i / 80));

  let weather = "gold";
  let lightning = 0;
  const sunOffset = new THREE.Vector3(-48, 26, -28);

  function setWeather(next) {
    weather = next;
    const storm = next === "storm";
    skyUniforms.uHorizon.value.set(storm ? "#243044" : "#f2a06a");
    skyUniforms.uZenith.value.set(storm ? "#070b14" : "#1c6e86");
    skyUniforms.uNadir.value.set(storm ? "#101820" : "#c46b3c");
    skyUniforms.uSunColor.value.set(storm ? "#9bb4c8" : "#ffd2a4");
    skyUniforms.uSunStrength.value = storm ? 0.25 : 1;
    skyUniforms.uSunDir.value.set(storm ? -0.2 : -0.78, storm ? 0.75 : 0.32, storm ? 0.2 : -0.5).normalize();
    sun.color.set(storm ? "#b7c6d6" : "#ffc089");
    sun.intensity = storm ? 0.35 : 3.4;
    hemi.color.set(storm ? "#31465c" : "#ffc8a0");
    hemi.groundColor.set(storm ? "#121820" : "#1d3a42");
    hemi.intensity = storm ? 0.28 : 0.72;
    rim.intensity = storm ? 2.1 : 1.35;
    rain.visible = storm;
    roadMat.roughness = storm ? 0.18 : 0.55;
    cloudMat.color.set(storm ? "#8ea0b0" : "#fff3ea");
    cloudMat.opacity = storm ? 0.55 : 0.38;
    sunOffset.set(storm ? -20 : -48, storm ? 40 : 26, storm ? 10 : -28);
  }

  return {
    curve,
    colliders: [road, ground],
    sampleGround,
    mapPoints,
    sun,
    sunTarget,
    sunOffset,
    sky,
    setWeather,
    get weather() {
      return weather;
    },
    update(dt, time, camera) {
      waterUniforms.uTime.value = time;
      sky.position.copy(camera.position);
      rain.position.copy(camera.position);
      if (rain.visible) {
        const arr = rainGeo.attributes.position.array;
        for (let i = 0; i < rainCount; i++) {
          arr[i * 3 + 1] -= rainSpeeds[i] * dt;
          if (arr[i * 3 + 1] < -4) arr[i * 3 + 1] = 32;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }
      if (weather === "storm" && Math.random() < dt * 0.18) lightning = 1;
      lightning = Math.max(0, lightning - dt * 2.4);
      flash.intensity = lightning * 14;
      const sweep = time * 0.35;
      beamTarget.position.set(lh.position.x + Math.cos(sweep) * 50, 1, lh.position.z + Math.sin(sweep) * 50);
      gulls.forEach((g) => {
        g.angle += dt * g.sp;
        const x = Math.cos(g.angle) * g.r;
        const z = Math.sin(g.angle) * g.r * 0.75;
        g.mesh.position.set(x, g.y + Math.sin(time * 2 + g.angle) * 0.35, z);
        applyVehicleBasis(g.mesh, -Math.sin(g.angle), 0, Math.cos(g.angle) * 0.75);
        g.wing.rotation.z = Math.sin(time * 9 + g.angle) * 0.45;
      });
      clouds.forEach((c, i) => {
        c.position.x += dt * (1.2 + i * 0.15);
        if (c.position.x > 180) c.position.x = -180;
      });
      boat.position.y = -1.15 + Math.sin(time * 0.8) * 0.08;
    },
  };
}
