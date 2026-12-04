// 自行车：程序化建模 + 动画（车轮、脚踏、转向、翘头/翘尾、兔跳、停车架）
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep } from './util.js';
import { makeBlobTexture } from './fx.js';

const V3 = THREE.Vector3;
export const WHEEL_R = 0.335;
const UP = new V3(0, 1, 0);
const v = (x, y, z) => new V3(x, y, z);

function tube(a, b, r, mat, radial = 10) {
  const dir = new V3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, radial, 1), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = true;
  return m;
}

function buildWheel(M) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R - 0.035, 0.035, 10, 40).rotateY(Math.PI / 2), M.tire);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R - 0.078, 0.013, 6, 40).rotateY(Math.PI / 2), M.chrome);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10).rotateZ(Math.PI / 2), M.chrome);
  const parts = [];
  const L = WHEEL_R - 0.08;
  for (let i = 0; i < 14; i++) {
    const s = new THREE.CylinderGeometry(0.0035, 0.0035, L, 4);
    s.translate(0, L / 2 + 0.015, 0);
    s.rotateZ((i % 2 ? 1 : -1) * 0.09);
    s.rotateX((i / 14) * Math.PI * 2);
    parts.push(s);
  }
  const spokes = new THREE.Mesh(mergeGeometries(parts), M.spoke);
  const refl = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.05, 0.1), M.reflector);
  refl.position.set(0, 0.2, 0);
  const blur = new THREE.Mesh(new THREE.CircleGeometry(WHEEL_R - 0.07, 28).rotateY(Math.PI / 2), M.blur);
  for (const m of [tire, rim, hub, spokes, refl]) {
    m.castShadow = true;
    g.add(m);
  }
  g.add(blur);
  return g;
}

function fender(z, a0, a1, mat) {
  const g = new THREE.TorusGeometry(WHEEL_R + 0.035, 0.024, 6, 24, a1 - a0);
  g.rotateZ(a0);
  g.rotateY(Math.PI / 2);
  g.scale(2.4, 1, 1);
  const m = new THREE.Mesh(g, mat);
  m.position.set(0, WHEEL_R, z);
  m.castShadow = true;
  return m;
}

