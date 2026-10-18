import * as THREE from 'three';
import { mulberry32, softCircleTexture, V3, clamp, lerp } from './util.js';

/* Dust / debris particles: instanced billboards that live in world space. */

export class DustSystem {
  constructor(scene, count = 700) {
    this.scene = scene;
    this.count = count;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.age = new Float32Array(count);
    this.size = new Float32Array(count);
    this.alpha = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.life[i] = 0;
      this.age[i] = 0;
      this.pos[i * 3 + 1] = -100;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));

    const uniforms = {
      uTex: { value: softCircleTexture(64) },
      uColor: { value: new THREE.Color('#e8c99a') },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aAlpha;
        varying float vAlpha;
        varying float vFog;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float dist = -mv.z;
          gl_PointSize = aSize * 300.0 / max(dist, 0.6);
          gl_PointSize = min(gl_PointSize, 190.0);
          vAlpha = aAlpha;
          vFog = smoothstep(10.0, 160.0, dist);
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        uniform sampler2D uTex;
        uniform vec3 uColor;
        varying float vAlpha;
        varying float vFog;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          float a = t.a * vAlpha;
          if (a < 0.004) discard;
          vec3 c = mix(uColor, vec3(0.72, 0.55, 0.42), vFog * 0.6);
          gl_FragColor = vec4(c, a);
        }
      `,
    });
    this.mat = mat;
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.geo = geo;
    this.head = 0;
    this.rnd = mulberry32(1234);
  }

  spawn(p, v, size, life) {
    const i = this.head;
    this.head = (this.head + 1) % this.count;
    this.pos[i * 3] = p.x;
    this.pos[i * 3 + 1] = p.y;
    this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x;
    this.vel[i * 3 + 1] = v.y;
    this.vel[i * 3 + 2] = v.z;
    this.life[i] = life;
    this.age[i] = 0;
    this.size[i] = size;
    this.alpha[i] = 1;
  }

  spawnBurst(p, n, spread, velScale, sizeScale = 1, dir = null) {
    for (let k = 0; k < n; k++) {
      const a = this.rnd() * Math.PI * 2;
      const r = this.rnd() * spread;
      const pp = V3(p.x + Math.cos(a) * r, p.y + this.rnd() * 0.25, p.z + Math.sin(a) * r);
      const v = V3(
        Math.cos(a) * velScale * (0.4 + this.rnd()),
        (0.3 + this.rnd() * 0.9) * velScale * 0.5,
        Math.sin(a) * velScale * (0.4 + this.rnd())
      );
      if (dir) v.addScaledVector(dir, velScale * 0.8);
      this.spawn(pp, v, (0.25 + this.rnd() * 0.55) * sizeScale, 0.9 + this.rnd() * 1.4);
    }
  }

  update(dt, wind = V3(0, 0, 0)) {
    const n = this.count;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      const t = this.age[i] / this.life[i];
      if (t >= 1) { this.life[i] = 0; this.alpha[i] = 0; this.pos[i * 3 + 1] = -100; continue; }
      const drag = Math.exp(-1.7 * dt);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + 0.55 * dt;
      this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += (this.vel[i * 3] + wind.x) * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += (this.vel[i * 3 + 2] + wind.z) * dt;
      this.alpha[i] = Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - t) * 0.85;
      this.size[i] *= 1 + dt * 0.55;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}

/* ------------------------------------------------------------- speed lines */

export class SpeedFX {
  constructor(scene) {
    this.count = 120;
    const geo = new THREE.BufferGeometry();
    this.p = new Float32Array(this.count * 3);
    this.len = new Float32Array(this.count);
    geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.len, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color('#dfe8ff') }, uOpacity: { value: 0 } },
      vertexShader: `
        attribute float aAlpha;
        varying float vA;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aAlpha * 120.0 / max(-mv.z, 1.0);
          vA = aAlpha;
        }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity; varying float vA;
        void main(){
          vec2 d = gl_PointCoord - 0.5;
          float m = smoothstep(0.5, 0.1, length(d));
          gl_FragColor = vec4(uColor, m * vA * uOpacity);
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.geo = geo;
    scene.add(this.points);
    this.rnd = mulberry32(77);
    this._center = V3();
    this._userA = V3();
    this._userB = V3();
    this._dir = V3();
    this._base = V3();
    this._h1 = 0;
    this._h2 = 0;
  }

  update(camera, opacity, speed = 0) {
    this.mat.uniforms.uOpacity.value = opacity;
    this.points.visible = opacity > 0.01;
    if (opacity <= 0.01) return;
    camera.getWorldPosition(this._base);
    this._dir.set(0, 0, -1).applyQuaternion(camera.quaternion);
    this._userA.set(0, 1, 0).applyQuaternion(camera.quaternion);
    this._userB.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const t = this._t = (this._t || 0) + 0.016;
    for (let i = 0; i < this.count; i++) {
      const fi = i * 1.37;
      const h1 = Math.abs(Math.sin(fi * 12.9898 + 78.233));
      const h2 = Math.abs(Math.sin(fi * 39.346 + 11.135));
      const a = h1 * Math.PI * 2;
      const b = h2 * Math.PI * 2;
      const r = 0.35 + h1 * 2.6;
      // streak position cycles toward the camera
      const phase = (h2 + t * (0.55 + h1 * 0.8)) % 1;
      const dist = 2.0 + (1 - phase) * 26;
      this.p[i * 3] = this._base.x + this._dir.x * dist + (Math.cos(a) * this._userA.x + Math.sin(b) * this._userB.x) * r;
      this.p[i * 3 + 1] = this._base.y + this._dir.y * dist + (Math.cos(a) * this._userA.y + Math.sin(b) * this._userB.y) * r;
      this.p[i * 3 + 2] = this._base.z + this._dir.z * dist + (Math.cos(a) * this._userA.z + Math.sin(b) * this._userB.z) * r;
      this.len[i] = (0.25 + h1 * 0.55) * (0.4 + phase * 0.9);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }
}

