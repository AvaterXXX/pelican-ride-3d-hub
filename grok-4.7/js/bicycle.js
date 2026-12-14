(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  class HeroBicycle {
    constructor() {
      const THREE = window.THREE;
      this.group = new THREE.Group();
      this.group.name = 'HeroBicycle';

      // Motion / Stunt pivot (lifts/pitches around rear wheel or center)
      this.framePivot = new THREE.Group();
      this.group.add(this.framePivot);

      this.wheelRadius = 0.36;
      this.crankRadius = 0.175;
      this.crankAngle = 0;
      this.wheelSpin = 0;
      this.lightsOn = true;

      // Stunt runtime state
      this.activeStunt = 'none';
      this.stuntTime = 0;
      this.stuntDuration = 0;
      this.parkedLean = 0;

      // Exact rider seat anchor in framePivot space
      this.saddleAnchor = new THREE.Vector3(0, 0.95, 0.23);

      this._buildModel();
    }

    _buildModel() {
      const THREE = window.THREE;
      const carbonTex = window.PelicanCinema.Textures.createCarbonTexture();

      const matFrameRed = new THREE.MeshStandardMaterial({
        color: 0xd91e36,
        roughness: 0.22,
        metalness: 0.78
      });
      const matCarbon = new THREE.MeshStandardMaterial({
        map: carbonTex,
        color: 0x222630,
        roughness: 0.38,
        metalness: 0.45
      });
      const matChrome = new THREE.MeshStandardMaterial({
        color: 0xe6edf5,
        roughness: 0.14,
        metalness: 0.95
      });
      const matTire = new THREE.MeshStandardMaterial({
        color: 0x15171c,
        roughness: 0.84,
        metalness: 0.06
      });
      const matSaddle = new THREE.MeshStandardMaterial({
        color: 0x191b22,
        roughness: 0.65,
        metalness: 0.15
      });
      this.matNeonRim = new THREE.MeshStandardMaterial({
        color: 0x2de2ff,
        emissive: 0x1ac8ee,
        emissiveIntensity: 1.35,
        roughness: 0.25,
        metalness: 0.25
      });
      this.matHeadlight = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfff0cc,
        emissiveIntensity: 4.5
      });
      this.matTaillight = new THREE.MeshStandardMaterial({
        color: 0xff1e3c,
        emissive: 0xff1e3c,
        emissiveIntensity: 3.8
      });

      const makeTube = (p1, p2, r1, r2, mat) => {
        const v1 = new THREE.Vector3(...p1);
        const v2 = new THREE.Vector3(...p2);
        const dir = new THREE.Vector3().subVectors(v2, v1);
        const len = dir.length();
        const geo = new THREE.CylinderGeometry(r1, r2, len, 12);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return mesh;
      };

      const makeWheel = () => {
        const wg = new THREE.Group();
        // Tire
        const tire = new THREE.Mesh(
          new THREE.TorusGeometry(this.wheelRadius, 0.036, 14, 42),
          matTire
        );
        tire.rotation.y = Math.PI / 2;
        tire.castShadow = true;
        wg.add(tire);

        // Alloy deep-section rim
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(this.wheelRadius - 0.034, 0.016, 10, 40),
          matCarbon
        );
        rim.rotation.y = Math.PI / 2;
        wg.add(rim);

        // Glowing neon LED rim accent ring
        const neonRing = new THREE.Mesh(
          new THREE.TorusGeometry(this.wheelRadius - 0.052, 0.006, 8, 36),
          this.matNeonRim
        );
        neonRing.rotation.y = Math.PI / 2;
        wg.add(neonRing);

        // Hub & Disc brake rotor
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.09, 12), matChrome);
        hub.rotation.z = Math.PI / 2;
        wg.add(hub);

        const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.008, 18), matChrome);
        rotor.rotation.z = Math.PI / 2;
        rotor.position.x = -0.035;
        wg.add(rotor);

        // 12 radial spokes
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const spoke = new THREE.Mesh(
            new THREE.CylinderGeometry(0.0035, 0.0035, (this.wheelRadius - 0.04) * 2, 6),
            matChrome
          );
          spoke.rotation.x = ang;
          wg.add(spoke);
        }
        return wg;
      };

      // --- REAR WHEEL ---
      this.rearWheel = makeWheel();
      this.rearWheel.position.set(0, this.wheelRadius, 0.58);
      this.framePivot.add(this.rearWheel);

      // --- MAIN DIAMOND FRAME ---
      // Key coordinates:
      // BB (Bottom Bracket): [0, 0.33, 0.08]
      // Seat Cluster:        [0, 0.78, 0.21]
      // Head Tube Top:       [0, 0.84, -0.36]
      // Head Tube Bottom:    [0, 0.68, -0.41]
      // Rear Axle:           [0, 0.36, 0.58]
      const bb = [0, 0.33, 0.08];
      const seatTop = [0, 0.78, 0.21];
      const headTop = [0, 0.84, -0.36];
      const headBot = [0, 0.68, -0.41];

      this.framePivot.add(makeTube(bb, seatTop, 0.022, 0.024, matFrameRed)); // Seat tube
      this.framePivot.add(makeTube(seatTop, headTop, 0.02, 0.022, matFrameRed)); // Top tube
      this.framePivot.add(makeTube(bb, headBot, 0.026, 0.028, matFrameRed)); // Down tube
      this.framePivot.add(makeTube(headBot, headTop, 0.026, 0.026, matCarbon)); // Head tube

      // Chainstays & Seatstays (Left & Right)
      [-0.05, 0.05].forEach((ox) => {
        this.framePivot.add(makeTube([ox * 0.4, 0.33, 0.08], [ox, 0.36, 0.58], 0.012, 0.014, matCarbon));
        this.framePivot.add(makeTube([ox * 0.35, 0.76, 0.21], [ox, 0.36, 0.58], 0.011, 0.013, matFrameRed));
      });

      // Seatpost + Sculpted Saddle
      this.framePivot.add(makeTube(seatTop, [0, 0.91, 0.24], 0.016, 0.016, matCarbon));
      const saddleGeo = new THREE.BoxGeometry(0.16, 0.045, 0.28);
      const saddle = new THREE.Mesh(saddleGeo, matSaddle);
      saddle.position.set(0, 0.93, 0.24);
      saddle.castShadow = true;
      this.framePivot.add(saddle);

      // Rear LED Taillight under saddle
      const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.03), matCarbon);
      tailHousing.position.set(0, 0.89, 0.37);
      this.framePivot.add(tailHousing);
      const tailGlow = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.02, 0.015), this.matTaillight);
      tailGlow.position.set(0, 0.89, 0.388);
      this.framePivot.add(tailGlow);

      // --- FRONT FORK + STEERING ASSEMBLY ---
      this.steerPivot = new THREE.Group();
      this.steerPivot.position.set(0, 0.78, -0.38);
      this.framePivot.add(this.steerPivot);

      // Fork blades down to front wheel hub (local to steerPivot)
      [-0.055, 0.055].forEach((ox) => {
        this.steerPivot.add(makeTube([ox * 0.5, -0.06, -0.02], [ox, -0.42, -0.18], 0.016, 0.013, matCarbon));
      });
      this.steerPivot.add(makeTube([0, 0.05, 0.0], [0, 0.20, -0.03], 0.018, 0.018, matChrome)); // Stem post
      this.steerPivot.add(makeTube([0, 0.20, -0.03], [0, 0.23, -0.10], 0.017, 0.017, matCarbon)); // Forward stem

      // Wide stunt handlebars
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.64, 12), matCarbon);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.24, -0.10);
      bar.castShadow = true;
      this.steerPivot.add(bar);

      // Rubber grips + Crimson bar ends
      [-1, 1].forEach((s) => {
        const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 10), matSaddle);
        grip.rotation.z = Math.PI / 2;
        grip.position.set(s * 0.27, 0.24, -0.10);
        this.steerPivot.add(grip);

        const lever = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.015, 0.03), matChrome);
        lever.position.set(s * 0.20, 0.22, -0.14);
        lever.rotation.y = s * 0.2;
        this.steerPivot.add(lever);
      });

      // High-intensity Bicycle LED Headlight + Volumetric Cone
      const hlBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.08, 14), matCarbon);
      hlBody.rotation.x = Math.PI / 2;
      hlBody.position.set(0, 0.22, -0.15);
      this.steerPivot.add(hlBody);

      const hlLens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 16), this.matHeadlight);
      hlLens.rotation.y = Math.PI;
      hlLens.position.set(0, 0.22, -0.192);
      this.steerPivot.add(hlLens);

      const coneGeo = new THREE.ConeGeometry(0.68, 5.4, 24, 1, true);
      coneGeo.translate(0, -2.7, 0);
      coneGeo.rotateX(Math.PI / 2 - 0.12); // Points FORWARD (-Z) and slightly down toward asphalt!
      this.headlightBeam = new THREE.Mesh(
        coneGeo,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: {
            uColor: { value: new THREE.Color(0xfff1cc) },
            uOpacity: { value: 0.24 }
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
              float distFade = pow(vUv.y, 1.8);
              float edgeFade = pow(abs(dot(vNormal, vViewDir)), 1.35);
              float alpha = distFade * edgeFade * uOpacity;
              gl_FragColor = vec4(uColor, alpha);
            }
          `
        })
      );
      this.headlightBeam.position.set(0, 0.22, -0.19);
      this.steerPivot.add(this.headlightBeam);

      // Front Wheel mounted in steerPivot
      this.frontWheel = makeWheel();
      this.frontWheel.position.set(0, -0.42, -0.18);
      this.steerPivot.add(this.frontWheel);

      // --- DRIVETRAIN & ROTATING PEDALS ---
      this.crankPivot = new THREE.Group();
      this.crankPivot.position.set(0, 0.33, 0.08);
      this.framePivot.add(this.crankPivot);

      const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.012, 24), matChrome);
      chainring.rotation.z = Math.PI / 2;
      chainring.position.x = 0.055;
      this.crankPivot.add(chainring);

      // Crank arms & horizontal pedals
      this.leftPedalMesh = new THREE.Group();
      this.rightPedalMesh = new THREE.Group();

      const buildCrankSide = (side, angleOffset, pedalGroup) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, this.crankRadius, 0.028), matChrome);
        arm.position.set(side * 0.085, Math.cos(angleOffset) * (this.crankRadius * 0.5), Math.sin(angleOffset) * (this.crankRadius * 0.5));
        this.crankPivot.add(arm);

        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.095), matSaddle);
        pad.castShadow = true;
        pedalGroup.add(pad);
        const reflector = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.012, 0.098),
          new THREE.MeshStandardMaterial({ color: 0xffa020, emissive: 0xff7700, emissiveIntensity: 1.5 })
        );
        pedalGroup.add(reflector);
        this.framePivot.add(pedalGroup);
      };

      buildCrankSide(-1, 0, this.leftPedalMesh);
      buildCrankSide(1, Math.PI, this.rightPedalMesh);

      // Chain upper & lower runs
      this.framePivot.add(makeTube([0.055, 0.42, 0.08], [0.048, 0.41, 0.58], 0.006, 0.006, matChrome));
      this.framePivot.add(makeTube([0.055, 0.24, 0.08], [0.048, 0.31, 0.58], 0.006, 0.006, matChrome));

      // Nitro Booster Thruster Pod under saddle (glows during Nitro!)
      const nitroPod = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.24, 14), matCarbon);
      nitroPod.rotation.x = Math.PI / 2;
      nitroPod.position.set(0, 0.78, 0.42);
      this.framePivot.add(nitroPod);

      const flameGeo = new THREE.ConeGeometry(0.068, 0.75, 14);
      flameGeo.rotateX(Math.PI / 2);
      flameGeo.translate(0, 0, 0.38);
      this.nitroFlame = new THREE.Mesh(
        flameGeo,
        new THREE.MeshBasicMaterial({
          color: 0x38d9ff,
          transparent: true,
          opacity: 0.0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      this.nitroFlame.position.set(0, 0.78, 0.53);
      this.framePivot.add(this.nitroFlame);

      // Kickstand (deploys when parked)
      this.kickstand = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.36, 8), matChrome);
      this.kickstand.position.set(-0.08, 0.19, 0.28);
      this.kickstand.rotation.x = 0.85;
      this.framePivot.add(this.kickstand);
    }

    triggerStunt(name) {
      const durations = {
        wheelie: 2.6,
        jump: 1.45,
        stoppie: 1.8,
        drift: 2.2,
        nohands: 2.8,
        spin360: 1.55
      };
      this.activeStunt = name;
      this.stuntTime = 0;
      this.stuntDuration = durations[name] || 2.0;
    }

    setLights(on) {
      this.lightsOn = on;
      this.matHeadlight.emissiveIntensity = on ? 4.5 : 0.0;
      this.matTaillight.emissiveIntensity = on ? 3.8 : 0.0;
      this.matNeonRim.emissiveIntensity = on ? 2.2 : 0.05;
      this.headlightBeam.visible = on;
    }

    // Returns exact pedal positions relative to saddleAnchor (Pelican bodyPivot space)
    getPedalTargetsForPelican() {
      const THREE = window.THREE;
      const bbY = 0.33;
      const bbZ = 0.08;
      const r = this.crankRadius;
      const aL = this.crankAngle;
      const aR = this.crankAngle + Math.PI;

      const leftFrame = new THREE.Vector3(-0.155, bbY + Math.cos(aL) * r, bbZ + Math.sin(aL) * r);
      const rightFrame = new THREE.Vector3(0.155, bbY + Math.cos(aR) * r, bbZ + Math.sin(aR) * r);

      this.leftPedalMesh.position.copy(leftFrame);
      this.rightPedalMesh.position.copy(rightFrame);

      return {
        left: leftFrame.clone().sub(this.saddleAnchor),
        right: rightFrame.clone().sub(this.saddleAnchor)
      };
    }

    update(dt, params) {
      const speedMs = params.speedMs || 0;
      const steer = params.steer || 0;
      const boosting = !!params.boosting;
      const parked = !!params.parked;

      // Spin wheels & crank forward (forward is -Z, so wheels spin with -X rotation!)
      const dAngle = (speedMs * dt) / this.wheelRadius;
      this.wheelSpin -= dAngle;
      this.rearWheel.rotation.x = this.wheelSpin;
      this.frontWheel.rotation.x = this.wheelSpin;

      if (speedMs > 0.2) {
        this.crankAngle -= dAngle * 0.82;
      }
      this.crankPivot.rotation.x = this.crankAngle;

      // Compute Stunt transforms
      let pitch = 0;
      let jumpY = 0;
      let spinY = 0;
      let driftYaw = 0;
      let roll = -steer * 0.36;

      if (this.activeStunt !== 'none') {
        this.stuntTime += dt;
        const p = Math.min(1, this.stuntTime / this.stuntDuration);
        const bell = Math.sin(p * Math.PI);

        if (this.activeStunt === 'wheelie') {
          pitch = Math.pow(bell, 0.7) * 0.62; // Lift front wheel up!
          jumpY = Math.sin(pitch) * 0.22;
        } else if (this.activeStunt === 'jump') {
          // Anticipation crouch -> High aerial hop -> Squash landing
          if (p < 0.14) {
            jumpY = -Math.sin((p / 0.14) * Math.PI) * 0.08;
          } else {
            const ap = (p - 0.14) / 0.86;
            jumpY = Math.sin(ap * Math.PI) * 1.45;
            pitch = Math.sin(ap * Math.PI * 2) * 0.24;
          }
        } else if (this.activeStunt === 'stoppie') {
          pitch = -Math.pow(bell, 0.75) * 0.54; // Lift rear wheel up!
          jumpY = Math.sin(-pitch) * 0.22;
        } else if (this.activeStunt === 'drift') {
          driftYaw = bell * 0.48;
          roll = -bell * 0.44;
        } else if (this.activeStunt === 'spin360') {
          jumpY = Math.sin(p * Math.PI) * 1.65;
          spinY = p * Math.PI * 2;
          pitch = Math.sin(p * Math.PI) * 0.22;
        }

        if (this.stuntTime >= this.stuntDuration) {
          this.activeStunt = 'none';
          this.stuntTime = 0;
        }
      }

      // Parked kickstand tilt
      const targetParkLean = parked ? 0.16 : 0;
      this.parkedLean += (targetParkLean - this.parkedLean) * Math.min(1, dt * 6);
      this.kickstand.rotation.x = parked ? 0.08 : 1.05;
      this.kickstand.rotation.z = parked ? 0.22 : 0;

      // Apply transforms to framePivot
      this.framePivot.position.y = jumpY;
      this.framePivot.rotation.x = pitch;
      this.framePivot.rotation.y = spinY + driftYaw;
      this.framePivot.rotation.z = roll + this.parkedLean;

      // Steer front fork smoothly
      this.steerPivot.rotation.y = steer * 0.42 - driftYaw * 0.7;

      // Nitro thruster flame animation
      if (boosting && !parked) {
        this.nitroFlame.material.opacity = 0.75 + Math.random() * 0.25;
        this.nitroFlame.scale.set(
          0.9 + Math.random() * 0.35,
          0.9 + Math.random() * 0.35,
          0.85 + Math.random() * 0.65
        );
      } else {
        this.nitroFlame.material.opacity = Math.max(0, this.nitroFlame.material.opacity - dt * 5);
      }

      return {
        pedals: this.getPedalTargetsForPelican(),
        stunt: this.activeStunt,
        stuntT: this.stuntTime,
        isDrifting: this.activeStunt === 'drift' || this.activeStunt === 'stoppie',
        isAirborne: jumpY > 0.15
      };
    }
  }

  window.PelicanCinema.HeroBicycle = HeroBicycle;
})();
