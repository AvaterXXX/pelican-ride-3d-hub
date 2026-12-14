(function () {
  window.PelicanCinema = window.PelicanCinema || {};

  class CinemaCamera {
    constructor(camera, domElement) {
      const THREE = window.THREE;
      const OrbitControls = window.THREE_ADDONS.OrbitControls;

      this.camera = camera;
      this.domElement = domElement;

      this.controls = new OrbitControls(camera, domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.065;
      this.controls.maxPolarAngle = Math.PI * 0.492;
      this.controls.minDistance = 1.6;
      this.controls.maxDistance = 38;
      this.controls.target.set(0, 1.05, 0);

      // Interactive pointer drag offset for non-Orbit preset views (so camera is ALWAYS movable!)
      this.userYawOffset = 0;
      this.userPitchOffset = 0;
      this.isDraggingCustom = false;
      this.lastPointerX = 0;
      this.lastPointerY = 0;

      this.bikeMode = 'orbit';
      this.carMode = 'ext_chase';
      this.directorTimer = 0;
      this.directorShotIdx = 0;

      this.prevAnchor = new THREE.Vector3(0, 1.05, 0);
      this.hasAnchor = false;
      this.shakeMag = 0;

      this._tmpPos = new THREE.Vector3();
      this._tmpTarget = new THREE.Vector3();
      this._tmpQuat = new THREE.Quaternion();
      this._tmpVec = new THREE.Vector3();

      this._bindCustomDrag();
      // Set dramatic initial Hollywood 3/4 establishing shot from cliff-side looking toward blazing ocean sunset & bridge!
      this.camera.position.set(-3.3, 1.68, -3.5);
      this.controls.update();
    }

    _bindCustomDrag() {
      this.domElement.addEventListener('pointerdown', (e) => {
        if (!this.controls.enabled && e.button === 0) {
          this.isDraggingCustom = true;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
        }
      });
      window.addEventListener('pointermove', (e) => {
        if (!this.isDraggingCustom) return;
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.userYawOffset = Math.max(-1.6, Math.min(1.6, this.userYawOffset - dx * 0.0045));
        this.userPitchOffset = Math.max(-0.55, Math.min(0.65, this.userPitchOffset - dy * 0.0038));
      });
      window.addEventListener('pointerup', () => {
        this.isDraggingCustom = false;
      });
      // Double-click resets custom look offset cleanly
      this.domElement.addEventListener('dblclick', () => {
        this.userYawOffset = 0;
        this.userPitchOffset = 0;
      });
    }

    setBikeMode(mode, heroAnchor) {
      this.bikeMode = mode;
      this.userYawOffset = 0;
      this.userPitchOffset = 0;
      if (mode === 'orbit' && heroAnchor) {
        this.controls.enabled = true;
        this.controls.target.copy(heroAnchor);
        this.prevAnchor.copy(heroAnchor);
        this.hasAnchor = true;
      } else {
        this.controls.enabled = false;
      }
    }

    setCarMode(mode, carAnchor) {
      this.carMode = mode;
      this.userYawOffset = 0;
      this.userPitchOffset = 0;
      if (mode === 'ext_orbit' && carAnchor) {
        this.controls.enabled = true;
        this.controls.target.copy(carAnchor);
        this.camera.position.set(carAnchor.x - 5.2, carAnchor.y + 2.2, carAnchor.z - 5.4);
        this.prevAnchor.copy(carAnchor);
        this.hasAnchor = true;
        this.controls.update();
      } else {
        this.controls.enabled = false;
      }
    }

    isInteriorCarView() {
      return this.carMode === 'interior_pov' || this.carMode === 'interior_passenger' || this.carMode === 'interior_cabin';
    }

    addShake(amount) {
      this.shakeMag = Math.max(this.shakeMag, amount);
    }

    _updateOrbitFollow(anchor) {
      if (!this.hasAnchor) {
        this.prevAnchor.copy(anchor);
        this.hasAnchor = true;
      }
      const dx = anchor.x - this.prevAnchor.x;
      const dy = anchor.y - this.prevAnchor.y;
      const dz = anchor.z - this.prevAnchor.z;
      this.camera.position.x += dx;
      this.camera.position.y += dy;
      this.camera.position.z += dz;
      this.controls.target.x += dx;
      this.controls.target.y += dy;
      this.controls.target.z += dz;
      this.prevAnchor.copy(anchor);
      this.controls.update();
    }

    _applyFOVAndShake(dt, targetFov, time) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();

      if (this.shakeMag > 0.001) {
        this.camera.position.x += (Math.sin(time * 55) * 0.5 + (Math.random() - 0.5)) * this.shakeMag;
        this.camera.position.y += (Math.cos(time * 62) * 0.5 + (Math.random() - 0.5)) * this.shakeMag;
        this.shakeMag = Math.max(0, this.shakeMag - dt * 1.4);
      }
    }

    updateBike(dt, time, bikeGroup, speedMs, boosting) {
      const THREE = window.THREE;
      const anchor = new THREE.Vector3(bikeGroup.position.x, 1.15, bikeGroup.position.z);
      const yaw = bikeGroup.rotation.y;

      const baseFov = boosting ? 63 : 50 + Math.min(7, speedMs * 0.25);

      if (this.bikeMode === 'orbit') {
        this.controls.enabled = true;
        this._updateOrbitFollow(anchor);
        this._applyFOVAndShake(dt, baseFov, time);
        return;
      }

      this.controls.enabled = false;
      let activeShot = this.bikeMode;

      if (this.bikeMode === 'director') {
        this.directorTimer += dt;
        const shots = ['hero_low', 'closeup', 'heli', 'rear_chase'];
        if (this.directorTimer > 4.2) {
          this.directorTimer = 0;
          this.directorShotIdx = (this.directorShotIdx + 1) % shots.length;
        }
        activeShot = shots[this.directorShotIdx];
      }

      // Compute local offset relative to bike heading + user mouse drag offset
      const localOff = new THREE.Vector3();
      const targetOff = new THREE.Vector3(0, 1.12, 0);

      if (activeShot === 'hero_low') {
        localOff.set(-2.55 + Math.sin(time * 0.5) * 0.35, 1.02 + Math.sin(time * 1.4) * 0.08, -2.55);
        targetOff.set(0, 1.15, -0.15);
      } else if (activeShot === 'heli') {
        const ang = time * 0.32;
        localOff.set(Math.cos(ang) * 7.8, 5.2 + Math.sin(time * 0.6) * 0.7, Math.sin(ang) * 7.8 - 1.5);
        targetOff.set(0, 1.0, -1.0);
      } else if (activeShot === 'closeup') {
        localOff.set(1.38, 1.42, -1.35);
        targetOff.set(0, 1.32, -0.15);
      } else if (activeShot === 'rear_chase') {
        localOff.set(0.6, 1.85, 3.85);
        targetOff.set(0, 1.1, -2.0);
      }

      // Apply interactive user drag rotation around hero!
      localOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + this.userYawOffset);
      localOff.y = Math.max(0.45, localOff.y + this.userPitchOffset * 2.5);

      this._tmpPos.copy(bikeGroup.position).add(localOff);
      this._tmpTarget.copy(bikeGroup.position).add(targetOff);

      const lerpAlpha = Math.min(1, dt * 5.2);
      this.camera.position.lerp(this._tmpPos, lerpAlpha);
      this.camera.lookAt(this._tmpTarget);
      this._applyFOVAndShake(dt, baseFov, time);
    }

    updateCar(dt, time, car) {
      const THREE = window.THREE;
      const carGroup = car.group;
      const chassis = car.chassis;
      const speedKmh = Math.abs(car.speedMs) * 3.6;

      if (this.carMode === 'ext_orbit') {
        this.controls.enabled = true;
        const anchor = new THREE.Vector3(carGroup.position.x, 1.05, carGroup.position.z);
        this._updateOrbitFollow(anchor);
        this._applyFOVAndShake(dt, car.boosting ? 64 : 52, time);
        return;
      }

      this.controls.enabled = false;
      chassis.updateMatrixWorld(true);

      // --- INTERIOR CAR CAMERAS (tightly locked to cabin chassis!) ---
      if (this.carMode === 'interior_pov') {
        // Driver's eye POV framed cleanly behind steering wheel & live glowing digital cluster!
        const localEye = new THREE.Vector3(-0.46, 1.24, 0.10);
        const lookDir = new THREE.Vector3(
          -0.46 + Math.sin(this.userYawOffset) * 8 - car.steerAngle * 0.85,
          1.00 + this.userPitchOffset * 4.5,
          0.10 - Math.cos(this.userYawOffset) * 8
        );
        localEye.applyMatrix4(chassis.matrixWorld);
        lookDir.applyMatrix4(chassis.matrixWorld);

        this.camera.position.copy(localEye);
        this.camera.lookAt(lookDir);
        this._applyFOVAndShake(dt, car.boosting ? 78 : 68 + Math.min(6, speedKmh * 0.025), time);
        return;
      }

      if (this.carMode === 'interior_passenger') {
        // Passenger seat angled toward Pelican driver & cockpit!
        const localEye = new THREE.Vector3(0.54, 1.28, 0.28);
        const lookTarget = new THREE.Vector3(
          -0.44 + Math.sin(this.userYawOffset) * 1.4,
          1.14 + this.userPitchOffset * 0.9,
          -0.28
        );
        localEye.applyMatrix4(chassis.matrixWorld);
        lookTarget.applyMatrix4(chassis.matrixWorld);

        this.camera.position.copy(localEye);
        this.camera.lookAt(lookTarget);
        this._applyFOVAndShake(dt, 58, time);
        return;
      }

      if (this.carMode === 'interior_cabin') {
        // Wide rear-cabin cinematic dashboard & twin bucket seat shot
        const localEye = new THREE.Vector3(0.0, 1.40, 0.96);
        const lookTarget = new THREE.Vector3(
          Math.sin(this.userYawOffset) * 3.5,
          0.98 + this.userPitchOffset * 1.8,
          -2.4
        );
        localEye.applyMatrix4(chassis.matrixWorld);
        lookTarget.applyMatrix4(chassis.matrixWorld);

        this.camera.position.copy(localEye);
        this.camera.lookAt(lookTarget);
        this._applyFOVAndShake(dt, car.boosting ? 74 : 66, time);
        return;
      }

      // --- EXTERIOR CAR CAMERAS ---
      const yaw = carGroup.rotation.y;
      const localOff = new THREE.Vector3();
      const targetOff = new THREE.Vector3(0, 1.0, 0);
      let targetFov = car.boosting ? 68 : 52 + Math.min(10, speedKmh * 0.04);

      if (this.carMode === 'ext_chase') {
        const boostPull = car.boosting ? 1.15 : 0;
        localOff.set(car.driftAngle * -2.2, 2.28, 6.2 + boostPull + Math.min(1.1, speedKmh * 0.004));
        targetOff.set(0, 1.05, -2.5);
      } else if (this.carMode === 'ext_bumper') {
        const localEye = new THREE.Vector3(0.0, 1.06, -1.95);
        const lookAhead = new THREE.Vector3(
          Math.sin(this.userYawOffset) * 8,
          0.92 + this.userPitchOffset * 3.0,
          -14.0
        );
        localEye.applyMatrix4(chassis.matrixWorld);
        lookAhead.applyMatrix4(chassis.matrixWorld);
        this.camera.position.copy(localEye);
        this.camera.lookAt(lookAhead);
        this._applyFOVAndShake(dt, car.boosting ? 78 : 66, time);
        return;
      } else if (this.carMode === 'ext_side') {
        localOff.set(-4.85, 1.72 + Math.sin(time * 0.9) * 0.14, -3.15 + Math.cos(time * 0.45) * 0.8);
        targetOff.set(0, 1.0, -0.2);
        targetFov = 48;
      }

      localOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw + this.userYawOffset);
      localOff.y = Math.max(0.55, localOff.y + this.userPitchOffset * 3.0);

      targetOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);

      this._tmpPos.copy(carGroup.position).add(localOff);
      this._tmpTarget.copy(carGroup.position).add(targetOff);

      const damp = Math.min(1, dt * 6.5);
      this.camera.position.lerp(this._tmpPos, damp);
      this.camera.lookAt(this._tmpTarget);
      this._applyFOVAndShake(dt, targetFov, time);
    }

    // Dedicated Hollywood director shot during Bike <-> Car boarding sequence!
    updateTransition(dt, time, focusPos, phase, isToCar, roadYaw) {
      const THREE = window.THREE;
      this.controls.enabled = false;

      let localOff;
      if (isToCar) {
        if (phase < 1.35) {
          // Wide establishing hero angle showing supercar pulling up beside bike
          localOff = new THREE.Vector3(-4.2, 2.35, -5.6);
        } else if (phase < 3.65) {
          // Heroic low tracking shot of pelican walking across to raised gullwing door!
          localOff = new THREE.Vector3(0.4, 1.48, -4.4);
        } else {
          // Dramatic close push-in as pelican enters driver seat & gullwing door closes!
          localOff = new THREE.Vector3(-2.6, 1.75, -3.6);
        }
      } else {
        localOff = new THREE.Vector3(-2.2, 1.85, -4.8);
      }

      localOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), roadYaw + this.userYawOffset);
      this._tmpPos.copy(focusPos).add(localOff);
      this._tmpTarget.set(focusPos.x, 1.1, focusPos.z);

      this.camera.position.lerp(this._tmpPos, Math.min(1, dt * 3.6));
      this.camera.lookAt(this._tmpTarget);
      this._applyFOVAndShake(dt, 46, time);
    }
  }

  window.PelicanCinema.CinemaCamera = CinemaCamera;
})();
