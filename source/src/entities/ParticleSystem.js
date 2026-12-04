import * as THREE from 'three';

function createSoftGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.maxParticles = 600;
    this.particles = [];
    this.cursor = 0;

    const positions = new Float32Array(this.maxParticles * 3);
    const colors = new Float32Array(this.maxParticles * 3);
    const sizes = new Float32Array(this.maxParticles);
    const alphas = new Float32Array(this.maxParticles);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        alive: false,
        age: 0,
        life: 1,
        x: 0, y: -999, z: 0,
        vx: 0, vy: 0, vz: 0,
        drag: 0.96,
        gravity: 0,
        sizeStart: 0.4,
        sizeEnd: 1.5,
        r: 1, g: 1, b: 1,
        rEnd: 1, gEnd: 1, bEnd: 1,
        alpha: 0.8
      });
      positions[i * 3 + 1] = -999;
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

    const tex = createSoftGlowTexture();

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: tex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) }
      },
      vertexShader: `
        attribute float aSize;
        attribute float aAlpha;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (260.0 / max(1.0, -mvPosition.z));
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 texColor = texture2D(uMap, gl_PointCoord);
          float alpha = texColor.a * vAlpha;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vColor * texColor.rgb, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);

    // Secondary normal-blended smoke pool
    this.smokeMax = 240;
    this.smokes = [];
    this.smokeCursor = 0;
    const sPos = new Float32Array(this.smokeMax * 3);
    const sCol = new Float32Array(this.smokeMax * 3);
    const sSize = new Float32Array(this.smokeMax);
    const sAlpha = new Float32Array(this.smokeMax);
    for (let i = 0; i < this.smokeMax; i++) {
      this.smokes.push({
        alive: false, age: 0, life: 1,
        x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0,
        sizeStart: 0.4, sizeEnd: 2.2, alpha: 0.45,
        r: 0.85, g: 0.85, b: 0.88
      });
      sPos[i * 3 + 1] = -999;
    }
    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.smokeGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
    this.smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    this.smokeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(sAlpha, 1));

    this.smokeMat = this.material.clone();
    this.smokeMat.blending = THREE.NormalBlending;
    this.smokePoints = new THREE.Points(this.smokeGeo, this.smokeMat);
    this.smokePoints.frustumCulled = false;
    scene.add(this.smokePoints);

    // Speed-line streaks in world space
    this.speedLineCount = 90;
    const linePos = new Float32Array(this.speedLineCount * 2 * 3);
    this.speedLineMeta = [];
    for (let i = 0; i < this.speedLineCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 3.2 + Math.random() * 14;
      const z = -Math.random() * 70 + 12;
      this.speedLineMeta.push({
        x: Math.cos(angle) * radius,
        y: Math.max(0.8, Math.abs(Math.sin(angle)) * radius * 0.65 + 0.5),
        z,
        len: 2.0 + Math.random() * 4.5
      });
    }
    this.speedLineGeo = new THREE.BufferGeometry();
    this.speedLineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
    this.speedLineMat = new THREE.LineBasicMaterial({
      color: 0xffd7a8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.speedLines = new THREE.LineSegments(this.speedLineGeo, this.speedLineMat);
    this.speedLines.frustumCulled = false;
    scene.add(this.speedLines);
  }

  emitFlame(pos, velocity, isBlue = true) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxParticles;
    p.alive = true;
    p.age = 0;
    p.life = 0.16 + Math.random() * 0.14;
    p.x = pos.x + (Math.random() - 0.5) * 0.08;
    p.y = pos.y + (Math.random() - 0.5) * 0.08;
    p.z = pos.z + (Math.random() - 0.5) * 0.08;
    p.vx = velocity.x + (Math.random() - 0.5) * 0.8;
    p.vy = velocity.y + (Math.random() - 0.5) * 0.6;
    p.vz = velocity.z + (Math.random() - 0.5) * 1.2;
    p.drag = 0.94;
    p.gravity = 0.2;
    p.sizeStart = 0.42 + Math.random() * 0.28;
    p.sizeEnd = 0.08;
    p.alpha = 0.95;
    if (isBlue) {
      p.r = 0.45; p.g = 0.92; p.b = 1.0;
      p.rEnd = 0.15; p.gEnd = 0.35; p.bEnd = 1.0;
    } else {
      p.r = 1.0; p.g = 0.78; p.b = 0.25;
      p.rEnd = 1.0; p.gEnd = 0.22; p.bEnd = 0.05;
    }
  }

  emitSpark(pos, velocity) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxParticles;
    p.alive = true;
    p.age = 0;
    p.life = 0.28 + Math.random() * 0.32;
    p.x = pos.x;
    p.y = pos.y;
    p.z = pos.z;
    p.vx = velocity.x + (Math.random() - 0.5) * 5.0;
    p.vy = velocity.y + 1.5 + Math.random() * 3.8;
    p.vz = velocity.z + (Math.random() - 0.5) * 3.5;
    p.drag = 0.97;
    p.gravity = -12;
    p.sizeStart = 0.22 + Math.random() * 0.18;
    p.sizeEnd = 0.04;
    p.alpha = 1.0;
    p.r = 1.0; p.g = 0.92; p.b = 0.55;
    p.rEnd = 1.0; p.gEnd = 0.32; p.bEnd = 0.04;
  }

  emitSmoke(pos, velocity, tint = 0.88, scale = 1.0) {
    const s = this.smokes[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokeMax;
    s.alive = true;
    s.age = 0;
    s.life = 0.55 + Math.random() * 0.45;
    s.x = pos.x + (Math.random() - 0.5) * 0.22;
    s.y = pos.y + Math.random() * 0.12;
    s.z = pos.z + (Math.random() - 0.5) * 0.22;
    s.vx = velocity.x + (Math.random() - 0.5) * 1.1;
    s.vy = velocity.y + 0.5 + Math.random() * 0.9;
    s.vz = velocity.z + (Math.random() - 0.5) * 0.8;
    s.sizeStart = 0.45 * scale;
    s.sizeEnd = 2.4 * scale;
    s.alpha = 0.38;
    s.r = tint;
    s.g = tint;
    s.b = Math.min(1, tint + 0.04);
  }

  update(dt, worldSpeedMetersPerSec, speedIntensity = 0, themeColor = 0xffd7a8) {
    // Additive sparks & flames
    const pos = this.geometry.attributes.position.array;
    const col = this.geometry.attributes.color.array;
    const sizes = this.geometry.attributes.aSize.array;
    const alphas = this.geometry.attributes.aAlpha.array;

    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.alive) {
        alphas[i] = 0;
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.alive = false;
        alphas[i] = 0;
        pos[i * 3 + 1] = -999;
        continue;
      }
      const u = p.age / p.life;
      p.vy += p.gravity * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.vz *= Math.pow(p.drag, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // Road moves along +Z as vehicle advances toward -Z
      p.z += (p.vz + worldSpeedMetersPerSec * 0.65) * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.35;
      }

      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      col[i * 3] = p.r + (p.rEnd - p.r) * u;
      col[i * 3 + 1] = p.g + (p.gEnd - p.g) * u;
      col[i * 3 + 2] = p.b + (p.bEnd - p.b) * u;
      sizes[i] = p.sizeStart + (p.sizeEnd - p.sizeStart) * u;
      alphas[i] = p.alpha * (1 - u);
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;

    // Smoke pool
    const sPos = this.smokeGeo.attributes.position.array;
    const sCol = this.smokeGeo.attributes.color.array;
    const sSize = this.smokeGeo.attributes.aSize.array;
    const sAlpha = this.smokeGeo.attributes.aAlpha.array;
    for (let i = 0; i < this.smokeMax; i++) {
      const s = this.smokes[i];
      if (!s.alive) {
        sAlpha[i] = 0;
        continue;
      }
      s.age += dt;
      if (s.age >= s.life) {
        s.alive = false;
        sAlpha[i] = 0;
        sPos[i * 3 + 1] = -999;
        continue;
      }
      const u = s.age / s.life;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += (s.vz + worldSpeedMetersPerSec * 0.85) * dt;
      sPos[i * 3] = s.x;
      sPos[i * 3 + 1] = s.y;
      sPos[i * 3 + 2] = s.z;
      sCol[i * 3] = s.r;
      sCol[i * 3 + 1] = s.g;
      sCol[i * 3 + 2] = s.b;
      sSize[i] = s.sizeStart + (s.sizeEnd - s.sizeStart) * u;
      sAlpha[i] = s.alpha * Math.sin((1 - u) * Math.PI * 0.5) * (1 - u);
    }
    this.smokeGeo.attributes.position.needsUpdate = true;
    this.smokeGeo.attributes.color.needsUpdate = true;
    this.smokeGeo.attributes.aSize.needsUpdate = true;
    this.smokeGeo.attributes.aAlpha.needsUpdate = true;

    // Cinematic speed lines at high speed / nitro
    this.speedLineMat.color.setHex(themeColor);
    const targetOpacity = Math.max(0, Math.min(0.45, speedIntensity * 0.45));
    this.speedLineMat.opacity += (targetOpacity - this.speedLineMat.opacity) * Math.min(1, dt * 8);
    if (this.speedLineMat.opacity > 0.01) {
      const arr = this.speedLineGeo.attributes.position.array;
      const moveZ = (worldSpeedMetersPerSec * 2.2 + 28) * dt;
      for (let i = 0; i < this.speedLineCount; i++) {
        const m = this.speedLineMeta[i];
        m.z += moveZ;
        if (m.z > 16) {
          m.z = -55 - Math.random() * 25;
        }
        const len = m.len * (0.6 + speedIntensity * 1.4);
        const idx = i * 6;
        arr[idx] = m.x;
        arr[idx + 1] = m.y;
        arr[idx + 2] = m.z;
        arr[idx + 3] = m.x;
        arr[idx + 4] = m.y;
        arr[idx + 5] = m.z - len;
      }
      this.speedLineGeo.attributes.position.needsUpdate = true;
    }
  }
}
