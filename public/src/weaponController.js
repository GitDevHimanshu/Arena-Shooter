(() => {
  const G = (window.Game = window.Game || {});
  const lerp = THREE.MathUtils.lerp;
  const clamp = THREE.MathUtils.clamp;
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));

  class WeaponController {
    constructor(weaponHolder, config = {}) {
      this.holder = weaponHolder;
      this.cfg = {
        basePos: new THREE.Vector3(0.25, -0.22, -0.45),
        adsPos: new THREE.Vector3(0.0, -0.18, -0.49),
        runPosOffset: new THREE.Vector3(0.045, -0.055, 0.025),
        runRotOffset: new THREE.Euler(-0.26, -0.18, 0.14),

        // Idle breathing
        idleBreathAmpX: 0.0018,
        idleBreathAmpY: 0.0028,
        idleBreathRot: 0.004,
        idleBreathFreq: 1.8,

        // Walking bobbing
        walkBobFreq: 5.4,
        walkBobAmpX: 0.0065,
        walkBobAmpY: 0.008,
        walkBobRotZ: 0.012,
        walkBobRotX: 0.009,

        // Running bobbing
        runBobFreq: 8.2,
        runBobAmpX: 0.012,
        runBobAmpY: 0.015,
        runBobRotZ: 0.022,
        runBobRotX: 0.016,

        // Strafing & deceleration inertia
        strafeDispX: 0.022,
        strafeRollZ: 0.075,
        strafeYawY: 0.02,
        moveDamp: 10,
        stopSettleAmp: 0.012,
        stopSettleDecay: 7,

        // Mouse / camera sway
        swayPosScale: 0.014,
        swayRotScale: 1.0,
        swayMax: 0.055,
        swaySmooth: 14,
        swayReturn: 9,

        // Jumping & landing
        jumpLiftY: 0.024,
        jumpPitchX: 0.045,
        airVelScale: 0.0025,
        landDipScale: 0.0085,
        landMaxDip: 0.095,
        landRecover: 10,
        ...config
      };

      this.dt = 0.016;
      this.time = 0;
      this.velocity = new THREE.Vector3();
      this.isRunning = false;
      this.isGrounded = true;
      this.wasGrounded = true;
      this.prevVy = 0;

      // Smoothed movement & inertia states
      this.moveBlend = 0;
      this.runBlend = 0;
      this.strafe = 0;
      this.prevMoving = false;
      this.stopTimer = 0;
      this.stopDir = 0;

      // Bobbing & breathing
      this.bobPhase = 0;
      this.bobPos = new THREE.Vector3();
      this.bobRot = new THREE.Euler();

      // Mouse sway
      this.prevYaw = 0;
      this.prevPitch = 0;
      this.swayX = 0;
      this.swayY = 0;

      // Jump / landing
      this.jumpOffsetY = 0;
      this.jumpRotX = 0;
      this.landDip = 0;
      this.landSettle = 0;

      // Combined final procedural offsets
      this.posOffset = new THREE.Vector3();
      this.rotOffset = new THREE.Euler();
      this.actionPos = new THREE.Vector3();
      this.actionRot = new THREE.Euler();
    }

    resetWeaponPosition() {
      this.moveBlend = 0;
      this.runBlend = 0;
      this.strafe = 0;
      this.prevMoving = false;
      this.stopTimer = 0;
      this.bobPhase = 0;
      this.swayX = 0;
      this.swayY = 0;
      this.jumpOffsetY = 0;
      this.jumpRotX = 0;
      this.landDip = 0;
      this.landSettle = 0;
      this.wasGrounded = true;
      this.prevVy = 0;
      this.posOffset.set(0, 0, 0);
      this.rotOffset.set(0, 0, 0);
      if (this.holder) {
        this.holder.position.copy(this.cfg.basePos);
        this.holder.rotation.set(0, 0, 0);
      }
    }

    updateMovement() {
      const c = this.cfg;
      const horizSpd = Math.hypot(this.velocity.x, this.velocity.z);
      const wepSpd = G.knifeOut ? 0.94 : ((G.WEPS && G.WEPS[G.wIdx] && G.WEPS[G.wIdx].spd) || 0.85);
      const targetMove = clamp((horizSpd / 7.5) * (0.65 + wepSpd * 0.35), 0, 1.15);
      const targetRun = (this.isRunning && horizSpd > 0.8 && this.isGrounded) ? 1 : 0;

      this.wepSpd = wepSpd;
      this.moveBlend = damp(this.moveBlend, targetMove, c.moveDamp, this.dt);
      this.runBlend = damp(this.runBlend, targetRun, 8, this.dt);

      const rawStrafe = G.keys
        ? ((G.keys.KeyD ? 1 : 0) - (G.keys.KeyA ? 1 : 0) + (G.joyX || 0))
        : 0;
      this.strafe = damp(this.strafe, clamp(rawStrafe, -1, 1), c.moveDamp, this.dt);

      const isMovingNow = horizSpd > 0.6;
      if (this.prevMoving && !isMovingNow) {
        this.stopTimer = 0.45;
        this.stopDir = this.strafe || (Math.sin(this.bobPhase) >= 0 ? 1 : -1);
      }
      this.prevMoving = isMovingNow;
      if (this.stopTimer > 0) this.stopTimer = Math.max(0, this.stopTimer - this.dt);
    }

    updateWeaponSway() {
      const c = this.cfg;
      const curYaw = G.yaw || 0;
      const curPitch = G.pitch || 0;
      const dYaw = curYaw - this.prevYaw;
      const dPitch = curPitch - this.prevPitch;
      this.prevYaw = curYaw;
      this.prevPitch = curPitch;

      const targetX = clamp(dYaw * 0.45, -c.swayMax, c.swayMax);
      const targetY = clamp(dPitch * 0.45, -c.swayMax, c.swayMax);

      // Blend toward fresh mouse delta, then smoothly settle back to neutral
      this.swayX = damp(this.swayX, targetX, Math.abs(dYaw) > 0.0005 ? c.swaySmooth : c.swayReturn, this.dt);
      this.swayY = damp(this.swayY, targetY, Math.abs(dPitch) > 0.0005 ? c.swaySmooth : c.swayReturn, this.dt);
    }

    updateWeaponBob() {
      const c = this.cfg;
      const adsV = G.adsV || 0;
      const adsDamp = 1 - adsV * 0.78;
      const groundedFactor = this.isGrounded ? 1 : 0.22;

      const freq = lerp(c.walkBobFreq, c.runBobFreq, this.runBlend) * (0.6 + (this.wepSpd || 0.85) * 0.4);
      const velFactor = clamp(this.moveBlend, 0, 1.15) * groundedFactor;
      this.bobPhase += this.dt * freq * (0.25 + velFactor * 0.72);

      // Subtle idle breathing when standing still
      const idleWeight = clamp(1 - this.moveBlend * 1.4, 0, 1) * (1 - adsV * 0.6);
      const breathX = Math.cos(this.time * c.idleBreathFreq * 0.6) * c.idleBreathAmpX * idleWeight;
      const breathY = Math.sin(this.time * c.idleBreathFreq) * c.idleBreathAmpY * idleWeight;
      const breathRotZ = Math.sin(this.time * c.idleBreathFreq * 0.5) * c.idleBreathRot * idleWeight;

      // Procedural walking & running bob
      const ampX = lerp(c.walkBobAmpX, c.runBobAmpX, this.runBlend) * velFactor * adsDamp;
      const ampY = lerp(c.walkBobAmpY, c.runBobAmpY, this.runBlend) * velFactor * adsDamp;
      const rotZ = lerp(c.walkBobRotZ, c.runBobRotZ, this.runBlend) * velFactor * adsDamp;
      const rotX = lerp(c.walkBobRotX, c.runBobRotX, this.runBlend) * velFactor * adsDamp;

      const bobX = Math.cos(this.bobPhase * 0.5) * ampX;
      const bobY = Math.abs(Math.sin(this.bobPhase)) * ampY - ampY * 0.5;
      const bobRotZ = Math.cos(this.bobPhase * 0.5) * rotZ;
      const bobRotX = Math.sin(this.bobPhase) * rotX;

      // Subtle physical inertia & settling when stopping
      const settleEnv = this.stopTimer > 0
        ? Math.sin((0.45 - this.stopTimer) * 14) * Math.exp(-(0.45 - this.stopTimer) * c.stopSettleDecay) * c.stopSettleAmp * adsDamp
        : 0;

      this.bobPos.set(breathX + bobX + settleEnv * 0.5 * this.stopDir, breathY + bobY - Math.abs(settleEnv) * 0.6, 0);
      this.bobRot.set(bobRotX - settleEnv * 0.9, 0, breathRotZ + bobRotZ);
    }

    updateJumpLanding() {
      const c = this.cfg;
      const vy = this.velocity.y || 0;
      const adsDamp = 1 - (G.adsV || 0) * 0.65;

      if (!this.isGrounded) {
        const targetLift = (c.jumpLiftY + clamp(vy * c.airVelScale, -0.028, 0.024)) * adsDamp;
        const targetPitch = (vy > 0 ? c.jumpPitchX : -c.jumpPitchX * 0.5) * adsDamp;
        this.jumpOffsetY = damp(this.jumpOffsetY, targetLift, 11, this.dt);
        this.jumpRotX = damp(this.jumpRotX, targetPitch, 10, this.dt);
      } else {
        if (!this.wasGrounded && this.prevVy < -2.5) {
          this.landDip = Math.min(c.landMaxDip, Math.abs(this.prevVy) * c.landDipScale);
          this.landSettle = 0.35;
        }
        this.jumpOffsetY = damp(this.jumpOffsetY, 0, 12, this.dt);
        this.jumpRotX = damp(this.jumpRotX, 0, 12, this.dt);
      }

      if (this.landSettle > 0) this.landSettle = Math.max(0, this.landSettle - this.dt);
      this.landDip = damp(this.landDip, 0, c.landRecover, this.dt);
      this.wasGrounded = this.isGrounded;
      this.prevVy = vy;
    }

    update(deltaTime, playerVelocity, isRunning, isGrounded, nowMs = performance.now()) {
      if (!this.holder) return;
      this.dt = clamp(deltaTime || 0.016, 0.001, 0.05);
      this.time = nowMs * 0.001;
      if (playerVelocity) this.velocity.copy(playerVelocity);
      else this.velocity.set(0, 0, 0);
      this.isRunning = !!isRunning;
      this.isGrounded = !!isGrounded;

      this.updateMovement();
      this.updateWeaponSway();
      this.updateWeaponBob();
      this.updateJumpLanding();

      const c = this.cfg;
      const adsV = G.adsV || 0;
      const adsDamp = 1 - adsV * 0.78;
      const runV = this.runBlend * (1 - adsV);

      // Combine procedural action animations (draw, inspect, knife swing, reload, recoil kick)
      this.actionPos.set(0, 0, 0);
      this.actionRot.set(G.kick * 0.12, 0, 0);
      this.actionPos.z += (G.kick || 0) * 0.09;

      G.boltKick = Math.max(0, (G.boltKick || 0) - this.dt * 14);
      if (G.drawT > 0) {
        G.drawT = Math.max(0, G.drawT - this.dt);
        const d = G.drawT / 0.24, e = d * d;
        this.actionPos.y -= 0.14 * e;
        this.actionRot.x -= 0.45 * e;
        this.actionRot.z += 0.25 * e;
      }
      if (G.ads || G.reloadT > 0 || (G.boltCycleT || 0) > 0 || G.knifeSwingT > 0) G.inspectT = 0;
      if (G.inspectT > 0) {
        G.inspectT = Math.max(0, G.inspectT - this.dt);
        const dur = G.inspectDur || 2.8;
        const p = 1 - G.inspectT / dur;
        const lift = Math.min(1, p / 0.16), drop = Math.min(1, (1 - p) / 0.22);
        const env = Math.sin(lift * Math.PI * 0.5) * Math.sin(drop * Math.PI * 0.5);
        if (G.knifeOut) {
          const spinT = Math.max(0, Math.min(1, (p - 0.14) / 0.68));
          const spin = spinT * spinT * (3 - 2 * spinT) * Math.PI * 2;
          this.actionPos.x -= 0.08 * env;
          this.actionPos.y += 0.03 * env;
          this.actionPos.z += 0.07 * env;
          this.actionRot.set(0.22 * env, spin + 0.35 * env, -0.45 * env);
        } else {
          // Smoothly inspect left side (p: 0..0.5) then flip to right side (p: 0.5..1)
          const flipT = Math.max(0, Math.min(1, (p - 0.38) / 0.28));
          const flip = flipT * flipT * (3 - 2 * flipT);
          const yawAng = 0.82 * (1 - flip) - 0.72 * flip;
          const rollAng = -0.58 * (1 - flip) + 0.48 * flip;
          this.actionPos.x -= 0.09 * env * (1 - adsV);
          this.actionPos.y += 0.028 * env;
          this.actionPos.z += 0.055 * env;
          this.actionRot.set(0.16 * env, yawAng * env, rollAng * env);
        }
      }

      if (G.knifeSwingT > 0) {
        G.knifeSwingT = Math.max(0, G.knifeSwingT - this.dt);
        const ks = Math.sin((G.knifeSwingT / 0.32) * Math.PI);
        this.actionRot.set(-0.55 * ks, 0, 0.75 * ks);
        this.actionPos.z -= 0.1 * ks;
        if (G.knifeSwingT <= 0 && !G.knifeOut && G.knifeModel) {
          G.knifeModel.visible = false;
          G.wepModels[G.wIdx].visible = true;
        }
      } else if (G.reloadT > 0 && G.relDur > 0) {
        const p = 1 - G.reloadT / G.relDur;
        const wp = G.wepParts && G.wepParts[G.wIdx];
        if (G.wIdx === 6) {
          // Snappy Uzi-style PDW reload: crisp upward/left tilt, brisk mag pop & slap-in, sharp charging rack
          if (p < 0.28) {
            const s = p / 0.28;
            this.actionRot.x = 0.28 * s;
            this.actionRot.z = -0.42 * s;
            this.actionPos.y -= 0.02 * s;
            if (wp && wp.mag) { wp.mag.position.y = wp.mag.userData.baseY + (wp.mag.userData.dir || 1) * 0.24 * s; wp.mag.visible = s < 0.88; }
          } else if (p < 0.7) {
            const s = (p - 0.28) / 0.42;
            const slap = s > 0.72 ? Math.sin(((s - 0.72) / 0.28) * Math.PI) : 0;
            this.actionRot.x = 0.28 + 0.1 * slap;
            this.actionRot.z = -0.42;
            this.actionPos.y += -0.02 + 0.032 * slap;
            if (wp && wp.mag) { wp.mag.visible = s > 0.22; wp.mag.position.y = wp.mag.userData.baseY + (wp.mag.userData.dir || 1) * 0.24 * (1 - Math.min(1, s * 1.2)); }
          } else {
            const s = (p - 0.7) / 0.3;
            const rack = Math.sin(Math.min(1, s * 1.35) * Math.PI);
            this.actionRot.x = 0.28 * (1 - s) - 0.08 * rack;
            this.actionRot.z = -0.42 * (1 - s);
            this.actionPos.z += 0.035 * rack;
            if (wp && wp.mag) { wp.mag.position.y = wp.mag.userData.baseY; wp.mag.visible = true; }
            if (wp && wp.bolt) wp.bolt.position.z = wp.bolt.userData.baseZ + 0.075 * rack;
          }
        } else if (p < 0.3) {
          const s = p / 0.3;
          this.actionRot.x = -0.35 * s;
          this.actionRot.z = 0.38 * s;
          if (wp && wp.mag) { wp.mag.position.y = wp.mag.userData.baseY + (wp.mag.userData.dir || -1) * 0.22 * s; wp.mag.visible = s < 0.9; }
          if (wp && wp.hinge) wp.hinge.rotation.x = 0.55 * s;
        } else if (p < 0.72) {
          const s = (p - 0.3) / 0.42;
          this.actionRot.x = -0.35 + (s > 0.75 ? 0.08 * Math.sin((s - 0.75) * 4 * Math.PI) : 0);
          this.actionRot.z = 0.38;
          this.actionPos.y += s > 0.75 ? 0.025 * Math.sin((s - 0.75) * 4 * Math.PI) : 0;
          if (wp && wp.mag) { wp.mag.visible = s > 0.25; wp.mag.position.y = wp.mag.userData.baseY + (wp.mag.userData.dir || -1) * 0.22 * (1 - Math.min(1, s * 1.15)); }
          if (wp && wp.hinge) wp.hinge.rotation.x = 0.55 * (1 - s);
        } else {
          const s = (p - 0.72) / 0.28;
          this.actionRot.x = -0.35 * (1 - s);
          this.actionRot.z = 0.38 * (1 - s);
          const rack = Math.sin(Math.min(1, s * 1.3) * Math.PI);
          this.actionPos.z += 0.03 * rack;
          if (wp && wp.mag) { wp.mag.position.y = wp.mag.userData.baseY; wp.mag.visible = true; }
          if (wp && wp.bolt) wp.bolt.position.z = wp.bolt.userData.baseZ + 0.06 * rack;
          if (wp && wp.hinge) wp.hinge.rotation.x = 0;
        }
      } else if (G.boltCycleT > 0 && G.boltCycleDur > 0) {
        G.boltCycleT = Math.max(0, G.boltCycleT - this.dt);
        const p = 1 - G.boltCycleT / G.boltCycleDur;
        const wp = G.wepParts && G.wepParts[G.wIdx];
        const arch = Math.sin(Math.min(1, Math.max(0, (p - 0.08) / 0.84)) * Math.PI);
        const boltPull = p < 0.15 ? 0 : (p < 0.52 ? (p - 0.15) / 0.37 : (p < 0.85 ? 1 - (p - 0.52) / 0.33 : 0));
        this.actionRot.z += 0.28 * arch;
        this.actionRot.x += 0.14 * arch;
        this.actionPos.x -= 0.028 * arch;
        this.actionPos.z += 0.022 * boltPull;
        if (wp && wp.bolt) wp.bolt.position.z = wp.bolt.userData.baseZ + 0.085 * boltPull;
        if (p >= 0.48 && !G.boltShellDone) {
          G.boltShellDone = true;
          if (G.ejectSniperShell) G.ejectSniperShell();
        }
        if (G.boltCycleT <= 0 && wp && wp.bolt) wp.bolt.position.z = wp.bolt.userData.baseZ;
      } else {
        const wp = G.wepParts && G.wepParts[G.wIdx];
        if (wp && wp.bolt) wp.bolt.position.z = wp.bolt.userData.baseZ + G.boltKick * 0.055;
      }

      // Base ready <-> ADS interpolation + all procedural & action offsets combined cleanly
      const baseX = lerp(c.basePos.x, c.adsPos.x, adsV);
      const baseY = lerp(c.basePos.y, c.adsPos.y, adsV);
      const baseZ = lerp(c.basePos.z, c.adsPos.z, adsV);

      const strafeX = -this.strafe * c.strafeDispX * adsDamp;
      const swayPosX = -this.swayX * c.swayPosScale * (1 - adsV * 0.5);
      const swayPosY = this.swayY * c.swayPosScale * (1 - adsV * 0.5);
      const landSettleWave = this.landSettle > 0 ? Math.sin((0.35 - this.landSettle) * 18) * this.landSettle * 0.035 : 0;

      this.posOffset.set(
        this.bobPos.x + strafeX + swayPosX + c.runPosOffset.x * runV + this.actionPos.x,
        this.bobPos.y + this.jumpOffsetY - this.landDip + landSettleWave + swayPosY + c.runPosOffset.y * runV + this.actionPos.y,
        c.runPosOffset.z * runV + this.actionPos.z
      );

      this.rotOffset.set(
        this.bobRot.x + this.jumpRotX - this.landDip * 0.65 - this.swayY * c.swayRotScale + c.runRotOffset.x * runV + this.actionRot.x,
        -this.strafe * c.strafeYawY * adsDamp - this.swayX * c.swayRotScale + c.runRotOffset.y * runV + this.actionRot.y,
        this.bobRot.z - this.strafe * c.strafeRollZ * adsDamp + c.runRotOffset.z * runV + this.actionRot.z
      );

      // Apply final position & rotation smoothly (clamped Z so it never clips camera)
      this.holder.position.set(
        baseX + this.posOffset.x,
        baseY + this.posOffset.y,
        Math.min(-0.34, baseZ + this.posOffset.z)
      );
      this.holder.rotation.copy(this.rotOffset);
    }
  }

  G.WeaponController = WeaponController;
  window.WeaponController = WeaponController;
})();