/* ------------------------------------------------------------- tumbleweed */

export class Tumbleweeds {
  constructor(scene, count = 26) {
    this.items = [];
    const geo = new THREE.IcosahedronGeometry(0.32, 0);
    const p = geo.attributes.position;
    const rnd = mulberry32(31);
    for (let i = 0; i < p.count; i++) {
      p.setXYZ(i, p.getX(i) * (0.7 + rnd() * 0.6), p.getY(i) * (0.7 + rnd() * 0.6), p.getZ(i) * (0.7 + rnd() * 0.6));
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0x7a6a45, roughness: 0.95, flatShading: true });
    // wireframe overlay for the dry-brush look
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x5a4d33, wireframe: true, transparent: true, opacity: 0.55 });
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const m = new THREE.Mesh(geo, mat);
      const w = new THREE.Mesh(geo, wireMat);
      w.scale.setScalar(1.03);
      g.add(m, w);
      g.castShadow = true;
      const s = 0.5 + Math.random() * 1.1;
      g.scale.setScalar(s);
      g.position.set((Math.random() * 2 - 1) * 60, 0.35 * s, -Math.random() * 220);
      scene.add(g);
      this.items.push({
        g, s,
        vx: 1.2 + Math.random() * 1.4,
        vz: 0,
        spin: Math.random() * Math.PI * 2,
        spinRate: 2 + Math.random() * 3,
        bounce: Math.random() * Math.PI * 2,
        y: 0.35 * s,
      });
    }
    this.wind = V3(1.6, 0, 0);
  }

  update(dt, playerZ, camPos) {
    // Keep tumbling weeds out of the lens: anything closer than ~9 m to the
    // camera gets culled for this frame.
    const cx = camPos ? camPos.x : 0;
    const cz = camPos ? camPos.z : playerZ;
    const cy = camPos ? camPos.y : 1;
    for (const it of this.items) {
      it.g.position.x += it.vx * dt;
      it.spin += it.spinRate * dt * (1 + Math.abs(it.vx) * 0.25);
      it.bounce += dt * 9;
      const hop = Math.abs(Math.sin(it.bounce)) * 0.25 * it.s;
      it.g.position.y = it.y + hop;
      it.g.rotation.set(it.spin * 0.6, 0, it.spin);

      // outside the visible band -> recycle well behind the camera
      if (it.g.position.x > 90 || it.g.position.z > cz + 40) {
        it.g.position.x = -60 - Math.random() * 40;
        it.g.position.z = cz - 70 - Math.random() * 240;
      }
      const dx = it.g.position.x - cx;
      const dz = it.g.position.z - cz;
      const dy = it.g.position.y - cy;
      it.g.visible = dx * dx + dz * dz + dy * dy > 9 * 9;
    }
  }
}
