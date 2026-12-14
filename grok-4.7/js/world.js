(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  class CinemaWorld {
    constructor(scene) {
      this.scene = scene;
      this.envMode = 'sunset';
      this.roadHalfWidth = 9.0; // Total 4-lane highway width = 18m
      this.roadSegsZ = 150;
      this.roadZNear = 68;
      this.roadZFar = -440;

      this.props = [];
      this.trafficCars = [];
      this.birds = [];
      this.particles = [];
      this.rainDrops = null;
      this.lightningFlash = 0;

      this._buildLighting();
      this._buildSkyDome();
      this._buildOcean();
      this._buildCurvedHighway();
      this._buildRoadsideProps();
      this._buildTraffic();
      this._buildBackgroundCinemaActors();
      this._buildParticleSystems();

      this.setEnvironment('sunset');
    }

    // Parametric sweeping Pacific Coast Highway centerline X(s)
    getRoadCenterX(s) {
      return Math.sin(s * 0.0052) * 20.0 + Math.sin(s * 0.0113) * 8.5;
    }

    getRoadSlope(s) {
      return Math.cos(s * 0.0052) * (20.0 * 0.0052) + Math.cos(s * 0.0113) * (8.5 * 0.0113);
    }

    getRoadYaw(s) {
      return Math.atan2(-this.getRoadSlope(s), 1.0);
    }

    _buildLighting() {
      const THREE = window.THREE;

      this.hemiLight = new THREE.HemisphereLight(0xffcfa0, 0x1d2b45, 0.95);
      this.scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(0xffa452, 3.6);
      this.sunLight.position.set(55, 24, -85);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 210;
      const d = 32;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      // Dramatic cinema teal rim-light from ocean/cliff side
      this.rimLight = new THREE.DirectionalLight(0x3ba8ff, 1.35);
      this.rimLight.position.set(-45, 18, 35);
      this.scene.add(this.rimLight);

      this.scene.fog = new THREE.FogExp2(0x2d1e2f, 0.0026);
    }

    _buildSkyDome() {
      const THREE = window.THREE;
      this.skyUniforms = {
        uTopColor: { value: new THREE.Color(0x0b1530) },
        uMidColor: { value: new THREE.Color(0x7c3448) },
        uHorizonColor: { value: new THREE.Color(0xff9244) },
        uSunDir: { value: new THREE.Vector3(0.46, 0.14, -0.87).normalize() },
        uSunColor: { value: new THREE.Color(0xffe19c) },
        uSunSize: { value: 1.0 },
        uStars: { value: 0.18 },
        uTime: { value: 0 }
      };

      const skyMat = new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uMidColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSunSize;
          uniform float uStars;
          uniform float uTime;
          varying vec3 vDir;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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
              p *= 2.05;
              a *= 0.5;
            }
            return v;
          }

          void main() {
            vec3 dir = normalize(vDir);
            float h = clamp(dir.y, 0.0, 1.0);

            vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
            sky = mix(sky, uTopColor, smoothstep(0.20, 0.72, h));

            // Cinematic sunset clouds band
            if (dir.y > 0.01) {
              vec2 cloudUV = dir.xz / (dir.y + 0.22) * 1.45 + vec2(uTime * 0.012, -uTime * 0.018);
              float c = fbm(cloudUV);
              float cloudMask = smoothstep(0.46, 0.78, c) * smoothstep(0.01, 0.14, dir.y) * smoothstep(0.85, 0.2, dir.y);
              float sunRim = pow(max(dot(dir, uSunDir), 0.0), 4.0);
              vec3 cloudCol = mix(uMidColor * 0.75, uSunColor * 1.35, 0.35 + sunRim * 0.65);
              sky = mix(sky, cloudCol, cloudMask * 0.62);
            }

            // Blazing Hollywood Sun Disc + Anamorphic Halo
            float sunDot = max(dot(dir, uSunDir), 0.0);
            float sunDisc = smoothstep(0.9982, 0.9994, sunDot) * uSunSize;
            float sunHalo = pow(sunDot, 22.0) * 0.65 * uSunSize;
            float sunBloom = pow(sunDot, 5.0) * 0.25 * uSunSize;
            // Subtle horizontal anamorphic lens flare streak!
            float horizStreak = exp(-abs(dir.y - uSunDir.y) * 52.0) * pow(sunDot, 9.0) * 0.38 * uSunSize;
            sky += uSunColor * (sunDisc * 2.8 + sunHalo + sunBloom + horizStreak);

            // Crisp stars at twilight/night
            if (uStars > 0.02 && dir.y > 0.08) {
              vec2 st = floor(dir.xz / (dir.y + 0.15) * 140.0);
              float s = hash(st);
              if (s > 0.994) {
                float twinkle = 0.6 + 0.4 * sin(uTime * 3.0 + s * 100.0);
                sky += vec3(0.85, 0.92, 1.0) * uStars * twinkle * smoothstep(0.08, 0.35, dir.y);
              }
            }

            gl_FragColor = vec4(sky, 1.0);
          }
        `
      });

      this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(950, 36, 24), skyMat);
      this.scene.add(this.skyMesh);
    }

    _buildOcean() {
      const THREE = window.THREE;
      this.oceanUniforms = {
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(0x091d36) },
        uShallowColor: { value: new THREE.Color(0x164c6b) },
        uSunDir: { value: new THREE.Vector3(0.46, 0.14, -0.87).normalize() },
        uSunColor: { value: new THREE.Color(0xffb45a) },
        uFogColor: { value: new THREE.Color(0x2d1e2f) },
        uFogDensity: { value: 0.0026 }
      };

      const oceanMat = new THREE.ShaderMaterial({
        uniforms: this.oceanUniforms,
        vertexShader: `
          uniform float uTime;
          varying vec3 vWorldPos;
          varying float vWave;
          void main() {
            vec3 pos = position;
            float w = sin(pos.x * 0.09 + uTime * 1.8) * 0.35 + cos(pos.z * 0.07 + uTime * 1.4) * 0.3;
            pos.y += w;
            vWave = w;
            vec4 wp = modelMatrix * vec4(pos, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uDeepColor;
          uniform vec3 uShallowColor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform vec3 uFogColor;
          uniform float uFogDensity;
          varying vec3 vWorldPos;
          varying float vWave;

          void main() {
            vec3 V = normalize(cameraPosition - vWorldPos);
            // Animated wave normal perturbation
            float nx = cos(vWorldPos.x * 0.25 + uTime * 2.2) * 0.08 + sin(vWorldPos.z * 0.35 - uTime * 1.8) * 0.06;
            float nz = sin(vWorldPos.z * 0.22 + uTime * 1.9) * 0.09 + cos(vWorldPos.x * 0.31 + uTime * 2.5) * 0.05;
            vec3 N = normalize(vec3(nx, 1.0, nz));

            float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
            vec3 baseCol = mix(uDeepColor, uShallowColor, clamp(vWave * 0.6 + 0.5, 0.0, 1.0));
            vec3 col = mix(baseCol, uSunColor * 0.55, fresnel * 0.65);

            // Blazing golden sunset glitter path across ocean
            vec3 H = normalize(uSunDir + V);
            float spec = pow(max(dot(N, H), 0.0), 96.0);
            float broadSpec = pow(max(dot(N, H), 0.0), 14.0);
            col += uSunColor * (spec * 3.4 + broadSpec * 0.42);

            float dist = length(cameraPosition - vWorldPos);
            float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
            col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

            gl_FragColor = vec4(col, 1.0);
          }
        `
      });

      const oceanGeo = new THREE.PlaneGeometry(1800, 1400, 64, 64);
      oceanGeo.rotateX(-Math.PI / 2);
      this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
      this.oceanMesh.position.set(160, -8.5, -180);
      this.scene.add(this.oceanMesh);

      // Left-side vast coastal valley / cliff ground plane beneath cliffs
      const terrainMat = new THREE.MeshStandardMaterial({
        color: 0x3b2c26,
        roughness: 0.94,
        metalness: 0.04
      });
      const leftGround = new THREE.Mesh(new THREE.PlaneGeometry(900, 1400), terrainMat);
      leftGround.rotation.x = -Math.PI / 2;
      leftGround.position.set(-450, -3.5, -180);
      leftGround.receiveShadow = true;
      this.scene.add(leftGround);
    }

    _buildCurvedHighway() {
      const THREE = window.THREE;
      const { map, roughnessMap } = window.PelicanCinema.Textures.createAsphaltTextures();
      map.repeat.set(1, 24);
      roughnessMap.repeat.set(1, 24);
      this.roadMap = map;
      this.roadRoughMap = roughnessMap;

      // Dynamic curved road ribbon mesh
      const segZ = this.roadSegsZ;
      const roadGeo = new THREE.PlaneGeometry(this.roadHalfWidth * 2, this.roadZNear - this.roadZFar, 2, segZ);
      roadGeo.rotateX(-Math.PI / 2);
      // Shift Z so plane spans [roadZFar, roadZNear]
      const zCenter = (this.roadZNear + this.roadZFar) * 0.5;
      roadGeo.translate(0, 0, zCenter);

      // Store base local X offsets (-halfW, 0, +halfW) and base Z for fast vertex morphing
      const pos = roadGeo.attributes.position;
      this.roadBaseX = new Float32Array(pos.count);
      this.roadBaseZ = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        this.roadBaseX[i] = pos.getX(i);
        this.roadBaseZ[i] = pos.getZ(i);
      }

      this.roadMat = new THREE.MeshStandardMaterial({
        map: map,
        roughnessMap: roughnessMap,
        roughness: 0.62,
        metalness: 0.14
      });

      this.roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
      this.roadMesh.receiveShadow = true;
      this.scene.add(this.roadMesh);

      // Dynamic Concrete Viaduct Curb & Steel Guardrails on BOTH edges of the highway!
      const buildBarrierRibbon = (offsetX, height, width, color) => {
        const g = new THREE.BufferGeometry();
        const verts = new Float32Array((segZ + 1) * 4 * 3);
        const indices = [];
        for (let i = 0; i < segZ; i++) {
          const a = i * 4;
          const b = (i + 1) * 4;
          // Top face
          indices.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
          // Inner side face
          indices.push(a + 0, b + 0, b + 1, a + 0, b + 1, a + 1);
          // Outer side face
          indices.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
        }
        g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
        g.setIndex(indices);
        const m = new THREE.Mesh(
          g,
          new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35 })
        );
        m.castShadow = true;
        m.receiveShadow = true;
        this.scene.add(m);
        return { mesh: m, offsetX, height, width };
      };

      this.barriers = [
        buildBarrierRibbon(-this.roadHalfWidth - 0.35, 0.92, 0.55, 0x7c8594),
        buildBarrierRibbon(this.roadHalfWidth + 0.35, 0.92, 0.55, 0x7c8594)
      ];

      // Viaduct concrete deck underside skirting on ocean side so highway feels like an elevated Big Sur coastal viaduct!
      this.viaductSkirt = buildBarrierRibbon(this.roadHalfWidth + 0.7, -8.5, 1.4, 0x454b58);
    }

    _updateCurvedHighway(progress) {
      // Morph road vertices to follow exact parametric curve ahead of hero
      const pos = this.roadMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const lz = this.roadBaseZ[i];
        const worldS = progress - lz;
        const cx = this.getRoadCenterX(worldS);
        pos.setX(i, cx + this.roadBaseX[i]);
      }
      pos.needsUpdate = true;

      // Scroll asphalt texture UV smoothly with progress
      const uvOffset = -(progress / (this.roadZNear - this.roadZFar)) * 24;
      this.roadMap.offset.y = uvOffset;
      this.roadRoughMap.offset.y = uvOffset;

      // Morph concrete guardrails & viaduct edge
      const segZ = this.roadSegsZ;
      const updateRibbon = (b) => {
        const arr = b.mesh.geometry.attributes.position.array;
        const halfW = b.width * 0.5;
        const y0 = b.height > 0 ? 0 : b.height;
        const y1 = b.height > 0 ? b.height : 0.05;
        for (let i = 0; i <= segZ; i++) {
          const t = i / segZ;
          const lz = this.roadZNear + (this.roadZFar - this.roadZNear) * t;
          const cx = this.getRoadCenterX(progress - lz) + b.offsetX;
          const idx = i * 12;
          arr[idx + 0] = cx - halfW; arr[idx + 1] = y0; arr[idx + 2] = lz;
          arr[idx + 3] = cx - halfW; arr[idx + 4] = y1; arr[idx + 5] = lz;
          arr[idx + 6] = cx + halfW; arr[idx + 7] = y1; arr[idx + 8] = lz;
          arr[idx + 9] = cx + halfW; arr[idx + 10] = y0; arr[idx + 11] = lz;
        }
        b.mesh.geometry.attributes.position.needsUpdate = true;
        b.mesh.geometry.computeVertexNormals();
      };

      this.barriers.forEach(updateRibbon);
      updateRibbon(this.viaductSkirt);
    }

    _buildRoadsideProps() {
      const THREE = window.THREE;
      const signTex1 = window.PelicanCinema.Textures.createHighwaySignTexture('PACIFIC COAST HWY', 'SUNSET OVERDRIVE  •  HOLLYWOOD COVE ▲');
      const signTex2 = window.PelicanCinema.Textures.createHighwaySignTexture('GOLDEN BAY BRIDGE', 'PELICAN EXPRESS LANE  •  NO SPEED LIMIT ▲');

      const matPole = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.4, metalness: 0.8 });
      const matBulb = new THREE.MeshStandardMaterial({
        color: 0xffdf9e,
        emissive: 0xffa838,
        emissiveIntensity: 4.5
      });
      this.matLampBulb = matBulb;

      const matRock = new THREE.MeshStandardMaterial({ color: 0x5c4236, roughness: 0.92, metalness: 0.05 });
      const matRockDark = new THREE.MeshStandardMaterial({ color: 0x3f2d28, roughness: 0.95, metalness: 0.04 });
      const matTrunk = new THREE.MeshStandardMaterial({ color: 0x593e2e, roughness: 0.9 });
      const matLeaf = new THREE.MeshStandardMaterial({ color: 0x1d4d32, roughness: 0.72, side: THREE.DoubleSide });
      const matPylon = new THREE.MeshStandardMaterial({ color: 0xc23a2b, roughness: 0.42, metalness: 0.55 });
      const matBeacon = new THREE.MeshStandardMaterial({ color: 0xff2a3c, emissive: 0xff1e33, emissiveIntensity: 4.0 });

      const matCatEye = new THREE.MeshStandardMaterial({
        color: 0x36e6ff,
        emissive: 0x2de2ff,
        emissiveIntensity: 3.5
      });

      const spawnSpan = 520;
      this.propSpan = spawnSpan;

      // 1. Sleek curved coastal streetlights every 26m on alternating/both sides
      for (let s = -40; s < spawnSpan - 40; s += 26) {
        [-1, 1].forEach((side) => {
          const lamp = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 8.2, 8), matPole);
          pole.position.y = 4.1;
          lamp.add(pole);

          const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.16), matPole);
          arm.position.set(-side * 1.25, 8.1, 0);
          lamp.add(arm);

          const head = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 0.32), matBulb);
          head.position.set(-side * 2.25, 8.0, 0);
          lamp.add(head);

          // Glowing roadside reflector marker post
          const marker = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), matCatEye);
          marker.position.set(-side * 0.5, 1.05, 0);
          lamp.add(marker);

          this.scene.add(lamp);
          this.props.push({
            mesh: lamp,
            s: s,
            offsetX: side * (this.roadHalfWidth + 0.85),
            y: 0,
            alignRoad: true
          });
        });
      }

      // 2. Dramatic Pacific Sea Cliffs & Sculpted Canyon Mesas cleanly off the Left (-X) highway edge!
      for (let i = 0; i < 18; i++) {
        const s = -50 + (i / 18) * spawnSpan;
        const cliff = new THREE.Group();
        const h = 18 + (i % 5) * 10;
        const r = 11 + (i % 4) * 3.8;
        const geo = new THREE.DodecahedronGeometry(r, 1);
        geo.scale(1.15, h / r, 1.35);
        const rock = new THREE.Mesh(geo, i % 2 === 0 ? matRock : matRockDark);
        rock.position.y = h * 0.34 - 4;
        rock.rotation.y = i * 1.3;
        rock.receiveShadow = true;
        cliff.add(rock);

        // Secondary sunlit canyon terrace ridge behind main cliff
        if (i % 2 === 0) {
          const ridge = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.85, 1), matRock);
          ridge.scale.set(1.2, (h * 1.35) / r, 1.4);
          ridge.position.set(-r * 1.1, h * 0.45 - 3, 4);
          cliff.add(ridge);
        }

        this.scene.add(cliff);
        // Safely outside roadHalfWidth + full scaled cliff radius + 12m canyon shoulder!
        const safeOffsetX = -(this.roadHalfWidth + r * 1.25 + 12 + (i % 3) * 8);
        this.props.push({
          mesh: cliff,
          s,
          offsetX: safeOffsetX,
          y: 0,
          alignRoad: false
        });
      }

      // 3. California Coastal Palm Trees lining the cliff edge & overlook
      const makePalm = (scale) => {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.32 * scale, 9.5 * scale, 8), matTrunk);
        trunk.position.y = 4.75 * scale;
        trunk.rotation.z = -0.14;
        g.add(trunk);

        const crown = new THREE.Group();
        crown.position.set(0.65 * scale, 9.4 * scale, 0);
        g.add(crown);
        for (let f = 0; f < 7; f++) {
          const ang = (f / 7) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.75 * scale, 4.2 * scale, 4), matLeaf);
          frond.rotation.z = Math.PI * 0.55;
          frond.rotation.y = ang;
          frond.position.set(Math.cos(ang) * 1.7 * scale, -0.3 * scale, Math.sin(ang) * 1.7 * scale);
          crown.add(frond);
        }
        return g;
      };

      for (let i = 0; i < 20; i++) {
        const s = -30 + i * (spawnSpan / 20);
        const palm = makePalm(0.85 + (i % 3) * 0.22);
        this.scene.add(palm);
        this.props.push({
          mesh: palm,
          s,
          offsetX: -(this.roadHalfWidth + 3.4 + (i % 3) * 1.8),
          y: 0,
          alignRoad: false
        });
      }

      // 4. Grand Golden-Gate Style Suspension Bridge Arch Pylons + Highway Gantry Signs!
      for (let i = 0; i < 3; i++) {
        const s = 55 + i * 170;
        const arch = new THREE.Group();

        [-10.2, 10.2].forEach((px) => {
          const tower = new THREE.Mesh(new THREE.BoxGeometry(1.35, 29, 1.85), matPylon);
          tower.position.set(px, 11.5, 0);
          tower.castShadow = true;
          arch.add(tower);

          const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), matBeacon);
          beacon.position.set(px, 26.3, 0);
          arch.add(beacon);
        });

        // Upper suspension crossbeams
        const beamHigh = new THREE.Mesh(new THREE.BoxGeometry(22.0, 1.4, 1.4), matPylon);
        beamHigh.position.set(0, 23.2, 0);
        arch.add(beamHigh);

        const beamMid = new THREE.Mesh(new THREE.BoxGeometry(21.4, 1.0, 1.1), matPylon);
        beamMid.position.set(0, 12.2, 0);
        arch.add(beamMid);

        // Highway Overhead Sign mounted on mid beam
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(12.2, 3.05),
          new THREE.MeshStandardMaterial({
            map: i % 2 === 0 ? signTex1 : signTex2,
            roughness: 0.35,
            emissive: 0x1a3829,
            emissiveIntensity: 0.55
          })
        );
        sign.position.set(0, 11.2, 0.72);
        arch.add(sign);

        this.scene.add(arch);
        this.props.push({
          mesh: arch,
          s,
          offsetX: 0,
          y: 0,
          alignRoad: true
        });
      }

      // 5. Scenic Volcanic Ocean Sea-Stacks & Distant Islands on Right (+X)
      for (let i = 0; i < 8; i++) {
        const s = -20 + i * (spawnSpan / 8);
        const island = new THREE.Group();
        const r = 9 + (i % 4) * 5;
        const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), matRockDark);
        mainRock.scale.set(1.4, 0.85 + (i % 3) * 0.35, 1.7);
        mainRock.position.y = -3.5;
        mainRock.rotation.y = i * 0.9;
        island.add(mainRock);

        const subRock = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.55, 1), matRock);
        subRock.scale.set(1.2, 1.1, 1.3);
        subRock.position.set(r * 0.8, -5.5, r * 0.5);
        island.add(subRock);

        this.scene.add(island);
        this.props.push({
          mesh: island,
          s,
          offsetX: 78 + (i % 4) * 34,
          y: -3.5,
          alignRoad: false
        });
      }
    }

    _buildTraffic() {
      const THREE = window.THREE;
      const colors = [0x2a66c9, 0xd4d9e2, 0xe8483c, 0x268b7a, 0xeb9e2b];
      const lanes = [-5.2, -1.8, 1.8, 5.2];

      for (let i = 0; i < 6; i++) {
        const g = new THREE.Group();
        const matCar = new THREE.MeshStandardMaterial({
          color: colors[i % colors.length],
          roughness: 0.25,
          metalness: 0.75
        });
        const matDark = new THREE.MeshStandardMaterial({ color: 0x13161e, roughness: 0.6 });
        const matTail = new THREE.MeshStandardMaterial({ color: 0xff1c36, emissive: 0xff1830, emissiveIntensity: 3.0 });
        const matHead = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5d8, emissiveIntensity: 3.5 });

        const body = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.62, 4.3), matCar);
        body.position.y = 0.56;
        body.castShadow = true;
        g.add(body);

        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.54, 2.1), matDark);
        cabin.position.set(0, 1.10, 0.15);
        g.add(cabin);

        const tail = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.08), matTail);
        tail.position.set(0, 0.68, 2.16);
        g.add(tail);

        const head = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.08), matHead);
        head.position.set(0, 0.64, -2.16);
        g.add(head);

        this.scene.add(g);
        this.trafficCars.push({
          mesh: g,
          s: 65 + i * 74,
          laneX: lanes[i % lanes.length],
          speedMs: 18 + (i % 3) * 5.5
        });
      }
    }

    getClosestTrafficAhead(progress, heroRelX) {
      let best = null;
      for (const tc of this.trafficCars) {
        const dist = tc.s - progress;
        if (dist > 4 && dist < 70 && Math.abs(tc.laneX - heroRelX) < 3.2) {
          if (!best || dist < best.dist) {
            best = { dist, laneX: tc.laneX };
          }
        }
      }
      return best;
    }

    _buildBackgroundCinemaActors() {
      const THREE = window.THREE;

      // 1. Hollywood Action Film Helicopter tracking in the sunset sky!
      this.heli = new THREE.Group();
      const matHeli = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.35, metalness: 0.8 });
      const matGlass = new THREE.MeshStandardMaterial({ color: 0x3ec8ff, emissive: 0x104466, roughness: 0.1, metalness: 0.9 });
      const fuse = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 12), matHeli);
      fuse.scale.set(0.95, 0.88, 1.85);
      this.heli.add(fuse);

      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10), matGlass);
      cockpit.position.set(0, 0.08, -0.95);
      cockpit.scale.set(0.92, 0.72, 1.0);
      this.heli.add(cockpit);

      const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 4.4, 8), matHeli);
      tailBoom.rotation.x = Math.PI / 2;
      tailBoom.position.set(0, 0.18, 3.1);
      this.heli.add(tailBoom);

      this.heliRotor = new THREE.Group();
      this.heliRotor.position.set(0, 1.35, 0);
      const blade1 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.05, 0.24), matHeli);
      const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 8.5), matHeli);
      this.heliRotor.add(blade1, blade2);
      this.heli.add(this.heliRotor);

      this.heliBeacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff2b3d })
      );
      this.heliBeacon.position.set(0, -1.05, 0);
      this.heli.add(this.heliBeacon);

      this.heli.position.set(34, 24, -55);
      this.scene.add(this.heli);

      // 2. Soaring Coastal Seabirds Flock
      const birdMat = new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.6, side: THREE.DoubleSide });
      for (let i = 0; i < 8; i++) {
        const b = new THREE.Group();
        const wingL = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34), birdMat);
        wingL.position.x = -0.55;
        const wingR = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34), birdMat);
        wingR.position.x = 0.55;
        b.add(wingL, wingR);
        b.position.set(14 + i * 5.5, 16 + (i % 3) * 4, -40 - i * 18);
        this.scene.add(b);
        this.birds.push({ group: b, wingL, wingR, phase: i * 1.1, baseX: 18 + i * 6, baseY: 16 + (i % 3) * 4 });
      }
    }

    _buildParticleSystems() {
      const THREE = window.THREE;
      const smokeTex = window.PelicanCinema.Textures.createSmokeTexture();
      const sparkTex = window.PelicanCinema.Textures.createGlowSpriteTexture('rgba(255,250,210,1)', 'rgba(255,140,30,0.75)');

      this.smokeMat = new THREE.SpriteMaterial({
        map: smokeTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      });
      this.sparkMat = new THREE.SpriteMaterial({
        map: sparkTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      // Storm rain streak particles (toggled in Storm mode)
      const rainCount = 900;
      const rainGeo = new THREE.BufferGeometry();
      const rainPos = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        rainPos[i * 3 + 0] = (Math.random() - 0.5) * 70;
        rainPos[i * 3 + 1] = Math.random() * 28;
        rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
      this.rainDrops = new THREE.Points(
        rainGeo,
        new THREE.PointsMaterial({
          color: 0xaad4ff,
          size: 0.22,
          transparent: true,
          opacity: 0.55,
          depthWrite: false
        })
      );
      this.rainDrops.visible = false;
      this.scene.add(this.rainDrops);
    }

    spawnParticle(type, pos, vel) {
      const THREE = window.THREE;
      if (this.particles.length > 140) return;
      const mat = (type === 'spark' ? this.sparkMat : this.smokeMat).clone();
      const sprite = new THREE.Sprite(mat);
      sprite.position.copy(pos);
      const scale = type === 'spark' ? 0.35 : 0.75;
      sprite.scale.set(scale, scale, 1);
      this.scene.add(sprite);
      this.particles.push({
        sprite,
        type,
        vel: vel.clone(),
        life: 0,
        maxLife: type === 'spark' ? 0.45 : 0.85
      });
    }

    setEnvironment(mode) {
      const THREE = window.THREE;
      this.envMode = mode;

      if (mode === 'sunset') {
        this.skyUniforms.uTopColor.value.setHex(0x0d1b3d);
        this.skyUniforms.uMidColor.value.setHex(0x8c354c);
        this.skyUniforms.uHorizonColor.value.setHex(0xff9442);
        this.skyUniforms.uSunColor.value.setHex(0xffe19c);
        this.skyUniforms.uSunSize.value = 1.0;
        this.skyUniforms.uStars.value = 0.22;

        this.oceanUniforms.uDeepColor.value.setHex(0x0a2240);
        this.oceanUniforms.uShallowColor.value.setHex(0x1a5678);
        this.oceanUniforms.uSunColor.value.setHex(0xffb45a);
        this.oceanUniforms.uFogColor.value.setHex(0x3a2433);
        this.oceanUniforms.uFogDensity.value = 0.0024;

        this.scene.fog.color.setHex(0x3a2433);
        this.scene.fog.density = 0.0024;

        this.sunLight.color.setHex(0xffaa5c);
        this.sunLight.intensity = 2.15;
        this.hemiLight.color.setHex(0xffd4a8);
        this.hemiLight.groundColor.setHex(0x21304d);
        this.hemiLight.intensity = 0.85;
        this.rimLight.color.setHex(0x45b0ff);
        this.rimLight.intensity = 1.05;
        this.roadMat.roughness = 0.58;
        this.matLampBulb.emissiveIntensity = 3.2;
        this.rainDrops.visible = false;
      } else if (mode === 'night') {
        this.skyUniforms.uTopColor.value.setHex(0x030612);
        this.skyUniforms.uMidColor.value.setHex(0x0d1633);
        this.skyUniforms.uHorizonColor.value.setHex(0x2c1b4d);
        this.skyUniforms.uSunColor.value.setHex(0x9dc6ff);
        this.skyUniforms.uSunSize.value = 0.35;
        this.skyUniforms.uStars.value = 1.0;

        this.oceanUniforms.uDeepColor.value.setHex(0x030816);
        this.oceanUniforms.uShallowColor.value.setHex(0x0c2142);
        this.oceanUniforms.uSunColor.value.setHex(0x52c8ff);
        this.oceanUniforms.uFogColor.value.setHex(0x0b1024);
        this.oceanUniforms.uFogDensity.value = 0.0031;

        this.scene.fog.color.setHex(0x0b1024);
        this.scene.fog.density = 0.0031;

        this.sunLight.color.setHex(0x6da4ff);
        this.sunLight.intensity = 1.45;
        this.hemiLight.color.setHex(0x3d5c99);
        this.hemiLight.groundColor.setHex(0x101320);
        this.hemiLight.intensity = 0.65;
        this.rimLight.color.setHex(0xff3b7f);
        this.rimLight.intensity = 1.6;
        this.roadMat.roughness = 0.34;
        this.matLampBulb.emissiveIntensity = 6.5;
        this.rainDrops.visible = false;
      } else if (mode === 'storm') {
        this.skyUniforms.uTopColor.value.setHex(0x0d131d);
        this.skyUniforms.uMidColor.value.setHex(0x222d3d);
        this.skyUniforms.uHorizonColor.value.setHex(0x4b5869);
        this.skyUniforms.uSunColor.value.setHex(0x9cb4cc);
        this.skyUniforms.uSunSize.value = 0.2;
        this.skyUniforms.uStars.value = 0.0;

        this.oceanUniforms.uDeepColor.value.setHex(0x0a131c);
        this.oceanUniforms.uShallowColor.value.setHex(0x1e3545);
        this.oceanUniforms.uSunColor.value.setHex(0x88b4cc);
        this.oceanUniforms.uFogColor.value.setHex(0x202a36);
        this.oceanUniforms.uFogDensity.value = 0.0036;

        this.scene.fog.color.setHex(0x202a36);
        this.scene.fog.density = 0.0036;

        this.sunLight.color.setHex(0xa8c6e0);
        this.sunLight.intensity = 1.75;
        this.hemiLight.color.setHex(0x6c8299);
        this.hemiLight.groundColor.setHex(0x141b24);
        this.hemiLight.intensity = 0.85;
        this.rimLight.color.setHex(0x6be0ff);
        this.rimLight.intensity = 1.5;
        this.roadMat.roughness = 0.22; // Rain-slick glossy reflections!
        this.matLampBulb.emissiveIntensity = 5.5;
        this.rainDrops.visible = true;
      }
    }

    update(dt, time, progress, heroX, heroSpeedMs) {
      this.skyUniforms.uTime.value = time;
      this.oceanUniforms.uTime.value = time;

      // Keep sky dome & shadow frustum centered around hero
      this.skyMesh.position.set(heroX, 0, 0);
      this.sunLight.position.set(heroX + 55, 26, -85);
      this.sunLight.target.position.set(heroX, 0, -10);
      this.sunLight.target.updateMatrixWorld();

      // Update curved asphalt highway & guardrails
      this._updateCurvedHighway(progress);

      // Recycle and position roadside props smoothly along the curve
      const span = this.propSpan;
      for (const p of this.props) {
        let localZ = -(p.s - progress);
        if (localZ > 72) {
          p.s += span;
          localZ -= span;
        } else if (localZ < -span + 75) {
          p.s -= span;
          localZ += span;
        }
        const cx = this.getRoadCenterX(p.s);
        p.mesh.position.set(cx + p.offsetX, p.y, localZ);
        if (p.alignRoad) {
          p.mesh.rotation.y = this.getRoadYaw(p.s);
        }
      }

      // Advance scenic NPC highway traffic
      for (const tc of this.trafficCars) {
        tc.s += tc.speedMs * dt;
        let localZ = -(tc.s - progress);
        if (localZ > 85) {
          tc.s = progress + 340 + Math.random() * 110;
          localZ = -(tc.s - progress);
        } else if (localZ < -450) {
          tc.s = progress + 120 + Math.random() * 120;
          localZ = -(tc.s - progress);
        }
        tc.mesh.position.set(this.getRoadCenterX(tc.s) + tc.laneX, 0, localZ);
        tc.mesh.rotation.y = this.getRoadYaw(tc.s);
      }

      // Animate film helicopter tracking smoothly along the coastline!
      this.heliRotor.rotation.y += dt * 32;
      this.heli.position.set(
        heroX + 28 + Math.sin(time * 0.45) * 10,
        21 + Math.sin(time * 0.9) * 2.2,
        -48 + Math.cos(time * 0.35) * 16
      );
      this.heli.rotation.y = -0.35 + Math.sin(time * 0.45) * 0.25;
      this.heli.rotation.x = 0.08;
      this.heliBeacon.visible = Math.sin(time * 9) > 0.3;

      // Animate soaring seabirds
      for (const b of this.birds) {
        const flap = Math.sin(time * 6.5 + b.phase) * 0.55;
        b.wingL.rotation.z = flap;
        b.wingR.rotation.z = -flap;
        b.group.position.x = heroX + b.baseX + Math.sin(time * 0.4 + b.phase) * 8;
        b.group.position.y = b.baseY + Math.cos(time * 0.7 + b.phase) * 1.4;
      }

      // Update Storm Rain & Lightning
      if (this.envMode === 'storm') {
        const rPos = this.rainDrops.geometry.attributes.position;
        for (let i = 0; i < rPos.count; i++) {
          let y = rPos.getY(i) - dt * 38;
          let z = rPos.getZ(i) + dt * (12 + heroSpeedMs * 0.7);
          if (y < 0) y += 28;
          if (z > 45) z -= 90;
          rPos.setY(i, y);
          rPos.setZ(i, z);
        }
        rPos.needsUpdate = true;
        this.rainDrops.position.x = heroX;

        if (this.lightningFlash > 0) {
          this.lightningFlash = Math.max(0, this.lightningFlash - dt * 4.5);
          this.sunLight.intensity = 1.75 + this.lightningFlash * 9.0;
        } else if (Math.random() < dt * 0.22) {
          this.lightningFlash = 1.0;
        }
      }

      // Update smoke & spark particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          this.scene.remove(pt.sprite);
          pt.sprite.material.dispose();
          this.particles.splice(i, 1);
          continue;
        }
        const ratio = pt.life / pt.maxLife;
        pt.sprite.position.addScaledVector(pt.vel, dt);
        pt.sprite.position.z += heroSpeedMs * dt * 0.85; // Scroll backwards relative to hero
        if (pt.type === 'smoke') {
          const s = 0.7 + ratio * 2.1;
          pt.sprite.scale.set(s, s, 1);
          pt.sprite.material.opacity = (1 - ratio) * 0.45;
        } else {
          pt.vel.y -= 9.8 * dt;
          pt.sprite.material.opacity = 1 - ratio;
        }
      }
    }
  }

  window.PelicanCinema.CinemaWorld = CinemaWorld;
})();
