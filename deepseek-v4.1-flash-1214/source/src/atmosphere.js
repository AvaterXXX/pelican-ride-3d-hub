import * as THREE from 'three';
import { canvasTexture, makeCanvas, makeGlowTexture, makeAnamorphicTexture, rng, clamp, lerp, mesh } from './utils.js';

export const SUN_DIRECTION = new THREE.Vector3(-0.78, 0.105, 0.62).normalize();

const NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 345.45));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      s += a * vnoise(p);
      p = rot * p * 2.03 + vec2(17.1, 9.2);
      a *= 0.5;
    }
    return s;
  }
`;

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vDir;
  uniform float uTime;
  uniform vec3 uSunDir;
  ${NOISE_GLSL}

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    float sunDot = clamp(dot(dir, uSunDir), 0.0, 1.0);
    vec2 az = normalize(dir.xz + vec2(1e-5));
    vec2 sunAz2 = normalize(uSunDir.xz);
    float sunAz = clamp(dot(az, sunAz2), 0.0, 1.0);

    // Deep twilight zenith and a burning horizon
    vec3 zenith = vec3(0.012, 0.028, 0.095);
    vec3 midSky = vec3(0.055, 0.075, 0.22);
    vec3 horizonCool = vec3(0.30, 0.18, 0.34);
    vec3 horizonWarm = vec3(1.22, 0.43, 0.16);
    vec3 horizon = mix(horizonCool, horizonWarm, pow(sunAz, 1.6) * 0.9 + 0.06);

    float hh = clamp(h, 0.0, 1.0);
    vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.26, hh));
    col = mix(col, zenith, smoothstep(0.15, 0.72, hh));
    if (h < 0.0) {
      col = mix(horizon * 0.55, vec3(0.035, 0.04, 0.07), smoothstep(0.0, -0.25, h));
    }

    // ---- high wispy clouds ----
    vec2 cuv = dir.xz / max(dir.y + 0.24, 0.04);
    float c1 = fbm(cuv * 0.62 + vec2(uTime * 0.006, 0.0));
    float c2 = fbm(cuv * 1.7 + vec2(-uTime * 0.004, 4.1));
    float band = smoothstep(0.015, 0.15, h) * (1.0 - smoothstep(0.38, 0.72, h));
    float cloud = smoothstep(0.43, 0.74, c1 * 0.72 + c2 * 0.36) * band;
    // long stretched cirrus streaks
    float streak = fbm(vec2(cuv.x * 0.35 + uTime * 0.003, cuv.y * 2.0)) * band;
    streak = smoothstep(0.52, 0.8, streak) * 0.35;
    vec3 cloudShadow = vec3(0.055, 0.05, 0.145);
    vec3 cloudLit = mix(vec3(0.40, 0.16, 0.25), vec3(1.34, 0.53, 0.24), pow(sunDot, 2.2));
    vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(pow(sunDot, 1.3) * 1.15 + c2 * 0.12, 0.0, 1.0));
    col = mix(col, cloudCol, clamp(cloud * 0.74 + streak * 0.7, 0.0, 0.86));

    // ---- stars in the deepening blue ----
    vec3 grid = floor(dir * 460.0);
    float sh = fract(sin(dot(grid, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float star = step(0.9972, sh) * smoothstep(0.32, 0.7, h);
    float twinkle = 0.65 + 0.35 * sin(uTime * 2.1 + sh * 90.0);
    col += vec3(0.75, 0.86, 1.0) * star * twinkle * 1.4;

    // ---- the sun ----
    float disc = smoothstep(0.99972, 0.99990, sunDot);
    float innerHalo = pow(sunDot, 1300.0);
    float outerHalo = pow(sunDot, 48.0);
    float wideGlow = pow(sunDot, 7.0);
    col += vec3(1.0, 0.42, 0.16) * wideGlow * 0.10;
    col += vec3(1.0, 0.52, 0.25) * outerHalo * 0.32;
    col += vec3(1.0, 0.74, 0.42) * innerHalo * 0.85;
    col += vec3(1.0, 0.86, 0.62) * disc * 12.0;

    // subtle dithering to avoid banding
    float dither = (hash21(gl_FragCoord.xy) - 0.5) * (1.0 / 255.0);
    gl_FragColor = vec4(col + dither, 1.0);
  }
`;

