import * as THREE from 'three';

export const BIKE_ACTIONS = {
  cruise: { id: 'cruise', label: '巡航骑行', targetKmh: 38 },
  sprint: { id: 'sprint', label: '涡轮冲刺', targetKmh: 76 },
  wheelie: { id: 'wheelie', label: '单轮翘头', targetKmh: 46 },
  nohands: { id: 'nohands', label: '展翅无手', targetKmh: 42 },
  jump: { id: 'jump', label: '空中飞跃', targetKmh: 50 },
  drift: { id: 'drift', label: '极速甩尾', targetKmh: 44 },
  stoppie: { id: 'stoppie', label: '前轮倒立', targetKmh: 18 }
};

function createCarbonTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181b20';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#282d36';
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      if (((x + y) / 8) % 2 === 0) {
        ctx.fillRect(x, y, 4, 4);
        ctx.fillRect(x + 4, y + 4, 4, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

export class Bicycle {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'StuntBicycle';

    this.wheelR = 0.37;
    this.wheelBase = 1.18;
    this.crankLen = 0.175;
    this.crankAngle = 0;
    this.wheelAngle = 0;
    this.steerAngle = 0;

    // Action & physics state
    this.action = 'cruise';
    this.speedMultiplier = 1.0;
    this.speedMps = 10.5;
    this.laneX = 1.8;
    this.targetLaneX = 1.8;
    this.parked = false;

    // Stunt kinematics
    this.wheelieAngle = 0;
    this.stoppieAngle = 0;
    this.jumpY = 0;
    this.jumpVy = 0;
    this.airborne = false;
    this.airFlipRoll = 0;
    this.driftYaw = 0;
    this.driftLean = 0;
    this.actionTimer = 0;
    this.sparkTimer = 0;

    this._buildModel();
  }

  _buildModel() {
    const carbonTex = createCarbonTexture();

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xe62c29,
      roughness: 0.2,
      metalness: 0.85
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      map: carbonTex,
      roughness: 0.35,
      metalness: 0.4
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.15,
      metalness: 0.96
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: 0x16181c,
      roughness: 0.82,
      metalness: 0.05
    });
    const accentGold = new THREE.MeshStandardMaterial({
      color: 0xffb838,
      roughness: 0.25,
      metalness: 0.9
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x1e1d20,
      roughness: 0.65,
      metalness: 0.08
    });

    // Nested stunt pivots so wheelie rotates cleanly around rear axle and stoppie around front axle!
    this.tiltGroup = new THREE.Group();
    this.root.add(this.tiltGroup);

    this.rearPivot = new THREE.Group();
    this.rearPivot.position.set(0, this.wheelR, this.wheelBase * 0.5);
    this.tiltGroup.add(this.rearPivot);

    this.frontPivot = new THREE.Group();
    this.frontPivot.position.set(0, 0, -this.wheelBase);
    this.rearPivot.add(this.frontPivot);

    // Frame origin restored back to (0, 0, 0) ground center between axles
    this.frameGroup = new THREE.Group();
    this.frameGroup.position.set(0, -this.wheelR, this.wheelBase * 0.5);
    this.frontPivot.add(this.frameGroup);

    // Helper for cylindrical frame tubes between 3D points
    const addTube = (p1, p2, r, mat, parent = this.frameGroup) => {
      const v1 = new THREE.Vector3(...p1);
      const v2 = new THREE.Vector3(...p2);
      const len = v1.distanceTo(v2);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), mat);
      mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        v2.clone().sub(v1).normalize()
      );
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };

    const bb = [0, 0.34, 0.08];
    const seatCluster = [0, 0.80, 0.22];
    const headTop = [0, 0.84, -0.40];
    const headBot = [0, 0.66, -0.45];
    const rearAxleL = [-0.06, this.wheelR, 0.59];
    const rearAxleR = [0.06, this.wheelR, 0.59];

    // Main diamond aero frame
    addTube(bb, seatCluster, 0.024, frameMat);
    addTube(seatCluster, headTop, 0.022, frameMat);
    addTube(bb, headBot, 0.027, frameMat);
    addTube(headBot, headTop, 0.026, carbonMat);
    // Rear triangle stays
    addTube(seatCluster, rearAxleL, 0.015, carbonMat);
    addTube(seatCluster, rearAxleR, 0.015, carbonMat);
    addTube([-0.04, 0.34, 0.08], rearAxleL, 0.016, frameMat);
    addTube([0.04, 0.34, 0.08], rearAxleR, 0.016, frameMat);

    // Seatpost & racing saddle
    addTube(seatCluster, [0, 0.92, 0.25], 0.016, carbonMat);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.29), leatherMat);
    saddle.position.set(0, 0.94, 0.25);
    saddle.castShadow = true;
    this.frameGroup.add(saddle);

    this.saddleAnchor = new THREE.Object3D();
    this.saddleAnchor.position.set(0, 0.96, 0.25);
    this.frameGroup.add(this.saddleAnchor);

    // Rear wheel
    this.rearWheel = this._createWheel(tireMat, chromeMat, accentGold);
    this.rearWheel.position.set(0, this.wheelR, 0.59);
    this.frameGroup.add(this.rearWheel);

    // Steerable front fork + handlebar assembly
    this.forkPivot = new THREE.Group();
    this.forkPivot.position.set(0, 0.75, -0.425);
    this.frameGroup.add(this.forkPivot);

    addTube([-0.055, -0.38, -0.165], [0, -0.06, -0.02], 0.017, carbonMat, this.forkPivot);
    addTube([0.055, -0.38, -0.165], [0, -0.06, -0.02], 0.017, carbonMat, this.forkPivot);
    addTube([0, 0.07, 0.02], [0, 0.24, -0.02], 0.019, chromeMat, this.forkPivot);

    // Aero riser handlebar
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.58, 12), carbonMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, 0.25, -0.04);
    bar.castShadow = true;
    this.forkPivot.add(bar);

    // Grips, brake levers & brass bell
    [-0.25, 0.25].forEach((gx) => {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.13, 10), leatherMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(gx, 0.25, -0.04);
      this.forkPivot.add(grip);
    });
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), accentGold);
    bell.position.set(0.14, 0.28, -0.04);
    this.forkPivot.add(bell);

    // Anchor nodes for pelican wing grips
    this.leftGripAnchor = new THREE.Object3D();
    this.leftGripAnchor.position.set(-0.26, 0.26, -0.04);
    this.rightGripAnchor = new THREE.Object3D();
    this.rightGripAnchor.position.set(0.26, 0.26, -0.04);
    this.forkPivot.add(this.leftGripAnchor, this.rightGripAnchor);

    // High-power LED headlight + light cone
    const hlHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.08, 12), carbonMat);
    hlHousing.rotation.x = Math.PI / 2;
    hlHousing.position.set(0, 0.23, -0.10);
    this.forkPivot.add(hlHousing);
    const hlLens = new THREE.Mesh(
      new THREE.CircleGeometry(0.032, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff6d8 })
    );
    hlLens.rotation.y = Math.PI;
    hlLens.position.set(0, 0.23, -0.142);
    this.forkPivot.add(hlLens);

    this.headlightSpot = new THREE.SpotLight(0xffe8ba, 4.5, 28, Math.PI * 0.24, 0.55, 1.4);
    this.headlightSpot.position.set(0, 0.23, -0.15);
    this.headlightSpot.target.position.set(0, -0.75, -10);
    this.forkPivot.add(this.headlightSpot, this.headlightSpot.target);

    // Front wheel attached to fork so steering visibly turns the wheel!
    this.frontWheel = this._createWheel(tireMat, chromeMat, accentGold);
    this.frontWheel.position.set(0, -0.38, -0.165);
    this.forkPivot.add(this.frontWheel);

    // Crankset, chainring & rotating pedals
    this.crankPivot = new THREE.Group();
    this.crankPivot.position.set(0, 0.34, 0.08);
    this.frameGroup.add(this.crankPivot);

    const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.014, 18), accentGold);
    chainring.rotation.z = Math.PI / 2;
    chainring.position.set(0.065, 0, 0);
    this.crankPivot.add(chainring);

    // Left & right crank arms + pedal anchors (180 degrees apart)
    const armGeo = new THREE.BoxGeometry(0.016, this.crankLen, 0.026);
    const leftArm = new THREE.Mesh(armGeo, chromeMat);
    leftArm.position.set(-0.09, this.crankLen * 0.5, 0);
    const rightArm = new THREE.Mesh(armGeo, chromeMat);
    rightArm.position.set(0.09, -this.crankLen * 0.5, 0);
    this.crankPivot.add(leftArm, rightArm);

    this.leftPedalAnchor = new THREE.Group();
    this.leftPedalAnchor.position.set(-0.155, this.crankLen, 0);
    this.rightPedalAnchor = new THREE.Group();
    this.rightPedalAnchor.position.set(0.155, -this.crankLen, 0);

    const pedalGeo = new THREE.BoxGeometry(0.11, 0.022, 0.085);
    this.leftPedalMesh = new THREE.Mesh(pedalGeo, carbonMat);
    this.rightPedalMesh = new THREE.Mesh(pedalGeo, carbonMat);
    this.leftPedalAnchor.add(this.leftPedalMesh);
    this.rightPedalAnchor.add(this.rightPedalMesh);
    this.crankPivot.add(this.leftPedalAnchor, this.rightPedalAnchor);

    // Twin Hollywood Nitro Booster Canisters mounted behind saddle!
    this.nitroNozzles = [];
    this.nitroFlameMeshes = [];
    const nitroMat = new THREE.MeshStandardMaterial({
      color: 0x1680ff,
      roughness: 0.22,
      metalness: 0.82
    });
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x45dcff,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    [-0.10, 0.10].forEach((nx) => {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.28, 12), nitroMat);
      tank.rotation.x = Math.PI * 0.44;
      tank.position.set(nx, 0.72, 0.46);
      tank.castShadow = true;
      this.frameGroup.add(tank);

      const nozzle = new THREE.Object3D();
      nozzle.position.set(nx, 0.69, 0.62);
      this.frameGroup.add(nozzle);
      this.nitroNozzles.push(nozzle);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.52, 10), flameMat);
      cone.rotation.x = Math.PI * 0.5;
      cone.position.set(0, 0, 0.26);
      cone.visible = false;
      nozzle.add(cone);
      this.nitroFlameMeshes.push(cone);
    });

    // Glowing red LED tail strip
    const tailLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.028, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xff1e2d })
    );
    tailLight.position.set(0, 0.85, 0.35);
    this.frameGroup.add(tailLight);
  }

  _createWheel(tireMat, chromeMat, accentGold) {
    const g = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(this.wheelR - 0.032, 0.034, 12, 32), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    g.add(tire);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(this.wheelR - 0.068, 0.014, 8, 28), accentGold);
    rim.rotation.y = Math.PI / 2;
    g.add(rim);

    // Hub & brake disc
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.09, 12), chromeMat);
    hub.rotation.z = Math.PI / 2;
    g.add(hub);

    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.008, 16), chromeMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = -0.038;
    g.add(disc);

    // Metallic spokes
    const spokeGeo = new THREE.CylinderGeometry(0.0035, 0.0035, (this.wheelR - 0.07) * 2, 5);
    for (let i = 0; i < 8; i++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.x = (i / 8) * Math.PI;
      g.add(spoke);
    }
    return g;
  }

  setAction(actionId) {
    if (!BIKE_ACTIONS[actionId]) return;
    this.action = actionId;
    this.actionTimer = 0;
    if (actionId === 'jump' && !this.airborne) {
      this.jumpVy = 6.2;
      this.airborne = true;
      this.airFlipRoll = 0;
    }
  }

  setSpeedMultiplier(val) {
    this.speedMultiplier = THREE.MathUtils.clamp(val, 0.4, 2.0);
  }

  getSaddleTransform(posOut, quatOut) {
    this.root.updateMatrixWorld(true);
    this.saddleAnchor.getWorldPosition(posOut);
    this.saddleAnchor.getWorldQuaternion(quatOut);
  }

  getPedalWorldPositions(leftOut, rightOut) {
    this.root.updateMatrixWorld(true);
    this.leftPedalAnchor.getWorldPosition(leftOut);
    this.rightPedalAnchor.getWorldPosition(rightOut);
  }

  getHandlebarGripWorldPositions(leftOut, rightOut) {
    this.root.updateMatrixWorld(true);
    this.leftGripAnchor.getWorldPosition(leftOut);
    this.rightGripAnchor.getWorldPosition(rightOut);
  }

  update(dt, particles, roadSlope = 0, isRiding = true) {
    this.actionTimer += dt;
    const def = BIKE_ACTIONS[this.action] || BIKE_ACTIONS.cruise;

    const targetSpeedMps = this.parked ? 0 : (def.targetKmh / 3.6) * this.speedMultiplier;
    this.speedMps += (targetSpeedMps - this.speedMps) * Math.min(1, dt * (this.parked ? 3.5 : 2.6));

    // Wheel rotation synchronized to exact ground distance traveled
    const deltaAngle = (this.speedMps * dt) / this.wheelR;
    this.wheelAngle -= deltaAngle;
    this.rearWheel.rotation.x = this.wheelAngle;
    if (this.action !== 'wheelie') {
      this.frontWheel.rotation.x = this.wheelAngle;
    } else {
      // Front wheel spins slowly in the air during a wheelie
      this.frontWheel.rotation.x -= deltaAngle * 0.25;
    }

    // Pedaling cadence (stops during nohands coasting or stoppie or parked)
    const pedalRate = this.parked
      ? 0
      : (this.action === 'nohands' || this.action === 'stoppie' || this.action === 'drift')
        ? 0.2
        : (this.action === 'sprint' ? 1.55 : 1.0);
    this.crankAngle -= deltaAngle * 0.46 * pedalRate;
    this.crankPivot.rotation.x = this.crankAngle;
    // Keep pedals level relative to frame
    this.leftPedalMesh.rotation.x = -this.crankAngle;
    this.rightPedalMesh.rotation.x = -this.crankAngle;

    // Stunt kinematics
    let targetWheelie = 0;
    let targetStoppie = 0;
    let targetDriftYaw = 0;
    let targetLean = -roadSlope * 0.45;
    let targetSteer = -roadSlope * 0.35;

    if (!this.parked && isRiding) {
      if (this.action === 'wheelie') {
        targetWheelie = 0.68 + Math.sin(this.actionTimer * 3.8) * 0.045;
      } else if (this.action === 'stoppie') {
        targetStoppie = 0.56 + Math.sin(this.actionTimer * 4.5) * 0.04;
      } else if (this.action === 'drift') {
        const dir = Math.sin(this.actionTimer * 1.45) >= 0 ? 1 : -1;
        targetDriftYaw = dir * 0.48;
        targetLean = -dir * 0.36;
        targetSteer = -dir * 0.38;
        this.targetLaneX = 1.6 + dir * 2.1;
      } else if (this.action === 'sprint') {
        targetLean += Math.sin(this.crankAngle) * 0.07;
        this.targetLaneX = 0.0;
      } else if (this.action === 'jump') {
        // Periodic heroic bunny hops while jump action is active
        if (!this.airborne && this.actionTimer > 1.8) {
          this.jumpVy = 6.2;
          this.airborne = true;
          this.actionTimer = 0;
        }
      } else {
        this.targetLaneX = 2.0;
      }
    } else if (this.parked) {
      // Lean gently on kickstand when parked
      targetLean = -0.14;
      targetSteer = 0.32;
    }

    // Jump vertical physics
    if (this.airborne) {
      this.jumpVy -= 15.5 * dt;
      this.jumpY += this.jumpVy * dt;
      targetWheelie = Math.max(-0.22, Math.min(0.45, this.jumpVy * 0.075));
      this.airFlipRoll = Math.sin(Math.min(1, Math.max(0, this.jumpY / 1.4)) * Math.PI) * 0.34;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpVy = 0;
        this.airborne = false;
        this.airFlipRoll = 0;
        // Landing dust & sparks burst
        if (particles) {
          const p = this.root.position;
          for (let i = 0; i < 10; i++) {
            particles.emitSpark(new THREE.Vector3(p.x, 0.08, p.z + 0.5), new THREE.Vector3(0, 1.2, 2));
          }
          particles.emitSmoke(new THREE.Vector3(p.x, 0.12, p.z + 0.5), new THREE.Vector3(0, 0.4, 2), 0.78, 0.8);
        }
      }
    }

    this.wheelieAngle += (targetWheelie - this.wheelieAngle) * Math.min(1, dt * 6.5);
    this.stoppieAngle += (targetStoppie - this.stoppieAngle) * Math.min(1, dt * 7.0);
    this.driftYaw += (targetDriftYaw - this.driftYaw) * Math.min(1, dt * 5.0);
    this.driftLean += (targetLean - this.driftLean) * Math.min(1, dt * 5.5);
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 6.5);

    if (!this.parked && isRiding) {
      this.laneX += (this.targetLaneX - this.laneX) * Math.min(1, dt * 2.4);
    }

    this.rearPivot.rotation.x = this.wheelieAngle;
    this.frontPivot.rotation.x = -this.stoppieAngle;
    this.forkPivot.rotation.y = this.steerAngle;
    this.tiltGroup.rotation.set(0, this.driftYaw, this.driftLean + this.airFlipRoll);
    this.tiltGroup.position.y = this.jumpY;

    // Nitro flames & drift sparks / smoke VFX
    const nitroOn = !this.parked && isRiding && this.action === 'sprint';
    for (let i = 0; i < this.nitroFlameMeshes.length; i++) {
      const cone = this.nitroFlameMeshes[i];
      cone.visible = nitroOn;
      if (nitroOn) {
        const flicker = 0.85 + Math.random() * 0.6;
        cone.scale.set(1, flicker, 1);
        if (particles && Math.random() < 0.85) {
          const wp = new THREE.Vector3();
          this.nitroNozzles[i].getWorldPosition(wp);
          particles.emitFlame(wp, new THREE.Vector3(0, 0.1, 6.5), Math.random() > 0.25);
        }
      }
    }

    if (!this.parked && isRiding && this.action === 'drift' && particles) {
      this.sparkTimer += dt;
      if (this.sparkTimer > 0.025) {
        this.sparkTimer = 0;
        const rearPos = new THREE.Vector3();
        this.rearWheel.getWorldPosition(rearPos);
        rearPos.y = 0.06;
        particles.emitSmoke(rearPos, new THREE.Vector3(-Math.sign(this.driftYaw) * 1.5, 0.6, 2), 0.9, 0.72);
        particles.emitSpark(rearPos, new THREE.Vector3(-Math.sign(this.driftYaw) * 2.5, 1.5, 3));
      }
    }
  }
}
