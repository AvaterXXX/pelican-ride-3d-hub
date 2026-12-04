import * as THREE from 'three';

function createDashCanvas() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx: c.getContext('2d'), tex };
}

function createRadarCanvas() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas: c, ctx: c.getContext('2d'), tex };
}

function createSoftBeamTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, 'rgba(255,244,210,0.0)');
  g.addColorStop(0.18, 'rgba(255,244,210,0.35)');
  g.addColorStop(0.62, 'rgba(255,240,200,0.12)');
  g.addColorStop(1.0, 'rgba(255,235,190,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class Supercar {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'HollywoodGT';

    this.wheelR = 0.36;
    this.wheelAngle = 0;
    this.steerAngle = 0;
    this.steerInput = 0; // -1 left, +1 right

    // Door & aero animation states
    this.leftDoorOpen = 0; // 0 closed, 1 fully raised gullwing
    this.rightDoorOpen = 0;
    this.targetLeftDoor = 0;
    this.targetRightDoor = 0;
    this.highBeams = true;

    // Driving physics state
    this.speedMps = 0;
    this.maxSpeedMps = 62; // ~223 km/h normal, ~295 km/h with nitro
    this.laneX = 4.6;
    this.lateralVel = 0;
    this.yawOffset = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.gear = 1;
    this.rpmNorm = 0.15;

    // Autopilot vs Manual control
    this.autopilot = true;
    this.autoTargetLaneIdx = 1;
    this.autoLaneCooldown = 0;
    this.turnSignal = 0; // -1 left, 0 off, +1 right

    // Manual inputs
    this.controls = {
      throttle: false,
      brake: false,
      left: false,
      right: false,
      drift: false,
      nitro: false
    };
    this.nitroEnergy = 100;
    this.nitroActive = false;
    this.isDrifting = false;
    this.engineRunning = false;
    this.hazardLights = false;
    this.dashUpdateAccum = 0;

    this._buildModel();
  }

  _buildModel() {
    // Sleek liquid-titanium Hollywood supercar paint + carbon fiber aero
    this.paintMat = new THREE.MeshStandardMaterial({
      color: 0xd4dce6,
      roughness: 0.14,
      metalness: 0.88,
      envMapIntensity: 1.7
    });
    this.stripeMat = new THREE.MeshStandardMaterial({
      color: 0xd9252e,
      roughness: 0.22,
      metalness: 0.65
    });
    this.carbonMat = new THREE.MeshStandardMaterial({
      color: 0x181b21,
      roughness: 0.42,
      metalness: 0.35
    });
    this.leatherMat = new THREE.MeshStandardMaterial({
      color: 0x1c191d,
      roughness: 0.68,
      metalness: 0.08
    });
    this.stitchRedMat = new THREE.MeshStandardMaterial({
      color: 0xcc202c,
      roughness: 0.55
    });
    this.glassMat = new THREE.MeshStandardMaterial({
      color: 0x8fb2d4,
      roughness: 0.08,
      metalness: 0.75,
      transparent: true,
      opacity: 0.24,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide
    });
    this.chromeMat = new THREE.MeshStandardMaterial({
      color: 0xf0f4f8,
      roughness: 0.12,
      metalness: 0.96
    });
    this.ambientLedMat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
    this.tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff1e2d });
    this.headLightMat = new THREE.MeshBasicMaterial({ color: 0xfff8e6 });
    this.leftSignalMat = new THREE.MeshBasicMaterial({ color: 0x332000 });
    this.rightSignalMat = new THREE.MeshBasicMaterial({ color: 0x332000 });

    // Suspension-sprung chassis group
    this.chassis = new THREE.Group();
    this.root.add(this.chassis);

    // 1. Floorpan & Carbon Front Splitter + Rear Diffuser (keeps cockpit interior hollow!)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.12, 4.46), this.carbonMat);
    floor.position.set(0, 0.24, 0);
    floor.castShadow = true;
    this.chassis.add(floor);

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 0.55), this.carbonMat);
    splitter.position.set(0, 0.22, -2.14);
    this.chassis.add(splitter);

    // 2. Sculpted Front Hood & Nose Cone (front = -Z)
    const frontNose = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.38, 1.48), this.paintMat);
    frontNose.position.set(0, 0.50, -1.56);
    frontNose.rotation.x = 0.08;
    frontNose.castShadow = true;
    this.chassis.add(frontNose);

    // Racing stripe on hood
    const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 1.46), this.stripeMat);
    hoodStripe.position.set(0, 0.695, -1.56);
    hoodStripe.rotation.x = 0.08;
    this.chassis.add(hoodStripe);

    // Front fenders / wheel arches
    [-0.92, 0.92].forEach((fx) => {
      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 1.55), this.paintMat);
      fender.position.set(fx, 0.56, -1.45);
      fender.castShadow = true;
      this.chassis.add(fender);

      // Rear wide-body haunches
      const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 1.65), this.paintMat);
      haunch.position.set(fx, 0.66, 1.42);
      haunch.castShadow = true;
      this.chassis.add(haunch);

      // Low side rockers / skirts
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 1.72), this.carbonMat);
      skirt.position.set(fx * 1.03, 0.30, 0.0);
      this.chassis.add(skirt);
    });

    // 3. Rear Engine Deck, Louvers & Fastback Tail
    const rearDeck = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.54, 1.46), this.paintMat);
    rearDeck.position.set(0, 0.68, 1.54);
    rearDeck.castShadow = true;
    this.chassis.add(rearDeck);

    const rearStripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.02, 1.38), this.stripeMat);
    rearStripe.position.set(0, 0.96, 1.54);
    this.chassis.add(rearStripe);

    // Rear deck cooling vents
    for (let i = 0; i < 4; i++) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.12), this.carbonMat);
      louver.position.set(0, 0.965, 1.15 + i * 0.22);
      this.chassis.add(louver);
    }

    // Active Aero Rear Wing Spoiler
    this.wingPivot = new THREE.Group();
    this.wingPivot.position.set(0, 0.96, 2.08);
    this.chassis.add(this.wingPivot);

    [-0.58, 0.58].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.24), this.carbonMat);
      strut.position.set(sx, 0.14, 0.04);
      this.wingPivot.add(strut);
    });
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.055, 0.34), this.carbonMat);
    wingBlade.position.set(0, 0.28, 0.08);
    wingBlade.castShadow = true;
    this.wingPivot.add(wingBlade);
    [-1.03, 1.03].forEach((ex) => {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.20, 0.40), this.stripeMat);
      endplate.position.set(ex, 0.27, 0.08);
      this.wingPivot.add(endplate);
    });

    // 4. Open Hollow Greenhouse Frame with Panoramic Glass Sunroof (generous 1.44m headroom for Pelican!)
    const roofFrameFront = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.055, 0.20), this.paintMat);
    roofFrameFront.position.set(0, 1.44, -0.36);
    const roofFrameRear = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.055, 0.28), this.paintMat);
    roofFrameRear.position.set(0, 1.44, 0.68);
    [-0.56, 0.56].forEach((rx) => {
      const roofRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 1.24), this.paintMat);
      roofRail.position.set(rx, 1.44, 0.16);
      this.chassis.add(roofRail);
    });
    const sunroofGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.86), this.glassMat);
    sunroofGlass.rotation.x = -Math.PI / 2;
    sunroofGlass.position.set(0, 1.44, 0.14);
    this.chassis.add(roofFrameFront, roofFrameRear, sunroofGlass);

    // Front A-pillars & Rear C-pillars
    const addPillar = (p1, p2, r = 0.034) => {
      const v1 = new THREE.Vector3(...p1);
      const v2 = new THREE.Vector3(...p2);
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(r, r, v1.distanceTo(v2), 8),
        this.carbonMat
      );
      mesh.position.copy(v1).add(v2).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        v2.clone().sub(v1).normalize()
      );
      this.chassis.add(mesh);
    };
    addPillar([-0.82, 0.72, -0.98], [-0.57, 1.42, -0.42], 0.032);
    addPillar([0.82, 0.72, -0.98], [0.57, 1.42, -0.42], 0.032);
    addPillar([-0.84, 0.88, 1.32], [-0.57, 1.42, 0.76], 0.044);
    addPillar([0.84, 0.88, 1.32], [0.57, 1.42, 0.76], 0.044);

    // Sloped transparent windshield
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.96), this.glassMat);
    windshield.position.set(0, 1.07, -0.70);
    windshield.rotation.x = -0.68;
    this.chassis.add(windshield);

    // Rear bulkhead window
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 0.76), this.glassMat);
    rearGlass.position.set(0, 1.15, 1.04);
    rearGlass.rotation.x = 0.84;
    this.chassis.add(rearGlass);

    // 5. Articulated Gullwing Doors (Left = Driver side, Right = Passenger side)
    this.leftDoorPivot = this._createGullwingDoor(-1);
    this.rightDoorPivot = this._createGullwingDoor(1);
    this.chassis.add(this.leftDoorPivot, this.rightDoorPivot);

    // 6. Lighting: Cyber-Laser Headlights, Soft Volumetric Beams, Full-Width Tail Light Bar, Signals
    const beamTex = createSoftBeamTexture();
    this.beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      color: 0xfff0cc,
      transparent: true,
      opacity: 0.04,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    [-0.70, 0.70].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.08), this.headLightMat);
      hl.position.set(lx, 0.56, -2.31);
      this.chassis.add(hl);

      const beamCone = new THREE.Mesh(
        new THREE.ConeGeometry(1.35, 14, 16, 1, true),
        this.beamMat
      );
      beamCone.rotation.x = -Math.PI / 2 - 0.04;
      beamCone.position.set(lx, 0.44, -9.2);
      this.chassis.add(beamCone);
      if (!this.headlightBeams) this.headlightBeams = [];
      this.headlightBeams.push(beamCone);
    });

    // Real dynamic headlight SpotLight illuminating road ahead
    this.headlightSpot = new THREE.SpotLight(0xfff1d6, 10, 80, Math.PI * 0.27, 0.5, 1.25);
    this.headlightSpot.position.set(0, 0.64, -2.25);
    this.headlightSpot.target.position.set(0, -1.2, -28);
    this.chassis.add(this.headlightSpot, this.headlightSpot.target);

    // Signature Hollywood full-width glowing taillight bar
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.11, 0.08), this.tailLightMat);
    tailBar.position.set(0, 0.74, 2.28);
    this.chassis.add(tailBar);

    // Amber turn signals (front & rear)
    const lsFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.09), this.leftSignalMat);
    lsFront.position.set(-0.92, 0.50, -2.28);
    const lsRear = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.09), this.leftSignalMat);
    lsRear.position.set(-0.84, 0.64, 2.28);
    const rsFront = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.09), this.rightSignalMat);
    rsFront.position.set(0.92, 0.50, -2.28);
    const rsRear = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.09), this.rightSignalMat);
    rsRear.position.set(0.84, 0.64, 2.28);
    this.chassis.add(lsFront, lsRear, rsFront, rsRear);

    // Quad Exhaust Pipes + Nitro Jet Cones
    this.exhaustNozzles = [];
    this.exhaustFlames = [];
    const flameMat = new THREE.MeshBasicMaterial({
      color: 0x3ae2ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    [-0.58, -0.40, 0.40, 0.58].forEach((ex) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.068, 0.24, 12), this.chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(ex, 0.34, 2.28);
      this.chassis.add(pipe);

      const nozzle = new THREE.Object3D();
      nozzle.position.set(ex, 0.34, 2.40);
      this.chassis.add(nozzle);
      this.exhaustNozzles.push(nozzle);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.95, 10), flameMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(0, 0, 0.46);
      flame.visible = false;
      nozzle.add(flame);
      this.exhaustFlames.push(flame);
    });

    // Subtle underglow strip
    const underglow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 3.2),
      new THREE.MeshBasicMaterial({
        color: 0x38e8ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      })
    );
    underglow.rotation.x = -Math.PI / 2;
    underglow.position.set(0, 0.04, 0);
    this.underglowMat = underglow.material;
    this.chassis.add(underglow);

    // 7. Detailed Cockpit Interior (built specifically for Driver POV & Co-Pilot Dash Cam!)
    this._buildCockpitInterior();

    // 8. 4 Performance Wheels with Steerable Front Knuckles & Red Brake Calipers
    this._buildWheels();
  }

  _createGullwingDoor(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.56, 1.42, 0.08);

    // Lower solid door panel (offset outward from roof hinge)
    const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 1.48), this.paintMat);
    lowerPanel.position.set(side * 0.42, -0.84, 0);
    lowerPanel.castShadow = true;
    pivot.add(lowerPanel);

    // Interior leather door trim + ambient LED strip
    const innerTrim = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 1.32), this.leatherMat);
    innerTrim.position.set(side * 0.36, -0.82, 0);
    pivot.add(innerTrim);

    const doorLed = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.018, 1.18), this.ambientLedMat);
    doorLed.position.set(side * 0.335, -0.70, 0);
    pivot.add(doorLed);

    // Upper window frame & glass
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 1.18), this.carbonMat);
    topBar.position.set(side * 0.04, -0.02, 0.04);
    pivot.add(topBar);

    const sideWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.58), this.glassMat);
    sideWindow.position.set(side * 0.24, -0.32, 0.02);
    sideWindow.rotation.y = Math.PI / 2;
    sideWindow.rotation.x = side * -0.38;
    pivot.add(sideWindow);

    // Sleek wing mirror mounted on door front
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.06), this.carbonMat);
    mirrorArm.position.set(side * 0.54, -0.62, -0.62);
    const mirrorCap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.11), this.paintMat);
    mirrorCap.position.set(side * 0.65, -0.60, -0.62);
    pivot.add(mirrorArm, mirrorCap);

    return pivot;
  }

  _buildCockpitInterior() {
    // Dashboard main cowl
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.28, 0.58), this.leatherMat);
    dash.position.set(0, 0.66, -0.82);
    this.chassis.add(dash);

    // Ambient LED dash accent strip
    const dashLed = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.014, 0.015), this.ambientLedMat);
    dashLed.position.set(0, 0.72, -0.525);
    this.chassis.add(dashLed);

    // Center console tunnel + gear shifter
    const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.48), this.carbonMat);
    consoleBox.position.set(0, 0.42, -0.02);
    this.chassis.add(consoleBox);

    const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.16, 8), this.chromeMat);
    shifter.position.set(0, 0.62, -0.22);
    const shiftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), this.stripeMat);
    shiftKnob.position.set(0, 0.70, -0.22);
    this.chassis.add(shifter, shiftKnob);

    // Live Dynamic Digital Gauge Cluster directly in front of driver (x = -0.46)
    this.dashCanvas = createDashCanvas();
    const gaugeScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.22),
      new THREE.MeshBasicMaterial({ map: this.dashCanvas.tex })
    );
    gaugeScreen.position.set(-0.46, 0.85, -0.68);
    gaugeScreen.rotation.x = -0.22;
    this.chassis.add(gaugeScreen);

    // Sleek slim gauge hood visor (never blocks windshield view!)
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.024, 0.18), this.carbonMat);
    visor.position.set(-0.46, 0.96, -0.73);
    this.chassis.add(visor);

    // Live Center Infotainment Coastal Radar Screen
    this.radarCanvas = createRadarCanvas();
    const radarScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.28, 0.25),
      new THREE.MeshBasicMaterial({ map: this.radarCanvas.tex })
    );
    radarScreen.position.set(0.02, 0.80, -0.58);
    radarScreen.rotation.y = -0.22;
    radarScreen.rotation.x = -0.18;
    this.chassis.add(radarScreen);

    // Interior Rearview Mirror hanging from top of windshield
    const rvmStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), this.carbonMat);
    rvmStem.position.set(0, 1.36, -0.44);
    const rvmHousing = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.065, 0.03), this.carbonMat);
    rvmHousing.position.set(0, 1.30, -0.44);
    const rvmGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.052),
      new THREE.MeshStandardMaterial({ color: 0xaad0ee, roughness: 0.05, metalness: 0.98 })
    );
    rvmGlass.position.set(0, 1.30, -0.422);
    this.chassis.add(rvmStem, rvmHousing, rvmGlass);

    // Articulated Sport Steering Wheel (Driver side x = -0.46)
    this.steeringColumn = new THREE.Group();
    this.steeringColumn.position.set(-0.46, 0.72, -0.42);
    this.steeringColumn.rotation.x = -0.24;
    this.chassis.add(this.steeringColumn);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.24, 10), this.carbonMat);
    shaft.rotation.x = Math.PI / 2;
    shaft.position.set(0, 0, -0.12);
    this.steeringColumn.add(shaft);

    this.steeringWheel = new THREE.Group();
    this.steeringColumn.add(this.steeringWheel);

    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.021, 12, 28), this.leatherMat);
    this.steeringWheel.add(wheelRim);

    // Iconic red top-center racing marker on wheel rim
    const topMark = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.048, 0.048), this.stripeMat);
    topMark.position.set(0, 0.175, 0);
    this.steeringWheel.add(topMark);

    // Center hub + 3 carbon spokes
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 16), this.carbonMat);
    hub.rotation.x = Math.PI / 2;
    this.steeringWheel.add(hub);

    const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.024, 14), this.ambientLedMat);
    emblem.position.z = 0.02;
    this.steeringWheel.add(emblem);

    [0, -Math.PI / 2, Math.PI / 2].forEach((ang, idx) => {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.14, 0.016), this.chromeMat);
      if (idx === 0) {
        sp.position.set(0, -0.09, 0);
      } else {
        sp.rotation.z = Math.PI / 2;
        sp.position.set(idx === 1 ? -0.09 : 0.09, -0.01, 0);
      }
      this.steeringWheel.add(sp);
    });

    // Anchors on wheel 9 o'clock and 3 o'clock so pelican wings dynamically turn the wheel!
    this.leftWheelGrip = new THREE.Object3D();
    this.leftWheelGrip.position.set(-0.175, 0.02, 0.02);
    this.rightWheelGrip = new THREE.Object3D();
    this.rightWheelGrip.position.set(0.175, 0.02, 0.02);
    this.steeringWheel.add(this.leftWheelGrip, this.rightWheelGrip);

    // Twin Racing Bucket Seats (Driver at -0.46, Passenger at +0.46)
    [-0.46, 0.46].forEach((sx) => {
      const seat = new THREE.Group();
      seat.position.set(sx, 0.34, 0.16);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.50), this.leatherMat);
      cushion.position.set(0, 0.04, 0);
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.64, 0.11), this.leatherMat);
      backrest.position.set(0, 0.38, 0.24);
      backrest.rotation.x = 0.18;
      const redStripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.12), this.stitchRedMat);
      redStripe.position.set(0, 0.38, 0.235);
      redStripe.rotation.x = 0.18;
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.10), this.leatherMat);
      headrest.position.set(0, 0.76, 0.30);
      seat.add(cushion, backrest, redStripe, headrest);
      this.chassis.add(seat);
    });

    // Anchor transforms for Pelican driver & interior cameras (plenty of headroom under 1.44m glass roof!)
    this.driverSeatAnchor = new THREE.Object3D();
    this.driverSeatAnchor.position.set(-0.46, 0.35, 0.17);
    this.chassis.add(this.driverSeatAnchor);

    // Driver 1st-person POV camera anchor (clear view of full digital cluster, wheel, wings & horizon!)
    this.driverPovAnchor = new THREE.Object3D();
    this.driverPovAnchor.position.set(-0.46, 1.15, 0.06);
    this.chassis.add(this.driverPovAnchor);

    // Co-pilot / Dashboard interior camera anchor (Hollywood close-up framing Pelican's sunglasses, beak & steering!)
    this.cabinCopilotAnchor = new THREE.Object3D();
    this.cabinCopilotAnchor.position.set(0.56, 1.08, -0.52);
    this.chassis.add(this.cabinCopilotAnchor);
  }

  _buildWheels() {
    this.wheels = [];
    this.frontSteerPivots = [];
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.78 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ef, roughness: 0.18, metalness: 0.94 });
    const caliperMat = new THREE.MeshStandardMaterial({ color: 0xe62429, roughness: 0.3, metalness: 0.5 });

    const wheelCoords = [
      { x: -0.96, z: -1.38, front: true },
      { x: 0.96, z: -1.38, front: true },
      { x: -0.98, z: 1.38, front: false },
      { x: 0.98, z: 1.38, front: false }
    ];

    wheelCoords.forEach(({ x, z, front }) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(x, this.wheelR, z);
      this.root.add(steerPivot);
      if (front) this.frontSteerPivots.push(steerPivot);

      // Fixed red brake caliper inside wheel
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.14), caliperMat);
      caliper.position.set(x > 0 ? -0.04 : 0.04, 0.04, 0.12);
      steerPivot.add(caliper);

      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      const tire = new THREE.Mesh(new THREE.CylinderGeometry(this.wheelR, this.wheelR, 0.28, 24), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      spinGroup.add(tire);

      const rimDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.29, 18), rimMat);
      rimDrum.rotation.z = Math.PI / 2;
      spinGroup.add(rimDrum);

      // 5 twin sport spokes
      for (let i = 0; i < 5; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.44, 0.042), this.carbonMat);
        sp.rotation.x = (i / 5) * Math.PI;
        spinGroup.add(sp);
      }
      this.wheels.push(spinGroup);
    });
  }

  getDriverSeatTransform(posOut, quatOut) {
    this.root.updateMatrixWorld(true);
    this.driverSeatAnchor.getWorldPosition(posOut);
    this.driverSeatAnchor.getWorldQuaternion(quatOut);
  }

  getSteeringGripWorldPositions(leftOut, rightOut) {
    this.root.updateMatrixWorld(true);
    this.leftWheelGrip.getWorldPosition(leftOut);
    this.rightWheelGrip.getWorldPosition(rightOut);
  }

  getDoorEntryWorldPosition(out) {
    this.root.updateMatrixWorld(true);
    out.set(-1.52, 0, 0.10);
    this.root.localToWorld(out);
    return out;
  }

  setDoors(left, right) {
    this.targetLeftDoor = left ? 1 : 0;
    this.targetRightDoor = right ? 1 : 0;
  }

  setHighBeams(on) {
    this.highBeams = on;
    this.headlightSpot.visible = on;
    if (this.headlightBeams) {
      this.headlightBeams.forEach((b) => (b.visible = on));
    }
  }

  setAtmosphereStyle(preset) {
    const isNeon = preset.name === '午夜霓虹';
    const accent = isNeon ? 0x3ef0ff : 0xff9f38;
    this.ambientLedMat.color.setHex(accent);
    this.underglowMat.color.setHex(isNeon ? 0xff3b9a : 0xff9933);
    this.underglowMat.opacity = isNeon ? 0.34 : 0.14;
    this.headlightSpot.intensity = isNeon ? 18 : (preset.rain ? 14 : 7);
    if (this.beamMat) {
      this.beamMat.opacity = isNeon ? 0.14 : (preset.rain ? 0.11 : 0.032);
    }
  }

  _updateDashboardTextures(traffic, worldDist, roadSystem) {
    const kmh = Math.round(this.speedMps * 3.6);

    // 1. Digital Gauge Cluster
    const { ctx, tex } = this.dashCanvas;
    ctx.fillStyle = '#060a12';
    ctx.fillRect(0, 0, 512, 256);

    // Outer metallic frame glow
    ctx.strokeStyle = this.autopilot ? '#26f0d8' : '#ff6b35';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 240);

    // RPM Arc (left side)
    const cx = 148;
    const cy = 146;
    const r = 84;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.strokeStyle = '#1b2638';
    ctx.lineWidth = 18;
    ctx.stroke();

    const rpmSweep = Math.PI * 0.78 + this.rpmNorm * Math.PI * 1.44;
    const rpmGrad = ctx.createLinearGradient(60, 200, 230, 60);
    rpmGrad.addColorStop(0, '#22e3ff');
    rpmGrad.addColorStop(0.7, '#ffaa2b');
    rpmGrad.addColorStop(1, '#ff2a40');
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, rpmSweep);
    ctx.strokeStyle = rpmGrad;
    ctx.lineWidth = 18;
    ctx.stroke();

    // Big Speed Readout
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 62px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(kmh), cx, cy + 16);
    ctx.fillStyle = '#8fa9c4';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('KM/H', cx, cy + 44);

    // Gear Box & Driving Mode (right side)
    ctx.fillStyle = '#101b2b';
    ctx.fillRect(280, 32, 200, 64);
    ctx.fillStyle = this.autopilot ? '#28f5d6' : '#ff8a3d';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.autopilot ? 'AUTOPILOT ON' : 'MANUAL DRIVE', 380, 62);
    ctx.fillStyle = '#9bb2c9';
    ctx.font = '14px monospace';
    ctx.fillText(this.nitroActive ? '>>> NITRO BOOST <<<' : `GEAR  D${this.gear}`, 380, 86);

    // Nitro Bar
    ctx.fillStyle = '#8fa9c4';
    ctx.font = 'bold 15px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('NITRO PRESSURE', 284, 134);
    ctx.fillStyle = '#162133';
    ctx.fillRect(284, 146, 192, 22);
    ctx.fillStyle = this.nitroActive ? '#4cf2ff' : '#1ea0ff';
    ctx.fillRect(284, 146, 192 * (this.nitroEnergy / 100), 22);

    // Telemetry footer
    ctx.fillStyle = '#6d8aa6';
    ctx.font = '15px monospace';
    ctx.fillText(`PCH-1  ${(worldDist / 1000).toFixed(2)} KM`, 284, 212);

    tex.needsUpdate = true;

    // 2. Coastal Navigation Radar Screen
    const rctx = this.radarCanvas.ctx;
    rctx.fillStyle = '#07111e';
    rctx.fillRect(0, 0, 256, 256);

    // Subtle radar grid
    rctx.strokeStyle = 'rgba(56, 220, 255, 0.14)';
    rctx.lineWidth = 1;
    for (let i = 32; i < 256; i += 32) {
      rctx.beginPath();
      rctx.moveTo(i, 0); rctx.lineTo(i, 256); rctx.stroke();
      rctx.beginPath();
      rctx.moveTo(0, i); rctx.lineTo(256, i); rctx.stroke();
    }

    // Draw upcoming curved highway ribbon on radar
    if (roadSystem) {
      rctx.strokeStyle = '#1b506e';
      rctx.lineWidth = 34;
      rctx.beginPath();
      for (let step = 0; step <= 14; step++) {
        const d = step * 14 - 20;
        const bx = roadSystem.getBendX(worldDist, d);
        const px = 128 + bx * 2.2;
        const py = 200 - d * 1.15;
        if (step === 0) rctx.moveTo(px, py);
        else rctx.lineTo(px, py);
      }
      rctx.stroke();

      rctx.strokeStyle = '#3ef0ff';
      rctx.lineWidth = 2;
      rctx.stroke();

      // Plot nearby AI traffic cars as amber blips
      if (traffic) {
        rctx.fillStyle = '#ff9d3b';
        for (const car of traffic) {
          const d = car.s - worldDist;
          if (d > -25 && d < 175) {
            const bx = roadSystem.getBendX(worldDist, d) + car.laneX;
            const px = 128 + bx * 2.2;
            const py = 200 - d * 1.15;
            rctx.fillRect(px - 4, py - 6, 8, 12);
          }
        }
      }
    }

    // Player supercar triangle marker
    const playerX = 128 + this.laneX * 2.2;
    rctx.fillStyle = '#2bffb8';
    rctx.beginPath();
    rctx.moveTo(playerX, 188);
    rctx.lineTo(playerX - 8, 208);
    rctx.lineTo(playerX + 8, 208);
    rctx.closePath();
    rctx.fill();

    this.radarCanvas.tex.needsUpdate = true;
  }

  update(dt, { activeDriving, worldDist, roadSystem, particles, onCollision }) {
    // Animate gullwing doors smoothly
    this.leftDoorOpen += (this.targetLeftDoor - this.leftDoorOpen) * Math.min(1, dt * 4.5);
    this.rightDoorOpen += (this.targetRightDoor - this.rightDoorOpen) * Math.min(1, dt * 4.5);
    // Left door raises dramatically (~84 deg) so Pelican walks cleanly underneath with zero clipping!
    this.leftDoorPivot.rotation.z = -this.leftDoorOpen * 1.46;
    this.rightDoorPivot.rotation.z = this.rightDoorOpen * 1.46;

    let desiredSteer = 0;
    this.isDrifting = false;
    this.nitroActive = false;

    if (activeDriving) {
      const roadSlope = roadSystem ? roadSystem.roadSlope(worldDist) : 0;

      if (this.autopilot) {
        // Hollywood intelligent Autopilot: fast highway cruise + smart lane-change overtaking!
        this.autoLaneCooldown = Math.max(0, this.autoLaneCooldown - dt);
        const lanes = roadSystem ? roadSystem.laneCenters : [-4.6, 0, 4.6];
        const traffic = roadSystem ? roadSystem.traffic : [];

        // Check if a slower vehicle is blocking our chosen lane within 56m ahead
        const laneBlocked = (lIdx, minDist, maxDist) => {
          const lx = lanes[lIdx];
          for (const c of traffic) {
            const d = c.s - worldDist;
            if (d > minDist && d < maxDist && Math.abs(c.laneX - lx) < 2.3) {
              return c;
            }
          }
          return null;
        };

        const aheadCar = laneBlocked(this.autoTargetLaneIdx, -4, 58);
        if (aheadCar && this.autoLaneCooldown <= 0) {
          // Pick best free adjacent lane
          const candidates = [0, 1, 2].filter((idx) => idx !== this.autoTargetLaneIdx);
          candidates.sort((a, b) => Math.abs(a - this.autoTargetLaneIdx) - Math.abs(b - this.autoTargetLaneIdx));
          for (const cand of candidates) {
            if (!laneBlocked(cand, -12, 46)) {
              this.autoTargetLaneIdx = cand;
              this.autoLaneCooldown = 1.6;
              break;
            }
          }
        }

        const targetX = lanes[this.autoTargetLaneIdx];
        const errX = targetX - this.laneX;
        this.turnSignal = Math.abs(errX) > 0.85 ? Math.sign(errX) : 0;

        // Smooth agile highway steering
        desiredSteer = THREE.MathUtils.clamp(errX * 0.34, -0.85, 0.85);
        const curveSlow = Math.min(10, Math.abs(roadSlope) * 32);
        const targetCruise = aheadCar && (aheadCar.s - worldDist) < 24
          ? Math.max(20, aheadCar.speedMps)
          : (46 - curveSlow + (this.controls.nitro ? 22 : 0)); // ~165 km/h smooth Hollywood cruise!

        if (this.controls.nitro && this.nitroEnergy > 4) {
          this.nitroActive = true;
          this.nitroEnergy = Math.max(0, this.nitroEnergy - dt * 22);
        } else {
          this.nitroEnergy = Math.min(100, this.nitroEnergy + dt * 11);
        }

        this.speedMps += (targetCruise - this.speedMps) * Math.min(1, dt * 1.9);
      } else {
        // FULL MANUAL TAKEOVER CONTROL!
        this.turnSignal = 0;
        const left = this.controls.left ? -1 : 0;
        const right = this.controls.right ? 1 : 0;
        desiredSteer = left + right;
        if (desiredSteer !== 0) this.turnSignal = Math.sign(desiredSteer);

        this.isDrifting = this.controls.drift && Math.abs(desiredSteer) > 0.1 && this.speedMps > 16;

        if (this.controls.nitro && this.nitroEnergy > 3 && !this.controls.brake) {
          this.nitroActive = true;
          this.nitroEnergy = Math.max(0, this.nitroEnergy - dt * 24);
        } else {
          this.nitroEnergy = Math.min(100, this.nitroEnergy + dt * 10);
        }

        const topSpeed = this.nitroActive ? 82 : this.maxSpeedMps; // Up to 295 km/h on nitro!
        if (this.controls.throttle || this.nitroActive) {
          const accel = this.nitroActive ? 34 : 19;
          this.speedMps = Math.min(topSpeed, this.speedMps + accel * dt);
        } else if (this.controls.brake) {
          this.speedMps = Math.max(0, this.speedMps - 34 * dt);
        } else {
          // Natural aerodynamic coasting drag
          this.speedMps = Math.max(0, this.speedMps - (4.8 + this.speedMps * 0.08) * dt);
        }
      }

      // Smooth steering inertia
      this.steerInput += (desiredSteer - this.steerInput) * Math.min(1, dt * (this.isDrifting ? 6.5 : 8.5));

      // Lateral road dynamics + centrifugal curve push feel
      const speedFactor = THREE.MathUtils.clamp(this.speedMps / 16, 0.25, 1.35);
      const latGrip = this.isDrifting ? 15.5 : 12.2;
      const targetLatVel = this.steerInput * latGrip * speedFactor;
      this.lateralVel += (targetLatVel - this.lateralVel) * Math.min(1, dt * (this.isDrifting ? 4.2 : 8.5));
      this.laneX += this.lateralVel * dt;

      // Guardrail elastic collision with Hollywood sparks!
      const maxLane = 7.9;
      if (this.laneX < -maxLane || this.laneX > maxLane) {
        const hitSide = Math.sign(this.laneX);
        this.laneX = hitSide * maxLane;
        this.lateralVel = -hitSide * 3.5;
        this.speedMps *= 0.94;
        if (particles && this.speedMps > 8) {
          const sparkPos = new THREE.Vector3(this.laneX + hitSide * 0.95, 0.45, 0);
          for (let i = 0; i < 6; i++) {
            particles.emitSpark(sparkPos, new THREE.Vector3(-hitSide * 3.5, 1.8, 4));
          }
        }
        if (onCollision) onCollision(0.35);
      }

      // Soft arcade collision deflection against AI traffic cars
      if (roadSystem && roadSystem.traffic) {
        for (const car of roadSystem.traffic) {
          const dz = car.s - worldDist;
          const dx = this.laneX - car.laneX;
          if (Math.abs(dz) < 4.3 && Math.abs(dx) < 1.95) {
            const push = dx >= 0 ? 1 : -1;
            this.laneX += push * 0.45;
            this.lateralVel = push * 7.0;
            this.speedMps = Math.max(car.speedMps * 0.85, this.speedMps * 0.72);
            if (particles) {
              const cp = new THREE.Vector3(this.laneX - push * 0.9, 0.55, -dz * 0.5);
              for (let i = 0; i < 10; i++) {
                particles.emitSpark(cp, new THREE.Vector3(push * 4, 2.2, 5));
              }
            }
            if (onCollision) onCollision(0.65);
          }
        }
      }

      // Compute realistic chassis slip yaw, roll & squat pitch
      const targetYaw = -this.steerInput * (this.isDrifting ? 0.34 : 0.12) * Math.min(1, this.speedMps / 18);
      const targetRoll = this.steerInput * (this.isDrifting ? 0.095 : 0.048) * Math.min(1, this.speedMps / 25);
      const accelPitch = this.nitroActive
        ? 0.042
        : (this.controls.brake ? -0.048 : (this.controls.throttle ? 0.022 : 0));

      this.yawOffset += (targetYaw - this.yawOffset) * Math.min(1, dt * 7);
      this.bodyRoll += (targetRoll - this.bodyRoll) * Math.min(1, dt * 8);
      this.bodyPitch += (accelPitch - this.bodyPitch) * Math.min(1, dt * 6);

      // Dynamic transmission gears & engine RPM
      const kmh = this.speedMps * 3.6;
      const gearBounds = [0, 48, 92, 138, 182, 232, 320];
      let g = 1;
      for (let i = 1; i < gearBounds.length; i++) {
        if (kmh >= gearBounds[i - 1]) g = i;
      }
      this.gear = g;
      const low = gearBounds[g - 1];
      const high = gearBounds[g];
      this.rpmNorm = THREE.MathUtils.clamp(0.22 + ((kmh - low) / Math.max(1, high - low)) * 0.78, 0.16, 1.0);
    } else {
      // Stationary / parked / transition state
      this.steerInput += (0 - this.steerInput) * Math.min(1, dt * 5);
      this.yawOffset += (0 - this.yawOffset) * Math.min(1, dt * 5);
      this.bodyRoll += (0 - this.bodyRoll) * Math.min(1, dt * 5);
      this.bodyPitch += (0 - this.bodyPitch) * Math.min(1, dt * 5);
      this.rpmNorm = this.engineRunning ? 0.20 : 0.0;
    }

    // Apply chassis suspension pose & road-bump micro vibration
    const vib = activeDriving ? Math.sin(performance.now() * 0.032) * 0.004 * Math.min(1, this.speedMps / 45) : 0;
    this.chassis.position.y = vib;
    this.chassis.rotation.set(this.bodyPitch, 0, this.bodyRoll);
    this.root.rotation.y = this.yawOffset;

    // Spin wheels & steer front knuckles + interior steering wheel
    const wheelDelta = (this.speedMps * dt) / this.wheelR;
    this.wheelAngle -= wheelDelta;
    for (const w of this.wheels) {
      w.rotation.x = this.wheelAngle;
    }
    const frontYaw = -this.steerInput * 0.42;
    for (const p of this.frontSteerPivots) {
      p.rotation.y = frontYaw;
    }
    // Steering wheel rotates clockwise (-Z) when turning right (+steerInput)
    this.steeringWheel.rotation.z = -this.steerInput * 1.45;

    // Active rear aero wing rises & tilts at high speed or braking
    const aeroLift = this.speedMps > 28 || this.nitroActive ? 0.12 : 0;
    const aeroTilt = this.controls.brake && this.speedMps > 15 ? 0.38 : (this.nitroActive ? -0.06 : 0.08);
    this.wingPivot.position.y += ((0.96 + aeroLift) - this.wingPivot.position.y) * Math.min(1, dt * 5);
    this.wingPivot.rotation.x += (aeroTilt - this.wingPivot.rotation.x) * Math.min(1, dt * 6);

    // Blinking turn signals / hazard lights
    const blinkOn = Math.floor(performance.now() / 320) % 2 === 0;
    const leftAmber = (this.hazardLights || this.turnSignal < 0) && blinkOn;
    const rightAmber = (this.hazardLights || this.turnSignal > 0) && blinkOn;
    this.leftSignalMat.color.setHex(leftAmber ? 0xffae19 : 0x332000);
    this.rightSignalMat.color.setHex(rightAmber ? 0xffae19 : 0x332000);

    // Brake light brightening
    this.tailLightMat.color.setHex(
      (this.controls.brake && activeDriving) || this.hazardLights ? 0xff4048 : 0xcc1420
    );

    // Quad exhaust nitro flames & drift tire smoke VFX
    for (let i = 0; i < this.exhaustFlames.length; i++) {
      const f = this.exhaustFlames[i];
      f.visible = this.nitroActive;
      if (this.nitroActive) {
        f.scale.set(0.9 + Math.random() * 0.35, 0.75 + Math.random() * 0.65, 1);
        if (particles && Math.random() < 0.75) {
          const wp = new THREE.Vector3();
          this.exhaustNozzles[i].getWorldPosition(wp);
          particles.emitFlame(wp, new THREE.Vector3(0, 0.15, 8), Math.random() > 0.2);
        }
      }
    }

    if (activeDriving && this.isDrifting && particles) {
      [-0.96, 0.96].forEach((rx) => {
        const tp = new THREE.Vector3(rx, 0.08, 1.38);
        this.root.localToWorld(tp);
        particles.emitSmoke(tp, new THREE.Vector3(-this.steerInput * 2.2, 0.55, 2.5), 0.92, 1.15);
        if (Math.random() < 0.35) {
          particles.emitSpark(tp, new THREE.Vector3(-this.steerInput * 3, 1.4, 3));
        }
      });
    }

    // Throttle dashboard texture redraw to ~20fps for crisp look & zero frame drops
    this.dashUpdateAccum += dt;
    if (this.dashUpdateAccum >= 0.05) {
      this.dashUpdateAccum = 0;
      this._updateDashboardTextures(roadSystem ? roadSystem.traffic : null, worldDist, roadSystem);
    }
  }
}
