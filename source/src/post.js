// 后期处理：HDR 渲染 → 辉光 → 变形宽银幕拉丝 → 调色/暗角/颗粒/色散/径向模糊/ACES 色调映射
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// 变形镜头拉丝：提取极亮区域 → 两次水平模糊 → 蓝色叠加
class StreakPass extends Pass {
  constructor() {
    super();
    const opt = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rtA = new THREE.WebGLRenderTarget(64, 32, opt);
    this.rtB = new THREE.WebGLRenderTarget(64, 32, opt);
    const mk = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: frag, depthTest: false, depthWrite: false });
    this.matExtract = mk(
      /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
      void main() {
        vec3 acc = vec3(0.0); float wsum = 0.0;
        for (int i = -6; i <= 6; i++) {
          float fi = float(i); float w = exp(-fi * fi / 18.0);
          vec3 c = texture2D(tDiffuse, vUv + vec2(fi * uTexel.x * 2.0, 0.0)).rgb;
          float l = max(c.r, max(c.g, c.b));
          c *= smoothstep(uThreshold, uThreshold * 2.2, l);
          acc += c * w; wsum += w;
        }
        gl_FragColor = vec4(acc / wsum, 1.0);
      }`,
      { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1 / 64, 1 / 32) }, uThreshold: { value: 2.0 } }
    );
    this.matBlur = mk(
      /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec2 uTexel; varying vec2 vUv;
      void main() {
        vec3 acc = vec3(0.0); float wsum = 0.0;
        for (int i = -6; i <= 6; i++) {
          float fi = float(i); float w = exp(-fi * fi / 18.0);
          acc += texture2D(tDiffuse, vUv + vec2(fi * uTexel.x * 8.0, 0.0)).rgb * w; wsum += w;
        }
        gl_FragColor = vec4(acc / wsum, 1.0);
      }`,
      { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1 / 64, 1 / 32) } }
    );
    this.matAdd = mk(
      /* glsl */ `
      uniform sampler2D tDiffuse, tStreak; uniform float uStrength; varying vec2 vUv;
      void main() {
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        vec3 s = texture2D(tStreak, vUv).rgb;
        gl_FragColor = vec4(base + s * uStrength * vec3(0.3, 0.55, 1.0), 1.0);
      }`,
      { tDiffuse: { value: null }, tStreak: { value: null }, uStrength: { value: 0.9 } }
    );
    this.quad = new FullScreenQuad(this.matExtract);
  }

  setSize(w, h) {
    const sw = Math.max(64, Math.round(w / 4)), sh = Math.max(32, Math.round(h / 4));
    this.rtA.setSize(sw, sh);
    this.rtB.setSize(sw, sh);
    this.matExtract.uniforms.uTexel.value.set(1 / sw, 1 / sh);
    this.matBlur.uniforms.uTexel.value.set(1 / sw, 1 / sh);
  }

  render(renderer, writeBuffer, readBuffer) {
    this.matExtract.uniforms.tDiffuse.value = readBuffer.texture;
    this.quad.material = this.matExtract;
    renderer.setRenderTarget(this.rtA);
    this.quad.render(renderer);
    this.matBlur.uniforms.tDiffuse.value = this.rtA.texture;
    this.quad.material = this.matBlur;
    renderer.setRenderTarget(this.rtB);
    this.quad.render(renderer);
    this.matAdd.uniforms.tDiffuse.value = readBuffer.texture;
    this.matAdd.uniforms.tStreak.value = this.rtB.texture;
    this.quad.material = this.matAdd;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.rtA.dispose();
    this.rtB.dispose();
    this.matExtract.dispose();
    this.matBlur.dispose();
    this.matAdd.dispose();
    this.quad.dispose();
  }
}

const FinalShader = {
  name: 'CinemaFinal',
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uExposure: { value: 1 },
    uVignette: { value: 0.55 },
    uGrain: { value: 0.045 },
    uCA: { value: 0.004 },
    uRadial: { value: 0 },
    uSat: { value: 1.12 },
    uContrast: { value: 1.06 },
    uGrade: { value: 1 },
    uFlash: { value: 0 },
    uFade: { value: 0 },
  },
  vertexShader: VS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes;
    uniform float uTime, uExposure, uVignette, uGrain, uCA, uRadial, uSat, uContrast, uGrade, uFlash, uFade;
    varying vec2 vUv;
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec2 uv = vUv; vec2 c = uv - 0.5; float r2 = dot(c, c);
      vec2 off = c * (uCA * (0.3 + r2 * 3.0));
      vec3 col;
      if (uRadial > 0.002) {
        vec3 acc = vec3(0.0);
        // 逐像素抖动采样位置：把固定采样产生的同心条纹打散成颗粒
        float jit = hash(uv * uRes + fract(uTime) * 91.0);
        for (int i = 0; i < 8; i++) {
          float t = (float(i) + jit) / 8.0;
          vec2 u = uv - c * uRadial * t * (0.25 + r2 * 2.5);
          acc.r += texture2D(tDiffuse, u + off).r;
          acc.g += texture2D(tDiffuse, u).g;
          acc.b += texture2D(tDiffuse, u - off).b;
        }
        col = acc / 8.0;
      } else {
        col.r = texture2D(tDiffuse, uv + off).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - off).b;
      }
      col *= uExposure;
      col = aces(col);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col += (vec3(-0.02, 0.02, 0.05) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.05, 0.015, -0.035) * smoothstep(0.4, 1.0, l)) * uGrade;
      col = mix(vec3(l), col, uSat);
      col = (col - 0.5) * uContrast + 0.5;
      float v = smoothstep(0.35, 1.05, length(c * vec2(1.0, 0.9)) * 1.35);
      col *= 1.0 - v * uVignette;
      float g = hash(uv * uRes + fract(uTime) * 137.0) - 0.5;
      col += g * uGrain * (1.0 - l * 0.5);
      col = mix(col, vec3(0.0), uFade);
      col += uFlash;
      col = clamp(col, 0.0, 1.0);
      col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x * pr, size.y * pr), 0.6, 0.7, 0.95);
    this.composer.addPass(this.bloom);
    this.streak = new StreakPass();
    this.composer.addPass(this.streak);
    this.final = new ShaderPass(FinalShader);
    this.composer.addPass(this.final);
    this.u = this.final.uniforms;
    this.setSize(size.x, size.y, pr);
  }

  setSize(w, h, pr) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.u.uRes.value.set(w * pr, h * pr);
  }

  render(dt) {
    this.composer.render(dt);
  }
}