const OCEAN_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OCEAN_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform vec3 uFogWarm;
  uniform vec3 uFogCool;
  uniform vec3 uDeep;
  ${NOISE_GLSL}

  float waveHeight(vec2 p) {
    float t = uTime;
    float h = 0.0;
    h += sin(p.x * 0.11 + p.y * 0.055 + t * 0.62) * 0.50;
    h += sin(p.x * 0.21 - p.y * 0.11 + t * 1.08 + 1.7) * 0.26;
    h += vnoise(p * 0.20 + vec2(t * 0.22, t * 0.10)) * 0.55;
    h += vnoise(p * 0.62 + vec2(-t * 0.40, t * 0.30)) * 0.22;
    return h;
  }

  void main() {
    vec2 p = vWorldPos.xz;
    float t = uTime;
    float e = 0.22;
    float h0 = waveHeight(p);
    float hx = waveHeight(p + vec2(e, 0.0));
    float hz = waveHeight(p + vec2(0.0, e));
    float fn1 = vnoise(p * 2.1 + vec2(t * 0.55, -t * 0.32));
    float fn2 = vnoise(p * 2.1 + vec2(5.2, 1.1) + vec2(-t * 0.4, t * 0.48));
    vec3 N = normalize(vec3((h0 - hx) * 1.6, e * 1.35, (h0 - hz) * 1.6) + vec3((fn1 - 0.5) * 0.24, 0.0, (fn2 - 0.5) * 0.24));

    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndv = max(dot(N, V), 0.0);
    float fresnel = pow(1.0 - ndv, 5.0);

    // sky reflection
    vec3 R = reflect(-V, N);
    float ry = clamp(R.y, 0.0, 1.0);
    vec3 coolRefl = mix(vec3(0.24, 0.17, 0.35), vec3(0.03, 0.065, 0.17), smoothstep(0.0, 0.55, ry));
    vec3 sunRefl = vec3(1.14, 0.44, 0.18);
    float sunAz = pow(max(dot(normalize(R.xz + vec2(1e-5)), normalize(uSunDir.xz)), 0.0), 3.0);
    vec3 skyRefl = mix(coolRefl, sunRefl, sunAz * smoothstep(0.0, 0.14, ry) * 0.85);

    // deep water body
    vec3 deep = mix(uDeep, vec3(0.024, 0.092, 0.115), smoothstep(0.2, 0.8, vnoise(p * 0.035 + t * 0.02)));
    deep += vec3(0.28, 0.10, 0.055) * pow(sunAz, 2.0) * 0.18;
    vec3 col = mix(deep, skyRefl, clamp(fresnel * 1.35 + 0.16, 0.0, 1.0));

    // sun glitter path
    float sd = max(dot(R, uSunDir), 0.0);
    float glow = pow(sd, 22.0) * 0.14;
    float spec = pow(sd, 170.0) * 1.15 + pow(sd, 1200.0) * 4.6;
    float sparkle = pow(vnoise(p * 2.8 + vec2(t * 1.4, -t * 0.9)), 4.0);
    float twinkle = 0.65 + 0.35 * sin(t * 6.0 + vnoise(p * 1.7) * 25.0);
    col += uSunColor * (glow + spec * (0.5 + sparkle * 2.8 * twinkle));

    // shoreline foam
    float shoreD = -vWorldPos.x - 19.76;
    float fn = vnoise(vec2(vWorldPos.z * 0.36 + t * 0.10, shoreD * 2.8 - t * 0.7));
    float bands = 0.5 + 0.5 * sin(shoreD * 5.2 - t * 1.55 + fn * 5.0);
    float foam = smoothstep(0.50, 0.90, fn * 0.72 + bands * 0.34) * exp(-shoreD * 0.24) * smoothstep(-0.05, 0.25, shoreD);
    col = mix(col, vec3(0.82, 0.74, 0.70), clamp(foam, 0.0, 1.0) * 0.8);

    // atmospheric fade into the horizon
    float dist = length(vWorldPos.xz - cameraPosition.xz);
    vec2 vdir = normalize(vWorldPos.xz - cameraPosition.xz + vec2(1e-5));
    float towardSun = clamp(dot(vdir, normalize(uSunDir.xz)) * 0.5 + 0.5, 0.0, 1.0);
    vec3 fogCol = mix(uFogCool, uFogWarm, pow(towardSun, 2.0));
    float fogF = 1.0 - exp(-dist * 0.00135);
    col = mix(col, fogCol, fogF);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function buildIsland(seed, radiusX, height, radiusZ, color) {
  const rand = rng(seed);
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1.0, metalness: 0.0, flatShading: true });
  const main = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 7, 2, false), mat);
  main.scale.set(radiusX, height, radiusZ);
  main.position.y = height * 0.5 - 3;
  main.rotation.y = rand() * 3;
  group.add(main);
  const peak = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 6, 1), mat.clone());
  peak.material.color.multiplyScalar(0.82);
  peak.scale.set(radiusX * 0.52, height * 0.75, radiusZ * 0.55);
  peak.position.set(radiusX * 0.22, height * 0.82 - 3, -radiusZ * 0.1);
  group.add(peak);
  const shoulder = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 5, 1), mat.clone());
  shoulder.material.color.multiplyScalar(1.12);
  shoulder.scale.set(radiusX * 0.55, height * 0.42, radiusZ * 0.65);
  shoulder.position.set(-radiusX * 0.42, height * 0.32 - 3, radiusZ * 0.12);
  shoulder.rotation.y = 1.2;
  group.add(shoulder);
  return group;
}

