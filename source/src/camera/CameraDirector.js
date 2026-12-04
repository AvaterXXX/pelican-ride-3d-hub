import * as THREE from 'three';

export const BIKE_CAMERAS = [
  { id: 'cinematic', label: '电影智能运镜', group: 'exterior' },
  { id: 'orbit', label: '自由环绕', group: 'exterior' },
  { id: 'low_hero', label: '低空英雄追拍', group: 'exterior' },
  { id: 'side_track', label: '海岸侧面跟拍', group: 'exterior' },
  { id: 'drone', label: '无人机航拍', group: 'exterior' }
];

export const CAR_CAMERAS = [
  { id: 'car_chase', label: '车尾动态追拍', group: 'exterior' },
  { id: 'car_cinematic', label: '电影环拍大片', group: 'exterior' },
  { id: 'car_drone', label: '直升机航拍', group: 'exterior' },
  { id: 'car_orbit', label: '车外自由环绕', group: 'exterior' },
  { id: 'car_driver_pov', label: '车内 · 主驾视角', group: 'interior' },
  { id: 'car_cabin_cam', label: '车内 · 副驾特写', group: 'interior' }
];

export class CameraDirector {
  constructor(camera, domElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.mode = 'cinematic';
    this.autoTime = 0;

    // Interactive user camera offsets (works in EVERY camera mode!)
    this.isDragging = false;
    this.isPanning = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;

    // Orbit spherical offsets
    this.orbitYaw = 0.55;
    this.orbitPitch = 0.22;
    this.orbitRadius = 5.6;
    this.userYawOffset = 0;
    this.userPitchOffset = 0;
    this.userZoomScale = 1.0;
    this.userPanY = 0;
    this.idleSinceDrag = 99;

    // Interior free-look head turn
    this.interiorLookYaw = 0;
    this.interiorLookPitch = 0;

    // Smoothed camera state (opens on dramatic front-3/4 Hollywood hero angle showing Pelican's face & sunglasses!)
    this.currentPos = new THREE.Vector3(-1.4, 1.8, -3.4);
    this.currentTarget = new THREE.Vector3(1.8, 1.15, 0);
    this.currentFov = 48;

    // Hollywood camera shake & breathing
    this.shakeAmount = 0;
    this.shakeEnabled = true;

    this._bindPointerEvents();
  }

