(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  class HeroSupercar {
    constructor() {
      const THREE = window.THREE;
      this.group = new THREE.Group();
      this.group.name = 'HeroSupercar';

      // Chassis suspension pivot (rolls/pitches smoothly on accel/brake/turn)
      this.chassis = new THREE.Group();
      this.group.add(this.chassis);

      this.wheelRadius = 0.37;
      this.wheelSpin = 0;
      this.steerAngle = 0;
      this.doorOpenLeft = 0;
      this.doorOpenRight = 0;
      this.targetDoorLeft = 0;
      this.targetDoorRight = 0;
      this.lightsOn = true;

      // Exact anchor for Pelican seated in driver bucket seat (in chassis space)
      this.driverSeatAnchor = new THREE.Vector3(-0.46, 0.48, 0.22);

      // Driving physics state
      this.speedMs = 0;          // m/s
      this.lateralVel = 0;
      this.worldX = 0;
      this.yaw = 0;
      this.driftAngle = 0;
      this.brakeGlow = 0;
      this.turnSignal = 0;       // -1 left, 0 off, +1 right
      this.nitro = 1.0;
      this.boosting = false;
      this.isDrifting = false;
      this.autopilot = true;
      this.cruiseTargetKmh = 155;
      this.aiLaneOffset = 3.2;   // Target lane offset from road center
      this.aiLaneTimer = 3.5;

      this.dashboard = window.PelicanCinema.Textures.createDashboardDisplay();
      this._buildModel();
    }

    _buildModel() {
      const THREE = window.THREE;
      const carbonTex = window.PelicanCinema.Textures.createCarbonTexture();

      // Hollywood Matte-Obsidian & Molten-Amber Hypercar Palette
      const matBody = new THREE.MeshPhysicalMaterial({
        color: 0x161b26,
        metalness: 0.85,
        roughness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08
      });
      const matAccent = new THREE.MeshPhysicalMaterial({
        color: 0xff6b1a,
        metalness: 0.72,
        roughness: 0.2,
        clearcoat: 0.9
      });
      const matCarbon = new THREE.MeshStandardMaterial({
        map: carbonTex,
        color: 0x202530,
        roughness: 0.4,
        metalness: 0.5
      });
      const matGlass = new THREE.MeshPhysicalMaterial({
        color: 0x9cd8ff,
        roughness: 0.05,
        metalness: 0.25,
        transparent: true,
        opacity: 0.14,
        depthWrite: false
      });
      const matInteriorLeather = new THREE.MeshStandardMaterial({
        color: 0x1c1f28,
        roughness: 0.72,
        metalness: 0.08
      });
      const matSeatTrim = new THREE.MeshStandardMaterial({
        color: 0xd93829,
        roughness: 0.55,
        metalness: 0.1
      });
      const matAlloy = new THREE.MeshStandardMaterial({
        color: 0xdce4f0,
        roughness: 0.18,
        metalness: 0.92
      });
      const matTire = new THREE.MeshStandardMaterial({
        color: 0x13151a,
        roughness: 0.86,
        metalness: 0.05
      });
      const matCaliper = new THREE.MeshStandardMaterial({
        color: 0xff7b1a,
        emissive: 0x551a00,
        emissiveIntensity: 0.6,
        roughness: 0.3,
        metalness: 0.7
      });

      this.matHeadlight = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xeef8ff,
        emissiveIntensity: 5.5
      });
      this.matTaillight = new THREE.MeshStandardMaterial({
        color: 0xff1a38,
        emissive: 0xff1430,
        emissiveIntensity: 3.4
      });
      this.matLeftSignal = new THREE.MeshStandardMaterial({
        color: 0xffaa00,
        emissive: 0xff9500,
        emissiveIntensity: 0.1
      });
      this.matRightSignal = new THREE.MeshStandardMaterial({
        color: 0xffaa00,
        emissive: 0xff9500,
        emissiveIntensity: 0.1
      });
      this.matAmbientStrip = new THREE.MeshStandardMaterial({
        color: 0x2de2ff,
        emissive: 0x2de2ff,
        emissiveIntensity: 2.2
      });

      // === LOWER CHASSIS TUB & FLOORPAN ===
      const floor = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.14, 4.45), matCarbon);
      floor.position.set(0, 0.30, 0.0);
      floor.castShadow = true;
      floor.receiveShadow = true;
      this.chassis.add(floor);

      // Front Aerodynamic Carbon Splitter
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.05, 0.58), matCarbon);
      splitter.position.set(0, 0.24, -2.26);
      splitter.castShadow = true;
      this.chassis.add(splitter);

      // Molten Amber Splitter Lip Accent
      const splitterLip = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.024, 0.06), matAccent);
      splitterLip.position.set(0, 0.24, -2.54);
      this.chassis.add(splitterLip);

      // Side Skirts (Left & Right)
      [-1.08, 1.08].forEach((sx) => {
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 2.35), matCarbon);
        skirt.position.set(sx, 0.32, 0.02);
        skirt.castShadow = true;
        this.chassis.add(skirt);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 2.2), matAccent);
        trim.position.set(sx + Math.sign(sx) * 0.07, 0.27, 0.02);
        this.chassis.add(trim);
      });

      // === SCULPTED FRONT NOSE & HOOD ===
      const noseMain = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.44, 1.48), matBody);
      noseMain.position.set(0, 0.60, -1.62);
      noseMain.castShadow = true;
      noseMain.receiveShadow = true;
      this.chassis.add(noseMain);

      // Sloped aero hood wedge
      const hoodGeo = new THREE.BoxGeometry(1.78, 0.18, 1.42);
      const hood = new THREE.Mesh(hoodGeo, matBody);
      hood.position.set(0, 0.84, -1.48);
      hood.rotation.x = 0.16;
      hood.castShadow = true;
      this.chassis.add(hood);

      // Center sculpted amber racing stripe on hood
      const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 1.38), matAccent);
      hoodStripe.position.set(0, 0.935, -1.48);
      hoodStripe.rotation.x = 0.16;
      this.chassis.add(hoodStripe);

      // Aggressive Front Fenders / Wheel Arch Haunches
      [-0.86, 0.86].forEach((fx) => {
        const fArch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 1.18), matBody);
        fArch.position.set(fx, 0.72, -1.46);
        fArch.castShadow = true;
        this.chassis.add(fArch);
      });

      // Front Air Grille Intake
      const grille = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.26, 0.12), matCarbon);
      grille.position.set(0, 0.42, -2.36);
      this.chassis.add(grille);

      // Piercing LED Blade Headlights + Soft Volumetric Cones (pointing FORWARD -Z!)
      this.headlightBeams = [];
      [-0.78, 0.78].forEach((hx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.14), this.matHeadlight);
        hl.position.set(hx, 0.73, -2.33);
        hl.rotation.y = Math.sign(hx) * -0.18;
        this.chassis.add(hl);

        const coneGeo = new THREE.ConeGeometry(1.45, 14.5, 24, 1, true);
        coneGeo.translate(0, -7.25, 0);
        coneGeo.rotateX(Math.PI / 2 - 0.06); // Points FORWARD (-Z) down the highway!
        const beam = new THREE.Mesh(
          coneGeo,
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: {
              uColor: { value: new THREE.Color(0xdcf2ff) },
              uOpacity: { value: 0.22 }
            },
            vertexShader: `
              varying vec2 vUv;
              varying vec3 vNormal;
              varying vec3 vViewDir;
              void main() {
                vUv = uv;
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vNormal = normalize(normalMatrix * normal);
                vViewDir = normalize(-mvPos.xyz);
                gl_Position = projectionMatrix * mvPos;
              }
            `,
            fragmentShader: `
              uniform vec3 uColor;
              uniform float uOpacity;
              varying vec2 vUv;
              varying vec3 vNormal;
              varying vec3 vViewDir;
              void main() {
                float distFade = pow(vUv.y, 2.0);
                float edgeFade = pow(abs(dot(vNormal, vViewDir)), 1.4);
                gl_FragColor = vec4(uColor, distFade * edgeFade * uOpacity);
              }
            `
          })
        );
        beam.position.set(hx, 0.70, -2.36);
        this.chassis.add(beam);
        this.headlightBeams.push(beam);
      });

      // === REAR ENGINE DECK, HAUNCHES & ACTIVE AERO WING ===
      const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.56, 1.56), matBody);
      rearDeck.position.set(0, 0.72, 1.62);
      rearDeck.castShadow = true;
      rearDeck.receiveShadow = true;
      this.chassis.add(rearDeck);

      // Wide Muscular Rear Fenders
      [-0.90, 0.90].forEach((rx) => {
        const rArch = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.52, 1.34), matBody);
        rArch.position.set(rx, 0.84, 1.48);
        rArch.castShadow = true;
        this.chassis.add(rArch);

        // Glowing amber side air-intake slash
        const intake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.55), matCarbon);
        intake.position.set(rx + Math.sign(rx) * 0.22, 0.74, 0.88);
        this.chassis.add(intake);
      });

      // Slatted V10 Engine Cover Glass Louvers
      for (let i = 0; i < 4; i++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.18), matCarbon);
        louver.position.set(0, 1.08 - i * 0.035, 1.18 + i * 0.26);
        louver.rotation.x = -0.18;
        this.chassis.add(louver);
      }

      // Full-Width Cyber LED Taillight Bar + Turn Signals
      const tailBar = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.09, 0.08), this.matTaillight);
      tailBar.position.set(0, 0.84, 2.41);
      this.chassis.add(tailBar);

      const leftSig = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.09), this.matLeftSignal);
      leftSig.position.set(-0.92, 0.72, 2.41);
      this.chassis.add(leftSig);

      const rightSig = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.09), this.matRightSignal);
      rightSig.position.set(0.92, 0.72, 2.41);
      this.chassis.add(rightSig);

      // Rear Carbon Diffuser Fins
      const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.24, 0.26), matCarbon);
      diffuser.position.set(0, 0.36, 2.34);
      this.chassis.add(diffuser);
      for (let f = -3; f <= 3; f++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.32), matCarbon);
        fin.position.set(f * 0.26, 0.34, 2.38);
        this.chassis.add(fin);
      }

      // Active Rear Spoiler Wing (pitches up on brake/speed!)
      this.spoilerGroup = new THREE.Group();
      this.spoilerGroup.position.set(0, 1.12, 2.15);
      this.chassis.add(this.spoilerGroup);

      [-0.64, 0.64].forEach((px) => {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.24), matCarbon);
        pylon.position.set(px, 0.14, 0);
        this.spoilerGroup.add(pylon);
      });
      this.spoilerBlade = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.055, 0.34), matBody);
      this.spoilerBlade.position.set(0, 0.32, 0.05);
      this.spoilerBlade.castShadow = true;
      this.spoilerGroup.add(this.spoilerBlade);

      [-1.09, 1.09].forEach((ex) => {
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.42), matAccent);
        endplate.position.set(ex, 0.30, 0.06);
        this.spoilerGroup.add(endplate);
      });

      // Quad Titanium Exhaust Pipes + Twin Nitro Afterburner Flames
      this.nitroFlames = [];
      [-0.48, -0.30, 0.30, 0.48].forEach((ex, idx) => {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 14), matAlloy);
        pipe.rotation.x = Math.PI / 2;
        pipe.position.set(ex, 0.46, 2.44);
        this.chassis.add(pipe);

        if (idx === 0 || idx === 3) {
          const fGeo = new THREE.ConeGeometry(0.11, 1.45, 14);
          fGeo.rotateX(Math.PI / 2);
          fGeo.translate(0, 0, 0.72);
          const flame = new THREE.Mesh(
            fGeo,
            new THREE.MeshBasicMaterial({
              color: 0x36d7ff,
              transparent: true,
              opacity: 0.0,
              blending: THREE.AdditiveBlending,
              depthWrite: false
            })
          );
          flame.position.set(ex, 0.46, 2.52);
          this.chassis.add(flame);
          this.nitroFlames.push(flame);
        }
      });

      // === CANOPY ROOF, A-PILLARS, WINDSHIELD (GENEROUS HEIGHT 1.66m FOR PELICAN!) ===
      const makePillar = (p1, p2, r, mat) => {
        const v1 = new THREE.Vector3(...p1);
        const v2 = new THREE.Vector3(...p2);
        const dir = new THREE.Vector3().subVectors(v2, v1);
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, dir.length(), 10), mat);
        mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        return mesh;
      };

      // A-pillars & C-pillars
      [-0.86, 0.86].forEach((px) => {
        this.chassis.add(makePillar([px, 0.96, -0.96], [px * 0.84, 1.64, -0.32], 0.046, matCarbon));
        this.chassis.add(makePillar([px * 0.84, 1.64, 0.76], [px * 1.02, 1.02, 1.66], 0.06, matBody));
      });

      // Roof Center Spine (Targa / Panoramic Glass Canopy so Gullwing doors pivot cleanly & Pelican is clearly visible!)
      const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.055, 1.12), matGlass);
      roofBar.position.set(0, 1.65, 0.22);
      this.chassis.add(roofBar);

      const roofFrameFront = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.065, 0.14), matBody);
      roofFrameFront.position.set(0, 1.64, -0.32);
      this.chassis.add(roofFrameFront);

      const roofFrameRear = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 0.18), matBody);
      roofFrameRear.position.set(0, 1.64, 0.76);
      this.chassis.add(roofFrameRear);

      // Sloped Panoramic Windshield Glass flush to roof frame
      const wsGeo = new THREE.PlaneGeometry(1.66, 0.96);
      const windshield = new THREE.Mesh(wsGeo, matGlass);
      windshield.position.set(0, 1.32, -0.64);
      windshield.rotation.x = -0.78;
      this.chassis.add(windshield);

      // Rear-view mirror inside top of windshield
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.03), matCarbon);
      mirror.position.set(0, 1.50, -0.44);
      this.chassis.add(mirror);

      // === ANIMATED GULLWING DOORS (Left Driver + Right Passenger) ===
      this.leftDoorPivot = this._buildGullwingDoor(-1, matBody, matAccent, matCarbon, matGlass, matInteriorLeather);
      this.rightDoorPivot = this._buildGullwingDoor(1, matBody, matAccent, matCarbon, matGlass, matInteriorLeather);
      this.chassis.add(this.leftDoorPivot);
      this.chassis.add(this.rightDoorPivot);

      // === FULL DETAILED 3D INTERIOR COCKPIT ===
      this._buildInterior(matCarbon, matInteriorLeather, matSeatTrim, matAlloy, matAccent);

      // === 4 FORGED ALLOY WHEELS WITH FRONT STEERING PIVOTS ===
      this.wheelSteerPivots = [];
      this.wheelSpinGroups = [];

      const wheelPositions = [
        { x: -1.04, y: this.wheelRadius, z: -1.48, front: true },
        { x: 1.04, y: this.wheelRadius, z: -1.48, front: true },
        { x: -1.08, y: this.wheelRadius, z: 1.48, front: false },
        { x: 1.08, y: this.wheelRadius, z: 1.48, front: false }
      ];

      wheelPositions.forEach((wp) => {
        const steerGroup = new THREE.Group();
        steerGroup.position.set(wp.x, wp.y, wp.z);
        this.group.add(steerGroup);

        // Glowing brake caliper (does not spin!)
        const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.14), matCaliper);
        caliper.position.set(Math.sign(wp.x) * -0.02, 0.02, wp.front ? 0.16 : -0.16);
        steerGroup.add(caliper);

        const spinGroup = new THREE.Group();
        steerGroup.add(spinGroup);

        const tireW = wp.front ? 0.28 : 0.34;
        const tire = new THREE.Mesh(
          new THREE.CylinderGeometry(this.wheelRadius, this.wheelRadius, tireW, 28),
          matTire
        );
        tire.rotation.z = Math.PI / 2;
        tire.castShadow = true;
        spinGroup.add(tire);

        // Alloy rim drum
        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(this.wheelRadius * 0.72, this.wheelRadius * 0.72, tireW + 0.015, 22),
          matCarbon
        );
        rim.rotation.z = Math.PI / 2;
        spinGroup.add(rim);

        // 5 sculpted Y-spokes on outer face
        const faceX = Math.sign(wp.x) * (tireW * 0.48);
        for (let s = 0; s < 5; s++) {
          const ang = (s / 5) * Math.PI * 2;
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, this.wheelRadius * 1.32, 0.045), matAlloy);
          spoke.position.x = faceX;
          spoke.rotation.x = ang;
          spinGroup.add(spoke);
        }

        // Center-lock amber hubcap
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 14), matAccent);
        hub.rotation.z = Math.PI / 2;
        hub.position.x = faceX;
        spinGroup.add(hub);

        if (wp.front) this.wheelSteerPivots.push(steerGroup);
        this.wheelSpinGroups.push(spinGroup);
      });
    }

    _buildGullwingDoor(side, matBody, matAccent, matCarbon, matGlass, matInterior) {
      const THREE = window.THREE;
      // Hinge at upper roof edge so rotating around Z swings door outward & upward!
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.74, 1.63, 0.22);

      // Door body panel hanging downward from hinge
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 1.56), matBody);
      panel.position.set(side * 0.28, -0.94, 0.0);
      panel.castShadow = true;
      pivot.add(panel);

      // Interior leather trim on inside of door
      const inner = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 1.44), matInterior);
      inner.position.set(side * 0.21, -0.94, 0.0);
      pivot.add(inner);

      // Glowing cyan ambient door sill strip
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 1.25), this.matAmbientStrip);
      strip.position.set(side * 0.19, -0.78, 0.0);
      pivot.add(strip);

      // Amber side blade accent
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 1.38), matAccent);
      blade.position.set(side * 0.35, -0.92, 0.02);
      pivot.add(blade);

      // Upper window frame + tinted side window glass
      const windowGlass = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.54, 1.22), matGlass);
      windowGlass.position.set(side * 0.15, -0.36, 0.0);
      windowGlass.rotation.z = side * 0.36;
      pivot.add(windowGlass);

      // Wing Mirror mounted on front of door
      const mirrorStalk = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.09), matCarbon);
      mirrorStalk.position.set(side * 0.39, -0.62, -0.58);
      pivot.add(mirrorStalk);

      const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.14), matAccent);
      mirrorCap.position.set(side * 0.50, -0.59, -0.58);
      pivot.add(mirrorCap);

      return pivot;
    }

    _buildInterior(matCarbon, matLeather, matSeatTrim, matAlloy, matAccent) {
      const THREE = window.THREE;

      // Sculpted Carbon Dashboard Beam
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.34, 0.52), matCarbon);
      dash.position.set(0, 0.84, -0.72);
      dash.receiveShadow = true;
      this.chassis.add(dash);

      // Dashboard top leather cowl
      const dashTop = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.07, 0.58), matLeather);
      dashTop.position.set(0, 1.02, -0.72);
      this.chassis.add(dashTop);

      // Glowing Ambient Cockpit Strip cleanly along top dashboard cowl edge
      const dashLight = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.016, 0.02), this.matAmbientStrip);
      dashLight.position.set(0, 1.015, -0.435);
      this.chassis.add(dashLight);

      // Live Animated Digital Gauge Cluster (Driver side)
      const clusterScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.56, 0.21),
        new THREE.MeshBasicMaterial({ map: this.dashboard.texture })
      );
      clusterScreen.position.set(-0.46, 0.91, -0.45);
      clusterScreen.rotation.x = -0.14;
      this.chassis.add(clusterScreen);

      // Center Infotainment Screen & Console Tunnel
      const consoleTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 1.48), matCarbon);
      consoleTunnel.position.set(0, 0.54, 0.02);
      this.chassis.add(consoleTunnel);

      const centerScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.18),
        new THREE.MeshBasicMaterial({ map: this.dashboard.texture })
      );
      centerScreen.position.set(0, 0.83, -0.44);
      centerScreen.rotation.x = -0.22;
      this.chassis.add(centerScreen);

      // Racing Gear Shifter & Glowing Start Button
      const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 10), matAlloy);
      shifter.position.set(0, 0.78, -0.16);
      this.chassis.add(shifter);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), matAccent);
      knob.position.set(0, 0.88, -0.16);
      this.chassis.add(knob);

      // === ANIMATED STEERING WHEEL (Left Driver Side) ===
      this.steeringColumn = new THREE.Group();
      this.steeringColumn.position.set(-0.46, 0.87, -0.32);
      this.steeringColumn.rotation.x = -0.36;
      this.chassis.add(this.steeringColumn);

      const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.28, 10), matCarbon);
      colShaft.rotation.x = Math.PI / 2;
      colShaft.position.z = -0.14;
      this.steeringColumn.add(colShaft);

      this.steeringWheel = new THREE.Group();
      this.steeringColumn.add(this.steeringWheel);

      // Sport flat-bottom style rim
      const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.022, 12, 30), matLeather);
      this.steeringWheel.add(wheelRim);

      // Top amber center marker on steering wheel!
      const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.048), matAccent);
      topMarker.position.set(0, 0.17, 0);
      this.steeringWheel.add(topMarker);

      // Center hub & 3 spokes
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.045, 16), matCarbon);
      hub.rotation.x = Math.PI / 2;
      this.steeringWheel.add(hub);

      const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.035, 0.022), matAlloy);
      this.steeringWheel.add(spokeH);
      const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.16, 0.022), matAlloy);
      spokeV.position.y = -0.08;
      this.steeringWheel.add(spokeV);

      // Pedals (Brake & Gas)
      const brakePedal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.02), matAlloy);
      brakePedal.position.set(-0.56, 0.44, -0.82);
      brakePedal.rotation.x = -0.4;
      this.chassis.add(brakePedal);
      const gasPedal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.15, 0.02), matAlloy);
      gasPedal.position.set(-0.36, 0.44, -0.82);
      gasPedal.rotation.x = -0.4;
      this.chassis.add(gasPedal);

      // === DUAL RACING BUCKET SEATS (Driver & Passenger) ===
      [-0.46, 0.46].forEach((sx) => {
        const seatGroup = new THREE.Group();
        seatGroup.position.set(sx, 0.40, 0.24);

        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.11, 0.56), matLeather);
        seatGroup.add(cushion);

        const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.72, 0.11), matLeather);
        backrest.position.set(0, 0.36, 0.26);
        backrest.rotation.x = -0.18;
        seatGroup.add(backrest);

        // Racing side bolsters
        [-0.26, 0.26].forEach((bx) => {
          const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.18), matSeatTrim);
          bolster.position.set(bx, 0.30, 0.20);
          bolster.rotation.x = -0.18;
          seatGroup.add(bolster);
        });

        // Headrest
        const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.10), matSeatTrim);
        headrest.position.set(0, 0.78, 0.34);
        seatGroup.add(headrest);

        this.chassis.add(seatGroup);
      });
    }

    setLights(on) {
      this.lightsOn = on;
      this.matHeadlight.emissiveIntensity = on ? 5.5 : 0.1;
      this.headlightBeams.forEach((b) => { b.visible = on; });
    }

    setDoors(left, right) {
      this.targetDoorLeft = left;
      this.targetDoorRight = right;
    }

    updateVisuals(dt, time, throttle, braking) {
      // Smooth Gullwing door opening/closing (Left door rotates negative Z to swing up & outward!)
      this.doorOpenLeft += (this.targetDoorLeft - this.doorOpenLeft) * Math.min(1, dt * 5.2);
      this.doorOpenRight += (this.targetDoorRight - this.doorOpenRight) * Math.min(1, dt * 5.2);
      this.leftDoorPivot.rotation.z = -this.doorOpenLeft * 1.32;
      this.rightDoorPivot.rotation.z = this.doorOpenRight * 1.32;

      // Wheel rotation (forward = -Z -> spin -X)
      const dSpin = (this.speedMs * dt) / this.wheelRadius;
      this.wheelSpin -= dSpin;
      this.wheelSpinGroups.forEach((w) => {
        w.rotation.x = this.wheelSpin;
      });

      // Front wheel steering & interior steering wheel rotation!
      this.wheelSteerPivots.forEach((p) => {
        p.rotation.y = this.steerAngle * 0.55;
      });
      this.steeringWheel.rotation.z = this.steerAngle * 1.9;

      // Dynamic suspension body roll & squat/dive
      const targetRoll = -this.steerAngle * Math.min(1, this.speedMs / 35) * 0.09;
      const targetPitch = (this.boosting ? 0.045 : throttle * 0.025) - (braking ? 0.048 : 0);
      this.chassis.rotation.z += (targetRoll - this.chassis.rotation.z) * Math.min(1, dt * 8);
      this.chassis.rotation.x += (targetPitch - this.chassis.rotation.x) * Math.min(1, dt * 8);
      // Subtle road suspension micro-vibration when moving
      this.chassis.position.y = Math.sin(time * 28) * Math.min(0.012, Math.abs(this.speedMs) * 0.00025);

      // Active rear aero wing pitches up during heavy braking or high speed
      const wingPitch = braking ? -0.35 : -Math.min(0.16, Math.abs(this.speedMs) * 0.0025);
      this.spoilerBlade.rotation.x += (wingPitch - this.spoilerBlade.rotation.x) * Math.min(1, dt * 8);

      // Taillight brake blaze
      const targetBrake = braking ? 7.5 : (this.lightsOn ? 3.2 : 1.0);
      this.brakeGlow += (targetBrake - this.brakeGlow) * Math.min(1, dt * 12);
      this.matTaillight.emissiveIntensity = this.brakeGlow;

      // Turn signal blinkers
      const blink = Math.sin(time * 11) > 0 ? 5.5 : 0.1;
      this.matLeftSignal.emissiveIntensity = this.turnSignal < 0 ? blink : 0.1;
      this.matRightSignal.emissiveIntensity = this.turnSignal > 0 ? blink : 0.1;

      // Nitro Twin Afterburner Flames
      this.nitroFlames.forEach((f) => {
        if (this.boosting && this.speedMs > 5) {
          f.material.opacity = 0.72 + Math.random() * 0.28;
          f.scale.set(0.85 + Math.random() * 0.35, 0.85 + Math.random() * 0.35, 0.8 + Math.random() * 0.7);
        } else {
          f.material.opacity = Math.max(0, f.material.opacity - dt * 6);
        }
      });

      // Compute virtual 6-speed gear & RPM for dashboard + audio
      const speedKmh = Math.abs(this.speedMs) * 3.6;
      let gear = 'N';
      let rpm = 0.18;
      if (this.speedMs < -0.5) {
        gear = 'R';
        rpm = 0.3 + Math.min(0.5, speedKmh / 60);
      } else if (speedKmh > 1) {
        const gearIdx = Math.min(6, Math.max(1, Math.floor(speedKmh / 48) + 1));
        gear = String(gearIdx);
        const gearMin = (gearIdx - 1) * 48;
        rpm = 0.32 + Math.min(0.68, ((speedKmh - gearMin) / 52) * 0.68);
      }

      this.dashboard.update({
        speedKmh,
        rpm,
        gear,
        autopilot: this.autopilot,
        nitro: this.nitro,
        steer: this.steerAngle,
        boosting: this.boosting
      });

      return { speedKmh, gear, rpm };
    }

    // Complete Autopilot + Manual Driving Controller on the Curved Pacific Coast Highway
    updateDrivingPhysics(dt, world, progress, input, time) {
      const roadCenter = world.getRoadCenterX(progress);
      const roadYaw = world.getRoadYaw(progress);
      const roadHalfWidth = 7.4; // Safe drivable highway half-width

      let throttle = 0;
      let braking = false;
      let steerTarget = 0;
      let wantBoost = !!input.nitro;
      let wantDrift = !!input.drift;

      if (this.autopilot) {
        // --- INTELLIGENT AUTOPILOT AI ---
        // Check traffic ahead to decide smooth overtaking lane changes
        const aheadTraffic = world.getClosestTrafficAhead(progress, this.worldX - roadCenter);
        this.aiLaneTimer -= dt;

        if (aheadTraffic && aheadTraffic.dist < 46) {
          // Switch to open lane to overtake!
          const curRelX = this.worldX - roadCenter;
          if (curRelX > 0.5) {
            this.aiLaneOffset = -3.0;
          } else {
            this.aiLaneOffset = 3.2;
          }
          this.aiLaneTimer = 4.0;
        } else if (this.aiLaneTimer <= 0) {
          // Gently pick scenic cruising lanes
          const lanes = [-3.2, 0.2, 3.2, 5.2];
          this.aiLaneOffset = lanes[Math.floor(Math.random() * lanes.length)];
          this.aiLaneTimer = 4.5 + Math.random() * 4.0;
        }

        // Lookahead along curved highway for silky smooth path following
        const lookDist = 14 + Math.max(0, this.speedMs * 0.35);
        const targetX = world.getRoadCenterX(progress + lookDist) + this.aiLaneOffset;
        const dx = targetX - this.worldX;
        const desiredYaw = Math.atan2(-dx, lookDist);

        let yawErr = desiredYaw - this.yaw;
        while (yawErr > Math.PI) yawErr -= Math.PI * 2;
        while (yawErr < -Math.PI) yawErr += Math.PI * 2;

        steerTarget = Math.max(-0.85, Math.min(0.85, yawErr * 2.4));

        // Activate turn signal during lane changes
        const laneDiff = (roadCenter + this.aiLaneOffset) - this.worldX;
        if (Math.abs(laneDiff) > 1.0) {
          this.turnSignal = laneDiff < 0 ? -1 : 1;
        } else {
          this.turnSignal = 0;
        }

        // Smooth speed control toward cruiseTargetKmh (or boost!)
        const targetSpeedMs = (wantBoost && this.nitro > 0.05)
          ? (this.cruiseTargetKmh + 95) / 3.6
          : this.cruiseTargetKmh / 3.6;

        if (this.speedMs < targetSpeedMs - 0.8) {
          throttle = 0.85;
        } else if (this.speedMs > targetSpeedMs + 2.5) {
          braking = true;
        }
      } else {
        // --- RESPONSIVE MANUAL PLAYER CONTROL ---
        this.turnSignal = 0;
        if (input.gas) throttle = 1.0;
        if (input.brake) braking = true;

        const rawSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
        // Gentle road curvature assist feel so high-speed driving feels intuitive & blockbuster-smooth
        steerTarget = rawSteer * 0.88;
      }

      // Nitro resource management
      if (wantBoost && this.nitro > 0.02 && this.speedMs >= 0) {
        this.boosting = true;
        this.nitro = Math.max(0, this.nitro - dt * 0.24);
      } else {
        this.boosting = false;
        this.nitro = Math.min(1, this.nitro + dt * 0.12);
      }

      // Smooth steering response
      this.steerAngle += (steerTarget - this.steerAngle) * Math.min(1, dt * (this.autopilot ? 5.5 : 8.5));

      // Longitudinal acceleration / braking / drag
      const maxSpeedMs = this.boosting ? 92 : 76; // Up to ~330 km/h with Nitro!
      const accelRate = this.boosting ? 34 : 21;

      if (throttle > 0) {
        this.speedMs += accelRate * throttle * dt;
      } else if (braking) {
        if (this.speedMs > 1.2) {
          this.speedMs -= 34 * dt;
        } else if (!this.autopilot) {
          this.speedMs = Math.max(-16, this.speedMs - 14 * dt);
        } else {
          this.speedMs = Math.max(0, this.speedMs - 18 * dt);
        }
      } else {
        // Aerodynamic coasting drag
        this.speedMs *= Math.max(0, 1 - dt * 0.32);
        if (Math.abs(this.speedMs) < 0.15) this.speedMs = 0;
      }
      this.speedMs = Math.max(-16, Math.min(maxSpeedMs, this.speedMs));

      // Yaw & Drift kinematics
      const speedFactor = Math.min(1, Math.abs(this.speedMs) / 10);
      const steerSign = this.speedMs >= 0 ? 1 : -1;
      const turnRate = this.steerAngle * 1.38 * speedFactor * steerSign;

      if (this.autopilot) {
        this.yaw += turnRate * dt;
        // Gently align yaw near roadYaw to prevent oscillation
        this.yaw += (roadYaw - this.yaw) * Math.min(1, dt * 1.2);
      } else {
        this.yaw += turnRate * dt * (wantDrift ? 1.35 : 1.0);
        // Clamp heading relative to road so player can't spin backwards forever off the highway
        let relYaw = this.yaw - roadYaw;
        relYaw = Math.max(-0.72, Math.min(0.72, relYaw));
        this.yaw = roadYaw + relYaw;
      }

      // Dramatic drift tail-out slip angle!
      this.isDrifting = wantDrift && Math.abs(this.speedMs) > 14 && (Math.abs(this.steerAngle) > 0.12 || !this.autopilot);
      const targetDrift = this.isDrifting ? (this.steerAngle !== 0 ? Math.sign(this.steerAngle) * 0.32 : 0.22) : 0;
      this.driftAngle += (targetDrift - this.driftAngle) * Math.min(1, dt * 6.5);

      // Advance position along world!
      const moveYaw = this.yaw - this.driftAngle * 0.45;
      const dxMove = -Math.sin(moveYaw) * this.speedMs * dt;
      const dProgress = Math.cos(moveYaw) * this.speedMs * dt;

      this.worldX += dxMove;
      const newProgress = progress + dProgress;

      // Guardrail collision boundary on the curved coastal highway (with sparks!)
      const newRoadCenter = world.getRoadCenterX(newProgress);
      let hitRail = false;
      if (this.worldX < newRoadCenter - roadHalfWidth) {
        this.worldX = newRoadCenter - roadHalfWidth;
        this.yaw = Math.min(this.yaw, world.getRoadYaw(newProgress) - 0.04);
        this.speedMs *= 0.96;
        hitRail = true;
      } else if (this.worldX > newRoadCenter + roadHalfWidth) {
        this.worldX = newRoadCenter + roadHalfWidth;
        this.yaw = Math.max(this.yaw, world.getRoadYaw(newProgress) + 0.04);
        this.speedMs *= 0.96;
        hitRail = true;
      }

      // Apply transform to 3D group (Hero sits at local Z = 0, X = worldX!)
      this.group.position.set(this.worldX, 0, 0);
      this.group.rotation.y = this.yaw + this.driftAngle;

      const telemetry = this.updateVisuals(dt, time, throttle, braking);
      return {
        newProgress,
        telemetry,
        throttle,
        braking,
        hitRail
      };
    }
  }

  window.PelicanCinema.HeroSupercar = HeroSupercar;
})();