function buildSailboat(hullColor = 0x1d2a38, sailColor = 0xf0e4d2) {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.5, metalness: 0.2 });
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 3.0, 6, 10), hullMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.0, 1.0, 0.45);
  hull.position.set(0, 0.2, 0);
  g.add(hull);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.1, 3.5), new THREE.MeshStandardMaterial({ color: 0xb58858, roughness: 0.7 }));
  deck.position.y = 0.44;
  g.add(deck);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.35, 1.15), new THREE.MeshStandardMaterial({ color: 0xe8decb, roughness: 0.6 }));
  cabin.position.set(0, 0.64, -0.25);
  g.add(cabin);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 6.4, 8), new THREE.MeshStandardMaterial({ color: 0x6b5542, roughness: 0.6 }));
  mast.position.set(0, 3.6, 0.15);
  g.add(mast);
  // main sail as a curved triangle
  const sailMat = new THREE.MeshStandardMaterial({ color: sailColor, roughness: 0.82, side: THREE.DoubleSide, emissive: 0x40261a, emissiveIntensity: 0.15 });
  const mainSailGeo = new THREE.BufferGeometry();
  const P = [
    0.05, 6.55, 0.22,
    0.05, 0.95, 0.30,
    0.05, 0.95, -2.25,
    0.45, 3.2, -0.75,
  ];
  mainSailGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  mainSailGeo.setIndex([0, 1, 3, 1, 2, 3]);
  mainSailGeo.computeVertexNormals();
  const mainSail = new THREE.Mesh(mainSailGeo, sailMat);
  g.add(mainSail);
  const jibGeo = new THREE.BufferGeometry();
  const J = [
    0.04, 5.7, 0.32,
    0.04, 0.75, 0.35,
    0.55, 0.8, 0.05,
  ];
  jibGeo.setAttribute('position', new THREE.Float32BufferAttribute(J, 3));
  jibGeo.setIndex([0, 1, 2]);
  jibGeo.computeVertexNormals();
  const jib = new THREE.Mesh(jibGeo, sailMat);
  g.add(jib);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.22), new THREE.MeshBasicMaterial({ color: 0xd1462f, side: THREE.DoubleSide }));
  flag.position.set(0, 6.85, -0.05);
  g.add(flag);
  return g;
}

function buildBird(darkMat) {
  const g = new THREE.Group();
  const geoL = new THREE.BufferGeometry();
  geoL.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0, 0.15,
    -1.0, 0.0, 0.0,
    -0.35, 0.0, -0.35,
  ], 3));
  geoL.setIndex([0, 1, 2]);
  geoL.computeVertexNormals();
  const geoR = geoL.clone();
  geoR.scale(-1, 1, 1);
  const wingL = new THREE.Mesh(geoL, darkMat);
  const wingR = new THREE.Mesh(geoR, darkMat);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), darkMat);
  body.scale.set(0.22, 0.13, 0.5);
  g.add(wingL, wingR, body);
  g.userData.wingL = wingL;
  g.userData.wingR = wingR;
  return g;
}

export class Atmosphere {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'atmosphere';
    scene.add(this.group);

