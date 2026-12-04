import * as THREE from 'three';

// Analytical 2-bone IK solver
function solveTwoBoneIK(startLocal, targetLocal, L1, L2, bendDir) {
  const toTarget = new THREE.Vector3().subVectors(targetLocal, startLocal);
  const dist = Math.min(Math.max(toTarget.length(), 0.05), L1 + L2 - 0.005);
  const dir = toTarget.clone().normalize();

  const cosA = THREE.MathUtils.clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const angleA = Math.acos(cosA);

  const side = new THREE.Vector3().crossVectors(dir, bendDir);
  if (side.lengthSq() < 1e-5) side.set(1, 0, 0);
  side.normalize();
  const bendPerp = new THREE.Vector3().crossVectors(side, dir).normalize();

  return startLocal.clone()
    .addScaledVector(dir, Math.cos(angleA) * L1)
    .addScaledVector(bendPerp, Math.sin(angleA) * L1);
}

// Build a smooth sculpted tapered pelican upper bill geometry pointing toward -Z
function createSculptedUpperBeakGeo() {
  const geo = new THREE.SphereGeometry(0.052, 18, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Stretch forward along -Z to 0.44m length
    if (z < 0) {
      const t = -z / 0.052; // 0..1 from root to tip
      z = -t * 0.44;
      const widthScale = 1.0 - t * 0.56;
      const heightScale = 0.65 - t * 0.36;
      x *= widthScale;
      y = y * heightScale - Math.pow(t, 2.2) * 0.025;
      // Flatten underside cleanly
      if (y < -0.012) y = -0.012;
    } else {
      z *= 0.8;
      y *= 0.65;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

export class Pelican {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'PelicanHero';

    this.sunglassesEnabled = true;
    this.squawkTimer = 0;
    this.blinkTimer = 2.8;
    this.headLookYaw = 0;
    this.headLookPitch = 0;
    this.scarfPhase = 0;
    this.walkPhase = 0;
    this.isFirstPersonHidden = false;

    this._buildMaterials();
    this._buildModel();
  }

  _buildMaterials() {
    this.featherWhite = new THREE.MeshStandardMaterial({
      color: 0xe9e5dc,
      roughness: 0.72,
      metalness: 0.02
    });
    this.featherCream = new THREE.MeshStandardMaterial({
      color: 0xdfd3bf,
      roughness: 0.76,
      metalness: 0.02
    });
    this.featherTipBlack = new THREE.MeshStandardMaterial({
      color: 0x1d222c,
      roughness: 0.58,
      metalness: 0.08
    });
    this.beakUpperMat = new THREE.MeshStandardMaterial({
      color: 0xf0b248,
      roughness: 0.36,
      metalness: 0.06
    });
    this.beakTipRed = new THREE.MeshStandardMaterial({
      color: 0xd94126,
      roughness: 0.34,
      metalness: 0.05
    });
    this.pouchMat = new THREE.MeshStandardMaterial({
      color: 0xf57322,
      roughness: 0.4,
      metalness: 0.04,
      emissive: new THREE.Color(0x3a1100),
      emissiveIntensity: 0.16
    });
    this.footOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xea7220,
      roughness: 0.52,
      metalness: 0.02
    });
    this.scarfMat = new THREE.MeshStandardMaterial({
      color: 0xd41c2c,
      roughness: 0.56,
      metalness: 0.06,
      side: THREE.DoubleSide
    });
    this.goldFrameMat = new THREE.MeshStandardMaterial({
      color: 0xffcc66,
      roughness: 0.24,
      metalness: 0.9
    });
    this.lensMat = new THREE.MeshStandardMaterial({
      color: 0x14101a,
      roughness: 0.08,
      metalness: 0.94,
      envMapIntensity: 1.6
    });
    this.eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8f8f8, roughness: 0.25 });
    this.pupilMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.1 });
  }

  _buildModel() {
    // Pelvis / upper body root
    this.bodyPivot = new THREE.Group();
    this.bodyPivot.position.set(0, 0.08, 0);
    this.root.add(this.bodyPivot);

    // Sculpted organic teardrop pelican torso (front = -Z)
    const torsoGeo = new THREE.SphereGeometry(0.23, 22, 18);
    torsoGeo.scale(0.92, 1.12, 1.28);
    this.torso = new THREE.Mesh(torsoGeo, this.featherWhite);
    this.torso.position.set(0, 0.18, 0.03);
    this.torso.rotation.x = 0.22;
    this.torso.castShadow = true;
    this.bodyPivot.add(this.torso);

    // Soft cream chest plumage
    const chestGeo = new THREE.SphereGeometry(0.18, 18, 14);
    chestGeo.scale(0.96, 1.1, 0.92);
    const chest = new THREE.Mesh(chestGeo, this.featherCream);
    chest.position.set(0, 0.23, -0.13);
    chest.castShadow = true;
    this.bodyPivot.add(chest);

    // Shoulder plumage bridge so wings blend seamlessly into torso
    const shoulderCapGeo = new THREE.SphereGeometry(0.16, 16, 12);
    shoulderCapGeo.scale(1.32, 0.72, 0.95);
    const shoulderCap = new THREE.Mesh(shoulderCapGeo, this.featherWhite);
    shoulderCap.position.set(0, 0.34, -0.06);
    this.bodyPivot.add(shoulderCap);

    // Layered smooth fan tail feathers
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 0.11, 0.28);
    for (let i = -2; i <= 2; i++) {
      const feather = new THREE.Mesh(
        new THREE.ConeGeometry(0.052, 0.26, 8),
        Math.abs(i) === 2 ? this.featherTipBlack : this.featherWhite
      );
      feather.rotation.x = Math.PI * 0.44;
      feather.rotation.z = -i * 0.18;
      feather.position.set(i * 0.038, 0.02, 0.08);
      feather.scale.set(1, 1, 0.32);
      feather.castShadow = true;
      this.tailGroup.add(feather);
    }
    this.bodyPivot.add(this.tailGroup);

    // Flowing Hollywood red silk scarf wrapped around neck base & trailing naturally behind (+Z)
    this.scarfCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.034, 10, 20),
      this.scarfMat
    );
    this.scarfCollar.rotation.x = Math.PI * 0.46;
    this.scarfCollar.position.set(0, 0.41, -0.14);
    this.bodyPivot.add(this.scarfCollar);

    this.scarfSegments = [];
    let parentScarf = this.bodyPivot;
    for (let i = 0; i < 6; i++) {
      const segPivot = new THREE.Group();
      if (i === 0) {
        segPivot.position.set(0.05, 0.39, -0.02);
      } else {
        segPivot.position.set(0, 0, 0.125);
      }
      const w = 0.09 - i * 0.009;
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.015, 0.135), this.scarfMat);
      cloth.position.set(0, 0, 0.064);
      cloth.castShadow = true;
      segPivot.add(cloth);
      parentScarf.add(segPivot);
      this.scarfSegments.push(segPivot);
      parentScarf = segPivot;
    }

    // Graceful S-curved neck hierarchy
    this.neckBase = new THREE.Group();
    this.neckBase.position.set(0, 0.39, -0.14);
    this.bodyPivot.add(this.neckBase);

    const neckLower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.112, 0.21, 14),
      this.featherWhite
    );
    neckLower.position.set(0, 0.095, 0.015);
    neckLower.rotation.x = 0.18;
    neckLower.castShadow = true;
    this.neckBase.add(neckLower);

    this.neckUpperPivot = new THREE.Group();
    this.neckUpperPivot.position.set(0, 0.185, 0.03);
    this.neckBase.add(this.neckUpperPivot);

    const neckUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074, 0.084, 0.20, 14),
      this.featherWhite
    );
    neckUpper.position.set(0, 0.095, -0.02);
    neckUpper.rotation.x = -0.20;
    neckUpper.castShadow = true;
    this.neckUpperPivot.add(neckUpper);

    // Head assembly
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.195, -0.045);
    this.neckUpperPivot.add(this.headGroup);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.114, 20, 16), this.featherWhite);
    skull.scale.set(0.94, 0.98, 1.15);
    skull.castShadow = true;
    this.headGroup.add(skull);

    // Swept-back action hero head crest feathers
    for (let i = 0; i < 3; i++) {
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.15 - i * 0.02, 8), this.featherCream);
      crest.position.set(0, 0.085 - i * 0.02, 0.085 + i * 0.024);
      crest.rotation.x = 0.95 + i * 0.14;
      crest.scale.set(0.65, 1, 0.48);
      this.headGroup.add(crest);
    }

    // Expressive eyes
    this.eyes = [];
    [-1, 1].forEach((side) => {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.082, 0.030, -0.068);
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 10), this.eyeWhiteMat);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), this.pupilMat);
      pupil.position.set(side * 0.008, 0.002, -0.019);
      eyeSocket.add(sclera, pupil);
      this.headGroup.add(eyeSocket);
      this.eyes.push(eyeSocket);
    });

    // Iconic Hollywood Aviator Sunglasses
    this.sunglasses = new THREE.Group();
    this.sunglasses.position.set(0, 0.032, -0.105);
    [-1, 1].forEach((side) => {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.011, 16), this.lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.scale.set(1.12, 1, 0.92);
      lens.position.set(side * 0.058, -0.004, 0);
      this.sunglasses.add(lens);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.040, 0.0042, 8, 18), this.goldFrameMat);
      rim.scale.set(1.12, 0.94, 1);
      rim.position.set(side * 0.058, -0.004, 0);
      this.sunglasses.add(rim);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.007, 0.135), this.goldFrameMat);
      arm.position.set(side * 0.100, 0.007, 0.065);
      this.sunglasses.add(arm);
    });
    const bridgeTop = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.0045, 0.006), this.goldFrameMat);
    bridgeTop.position.set(0, 0.022, -0.003);
    const bridgeBot = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.0045, 0.006), this.goldFrameMat);
    bridgeBot.position.set(0, 0.005, -0.003);
    this.sunglasses.add(bridgeTop, bridgeBot);
    this.headGroup.add(this.sunglasses);

    // Sculpted Smooth Pelican Upper Bill (organic tapered profile, zero blocky edges!)
    const upperBeak = new THREE.Mesh(createSculptedUpperBeakGeo(), this.beakUpperMat);
    upperBeak.position.set(0, 0.004, -0.085);
    upperBeak.castShadow = true;
    this.headGroup.add(upperBeak);

    const beakHook = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.055, 8), this.beakTipRed);
    beakHook.position.set(0, -0.028, -0.52);
    beakHook.rotation.x = Math.PI * 0.86;
    this.headGroup.add(beakHook);

    // Lower jaw + plump sculpted orange Gular Pouch
    this.lowerJawPivot = new THREE.Group();
    this.lowerJawPivot.position.set(0, -0.014, -0.095);
    this.headGroup.add(this.lowerJawPivot);

    const jawGeo = new THREE.CylinderGeometry(0.026, 0.044, 0.40, 12);
    jawGeo.rotateX(Math.PI / 2);
    jawGeo.scale(1.0, 0.36, 1.0);
    const jawRim = new THREE.Mesh(jawGeo, this.beakUpperMat);
    jawRim.position.set(0, -0.006, -0.20);
    this.lowerJawPivot.add(jawRim);

    const pouchGeo = new THREE.SphereGeometry(0.11, 18, 14);
    pouchGeo.scale(0.58, 0.84, 1.75);
    this.gularPouch = new THREE.Mesh(pouchGeo, this.pouchMat);
    this.gularPouch.position.set(0, -0.072, -0.185);
    this.gularPouch.castShadow = true;
    this.lowerJawPivot.add(this.gularPouch);

    // Build sculpted 2-bone IK wings (never poke past handlebars or steering wheel!)
    this.leftWing = this._createWing(-1);
    this.rightWing = this._createWing(1);
    this.bodyPivot.add(this.leftWing.group, this.rightWing.group);

    // Build 2-bone IK legs & orange webbed feet
    this.leftLeg = this._createLeg(-1);
    this.rightLeg = this._createLeg(1);
    this.root.add(this.leftLeg.hipMeshGroup, this.rightLeg.hipMeshGroup);
  }

  _createWing(side) {
    const group = new THREE.Group();
    const upperLen = 0.34;
    const foreLen = 0.36;

    // Upper wing bone (extends along +Y locally from 0 to upperLen so _orientWingBone aligns cleanly!)
    const upperPivot = new THREE.Group();
    const upperBodyGeo = new THREE.SphereGeometry(0.068, 14, 12);
    upperBodyGeo.scale(0.95, upperLen / 0.132, 1.18);
    const upperBody = new THREE.Mesh(upperBodyGeo, this.featherWhite);
    upperBody.position.set(0, upperLen * 0.5, 0.01);
    upperBody.castShadow = true;
    upperPivot.add(upperBody);

    // Trailing secondary feathers tucked cleanly behind (+Z) upper arm
    const upperPlume = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const fGeo = new THREE.SphereGeometry(0.036, 10, 8);
      fGeo.scale(0.38, 1.5, 2.3);
      const f = new THREE.Mesh(fGeo, this.featherCream);
      f.position.set(0, 0.08 + i * 0.065, 0.085);
      f.rotation.x = 0.22;
      upperPlume.add(f);
    }
    upperPivot.add(upperPlume);

    // Forearm wing bone (extends along +Y from 0 to foreLen, tip at y = foreLen is the grip!)
    const forePivot = new THREE.Group();
    const foreBodyGeo = new THREE.SphereGeometry(0.054, 14, 12);
    foreBodyGeo.scale(0.88, foreLen / 0.106, 1.05);
    const foreBody = new THREE.Mesh(foreBodyGeo, this.featherWhite);
    foreBody.position.set(0, foreLen * 0.5, 0);
    foreBody.castShadow = true;
    forePivot.add(foreBody);

    // Articulated white feather wing-hand right at the exact tip (y = foreLen)
    const handGeo = new THREE.SphereGeometry(0.044, 12, 10);
    handGeo.scale(1.15, 1.15, 0.88);
    const hand = new THREE.Mesh(handGeo, this.featherWhite);
    hand.position.set(0, foreLen, 0);
    forePivot.add(hand);

    // Primary black-tipped flight feathers sweeping BACKWARD (+Z) & folding sleekly when gripping!
    const primaryFan = new THREE.Group();
    primaryFan.position.set(0, foreLen * 0.45, 0.045);
    for (let i = 0; i < 5; i++) {
      const pGeo = new THREE.SphereGeometry(0.032, 10, 8);
      pGeo.scale(0.28, 2.2 + i * 0.25, 1.5);
      const p = new THREE.Mesh(pGeo, i >= 2 ? this.featherTipBlack : this.featherWhite);
      p.position.set(0, -0.02 + i * 0.036, 0.04 + i * 0.028);
      p.rotation.x = 0.65 + i * 0.12; // Sweeps back toward tail, NEVER forward past hand!
      p.castShadow = true;
      primaryFan.add(p);
    }
    forePivot.add(primaryFan);

    group.add(upperPivot, forePivot);
    return {
      side,
      group,
      upperPivot,
      forePivot,
      upperPlume,
      primaryFan,
      shoulderLocal: new THREE.Vector3(side * 0.20, 0.34, -0.06),
      upperLen,
      foreLen
    };
  }

  _createLeg(side) {
    const hipMeshGroup = new THREE.Group();
    const thighLen = 0.27;
    const shinLen = 0.33;

    const thighPivot = new THREE.Group();
    const thighMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.032, thighLen, 10),
      this.featherCream
    );
    thighMesh.position.y = -thighLen * 0.5;
    thighMesh.castShadow = true;
    thighPivot.add(thighMesh);

    const shinPivot = new THREE.Group();
    const shinMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.021, shinLen, 10),
      this.footOrangeMat
    );
    shinMesh.position.y = -shinLen * 0.5;
    shinMesh.castShadow = true;
    shinPivot.add(shinMesh);

    const footPivot = new THREE.Group();
    const webGeo = new THREE.ConeGeometry(0.092, 0.18, 4);
    webGeo.rotateX(-Math.PI / 2);
    webGeo.scale(1.15, 0.24, 1);
    const webMesh = new THREE.Mesh(webGeo, this.footOrangeMat);
    webMesh.position.set(0, -0.012, -0.072);
    webMesh.castShadow = true;
    footPivot.add(webMesh);

    [-0.28, 0, 0.28].forEach((a) => {
      const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.008, 0.16, 6), this.footOrangeMat);
      toe.rotation.x = Math.PI / 2;
      toe.rotation.z = a;
      toe.position.set(Math.sin(a) * 0.038, -0.006, -0.078);
      footPivot.add(toe);
    });

    hipMeshGroup.add(thighPivot, shinPivot, footPivot);
    return { side, hipMeshGroup, thighPivot, shinPivot, footPivot, thighLen, shinLen };
  }

  _orientBoneDown(pivot, start, end) {
    pivot.position.copy(start);
    const dir = new THREE.Vector3().subVectors(end, start);
    if (dir.lengthSq() > 1e-6) {
      pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.normalize());
    }
  }

  _orientWingBoneUp(pivot, start, end, backHint) {
    pivot.position.copy(start);
    const yAxis = new THREE.Vector3().subVectors(end, start);
    const len = yAxis.length();
    if (len < 1e-4) return;
    yAxis.divideScalar(len);
    // Construct orthonormal basis where +Y points along bone and +Z points roughly toward backHint (trailing edge!)
    const xAxis = new THREE.Vector3().crossVectors(yAxis, backHint);
    if (xAxis.lengthSq() < 1e-5) xAxis.set(1, 0, 0);
    xAxis.normalize();
    const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    pivot.quaternion.setFromRotationMatrix(m);
  }

  _updateWingIK(wing, targetLocalInBody, spreadAmount, flapWave) {
    const side = wing.side;
    const shoulder = wing.shoulderLocal;

    // Compute majestic wide spread target (grand Hollywood wingspan!)
    const spreadTarget = new THREE.Vector3(
      side * 0.92,
      0.44 + flapWave * 0.16,
      0.02
    );

    // Compute relaxed tucked target at sides (walking / standing)
    const tuckTarget = new THREE.Vector3(
      side * 0.25,
      0.04 + flapWave * 0.03,
      0.22
    );

    let handTarget;
    if (targetLocalInBody) {
      handTarget = targetLocalInBody.clone().lerp(spreadTarget, spreadAmount);
    } else {
      handTarget = tuckTarget.clone().lerp(spreadTarget, spreadAmount);
    }

    // Elbow bends naturally outward & slightly downward/back
    const bendDir = new THREE.Vector3(side * 0.85, -0.35 + spreadAmount * 0.4, 0.45).normalize();
    const elbow = solveTwoBoneIK(shoulder, handTarget, wing.upperLen, wing.foreLen, bendDir);

    // Trailing feather orientation hints: always trail backward (+Z) and slightly downward
    const backHint = new THREE.Vector3(0, -0.25, 1.0).normalize();
    this._orientWingBoneUp(wing.upperPivot, shoulder, elbow, backHint);
    this._orientWingBoneUp(wing.forePivot, elbow, handTarget, backHint);

    // Expand primary flight feathers dramatically when spreading wings, keep sleek when gripping!
    const fanScale = THREE.MathUtils.lerp(0.68, 2.25, spreadAmount);
    wing.primaryFan.scale.set(1.0 + spreadAmount * 0.4, fanScale, THREE.MathUtils.lerp(0.75, 2.1, spreadAmount));
    wing.upperPlume.scale.set(1, 1.0 + spreadAmount * 0.35, THREE.MathUtils.lerp(0.75, 1.75, spreadAmount));
  }

  _updateLegIK(leg, hipLocal, footTargetLocal, footPitch = 0) {
    const bendDir = new THREE.Vector3(leg.side * 0.20, 0.25, -1.0).normalize();
    const knee = solveTwoBoneIK(hipLocal, footTargetLocal, leg.thighLen, leg.shinLen, bendDir);
    this._orientBoneDown(leg.thighPivot, hipLocal, knee);
    this._orientBoneDown(leg.shinPivot, knee, footTargetLocal);
    leg.footPivot.position.copy(footTargetLocal);
    leg.footPivot.rotation.set(footPitch, 0, 0);
  }

  setSunglasses(enabled) {
    this.sunglassesEnabled = enabled;
    this.sunglasses.visible = enabled;
  }

  triggerSquawk() {
    this.squawkTimer = 0.55;
  }

  setFirstPersonView(isFirstPerson) {
    this.isFirstPersonHidden = isFirstPerson;
    this.headGroup.visible = !isFirstPerson;
    this.neckUpperPivot.visible = !isFirstPerson;
    this.neckBase.visible = !isFirstPerson;
    this.scarfCollar.visible = !isFirstPerson;
    this.torso.visible = !isFirstPerson;
    this.tailGroup.visible = !isFirstPerson;
    this.scarfSegments.forEach((s) => (s.visible = !isFirstPerson));
  }

  _updateSharedExpressiveMotion(dt, speedMps, boostFactor = 0, lookYaw = 0, lookPitch = 0) {
    // Flowing red silk scarf streaming horizontally backward (+Z) in the coastal wind!
    this.scarfPhase += dt * (5.2 + speedMps * 0.52);
    const windStrength = THREE.MathUtils.clamp(speedMps / 22, 0.14, 1.35);
    for (let i = 0; i < this.scarfSegments.length; i++) {
      const seg = this.scarfSegments[i];
      const wavePitch = Math.sin(this.scarfPhase - i * 0.78) * 0.15 * windStrength;
      const waveYaw = Math.cos(this.scarfPhase * 0.82 - i * 0.68) * 0.14 * windStrength;
      if (i === 0) {
        // Negative X lifts +Z UP; Positive X drops +Z DOWN. Stream gently behind at slight natural droop -> lift with wind!
        seg.rotation.x = THREE.MathUtils.lerp(0.62, -0.06, Math.min(1, windStrength)) + wavePitch * 0.45;
        seg.rotation.y = 0.12 + waveYaw;
      } else {
        seg.rotation.x = wavePitch;
        seg.rotation.y = waveYaw * 1.1;
      }
    }

    if (this.squawkTimer > 0) {
      this.squawkTimer = Math.max(0, this.squawkTimer - dt);
    }
    const squawkOpen = Math.sin(Math.min(1, this.squawkTimer * 2) * Math.PI) * 0.40;
    const boostJaw = boostFactor * 0.15;
    this.lowerJawPivot.rotation.x = squawkOpen + boostJaw;
    const pouchScale = 1 + squawkOpen * 0.5 + Math.sin(this.scarfPhase * 0.6) * 0.035 * (0.4 + windStrength);
    this.gularPouch.scale.set(0.58 * pouchScale, 0.84 * pouchScale, 1.75);

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) this.blinkTimer = 2.6 + Math.random() * 2.5;
    const blinkScale = this.blinkTimer < 0.11 ? 0.12 : 1.0;
    for (const e of this.eyes) {
      e.scale.y = blinkScale;
    }

    this.headLookYaw += (lookYaw - this.headLookYaw) * Math.min(1, dt * 6);
    this.headLookPitch += (lookPitch - this.headLookPitch) * Math.min(1, dt * 6);
    this.headGroup.rotation.y = this.headLookYaw;
    this.headGroup.rotation.x = this.headLookPitch;
  }

  updateCycling(dt, bicycle, speedMps, actionState) {
    this.setFirstPersonView(false);

    const saddleWorld = new THREE.Vector3();
    const saddleQuat = new THREE.Quaternion();
    bicycle.getSaddleTransform(saddleWorld, saddleQuat);

    this.root.position.copy(saddleWorld);
    this.root.quaternion.copy(saddleQuat);

    const standLift = actionState.action === 'sprint'
      ? 0.12 + Math.abs(Math.sin(bicycle.crankAngle)) * 0.05
      : (actionState.action === 'wheelie' ? 0.06 : 0);
    const leanForward = actionState.action === 'sprint'
      ? -0.32
      : (actionState.action === 'nohands' ? 0.10 : (actionState.action === 'wheelie' ? 0.14 : -0.14));
    const swayZ = actionState.action === 'sprint'
      ? Math.sin(bicycle.crankAngle) * 0.10
      : (actionState.action === 'drift' ? -0.16 : Math.sin(bicycle.crankAngle) * 0.025);

    this.bodyPivot.position.set(0, 0.05 + standLift, actionState.action === 'sprint' ? -0.06 : 0.02);
    this.bodyPivot.rotation.set(leanForward, 0, swayZ);

    this.neckBase.rotation.x = -leanForward * 0.72;
    this.neckBase.rotation.z = -swayZ * 0.6;

    const leftPedalW = new THREE.Vector3();
    const rightPedalW = new THREE.Vector3();
    bicycle.getPedalWorldPositions(leftPedalW, rightPedalW);
    this.root.updateMatrixWorld(true);
    const leftPedalL = this.root.worldToLocal(leftPedalW);
    const rightPedalL = this.root.worldToLocal(rightPedalW);

    const hipY = 0.06 + standLift;
    this._updateLegIK(this.leftLeg, new THREE.Vector3(-0.13, hipY, -0.02), leftPedalL, 0.10);
    this._updateLegIK(this.rightLeg, new THREE.Vector3(0.13, hipY, -0.02), rightPedalL, 0.10);

    const leftGripW = new THREE.Vector3();
    const rightGripW = new THREE.Vector3();
    bicycle.getHandlebarGripWorldPositions(leftGripW, rightGripW);
    this.bodyPivot.updateMatrixWorld(true);
    const leftGripB = this.bodyPivot.worldToLocal(leftGripW);
    const rightGripB = this.bodyPivot.worldToLocal(rightGripW);

    const t = performance.now() * 0.001;
    const flapWave = Math.sin(t * 7.0);

    let leftSpread = 0;
    let rightSpread = 0;
    if (actionState.action === 'nohands') {
      leftSpread = 1.0;
      rightSpread = 1.0;
    } else if (actionState.action === 'wheelie') {
      leftSpread = 0.0;
      rightSpread = 0.92;
    } else if (actionState.action === 'jump' && actionState.airborne) {
      leftSpread = 0.78;
      rightSpread = 0.78;
    }

    this._updateWingIK(this.leftWing, leftGripB, leftSpread, flapWave);
    this._updateWingIK(this.rightWing, rightGripB, rightSpread, -flapWave);

    const lookYaw = actionState.action === 'nohands'
      ? Math.sin(t * 2.2) * 0.34
      : (actionState.action === 'drift' ? 0.28 : Math.sin(t * 0.85) * 0.10);
    const lookPitch = actionState.action === 'nohands' ? 0.12 : -0.02;

    this._updateSharedExpressiveMotion(
      dt,
      speedMps,
      actionState.action === 'sprint' ? 1 : 0,
      lookYaw,
      lookPitch
    );
  }

  updateWalking(dt, worldPos, headingYaw, moveSpeed, hopY = 0, wingsOut = 0.22) {
    this.setFirstPersonView(false);
    this.walkPhase += dt * (moveSpeed * 3.8 + 1.2);

    const waddle = Math.sin(this.walkPhase) * (moveSpeed > 0.1 ? 0.10 : 0.02);
    const bob = Math.abs(Math.sin(this.walkPhase)) * (moveSpeed > 0.1 ? 0.04 : 0.008);

    this.root.position.set(worldPos.x, worldPos.y + hopY, worldPos.z);
    this.root.rotation.set(0, headingYaw, 0);

    const hipY = 0.54 + bob;
    this.bodyPivot.position.set(0, hipY, 0);
    this.bodyPivot.rotation.set(-0.08, 0, waddle);
    this.neckBase.rotation.set(0.08, 0, -waddle * 0.6);

    const stride = moveSpeed > 0.1 ? 0.16 : 0;
    const liftL = Math.max(0, Math.sin(this.walkPhase)) * (moveSpeed > 0.1 ? 0.085 : 0);
    const liftR = Math.max(0, -Math.sin(this.walkPhase)) * (moveSpeed > 0.1 ? 0.085 : 0);

    const footL = new THREE.Vector3(-0.13, 0.04 + liftL, -Math.cos(this.walkPhase) * stride);
    const footR = new THREE.Vector3(0.13, 0.04 + liftR, Math.cos(this.walkPhase) * stride);

    this._updateLegIK(this.leftLeg, new THREE.Vector3(-0.13, hipY - 0.02, 0), footL, 0);
    this._updateLegIK(this.rightLeg, new THREE.Vector3(0.13, hipY - 0.02, 0), footR, 0);

    const flap = Math.sin(this.walkPhase * 1.4);
    this._updateWingIK(this.leftWing, null, wingsOut, flap);
    this._updateWingIK(this.rightWing, null, wingsOut, -flap);

    this._updateSharedExpressiveMotion(dt, moveSpeed * 1.8, 0, Math.sin(this.walkPhase * 0.5) * 0.15, 0.02);
  }

  updateDriving(dt, supercar, speedMps, steerInput, nitroActive, autopilotActive, isDriverPOV) {
    this.setFirstPersonView(isDriverPOV);

    const seatPos = new THREE.Vector3();
    const seatQuat = new THREE.Quaternion();
    supercar.getDriverSeatTransform(seatPos, seatQuat);

    this.root.position.copy(seatPos);
    this.root.quaternion.copy(seatQuat);

    const gLean = steerInput * Math.min(1, speedMps / 45) * 0.10;
    this.bodyPivot.position.set(0, 0.02, 0.02);
    this.bodyPivot.rotation.set(nitroActive ? 0.12 : 0.04, 0, gLean);
    this.neckBase.rotation.set(-0.04, 0, -gLean * 0.7);

    const gasPress = nitroActive ? -0.05 : 0;
    this._updateLegIK(
      this.leftLeg,
      new THREE.Vector3(-0.12, 0.04, -0.02),
      new THREE.Vector3(-0.13, -0.14, -0.40),
      -0.35
    );
    this._updateLegIK(
      this.rightLeg,
      new THREE.Vector3(0.12, 0.04, -0.02),
      new THREE.Vector3(0.11, -0.15 + gasPress, -0.43),
      -0.42
    );

    const leftWheelW = new THREE.Vector3();
    const rightWheelW = new THREE.Vector3();
    supercar.getSteeringGripWorldPositions(leftWheelW, rightWheelW);
    this.bodyPivot.updateMatrixWorld(true);
    const leftWheelB = this.bodyPivot.worldToLocal(leftWheelW);
    const rightWheelB = this.bodyPivot.worldToLocal(rightWheelW);

    this._updateWingIK(this.leftWing, leftWheelB, 0, 0);
    this._updateWingIK(this.rightWing, rightWheelB, 0, 0);

    const t = performance.now() * 0.001;
    const autoGlance = autopilotActive ? Math.sin(t * 0.7) * 0.22 : 0;
    const lookYaw = -steerInput * 0.34 + autoGlance;
    const lookPitch = nitroActive ? -0.04 : 0.02;

    this._updateSharedExpressiveMotion(dt, speedMps * 0.24, nitroActive ? 0.85 : 0, lookYaw, lookPitch);
  }
}
