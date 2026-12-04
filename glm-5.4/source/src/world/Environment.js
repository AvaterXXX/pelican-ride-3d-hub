import * as THREE from 'three';

export const ATMOSPHERE_PRESETS = {
  sunset: {
    name: '黄金日落',
    skyTop: new THREE.Color(0x0b1d40),
    skyMid: new THREE.Color(0x5a2e5c),
    skyHorizon: new THREE.Color(0xf07238),
    sunColor: new THREE.Color(0xffc970),
    // Positioned artfully over the ocean horizon (right-forward) without blasting dead-center
    sunDir: new THREE.Vector3(0.66, 0.165, -0.73).normalize(),
    fogColor: new THREE.Color(0xb86248),
    fogDensity: 0.0020,
    oceanDeep: new THREE.Color(0x062138),
    oceanShallow: new THREE.Color(0x14506a),
    keyColor: 0xffb775,
    keyIntensity: 2.35,
    hemiSky: 0x5d8cc4,
    hemiGround: 0xa65838,
    hemiIntensity: 0.85,
    rimColor: 0x3ec6ff,
    rimIntensity: 1.25,
    exposure: 1.0,
    lampIntensity: 0.9,
    lampColor: 0xffa64d,
    speedLineColor: 0xffd28e,
    rain: false,
    lightning: false
  },
  neon: {
    name: '午夜霓虹',
    skyTop: new THREE.Color(0x030616),
    skyMid: new THREE.Color(0x101336),
    skyHorizon: new THREE.Color(0x3a145c),
    sunColor: new THREE.Color(0xff3b9a),
    sunDir: new THREE.Vector3(0.62, 0.14, -0.77).normalize(),
    fogColor: new THREE.Color(0x140d2b),
    fogDensity: 0.0026,
    oceanDeep: new THREE.Color(0x03081a),
    oceanShallow: new THREE.Color(0x111f48),
    keyColor: 0x76b8ff,
    keyIntensity: 1.35,
    hemiSky: 0x30458f,
    hemiGround: 0x381242,
    hemiIntensity: 0.78,
    rimColor: 0xff3b9a,
    rimIntensity: 1.9,
    exposure: 1.08,
    lampIntensity: 1.65,
    lampColor: 0x38e8ff,
    speedLineColor: 0x45f3ff,
    rain: false,
    lightning: false
  },
  storm: {
    name: '雷暴追击',
    skyTop: new THREE.Color(0x0b121c),
    skyMid: new THREE.Color(0x1b2838),
    skyHorizon: new THREE.Color(0x3f5466),
    sunColor: new THREE.Color(0x9ec5db),
    sunDir: new THREE.Vector3(0.46, 0.25, -0.85).normalize(),
    fogColor: new THREE.Color(0x233240),
    fogDensity: 0.0034,
    oceanDeep: new THREE.Color(0x07121c),
    oceanShallow: new THREE.Color(0x183042),
    keyColor: 0x99bdd6,
    keyIntensity: 1.45,
    hemiSky: 0x4b647a,
    hemiGround: 0x1a2630,
    hemiIntensity: 0.82,
    rimColor: 0x7ae2ff,
    rimIntensity: 1.45,
    exposure: 0.98,
    lampIntensity: 1.4,
    lampColor: 0xffc168,
    speedLineColor: 0xb8e6ff,
    rain: true,
    lightning: true
  }
};

function createFlareTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Subtle circular core
  const g = ctx.createRadialGradient(128, 64, 0, 128, 64, 58);
  g.addColorStop(0, 'rgba(255,244,215,0.85)');
  g.addColorStop(0.28, 'rgba(255,195,120,0.42)');
  g.addColorStop(0.7, 'rgba(255,120,45,0.08)');
  g.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 128);

  // Tasteful thin Hollywood anamorphic horizontal lens streak
  const h = ctx.createLinearGradient(0, 64, 256, 64);
  h.addColorStop(0, 'rgba(255,180,105,0)');
  h.addColorStop(0.32, 'rgba(255,210,150,0.22)');
  h.addColorStop(0.5, 'rgba(255,242,215,0.65)');
  h.addColorStop(0.68, 'rgba(255,210,150,0.22)');
  h.addColorStop(1, 'rgba(255,180,105,0)');
  ctx.fillStyle = h;
  ctx.fillRect(0, 61, 256, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class Environment {
  constructor(scene, renderer, soundEngine) {
    this.scene = scene;
    this.renderer = renderer;
    this.soundEngine = soundEngine;
    this.currentPresetKey = 'sunset';
    this.time = 0;
    this.lightningFlash = 0;
    this.nextLightning = 3.5;

    this.horizonGroup = new THREE.Group();
    scene.add(this.horizonGroup);

    this.fog = new THREE.FogExp2(0xb86248, 0.0020);
    scene.fog = this.fog;

    this._buildLights();
    this._buildSkyDome();
    this._buildOcean();
    this._buildDistantBridgeAndSkyline();
    this._buildSeagulls();
    this._buildRain();

    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();
    this.envRenderTarget = null;

    this.setAtmosphere('sunset', true);
  }

  _buildLights() {
    this.hemiLight = new THREE.HemisphereLight(0x5d8cc4, 0xa65838, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb775, 2.35);
    this.sunLight.position.set(36, 18, -40);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Classic Orange & Teal Hollywood rim light
    this.rimLight = new THREE.DirectionalLight(0x3ec6ff, 1.25);
    this.rimLight.position.set(-28, 12, 24);
    this.scene.add(this.rimLight);

    this.lightningLight = new THREE.DirectionalLight(0xd9f0ff, 0);
    this.lightningLight.position.set(-15, 45, -30);
    this.scene.add(this.lightningLight);
  }

  _buildSkyDome() {
    const skyGeo = new THREE.SphereGeometry(780, 32, 22);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x0b1d40) },
        uMidColor: { value: new THREE.Color(0x5a2e5c) },
        uHorizonColor: { value: new THREE.Color(0xf07238) },
        uSunColor: { value: new THREE.Color(0xffc970) },
        uSunDir: { value: new THREE.Vector3(0.66, 0.165, -0.73).normalize() },
        uTime: { value: 0 },
        uNightMode: { value: 0 },
        uFlash: { value: 0 }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uNightMode;
        uniform float uFlash;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.04;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, -0.15, 1.0);
          float hPos = max(0.0, h);

          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, hPos));
          col = mix(col, uTopColor, smoothstep(0.22, 0.85, hPos));

          if (h < 0.0) {
            col = mix(uHorizonColor * 0.72, uTopColor * 0.4, clamp(-h * 6.0, 0.0, 1.0));
          }

          // Controlled cinematic sun disc & gentle atmospheric aura (never white-outs bloom!)
          float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
          float sunGlow = pow(sunDot, 9.0) * 0.38 + pow(sunDot, 55.0) * 0.52;
          float sunDisc = smoothstep(0.9972, 0.9990, sunDot);
          col += uSunColor * sunGlow * (1.0 - uNightMode * 0.45);
          col = mix(col, uSunColor * 1.38, sunDisc * (1.0 - uNightMode * 0.30));

          if (dir.y > 0.02) {
            vec2 cloudUV = dir.xz / (dir.y + 0.22) * 1.45;
            cloudUV.x += uTime * 0.012;
            cloudUV.y -= uTime * 0.008;
            float c = fbm(cloudUV);
            float cloudMask = smoothstep(0.47, 0.78, c) * smoothstep(0.02, 0.18, dir.y) * smoothstep(0.95, 0.35, dir.y);
            vec3 cloudDark = mix(uMidColor * 0.58, uTopColor * 0.7, 0.4);
            vec3 cloudLit = mix(uHorizonColor * 1.02, uSunColor * 1.15, pow(sunDot, 3.0));
            vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.45, 0.75, c) * 0.65 + pow(sunDot, 4.0) * 0.55);
            col = mix(col, cloudCol, cloudMask * 0.68);
          }

          if (uNightMode > 0.1 && dir.y > 0.08) {
            vec2 starGrid = floor(dir.xz / (dir.y + 0.3) * 160.0);
            float s = hash(starGrid);
            if (s > 0.9955) {
              float twinkle = 0.6 + 0.4 * sin(uTime * 3.0 + s * 100.0);
              col += vec3(0.85, 0.92, 1.0) * twinkle * uNightMode * smoothstep(0.08, 0.3, dir.y);
            }
          }

          col += vec3(0.45, 0.62, 0.85) * uFlash * 0.75;

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.horizonGroup.add(this.skyMesh);

    const flareMat = new THREE.SpriteMaterial({
      map: createFlareTexture(),
      color: 0xffd28a,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    this.sunFlare = new THREE.Sprite(flareMat);
    this.sunFlare.scale.set(165, 52, 1);
    this.horizonGroup.add(this.sunFlare);
  }

  _buildOcean() {
    // Optimized 64x64 ocean plane with rich GLSL wave specular shimmer
    const oceanGeo = new THREE.PlaneGeometry(1400, 1400, 64, 64);
    oceanGeo.rotateX(-Math.PI / 2);

    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScrollZ: { value: 0 },
        uDeepColor: { value: new THREE.Color(0x062138) },
        uShallowColor: { value: new THREE.Color(0x14506a) },
        uHorizonColor: { value: new THREE.Color(0xf07238) },
        uSunColor: { value: new THREE.Color(0xffc970) },
        uSunDir: { value: new THREE.Vector3(0.66, 0.165, -0.73).normalize() },
        uFogColor: { value: new THREE.Color(0xb86248) },
        uFogDensity: { value: 0.0020 }
      },
      vertexShader: `
        uniform float uTime;
        uniform float uScrollZ;
        varying vec3 vWorldPos;
        varying float vWaveH;

        void main() {
          vec3 p = position;
          float wz = p.z - uScrollZ;
          float w1 = sin(p.x * 0.08 + uTime * 1.45) * cos(wz * 0.055 + uTime * 0.9) * 0.5;
          float w2 = sin(p.x * 0.19 - wz * 0.14 + uTime * 2.1) * 0.2;
          p.y += w1 + w2;
          vWaveH = w1 + w2;
          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uScrollZ;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        varying vec3 vWorldPos;
        varying float vWaveH;

        void main() {
          vec2 uv = vec2(vWorldPos.x, vWorldPos.z - uScrollZ);
          float nx = cos(uv.x * 0.18 + uTime * 1.7) * 0.14
                   + cos(uv.x * 0.45 - uv.y * 0.34 + uTime * 2.6) * 0.09
                   + sin(uv.x * 1.25 + uv.y * 0.95 - uTime * 3.4) * 0.055;
          float nz = sin(uv.y * 0.16 + uTime * 1.3) * 0.14
                   + sin(uv.x * 0.35 + uv.y * 0.48 - uTime * 2.3) * 0.09
                   + cos(uv.x * 1.05 - uv.y * 1.25 + uTime * 3.1) * 0.055;
          vec3 N = normalize(vec3(-nx, 1.0, -nz));
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          float fresnel = pow(1.0 - max(0.0, dot(N, V)), 4.0);
          vec3 baseWater = mix(uDeepColor, uShallowColor, clamp(vWaveH * 0.5 + 0.5, 0.0, 1.0));
          vec3 skyRefl = mix(uHorizonColor * 0.72, uSunColor * 0.65, fresnel);
          vec3 col = mix(baseWater, skyRefl, clamp(fresnel * 0.75 + 0.1, 0.0, 0.82));

          // Crisp golden glitter sparkles (clamped below whiteout threshold!)
          vec3 H = normalize(L + V);
          float specBroad = pow(max(0.0, dot(N, H)), 36.0) * 0.35;
          float specSharp = pow(max(0.0, dot(N, H)), 240.0) * 0.85;
          col += uSunColor * clamp(specBroad + specSharp, 0.0, 0.95);

          float shoreDist = vWorldPos.x - 13.0;
          if (shoreDist > 0.0 && shoreDist < 14.0) {
            float foamWave = sin(uv.y * 0.22 + uTime * 2.2) * 1.8 + sin(uv.y * 0.55 - uTime * 1.5) * 0.7;
            float foam = smoothstep(5.5, 0.4, shoreDist + foamWave) * 0.45;
            col = mix(col, vec3(0.88, 0.84, 0.80), clamp(foam, 0.0, 0.55));
          }

          float dist = length(cameraPosition - vWorldPos);
          float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.oceanMesh.position.set(580, -3.4, -120);
    this.scene.add(this.oceanMesh);
  }

  _buildDistantBridgeAndSkyline() {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(165, -3.5, -420);
    bridgeGroup.rotation.y = -0.34;

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x3b242a,
      roughness: 0.65,
      metalness: 0.55
    });
    const bridgeGlowMat = new THREE.MeshBasicMaterial({ color: 0xffb35c });
    this.bridgeGlowMat = bridgeGlowMat;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(360, 3.2, 12), steelMat);
    deck.position.set(0, 26, 0);
    bridgeGroup.add(deck);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(356, 0.7, 1.4), bridgeGlowMat);
    strip.position.set(0, 28.2, 6.2);
    bridgeGroup.add(strip);

    [-78, 78].forEach((tx) => {
      const tower = new THREE.Group();
      tower.position.set(tx, 0, 0);
      [-5.5, 5.5].forEach((tz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 92, 3.8), steelMat);
        leg.position.set(0, 46, tz);
        tower.add(leg);
      });
      [24, 54, 82].forEach((cy) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 13), steelMat);
        bar.position.set(0, cy, 0);
        tower.add(bar);
      });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff4030 }));
      beacon.position.set(0, 93.5, 0);
      tower.add(beacon);
      bridgeGroup.add(tower);
    });

    const cablePts = [];
    for (let i = -18; i <= 18; i++) {
      const x = i * 10;
      let y;
      if (Math.abs(x) <= 78) {
        const u = x / 78;
        y = 32 + 56 * u * u;
      } else {
        const u = (Math.abs(x) - 78) / 102;
        y = 88 * (1 - u) * (1 - u) + 27 * (1 - (1 - u) * (1 - u));
      }
      cablePts.push(new THREE.Vector3(x, y, 5.5));
    }
    const cableCurve = new THREE.CatmullRomCurve3(cablePts);
    const cableGeo = new THREE.TubeGeometry(cableCurve, 44, 0.75, 6, false);
    const cableFront = new THREE.Mesh(cableGeo, steelMat);
    const cableBack = cableFront.clone();
    cableBack.position.z = -11;
    bridgeGroup.add(cableFront, cableBack);

    this.horizonGroup.add(bridgeGroup);

    const mtnMat = new THREE.MeshStandardMaterial({
      color: 0x261d2e,
      roughness: 0.95,
      metalness: 0.05
    });
    const mountainDefs = [
      { x: -240, z: -480, r: 155, h: 118 },
      { x: -115, z: -520, r: 130, h: 92 },
      { x: -340, z: -340, r: 140, h: 105 },
      { x: 25, z: -560, r: 120, h: 68 },
      { x: -380, z: -120, r: 160, h: 98 }
    ];
    mountainDefs.forEach((m) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(m.r, m.h, 7), mtnMat);
      cone.position.set(m.x, m.h * 0.42 - 8, m.z);
      cone.rotation.y = m.x * 0.1;
      cone.scale.set(1.4, 1, 0.9);
      this.horizonGroup.add(cone);
    });

    const cityGroup = new THREE.Group();
    cityGroup.position.set(340, -3.5, -455);
    const cityMat = new THREE.MeshStandardMaterial({ color: 0x1a1929, roughness: 0.7 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffd088 });
    this.cityWinMat = winMat;
    for (let i = 0; i < 18; i++) {
      const bw = 6 + (i % 4) * 3.5;
      const bh = 18 + ((i * 23) % 52);
      const bx = (i - 9) * 11;
      const bz = ((i * 17) % 24) - 12;
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bw), cityMat);
      b.position.set(bx, bh * 0.5, bz);
      cityGroup.add(b);
      if (i % 2 === 0) {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.8, 1.2, bw * 0.8), winMat);
        crown.position.set(bx, bh - 2.5, bz);
        cityGroup.add(crown);
      }
    }
    this.horizonGroup.add(cityGroup);
  }

  _buildSeagulls() {
    this.seagulls = [];
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xffe8cc, side: THREE.DoubleSide });
    const wingGeo = new THREE.PlaneGeometry(1.1, 0.34);
    wingGeo.translate(0.55, 0, 0);

    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const leftW = new THREE.Mesh(wingGeo, birdMat);
      const rightW = new THREE.Mesh(wingGeo, birdMat);
      rightW.scale.x = -1;
      g.add(leftW, rightW);
      const angle = (i / 10) * Math.PI * 2;
      const radius = 26 + (i % 4) * 18;
      const y = 16 + (i % 5) * 4.5;
      g.position.set(36 + Math.cos(angle) * radius, y, -70 + Math.sin(angle) * radius);
      this.scene.add(g);
      this.seagulls.push({
        group: g,
        leftW,
        rightW,
        angle,
        radius,
        y,
        speed: 0.25 + (i % 3) * 0.12,
        flapPhase: i * 1.1,
        centerX: 48 + (i % 3) * 24,
        centerZ: -85 - (i % 4) * 35
      });
    }
  }

  _buildRain() {
    const count = 600;
    const positions = new Float32Array(count * 2 * 3);
    this.rainDrops = [];
    for (let i = 0; i < count; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 56,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 70 - 15,
        vy: 36 + Math.random() * 14
      });
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xaad8ff,
      transparent: true,
      opacity: 0.38,
      depthWrite: false
    });
    this.rainLines = new THREE.LineSegments(this.rainGeo, this.rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);
  }

  _refreshEnvironmentMap() {
    const envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(
      new THREE.SphereGeometry(50, 20, 14),
      this.skyMat.clone()
    );
    envScene.add(envSky);

    if (this.envRenderTarget) {
      this.envRenderTarget.dispose();
    }
    this.envRenderTarget = this.pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    envSky.geometry.dispose();
    envSky.material.dispose();
  }

  setAtmosphere(key, force = false) {
    const preset = ATMOSPHERE_PRESETS[key];
    if (!preset) return preset;
    if (!force && this.currentPresetKey === key) return preset;
    this.currentPresetKey = key;

    this.skyMat.uniforms.uTopColor.value.copy(preset.skyTop);
    this.skyMat.uniforms.uMidColor.value.copy(preset.skyMid);
    this.skyMat.uniforms.uHorizonColor.value.copy(preset.skyHorizon);
    this.skyMat.uniforms.uSunColor.value.copy(preset.sunColor);
    this.skyMat.uniforms.uSunDir.value.copy(preset.sunDir);
    this.skyMat.uniforms.uNightMode.value = key === 'neon' ? 1.0 : 0.0;

    this.oceanMat.uniforms.uDeepColor.value.copy(preset.oceanDeep);
    this.oceanMat.uniforms.uShallowColor.value.copy(preset.oceanShallow);
    this.oceanMat.uniforms.uHorizonColor.value.copy(preset.skyHorizon);
    this.oceanMat.uniforms.uSunColor.value.copy(preset.sunColor);
    this.oceanMat.uniforms.uSunDir.value.copy(preset.sunDir);
    this.oceanMat.uniforms.uFogColor.value.copy(preset.fogColor);
    this.oceanMat.uniforms.uFogDensity.value = preset.fogDensity;

    this.fog.color.copy(preset.fogColor);
    this.fog.density = preset.fogDensity;

    this.sunLight.color.setHex(preset.keyColor);
    this.sunLight.intensity = preset.keyIntensity;
    this.sunLight.position.copy(preset.sunDir).multiplyScalar(58);

    this.hemiLight.color.setHex(preset.hemiSky);
    this.hemiLight.groundColor.setHex(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.rimLight.color.setHex(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity;

    this.sunFlare.position.copy(preset.sunDir).multiplyScalar(680);
    this.sunFlare.material.color.copy(preset.sunColor);
    this.sunFlare.material.opacity = key === 'storm' ? 0.12 : (key === 'neon' ? 0.35 : 0.48);

    this.bridgeGlowMat.color.setHex(key === 'neon' ? 0x3ef0ff : 0xffb35c);
    this.cityWinMat.color.setHex(key === 'neon' ? 0xff49b0 : 0xffd088);

    this.rainLines.visible = preset.rain;
    this.renderer.toneMappingExposure = preset.exposure;

    this._refreshEnvironmentMap();
    return preset;
  }

  getPreset() {
    return ATMOSPHERE_PRESETS[this.currentPresetKey];
  }

  update(dt, worldDist, roadHeading, vehicleSpeedMps) {
    this.time += dt;
    this.skyMat.uniforms.uTime.value = this.time;
    this.oceanMat.uniforms.uTime.value = this.time;
    this.oceanMat.uniforms.uScrollZ.value = worldDist;

    this.horizonGroup.rotation.y = roadHeading * 0.85;

    const preset = this.getPreset();
    const cosH = Math.cos(roadHeading * 0.85);
    const sinH = Math.sin(roadHeading * 0.85);
    const sd = preset.sunDir;
    const rx = sd.x * cosH + sd.z * sinH;
    const rz = -sd.x * sinH + sd.z * cosH;
    this.sunLight.position.set(rx * 58, sd.y * 58 + 10, rz * 58);
    this.oceanMat.uniforms.uSunDir.value.set(rx, sd.y, rz).normalize();

    for (const s of this.seagulls) {
      s.angle += dt * s.speed;
      s.flapPhase += dt * 7.5;
      const nx = s.centerX + Math.cos(s.angle) * s.radius;
      const nz = s.centerZ + Math.sin(s.angle) * s.radius;
      s.group.position.set(nx, s.y + Math.sin(s.flapPhase * 0.5) * 0.6, nz);
      s.group.rotation.y = -s.angle;
      const flap = Math.sin(s.flapPhase) * 0.52;
      s.leftW.rotation.z = flap;
      s.rightW.rotation.z = -flap;
    }

    if (preset.rain) {
      const arr = this.rainGeo.attributes.position.array;
      const streakZ = Math.min(2.4, 0.35 + vehicleSpeedMps * 0.045);
      for (let i = 0; i < this.rainDrops.length; i++) {
        const r = this.rainDrops[i];
        r.y -= r.vy * dt;
        r.z += (vehicleSpeedMps * 0.9 + 6) * dt;
        if (r.y < 0 || r.z > 22) {
          r.y = 22 + Math.random() * 10;
          r.x = (Math.random() - 0.5) * 54;
          r.z = -48 + Math.random() * 62;
        }
        const idx = i * 6;
        arr[idx] = r.x;
        arr[idx + 1] = r.y;
        arr[idx + 2] = r.z;
        arr[idx + 3] = r.x - 0.14;
        arr[idx + 4] = r.y + 1.1;
        arr[idx + 5] = r.z - streakZ;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }

    if (preset.lightning) {
      this.nextLightning -= dt;
      if (this.nextLightning <= 0) {
        this.lightningFlash = 1.0;
        this.nextLightning = 3.2 + Math.random() * 5.5;
        if (this.soundEngine) this.soundEngine.playThunder();
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
        const pulse = this.lightningFlash > 0.6 ? 1.0 : this.lightningFlash * 1.4;
        this.lightningLight.intensity = pulse * 5.2;
        this.skyMat.uniforms.uFlash.value = pulse;
      } else {
        this.lightningLight.intensity = 0;
        this.skyMat.uniforms.uFlash.value = 0;
      }
    } else {
      this.lightningLight.intensity = 0;
      this.skyMat.uniforms.uFlash.value = 0;
    }
  }
}
