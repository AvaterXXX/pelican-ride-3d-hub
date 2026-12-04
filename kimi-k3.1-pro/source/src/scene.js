import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createPelican, createBicycle, createCar, animatePelican } from './models.js';

const CYCLE_SPEEDS = [12, 24, 38];
const CAR_SPEEDS = [45, 72, 108];
const MANUAL_SPEEDS = [85, 125, 165];
const ATMOSPHERES = {
  sunset: { top: '#183b41', horizon: '#e5a37c', fog: '#829087', sun: '#ffce93', water: '#355e5c', key: '#ffd1a0', intensity: 3.6, ambient: 1.65, exposure: 1.12, stars: 0 },
  blue: { top: '#142b47', horizon: '#8997ae', fog: '#5c7281', sun: '#d7deeb', water: '#294958', key: '#b7ceef', intensity: 1.7, ambient: 1.4, exposure: 1.03, stars: 0.12 },
  night: { top: '#060f21', horizon: '#344958', fog: '#243943', sun: '#c3dcf3', water: '#142e3c', key: '#a3c4e3', intensity: 0.8, ambient: 1.15, exposure: 0.94, stars: 0.9 },
};

function randomGenerator(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function surface(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.95, ...options });
}

function addMesh(parent, geometry, material, position = [0, 0, 0]) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(...position);
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function beam(parent, start, end, radius, material) {
  const a = new THREE.Vector3(...start);
  const b = new THREE.Vector3(...end);
  const direction = b.clone().sub(a);
  const object = addMesh(parent, new THREE.CylinderGeometry(radius, radius, direction.length(), 8), material);
  object.position.copy(a).add(b).multiplyScalar(0.5);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  object.castShadow = true;
  return object;
}

function makeGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 5, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,207,145,0.42)');
  gradient.addColorStop(0.32, 'rgba(255,184,115,0.16)');
  gradient.addColorStop(1, 'rgba(255,170,90,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function createSign() {
  const group = new THREE.Group();
  const metal = surface('#75837a', { metalness: 0.65, roughness: 0.5 });
  beam(group, [0, 0, 0], [0, 3.15, 0], 0.048, metal);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const context = canvas.getContext('2d');
  context.fillStyle = '#2c4940';
  context.beginPath();
  context.roundRect(6, 6, 500, 308, 20);
  context.fill();
  context.strokeStyle = '#e7e6cb';
  context.lineWidth = 5;
  context.beginPath();
  context.roundRect(18, 18, 476, 284, 12);
  context.stroke();
  context.textAlign = 'center';
  context.fillStyle = '#f0edd2';
  context.font = '25px sans-serif';
  context.fillText('PACIFIC COAST', 256, 65);
  context.font = 'bold 126px sans-serif';
  context.fillText('01', 256, 202);
  context.font = '20px sans-serif';
  context.fillText('THE LONG WAY HOME  →', 256, 270);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sign = addMesh(group, new THREE.PlaneGeometry(1.75, 1.1), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8, side: THREE.DoubleSide }), [0, 2.62, 0.02]);
  sign.castShadow = true;
  return group;
}

function createPalm(random, height = 5) {
  const palm = new THREE.Group();
  const bark = surface('#6b6450');
  const leafMaterial = surface('#3f5b45', { side: THREE.DoubleSide, roughness: 1 });
  const lean = (random() - 0.5) * 0.65;
  for (let i = 0; i < 7; i += 1) {
    const y = (i / 7) * height;
    beam(palm, [lean * (i / 7) ** 2, y, 0], [lean * ((i + 1) / 7) ** 2, ((i + 1) / 7) * height, 0], 0.12 - i * 0.007, bark);
  }
  for (let i = 0; i < 9; i += 1) {
    const length = 1.9 + random() * 0.7;
    const geometry = new THREE.PlaneGeometry(length, 0.58, 9, 1);
    const positions = geometry.attributes.position;
    for (let j = 0; j < positions.count; j += 1) {
      const x = positions.getX(j) + length / 2;
      const t = x / length;
      positions.setX(j, x);
      positions.setY(j, Math.sin(t * Math.PI * 0.85) * 0.42 - t * t * 0.7 + positions.getY(j) * Math.sin(t * Math.PI));
    }
    geometry.computeVertexNormals();
    const leaf = addMesh(palm, geometry, leafMaterial, [lean, height, 0]);
    leaf.rotation.y = (i / 9) * Math.PI * 2 + random() * 0.2;
    leaf.rotation.z = 0.15 + random() * 0.25;
    leaf.castShadow = true;
  }
  return palm;
}

