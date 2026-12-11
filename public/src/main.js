(() => {
  const G = window.Game;
  const { $, R, scene, cam, ren, gun, flash, muzzle, boomLight, JP, PK, WEPS, groundAt, resolve, snd } = G;

  G.playing = false;
  G.musicOn = true;
  G.dead = false;
  G.ads = false;
  G.wIdx = 0; G.wState = [];
  G.dmgMul = 1; G.rateMul = 1; G.spdMul = 1; G.maxHp = 100;
  G.hp = 100; G.score = 0; G.wave = 0;
  G.spawnT = 0; G.waveDelay = 1.5; G.reloadT = 0; G.relDur = 1; G.fireT = 0;
  G.vy = 0; G.yaw = 0; G.pitch = 0; G.eyeH = 1.7;
  G.dashCd = 0; G.dashT = 0; G.dashV = G.V();
  G.overT = 0; G.shake = 0; G.streak = 0; G.streakT = 0;
  G.kick = 0; G.msgT = 0; G.pst = 0; G.blitzT = 180;

  let bestScore = +(localStorage.getItem('arena_best_score') || 0);
  let bestWave = +(localStorage.getItem('arena_best_wave') || 0);
  function showBest() { $('best').textContent = bestScore ? `Best Score: ${bestScore}  •  Best Wave: ${bestWave}` : ''; }
  showBest();

  G.say = (t, s = 2) => { $('msg').textContent = t; G.msgT = s; };

  function clearAll() {
    [...G.E.map(e => e.g), ...G.PR.map(p => p.m), ...G.RG.map(r => r.m), ...G.FX.map(f => f.m), ...PK.map(k => k.m)].forEach(o => scene.remove(o));
    G.E.length = 0; G.Q.length = 0; G.PR.length = 0; G.RG.length = 0; G.FX.length = 0; PK.length = 0;
  }

  G.reset = () => {
    clearAll();
    G.spawnBarrels();
    G.maxHp = 100; G.hp = 100; G.dmgMul = 1; G.rateMul = 1; G.spdMul = 1;
    G.wState = WEPS.map(w => ({ ammo: w.mag, res: w.res }));
    G.wIdx = 0;
    G.wepModels.forEach((m, idx) => { m.visible = idx === 0; });
    flash.position.z = -WEPS[0].len - 0.08;
    G.score = 0; G.wave = 0; G.spawnT = 0; G.waveDelay = 1.5;
    G.reloadT = 0; G.fireT = 0; G.vy = 0; G.yaw = 0; G.pitch = 0; G.eyeH = 1.7;
    G.dashCd = 0; G.dashT = 0; G.overT = 0; G.shake = 0; G.streak = 0; G.streakT = 0;
    G.ads = false; G.dead = false; G.blitzT = 180; G.pendingSubmit = false;
    $('subStatus').textContent = '';
    $('playBtn').textContent = '▶ PLAY';
    cam.position.set(0, 1.7, 0);
    G.renderWepHud();
    G.say('Get ready...', 2);
  };

  G.hurt = n => {
    if (G.dead) return;
    G.hp -= n;
    $('dmg').style.opacity = 0.8;
    setTimeout(() => ($('dmg').style.opacity = 0), 150);
    snd.hurt();
    if (G.hp <= 0) { G.hp = 0; G.die(); }
  };

  G.die = (timeUp = false) => {
    G.dead = true; G.ads = false; G.playing = false; G.mouse = false; G.tFire = false; G.tCrouch = false;
    if (document.pointerLockElement) document.exitPointerLock();
    if (G.score > bestScore) { bestScore = G.score; localStorage.setItem('arena_best_score', bestScore); }
    if (G.wave > bestWave) { bestWave = G.wave; localStorage.setItem('arena_best_wave', bestWave); }
    showBest();
    $('title').textContent = timeUp ? 'TIME UP!' : 'YOU DIED';
    $('sub').textContent = `${G.MODES[G.mode].label} (${G.DIFFS[G.diff].label})  •  Score ${G.score}  •  Wave ${G.wave}`;
    $('playBtn').textContent = '▶ PLAY AGAIN';
    $('menu').style.display = 'flex';
    $('touch').style.display = 'none';
    G.submitScore();
  };

  function nextWave() {
    G.wave++;
    const boss = G.mode === 'boss' || G.wave % 5 === 0;
    const n = G.mode === 'boss' ? 2 + G.wave : 4 + G.wave * 2 - (boss ? 4 : 0);
    const pool = [['grunt', 5]];
    if (G.wave >= 2 || G.mode === 'boss') pool.push(['runner', 3]);
    if (G.wave >= 3 || G.mode === 'boss') pool.push(['shooter', 3]);
    if (G.wave >= 4) pool.push(['tank', 1.5]);
    if (G.wave >= 5) pool.push(['thrower', 2]);
    const tot = pool.reduce((a, p) => a + p[1], 0);
    G.Q.length = 0;
    for (let i = 0; i < n; i++) {
      let r = R(0, tot);
      for (const [t, w] of pool) { if ((r -= w) <= 0) { G.Q.push(t); break; } }
    }
    if (boss) G.Q.unshift('boss');
    G.say(boss ? '⚠ BOSS WAVE ' + G.wave : 'Wave ' + G.wave, 3);
  }

  G.reset();

  let last = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const pos = cam.position;

    for (let i = 0; i < JP.length; i++) JP[i].m.rotation.y += dt * 2;

    if (G.playing) {
      const crouch = G.tCrouch || G.keys.KeyC || G.keys.ControlLeft || G.keys.ControlRight;
      const prevEye = G.eyeH, targetEye = crouch ? 1.0 : 1.7;
      G.eyeH += (targetEye - G.eyeH) * Math.min(1, dt * 14);
      const baseGround = groundAt(pos, 0.45, pos.y - prevEye);
      if (pos.y <= baseGround + prevEye + 0.03) pos.y = Math.max(pos.y - (prevEye - G.eyeH), baseGround + G.eyeH);

      const f = (G.keys.KeyW ? 1 : 0) - (G.keys.KeyS ? 1 : 0) - G.joyY;
      const s = (G.keys.KeyD ? 1 : 0) - (G.keys.KeyA ? 1 : 0) + G.joyX;
      const len = Math.max(1, Math.hypot(f, s)), mv = Math.min(1, Math.hypot(f, s));
      const sp = (crouch ? 3.8 : (G.keys.ShiftLeft ? 10 : 6.5)) * G.spdMul;
      pos.x += (-Math.sin(G.yaw) * f + Math.cos(G.yaw) * s) / len * sp * dt;
      pos.z += (-Math.cos(G.yaw) * f - Math.sin(G.yaw) * s) / len * sp * dt;

      if (G.dashT > 0) { G.dashT -= dt; pos.addScaledVector(G.dashV, dt); }
      G.dashCd = Math.max(0, G.dashCd - dt);
      G.overT = Math.max(0, G.overT - dt);
      if (G.streakT > 0) { G.streakT -= dt; if (G.streakT <= 0) G.streak = 0; }

      const gy = groundAt(pos, 0.45, pos.y - G.eyeH), floorY = gy + G.eyeH;
      if (G.keys.Space && pos.y <= floorY + 0.03) G.vy = 7.4;
      G.vy -= 22 * dt;
      pos.y = Math.max(floorY, pos.y + G.vy * dt);
      if (pos.y === floorY && G.vy < 0) G.vy = 0;

      for (let i = 0; i < JP.length; i++) {
        if (Math.hypot(pos.x - JP[i].x, pos.z - JP[i].z) < 1.4 && pos.y - G.eyeH < 0.4) {
          G.vy = 14.5; snd.reload(); G.say('BOOST!', 0.6);
        }
      }
      resolve(pos, 0.45, pos.y - G.eyeH);

      G.shake = Math.max(0, G.shake - dt * 2.4);
      cam.rotation.set(G.pitch + R(-G.shake, G.shake) * 0.04, G.yaw + R(-G.shake, G.shake) * 0.04, 0);

      // Only update projection matrix when FOV actually changes
      const targetFov = G.ads ? Math.min(G.cfg.fov, WEPS[G.wIdx].fov) : G.cfg.fov;
      if (Math.abs(targetFov - cam.fov) > 0.01) {
        cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 12);
        cam.updateProjectionMatrix();
      }

      if (mv > 0.15 && pos.y <= floorY + 0.03) {
        G.pst -= dt;
        if (G.pst <= 0) { G.pst = G.keys.ShiftLeft ? 0.27 : 0.4; snd.step(null, 0.14); }
      }
      G.updateListener(pos, G.yaw);

      G.fireT -= dt;
      if (G.reloadT > 0) {
        G.reloadT -= dt;
        if (G.reloadT <= 0) {
          const w = WEPS[G.wIdx], ws = G.wState[G.wIdx], n = Math.min(w.mag - ws.ammo, ws.res);
          ws.ammo += n; ws.res -= n; G.renderWepHud();
        }
      }

      let autoAim = false;
      if (G.cfg.auto && G.isTouchMode() && G.E.length) {
        G.ray.setFromCamera({ x: 0, y: 0 }, cam);
        G.ray.far = 70;
        const ah = G.ray.intersectObjects(G.hitTargets)[0];
        autoAim = !!(ah && ah.object.userData && ah.object.userData.e);
      }
      if ((G.mouse || G.tFire || autoAim) && G.fireT <= 0 && G.reloadT <= 0 && (G.wState[G.wIdx].ammo > 0 || G.overT > 0)) G.shoot();

      // Pickups
      for (let i = PK.length - 1; i >= 0; i--) {
        const k = PK[i]; k.t += dt; k.m.rotation.y += dt * 2.5; k.m.position.y = 0.6 + Math.sin(k.t * 4) * 0.15;
        if (Math.hypot(pos.x - k.m.position.x, pos.z - k.m.position.z) < 1.6) {
          if (k.d.type === 'hp') G.hp = Math.min(G.maxHp, G.hp + 25);
          else if (k.d.type === 'ammo') { WEPS.forEach((w, j) => { G.wState[j].res += Math.ceil(w.mag * 1.5); }); G.renderWepHud(); }
          else G.overT = 6;
          G.say(k.d.msg, 1.2); snd.reload(); scene.remove(k.m); PK.splice(i, 1);
        } else if (k.t > 18) { scene.remove(k.m); PK.splice(i, 1); }
      }

      // Waves & Blitz timer
      if (G.mode === 'blitz') {
        G.blitzT -= dt;
        if (G.blitzT <= 0) { G.blitzT = 0; G.die(true); }
      }
      if (G.Q.length) {
        G.spawnT -= dt;
        const rate = G.mode === 'blitz' ? Math.max(0.25, 0.8 - G.wave * 0.05) : Math.max(0.35, 1.1 - G.wave * 0.05);
        if (G.spawnT <= 0 && G.E.length < 16) { G.spawn(G.Q.shift()); G.spawnT = rate; }
      } else if (!G.E.length) {
        G.waveDelay -= dt;
        if (G.waveDelay <= 0) {
          if (G.wave > 0) { G.hp = Math.min(G.maxHp, G.hp + (G.mode === 'boss' ? 50 : 25)); WEPS.forEach((w, j) => { G.wState[j].res += w.mag; }); }
          nextWave(); G.waveDelay = G.mode === 'blitz' ? 1.2 : 3; G.renderWepHud();
        }
      }

      G.updateEnemies(dt, now);
      G.updateProjectiles(dt);
      G.updateFX(dt);
    }

    G.kick = Math.max(0, G.kick - dt * 10);
    const moving = G.keys.KeyW || G.keys.KeyS || G.keys.KeyA || G.keys.KeyD || G.joyX || G.joyY;
    const strafe = (G.keys.KeyD ? 1 : 0) - (G.keys.KeyA ? 1 : 0) + G.joyX;
    const sprinting = G.playing && G.keys.ShiftLeft && moving && !G.ads && G.reloadT <= 0 && G.fireT <= 0;
    const targetTilt = (G.playing && !G.ads) ? -strafe * 0.065 : 0;
    const targetSprintX = sprinting ? -0.22 : 0;
    gun.position.x += ((G.ads ? 0 : 0.25) - gun.position.x) * Math.min(1, dt * 14);
    gun.position.z = -0.45 + G.kick * 0.08;
    gun.rotation.x += ((G.kick * 0.1 + (G.reloadT > 0 ? -0.6 : targetSprintX)) - gun.rotation.x) * Math.min(1, dt * 16);
    gun.rotation.z += (targetTilt - gun.rotation.z) * Math.min(1, dt * 12);
    gun.position.y = (G.ads ? -0.18 : (sprinting ? -0.25 : -0.22)) + Math.sin(now / (sprinting ? 140 : 200)) * (moving ? (sprinting ? 0.013 : 0.008) : 0);
    muzzle.intensity = Math.max(0, muzzle.intensity - dt * 60);
    flash.visible = muzzle.intensity > 1;
    boomLight.intensity = Math.max(0, boomLight.intensity - dt * 20);

    G.updateTracers(dt);
    if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) $('msg').textContent = ''; }
    G.updateHud();
    G.radar(dt);
    ren.render(scene, cam);
  }

  requestAnimationFrame(loop);
})();
