(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  class PelicanActor {
    constructor() {
      const THREE = window.THREE;
      this.group = new THREE.Group();
      this.group.name = 'PelicanHero';

      // Root body pivot (placed near hip/saddle center)
      this.bodyPivot = new THREE.Group();
      this.group.add(this.bodyPivot);

      this.squawkTimer = 0;
      this.scarfPhase = 0;
      this.wingSpread = 0;

      // Leg segment lengths for analytical 2-bone IK
      this.thighLen = 0.42;
      this.shinLen = 0.43;

      this._buildModel();
    }

    _buildModel() {
      const THREE = window.THREE;

      // Materials
      const matWhitePlumage = new THREE.MeshStandardMaterial({
        color: 0xf7f5ee,
        roughness: 0.62,
        metalness: 0.04
      });
      const matCreamBelly = new THREE.MeshStandardMaterial({
        color: 0xfff0d4,
        roughness: 0.68,
        metalness: 0.02
      });
      const matWingTip = new THREE.MeshStandardMaterial({
        color: 0x2a3140,
        roughness: 0.52,
        metalness: 0.1
      });
      const matWingSecondary = new THREE.MeshStandardMaterial({
        color: 0xd9dee8,
        roughness: 0.58,
        metalness: 0.05
      });
      const matBeakUpper = new THREE.MeshStandardMaterial({
        color: 0xffa629,
        roughness: 0.34,
        metalness: 0.12
      });
      const matBeakHook = new THREE.MeshStandardMaterial({
        color: 0xe84422,
        roughness: 0.32,
        metalness: 0.1
      });
      const matPouch = new THREE.MeshStandardMaterial({
        color: 0xff7b24,
        roughness: 0.42,
        metalness: 0.05,
        emissive: 0x381202,
        emissiveIntensity: 0.25
      });
      const matFeet = new THREE.MeshStandardMaterial({
        color: 0xff6e1a,
        roughness: 0.48,
        metalness: 0.06
      });
      const matScarf = new THREE.MeshStandardMaterial({
        color: 0xe6243d,
        roughness: 0.55,
        metalness: 0.08,
        side: THREE.DoubleSide
      });
      const matGoldFrame = new THREE.MeshStandardMaterial({
        color: 0xffc857,
        roughness: 0.2,
        metalness: 0.92
      });
      const matAviatorLens = new THREE.MeshStandardMaterial({
        color: 0x151e2c,
        roughness: 0.08,
        metalness: 0.95,
        emissive: 0x2a1404,
        emissiveIntensity: 0.35
      });
      const matEye = new THREE.MeshStandardMaterial({
        color: 0x101318,
        roughness: 0.12,
        metalness: 0.3
      });

      // --- TORSO (plump streamlined bird body) ---
      this.torsoGroup = new THREE.Group();
      this.bodyPivot.add(this.torsoGroup);

      const torsoGeo = new THREE.SphereGeometry(0.27, 24, 20);
      torsoGeo.scale(0.95, 1.32, 1.15);
      const torsoMesh = new THREE.Mesh(torsoGeo, matWhitePlumage);
      torsoMesh.position.set(0, 0.27, 0.0);
      torsoMesh.rotation.x = 0.22;
      torsoMesh.castShadow = true;
      torsoMesh.receiveShadow = true;
      this.torsoGroup.add(torsoMesh);

      // Warm breast chest puff
      const chestGeo = new THREE.SphereGeometry(0.23, 20, 16);
      chestGeo.scale(0.96, 1.1, 0.95);
      const chestMesh = new THREE.Mesh(chestGeo, matCreamBelly);
      chestMesh.position.set(0, 0.33, -0.14);
      chestMesh.castShadow = true;
      this.torsoGroup.add(chestMesh);

      // Tail feather fan
      this.tailGroup = new THREE.Group();
      this.tailGroup.position.set(0, 0.08, 0.28);
      this.torsoGroup.add(this.tailGroup);
      for (let i = -2; i <= 2; i++) {
        const fGeo = new THREE.BoxGeometry(0.065, 0.018, 0.26);
        const fMat = Math.abs(i) === 2 ? matWingTip : matWhitePlumage;
        const feather = new THREE.Mesh(fGeo, fMat);
        feather.position.set(i * 0.042, 0.01 * (2 - Math.abs(i)), 0.12);
        feather.rotation.y = i * 0.16;
        feather.rotation.x = -0.18;
        feather.castShadow = true;
        this.tailGroup.add(feather);
      }

      // --- NECK & HEAD ---
      this.neckBase = new THREE.Group();
      this.neckBase.position.set(0, 0.56, -0.14);
      this.torsoGroup.add(this.neckBase);

      // Curved S-neck lower cylinder
      const neckLowerGeo = new THREE.CylinderGeometry(0.085, 0.125, 0.28, 16);
      const neckLower = new THREE.Mesh(neckLowerGeo, matWhitePlumage);
      neckLower.position.set(0, 0.12, -0.02);
      neckLower.rotation.x = -0.16;
      neckLower.castShadow = true;
      this.neckBase.add(neckLower);

      // Upper neck & head pivot
      this.headGroup = new THREE.Group();
      this.headGroup.position.set(0, 0.27, -0.04);
      this.neckBase.add(this.headGroup);

      const neckUpperGeo = new THREE.CylinderGeometry(0.078, 0.09, 0.18, 16);
      const neckUpper = new THREE.Mesh(neckUpperGeo, matWhitePlumage);
      neckUpper.position.set(0, 0.05, 0.0);
      neckUpper.rotation.x = 0.12;
      neckUpper.castShadow = true;
      this.headGroup.add(neckUpper);

      // Cranium
      const headGeo = new THREE.SphereGeometry(0.135, 22, 18);
      headGeo.scale(0.92, 0.96, 1.15);
      const headMesh = new THREE.Mesh(headGeo, matWhitePlumage);
      headMesh.position.set(0, 0.16, -0.02);
      headMesh.castShadow = true;
      this.headGroup.add(headMesh);

      // Cool swept head crest feathers (action-hero hair vibe)
      for (let i = 0; i < 3; i++) {
        const crestGeo = new THREE.ConeGeometry(0.032 - i * 0.006, 0.14 - i * 0.02, 8);
        const crest = new THREE.Mesh(crestGeo, matWhitePlumage);
        crest.position.set(0, 0.26 - i * 0.025, 0.07 + i * 0.04);
        crest.rotation.x = 1.05 + i * 0.15;
        crest.castShadow = true;
        this.headGroup.add(crest);
      }

      // Eyes (behind sunglasses)
      const eyeGeo = new THREE.SphereGeometry(0.024, 12, 12);
      [-1, 1].forEach((side) => {
        const eye = new THREE.Mesh(eyeGeo, matEye);
        eye.position.set(side * 0.088, 0.185, -0.09);
        this.headGroup.add(eye);
      });

      // Top-Gun Aviator Sunglasses
      const shadesGroup = new THREE.Group();
      shadesGroup.position.set(0, 0.185, -0.135);
      this.headGroup.add(shadesGroup);

      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.012), matGoldFrame);
      bridge.position.set(0, 0.015, -0.01);
      shadesGroup.add(bridge);

      [-1, 1].forEach((side) => {
        const lensShape = new THREE.SphereGeometry(0.044, 14, 12);
        lensShape.scale(1.18, 0.92, 0.22);
        const lens = new THREE.Mesh(lensShape, matAviatorLens);
        lens.position.set(side * 0.062, 0, -0.006);
        lens.rotation.y = side * -0.35;
        shadesGroup.add(lens);

        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.005, 8, 18), matGoldFrame);
        rim.scale.set(1.18, 0.92, 1);
        rim.position.copy(lens.position);
        rim.rotation.y = side * -0.35;
        shadesGroup.add(rim);

        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.13), matGoldFrame);
        temple.position.set(side * 0.106, 0.012, 0.058);
        shadesGroup.add(temple);
      });

      // --- ICONIC PELICAN BEAK + EXPANDABLE GULAR POUCH ---
      this.beakPivot = new THREE.Group();
      this.beakPivot.position.set(0, 0.145, -0.14);
      this.headGroup.add(this.beakPivot);

      // Upper mandible (long, slightly tapered flat-topped bill)
      const upperBillGeo = new THREE.BoxGeometry(0.11, 0.045, 0.44);
      const posAttr = upperBillGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const z = posAttr.getZ(i);
        if (z < 0) {
          // Taper toward front tip (-Z)
          posAttr.setX(i, posAttr.getX(i) * 0.62);
          posAttr.setY(i, posAttr.getY(i) * 0.55 - 0.01);
        }
      }
      upperBillGeo.computeVertexNormals();
      const upperBill = new THREE.Mesh(upperBillGeo, matBeakUpper);
      upperBill.position.set(0, 0.015, -0.21);
      upperBill.castShadow = true;
      this.beakPivot.add(upperBill);

      // Culmen ridge along top of upper beak
      const ridgeGeo = new THREE.CylinderGeometry(0.016, 0.03, 0.42, 10);
      ridgeGeo.rotateX(Math.PI / 2);
      const ridge = new THREE.Mesh(ridgeGeo, matBeakUpper);
      ridge.position.set(0, 0.032, -0.2);
      this.beakPivot.add(ridge);

      // Hooked beak tip
      const hookGeo = new THREE.ConeGeometry(0.026, 0.068, 10);
      const hook = new THREE.Mesh(hookGeo, matBeakHook);
      hook.position.set(0, -0.016, -0.43);
      hook.rotation.x = Math.PI * 0.92;
      this.beakPivot.add(hook);

      // Lower jaw & signature pelican gular throat pouch (articulated!)
      this.lowerBeakGroup = new THREE.Group();
      this.lowerBeakGroup.position.set(0, -0.008, -0.01);
      this.beakPivot.add(this.lowerBeakGroup);

      // Jaw rim U-frame
      const lowerRimGeo = new THREE.BoxGeometry(0.098, 0.022, 0.40);
      const lowerRim = new THREE.Mesh(lowerRimGeo, matBeakUpper);
      lowerRim.position.set(0, -0.005, -0.19);
      this.lowerBeakGroup.add(lowerRim);

      // Big rounded gular pouch hanging beneath lower bill
      const pouchGeo = new THREE.SphereGeometry(0.115, 20, 16);
      pouchGeo.scale(0.54, 1.15, 1.78);
      this.pouchMesh = new THREE.Mesh(pouchGeo, matPouch);
      this.pouchMesh.position.set(0, -0.072, -0.165);
      this.pouchMesh.castShadow = true;
      this.lowerBeakGroup.add(this.pouchMesh);

      // --- HOLLYWOOD RED HERO SCARF ---
      this.scarfCollar = new THREE.Mesh(
        new THREE.TorusGeometry(0.125, 0.032, 10, 22),
        matScarf
      );
      this.scarfCollar.rotation.x = Math.PI / 2 + 0.16;
      this.scarfCollar.position.set(0, 0.06, -0.01);
      this.neckBase.add(this.scarfCollar);

      this.scarfSegments = [];
      let parentScarf = this.neckBase;
      for (let i = 0; i < 6; i++) {
        const segPivot = new THREE.Group();
        if (i === 0) {
          segPivot.position.set(0.05, 0.05, 0.11);
        } else {
          segPivot.position.set(0, 0, 0.13);
        }
        const w = 0.095 - i * 0.006;
        const segMesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.014, 0.145), matScarf);
        segMesh.position.set(0, 0, 0.068);
        segMesh.castShadow = true;
        segPivot.add(segMesh);
        parentScarf.add(segPivot);
        this.scarfSegments.push(segPivot);
        parentScarf = segPivot;
      }

      // --- ARTICULATED WINGS (Left & Right) ---
      this.wings = {};
      [-1, 1].forEach((side) => {
        const key = side < 0 ? 'left' : 'right';
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.24, 0.44, -0.02);
        this.torsoGroup.add(shoulder);

        // Upper wing section
        const upperWingGeo = new THREE.SphereGeometry(0.12, 14, 12);
        upperWingGeo.scale(1.6, 0.55, 1.0);
        const upperWing = new THREE.Mesh(upperWingGeo, matWhitePlumage);
        upperWing.position.set(side * 0.14, 0, 0.02);
        upperWing.castShadow = true;
        shoulder.add(upperWing);

        // Secondary coverts
        for (let k = 0; k < 4; k++) {
          const cf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.018, 0.22), matWingSecondary);
          cf.position.set(side * (0.08 + k * 0.06), -0.015, 0.09);
          cf.rotation.y = side * (-0.12 * k);
          cf.castShadow = true;
          shoulder.add(cf);
        }

        // Fore-wing elbow joint (reaches forward to handlebars / steering wheel OR spreads wide)
        const elbow = new THREE.Group();
        elbow.position.set(side * 0.27, 0, -0.01);
        shoulder.add(elbow);

        const foreArm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.11), matWhitePlumage);
        foreArm.position.set(side * 0.13, 0, 0);
        foreArm.castShadow = true;
        elbow.add(foreArm);

        // Primary flight feather fan (iconic dark-tipped pelican primaries!)
        const featherFan = new THREE.Group();
        featherFan.position.set(side * 0.22, 0, 0.02);
        elbow.add(featherFan);

        for (let f = 0; f < 6; f++) {
          const len = 0.34 - f * 0.025;
          const pFeather = new THREE.Mesh(
            new THREE.BoxGeometry(len, 0.014, 0.062),
            f < 4 ? matWingTip : matWingSecondary
          );
          pFeather.position.set(side * (len * 0.45), 0, f * 0.042);
          pFeather.rotation.y = side * (-0.14 - f * 0.11);
          pFeather.castShadow = true;
          featherFan.add(pFeather);
        }

        this.wings[key] = { shoulder, elbow, featherFan, side };
      });

      // --- ARTICULATED IK LEGS & WEBBED FEET ---
      this.legs = {};
      [-1, 1].forEach((side) => {
        const key = side < 0 ? 'left' : 'right';
        const hip = new THREE.Group();
        hip.position.set(side * 0.13, 0.0, 0.0);
        this.bodyPivot.add(hip);

        // Feathered upper drumstick
        const drumGeo = new THREE.ConeGeometry(0.088, 0.22, 12);
        drumGeo.rotateX(Math.PI);
        const drum = new THREE.Mesh(drumGeo, matWhitePlumage);
        drum.position.set(0, -0.09, 0);
        drum.castShadow = true;
        hip.add(drum);

        // Thigh bone
        const thighGeo = new THREE.CylinderGeometry(0.032, 0.026, this.thighLen, 10);
        const thigh = new THREE.Mesh(thighGeo, matFeet);
        thigh.position.set(0, -this.thighLen * 0.5, 0);
        thigh.castShadow = true;
        hip.add(thigh);

        // Knee joint
        const knee = new THREE.Group();
        knee.position.set(0, -this.thighLen, 0);
        hip.add(knee);

        const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), matFeet);
        knee.add(kneeCap);

        // Shin bone (tarsus)
        const shinGeo = new THREE.CylinderGeometry(0.026, 0.022, this.shinLen, 10);
        const shin = new THREE.Mesh(shinGeo, matFeet);
        shin.position.set(0, -this.shinLen * 0.5, 0);
        shin.castShadow = true;
        knee.add(shin);

        // Ankle & Webbed Foot
        const ankle = new THREE.Group();
        ankle.position.set(0, -this.shinLen, 0);
        knee.add(ankle);

        // 3 toes + webbing
        const webGeo = new THREE.ConeGeometry(0.105, 0.21, 4);
        webGeo.scale(1.05, 0.16, 1.0);
        const web = new THREE.Mesh(webGeo, matFeet);
        web.rotation.x = -Math.PI / 2;
        web.rotation.z = Math.PI / 4;
        web.position.set(0, -0.01, -0.075);
        web.castShadow = true;
        ankle.add(web);

        for (let t = -1; t <= 1; t++) {
          const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.18, 6), matFeet);
          toe.rotation.x = Math.PI / 2;
          toe.rotation.z = t * 0.24;
          toe.position.set(t * 0.036, -0.008, -0.085);
          ankle.add(toe);
        }

        this.legs[key] = { hip, knee, ankle, side };
      });
    }

    triggerSquawk(duration = 0.65) {
      this.squawkTimer = Math.max(this.squawkTimer, duration);
    }

    // Analytical 2-bone IK solver keeping feet glued to target positions in bodyPivot space
    _solveLegIK(leg, targetLocalPos, footWorldPitch = 0) {
      const L1 = this.thighLen;
      const L2 = this.shinLen;
      const dx = targetLocalPos.x - leg.hip.position.x;
      const dy = targetLocalPos.y - leg.hip.position.y;
      const dz = targetLocalPos.z - leg.hip.position.z;

      const planarDist = Math.hypot(dy, dz);
      const d = Math.max(Math.abs(L1 - L2) + 0.03, Math.min(L1 + L2 - 0.015, planarDist));

      // Angle from straight down (-Y) toward forward (-Z)
      const baseAngle = Math.atan2(-dz, -dy);

      const cosAlpha = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
      const alpha = Math.acos(cosAlpha);

      const cosBeta = Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2)));
      const beta = Math.acos(cosBeta);

      // Knee bends forward (-Z)
      const thighPitch = baseAngle + alpha;
      const kneeBend = -(Math.PI - beta);

      leg.hip.rotation.x = thighPitch;
      leg.hip.rotation.z = Math.atan2(dx, Math.max(0.25, -dy)) * 0.65;
      leg.hip.rotation.y = 0;

      leg.knee.rotation.x = kneeBend;
      leg.ankle.rotation.x = -(thighPitch + kneeBend) + footWorldPitch;
    }

    _updateScarfAndBeak(dt, windSpeed, extraOpen = 0, enclosed = false) {
      // Scarf flutter physics (+X rotation drapes downward along +Z; small angle streams back in wind!)
      this.scarfPhase += dt * (enclosed ? 2.2 : (5.5 + windSpeed * 0.65));
      for (let i = 0; i < this.scarfSegments.length; i++) {
        const seg = this.scarfSegments[i];
        const amp = enclosed ? (0.015 + i * 0.008) : (0.07 + i * 0.042);
        seg.rotation.y = Math.sin(this.scarfPhase - i * 0.85) * amp;
        if (i === 0) {
          seg.rotation.x = enclosed ? 1.08 : (0.24 - Math.min(0.28, windSpeed * 0.012));
        } else {
          seg.rotation.x = enclosed
            ? (0.14 + Math.cos(this.scarfPhase - i * 0.6) * 0.03)
            : (Math.cos(this.scarfPhase * 1.15 - i * 0.7) * 0.14);
        }
      }

      // Squawk / Beak pouch animation
      if (this.squawkTimer > 0) {
        this.squawkTimer = Math.max(0, this.squawkTimer - dt);
      }
      const squawkOpen = this.squawkTimer > 0 ? Math.sin(this.squawkTimer * 22) * 0.22 + 0.34 : 0;
      const openAmt = Math.min(0.65, squawkOpen + extraOpen);
      this.lowerBeakGroup.rotation.x = -openAmt;
      this.pouchMesh.scale.set(
        0.54 + openAmt * 0.25,
        1.15 + openAmt * 0.35,
        1.78
      );
    }

    // Pose 1: Riding the Bicycle with true pedal-locked IK!
    updateCycling(dt, state) {
      const {
        leftPedalLocal,
        rightPedalLocal,
        speedMs = 12,
        steer = 0,
        stunt = 'none',
        stuntT = 0,
        boosting = false,
        cadencePhase = 0
      } = state;

      // Body base posture on saddle
      let torsoPitch = boosting ? 0.34 : 0.18;
      let wingSpreadTarget = 0;
      let headPitch = boosting ? -0.22 : -0.06;
      let extraBeak = 0;

      if (stunt === 'wheelie') {
        torsoPitch = -0.18;
        wingSpreadTarget = 0.45;
        headPitch = 0.12;
      } else if (stunt === 'nohands') {
        torsoPitch = -0.12;
        wingSpreadTarget = 1.0;
        headPitch = -0.1;
        extraBeak = 0.22;
      } else if (stunt === 'jump' || stunt === 'spin360') {
        torsoPitch = 0.12;
        wingSpreadTarget = 0.92;
      } else if (stunt === 'stoppie') {
        torsoPitch = 0.42;
        headPitch = -0.25;
      } else if (stunt === 'drift') {
        torsoPitch = 0.24;
      }

      this.wingSpread += (wingSpreadTarget - this.wingSpread) * Math.min(1, dt * 8);

      // Rhythmic pedaling bob & hip sway
      const pedalingAmp = speedMs > 1 ? 0.025 : 0.004;
      this.bodyPivot.position.set(
        Math.sin(cadencePhase) * 0.018,
        Math.abs(Math.sin(cadencePhase)) * pedalingAmp,
        0
      );
      this.torsoGroup.rotation.x += (torsoPitch - this.torsoGroup.rotation.x) * Math.min(1, dt * 8);
      this.torsoGroup.rotation.z = -steer * 0.24 + Math.sin(cadencePhase) * 0.035;
      this.torsoGroup.rotation.y = steer * 0.16;

      // Head tracks turn and stays level
      this.neckBase.rotation.x = -this.torsoGroup.rotation.x * 0.45;
      this.headGroup.rotation.y = steer * 0.38;
      this.headGroup.rotation.x = headPitch + Math.sin(cadencePhase * 2) * 0.03;

      // Tail bob
      this.tailGroup.rotation.x = Math.sin(cadencePhase * 2) * 0.08;

      // Wings: blend between gripping handlebars (0) and dramatic spread/flapping (1)
      const flapWave = (stunt === 'jump' || stunt === 'spin360')
        ? Math.sin(stuntT * 18) * 0.42
        : Math.sin(cadencePhase * 1.5) * 0.14;

      ['left', 'right'].forEach((k) => {
        const w = this.wings[k];
        const s = w.side;
        // Gripping handlebar pose: shoulder rotated forward (-Z), feather fan swept sleekly back!
        const gripShoulderY = s * 1.05 + steer * 0.25;
        const gripShoulderZ = s * -0.44;
        const gripElbowY = s * 0.36;

        // Spread triumphant wing pose
        const spreadShoulderY = s * -0.15;
        const spreadShoulderZ = s * (0.28 + flapWave);
        const spreadElbowY = s * -0.05;

        const t = this.wingSpread;
        w.shoulder.rotation.y = gripShoulderY * (1 - t) + spreadShoulderY * t;
        w.shoulder.rotation.z = gripShoulderZ * (1 - t) + spreadShoulderZ * t;
        w.shoulder.rotation.x = -0.40 * (1 - t);
        w.elbow.rotation.y = gripElbowY * (1 - t) + spreadElbowY * t;
        w.elbow.rotation.z = s * (flapWave * 0.5 * t);
        // Fold primary feathers sleekly back when gripping bars; open wide when spreading!
        w.featherFan.rotation.y = s * (-1.32 * (1 - t));
        w.featherFan.rotation.z = s * (-0.35 * (1 - t));
      });

      // Solve true 2-bone leg IK onto bicycle pedals!
      if (leftPedalLocal && rightPedalLocal) {
        this._solveLegIK(this.legs.left, leftPedalLocal, 0.08);
        this._solveLegIK(this.legs.right, rightPedalLocal, 0.08);
      }

      this._updateScarfAndBeak(dt, speedMs + (boosting ? 18 : 0), extraBeak);
    }

    // Pose 2: Strutting / Waddling on foot (during bike <-> car transition)
    updateWalking(dt, walkPhase, walkSpeed = 1.0) {
      const stride = Math.sin(walkPhase);
      const liftL = Math.max(0, Math.sin(walkPhase)) * 0.11;
      const liftR = Math.max(0, -Math.sin(walkPhase)) * 0.11;

      this.bodyPivot.position.set(
        Math.sin(walkPhase) * 0.04,
        0.74 + Math.abs(Math.cos(walkPhase)) * 0.035,
        0
      );
      this.torsoGroup.rotation.set(0.06, Math.sin(walkPhase) * 0.08, Math.sin(walkPhase) * 0.08);
      this.neckBase.rotation.set(0, 0, 0);
      this.headGroup.rotation.set(Math.sin(walkPhase * 2) * 0.06, 0, 0);

      // Wings slightly out for confident strut balance
      ['left', 'right'].forEach((k) => {
        const w = this.wings[k];
        const s = w.side;
        w.shoulder.rotation.set(0.08, s * -0.35 + stride * 0.16, s * (-0.52 + Math.abs(stride) * 0.12));
        w.elbow.rotation.set(0, s * -0.25, s * -0.15);
      });

      // IK feet stepping on asphalt (y = -0.74 in bodyPivot space)
      const THREE = window.THREE;
      const footL = new THREE.Vector3(-0.14, -0.74 + liftL, -stride * 0.22 * walkSpeed);
      const footR = new THREE.Vector3(0.14, -0.74 + liftR, stride * 0.22 * walkSpeed);
      this._solveLegIK(this.legs.left, footL, liftL * 1.4);
      this._solveLegIK(this.legs.right, footR, liftR * 1.4);

      this._updateScarfAndBeak(dt, 4.5, 0);
    }

    // Pose 3: Seated inside the Supercar Driver Bucket Seat gripping the steering wheel!
    updateDriving(dt, state) {
      const {
        steer = 0,
        speedMs = 0,
        throttle = 0,
        boosting = false,
        time = 0
      } = state;

      // Seated neatly in bucket seat
      this.bodyPivot.position.set(0, 0, 0);
      const gPush = boosting ? -0.14 : -throttle * 0.06;
      this.torsoGroup.rotation.set(
        -0.14 + gPush,
        steer * 0.12,
        -steer * 0.14
      );

      // Head looks cleanly through windshield and into corners
      this.neckBase.rotation.set(0.12, 0, 0);
      this.headGroup.rotation.set(
        -0.02 + Math.sin(time * 2.5) * 0.015,
        steer * 0.48,
        -steer * 0.08
      );

      // Wings reach forward to grip the steering wheel and rotate with steer!
      const wheelTurn = steer * 0.55;
      ['left', 'right'].forEach((k) => {
        const w = this.wings[k];
        const s = w.side;
        w.shoulder.rotation.set(
          0.22 + (s < 0 ? wheelTurn * 0.35 : -wheelTurn * 0.35),
          s * 1.16,
          s * -0.46 + wheelTurn * 0.32
        );
        w.elbow.rotation.set(0, s * 0.38, 0);
        w.featherFan.rotation.set(0, s * -1.45, s * -0.4);
      });

      // Feet resting on accelerator & brake pedals ahead
      const THREE = window.THREE;
      const gasPush = throttle > 0.1 ? -0.05 : 0;
      const leftFoot = new THREE.Vector3(-0.12, -0.34, -0.52);
      const rightFoot = new THREE.Vector3(0.12, -0.34, -0.54 + gasPush);
      this._solveLegIK(this.legs.left, leftFoot, -0.35);
      this._solveLegIK(this.legs.right, rightFoot, -0.35 - gasPush * 2.5);

      // Inside cabin wind is gentle & scarf drapes cleanly over shoulder
      this._updateScarfAndBeak(dt, 1.5, 0, true);
    }
  }

  window.PelicanCinema.PelicanActor = PelicanActor;
})();
