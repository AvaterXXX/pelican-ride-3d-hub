import * as THREE from 'three';
import { buildLoft, V3, clamp, damp, taperedBox } from './util.js';

/**
 * A flared wheel-arch band: an annulus in the YZ plane spanning the top 180°,
 * extruded slightly along X. Upper edge flared outward.
 */
function makeArchBand(radius, width, depth) {
  const SEG = 22;
  const pos = [];
  const idx = [];
  const rIn = radius;
  const rOut = radius + width;
  // 2 rings at x = 0 and x = depth, each with SEG+1 points along the arc
  for (let side = 0; side < 2; side++) {
    const x = side === 0 ? 0 : depth;
    const rr = side === 0 ? rIn : rOut * 0.98;
    for (let i = 0; i <= SEG; i++) {
      const a = Math.PI * (i / SEG);       // 0..PI over the top
      // z forward/back, y up: arc from back-bottom over the top to front-bottom
      pos.push(x, Math.sin(a) * rr, Math.cos(a) * rr);
    }
  }
  const N = SEG + 1;
  for (let i = 0; i < SEG; i++) {
    const a = i, b = i + 1, c = N + i + 1, d = N + i;
    idx.push(a, b, c, a, c, d);
  }
  // inner and outer skirt faces (thin wall)
  const r2 = rIn - 0.012;
  const base = pos.length / 3;
  for (let side = 0; side < 2; side++) {
    const x = side === 0 ? 0.004 : depth * 0.98;
    for (let i = 0; i <= SEG; i++) {
      const a = Math.PI * (i / SEG);
      pos.push(x, Math.sin(a) * r2, Math.cos(a) * r2);
    }
  }
  for (let i = 0; i < SEG; i++) {
    const a = base + i, b = base + i + 1, c = base + N + i + 1, d = base + N + i;
    idx.push(a, c, b, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, null);
}

/**
 * Delete the roof triangles over the cockpit, turning the closed loft into a
 * genuine open-cockpit shell.  The rim mesh covers the cut edge.
 */
function openCockpitShell(geo, { minX = -0.63, maxX = 0.63, minZ = -1.06, maxZ = 1.46, minY = 0.79 } = {}) {
  const pos = geo.attributes.position;
  const src = geo.index ? geo.index.array : null;
  if (!src) return geo;
  const keep = [];
  for (let i = 0; i < src.length; i += 3) {
    const a = src[i], b = src[i + 1], c = src[i + 2];
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
    const cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const cut = cx > minX && cx < maxX && cy > minY && cz > minZ && cz < maxZ;
    if (!cut) keep.push(a, b, c);
  }
  geo.setIndex(keep);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Procedural roadster with an open cockpit.
 * Forward = -Z.  Ground at y = 0.
 *
 * Key proportions (metres):
 *   length 4.86, body half-width 0.92, beltline 0.97, screen 1.10
 *   wheels R 0.355, track 2.06
 */

export const CAR = {
  length: 4.86,
  halfW: 0.92,
  wheelR: 0.355,
  wheelbase: 2.92,
  track: 2.06,
  frontZ: -1.46,
  rearZ: 1.46,
  beltline: 0.98,
  roof: 1.42,
  driverX: -0.40,
  driverZ: 0.10,
  // seating: pelvis height above the chassis floor
  hipY: 0.61,
  // Eye height used by the cockpit camera.  The cabin is an open targa:
  // keep the sight line above the low aero screen and the dash.
  eyeY: 1.34,
  eyeZ: 0.56,
  wheelCenter: new THREE.Vector3(-0.40, 0.960, -0.34),
};

export class Car {
  constructor() {
    this.group = new THREE.Group();
    this.steer = 0;
    this.wheelSpin = 0;
    // Body panels that are cut away while the camera sits inside the cabin,
    // so the dashboard, wheel and driver have a clean sight line.
    this.cutawayParts = [];

    const M = {
      paint: new THREE.MeshPhysicalMaterial({
        color: 0x8d1220, metalness: 0.62, roughness: 0.22,
        clearcoat: 1.0, clearcoatRoughness: 0.05, envMapIntensity: 1.5,
      }),
      carbon: new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.34, metalness: 0.6 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xdde3ea, roughness: 0.08, metalness: 1.0 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.55, metalness: 0.3 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.95 }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0x6f8ea6, metalness: 0.0, roughness: 0.10,
        transparent: true, opacity: 0.09, side: THREE.DoubleSide,
        depthWrite: false, envMapIntensity: 0.35,
      }),
      leather: new THREE.MeshStandardMaterial({ color: 0x241e22, roughness: 0.68, side: THREE.DoubleSide }),
      dash: new THREE.MeshStandardMaterial({ color: 0x191619, roughness: 0.72, side: THREE.DoubleSide }),
      screen: new THREE.MeshStandardMaterial({ color: 0x081726, emissive: 0x2f9bff, emissiveIntensity: 1.5, roughness: 0.2 }),
      head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 4.0, roughness: 0.15 }),
      tail: new THREE.MeshStandardMaterial({ color: 0x3a0000, emissive: 0xff2010, emissiveIntensity: 2.2, roughness: 0.3 }),
      amber: new THREE.MeshStandardMaterial({ color: 0x552200, emissive: 0xff9a20, emissiveIntensity: 1.2, roughness: 0.4 }),
      rim: new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.16, metalness: 1.0 }),
      disc: new THREE.MeshStandardMaterial({ color: 0x53565c, roughness: 0.62, metalness: 0.7 }),
      caliper: new THREE.MeshStandardMaterial({ color: 0xd8441f, roughness: 0.4, metalness: 0.3 }),
      feather: new THREE.MeshStandardMaterial({ color: 0xfbf4e7, roughness: 0.82 }),
      hand: new THREE.MeshStandardMaterial({ color: 0xe8953f, roughness: 0.52 }),
    };
    this.mat = M;
    const H = CAR.halfW;

    /* ------------------------------------------------- lower body tub */
    /* --------------------------------------------------- body tub (open) */
    // The hull is built as two side shells plus a floor pan, so the cockpit is
    // an actual opening rather than the top of a solid block. A solid loft
    // here is what was putting a red roof slab in front of the driver.
    const sideShellSt = [
      { z: -2.43, w: 0.44, top: 0.70, bot: 0.40 },
      { z: -2.30, w: 0.66, top: 0.80, bot: 0.33 },
      { z: -2.10, w: 0.80, top: 0.88, bot: 0.28 },
      { z: -1.80, w: 0.875, top: 0.935, bot: 0.24 },
      { z: -1.40, w: 0.905, top: 0.965, bot: 0.22 },
      { z: -0.80, w: 0.918, top: 0.975, bot: 0.21 },
      { z: 0.00, w: 0.92, top: 0.975, bot: 0.21 },
      { z: 0.80, w: 0.918, top: 0.97, bot: 0.21 },
      { z: 1.40, w: 0.90, top: 0.955, bot: 0.23 },
      { z: 1.90, w: 0.855, top: 0.92, bot: 0.30 },
      { z: 2.24, w: 0.78, top: 0.87, bot: 0.40 },
      { z: 2.43, w: 0.62, top: 0.79, bot: 0.47 },
    ];
    const tubGeo = buildLoft(sideShellSt, 36, 0.60, 0.86, false);
    openCockpitShell(tubGeo, { minX: -0.655, maxX: 0.655, minZ: -0.83, maxZ: 1.44, minY: 0.775 });
    const tub = new THREE.Mesh(tubGeo, M.paint);
    tub.castShadow = true;
    tub.receiveShadow = true;
    tub.name = 'car.tub';
    this.group.add(tub);
    this.tub = tub;
    this.cutawayParts.push(tub);

    // floor pan + rear bulkhead cap the open hull so you can't see through it
    const panSt = [
      { z: -2.40, w: 0.40, top: 0.44, bot: 0.40 },
      { z: -1.10, w: 0.86, top: 0.44, bot: 0.30 },
      { z: 0.20, w: 0.88, top: 0.42, bot: 0.26 },
      { z: 1.60, w: 0.86, top: 0.42, bot: 0.28 },
      { z: 2.40, w: 0.58, top: 0.50, bot: 0.46 },
    ];
    const pan = new THREE.Mesh(buildLoft(panSt, 26, 0.5, 0.7), M.paint);
    pan.name = 'car.pan';
    this.group.add(pan);
    this.cutawayParts.push(pan);

    // Cockpit well: a dark tub dropped into the hull right where the driver
    // sits. It hides the body's own top surface from anyone inside the car,
    // which is what was painting a red slab across the cockpit view.
    const wellSt = [
      { z: -1.06, w: 0.60, top: 1.00, bot: 0.36 },
      { z: -0.60, w: 0.76, top: 1.01, bot: 0.34 },
      { z: 0.00, w: 0.82, top: 1.01, bot: 0.34 },
      { z: 0.62, w: 0.82, top: 1.00, bot: 0.34 },
      { z: 1.18, w: 0.76, top: 0.99, bot: 0.36 },
      { z: 1.52, w: 0.64, top: 0.98, bot: 0.40 },
    ];
    const well = new THREE.Mesh(
      buildLoft(wellSt, 30, 0.74, 0.92, false),
      new THREE.MeshStandardMaterial({ color: 0x241f24, roughness: 0.88, metalness: 0.05, side: THREE.DoubleSide })
    );
    well.name = 'car.cockpitWell';
    // The tub is now cut open. This old sealed pod would hide the driver's
    // lower body again, so it is retired in favour of the open cockpit liner.
    well.visible = false;
    this.group.add(well);

    /* ------------------------------------ open targa: low aero screen only */
    // The cabin is deliberately open. A full canopy with A-pillars put dark
    // bars and a tinted roof straight through every interior camera; a low
    // wraparound aero screen keeps the silhouette dramatic without stealing
    // the driver's sight line.
    const windshieldSt = [
      { z: -1.035, w: 0.46, top: 0.985, bot: 0.952 },
      { z: -0.995, w: 0.53, top: 1.015, bot: 0.952 },
      { z: -0.925, w: 0.62, top: 1.065, bot: 0.952 },
      { z: -0.850, w: 0.675, top: 1.088, bot: 0.952 },
      { z: -0.805, w: 0.695, top: 1.075, bot: 0.952 },
    ];
    const canopy = new THREE.Mesh(buildLoft(windshieldSt, 32, 0.78, 0.92, false), M.glass);
    canopy.name = 'car.aeroScreen';
    canopy.renderOrder = 5;
    canopy.castShadow = false;
    this.group.add(canopy);
    this.canopy = canopy;
    this.cutawayParts.push(canopy);

    // Brushed trim caps the screen so it still reads at a distance.
    const screenTrim = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        V3(-0.675, 1.088, -0.850),
        V3(-0.43, 1.108, -0.84),
        V3(0, 1.112, -0.835),
        V3(0.43, 1.108, -0.84),
        V3(0.675, 1.088, -0.850),
      ]), 20, 0.012, 6, false),
      M.chrome
    );
    screenTrim.name = 'car.screenTrim';
    screenTrim.castShadow = true;
    this.group.add(screenTrim);
    this.cutawayParts.push(screenTrim);


    /* --------------------------------------------------------- hood */
    const hoodStations = [
      { z: -2.32, w: 0.42, top: 0.705, bot: 0.675 },
      { z: -2.16, w: 0.60, top: 0.745, bot: 0.715 },
      { z: -1.94, w: 0.74, top: 0.815, bot: 0.785 },
      { z: -1.66, w: 0.82, top: 0.885, bot: 0.855 },
      { z: -1.36, w: 0.855, top: 0.935, bot: 0.905 },
      { z: -1.10, w: 0.872, top: 0.962, bot: 0.932 },
    ];
    const hood = new THREE.Mesh(buildLoft(hoodStations, 26, 0.84, 0.55), M.paint);
    hood.name = 'car.hood';
    hood.castShadow = true;
    this.group.add(hood);
    this.cutawayParts.push(hood);

    // Cowl / firewall: closes the gap between the engine bay and the cabin so
    // the driver never sees through the bodywork from inside.
    const cowl = new THREE.Mesh(
      new THREE.BoxGeometry(1.62, 0.30, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x141216, roughness: 0.85, metalness: 0.1, side: THREE.DoubleSide })
    );
    cowl.name = 'car.cowl';
    cowl.position.set(0, 0.80, -1.055);
    this.group.add(cowl);

    /* ------------------------------------------------------ wheel arches */
    // Flared arch over each wheel: a bright lip plus a dark well behind it so
    // the tyre reads as sitting IN an opening rather than behind a red wall.
    for (const z of [CAR.frontZ, CAR.rearZ]) {
      for (const s of [1, -1]) {
        // dark inner well (half cylinder, open toward the wheel)
        const well = new THREE.Mesh(
          new THREE.CylinderGeometry(CAR.wheelR + 0.075, CAR.wheelR + 0.075, 0.34, 22, 1, true, 0, Math.PI),
          new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.95, side: THREE.BackSide })
        );
        well.rotation.set(Math.PI / 2, 0, 0);
        well.rotation.z = 0;
        well.position.set(s * (H - 0.03), CAR.wheelR + 0.01, z);
        well.rotation.x = Math.PI / 2;
        this.group.add(well);

        // bright arch lip
        const arch = makeArchBand(CAR.wheelR + 0.075, 0.072, 0.050);
        arch.material = M.paint;
        arch.position.set(s * (H - 0.004), CAR.wheelR + 0.005, z);
        if (s < 0) arch.rotation.y = Math.PI;
        arch.castShadow = true;
        this.group.add(arch);
      }
    }

    /* --------------------------------------------------------- wheels */
    this.wheels = [];
    const makeWheel = (x, z, isFront) => {
      const g = new THREE.Group();
      g.position.set(x, CAR.wheelR, z);
      const side = Math.sign(x);

      // Open-ended tyre barrel: the old capped cylinder sealed the rim inside
      // and turned every wheel into a featureless black disc from the side.
      const tyre = new THREE.Mesh(new THREE.CylinderGeometry(CAR.wheelR, CAR.wheelR, 0.30, 36, 1, true), M.rubber);
      tyre.rotation.z = Math.PI / 2;
      tyre.castShadow = true;
      g.add(tyre);
      for (const s2 of [1, -1]) {
        const sidewall = new THREE.Mesh(
          new THREE.TorusGeometry(CAR.wheelR - 0.045, 0.045, 8, 36),
          M.rubber
        );
        sidewall.rotation.y = Math.PI / 2;
        sidewall.position.x = s2 * 0.128;
        g.add(sidewall);
      }
      const rimGrp = new THREE.Group();
      g.add(rimGrp);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(CAR.wheelR - 0.10, CAR.wheelR - 0.10, 0.24, 32, 1, true), M.rim
      );
      barrel.rotation.z = Math.PI / 2;
      rimGrp.add(barrel);
      const face = new THREE.Mesh(new THREE.CircleGeometry(CAR.wheelR - 0.15, 32), M.trim);
      face.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      face.position.x = side * 0.03;
      rimGrp.add(face);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        for (const off of [-0.15, 0.15]) {
          const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.048, CAR.wheelR - 0.15, 0.030), M.rim);
          const r = (CAR.wheelR - 0.15) * 0.5;
          spoke.position.set(side * 0.133, Math.cos(a + off) * r, Math.sin(a + off) * r);
          spoke.rotation.x = -(a + off);
          rimGrp.add(spoke);
        }
      }
      // A bright outer lip catches the sunset and keeps the wheels readable.
      const lip = new THREE.Mesh(
        new THREE.TorusGeometry(CAR.wheelR - 0.105, 0.020, 8, 40),
        M.chrome
      );
      lip.rotation.y = Math.PI / 2;
      lip.position.x = side * 0.146;
      rimGrp.add(lip);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.11, 16), M.chrome);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = side * 0.14;
      rimGrp.add(hub);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.018, 14), M.carbon);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * 0.198;
      rimGrp.add(cap);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(CAR.wheelR - 0.16, CAR.wheelR - 0.16, 0.024, 28), M.disc);
      disc.rotation.z = Math.PI / 2;
      disc.position.x = side * 0.02;
      g.add(disc);
      const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.08), M.caliper);
      caliper.position.set(side * 0.115, 0.16, 0.13);
      g.add(caliper);

      const pivot = new THREE.Group();
      pivot.position.copy(g.position);
      pivot.add(g);
      g.position.set(0, 0, 0);
      this.group.add(pivot);
      return { pivot, spinner: g, isFront, x, z, side };
    };
    this.wheels.push(makeWheel(-CAR.track / 2, CAR.frontZ, true));
    this.wheels.push(makeWheel(CAR.track / 2, CAR.frontZ, true));
    this.wheels.push(makeWheel(-CAR.track / 2, CAR.rearZ, false));
    this.wheels.push(makeWheel(CAR.track / 2, CAR.rearZ, false));
    this.frontPivots = this.wheels.filter((w) => w.isFront).map((w) => w.pivot);

    /* ------------------------------------------------------- aero trim */
    const splitter = new THREE.Mesh(taperedBox(1.56, 0.032, 1.22, 0.026, 0.26), M.carbon);
    splitter.position.set(0, 0.185, -2.32);
    splitter.castShadow = true;
    this.group.add(splitter);
    for (const s of [1, -1]) {
      // Painted rocker blade, tucked up against the body. The old carbon
      // version hung below the sill like a floating outrigger.
      const skirt = new THREE.Mesh(taperedBox(0.055, 0.11, 0.050, 0.085, 1.42), M.paint);
      skirt.position.set(s * (H - 0.075), 0.30, 0.02);
      this.group.add(skirt);
    }
    const diff = new THREE.Mesh(taperedBox(1.52, 0.17, 1.28, 0.08, 0.40), M.carbon);
    diff.position.set(0, 0.315, 2.30);
    this.group.add(diff);
    const spoiler = new THREE.Mesh(taperedBox(1.62, 0.05, 1.44, 0.04, 0.28), M.carbon);
    spoiler.position.set(0, 1.005, 2.12);
    spoiler.rotation.x = -0.10;
    spoiler.castShadow = true;
    this.group.add(spoiler);
    for (const s of [1, -1]) {
      const stay = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.085, 0.16), M.carbon);
      stay.position.set(s * 0.52, 0.955, 2.13);
      this.group.add(stay);
    }

    /* --------------------------------------------------------- mirrors */
    for (const s of [1, -1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.16, 8), M.carbon);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(s * 0.80, 1.06, -0.62);
      arm.castShadow = true;
      this.group.add(arm);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 10), M.paint);
      shell.scale.set(1.5, 0.72, 0.62);
      shell.position.set(s * 0.89, 1.085, -0.66);
      shell.castShadow = true;
      this.group.add(shell);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(0.052, 14), new THREE.MeshStandardMaterial({ color: 0x9fb6c8, roughness: 0.05, metalness: 1.0 }));
      gl.rotation.y = Math.PI + s * 0.12;
      gl.position.set(s * 0.90, 1.085, -0.73);
      this.group.add(gl);
    }

    /* --------------------------------------------------------- lights */
    for (const s of [1, -1]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.06), M.head);
      h.name = 'car.headlightLens';
      h.position.set(s * 0.50, 0.795, -2.31);
      h.rotation.y = s * 0.13;
      h.rotation.z = s * 0.04;
      this.group.add(h);
      this.cutawayParts.push(h);
      const drl = new THREE.Mesh(
        new THREE.BoxGeometry(0.26, 0.014, 0.018),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbfe4ff, emissiveIntensity: 3.0 })
      );
      drl.name = 'car.drl';
      drl.position.set(s * 0.50, 0.745, -2.335);
      drl.rotation.y = s * 0.13;
      this.group.add(drl);
      this.cutawayParts.push(drl);
      const ind = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.026, 0.035), M.amber);
      ind.name = 'car.indicator';
      ind.position.set(s * 0.755, 0.775, -2.25);
      ind.rotation.y = s * 0.28;
      this.group.add(ind);
      this.cutawayParts.push(ind);
    }
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.04, 0.035), M.tail);
    tailBar.position.set(0, 0.895, 2.425);
    this.group.add(tailBar);
    this.tailBar = tailBar;
    for (const s of [1, -1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.035), M.tail);
      tl.position.set(s * 0.55, 0.875, 2.42);
      this.group.add(tl);
    }
    // quad exhausts
    for (const x of [-0.30, -0.13, 0.13, 0.30]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.13, 12, 1, true), M.chrome);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, 0.46, 2.42);
      this.group.add(pipe);
    }

    /* ------------------------------------------------------- spotlights */
    this.headlightL = new THREE.SpotLight(0xfff1d6, 950, 140, 0.46, 0.65, 1.5);
    this.headlightR = new THREE.SpotLight(0xfff1d6, 950, 140, 0.46, 0.65, 1.5);
    for (const [l, x] of [[this.headlightL, -0.50], [this.headlightR, 0.50]]) {
      l.position.set(x, 0.795, -2.28);
      l.target.position.set(x * 2.2, -0.4, -30);
      this.group.add(l, l.target);
    }
    // soft light pool on the tarmac
    const gc = document.createElement('canvas');
    gc.width = 128; gc.height = 256;
    {
      const g2 = gc.getContext('2d');
      const grad = g2.createRadialGradient(64, 96, 4, 64, 120, 118);
      grad.addColorStop(0, 'rgba(255,244,214,0.9)');
      grad.addColorStop(0.4, 'rgba(255,230,180,0.32)');
      grad.addColorStop(1, 'rgba(255,220,160,0)');
      g2.fillStyle = grad;
      g2.fillRect(0, 0, 128, 256);
    }
    const gTex = new THREE.CanvasTexture(gc);
    gTex.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(6.6, 17),
      new THREE.MeshBasicMaterial({
        map: gTex, color: 0xffe9c0, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.set(0, 0.03, -9.5);
    this.group.add(glow);
    this.headGlow = glow;

    this._buildInterior(M);
    this._buildDoors(M);

    this.group.traverse((o) => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
    });
    this.canopy.castShadow = false;
    this.canopy.receiveShadow = false;
    this.headGlow.castShadow = false;
  }

  /* ---------------------------------------------------------- interior */

  _buildInterior(M) {
    const g = this.group;
    const interior = new THREE.Group();
    g.add(interior);
    this.interior = interior;
    const X = CAR.driverX;

    // Open-cockpit liner: dark upholstered walls make the cut body shell a
    // real tub instead of a hole through to the road.
    const linerMat = new THREE.MeshStandardMaterial({
      color: 0x1d191e, roughness: 0.94, metalness: 0.03, side: THREE.DoubleSide,
    });
    const linerTrim = new THREE.MeshStandardMaterial({
      color: 0x373038, roughness: 0.62, metalness: 0.28,
    });
    for (const s of [1, -1]) {
      const sidePanel = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.63, 2.40), linerMat);
      sidePanel.position.set(s * 0.715, 0.635, 0.12);
      interior.add(sidePanel);

      const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 0.62), M.leather);
      armrest.position.set(s * 0.665, 0.80, 0.34);
      interior.add(armrest);
    }
    const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.62, 0.055), linerMat);
    rearBulkhead.position.set(0, 0.63, 1.37);
    interior.add(rearBulkhead);

    // Padded coaming around the opening hides the faceted cut edge.
    const rimPts = [];
    for (let i = 0; i < 56; i++) {
      const a = (i / 56) * Math.PI * 2;
      rimPts.push(new THREE.Vector3(Math.cos(a) * 0.705, 0.966, 0.28 + Math.sin(a) * 1.08));
    }
    const rimCurve = new THREE.CatmullRomCurve3(rimPts, true, 'catmullrom', 0.4);
    const coaming = new THREE.Mesh(new THREE.TubeGeometry(rimCurve, 72, 0.033, 7, true), M.leather);
    coaming.castShadow = true;
    interior.add(coaming);
    this.cutawayParts.push(coaming);

    // floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.03, 2.7), M.dash);
    floor.position.set(0, 0.33, 0.18);
    interior.add(floor);

    // Cabin shell: a back-faced copy of the tub's upper half, so from inside
    // the car you see upholstered surfaces instead of the open bodywork.
    const cabinShellSt = [
      { z: -1.02, w: 0.50, top: 0.99, bot: 0.30 },
      { z: -0.62, w: 0.66, top: 1.00, bot: 0.30 },
      { z: -0.20, w: 0.78, top: 1.00, bot: 0.30 },
      { z: 0.40, w: 0.80, top: 1.00, bot: 0.30 },
      { z: 0.95, w: 0.78, top: 1.00, bot: 0.30 },
      { z: 1.40, w: 0.70, top: 0.99, bot: 0.30 },
    ];
    const cabinShell = new THREE.Mesh(
      buildLoft(cabinShellSt, 30, 0.72, 0.92, false),
      new THREE.MeshStandardMaterial({ color: 0x2a2328, roughness: 0.85, side: THREE.BackSide })
    );
    cabinShell.name = 'car.cabinShell';
    cabinShell.visible = false;
    this.group.add(cabinShell);

    // Low dashboard, pulled forward so it sits behind the wheel instead of
    // swallowing it.  Nothing here rises into the eye line.
    const dashboard = new THREE.Mesh(buildLoft([
      { z: -1.02, w: 0.42, top: 0.845, bot: 0.50 },
      { z: -0.93, w: 0.64, top: 0.900, bot: 0.45 },
      { z: -0.83, w: 0.745, top: 0.930, bot: 0.43 },
      { z: -0.70, w: 0.755, top: 0.910, bot: 0.43 },
      { z: -0.59, w: 0.700, top: 0.835, bot: 0.43 },
    ], 24, 0.55, 0.8), M.dash);
    dashboard.name = 'car.dashboard';
    interior.add(dashboard);

    // Instrument binnacle: a shallow hood tucked into the dash top.
    const binnacle = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
      M.dash
    );
    binnacle.scale.set(1.30, 0.42, 0.80);
    binnacle.position.set(X, 0.916, -0.815);
    interior.add(binnacle);
    // Instrument face, recessed under the hood but still visible from the
    // driving position.
    const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.105), M.screen);
    cluster.position.set(X, 0.901, -0.785);
    cluster.rotation.x = -0.62;
    interior.add(cluster);
    this.cluster = cluster;
    for (const dx of [-0.075, 0.075]) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.040, 0.005, 6, 20),
        new THREE.MeshStandardMaterial({ color: 0x8fb4d8, emissive: 0x2f7fbf, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.6 })
      );
      ring.position.set(X + dx, 0.9015, -0.7835);
      ring.rotation.x = -0.62;
      interior.add(ring);
    }

    // centre screen, angled toward the driver
    const centre = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.15), M.screen);
    centre.position.set(0.03, 0.872, -0.705);
    centre.rotation.x = -0.42;
    interior.add(centre);

    // console + shifter between the seats
    const cons = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.85), M.trim);
    cons.position.set(0.03, 0.415, 0.02);
    interior.add(cons);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), M.carbon);
    knob.position.set(0.03, 0.525, 0.24);
    interior.add(knob);

    /* ---- seats: compact, entirely below the roof line ---- */
    this.seats = [];
    for (const [sx, isDriver] of [[X, true], [0.40, false]]) {
      const seat = new THREE.Group();
      seat.position.set(sx, CAR.hipY, CAR.driverZ + 0.16);
      interior.add(seat);

      const cushion = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), M.leather);
      cushion.scale.set(1.10, 0.30, 1.00);
      cushion.position.set(0, -0.12, 0.0);
      seat.add(cushion);
      for (const bs of [1, -1]) {
        const bol = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 10), M.leather);
        bol.scale.set(0.62, 0.85, 1.9);
        bol.position.set(bs * 0.215, -0.09, 0.0);
        seat.add(bol);
      }

      const back = new THREE.Group();
      back.position.set(0, -0.09, 0.235);
      back.rotation.x = -0.20;
      seat.add(back);
      const backMesh = new THREE.Mesh(new THREE.SphereGeometry(0.235, 16, 12), M.leather);
      backMesh.scale.set(1.08, 1.12, 0.26);
      backMesh.position.y = 0.205;
      back.add(backMesh);
      for (const bs of [1, -1]) {
        const bol = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 10), M.leather);
        bol.scale.set(0.72, 1.55, 0.62);
        bol.position.set(bs * 0.215, 0.225, 0.015);
        back.add(bol);
      }
      const hr = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), M.leather);
      hr.scale.set(0.80, 0.85, 0.50);
      hr.position.set(0, 0.475, -0.02);
      back.add(hr);

      this.seats.push({ group: seat, back, isDriver });
    }
    this.driverSeat = this.seats[0];

    /* ---- steering wheel ---- */
    const sw = new THREE.Group();
    sw.name = 'car.steerWheel';
    sw.position.copy(CAR.wheelCenter);
    sw.rotation.x = -0.38;
    interior.add(sw);
    this.steerWheel = sw;
    // Bright alloy rim so the wheel reads as a wheel, not a black hole.
    const wheelRimMat = new THREE.MeshStandardMaterial({
      color: 0x3a3f47, roughness: 0.35, metalness: 0.75,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.020, 12, 36), wheelRimMat);
    sw.add(rim);
    // leather grip wrap on the upper half
    const grip = new THREE.Mesh(
      new THREE.TorusGeometry(0.168, 0.024, 10, 30, Math.PI * 1.15),
      new THREE.MeshStandardMaterial({ color: 0x241f21, roughness: 0.78, metalness: 0.05 })
    );
    grip.rotation.z = Math.PI * 0.42;
    sw.add(grip);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.05, 16), M.carbon);
    hub.rotation.x = Math.PI / 2;
    sw.add(hub);
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.026, 0.034), wheelRimMat);
      spoke.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0);
      spoke.rotation.z = a;
      sw.add(spoke);
    }
    const badge = new THREE.Mesh(
      new THREE.CircleGeometry(0.026, 16),
      new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffc060, emissiveIntensity: 1.1 })
    );
    badge.position.z = 0.026;
    sw.add(badge);
    this.steerBadge = badge;

    /* First-person driving hands. They live on the wheel rim so they turn with
       it, and are only shown in the cockpit / dashboard views. */
    this.drivingHands = new THREE.Group();
    this.drivingHands.visible = false;
    sw.add(this.drivingHands);
    for (const s of [1, -1]) {
      const hand = new THREE.Group();
      hand.position.set(s * 0.164, -0.005, 0.022);
      this.drivingHands.add(hand);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), M.hand);
      palm.scale.set(0.82, 0.48, 1.15);
      palm.castShadow = true;
      hand.add(palm);
      for (let i = -1; i <= 1; i++) {
        const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.052, 6), M.hand);
        finger.position.set(s * 0.012, i * 0.017, -0.030);
        finger.rotation.x = Math.PI * 0.5;
        finger.rotation.z = s * (0.28 + i * 0.13);
        hand.add(finger);
      }

    }

    // steering column, raked down to the dash
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.43, 10), M.trim);
    col.rotation.x = Math.PI / 2 + 0.22;
    col.position.set(X, 0.89, -0.54);
    interior.add(col);

    // pedals — inside the footwell, above the floor pan
    for (const px of [-0.52, -0.36]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.11, 0.016), new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.4, metalness: 0.9 }));
      p.position.set(px, 0.545, -0.80);
      p.rotation.x = -0.55;
      interior.add(p);
    }

    // ambient + cabin lights
    const amb = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.02), new THREE.MeshBasicMaterial({
      color: 0xff8a3d, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    amb.rotation.x = -Math.PI / 2;
    amb.position.set(0, 0.355, -0.1);
    interior.add(amb);

    const cabin = new THREE.PointLight(0xffd2a6, 1.3, 2.6, 2.2);
    cabin.position.set(0.05, 1.26, 0.30);
    interior.add(cabin);
    this.cabinLight = cabin;
    const dashL = new THREE.PointLight(0x86b8ff, 0.7, 1.6, 2.4);
    dashL.position.set(0, 0.96, -0.62);
    interior.add(dashL);
  }

  /* ------------------------------------------------------------- doors */

  _buildDoors(M) {
    this.doors = {};
    for (const s of [1, -1]) {
      const door = new THREE.Group();
      // hinge at the front edge of the door opening
      door.position.set(s * 0.902, 0, -0.62);
      this.group.add(door);

      // Door skin: a thin lofted patch matching the body side, curving with it.
      const skinSt = [
        { z: 0.00, w: 0.040, top: 0.965, bot: 0.33 },
        { z: 0.26, w: 0.036, top: 0.972, bot: 0.29 },
        { z: 0.56, w: 0.030, top: 0.968, bot: 0.30 },
        { z: 0.84, w: 0.024, top: 0.946, bot: 0.37 },
      ];
      const panel = new THREE.Mesh(buildLoft(skinSt, 18, 0.30, 0.30), M.paint);
      panel.position.set(s * 0.006, 0, 0);
      panel.castShadow = true;
      door.add(panel);

      // interior door card
      const card = new THREE.Mesh(buildLoft(skinSt, 18, 0.30, 0.30), M.leather);
      card.position.set(-s * 0.034, 0, 0);
      card.scale.set(0.9, 0.93, 0.97);
      door.add(card);

      // No side glass: this is an open targa. Windows at eye height would cut
      // straight across the driver's view out of the car.
      this.doors[s > 0 ? 'L' : 'R'] = { group: door, side: s, open: 0 };
    }
  }

  /* ------------------------------------------------------------ update */

  update(dt, state) {
    const {
      steerInput = 0, wheelSpin = 0, brake = false, doorOpen = 0,
      headlightsOn = false, night = 0,
    } = state;
    this.steer = damp(this.steer, steerInput * 0.40, 8, dt);
    this.steerWheel.rotation.z = -this.steer * 2.4;
    for (const p of this.frontPivots) p.rotation.y = -this.steer;
    for (const w of this.wheels) w.spinner.rotation.x = wheelSpin;

    for (const key of ['L', 'R']) {
      const d = this.doors[key];
      d.open = damp(d.open, doorOpen, 6.5, dt);
      d.group.rotation.y = d.open * 1.0 * d.side;
    }

    this.tailBar.material.emissiveIntensity = brake ? 3.6 : 1.25;
    this.headlightL.intensity = this.headlightR.intensity = headlightsOn ? 950 : 0;
    this.headGlow.material.opacity = damp(this.headGlow.material.opacity, headlightsOn ? 0.8 : 0, 8, dt);
    this.cabinLight.intensity = 1.2 + night * 1.6;
    this.cluster.material.emissiveIntensity = 1.35 + night * 0.6;
  }

  setHeadlights(on) {
    this.headlightL.intensity = this.headlightR.intensity = on ? 950 : 0;
    this.headGlow.visible = on;
  }

  /** Hide the outer skin while the camera is inside the cockpit. */
  setCockpitCutaway(on) {
    for (const part of this.cutawayParts) part.visible = !on;
  }

  setDrivingHands(on) {
    this.drivingHands.visible = on;
  }

  getDriverSeatWorld(out) {
    return this.seats[0].group.localToWorld(out.set(0, 0.10, 0));
  }

  getSteerWorld(out) {
    return this.steerWheel.localToWorld(out.set(0, 0, 0));
  }
}
