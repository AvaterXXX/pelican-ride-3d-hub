// 特效：贴图生成、粒子（烟尘/火花）、速度线、镜头光晕
import * as THREE from 'three';
import { clamp, lerp, damp, smoothstep, mulberry32 } from './util.js';

function canvasTex(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeBlobTexture() {
  return canvasTex(128, (g, S) => {
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.8)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.38)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  });
}

export function makeGlowTexture() {
  return canvasTex(128, (g, S) => {
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  });
}

export function makeRingTexture() {
  return canvasTex(128, (g, S) => {
    const gr = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.7, 'rgba(255,255,255,0.5)');
    gr.addColorStop(0.86, 'rgba(255,255,255,0.2)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  });
}

export function makeHexTexture() {
  return canvasTex(128, (g, S) => {
    g.translate(S / 2, S / 2);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const x = Math.cos(a) * S * 0.4, y = Math.sin(a) * S * 0.4;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 3;
    g.stroke();
  });
}

// ---------------------------------------------------------------- 粒子
export class Particles {
  constructor(scene, max = 360, additive = false) {
    this.max = max;
    this.cursor = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max).fill(1e6);
    this.life = new Float32Array(max).fill(1);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.aSize = new Float32Array(max);
    this.aAlpha = new Float32Array(max);
    this.aColor = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.aSize, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.aAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.aColor, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 }, uTint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: /* glsl */ `
        attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
        uniform float uScale; varying float vAlpha; varying vec3 vColor;
        void main() {
          vAlpha = aAlpha; vColor = aColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(aSize * uScale / max(-mv.z, 0.2), 420.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uTint; varying float vAlpha; varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = smoothstep(1.0, 0.1, d) * vAlpha;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vColor * uTint, a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, life, size0, size1, r, g, b, alpha, drag = 1.5, grav = 0) {
    const i = this.cursor;
    this.cursor = (i + 1) % this.max;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx;
    this.vel[i * 3 + 1] = vy;
    this.vel[i * 3 + 2] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.s0[i] = size0;
    this.s1[i] = size1;
    this.a0[i] = alpha;
    this.drag[i] = drag;
    this.grav[i] = grav;
    this.aColor[i * 3] = r;
    this.aColor[i * 3 + 1] = g;
    this.aColor[i * 3 + 2] = b;
  }

  update(dt, pointScale) {
    this.mat.uniforms.uScale.value = pointScale;
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) {
        this.aAlpha[i] = 0;
        this.aSize[i] = 0;
        continue;
      }
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) {
        this.aAlpha[i] = 0;
        this.aSize[i] = 0;
        continue;
      }
      const k = Math.exp(-this.drag[i] * dt);
      const o = i * 3;
      this.vel[o] *= k;
      this.vel[o + 1] = this.vel[o + 1] * k - this.grav[i] * dt;
      this.vel[o + 2] *= k;
      this.pos[o] += this.vel[o] * dt;
      this.pos[o + 1] += this.vel[o + 1] * dt;
      this.pos[o + 2] += this.vel[o + 2] * dt;
      const e = 1 - (1 - t) * (1 - t);
      this.aSize[i] = lerp(this.s0[i], this.s1[i], e);
      this.aAlpha[i] = this.a0[i] * (1 - t) * Math.min(1, t * 10);
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true;
    a.aSize.needsUpdate = true;
    a.aAlpha.needsUpdate = true;
    a.aColor.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- 速度线
export class Streaks {
  constructor(scene, count = 300, box = 70, boxY = 14) {
    this.count = count;
    this.box = box;
    this.boxY = boxY;
    this.p = new Float32Array(count * 3);
    const rnd = mulberry32(3);
    for (let i = 0; i < count; i++) {
      this.p[i * 3] = (rnd() - 0.5) * box;
      this.p[i * 3 + 1] = rnd() * boxY;
      this.p[i * 3 + 2] = (rnd() - 0.5) * box;
    }
    this.pos = new Float32Array(count * 6);
    const col = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) col.set([1, 1, 1, 0, 0, 0], i * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 15;
    scene.add(this.lines);
  }

  update(focus, vel, intensity) {
    const h = this.box / 2, box = this.box, p = this.p, pos = this.pos;
    const sp = vel.length();
    const len = clamp(sp * 0.035, 0, 3.2);
    const ux = sp > 1e-3 ? vel.x / sp : 0, uy = sp > 1e-3 ? vel.y / sp : 0, uz = sp > 1e-3 ? vel.z / sp : 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * 3;
      let x = p[o], z = p[o + 2];
      if (x - focus.x > h) x -= box;
      else if (x - focus.x < -h) x += box;
      if (z - focus.z > h) z -= box;
      else if (z - focus.z < -h) z += box;
      p[o] = x;
      p[o + 2] = z;
      const y = focus.y + p[o + 1];
      const q = i * 6;
      pos[q] = x;
      pos[q + 1] = y;
      pos[q + 2] = z;
      pos[q + 3] = x - ux * len;
      pos[q + 4] = y - uy * len;
      pos[q + 5] = z - uz * len;
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
    this.mat.opacity = intensity;
    this.lines.visible = intensity > 0.01;
  }
}

// ---------------------------------------------------------------- 镜头光晕
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _f = new THREE.Vector3();
export class LensFlare {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.vis = 0;
    this.timer = 0;
    this.blocked = false;
    this.ray = new THREE.Raycaster();
    this.ray.far = 300;
    const tex = { disc: makeGlowTexture(), ring: makeRingTexture(), hex: makeHexTexture() };
    const defs = [
      { k: -0.35, size: 0.09, tex: 'hex', col: 0xff9a5a, op: 0.5 },
      { k: -0.7, size: 0.17, tex: 'disc', col: 0x6fa8ff, op: 0.22 },
      { k: -1.15, size: 0.05, tex: 'ring', col: 0xffd0a0, op: 0.5 },
      { k: 0.45, size: 0.045, tex: 'disc', col: 0x9fffd0, op: 0.35 },
      { k: 0.8, size: 0.12, tex: 'hex', col: 0xff7a5a, op: 0.25 },
      { k: 1.45, size: 0.24, tex: 'ring', col: 0x8fb0ff, op: 0.25 },
    ];
    this.items = [];
    for (const d of defs) {
      const m = new THREE.SpriteMaterial({ map: tex[d.tex], color: d.col, blending: THREE.AdditiveBlending, transparent: true, depthTest: false, depthWrite: false, opacity: 0, fog: false, sizeAttenuation: false });
      const s = new THREE.Sprite(m);
      s.renderOrder = 50;
      this.group.add(s);
      this.items.push({ s, d });
    }
  }

  update(dt, camera, sunDir, strength, occluders) {
    _v.copy(sunDir).multiplyScalar(1000).add(camera.position);
    _f.copy(_v).sub(camera.position).normalize();
    camera.getWorldDirection(_v2);
    const facing = _f.dot(_v2) > 0.05;
    _v.project(camera);
    const onScreen = facing && _v.z < 1 && Math.abs(_v.x) < 1.15 && Math.abs(_v.y) < 1.15;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.1;
      this.ray.camera = camera;
      this.ray.set(camera.position, sunDir);
      this.blocked = this.ray.intersectObjects(occluders, true).length > 0;
    }
    this.vis = damp(this.vis, onScreen && !this.blocked ? strength : 0, 10, dt);
    const edge = smoothstep(1.15, 0.85, Math.max(Math.abs(_v.x), Math.abs(_v.y)));
    const fs = 2 * Math.tan((camera.fov * Math.PI) / 360);
    for (const { s, d } of this.items) {
      _v2.set(_v.x * d.k, _v.y * d.k, 0.5).unproject(camera);
      s.position.copy(_v2);
      const sc = d.size * fs;
      s.scale.set(sc, sc, 1);
      s.material.opacity = d.op * this.vis * edge;
      s.visible = s.material.opacity > 0.003;
    }
  }
}