export class Bike {
  constructor() {
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.hop = new THREE.Group();
    this.lean = new THREE.Group();
    this.pitchRear = new THREE.Group();
    this.pitchFront = new THREE.Group();
    this.frame = new THREE.Group();
    this.root.add(this.hop);
    this.hop.add(this.lean);
    this.lean.add(this.pitchRear);
    this.pitchRear.add(this.pitchFront);
    this.pitchFront.add(this.frame);
    const ZR = 0.54, ZF = -0.56;
    this.pitchRear.position.set(0, 0, ZR);
    this.pitchFront.position.set(0, 0, ZF - ZR);
    this.frame.position.set(0, 0, -ZF);

    const M = (this.M = {
      paint: new THREE.MeshPhysicalMaterial({ color: 0xc4161c, metalness: 0.5, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, envMapIntensity: 1.1 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xdfe3e8, metalness: 1, roughness: 0.18, envMapIntensity: 1.3 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x15151a, roughness: 0.9 }),
      leather: new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.6 }),
      cream: new THREE.MeshPhysicalMaterial({ color: 0xf1e6c8, metalness: 0.1, roughness: 0.35, clearcoat: 0.8, side: THREE.DoubleSide }),
      wicker: new THREE.MeshStandardMaterial({ color: 0xb98a4e, roughness: 0.9, side: THREE.DoubleSide }),
      dark: new THREE.MeshStandardMaterial({ color: 0x222226, roughness: 0.6, metalness: 0.5 }),
      spoke: new THREE.MeshStandardMaterial({ color: 0xcfd3d8, metalness: 0.9, roughness: 0.3, transparent: true, opacity: 1 }),
      blur: new THREE.MeshBasicMaterial({ color: 0xb8bcc2, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      reflector: new THREE.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 0.6, roughness: 0.3 }),
      headLens: new THREE.MeshStandardMaterial({ color: 0xfff3cf, emissive: 0xffe2a0, emissiveIntensity: 1 }),
      tail: new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff1a00, emissiveIntensity: 1.5 }),
      fish: new THREE.MeshStandardMaterial({ color: 0x8fb7c9, metalness: 0.6, roughness: 0.35 }),
    });
    const f = this.frame;
    const bb = v(0, 0.29, 0.12), seatTop = v(0, 0.8, 0.26), headTop = v(0, 0.9, -0.36), headBot = v(0, 0.74, -0.41);
    const rearAxle = v(0, WHEEL_R, 0.54), frontAxle = v(0, WHEEL_R, -0.56);
    // 车架
    f.add(tube(bb, seatTop, 0.019, M.paint));
    f.add(tube(v(0, 0.77, 0.255), v(0, 0.875, -0.362), 0.017, M.paint));
    f.add(tube(bb, headBot, 0.021, M.paint));
    f.add(tube(headBot, headTop, 0.024, M.paint));
    for (const s of [-1, 1]) {
      f.add(tube(v(s * 0.03, 0.29, 0.12), v(s * 0.062, WHEEL_R, 0.54), 0.011, M.paint));
      f.add(tube(v(s * 0.02, 0.74, 0.25), v(s * 0.062, WHEEL_R, 0.54), 0.01, M.paint));
    }
    f.add(tube(seatTop, v(0, 0.86, 0.275), 0.013, M.chrome));
    const saddle = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12).scale(0.105, 0.036, 0.15), M.leather);
    saddle.position.set(0, 0.875, 0.285);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.045, 0.03, 0.09), M.leather);
    nose.position.set(0, 0.872, 0.165);
    saddle.castShadow = nose.castShadow = true;
    f.add(saddle, nose);
    // 后轮、挡泥板、链条
    this.rearWheel = buildWheel(M);
    this.rearWheel.position.copy(rearAxle);
    f.add(this.rearWheel);
    f.add(fender(0.54, 0.26, 2.62, M.cream));
    f.add(tube(v(0.055, 0.29 + 0.083, 0.12), v(0.055, WHEEL_R + 0.035, 0.54), 0.004, M.dark, 4));
    f.add(tube(v(0.055, 0.29 - 0.083, 0.12), v(0.055, WHEEL_R - 0.035, 0.54), 0.004, M.dark, 4));
    const cog = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 14).rotateZ(Math.PI / 2), M.chrome);
    cog.position.set(0.055, WHEEL_R, 0.54);
    f.add(cog);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.02), M.tail);
    tail.position.set(0, 0.67, 0.9);
    f.add(tail);
    // 曲柄与脚踏
    this.crank = new THREE.Group();
    this.crank.position.copy(bb);
    f.add(this.crank);
    this.crank.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8).rotateZ(Math.PI / 2), M.chrome));
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.006, 28).rotateZ(Math.PI / 2), M.chrome);
    ring.position.x = 0.055;
    ring.castShadow = true;
    this.crank.add(ring);
    this.crank.add(tube(v(0.06, 0, 0), v(0.06, 0, -0.16), 0.011, M.chrome));
    this.crank.add(tube(v(-0.06, 0, 0), v(-0.06, 0, 0.16), 0.011, M.chrome));
    const pedalGeo = new THREE.BoxGeometry(0.1, 0.02, 0.075);
    this.pedalR = new THREE.Group();
    this.pedalR.position.set(0.125, 0, -0.16);
    this.pedalL = new THREE.Group();
    this.pedalL.position.set(-0.125, 0, 0.16);
    for (const p of [this.pedalR, this.pedalL]) {
      const m = new THREE.Mesh(pedalGeo, M.dark);
      m.castShadow = true;
      p.add(m);
      this.crank.add(p);
    }
    // 停车架
    this.kick = new THREE.Group();
    this.kick.position.set(-0.045, 0.3, 0.42);
    this.kick.add(tube(v(0, 0, 0), v(0, -0.34, 0), 0.008, M.chrome, 6));
    f.add(this.kick);

    // 转向组件（前叉、前轮、车把、车筐、车灯、车铃）
    this.steer = new THREE.Group();
    this.steer.position.copy(headBot);
    f.add(this.steer);
    this.steerAxis = headTop.clone().sub(headBot).normalize();
    const P = (p) => p.clone().sub(headBot);
    for (const s of [-1, 1]) this.steer.add(tube(P(v(s * 0.05, 0.7, -0.42)), P(v(s * 0.062, WHEEL_R, -0.56)), 0.012, M.paint));
    this.steer.add(tube(P(v(-0.062, 0.705, -0.415)), P(v(0.062, 0.705, -0.415)), 0.014, M.paint));
    this.steer.add(tube(P(headTop), P(v(0, 0.99, -0.33)), 0.013, M.chrome));
    this.steer.add(tube(P(v(-0.27, 1.0, -0.29)), P(v(0.27, 1.0, -0.29)), 0.012, M.chrome));
    for (const s of [-1, 1]) this.steer.add(tube(P(v(s * 0.19, 1.0, -0.29)), P(v(s * 0.29, 1.0, -0.29)), 0.019, M.leather));
    this.gripL = new THREE.Object3D();
    this.gripL.position.copy(P(v(-0.25, 1.0, -0.29)));
    this.gripR = new THREE.Object3D();
    this.gripR.position.copy(P(v(0.25, 1.0, -0.29)));
    this.steer.add(this.gripL, this.gripR);
    this.frontWheel = buildWheel(M);
    this.frontWheel.position.copy(P(frontAxle));
    this.steer.add(this.frontWheel);
    const ff = fender(-0.56, 0.5, 2.85, M.cream);
    ff.position.copy(P(ff.position));
    this.steer.add(ff);
    // 车筐 + 鱼
    const basket = new THREE.Group();
    basket.position.copy(P(v(0, 0.93, -0.55)));
    const bw = 0.34, bh = 0.2, bd = 0.24, t = 0.012;
    const box = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.wicker);
      m.position.set(x, y, z);
      m.castShadow = true;
      basket.add(m);
    };
    box(bw, t, bd, 0, -bh / 2, 0);
    box(bw, bh, t, 0, 0, bd / 2);
    box(bw, bh, t, 0, 0, -bd / 2);
    box(t, bh, bd, bw / 2, 0, 0);
    box(t, bh, bd, -bw / 2, 0, 0);
    const fish = new THREE.Group();
    const fb = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10).scale(0.032, 0.05, 0.12), M.fish);
    const ft = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 4).scale(1, 1, 0.25), M.fish);
    ft.position.z = 0.14;
    ft.rotation.x = Math.PI / 2;
    fish.add(fb, ft);
    fish.position.set(0.03, 0.03, 0.02);
    fish.rotation.set(-1.0, 0.3, 0.2);
    basket.add(fish);
    this.steer.add(basket);
    this.steer.add(tube(P(v(0, 0.99, -0.33)), P(v(0, 0.84, -0.45)), 0.008, M.chrome, 6));
    // 车灯
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.04, 0.07, 14).rotateX(Math.PI / 2), M.chrome);
    lamp.position.copy(P(v(0, 0.79, -0.69)));
    lamp.castShadow = true;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16).rotateY(Math.PI), M.headLens);
    lens.position.copy(P(v(0, 0.79, -0.727)));
    this.steer.add(lamp, lens);
    this.headSpot = new THREE.SpotLight(0xffe6b0, 0, 40, 0.5, 0.7, 0.6);
    this.headSpot.position.copy(P(v(0, 0.79, -0.74)));
    this.headSpot.target.position.copy(P(v(0, 0.0, -14)));
    this.steer.add(this.headSpot, this.headSpot.target);
    // 车铃
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8).scale(1, 0.7, 1), M.chrome);
    bell.position.copy(P(v(-0.15, 1.03, -0.29)));
    this.steer.add(bell);
    this.bell = bell;

    // 地面软阴影
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, depthWrite: false, opacity: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    this.blob.scale.set(1.1, 1, 2.3);
    this.blob.position.y = 0.02;
    this.blob.renderOrder = 2;
    this.root.add(this.blob);
  }

  update(dt, s) {
    this.lean.rotation.z = -s.lean;
    this.pitchRear.rotation.x = s.wheelie;
    this.pitchFront.rotation.x = -s.stoppie;
    this.hop.position.y = s.alt;
    this.hop.rotation.x = s.hopPitch || 0;
    this.steer.quaternion.setFromAxisAngle(this.steerAxis, -s.steer);
    this.frontWheel.rotation.x = this.rearWheel.rotation.x = -s.wheel;
    this.crank.rotation.x = -s.crank;
    this.pedalR.rotation.x = this.pedalL.rotation.x = s.crank;
    this.kick.rotation.set(lerp(-1.35, 0, s.parked), 0, lerp(0, -0.42, s.parked));
    const fade = smoothstep(4, 16, Math.abs(s.v));
    this.M.spoke.opacity = 1 - fade * 0.75;
    this.M.blur.opacity = fade * 0.35;
    this.M.headLens.emissiveIntensity = 1 + s.headlight * 3.5;
    this.headSpot.intensity = s.headlight * 4.5;
    this.blob.material.opacity = 0.45 * (1 - clamp(s.alt / 3, 0, 1));
  }

  // 车把握点（车架坐标）
  getGrips(outL, outR) {
    this.steer.updateMatrix();
    outL.copy(this.gripL.position).applyMatrix4(this.steer.matrix);
    outR.copy(this.gripR.position).applyMatrix4(this.steer.matrix);
  }

  // 脚踏位置（车架坐标，脚踝略高于踏板）
  getPedals(outL, outR) {
    this.crank.updateMatrix();
    outL.copy(this.pedalL.position).applyMatrix4(this.crank.matrix);
    outR.copy(this.pedalR.position).applyMatrix4(this.crank.matrix);
    outL.y += 0.04;
    outR.y += 0.04;
  }
}