    // ---- sky dome + sun sprites (follow the camera) ----
    this.skyGroup = new THREE.Group();
    this.group.add(this.skyGroup);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: SUN_DIRECTION.clone() },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), this.skyMat);
    this.skyDome.renderOrder = -20;
    this.skyDome.frustumCulled = false;
    this.skyGroup.add(this.skyDome);

    const glowTex = makeGlowTexture(512);
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd6a0,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      opacity: 0.95,
    }));
    this.sunSprite.position.copy(SUN_DIRECTION).multiplyScalar(820);
    this.sunSprite.scale.set(92, 92, 1);
    this.sunSprite.material.opacity = 0.5;
    this.sunSprite.renderOrder = 5;
    this.skyGroup.add(this.sunSprite);

    const streakTex = makeAnamorphicTexture();
    this.streakSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: streakTex,
      color: 0xbcd5ff,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      fog: false,
      opacity: 0.25,
    }));
    this.streakSprite.position.copy(SUN_DIRECTION).multiplyScalar(815);
    this.streakSprite.scale.set(310, 46, 1);
    this.streakSprite.renderOrder = 6;
    this.skyGroup.add(this.streakSprite);

    // ---- ocean ----
    this.oceanGroup = new THREE.Group();
    this.group.add(this.oceanGroup);
    this.oceanMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: SUN_DIRECTION.clone() },
      uSunColor: { value: new THREE.Color(1.0, 0.62, 0.32) },
      uFogWarm: { value: new THREE.Color(0.46, 0.24, 0.15) },
      uFogCool: { value: new THREE.Color(0.07, 0.07, 0.16) },
      uDeep: { value: new THREE.Color(0.008, 0.04, 0.065) },
      },
      vertexShader: OCEAN_VERT,
      fragmentShader: OCEAN_FRAG,
      fog: false,
    });
    const oceanGeo = new THREE.PlaneGeometry(1650, 1900, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    this.ocean = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.ocean.position.set(-19.76 - 825, -0.46, 0);
    this.ocean.frustumCulled = false;
    this.oceanGroup.add(this.ocean);

    // ---- distant world (follows hero along the road) ----
    this.backdrop = new THREE.Group();
    this.group.add(this.backdrop);
    this.boats = [];
    this.birds = [];
    this._buildBackdrop();
  }

  _buildBackdrop() {
    const b = this.backdrop;

    // islands across the bay
    const island1 = buildIsland(31, 145, 24, 82, 0x1a1d35);
    island1.position.set(-520, 0, 300);
    b.add(island1);
    const island2 = buildIsland(77, 105, 22, 70, 0x1f1e38);
    island2.position.set(-650, 0, 230);
    b.add(island2);
    const island3 = buildIsland(115, 200, 26, 100, 0x17192e);
    island3.position.set(-380, 0, 690);
    island3.rotation.y = 0.9;
    b.add(island3);

    // (The suspension bridge was cut from the final backdrop: it hid the sun in the
    //  key compositions. The islands, lighthouse and sailboats keep the bay alive.)

    // lighthouse on a small rock
    const rock = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 6), new THREE.MeshStandardMaterial({ color: 0x20203a, roughness: 1, flatShading: true }));
    rock.scale.set(26, 22, 20);
    rock.position.set(-500, 8, 212);
    b.add(rock);
    this.lighthouse = new THREE.Group();
    const lhBody = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.4, 17, 14), new THREE.MeshStandardMaterial({ color: 0xd9cdbb, roughness: 0.7 }));
    lhBody.position.y = 8.5;
    this.lighthouse.add(lhBody);
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x8e2e25, roughness: 0.65 });
    for (const [y, h] of [[3.2, 2.4], [11.8, 2.2]]) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.20 - y * 0.04, 2.24 - y * 0.04, h, 14), bandMat);
      band.position.y = y;
      this.lighthouse.add(band);
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.5, 16), new THREE.MeshStandardMaterial({ color: 0x282d3a, roughness: 0.5, metalness: 0.5 }));
    gallery.position.y = 17.2;
    this.lighthouse.add(gallery);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 1.7, 14), new THREE.MeshBasicMaterial({ color: 0xffe2a6 }));
    lantern.position.y = 18.3;
    this.lighthouse.add(lantern);
    const lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeGlowTexture(256), color: 0xffc879, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.7,
    }));
    lampGlow.position.y = 18.4;
    lampGlow.scale.set(18, 18, 1);
    this.lighthouse.add(lampGlow);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 2.2, 12), new THREE.MeshStandardMaterial({ color: 0x5c2020, roughness: 0.5 }));
    roof.position.y = 20.2;
    this.lighthouse.add(roof);
    this.lighthouse.position.set(-500, 21, 212);
    b.add(this.lighthouse);

    // rotating lighthouse beam (two long soft cones)
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.lhBeam = new THREE.Group();
    this.lhBeam.position.set(-500, 39.4, 212);
    const beamGeo = new THREE.ConeGeometry(16, 190, 24, 1, true);
    beamGeo.translate(0, -95, 0);
    for (const ang of [0, Math.PI]) {
      const cone = new THREE.Mesh(beamGeo, beamMat);
      cone.rotation.z = Math.PI / 2;
      cone.rotation.y = ang;
      const holder = new THREE.Group();
      holder.rotation.y = ang;
      holder.add(cone);
      this.lhBeam.add(holder);
    }
    // The long additive lighthouse cones read as a giant pale disc at this scale,
    // so only the lantern glow is kept.
    this.lhBeam.visible = false;

    // sailboats
    const boatDefs = [
      { x: -72, z: 85, s: 1.0, rot: 0.6, hull: 0x162230, sail: 0xf1e2cb },
      { x: -130, z: 190, s: 1.25, rot: 1.4, hull: 0x2b1d22, sail: 0xf3d8bb },
      { x: -48, z: 230, s: 0.75, rot: -0.4, hull: 0x13252c, sail: 0xece7df },
      { x: -220, z: 120, s: 1.55, rot: 2.1, hull: 0x1e1d27, sail: 0xf2ddc2 },
    ];
    for (const d of boatDefs) {
      const boat = buildSailboat(d.hull, d.sail);
      boat.position.set(d.x, -0.5, d.z);
      boat.rotation.y = d.rot;
      boat.scale.setScalar(d.s);
      boat.userData.baseY = -0.5;
      boat.userData.phase = Math.random() * 6;
      b.add(boat);
      this.boats.push(boat);
    }

    // birds
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x201827, side: THREE.DoubleSide, fog: true });
    const birdAnchors = [
      { x: -34, y: 21, z: 60, r: 14, speed: 0.25 },
      { x: -62, y: 27, z: 96, r: 20, speed: 0.18 },
      { x: -48, y: 16, z: 35, r: 9, speed: 0.32 },
      { x: -86, y: 33, z: 130, r: 26, speed: 0.14 },
    ];
    for (let i = 0; i < 14; i++) {
      const anchor = birdAnchors[i % birdAnchors.length];
      const bird = buildBird(birdMat);
      const s = 0.7 + Math.random() * 0.6;
      bird.scale.setScalar(s);
      Object.assign(bird.userData, {
        ...anchor,
        phase: (i / 14) * Math.PI * 2 + Math.random() * 1.2,
        wobble: Math.random() * 6,
        flap: 3.8 + Math.random() * 1.5,
      });
      b.add(bird);
      this.birds.push(bird);
    }
  }

  _buildBridge() {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x7a3026, roughness: 0.8, metalness: 0.1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2f1c21, roughness: 0.85 });
    const deckY = 16;
    const z0 = 360;
    const x0 = -300;
    const x1 = -700;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(x0 - x1, 2.2, 8), mat);
    deck.position.set((x0 + x1) / 2, deckY, z0);
    g.add(deck);
    const towerPositions = [-405, -595];
    const towerTop = 68;
    for (const tx of towerPositions) {
      for (const dz of [-5, 5]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(3.2, towerTop - 2, 3.2), mat);
        leg.position.set(tx, towerTop / 2 + 2, z0 + dz);
        g.add(leg);
      }
      for (const y of [32, 50, 67]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 12.5), mat);
        bar.position.set(tx, y, z0);
        g.add(bar);
      }
    }
    // main cables: outer spans + central span
    const cableMat = new THREE.MeshBasicMaterial({ color: 0x4b211d });
    const spans = [
      [x0, towerPositions[0], towerTop - 2, towerTop - 2, 8],
      [towerPositions[0], towerPositions[1], towerTop - 2, towerTop - 2, 30],
      [towerPositions[1], x1, towerTop - 2, towerTop - 2, 8],
    ];
    for (const [a, b, ya, yb, sag] of spans) {
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const x = lerp(a, b, t);
        let y = lerp(ya, yb, t) - Math.sin(t * Math.PI) * sag * 2.2;
        if (a === x0) y = lerp(towerTop - 2, towerTop - 2, t) - Math.sin(t * Math.PI) * 12;
        y = Math.max(y, deckY + 2.5);
        pts.push(new THREE.Vector3(x, y, z0 - 4.2));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 44, 0.42, 5, false), cableMat);
      g.add(tube);
      const tube2 = tube.clone();
      tube2.position.z = 8.4;
      g.add(tube2);
      // vertical suspenders
      for (let i = 1; i < 20; i++) {
        const t = i / 20;
        const x = lerp(a, b, t);
        let y = lerp(ya, yb, t) - Math.sin(t * Math.PI) * sag * 2.2;
        if (a === x0) y = towerTop - 2 - Math.sin(t * Math.PI) * 12;
        y = Math.max(y, deckY + 2.5);
        if (y - deckY > 2.5) {
          for (const dz of [-4.2, 4.2]) {
            const susp = new THREE.Mesh(new THREE.BoxGeometry(0.2, y - deckY, 0.2), cableMat);
            susp.position.set(x, (y + deckY) / 2, z0 + dz);
            g.add(susp);
          }
        }
      }
    }
    // a few tiny lights along the deck
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffc27a });
    for (let i = 0; i < 16; i++) {
      const px = lerp(x0, x1, i / 15);
      const lm = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 5), lightMat);
      lm.position.set(px, deckY + 2.3, z0 + 4.8);
      g.add(lm);
    }
    return g;
  }

  update(dt, time, camera, heroZ) {
    this.skyMat.uniforms.uTime.value = time;
    this.oceanMat.uniforms.uTime.value = time;

    // sky and sun follow the camera so the horizon never runs out
    this.skyGroup.position.copy(camera.position);
    this.oceanGroup.position.z = heroZ;
    this.backdrop.position.z = heroZ;

    // lighthouse beam sweep
    this.lhBeam.rotation.y = time * 0.32;

    for (const boat of this.boats) {
      const p = boat.userData;
      boat.position.y = p.baseY + Math.sin(time * 0.8 + p.phase) * 0.35;
      boat.rotation.z = Math.sin(time * 0.55 + p.phase) * 0.045;
      boat.rotation.x = Math.sin(time * 0.7 + p.phase * 1.3) * 0.025;
    }
    for (const bird of this.birds) {
      const u = bird.userData;
      const ang = time * u.speed + u.phase;
      bird.position.set(
        u.x + Math.cos(ang) * u.r,
        u.y + Math.sin(time * 0.7 + u.wobble) * 1.4,
        u.z + Math.sin(ang) * u.r * 0.7,
      );
      bird.rotation.y = -ang - Math.PI / 2;
      const flap = Math.sin(time * u.flap + u.wobble) * 0.55;
      bird.userData.wingL.rotation.z = flap;
      bird.userData.wingR.rotation.z = -flap;
    }
  }
}

