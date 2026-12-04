import * as THREE from 'three';

function createRoadTextures() {
  const w = 1024;
  const h = 1024;

  // Color map: cinematic dark wet asphalt with 3 lanes + shoulders
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d');

  // Base dark asphalt
  ctx.fillStyle = '#1b1d22';
  ctx.fillRect(0, 0, w, h);

  // Fine asphalt grain noise
  for (let i = 0; i < 24000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 22 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear tracks on the 3 lanes (road width = 20m, u in [0..1])
  // Lane centers at x = -4.6, 0, +4.6 -> u = 0.27, 0.50, 0.73
  const laneUs = [0.27, 0.50, 0.73];
  laneUs.forEach((u) => {
    const cx = u * w;
    [-26, 26].forEach((off) => {
      const grad = ctx.createLinearGradient(cx + off - 18, 0, cx + off + 18, 0);
      grad.addColorStop(0, 'rgba(10,12,15,0)');
      grad.addColorStop(0.5, 'rgba(8,10,13,0.38)');
      grad.addColorStop(1, 'rgba(10,12,15,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx + off - 18, 0, 36, h);
    });
  });

  // Outer shoulder solid white lines (x = -7.3 and +7.3 -> u = 0.135, 0.865)
  ctx.fillStyle = '#e7e2d4';
  ctx.fillRect(Math.floor(0.135 * w) - 5, 0, 10, h);
  ctx.fillRect(Math.floor(0.865 * w) - 5, 0, 10, h);

  // Double amber Hollywood coastal divider on left edge of fast lane (u = 0.155)
  ctx.fillStyle = '#f2a52c';
  ctx.fillRect(Math.floor(0.156 * w) - 4, 0, 5, h);
  ctx.fillRect(Math.floor(0.165 * w) - 4, 0, 5, h);

  // Dashed lane separators at x = -2.3 (u = 0.385) and x = +2.3 (u = 0.615)
  ctx.fillStyle = '#f2ede0';
  [0.385, 0.615].forEach((u) => {
    const lx = Math.floor(u * w) - 4;
    for (let y = 0; y < h; y += 256) {
      ctx.fillRect(lx, y + 36, 8, 124);
    }
  });

  // Curb edge bands
  ctx.fillStyle = '#33363d';
  ctx.fillRect(0, 0, 22, h);
  ctx.fillRect(w - 22, 0, 22, h);

  // Roughness map: creates cinematic wet-sheen asphalt reflections!
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rctx = roughCanvas.getContext('2d');
  rctx.fillStyle = '#808080';
  rctx.fillRect(0, 0, 512, 512);
  // Wet sheen patches (darker = glossier reflection of sunset & headlights!)
  for (let i = 0; i < 65; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    const rad = 24 + Math.random() * 68;
    const rg = rctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    rg.addColorStop(0, 'rgba(35,35,35,0.55)');
    rg.addColorStop(1, 'rgba(135,135,135,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(rx, ry, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  for (let i = 0; i < 6000; i++) {
    const v = 85 + Math.floor(Math.random() * 80);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.wrapS = THREE.ClampToEdgeWrapping;
  colorTex.wrapT = THREE.RepeatWrapping;
  colorTex.repeat.set(1, 24);
  colorTex.anisotropy = 8;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(1, 24);

  return { colorTex, roughTex };
}

function createGantrySignTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Classic California highway green sign with metallic border
  ctx.fillStyle = '#094b34';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#e8f0ec';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 996, 228);

  // Shield badge
  ctx.fillStyle = '#f5f5f5';
  ctx.beginPath();
  ctx.roundRect(48, 52, 128, 152, 24);
  ctx.fill();
  ctx.fillStyle = '#094b34';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CA HWY', 112, 95);
  ctx.font = 'bold 82px sans-serif';
  ctx.fillText('1', 112, 178);

  // Highway destination text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('PACIFIC COAST  ·  MALIBU', 216, 114);
  ctx.fillStyle = '#ffd56b';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('PELICAN EXPRESSWAY   ▲  NEXT 12 MI', 216, 184);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RoadSystem {
  constructor(scene) {
    this.scene = scene;
    this.roadWidth = 20;
    this.laneCenters = [-4.6, 0, 4.6]; // Left fast lane, middle lane, right coastal lane
    this.roadMinZ = -440;
    this.roadMaxZ = 100;
    this.roadLen = this.roadMaxZ - this.roadMinZ;
    this.segments = 88;

    this._buildCurvedRoadGeometry();
    this._buildPropsPools();
    this._buildTraffic();
  }

  // Smooth, sweeping Pacific Coast Highway centerline X(s)
  roadCenterX(s) {
    return Math.sin(s * 0.0042) * 34 + Math.sin(s * 0.0105 + 1.3) * 11;
  }

  roadSlope(s) {
    return Math.cos(s * 0.0042) * 34 * 0.0042 + Math.cos(s * 0.0105 + 1.3) * 11 * 0.0105;
  }

  roadHeading(s) {
    return Math.atan(this.roadSlope(s));
  }

  // Lateral offset of road centerline at forward distance d = -localZ relative to tangent at s0
  getBendX(s0, d) {
    return (this.roadCenterX(s0 + d) - this.roadCenterX(s0)) - this.roadSlope(s0) * d;
  }

  _buildCurvedRoadGeometry() {
    const { colorTex, roughTex } = createRoadTextures();
    this.roadColorTex = colorTex;
    this.roadRoughTex = roughTex;

    // 1. Dynamic bending road surface ribbon
    const roadGeo = new THREE.PlaneGeometry(this.roadWidth, this.roadLen, 6, this.segments);
    roadGeo.rotateX(-Math.PI / 2);
    roadGeo.translate(0, 0, (this.roadMinZ + this.roadMaxZ) * 0.5);
    this.roadBaseX = Float32Array.from(roadGeo.attributes.position.array);
    this.roadGeo = roadGeo;

    this.roadMat = new THREE.MeshStandardMaterial({
      map: colorTex,
      roughnessMap: roughTex,
      roughness: 0.42,
      metalness: 0.14
    });
    this.roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    this.roadMesh.receiveShadow = true;
    this.scene.add(this.roadMesh);

    // 2. Concrete coastal sea-wall on the right (+X = +10.4..+13.2) dropping into the ocean
    const wallGeo = new THREE.BoxGeometry(2.8, 5.2, this.roadLen, 1, 1, this.segments);
    wallGeo.translate(11.4, -2.05, (this.roadMinZ + this.roadMaxZ) * 0.5);
    this.wallBase = Float32Array.from(wallGeo.attributes.position.array);
    this.wallGeo = wallGeo;
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x676b73,
      roughness: 0.85,
      metalness: 0.08
    });
    this.wallMesh = new THREE.Mesh(wallGeo, wallMat);
    this.wallMesh.receiveShadow = true;
    this.scene.add(this.wallMesh);

    // 3. Left coastal cliff bank (-X = -10..-58) rising dramatically
    const cliffGeo = new THREE.PlaneGeometry(52, this.roadLen, 8, this.segments);
    cliffGeo.rotateX(-Math.PI / 2);
    cliffGeo.translate(-36, 0, (this.roadMinZ + this.roadMaxZ) * 0.5);
    const cPos = cliffGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const z = cPos.getZ(i);
      // Distance left of road edge (-10)
      const distLeft = Math.max(0, -10 - x);
      const strata = Math.sin(z * 0.065 + distLeft * 0.18) * 2.2 + Math.cos(z * 0.14 - distLeft * 0.09) * 1.1;
      const height = distLeft < 2.5
        ? distLeft * 0.35
        : Math.pow(distLeft - 1.5, 1.15) * 0.82 + Math.max(0, strata);
      cPos.setY(i, height - 0.15);
    }
    cliffGeo.computeVertexNormals();
    this.cliffBase = Float32Array.from(cliffGeo.attributes.position.array);
    this.cliffGeo = cliffGeo;

    const cliffMat = new THREE.MeshStandardMaterial({
      color: 0x5c473b,
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true
    });
    this.cliffMesh = new THREE.Mesh(cliffGeo, cliffMat);
    this.cliffMesh.receiveShadow = true;
    this.scene.add(this.cliffMesh);

    // 4. Right coastal steel guardrail ribbon (+X = +10.0)
    const railGeo = new THREE.BoxGeometry(0.24, 0.42, this.roadLen, 1, 1, this.segments);
    railGeo.translate(10.05, 0.78, (this.roadMinZ + this.roadMaxZ) * 0.5);
    this.railBase = Float32Array.from(railGeo.attributes.position.array);
    this.railGeo = railGeo;
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xc8d0da,
      roughness: 0.35,
      metalness: 0.78
    });
    this.railMesh = new THREE.Mesh(railGeo, railMat);
    this.railMesh.castShadow = true;
    this.scene.add(this.railMesh);

    // Left safety guardrail (-X = -10.05)
    const leftRailGeo = new THREE.BoxGeometry(0.24, 0.42, this.roadLen, 1, 1, this.segments);
    leftRailGeo.translate(-10.05, 0.78, (this.roadMinZ + this.roadMaxZ) * 0.5);
    this.leftRailBase = Float32Array.from(leftRailGeo.attributes.position.array);
    this.leftRailGeo = leftRailGeo;
    this.leftRailMesh = new THREE.Mesh(leftRailGeo, railMat);
    this.scene.add(this.leftRailMesh);
  }

  _createPalmTree(seed) {
    const g = new THREE.Group();
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x694d38, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x24592c,
      roughness: 0.72,
      side: THREE.DoubleSide
    });

    const segs = 6;
    const totalH = 9.5 + (seed % 4) * 1.7;
    const lean = ((seed % 5) - 2) * 0.24;
    let curX = 0;
    let curY = 0;
    for (let i = 0; i < segs; i++) {
      const rBot = 0.36 - i * 0.04;
      const rTop = 0.32 - i * 0.04;
      const sh = totalH / segs;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, sh + 0.1, 7), trunkMat);
      const tilt = lean * (i / segs) * 0.35;
      m.position.set(curX + Math.sin(tilt) * sh * 0.5, curY + sh * 0.5, 0);
      m.rotation.z = -tilt;
      m.castShadow = true;
      g.add(m);
      curX += Math.sin(tilt) * sh;
      curY += sh * 0.96;
    }

    const crown = new THREE.Group();
    crown.position.set(curX, curY, 0);
    const frondCount = 9;
    for (let f = 0; f < frondCount; f++) {
      const a = (f / frondCount) * Math.PI * 2 + seed;
      const frondPivot = new THREE.Group();
      frondPivot.rotation.y = a;

      // Curved multi-segment palm frond
      const blade1 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75), leafMat);
      blade1.position.set(1.2, 0.35, 0);
      blade1.rotation.x = -Math.PI / 2;
      blade1.rotation.y = -0.22;

      const blade2 = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.52), leafMat);
      blade2.position.set(3.15, -0.3, 0);
      blade2.rotation.x = -Math.PI / 2;
      blade2.rotation.y = 0.45;

      frondPivot.add(blade1, blade2);
      crown.add(frondPivot);
    }
    g.add(crown);
    g.userData.crown = crown;
    g.userData.phase = seed * 1.7;
    return g;
  }

  _createStreetLamp() {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x353b45, metalness: 0.75, roughness: 0.35 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 9.2, 8), poleMat);
    post.position.y = 4.6;
    post.castShadow = true;
    g.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.14), poleMat);
    arm.position.set(1.3, 9.1, 0);
    g.add(arm);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.42), poleMat);
    head.position.set(2.55, 8.95, 0);
    g.add(head);

    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.12, 0.32),
      this.lampBulbMat
    );
    bulb.position.set(2.55, 8.84, 0);
    g.add(bulb);

    // Subtle volumetric light cone halo underneath lamp
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(2.9, 8.6, 12, 1, true),
      this.lampConeMat
    );
    cone.position.set(2.55, 4.5, 0);
    g.add(cone);

    return g;
  }

  _createGantry() {
    const g = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x626b78, metalness: 0.72, roughness: 0.38 });
    [-10.8, 10.8].forEach((x) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 10.2, 10), metalMat);
      col.position.set(x, 5.1, 0);
      g.add(col);
    });
    const truss = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.65, 0.65), metalMat);
    truss.position.set(0, 9.4, 0);
    g.add(truss);

    const signMat = new THREE.MeshStandardMaterial({
      map: this.gantrySignTex,
      roughness: 0.4,
      metalness: 0.1,
      emissive: new THREE.Color(0x0c3d2c),
      emissiveIntensity: 0.45
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(12.2, 3.0, 0.25), signMat);
    sign.position.set(0, 9.3, 0.42);
    g.add(sign);

    // Overhead sign uplights
    [-4, 0, 4].forEach((lx) => {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.16, 0.3), this.lampBulbMat);
      lamp.position.set(lx, 7.65, 1.1);
      g.add(lamp);
    });

    return g;
  }

  _buildPropsPools() {
    this.lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffb866 });
    this.lampConeMat = new THREE.MeshBasicMaterial({
      color: 0xffa64d,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.gantrySignTex = createGantrySignTexture();

    // Street lamps spaced every 34m along the left side (facing road)
    this.lampSpacing = 34;
    this.lamps = [];
    const lampCount = Math.ceil(this.roadLen / this.lampSpacing) + 2;
    for (let i = 0; i < lampCount; i++) {
      const lamp = this._createStreetLamp();
      this.scene.add(lamp);
      this.lamps.push(lamp);
    }

    // Coastal reflector bollards on right guardrail every 18m
    this.bollardSpacing = 18;
    this.bollards = [];
    const bollardGeo = new THREE.BoxGeometry(0.16, 0.72, 0.16);
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0x2f3540, roughness: 0.5 });
    const glowCapGeo = new THREE.BoxGeometry(0.18, 0.14, 0.18);
    this.bollardGlowMat = new THREE.MeshBasicMaterial({ color: 0xff9a36 });
    const bollardCount = Math.ceil(this.roadLen / this.bollardSpacing) + 2;
    for (let i = 0; i < bollardCount; i++) {
      const b = new THREE.Group();
      const post = new THREE.Mesh(bollardGeo, bollardMat);
      post.position.y = 0.36;
      const cap = new THREE.Mesh(glowCapGeo, this.bollardGlowMat);
      cap.position.y = 0.68;
      b.add(post, cap);
      this.scene.add(b);
      this.bollards.push(b);
    }

    // Palm trees along left coastal cliff edge every 20m
    this.palmSpacing = 22;
    this.palms = [];
    const palmCount = Math.ceil(this.roadLen / this.palmSpacing) + 2;
    for (let i = 0; i < palmCount; i++) {
      const p = this._createPalmTree(i + 1);
      this.scene.add(p);
      this.palms.push(p);
    }

    // Coastal cliff boulders
    this.rockSpacing = 28;
    this.rocks = [];
    const rockGeo = new THREE.DodecahedronGeometry(2.6, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x4f3e35, roughness: 0.95, flatShading: true });
    const rockCount = Math.ceil(this.roadLen / this.rockSpacing) + 2;
    for (let i = 0; i < rockCount; i++) {
      const r = new THREE.Mesh(rockGeo, rockMat);
      r.scale.set(1.2 + (i % 3) * 0.45, 0.9 + (i % 4) * 0.35, 1.3 + (i % 2) * 0.5);
      r.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      this.scene.add(r);
      this.rocks.push(r);
    }

    // Highway overhead gantry signs every 240m
    this.gantrySpacing = 240;
    this.gantries = [];
    for (let i = 0; i < 3; i++) {
      const gantry = this._createGantry();
      this.scene.add(gantry);
      this.gantries.push(gantry);
    }
  }

  _createTrafficCarMesh(colorHex, style) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.24,
      metalness: 0.72
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f1a28,
      roughness: 0.12,
      metalness: 0.9
    });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.7 });

    // Lower body
    const length = style === 'suv' ? 4.6 : 4.35;
    const height = style === 'suv' ? 0.78 : 0.62;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.92, height, length), bodyMat);
    lower.position.y = 0.56;
    lower.castShadow = true;
    g.add(lower);

    // Cabin
    const cabLen = style === 'suv' ? 2.6 : 2.1;
    const cabH = style === 'suv' ? 0.68 : 0.52;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.64, cabH, cabLen), glassMat);
    cab.position.set(0, 0.56 + height * 0.5 + cabH * 0.45, 0.18);
    g.add(cab);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, cabLen * 0.85), bodyMat);
    roof.position.set(0, 0.56 + height * 0.5 + cabH * 0.92, 0.18);
    g.add(roof);

    // Headlights (front = -Z) & Tail lights (back = +Z)
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3d4 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2432 });
    [-0.68, 0.68].forEach((x) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), headMat);
      hl.position.set(x, 0.62, -length * 0.5 - 0.02);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.08), tailMat);
      tl.position.set(x, 0.64, length * 0.5 + 0.02);
      g.add(tl);
    });

    // Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheels = [];
    [
      [-0.95, 0.36, -1.35],
      [0.95, 0.36, -1.35],
      [-0.95, 0.36, 1.35],
      [0.95, 0.36, 1.35]
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, darkMat);
      w.position.set(wx, wy, wz);
      g.add(w);
      wheels.push(w);
    });
    g.userData.wheels = wheels;
    return g;
  }

  _buildTraffic() {
    const palette = [0xd9e3ef, 0x243b55, 0xc8372d, 0x266b63, 0xe8b84b, 0x2c2f38, 0x7b4e9e, 0xe86d2c];
    this.traffic = [];
    for (let i = 0; i < 8; i++) {
      const laneIdx = i % 3;
      const style = i % 3 === 0 ? 'suv' : 'coupe';
      const mesh = this._createTrafficCarMesh(palette[i % palette.length], style);
      this.scene.add(mesh);
      this.traffic.push({
        mesh,
        laneIdx,
        laneX: this.laneCenters[laneIdx],
        s: 65 + i * 56,
        speedMps: 18 + (i % 3) * 4.5 // ~65 - 97 km/h cruising traffic
      });
    }
  }

  setAtmosphereStyle(preset) {
    this.lampBulbMat.color.setHex(preset.lampColor);
    this.lampConeMat.color.setHex(preset.lampColor);
    this.lampConeMat.opacity = 0.065 * preset.lampIntensity;
    this.bollardGlowMat.color.setHex(preset.lampColor);
    this.roadMat.roughness = preset.rain ? 0.22 : (preset.lampIntensity > 1.2 ? 0.32 : 0.42);
  }

  _deformRibbon(geo, baseArray, s0) {
    const pos = geo.attributes.position.array;
    const count = pos.length / 3;
    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const bx = baseArray[idx];
      const bz = baseArray[idx + 2];
      const d = -bz;
      pos[idx] = bx + this.getBendX(s0, d);
    }
    geo.attributes.position.needsUpdate = true;
  }

  update(dt, worldDist, allowTraffic = true, playerLaneX = 0) {
    const s0 = worldDist;
    const heading0 = this.roadHeading(s0);

    // Scroll road texture UVs to match exact world distance traveled
    const uvScale = 24 / this.roadLen;
    this.roadColorTex.offset.y = -(s0 * uvScale) % 1;
    this.roadRoughTex.offset.y = -(s0 * uvScale) % 1;

    // Bend continuous road meshes smoothly along the upcoming curve
    this._deformRibbon(this.roadGeo, this.roadBaseX, s0);
    this._deformRibbon(this.wallGeo, this.wallBase, s0);
    this._deformRibbon(this.cliffGeo, this.cliffBase, s0);
    this._deformRibbon(this.railGeo, this.railBase, s0);
    this._deformRibbon(this.leftRailGeo, this.leftRailBase, s0);

    const time = performance.now() * 0.001;

    // Helper to position repeating roadside props by world mileage s
    const placeRepeating = (pool, spacing, callback) => {
      const firstIndex = Math.floor((s0 - this.roadMaxZ) / spacing);
      for (let i = 0; i < pool.length; i++) {
        const idx = firstIndex + i;
        const itemS = idx * spacing;
        const d = itemS - s0; // +d = ahead (-Z)
        const bx = this.getBendX(s0, d);
        const relYaw = this.roadHeading(itemS) - heading0;
        callback(pool[i], idx, itemS, d, bx, relYaw);
      }
    };

    placeRepeating(this.lamps, this.lampSpacing, (lamp, idx, itemS, d, bx, relYaw) => {
      lamp.position.set(bx - 10.6, 0, -d);
      lamp.rotation.y = -relYaw;
    });

    placeRepeating(this.bollards, this.bollardSpacing, (b, idx, itemS, d, bx, relYaw) => {
      b.position.set(bx + 10.4, 0, -d);
      b.rotation.y = -relYaw;
    });

    placeRepeating(this.palms, this.palmSpacing, (p, idx, itemS, d, bx, relYaw) => {
      const sideJitter = ((Math.abs(idx * 13) % 5) * 1.6);
      p.position.set(bx - 12.6 - sideJitter, 0.4 + sideJitter * 0.32, -d);
      p.rotation.y = -relYaw + (idx % 6) * 0.5;
      // Gentle coastal sea breeze sway
      if (p.userData.crown) {
        p.userData.crown.rotation.z = Math.sin(time * 1.6 + p.userData.phase) * 0.055;
      }
    });

    placeRepeating(this.rocks, this.rockSpacing, (r, idx, itemS, d, bx) => {
      const jitter = (Math.abs(idx * 19) % 6) * 1.8;
      r.position.set(bx - 13.5 - jitter, 0.8 + jitter * 0.28, -d);
    });

    placeRepeating(this.gantries, this.gantrySpacing, (g, idx, itemS, d, bx, relYaw) => {
      g.position.set(bx, 0, -d);
      g.rotation.y = -relYaw;
    });

    // Update AI highway traffic
    for (const car of this.traffic) {
      car.mesh.visible = allowTraffic;
      if (!allowTraffic) continue;

      car.s += car.speedMps * dt;

      // Recycle cars far behind or too far ahead
      const d = car.s - s0;
      if (d < -75) {
        // Respawn smoothly ahead
        let maxS = s0 + 290;
        for (const other of this.traffic) {
          if (other !== car && other.s > maxS - 45) {
            maxS = other.s + 52;
          }
        }
        car.s = maxS + Math.random() * 45;
        car.laneIdx = Math.floor(Math.random() * 3);
        car.laneX = this.laneCenters[car.laneIdx];
      } else if (d > 420) {
        car.s = s0 + 85 + Math.random() * 90;
      }

      // Gently avoid sitting right on top of player during slow cycling
      const relD = car.s - s0;
      if (Math.abs(relD) < 22 && Math.abs(car.laneX - playerLaneX) < 2.4 && car.speedMps < 28) {
        car.speedMps += 4 * dt;
      }

      const bx = this.getBendX(s0, relD);
      const relYaw = this.roadHeading(car.s) - heading0;
      car.mesh.position.set(bx + car.laneX, 0, -relD);
      car.mesh.rotation.y = -relYaw;

      for (const w of car.mesh.userData.wheels) {
        w.rotation.x -= (car.speedMps * dt) / 0.36;
      }
    }
  }
}
