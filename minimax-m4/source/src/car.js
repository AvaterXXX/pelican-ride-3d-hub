// 敞篷跑车：程序化建模（车身侧板/车门可开合/内饰/方向盘/车灯/车轮）+ 动画
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, lerp, smoothstep } from './util.js';
import { makeBlobTexture, makeGlowTexture } from './fx.js';

const V3 = THREE.Vector3;
export const CAR_WHEEL_R = 0.36;
const UP = new V3(0, 1, 0);
const v = (x, y, z) => new V3(x, y, z);

function profileGeo(pts, depth, bevel = 0) {
  const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6, steps: 1 });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}
// 轮拱：从后侧经顶部到前侧
function arch(zc, r, yc = 0.36, y0 = 0.24, n = 14) {
  const a0 = Math.asin((y0 - yc) / r);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = lerp(a0, Math.PI - a0, i / n);
    pts.push([zc + r * Math.cos(a), yc + r * Math.sin(a)]);
  }
  return pts;
}
function tube(a, b, r, mat, radial = 10) {
  const dir = new V3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, radial, 1), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  m.castShadow = true;
  return m;
}
function box(w, h, d, mat, x, y, z, r = 0) {
  const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function buildCarWheel(M, side) {
  const g = new THREE.Group();
  const tire = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.11, 12, 30).rotateY(Math.PI / 2), M.tire);
  const wall = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.013, 6, 30).rotateY(Math.PI / 2), M.white);
  wall.position.x = side * 0.1;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.15, 20).rotateZ(Math.PI / 2), M.dark);
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.BoxGeometry(0.02, 0.16, 0.035);
    s.translate(side * 0.085, 0.085, 0);
    s.rotateX((i / 5) * Math.PI * 2);
    parts.push(s);
  }
  const spokes = new THREE.Mesh(mergeGeometries(parts), M.spoke);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.03, 0.06, 0.06), M.chrome);
  cap.position.x = side * 0.095;
  const blur = new THREE.Mesh(new THREE.CircleGeometry(0.19, 24).rotateY(Math.PI / 2), M.blur);
  blur.position.x = side * 0.088;
  for (const m of [tire, rim, spokes]) m.castShadow = true;
  g.add(tire, wall, rim, spokes, cap, blur);
  return g;
}