/**
 * Equirectangular environment map for PBR reflections (golden hour sky, dark ground).
 * Must run after the renderer exists.
 */
export function makeEnvironment(renderer) {
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#030817');
  g.addColorStop(0.25, '#12234d');
  g.addColorStop(0.44, '#5d3058');
  g.addColorStop(0.495, '#f6a45d');
  g.addColorStop(0.52, '#8a4838');
  g.addColorStop(0.60, '#211622');
  g.addColorStop(1, '#05070c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  const sx = 860, sy = 238;
  const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, 190);
  rg.addColorStop(0, 'rgba(255,248,232,1)');
  rg.addColorStop(0.07, 'rgba(255,224,178,0.98)');
  rg.addColorStop(0.22, 'rgba(255,152,82,0.55)');
  rg.addColorStop(1, 'rgba(255,130,70,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(sx - 210, sy - 210, 420, 420);
  const cg = ctx.createRadialGradient(130, 250, 0, 130, 250, 250);
  cg.addColorStop(0, 'rgba(85,135,255,0.45)');
  cg.addColorStop(1, 'rgba(85,135,255,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, 380, 512);
  // dark silhouette skyline on one side for longer reflections
  ctx.fillStyle = 'rgba(8,10,18,0.65)';
  for (let i = 0; i < 40; i++) {
    const x = 280 + i * 15;
    const h = 20 + Math.abs(Math.sin(i * 2.3) * 55) + (i % 5) * 8;
    ctx.fillRect(x, 260 - h, 11, h);
  }
  const tex = canvasTexture(c, { wrap: false, aniso: 4 });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(tex);
  pmrem.dispose();
  tex.dispose();
  return envRT.texture;
}