function createMountainRange(random, z, base, height, color) {
  const shape = new THREE.Shape();
  shape.moveTo(-210, -5);
  for (let x = -210; x <= 210; x += 7) {
    const ridge = base + Math.sin(x * 0.033 + z) * height * 0.35 + Math.sin(x * 0.09) * height * 0.14 + random() * height * 0.36;
    shape.lineTo(x, ridge);
  }
  shape.lineTo(210, -5);
  shape.closePath();
  const mountain = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, fog: true }));
  mountain.position.z = z;
  return mountain;
}

export class OdysseyScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.phase = 'cycle';
    this.speedLevel = 1;
    this.action = 'pedal';
    this.cameraMode = 'director';
    this.driveMode = 'auto';
    this.atmosphere = 'sunset';
    this.paused = false;
    this.transitioning = false;
    this.speed = 24;
    this.targetSpeed = 24;
    this.steer = 0;
    this.elapsed = 0;
    this.controlsState = { forward: false, brake: false, left: false, right: false };
    this.movers = [];
    this.lastTelemetry = 0;
    this.disposed = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2('#829087', 0.0085);
    this.camera = new THREE.PerspectiveCamera(43, container.clientWidth / container.clientHeight, 0.05, 420);
    this.camera.position.set(10.5, 4.8, 12.4);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = container.clientWidth > 800;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0.5, 2, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 28;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.035;
    this.controls.enabled = false;
    this.controls.update();
    this.renderer.domElement.addEventListener('pointerdown', () => {
      if (!this.transitioning && this.cameraMode !== 'free') this.setCameraMode('free');
    });
    this.renderer.domElement.addEventListener('wheel', (event) => {
      if (!this.transitioning && this.cameraMode !== 'free') {
        event.preventDefault();
        this.setCameraMode('free');
        this.nudgeCamera(event.deltaY < 0 ? 1 : -1);
      }
    }, { passive: false });

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(container.clientWidth, container.clientHeight), 0.3, 0.65, 0.91);
    this.bloom.enabled = container.clientWidth > 800;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.createEnvironment();
    this.createActors();
    this.bindResize();
    this.clock = new THREE.Clock();
    this.animate = this.animate.bind(this);
    this.renderer.render(this.scene, this.camera);
    this.callbacks.onReady?.();
    this.frame = requestAnimationFrame(this.animate);
  }

  createEnvironment() {
    const random = randomGenerator(1979);
    this.skyUniforms = {
      topColor: { value: new THREE.Color(ATMOSPHERES.sunset.top) },
      horizonColor: { value: new THREE.Color(ATMOSPHERES.sunset.horizon) },
      sunColor: { value: new THREE.Color(ATMOSPHERES.sunset.sun) },
      sunDirection: { value: new THREE.Vector3(-60, 20, -85).normalize() },
    };
    const skyMaterial = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 vPosition; void main(){ vPosition = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 sunColor; uniform vec3 sunDirection;
        varying vec3 vPosition;
        void main(){
          vec3 direction = normalize(vPosition);
          float height = smoothstep(-0.12, 0.65, direction.y);
          vec3 color = mix(horizonColor, topColor, pow(height, 0.65));
          float glow = pow(max(dot(direction, sunDirection), 0.0), 14.0);
          color += sunColor * glow * 0.18;
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 20), skyMaterial);
    this.scene.add(this.sky);

    this.hemisphere = new THREE.HemisphereLight('#d5ddc5', '#64523e', 1.65);
    this.scene.add(this.hemisphere);
    this.sunLight = new THREE.DirectionalLight('#ffd1a0', 3.6);
    this.sunLight.position.set(-14, 22, 9);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -16;
    this.sunLight.shadow.camera.right = 16;
    this.sunLight.shadow.camera.top = 14;
    this.sunLight.shadow.camera.bottom = -12;
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 70;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    const rim = new THREE.DirectionalLight('#f3b492', 1.35);
    rim.position.set(-12, 9, -14);
    this.scene.add(rim);

    this.sun = addMesh(this.scene, new THREE.SphereGeometry(10.5, 48, 32), new THREE.MeshBasicMaterial({ color: '#ffce93', fog: false, toneMapped: false }), [-60, 20, -85]);
    const glowMaterial = new THREE.SpriteMaterial({ map: makeGlow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8, fog: false });
    this.sunGlow = new THREE.Sprite(glowMaterial);
    this.sunGlow.position.copy(this.sun.position);
    this.sunGlow.scale.set(57, 57, 1);
    this.scene.add(this.sunGlow);

    const starPositions = [];
    for (let i = 0; i < 450; i += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 190;
      starPositions.push(Math.cos(angle) * radius, 22 + random() * 150, Math.sin(angle) * radius);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: '#e4e9dc', size: 0.42, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.scene.add(this.stars);

    this.scene.add(createMountainRange(random, -92, 5, 22, '#617776'));
    this.scene.add(createMountainRange(random, -66, 3, 16, '#4c6864'));
    this.scene.add(createMountainRange(random, -36, 1.5, 8, '#4a6354'));

    this.waterUniforms = {
      time: { value: 0 },
      waterColor: { value: new THREE.Color(ATMOSPHERES.sunset.water) },
      sunColor: { value: new THREE.Color(ATMOSPHERES.sunset.sun) },
    };
    const waterMaterial = new THREE.ShaderMaterial({
      uniforms: this.waterUniforms,
      vertexShader: `uniform float time; varying vec2 vUv; varying float vWave; void main(){ vUv=uv; vec3 p=position; p.z += sin(p.x*.15+time)*.09 + cos(p.y*.24+time*.7)*.07; vWave=p.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
      fragmentShader: `
        uniform float time; uniform vec3 waterColor; uniform vec3 sunColor; varying vec2 vUv; varying float vWave;
        void main(){
          float ripple = sin(vUv.y*850.0 + sin(vUv.x*75.0+time)*3.0 + time*1.2);
          float fine = smoothstep(.87,1.0,ripple)*.11;
          float reflection = pow(max(0.0,1.0-abs(vUv.x-.34)*6.0),3.0) * (.25 + fine*2.0) * smoothstep(.1,.8,vUv.y);
          vec3 color = waterColor + vec3(fine) + sunColor*reflection*.42;
          gl_FragColor=vec4(color,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const ocean = addMesh(this.scene, new THREE.PlaneGeometry(390, 180, 80, 40), waterMaterial, [-30, -0.9, -82]);
    ocean.rotation.x = -Math.PI / 2;

    const earth = addMesh(this.scene, new THREE.PlaneGeometry(430, 48), surface('#657059'), [0, -0.12, 27]);
    earth.rotation.x = -Math.PI / 2;
    const shore = addMesh(this.scene, new THREE.PlaneGeometry(430, 14), surface('#777961'), [0, -0.18, -10.5]);
    shore.rotation.x = -Math.PI / 2;
    const road = addMesh(this.scene, new THREE.PlaneGeometry(430, 9.2), surface('#303b36', { roughness: 0.97 }), [0, 0, 0]);
    road.rotation.x = -Math.PI / 2;
    const shoulderMaterial = surface('#9c9b7e');
    for (const z of [-4.72, 4.72]) {
      const shoulder = addMesh(this.scene, new THREE.PlaneGeometry(430, 0.32), shoulderMaterial, [0, 0.012, z]);
      shoulder.rotation.x = -Math.PI / 2;
    }
    const stripeMaterial = surface('#d8d7bd', { roughness: 0.85 });
    for (const z of [-4.12, 4.12]) {
      const stripe = addMesh(this.scene, new THREE.PlaneGeometry(430, 0.085), stripeMaterial, [0, 0.018, z]);
      stripe.rotation.x = -Math.PI / 2;
    }

    const markings = new THREE.Group();
    this.scene.add(markings);
    for (let x = -210; x < 210; x += 7.4) {
      const stripe = addMesh(markings, new THREE.PlaneGeometry(3.6, 0.105), surface('#d9c894'), [x, 0.024, 0]);
      stripe.rotation.x = -Math.PI / 2;
    }
    this.movers.push({ group: markings, span: 430, factor: 1 });

    const railMaterial = surface('#9b9f8d', { metalness: 0.65, roughness: 0.52 });
    const rails = new THREE.Group();
    this.scene.add(rails);
    for (let x = -196; x <= 196; x += 5.6) {
      addMesh(rails, new THREE.BoxGeometry(0.13, 0.83, 0.15), railMaterial, [x, 0.38, -4.92]);
    }
    addMesh(rails, new THREE.BoxGeometry(400, 0.18, 0.11), railMaterial, [0, 0.69, -4.91]);
    addMesh(rails, new THREE.BoxGeometry(400, 0.08, 0.1), railMaterial, [0, 0.37, -4.91]);
    this.movers.push({ group: rails, span: 400, factor: 1 });

    const roadside = new THREE.Group();
    this.scene.add(roadside);
    for (let x = -165; x <= 165; x += 25) {
      const lamp = new THREE.Group();
      lamp.position.set(x, 0, -5.35);
      const pole = surface('#4b5b50', { metalness: 0.55 });
      beam(lamp, [0, 0, 0], [0, 5.3, 0], 0.052, pole);
      beam(lamp, [0, 5.3, 0], [0, 5.65, 0.42], 0.045, pole);
      beam(lamp, [0, 5.65, 0.42], [0, 5.65, 1.12], 0.045, pole);
      addMesh(lamp, new THREE.BoxGeometry(0.26, 0.08, 0.5), surface('#ffdeb0', { emissive: '#ffc481', emissiveIntensity: 1.2 }), [0, 5.61, 1.12]);
      roadside.add(lamp);
    }
    this.movers.push({ group: roadside, span: 350, factor: 1 });

    const palms = new THREE.Group();
    this.scene.add(palms);
    for (let x = -140; x < 145; x += 15) {
      if (random() > 0.24) {
        const palm = createPalm(random, 4 + random() * 2.6);
        palm.position.set(x + random() * 7, -0.1, -7.5 - random() * 3);
        palm.rotation.y = random() * Math.PI;
        palms.add(palm);
      }
    }
    this.movers.push({ group: palms, span: 300, factor: 0.9 });

    const plants = new THREE.Group();
    this.scene.add(plants);
    for (let i = 0; i < 90; i += 1) {
      const rock = addMesh(plants, new THREE.IcosahedronGeometry(0.4 + random() * 0.6, 1), surface(random() > 0.55 ? '#73765f' : '#56664d'), [-180 + random() * 360, 0, 5.5 + random() * 19]);
      rock.scale.set(1.2 + random(), 0.5 + random() * 0.8, 0.8 + random());
      rock.rotation.set(random(), random(), random());
      rock.castShadow = true;
    }
    this.movers.push({ group: plants, span: 380, factor: 1 });

    const sign = createSign();
    sign.position.set(-6, 0, -5.65);
    sign.rotation.y = 0.16;
    this.scene.add(sign);
    this.roadSign = sign;

    const dustPositions = [];
    for (let i = 0; i < 130; i += 1) dustPositions.push((random() - 0.5) * 35, random() * 8, (random() - 0.5) * 23);
    const dustGeometry = new THREE.BufferGeometry();
    dustGeometry.setAttribute('position', new THREE.Float32BufferAttribute(dustPositions, 3));
    this.dust = new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: '#f4cf9d', size: 0.032, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(this.dust);

    const birds = new THREE.Group();
    for (let i = 0; i < 7; i += 1) {
      const x = i * 1.3 + random();
      const y = random() * 1.6;
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x - 0.25, y, 0), new THREE.Vector3(x, y - 0.1, 0), new THREE.Vector3(x + 0.25, y + 0.03, 0)]);
      birds.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.012, 4, false), new THREE.MeshBasicMaterial({ color: '#3b504b' })));
    }
    birds.position.set(-25, 14, -40);
    this.scene.add(birds);
    this.birds = birds;
  }

  createActors() {
    this.cycle = new THREE.Group();
    this.cycle.position.set(2.15, 0, 0);
    this.scene.add(this.cycle);
    this.bicycle = createBicycle();
    this.cycle.add(this.bicycle);
    this.pelican = createPelican();
    this.cycle.add(this.pelican);
    this.car = createCar();
    this.car.position.set(7.55, 0, -0.18);
    this.scene.add(this.car);
    this.car.userData.headlightBeam.intensity = 18;

    const shadowMaterial = new THREE.MeshBasicMaterial({ color: '#08110e', transparent: true, opacity: 0.22, depthWrite: false });
    this.cycleShadow = addMesh(this.cycle, new THREE.CircleGeometry(1.65, 32), shadowMaterial, [0, 0.032, 0]);
    this.cycleShadow.rotation.x = -Math.PI / 2;
    this.cycleShadow.scale.y = 0.45;
    this.carShadow = addMesh(this.car, new THREE.CircleGeometry(2.65, 32), shadowMaterial.clone(), [0, 0.035, 0]);
    this.carShadow.rotation.x = -Math.PI / 2;
    this.carShadow.scale.y = 0.48;
  }

  bindResize() {
    this.resize = () => {
      const width = this.container.clientWidth;
      const height = this.container.clientHeight;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
      this.composer.setSize(width, height);
    };
    window.addEventListener('resize', this.resize);
  }

  setSpeedLevel(level) {
    this.speedLevel = Number(level);
    if (!(this.phase === 'car' && this.driveMode === 'manual')) {
      this.targetSpeed = (this.phase === 'cycle' ? CYCLE_SPEEDS : CAR_SPEEDS)[this.speedLevel];
    }
  }

  setAction(action) {
    this.action = action;
  }

  setDrivingMode(mode) {
    if (this.phase !== 'car' || this.transitioning) return;
    this.driveMode = mode;
    this.controlsState = { forward: false, brake: false, left: false, right: false };
    if (mode === 'auto') this.targetSpeed = CAR_SPEEDS[this.speedLevel];
  }

  setCameraMode(mode, notify = true) {
    if (this.transitioning) return;
    this.cameraMode = mode;
    this.controls.enabled = mode === 'free';
    if (mode === 'free') {
      const target = this.phase === 'cycle' ? new THREE.Vector3(2.15, 2, 0) : this.car.position.clone().add(new THREE.Vector3(0, 1.25, 0));
      this.controls.target.copy(target);
      this.controls.update();
    }
    if (notify) this.callbacks.onCameraChange?.(mode);
  }

  resetCamera() {
    if (this.transitioning) return;
    this.cameraMode = 'director';
    this.controls.enabled = false;
    this.callbacks.onCameraChange?.('director');
  }

  nudgeCamera(direction) {
    if (this.transitioning || (this.phase === 'car' && this.cameraMode === 'close')) return;
    if (this.cameraMode !== 'free') this.setCameraMode('free');
    const offset = this.camera.position.clone().sub(this.controls.target);
    offset.multiplyScalar(direction > 0 ? 0.84 : 1.18);
    offset.clampLength(3.2, 28);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
  }

  setAtmosphere(name) {
    if (ATMOSPHERES[name]) this.atmosphere = name;
  }

  setPaused(paused) {
    this.paused = paused;
  }

  setControl(control, pressed) {
    if (control in this.controlsState) this.controlsState[control] = pressed;
  }

  startTransition(destination) {
    if (this.transitioning || destination === this.phase) return false;
    this.cameraMode = 'director';
    this.controls.enabled = false;
    this.callbacks.onCameraChange?.('director');
    this.scene.attach(this.pelican);
    this.transition = {
      destination,
      time: 0,
      duration: destination === 'car' ? 4.6 : 3.8,
      start: this.pelican.position.clone(),
      startScale: this.pelican.scale.x,
      attached: false,
      stage: -1,
      startCamera: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
    };
    this.transitioning = true;
    this.targetSpeed = 0;
    this.driveMode = 'auto';
    this.controlsState = { forward: false, brake: false, left: false, right: false };
    this.callbacks.onTransition?.('start', destination);
    return true;
  }

  updateTransition(dt) {
    const transition = this.transition;
    transition.time += dt;
    const progress = Math.min(transition.time / transition.duration, 1);
    const toCar = transition.destination === 'car';
    let stage = 0;
    if (toCar) {
      const boarding = this.car.localToWorld(new THREE.Vector3(-0.65, 0.02, 0.46));
      if (progress < 0.2) {
        const p = THREE.MathUtils.smoothstep(progress / 0.2, 0, 1);
        this.pelican.position.copy(transition.start).lerp(new THREE.Vector3(transition.start.x + 0.4, 0, 1.45), p);
        animatePelican(this.pelican, this.elapsed, 'walk', 0.4);
      } else if (progress < 0.67) {
        stage = 1;
        const p = THREE.MathUtils.smoothstep((progress - 0.2) / 0.47, 0, 1);
        this.pelican.position.set(THREE.MathUtils.lerp(transition.start.x + 0.4, this.car.position.x - 0.65, p), Math.abs(Math.sin(this.elapsed * 10)) * 0.045, 1.45);
        animatePelican(this.pelican, this.elapsed, 'walk', 1);
      } else if (progress < 0.87) {
        stage = 2;
        const p = THREE.MathUtils.smoothstep((progress - 0.67) / 0.2, 0, 1);
        this.pelican.position.set(this.car.position.x - 0.65, Math.sin(p * Math.PI) * 0.32 + 0.02, THREE.MathUtils.lerp(1.45, 0.46, p));
        this.pelican.scale.setScalar(THREE.MathUtils.lerp(1, 0.48, p));
        animatePelican(this.pelican, this.elapsed, 'pedal', 0, true);
      } else {
        stage = 3;
        if (!transition.attached) {
          this.car.attach(this.pelican);
          transition.attached = true;
          this.phase = 'car';
          this.pelican.position.copy(boarding);
          this.car.worldToLocal(this.pelican.position);
          this.pelican.position.set(-0.65, 0.02, 0.46);
          this.pelican.scale.setScalar(0.48);
          this.targetSpeed = CAR_SPEEDS[this.speedLevel];
        }
        animatePelican(this.pelican, this.elapsed, 'pedal', 0, true);
      }
    } else {
      if (progress < 0.2) {
        const p = THREE.MathUtils.smoothstep(progress / 0.2, 0, 1);
        this.pelican.position.set(this.car.position.x - 0.65, Math.sin(p * Math.PI) * 0.28, THREE.MathUtils.lerp(0.46, 1.45, p));
        this.pelican.scale.setScalar(THREE.MathUtils.lerp(0.48, 1, p));
        animatePelican(this.pelican, this.elapsed, 'walk', 0.5);
      } else if (progress < 0.78) {
        stage = 1;
        const p = THREE.MathUtils.smoothstep((progress - 0.2) / 0.58, 0, 1);
        this.pelican.position.set(THREE.MathUtils.lerp(this.car.position.x - 0.65, 2.15, p), Math.abs(Math.sin(this.elapsed * 10)) * 0.04, 1.45);
        animatePelican(this.pelican, this.elapsed, 'walk', 1);
      } else {
        stage = 2;
        if (!transition.attached) {
          this.cycle.attach(this.pelican);
          transition.attached = true;
          this.phase = 'cycle';
          this.pelican.position.set(0, 0, 0);
          this.pelican.scale.setScalar(1);
          this.targetSpeed = CYCLE_SPEEDS[this.speedLevel];
        }
        animatePelican(this.pelican, this.elapsed, this.action, 1);
      }
    }
    if (stage !== transition.stage) {
      transition.stage = stage;
      this.callbacks.onTransition?.('stage', toCar ? ['正在下车', '走向座驾', '进入驾驶位', '准备出发'][stage] : ['离开驾驶位', '回到海边', '继续骑行'][stage]);
    }
    if (progress >= 1) {
      this.phase = transition.destination;
      this.transitioning = false;
      this.transition = null;
      this.callbacks.onTransition?.('complete', this.phase);
    }
  }

  updateDriving(dt) {
    if (this.phase === 'car' && this.driveMode === 'manual' && !this.transitioning) {
      if (this.controlsState.forward) this.speed = Math.min(MANUAL_SPEEDS[this.speedLevel], this.speed + dt * 27);
      else this.speed = Math.max(0, this.speed - dt * 4.5);
      if (this.controlsState.brake) this.speed = Math.max(0, this.speed - dt * 48);
      this.targetSpeed = this.speed;
      const steering = (this.controlsState.left ? 1 : 0) - (this.controlsState.right ? 1 : 0);
      this.steer = THREE.MathUtils.lerp(this.steer, steering, 1 - Math.exp(-dt * 6));
      this.car.position.z = THREE.MathUtils.clamp(this.car.position.z + this.steer * this.speed * dt * 0.016, -2.65, 2.65);
      this.car.rotation.y = THREE.MathUtils.lerp(this.car.rotation.y, -this.steer * 0.09, 1 - Math.exp(-dt * 4));
      this.car.userData.steering.rotation.x = this.steer * 0.65;
    } else {
      this.speed = THREE.MathUtils.lerp(this.speed, this.targetSpeed, 1 - Math.exp(-dt * 1.25));
      this.steer = THREE.MathUtils.lerp(this.steer, 0, 1 - Math.exp(-dt * 5));
      if (this.phase === 'car' && !this.transitioning) {
        this.car.position.z = THREE.MathUtils.lerp(this.car.position.z, Math.sin(this.elapsed * 0.24) * 0.2, 1 - Math.exp(-dt * 0.5));
        this.car.rotation.y = THREE.MathUtils.lerp(this.car.rotation.y, Math.sin(this.elapsed * 0.24) * 0.012, 1 - Math.exp(-dt * 2));
        this.car.userData.steering.rotation.x = Math.sin(this.elapsed * 0.24) * 0.05;
      }
    }
  }

  updateCamera(dt) {
    const smoothing = 1 - Math.exp(-dt * 2.4);
    if (this.transitioning && this.transition) {
      const p = this.transition.time / this.transition.duration;
      const focus = this.pelican.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.8 * this.pelican.scale.x, 0));
      const destination = this.transition.destination;
      const end = destination === 'car' ? this.car.position.clone().add(new THREE.Vector3(8.7, 4.5, 10.8)) : new THREE.Vector3(10.5, 4.8, 12.4);
      const travel = THREE.MathUtils.smoothstep(p, 0, 1);
      this.camera.position.copy(this.transition.startCamera).lerp(end, travel);
      this.controls.target.copy(this.transition.startTarget).lerp(focus, smoothing);
      this.camera.lookAt(this.controls.target);
      return;
    }
    this.pelican.visible = !(this.phase === 'car' && this.cameraMode === 'close');
    if (this.cameraMode === 'free') {
      if (this.phase === 'car') {
        const target = this.car.position.clone().add(new THREE.Vector3(0, 1.25, 0));
        const delta = target.clone().sub(this.controls.target);
        this.controls.target.add(delta.multiplyScalar(smoothing));
      }
      this.controls.update();
      return;
    }
    let position;
    let target;
    if (this.phase === 'cycle') {
      if (this.cameraMode === 'close') {
        position = new THREE.Vector3(6.9, 3.7, 6.5);
        target = new THREE.Vector3(2.05, 2.75, 0);
      } else {
        position = new THREE.Vector3(10.5 + Math.sin(this.elapsed * 0.12) * 0.75, 4.75 + Math.sin(this.elapsed * 0.18) * 0.18, 12.4 + Math.cos(this.elapsed * 0.12) * 0.45);
        target = new THREE.Vector3(0.5, 2.03, 0);
      }
    } else if (this.cameraMode === 'close') {
      position = this.car.localToWorld(new THREE.Vector3(-0.63, 1.87, 0.47));
      target = this.car.localToWorld(new THREE.Vector3(4, 1.38, 0.16));
      this.camera.position.copy(position);
      this.camera.lookAt(target);
      this.controls.target.copy(target);
      return;
    } else if (this.cameraMode === 'hood') {
      position = this.car.position.clone().add(new THREE.Vector3(5.2, 2.4, 5.1));
      target = this.car.position.clone().add(new THREE.Vector3(1.1, 1.1, 0));
    } else {
      position = this.car.position.clone().add(new THREE.Vector3(8.9 + Math.sin(this.elapsed * 0.14) * 0.4, 4.45, 10.8));
      target = this.car.position.clone().add(new THREE.Vector3(-1.65, 1.25, 0));
    }
    this.camera.position.lerp(position, smoothing);
    this.controls.target.lerp(target, smoothing);
    this.camera.lookAt(this.controls.target);
  }

  updateAtmosphere(dt) {
    const preset = ATMOSPHERES[this.atmosphere];
    const blend = 1 - Math.exp(-dt * 1.4);
    this.skyUniforms.topColor.value.lerp(new THREE.Color(preset.top), blend);
    this.skyUniforms.horizonColor.value.lerp(new THREE.Color(preset.horizon), blend);
    this.skyUniforms.sunColor.value.lerp(new THREE.Color(preset.sun), blend);
    this.waterUniforms.waterColor.value.lerp(new THREE.Color(preset.water), blend);
    this.waterUniforms.sunColor.value.lerp(new THREE.Color(preset.sun), blend);
    this.scene.fog.color.lerp(new THREE.Color(preset.fog), blend);
    this.sun.material.color.lerp(new THREE.Color(preset.sun), blend);
    this.sunLight.color.lerp(new THREE.Color(preset.key), blend);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, preset.intensity, blend);
    this.hemisphere.intensity = THREE.MathUtils.lerp(this.hemisphere.intensity, preset.ambient, blend);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(this.renderer.toneMappingExposure, preset.exposure, blend);
    this.stars.material.opacity = THREE.MathUtils.lerp(this.stars.material.opacity, preset.stars, blend);
    const sunScale = this.atmosphere === 'night' ? 0.48 : 1;
    this.sun.scale.lerp(new THREE.Vector3(sunScale, sunScale, sunScale), blend);
    this.sunGlow.material.opacity = THREE.MathUtils.lerp(this.sunGlow.material.opacity, this.atmosphere === 'night' ? 0.13 : this.atmosphere === 'blue' ? 0.25 : 0.8, blend);
    this.car.userData.headlightBeam.intensity = THREE.MathUtils.lerp(this.car.userData.headlightBeam.intensity, this.atmosphere === 'night' ? 140 : this.phase === 'car' ? 35 : 12, blend);
  }

  animate() {
    if (this.disposed) return;
    this.frame = requestAnimationFrame(this.animate);
    const rawDelta = Math.min(this.clock.getDelta(), 0.5);
    const dt = this.paused ? 0 : Math.min(rawDelta, 0.2);
    this.elapsed += dt;
    if (dt > 0) {
      if (this.transitioning) this.updateTransition(rawDelta);
      this.updateDriving(dt);
      const speedRatio = this.speed / 24;
      if (!this.transitioning) {
        if (this.phase === 'cycle') {
          animatePelican(this.pelican, this.elapsed, this.action, speedRatio);
          this.bicycle.userData.crank.rotation.z -= dt * (3.4 + speedRatio * 2.8);
          this.bicycle.userData.wheels.forEach((wheel) => { wheel.rotation.z -= dt * this.speed * 0.36; });
          this.cycle.position.y = Math.sin(this.elapsed * 8) * 0.008;
        } else {
          animatePelican(this.pelican, this.elapsed, 'pedal', speedRatio, true);
          this.car.userData.wheels.forEach((wheel) => { wheel.rotation.z -= dt * this.speed * 0.52; });
          this.car.position.y = Math.sin(this.elapsed * 12) * Math.min(this.speed / 5000, 0.016);
        }
      }
      this.movers.forEach(({ group, span, factor }) => {
        const movement = dt * this.speed * 0.2 * factor;
        group.children.forEach((child) => {
          child.position.x -= movement;
          if (child.position.x < -span / 2) child.position.x += span;
        });
      });
      this.roadSign.position.x -= dt * this.speed * 0.2;
      if (this.roadSign.position.x < -190) this.roadSign.position.x += 380;
      this.waterUniforms.time.value = this.elapsed;
      this.dust.rotation.y = Math.sin(this.elapsed * 0.05) * 0.08;
      this.dust.position.x = Math.sin(this.elapsed * 0.15) * 0.6;
      this.birds.position.x += dt * 0.09;
      this.birds.position.y = 14 + Math.sin(this.elapsed * 0.3) * 0.35;
      this.updateAtmosphere(dt);
      if (this.elapsed - this.lastTelemetry > 0.08) {
        this.lastTelemetry = this.elapsed;
        this.callbacks.onTelemetry?.({ speed: Math.round(this.speed), steer: this.steer, phase: this.phase, mode: this.driveMode });
      }
      this.shadowClock = (this.shadowClock || 0) + rawDelta;
      if (this.shadowClock > 0.25) {
        this.renderer.shadowMap.needsUpdate = true;
        this.shadowClock = 0;
      }
    }
    this.updateCamera(Math.min(rawDelta, 0.12));
    if (this.bloom.enabled) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
  }

  async saveSnapshot() {
    if (this.bloom.enabled) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    return new Promise((resolve) => this.renderer.domElement.toBlob(resolve, 'image/png'));
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    this.controls.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.scene.traverse((object) => {
      object.geometry?.dispose();
      if (Array.isArray(object.material)) object.material.forEach((material) => material.dispose());
      else object.material?.dispose();
    });
  }
}