export class Car {
  constructor() {
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.body = new THREE.Group();
    this.root.add(this.body);
    const M = (this.M = {
      paint: new THREE.MeshPhysicalMaterial({ color: 0xb5121b, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.22, envMapIntensity: 1.0 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xe6e9ee, metalness: 1, roughness: 0.14, envMapIntensity: 1.5 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.6, metalness: 0.4 }),
      tire: new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.92 }),
      white: new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 }),
      stripe: new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.4, metalness: 0.2 }),
      leather: new THREE.MeshStandardMaterial({ color: 0xb5743c, roughness: 0.55 }),
      carpet: new THREE.MeshStandardMaterial({ color: 0x3a1216, roughness: 0.95 }),
      dash: new THREE.MeshStandardMaterial({ color: 0x1c1a1c, roughness: 0.5 }),
      glass: new THREE.MeshPhysicalMaterial({ color: 0xa8c8d8, transparent: true, opacity: 0.2, roughness: 0.2, metalness: 0, envMapIntensity: 1.0, side: THREE.DoubleSide, depthWrite: false }),
      headLens: new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 1 }),
      tail: new THREE.MeshStandardMaterial({ color: 0xc0101a, emissive: 0xff1408, emissiveIntensity: 1.5 }),
      gauge: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xffb040, emissiveIntensity: 1.2 }),
      spoke: new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 1, roughness: 0.25, transparent: true, opacity: 1 }),
      blur: new THREE.MeshBasicMaterial({ color: 0xaeb2b8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      flame: new THREE.MeshBasicMaterial({ color: 0x66aaff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    });
    const b = this.body;
    const A = 0.42, B = 0.82;
    // 车身：中央体 + 两侧板 + 车门
    const centerPts = [[-2.22, 0.3], [-2.27, 0.48], [-2.24, 0.7], [-2.05, 0.79], [-0.62, 0.86], [-0.58, 0.34], [1.2, 0.34], [1.26, 0.87], [2.12, 0.81], [2.25, 0.7], [2.26, 0.42], [2.12, 0.28], [1.95, 0.24], ...arch(1.3, 0.43), ...arch(-1.4, 0.43), [-2.1, 0.26]];
    const center = new THREE.Mesh(profileGeo(centerPts, 1.6), M.paint);
    center.castShadow = center.receiveShadow = true;
    b.add(center);
    const frontPts = [[-2.22, 0.3], [-2.27, 0.48], [-2.24, 0.7], [-2.05, 0.79], [-0.62, 0.86], [-A, 0.863], [-A, 0.24], ...arch(-1.4, 0.43), [-2.1, 0.26]];
    const rearPts = [[B, 0.24], [B, 0.88], [1.3, 0.87], [2.12, 0.81], [2.25, 0.7], [2.26, 0.42], [2.12, 0.28], [1.95, 0.24], ...arch(1.3, 0.43)];
    const doorPts = [[-A, 0.24], [B, 0.24], [B, 0.88], [-A, 0.863]];
    const fGeo = profileGeo(frontPts, 0.12, 0.02), rGeo = profileGeo(rearPts, 0.12, 0.02), dGeo = profileGeo(doorPts, 0.12, 0.02);
    this.doors = [];
    for (const s of [-1, 1]) {
      const fm = new THREE.Mesh(fGeo, M.paint), rm = new THREE.Mesh(rGeo, M.paint);
      fm.position.x = rm.position.x = s * 0.84;
      fm.castShadow = rm.castShadow = fm.receiveShadow = rm.receiveShadow = true;
      b.add(fm, rm);
      b.add(box(0.025, 0.5, 0.36, M.leather, s * 0.745, 0.6, 1.01));
      const door = new THREE.Group();
      door.position.set(s * 0.84, 0, -A);
      const dm = new THREE.Mesh(dGeo, M.paint);
      dm.position.z = (A + B) / 2;
      dm.castShadow = dm.receiveShadow = true;
      door.add(dm);
      door.add(box(0.025, 0.5, 1.18, M.leather, -s * 0.095, 0.6, (A + B) / 2));
      door.add(box(0.03, 0.03, 0.13, M.chrome, s * 0.085, 0.78, B - A - 0.2));
      b.add(door);
      this.doors.push(door);
    }
    // 底盘暗箱（挡住轮拱处的通透）
    b.add(box(1.2, 0.5, 1.55, M.dark, 0, 0.47, -1.42));
    b.add(box(1.2, 0.5, 0.95, M.dark, 0, 0.47, 1.72));
    // 内饰
    b.add(box(1.58, 0.02, 1.78, M.carpet, 0, 0.345, 0.31));
    b.add(box(1.56, 0.26, 0.26, M.dash, 0, 0.74, -0.47, 0.05));
    b.add(box(1.5, 0.015, 0.02, M.chrome, 0, 0.7, -0.335));
    for (const sx of [-0.07, 0.07]) {
      const g = new THREE.Mesh(new THREE.CircleGeometry(0.052, 20), M.gauge);
      g.position.set(-0.42 + sx, 0.79, -0.338);
      b.add(g);
    }
    b.add(box(0.2, 0.06, 0.01, M.gauge, 0, 0.76, -0.338));
    for (const s of [-1, 1]) {
      b.add(box(0.5, 0.13, 0.5, M.leather, s * 0.42, 0.47, 0.46, 0.05));
      const back = box(0.5, 0.56, 0.13, M.leather, s * 0.42, 0.79, 0.77, 0.05);
      back.rotation.x = 0.2;
      b.add(back);
      b.add(box(0.24, 0.14, 0.09, M.leather, s * 0.42, 1.1, 0.84, 0.04));
    }
    b.add(box(1.5, 0.13, 0.42, M.leather, 0, 0.47, 1.0, 0.05));
    b.add(box(1.5, 0.46, 0.12, M.leather, 0, 0.72, 1.17, 0.05));
    b.add(box(0.22, 0.2, 0.95, M.dash, 0, 0.44, 0.3, 0.04));
    b.add(tube(v(0, 0.5, 0.05), v(0, 0.68, 0.0), 0.012, M.chrome, 8));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), M.chrome);
    knob.position.set(0, 0.69, 0);
    b.add(knob);
    // 方向盘
    b.add(tube(v(-0.42, 0.76, -0.42), v(-0.42, 0.87, -0.24), 0.02, M.dark, 8));
    this.wheelGroup = new THREE.Group();
    this.wheelGroup.position.set(-0.42, 0.88, -0.22);
    this.wheelGroup.rotation.x = -0.42;
    b.add(this.wheelGroup);
    this.wheelSpin = new THREE.Group();
    this.wheelGroup.add(this.wheelSpin);
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.017, 10, 36), M.dark);
    sw.castShadow = true;
    this.wheelSpin.add(sw);
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.012), M.chrome);
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      sp.position.set(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0);
      sp.rotation.z = a;
      this.wheelSpin.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 14).rotateX(Math.PI / 2), M.chrome);
    this.wheelSpin.add(hub);
    // 风挡
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.5), M.glass);
    glass.position.set(0, 1.065, -0.46);
    glass.rotation.x = 0.688;
    glass.renderOrder = 5;
    b.add(glass);
    b.add(tube(v(-0.82, 1.258, -0.301), v(0.82, 1.258, -0.301), 0.016, M.chrome, 8));
    b.add(tube(v(-0.84, 0.87, -0.62), v(0.84, 0.87, -0.62), 0.016, M.chrome, 8));
    for (const s of [-1, 1]) b.add(tube(v(s * 0.84, 0.87, -0.62), v(s * 0.82, 1.258, -0.301), 0.018, M.chrome, 8));
    b.add(box(0.2, 0.06, 0.03, M.dark, 0, 1.2, -0.33, 0.012));
    // 引擎盖隆起与赛车条纹
    const scoop = box(0.46, 0.07, 0.75, M.paint, 0, 0.845, -1.3, 0.03);
    scoop.rotation.x = -0.0435;
    b.add(scoop);
    for (const s of [-1, 1]) {
      const s1 = box(0.2, 0.008, 1.4, M.stripe, s * 0.24, 0.831, -1.33);
      s1.rotation.x = -0.0435;
      s1.castShadow = false;
      const s2 = box(0.2, 0.008, 0.86, M.stripe, s * 0.24, 0.845, 1.69);
      s2.rotation.x = 0.07;
      s2.castShadow = false;
      b.add(s1, s2);
      // 后视镜
      const mir = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.075, 0.05, 0.03), M.chrome);
      mir.position.set(s * 1.0, 0.94, -0.5);
      b.add(mir, tube(v(s * 0.9, 0.89, -0.5), v(s * 0.99, 0.93, -0.5), 0.01, M.chrome, 6));
    }
    // 车头
    b.add(box(1.0, 0.2, 0.06, M.dark, 0, 0.52, -2.262));
    for (let i = 0; i < 3; i++) b.add(box(0.98, 0.012, 0.02, M.chrome, 0, 0.46 + i * 0.06, -2.295));
    b.add(box(1.9, 0.11, 0.16, M.chrome, 0, 0.31, -2.3, 0.04));
    this.headFlares = [];
    this.beams = [];
    const glow = makeGlowTexture();
    for (const s of [-1, 1]) {
      const hs = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.1, 20).rotateX(Math.PI / 2), M.chrome);
      hs.position.set(s * 0.7, 0.56, -2.27);
      hs.castShadow = true;
      const hl = new THREE.Mesh(new THREE.CircleGeometry(0.095, 20).rotateY(Math.PI), M.headLens);
      hl.position.set(s * 0.7, 0.56, -2.322);
      b.add(hs, hl);
      const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0cc, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      fl.position.set(s * 0.7, 0.56, -2.38);
      fl.scale.set(2.2, 2.2, 1);
      b.add(fl);
      this.headFlares.push(fl);
      // 光束
      const cg = new THREE.ConeGeometry(1.7, 10, 16, 1, true);
      cg.rotateX(Math.PI / 2);
      cg.translate(0, 0, -5);
      const cp = cg.attributes.position;
      const cc = new Float32Array(cp.count * 3);
      for (let i = 0; i < cp.count; i++) {
        const t = 1 - clamp(-cp.getZ(i) / 10, 0, 1);
        cc[i * 3] = cc[i * 3 + 1] = cc[i * 3 + 2] = t * t;
      }
      cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
      const cone = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xfff0cc, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      cone.position.set(s * 0.7, 0.5, -2.3);
      cone.rotation.x = -0.03;
      cone.renderOrder = 8;
      b.add(cone);
      this.headFlares.push(cone);
      this.beams.push(cone);
      // 尾灯
      b.add(box(0.44, 0.11, 0.05, M.tail, s * 0.6, 0.62, 2.262, 0.02));
      const tf = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff2a1a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      tf.position.set(s * 0.6, 0.62, 2.32);
      tf.scale.set(1.3, 1.3, 1);
      b.add(tf);
      this.headFlares.push(tf);
      // 排气管与氮气火焰
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 12).rotateX(Math.PI / 2), M.chrome);
      ex.position.set(s * 0.52, 0.26, 2.3);
      b.add(ex);
      const fg = new THREE.ConeGeometry(0.07, 0.9, 10, 1, true);
      fg.rotateX(-Math.PI / 2);
      fg.translate(0, 0, 0.45);
      const flame = new THREE.Mesh(fg, M.flame);
      flame.position.set(s * 0.52, 0.26, 2.4);
      b.add(flame);
      this.flames = this.flames || [];
      this.flames.push(flame);
    }
    b.add(box(1.9, 0.11, 0.16, M.chrome, 0, 0.31, 2.3, 0.04));
    const pcv = document.createElement('canvas');
    pcv.width = 256;
    pcv.height = 84;
    const pg = pcv.getContext('2d');
    pg.fillStyle = '#f4f1e6';
    pg.fillRect(0, 0, 256, 84);
    pg.strokeStyle = '#222';
    pg.lineWidth = 5;
    pg.strokeRect(4, 4, 248, 76);
    pg.fillStyle = '#1a1a1a';
    pg.font = '900 46px "Microsoft YaHei","PingFang SC",sans-serif';
    pg.textAlign = 'center';
    pg.textBaseline = 'middle';
    pg.fillText('鹈鹕·88888', 128, 44);
    const ptex = new THREE.CanvasTexture(pcv);
    ptex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.15), new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.6 }));
    plate.position.set(0, 0.5, 2.268);
    b.add(plate);
    // 天线与小旗
    b.add(tube(v(0.78, 0.86, 1.5), v(0.78, 1.78, 1.62), 0.006, M.chrome, 5));
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, -0.16, 0, 0, -0.08, 0.32]), 3));
    fgeo.computeVertexNormals();
    this.pennant = new THREE.Mesh(fgeo, new THREE.MeshStandardMaterial({ color: 0xf2c230, side: THREE.DoubleSide, roughness: 0.7 }));
    this.pennant.position.set(0.78, 1.78, 1.62);
    b.add(this.pennant);
    // 车灯
    this.headSpot = new THREE.SpotLight(0xfff0cc, 0, 110, 0.46, 0.85, 0.6);
    this.headSpot.position.set(0, 0.62, -2.1);
    this.headSpot.target.position.set(0, 0.1, -42);
    b.add(this.headSpot, this.headSpot.target);
    // 车轮
    this.frontSteer = [];
    this.wheelSpins = [];
    for (const [x, z, front] of [[-0.78, -1.4, true], [0.78, -1.4, true], [-0.78, 1.3, false], [0.78, 1.3, false]]) {
      const st = new THREE.Group();
      st.position.set(x, CAR_WHEEL_R, z);
      const sp = buildCarWheel(M, Math.sign(x));
      st.add(sp);
      this.root.add(st);
      if (front) this.frontSteer.push(st);
      this.wheelSpins.push(sp);
    }
    // 车内机位锚点
    this.anchors = {
      driver: new THREE.Object3D(), passenger: new THREE.Object3D(), rear: new THREE.Object3D(), hood: new THREE.Object3D(),
    };
    this.anchors.driver.position.set(-0.42, 1.56, 0.5);
    this.anchors.passenger.position.set(0.55, 1.3, 0.75);
    this.anchors.rear.position.set(0.35, 1.4, 1.3);
    this.anchors.hood.position.set(0, 1.02, -1.0);
    for (const k in this.anchors) b.add(this.anchors[k]);
    // 地面软阴影
    this.blob = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: makeBlobTexture(), transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    );
    this.blob.scale.set(2.7, 1, 5.4);
    this.blob.position.y = 0.02;
    this.blob.renderOrder = 2;
    this.root.add(this.blob);
    this.time = 0;
  }

  setPaint(hex) {
    this.M.paint.color.set(hex);
  }

  // 车内视角：隐藏车灯光束锥体（从车里看它会糊在风挡上）
  setInterior(on) {
    for (const c of this.beams) c.visible = !on;
  }

  update(dt, s) {
    this.time += dt;
    this.body.rotation.z = s.roll;
    this.body.rotation.x = s.pitch;
    this.body.position.y = s.bounce;
    this.body.position.x = s.shake ? (Math.random() - 0.5) * s.shake : 0;
    this.doors[0].rotation.y = -s.door * 1.2;
    this.doors[1].rotation.y = s.door * 1.2;
    for (const w of this.frontSteer) w.rotation.y = -s.steer * 0.5;
    for (const w of this.wheelSpins) w.rotation.x = -s.wheel;
    this.wheelSpin.rotation.z = -s.steer * 2.4;
    const fade = smoothstep(8, 30, Math.abs(s.v));
    this.M.spoke.opacity = 1 - fade * 0.85;
    this.M.blur.opacity = fade * 0.4;
    // 灯罩亮度随夜色走：白天只留一点，夜里才刺眼（s.beam = 灯光 × 夜色系数）
    this.M.headLens.emissiveIntensity = 0.5 + s.lights * 1.0 + s.beam * 3.6;
    this.M.tail.emissiveIntensity = 1.2 + s.lights * 2.5 + s.brake * 9;
    // 衰减很缓的聚光：近处不过曝，夜里才明显（s.beam = 灯光 × 夜色系数）
    this.headSpot.intensity = 1.2 * s.lights + 4.8 * s.beam;
    for (const f of this.headFlares) {
      // 白天只留一点光晕，夜里才明显
      if (f.isSprite) f.material.opacity = f.material.color.r > 0.9 && f.material.color.g < 0.5 ? s.beam * 0.6 + s.brake * 0.4 : s.beam * s.beam * 0.7 + s.lights * 0.05;
      else f.material.opacity = s.beam * s.beam * 0.1;
    }
    const fl = s.nitro ? 0.75 + Math.random() * 0.25 : 0;
    this.M.flame.opacity = fl;
    for (const f of this.flames) f.scale.set(1 + Math.random() * 0.3, 1 + Math.random() * 0.3, 0.7 + Math.random() * 0.9);
    this.pennant.rotation.y = Math.sin(this.time * 9) * 0.35 * clamp(s.v / 15, 0.15, 1) + 0.25;
  }

  // 方向盘左右握点（车身坐标）
  getWheelGrips(outL, outR) {
    this.wheelGroup.updateMatrix();
    this.wheelSpin.updateMatrix();
    _m.multiplyMatrices(this.wheelGroup.matrix, this.wheelSpin.matrix);
    outL.set(-0.185, 0, 0).applyMatrix4(_m);
    outR.set(0.185, 0, 0).applyMatrix4(_m);
  }
}
const _m = new THREE.Matrix4();