  _bindPointerEvents() {
    const el = this.domElement;

    el.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        this.isPanning = true;
      } else {
        this.isDragging = true;
      }
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.idleSinceDrag = 0;
      el.setPointerCapture?.(e.pointerId);
    });

    el.addEventListener('pointermove', (e) => {
      if (!this.isDragging && !this.isPanning) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.idleSinceDrag = 0;

      if (this.isInterior()) {
        // Free head-look inside cockpit!
        this.interiorLookYaw = THREE.MathUtils.clamp(this.interiorLookYaw - dx * 0.0055, -1.45, 1.45);
        this.interiorLookPitch = THREE.MathUtils.clamp(this.interiorLookPitch - dy * 0.004, -0.55, 0.55);
      } else if (this.isPanning) {
        this.userPanY = THREE.MathUtils.clamp(this.userPanY + dy * 0.01, -1.2, 3.0);
      } else {
        if (this.mode === 'orbit' || this.mode === 'car_orbit') {
          this.orbitYaw -= dx * 0.0075;
          this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.05, 1.35);
        } else {
          this.userYawOffset -= dx * 0.007;
          this.userPitchOffset = THREE.MathUtils.clamp(this.userPitchOffset + dy * 0.0055, -0.35, 0.95);
        }
      }
    });

    const endDrag = () => {
      this.isDragging = false;
      this.isPanning = false;
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.idleSinceDrag = 0;
      if (this.mode === 'orbit' || this.mode === 'car_orbit') {
        this.orbitRadius = THREE.MathUtils.clamp(this.orbitRadius * (1 + e.deltaY * 0.001), 2.2, 24);
      } else {
        this.userZoomScale = THREE.MathUtils.clamp(this.userZoomScale * (1 + e.deltaY * 0.001), 0.52, 2.3);
      }
    }, { passive: false });

    el.addEventListener('dblclick', () => {
      this.resetUserOffsets();
    });

    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  resetUserOffsets() {
    this.userYawOffset = 0;
    this.userPitchOffset = 0;
    this.userZoomScale = 1.0;
    this.userPanY = 0;
    this.interiorLookYaw = 0;
    this.interiorLookPitch = 0;
  }

  setMode(modeId, immediateSnap = false) {
    if (this.mode !== modeId) {
      this.mode = modeId;
      this.resetUserOffsets();
      if (modeId === 'orbit') {
        this.orbitYaw = 0.65;
        this.orbitPitch = 0.24;
        this.orbitRadius = 5.4;
      } else if (modeId === 'car_orbit') {
        this.orbitYaw = -0.68;
        this.orbitPitch = 0.22;
        this.orbitRadius = 7.4;
      }
      if (immediateSnap) {
        this._snapNext = true;
      }
    }
  }

  isInterior() {
    return this.mode === 'car_driver_pov' || this.mode === 'car_cabin_cam';
  }

  isDriverPOV() {
    return this.mode === 'car_driver_pov';
  }

  addShake(amount) {
    this.shakeAmount = Math.min(1.0, this.shakeAmount + amount);
  }

  _sphericalPoint(center, radius, yaw, pitch) {
    const clampedP = THREE.MathUtils.clamp(pitch, 0.04, 1.44);
    const cosP = Math.cos(clampedP);
    return new THREE.Vector3(
      center.x + Math.sin(yaw) * cosP * radius,
      Math.max(0.28, center.y + Math.sin(clampedP) * radius),
      center.z + Math.cos(yaw) * cosP * radius
    );
  }

  update(dt, {
    vehicleMode, // 'bicycle' | 'car' | 'transition'
    bicycle,
    supercar,
    pelican,
    speedMps,
    nitroActive,
    stuntAction,
    transitionState
  }) {
    this.autoTime += dt;
    if (!this.isDragging && !this.isPanning) {
      this.idleSinceDrag += dt;
    }

    // Decay impact shake
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 2.2);

    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    let desiredFov = 50;
    let lerpRate = 6.2;

    if (vehicleMode === 'transition' && transitionState) {
      // Hollywood one-take cutscene camera framing the dismount, walk, gullwing boarding & ignition!
      const focus = transitionState.cameraFocus;
      const yaw = transitionState.cameraYaw + this.userYawOffset;
      const pitch = transitionState.cameraPitch + this.userPitchOffset;
      const dist = transitionState.cameraDist * this.userZoomScale;
      desiredTarget.copy(focus);
      desiredTarget.y += this.userPanY;
      desiredPos.copy(this._sphericalPoint(desiredTarget, dist, yaw, pitch));
      desiredFov = transitionState.fov || 46;
      lerpRate = 4.6;
    } else if (vehicleMode === 'bicycle') {
      const anchor = bicycle.root.position.clone();
      anchor.y += 1.05 + bicycle.jumpY * 0.55 + this.userPanY;

      if (this.mode === 'orbit') {
        desiredTarget.copy(anchor);
        desiredPos.copy(this._sphericalPoint(anchor, this.orbitRadius, this.orbitYaw, this.orbitPitch));
        desiredFov = 48;
      } else if (this.mode === 'low_hero') {
        const yaw = -0.34 + Math.sin(this.autoTime * 0.5) * 0.14 + this.userYawOffset;
        const pitch = 0.08 + this.userPitchOffset;
        const radius = (3.4 + (nitroActive ? 0.6 : 0)) * this.userZoomScale;
        desiredTarget.copy(anchor).add(new THREE.Vector3(0, 0.15, -0.6));
        desiredPos.copy(this._sphericalPoint(desiredTarget, radius, yaw, pitch));
        desiredFov = 56 + (nitroActive ? 14 : 0);
      } else if (this.mode === 'side_track') {
        // Classic coastal tracking shot framing pelican against the golden ocean!
        const yaw = -Math.PI * 0.5 + 0.18 + this.userYawOffset;
        const pitch = 0.12 + this.userPitchOffset;
        const radius = 5.2 * this.userZoomScale;
        desiredTarget.copy(anchor).add(new THREE.Vector3(0, 0.05, -0.3));
        desiredPos.copy(this._sphericalPoint(desiredTarget, radius, yaw, pitch));
        desiredFov = 46;
      } else if (this.mode === 'drone') {
        const yaw = 0.52 + Math.sin(this.autoTime * 0.22) * 0.4 + this.userYawOffset;
        const pitch = 0.68 + this.userPitchOffset;
        const radius = 14.5 * this.userZoomScale;
        desiredTarget.copy(anchor).add(new THREE.Vector3(0, -0.2, -3.5));
        desiredPos.copy(this._sphericalPoint(desiredTarget, radius, yaw, pitch));
        desiredFov = 50;
      } else {
        // 'cinematic' Hollywood intelligent auto-director: starts on heroic front-3/4 showcasing Pelican's sunglasses & beak,
        // then smoothly sweeps to coastal side profile and dynamic rear chase!
        const cycle = this.autoTime * 0.24;
        const autoYaw = -2.25 + Math.sin(cycle) * 1.35;
        const autoPitch = 0.15 + (Math.cos(cycle * 0.7) * 0.5 + 0.5) * 0.14;
        const stuntPull = stuntAction === 'nohands' ? 5.2 : (stuntAction === 'wheelie' ? 4.3 : 4.4);
        const radius = stuntPull * this.userZoomScale;
        desiredTarget.copy(anchor).add(new THREE.Vector3(0, 0.06, -0.15));
        desiredPos.copy(this._sphericalPoint(desiredTarget, radius, autoYaw + this.userYawOffset, autoPitch + this.userPitchOffset));
        desiredFov = 46 + Math.min(16, speedMps * 0.42) + (nitroActive ? 10 : 0);
      }
    } else if (vehicleMode === 'car') {
      supercar.root.updateMatrixWorld(true);
      const carPos = supercar.root.position;

      if (this.mode === 'car_driver_pov') {
        // 1st-Person Interior Driver POV: locked tightly to cockpit seat with user free-look!
        supercar.driverPovAnchor.getWorldPosition(desiredPos);

        // Look slightly downward along the coastal highway so full digital gauges + steering wheel + horizon shine!
        const lookLocal = new THREE.Vector3(0.03, -0.75, -12);
        const headQuat = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(this.interiorLookPitch, this.interiorLookYaw - supercar.steerInput * 0.12, 0, 'YXZ')
        );
        lookLocal.applyQuaternion(headQuat);
        desiredTarget.copy(desiredPos).add(lookLocal.applyQuaternion(supercar.chassis.getWorldQuaternion(new THREE.Quaternion())));
        desiredFov = THREE.MathUtils.clamp((66 + Math.min(12, speedMps * 0.16) + (nitroActive ? 8 : 0)) * (0.7 + this.userZoomScale * 0.3), 42, 92);
        lerpRate = 28;
      } else if (this.mode === 'car_cabin_cam') {
        // Classic Fast & Furious Passenger-Side Dashboard Camera framing Pelican's full face, sunglasses, beak & wheel!
        supercar.cabinCopilotAnchor.getWorldPosition(desiredPos);

        const targetLocal = new THREE.Vector3(-0.46, 0.94, 0.04);
        supercar.chassis.localToWorld(targetLocal);
        const offsetVec = targetLocal.clone().sub(desiredPos);
        offsetVec.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.interiorLookYaw * 0.65);
        offsetVec.y += this.interiorLookPitch * 0.45;
        desiredTarget.copy(desiredPos).add(offsetVec);
        desiredFov = THREE.MathUtils.clamp(56 * (0.75 + this.userZoomScale * 0.25), 38, 76);
        lerpRate = 28;
      } else if (this.mode === 'car_orbit') {
        desiredTarget.set(carPos.x, 0.95 + this.userPanY, carPos.z);
        desiredPos.copy(this._sphericalPoint(desiredTarget, this.orbitRadius, this.orbitYaw, this.orbitPitch));
        desiredFov = 50;
      } else if (this.mode === 'car_drone') {
        const yaw = 0.45 + Math.sin(this.autoTime * 0.18) * 0.38 + this.userYawOffset;
        const pitch = 0.64 + this.userPitchOffset;
        const radius = 18.5 * this.userZoomScale;
        desiredTarget.set(carPos.x, 0.8 + this.userPanY, carPos.z - 6.0);
        desiredPos.copy(this._sphericalPoint(desiredTarget, radius, yaw, pitch));
        desiredFov = 52;
      } else if (this.mode === 'car_cinematic') {
        // Multi-beat Hollywood car action camera: sweeps low front-3/4 (showing pelican inside!), low wheel-track, and rear quarter!
        const phase = (this.autoTime * 0.22) % 3;
        let autoYaw, autoPitch, radius;
        if (phase < 1.1) {
          // Dramatic reverse hood-angle looking back at pelican behind the wheel!
          const u = phase / 1.1;
          autoYaw = THREE.MathUtils.lerp(-2.55, -2.05, u);
          autoPitch = 0.14;
          radius = 5.4;
        } else if (phase < 2.1) {
          // Low coastal tracking side angle
          const u = (phase - 1.1) / 1.0;
          autoYaw = THREE.MathUtils.lerp(-1.45, -0.55, u);
          autoPitch = 0.12;
          radius = 6.2;
        } else {
          // Wide dramatic chase quarter
          const u = (phase - 2.1) / 0.9;
          autoYaw = THREE.MathUtils.lerp(0.35, 0.85, u);
          autoPitch = 0.22;
          radius = 7.2;
        }
        desiredTarget.set(carPos.x, 0.95 + this.userPanY, carPos.z - 0.5);
        desiredPos.copy(this._sphericalPoint(desiredTarget, radius * this.userZoomScale, autoYaw + this.userYawOffset, autoPitch + this.userPitchOffset));
        desiredFov = 48 + Math.min(16, speedMps * 0.2) + (nitroActive ? 10 : 0);
        lerpRate = 4.5;
      } else {
        // 'car_chase' dynamic Need-for-Speed / Hollywood pursuit chase cam (framed cleanly above bottom HUD!)
        const driftSwing = -supercar.steerInput * (supercar.isDrifting ? 0.34 : 0.14);
        const speedPull = Math.min(1.6, speedMps * 0.022) + (nitroActive ? 1.1 : 0);
        const yaw = driftSwing + this.userYawOffset;
        const pitch = 0.20 + this.userPitchOffset;
        const radius = (6.8 + speedPull) * this.userZoomScale;
        desiredTarget.set(carPos.x, 0.72 + this.userPanY, carPos.z - 2.6);
        desiredPos.copy(this._sphericalPoint(desiredTarget, radius, yaw, pitch));
        desiredFov = 54 + Math.min(18, speedMps * 0.24) + (nitroActive ? 11 : 0);
        lerpRate = 7.5;
      }
    }

    // Smooth camera interpolation or instant snap on interior switch
    if (this._snapNext) {
      this.currentPos.copy(desiredPos);
      this.currentTarget.copy(desiredTarget);
      this.currentFov = desiredFov;
      this._snapNext = false;
    } else {
      const alpha = Math.min(1, dt * lerpRate);
      this.currentPos.lerp(desiredPos, alpha);
      this.currentTarget.lerp(desiredTarget, alpha);
      this.currentFov += (desiredFov - this.currentFov) * Math.min(1, dt * 6);
    }

    // Subtle Hollywood handheld shake / speed rumble
    const shakeOffset = new THREE.Vector3();
    if (this.shakeEnabled) {
      const speedRumble = Math.max(0, (speedMps - 28) / 55) * 0.032 + (nitroActive ? 0.048 : 0);
      const totalShake = (speedRumble + this.shakeAmount * 0.22) * (this.isInterior() ? 0.25 : 1.0);
      if (totalShake > 0.0005) {
        const t = performance.now() * 0.04;
        shakeOffset.set(
          (Math.sin(t * 1.7) + Math.cos(t * 3.1)) * totalShake,
          (Math.cos(t * 2.3) + Math.sin(t * 4.2)) * totalShake * 0.7,
          0
        );
      }
    }

    this.camera.position.copy(this.currentPos).add(shakeOffset);
    this.camera.lookAt(this.currentTarget);

    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
