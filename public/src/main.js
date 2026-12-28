(() => {
  const G = window.Game;
  const { $, R, clamp, scene, cam, ren, gun, flash, muzzle, boomLight, JP, PK, WEPS, groundAt, resolve, snd, tC } = G;
  const wepCtrl = (G.wepCtrl = new G.WeaponController(gun));

  G.playing = false;
  G.musicOn = true;
  G.dead = false;
  G.ads = false;
  G.wIdx = 0; G.wState = [];
  G.dmgMul = 1; G.rateMul = 1; G.spdMul = 1; G.maxHp = 100;
  G.hp = 100; G.score = 0; G.wave = 0;
  G.spawnT = 0; G.waveDelay = 1.5; G.reloadT = 0; G.relDur = 1; G.fireT = 0;
  G.vy = 0; G.yaw = 0; G.pitch = 0; G.eyeH = 1.7;
  G.overT = 0; G.shake = 0; G.streak = 0; G.streakT = 0;
  G.kick = 0; G.recoilPitch = 0; G.recoilYaw = 0; G.boltKick = 0; G.drawT = 0; G.landDip = 0; G.camRoll = 0; G.inspectT = 0; G.crossBloom = 5; G.meleeT = 0; G.msgT = 0; G.pst = 0; G.blitzT = 180; G.velX = 0; G.velZ = 0; G.swayX = 0; G.swayY = 0; G.prevYaw = 0; G.prevPitch = 0; G.fps = 60;
  let _fpsCnt = 0, _fpsT = performance.now();

  let bestScore = +(localStorage.getItem('arena_best_score') || 0);
  let bestWave = +(localStorage.getItem('arena_best_wave') || 0);
  function showBest() { $('best').textContent = bestScore ? `Best Score: ${bestScore}  •  Best Wave: ${bestWave}` : ''; }
  G.setBest = (sc, wv) => {
    bestScore = Number(sc) || 0;
    bestWave = Number(wv) || 0;
    localStorage.setItem('arena_best_score', bestScore);
    localStorage.setItem('arena_best_wave', bestWave);
    showBest();
  };
  showBest();

  G.say = (t, s = 2) => { $('msg').textContent = t; G.msgT = s; };

  function clearAll() {
    [...G.E.map(e => e.g), ...G.PR.map(p => p.m), ...G.RG.map(r => r.m), ...G.FX.map(f => f.m), ...PK.map(k => k.m)].forEach(o => scene.remove(o));
    G.E.length = 0; G.Q.length = 0; G.PR.length = 0; G.RG.length = 0; G.FX.length = 0; PK.length = 0;
  }

  G.reset = (keepNet = false) => {
    if (!keepNet && G.net && G.net.active) G.net.leave();
    clearAll();
    if (!keepNet && G.loadMap && G.map) G.loadMap(G.map);
    else G.spawnBarrels();
    const startHp = (!keepNet && G.DIFFS[G.diff] && G.DIFFS[G.diff].startHp) || 100;
    G.maxHp = startHp; G.hp = startHp; G.dmgMul = 1; G.rateMul = 1; G.spdMul = 1;
    G.wState = WEPS.map(w => ({ ammo: w.mag, res: keepNet ? 999 : w.res }));
    if (keepNet && G.net) {
      const rule = (G.net.opts && G.net.opts.wepRule) || 'all';
      if (rule === 'all') {
        G.slots = [0, 1, 6, 2, 3, 4];
      } else {
        const allow = G.allowedWeps ? G.allowedWeps() : [0];
        G.slots = allow[0] === 0 ? [0, -1] : [allow[0], 0];
      }
    } else {
      G.slots = [0, -1];
    }
    G.semiLock = false; G.boltCycleT = 0; G.boltShellDone = false;
    G.slotIdx = 0;
    G.wIdx = G.slots[0];
    G.knifeOut = false; G.knifeSwingT = 0;
    if (G.knifeModel) G.knifeModel.visible = false;
    G.nearCrate = null;
    if ($('swapPrompt')) $('swapPrompt').style.display = 'none';
    if (G.resetWepParts) G.resetWepParts();
    G.wepModels.forEach((m, idx) => { m.visible = idx === G.wIdx; });
    flash.position.z = -WEPS[G.wIdx].len - 0.08;
    G.score = 0; G.wave = 0; G.spawnT = 0; G.waveDelay = 1.5; G.myKills = 0; G.myDeaths = 0;
    G.reloadT = 0; G.fireT = 0; G.vy = 0; G.yaw = 0; G.pitch = 0; G.eyeH = 1.7;
    G.overT = 0; G.shake = 0; G.streak = 0; G.streakT = 0; G.jpAir = false;
    G.ads = false; G.adsV = 0; G.dead = false; G.soloDeathAnim = false; G.soloDeathT = 0; G.blitzT = 180; G.pendingSubmit = false; G.recoilPitch = 0; G.ggKills = 0;
    G.airDropWep = -1; G.airDropT = 32;
    if (G.isGunGame && G.isGunGame() && G.setGunGameTier) G.setGunGameTier(0);
    G.velX = 0; G.velZ = 0;
    wepCtrl.resetWeaponPosition();
    G.spawnProt = !!keepNet; G.killerId = null; G.killerName = ''; G.respawnLeft = 0; G.deathT = 0;
    gun.visible = true;
    $('cross').style.display = 'block';
    if ($('scopeOverlay')) $('scopeOverlay').style.display = 'none';
    document.body.classList.remove('dead-fx');
    if ($('soloDied')) $('soloDied').style.display = 'none';
    if ($('deathCam')) $('deathCam').style.display = 'none';
    if ($('killfeed')) $('killfeed').innerHTML = '';
    if (G.randomizeCharColor) G.randomizeCharColor();
    if (G.loadMap) G.loadMap(G.map);
    $('subStatus').textContent = '';
    $('playBtn').textContent = '▶ SOLO';
    if ($('multiBtn')) $('multiBtn').style.display = '';
    if ($('quitBtn')) { $('quitBtn').style.display = 'none'; $('quitBtn').textContent = '✕ QUIT TO MENU'; }
    if ($('menu')) $('menu').classList.remove('paused', 'gameover');
    cam.position.set(0, 1.7, G.map === 'cargo' ? 35 : (G.map === 'shoothouse' ? 26 : 24));
    G.clampToMap(cam.position, 0.5);
    cam.rotation.set(0, 0, 0);
    G.renderWepHud();
    G.say(keepNet ? 'LAN FREE-FOR-ALL!' : 'Get ready...', 2);
  };

  let dmgDirT = 0;
  G.hurt = (n, srcPos) => {
    if (G.dead) return;
    G.dmgFlashT = 0.18;
    $('dmg').style.opacity = 0.8;
    if (srcPos) {
      const dd = $('dmgDir');
      if (dd) {
        const dx = srcPos.x - cam.position.x, dz = srcPos.z - cam.position.z;
        const fwd = dx * -Math.sin(G.yaw) + dz * -Math.cos(G.yaw);
        const right = dx * Math.cos(G.yaw) + dz * -Math.sin(G.yaw);
        const deg = Math.atan2(right, fwd) * (180 / Math.PI);
        dd.style.transform = `rotate(${deg.toFixed(1)}deg)`;
        dd.style.opacity = '1';
        clearTimeout(dmgDirT);
        dmgDirT = setTimeout(() => { dd.style.opacity = '0'; }, 550);
      }
    }
    const flinch = Math.min(0.065, 0.02 + (n || 18) * 0.0012);
    G.pitch = clamp(G.pitch + flinch, -1.5, 1.5);
    G.recoilPitch = Math.min(0.32, (G.recoilPitch || 0) + flinch * 0.85);
    G.shake = Math.min(1, G.shake + 0.15);
    snd.hurt();
    if (G.net && G.net.active) return; // Host handles HP in LAN FFA
    G.hp -= n;
    if (G.hp <= 0) { G.hp = 0; G.die(); }
  };

  G.ffaDie = (killer, killerId) => {
    G.dead = true; G.ads = false; G.mouse = false; G.tFire = false;
    G.killerId = killerId || ''; G.killerName = killer || ''; G.respawnLeft = 3.0;
    G.deathT = 0;
    G.deathBaseY = cam.position.y;
    G.deathFloorY = Math.max(0.35, cam.position.y - G.eyeH + 0.35);
    G.deathRoll = (Math.random() < 0.5 ? 1 : -1) * 0.68;
    gun.visible = false;
    $('cross').style.display = 'none';
    if ($('scopeOverlay')) $('scopeOverlay').style.display = 'none';
    document.body.classList.add('dead-fx');
    snd.death();
    if ($('deathCam')) {
      $('deathCam').style.display = 'block';
      $('deathTxt').textContent = `${G.killerName ? `ELIMINATED BY ${G.killerName}` : 'ELIMINATED'}  •  3.0s`;
      $('deathBar').style.width = '100%';
    }
  };

  G.ffaRespawn = (x, z) => {
    G.dead = false; G.killerId = null; G.killerName = ''; G.respawnLeft = 0; G.spawnProt = true;
    G.hp = 100; G.vy = 0; G.pitch = 0;
    gun.visible = true;
    $('cross').style.display = 'block';
    if ($('scopeOverlay')) $('scopeOverlay').style.display = 'none';
    document.body.classList.remove('dead-fx');
    if ($('soloDied')) $('soloDied').style.display = 'none';
    if ($('deathCam')) $('deathCam').style.display = 'none';
    G.wState = WEPS.map(w => ({ ammo: w.mag, res: 999 }));
    if (G.isGunGame && G.isGunGame() && G.setGunGameTier) G.setGunGameTier(G.ggTier || 0);
    else {
      G.slotIdx = 0; G.wIdx = G.slots[0];
      G.knifeOut = false; G.knifeSwingT = 0;
      if (G.knifeModel) G.knifeModel.visible = false;
      G.wepModels.forEach((m, idx) => { m.visible = idx === G.wIdx; });
      G.renderWepHud();
    }
    const tp = G.clampToMap({ x, z }, 0.6);
    const fy = groundAt(tp, 0.45, 6);
    cam.position.set(tp.x, Math.max(1.7, fy + 1.7), tp.z);
    resolve(cam.position, 0.45, fy);
    cam.rotation.set(0, G.yaw, 0);
    G.say('Respawned! (2s Spawn Shield)', 1.2);
  };

  G.showSoloDeathMenu = (timeUp = false) => {
    G.playing = false;
    G.soloDeathAnim = false;
    if ($('soloDied')) $('soloDied').style.display = 'none';
    if (G.updateTouchUi) G.updateTouchUi();
    const prevBest = bestScore;
    if (G.score > bestScore) { bestScore = G.score; localStorage.setItem('arena_best_score', bestScore); }
    if (G.wave > bestWave) { bestWave = G.wave; localStorage.setItem('arena_best_wave', bestWave); }
    showBest();
    if ($('seScore')) $('seScore').textContent = G.score;
    if ($('seWave')) $('seWave').textContent = `Wave ${G.wave}`;
    if ($('seBest')) $('seBest').textContent = bestScore;
    if ($('seBestWave')) $('seBestWave').textContent = `Best Wave W${bestWave}`;
    if ($('seNewBest')) $('seNewBest').style.display = (G.score > 0 && G.score > prevBest) ? 'inline-block' : 'none';
    $('title').textContent = timeUp ? 'TIME UP!' : 'YOU DIED';
    const mapLbl = (G.MAPS[G.map] && G.MAPS[G.map].label) || 'Arena';
    $('sub').textContent = `${G.MODES[G.mode].label} • ${G.DIFFS[G.diff].label} • ${mapLbl}`;
    $('playBtn').textContent = '▶ PLAY AGAIN';
    if ($('multiBtn')) $('multiBtn').style.display = 'none';
    if ($('quitBtn')) { $('quitBtn').textContent = '✕ MAIN MENU'; $('quitBtn').style.display = 'inline-flex'; }
    $('menu').classList.remove('paused');
    $('menu').classList.add('gameover');
    $('menu').style.display = 'flex';
    $('touch').style.display = 'none';
    G.submitScore();
  };

  G.die = (timeUp = false) => {
    if (G.dead) return;
    G.dead = true; G.ads = false; G.playing = false; G.mouse = false; G.tFire = false; G.tCrouch = false;
    if (document.pointerLockElement) document.exitPointerLock();
    if (timeUp) {
      G.showSoloDeathMenu(true);
      return;
    }
    snd.death();
    gun.visible = false;
    $('cross').style.display = 'none';
    if ($('scopeOverlay')) $('scopeOverlay').style.display = 'none';
    $('touch').style.display = 'none';
    document.body.classList.add('dead-fx');
    if ($('soloDied')) $('soloDied').style.display = 'flex';
    G.soloDeathAnim = true;
    G.soloDeathT = 0;
    G.deathBaseY = cam.position.y;
    G.deathFloorY = Math.max(0.45, groundAt(cam.position, 0.45, cam.position.y - G.eyeH) + 0.32);
    G.deathRoll = (Math.random() < 0.5 ? 1 : -1) * 0.68;
  };

  function nextWave() {
    G.wave++;
    const boss = G.mode === 'boss' || G.wave % 5 === 0;
    const n = G.mode === 'boss' ? 2 + G.wave : 4 + G.wave * 2 - (boss ? 4 : 0);
    const pool = [['grunt', 5]];
    if (G.wave >= 2 || G.mode === 'boss') pool.push(['runner', 3]);
    if (G.wave >= 3 || G.mode === 'boss') pool.push(['shooter', 3]);
    if (G.wave >= 4 || G.map === 'ruins') pool.push(['tank', G.map === 'ruins' ? 3.5 : 1.5]);
    if (G.wave >= 5 || G.map === 'ruins') pool.push(['thrower', G.map === 'ruins' ? 3.5 : 2]);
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

  let last = performance.now(), radarT = 0, fpsT = 0, fpsFrames = 0, curDpr = null;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (G.playing) {
      fpsT += dt; fpsFrames++;
      if (fpsT >= 3.5) {
        const avgFps = fpsFrames / fpsT;
        const baseDpr = G.isTouchMode() ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2);
        if (curDpr === null) curDpr = baseDpr;
        if (avgFps < 38 && curDpr > 0.85) {
          curDpr = Math.max(0.85, +(curDpr - 0.15).toFixed(2));
          ren.setPixelRatio(curDpr);
          ren.setSize(innerWidth, innerHeight, false);
        } else if (avgFps >= 58 && curDpr < baseDpr) {
          curDpr = Math.min(baseDpr, +(curDpr + 0.1).toFixed(2));
          ren.setPixelRatio(curDpr);
          ren.setSize(innerWidth, innerHeight, false);
        }
        fpsT = 0; fpsFrames = 0;
      }
    }
    const pos = cam.position;

    for (let i = 0; i < JP.length; i++) JP[i].m.rotation.y += dt * 2;

    if (G.soloDeathAnim) {
      G.soloDeathT += dt;
      const p = Math.min(1, G.soloDeathT / 0.95);
      const ease = 1 - Math.pow(1 - p, 3);
      cam.position.y = G.deathBaseY + (G.deathFloorY - G.deathBaseY) * ease;
      cam.rotation.set(G.pitch + 0.28 * ease, G.yaw, G.deathRoll * ease);
      G.updateEnemies(dt * 0.35, now);
      G.updateProjectiles(dt * 0.35);
      G.updateFX(dt * 0.35);
      if (G.soloDeathT >= 1.5) {
        G.showSoloDeathMenu(false);
      }
    } else if (G.playing && G.dead && G.net.active) {
      G.deathT += dt;
      G.respawnLeft = Math.max(0, G.respawnLeft - dt);
      if ($('deathCam')) {
        $('deathTxt').textContent = `${G.killerName ? `ELIMINATED BY ${G.killerName}` : 'ELIMINATED'}  •  ${G.respawnLeft.toFixed(1)}s`;
        $('deathBar').style.width = (G.respawnLeft / 3.0 * 100) + '%';
      }
      if (G.deathT < 0.65) {
        const p = 1 - Math.pow(1 - G.deathT / 0.65, 3);
        cam.position.y = G.deathBaseY + (G.deathFloorY - G.deathBaseY) * p;
        cam.rotation.set(G.pitch + 0.25 * p, G.yaw, G.deathRoll * p);
      } else {
        const kr = G.killerId && G.net.remotes.get(G.killerId);
        if (kr && kr.g.visible) {
          cam.position.y += (2.5 - cam.position.y) * Math.min(1, dt * 4);
          cam.lookAt(kr.g.position.x, kr.g.position.y + 1.4, kr.g.position.z);
        }
      }
      G.net.update(dt, now);
      G.updateProjectiles(dt);
      G.updateFX(dt);
    } else if (G.playing) {
      const crouch = G.tCrouch || G.keys.KeyC || G.keys.ControlLeft || G.keys.ControlRight;
      const prevEye = G.eyeH, targetEye = crouch ? 1.0 : 1.7;
      G.eyeH += (targetEye - G.eyeH) * Math.min(1, dt * 14);
      const baseGround = groundAt(pos, 0.45, pos.y - prevEye);
      const wasGrounded = pos.y <= baseGround + prevEye + 0.08;
      if (pos.y <= baseGround + prevEye + 0.03) pos.y = Math.max(pos.y - (prevEye - G.eyeH), baseGround + G.eyeH);

      const f = (G.keys.KeyW ? 1 : 0) - (G.keys.KeyS ? 1 : 0) - G.joyY;
      const s = (G.keys.KeyD ? 1 : 0) - (G.keys.KeyA ? 1 : 0) + G.joyX;
      const len = Math.max(1, Math.hypot(f, s)), mv = Math.min(1, Math.hypot(f, s));
      const joySprint = Math.hypot(G.joyX, G.joyY) > 0.85;
      const canSprint = !!((G.keys.ShiftLeft || joySprint) && mv > 0.1 && !crouch && !G.ads);
      const wSpd = G.knifeOut ? 0.94 : ((WEPS[G.wIdx] && WEPS[G.wIdx].spd) || 0.85);
      const sp = (crouch ? 3.8 : (canSprint ? 10 : 6.5)) * G.spdMul * wSpd;
      G.velX = mv > 0.05 ? ((-Math.sin(G.yaw) * f + Math.cos(G.yaw) * s) / len * sp) : 0;
      G.velZ = mv > 0.05 ? ((-Math.cos(G.yaw) * f - Math.sin(G.yaw) * s) / len * sp) : 0;
      pos.x += G.velX * dt;
      pos.z += G.velZ * dt;

      G.overT = Math.max(0, G.overT - dt);
      if (G.streakT > 0) { G.streakT -= dt; if (G.streakT <= 0) G.streak = 0; }

      const prevVy = G.vy;
      const gy = groundAt(pos, 0.45, pos.y - G.eyeH), floorY = gy + G.eyeH;
      G.airborne = pos.y > floorY + 0.12;
      G.moving = mv > 0.15;
      G.sprinting = canSprint;
      G.crouching = !!crouch;
      if (G.keys.Space && pos.y <= floorY + 0.05) G.vy = 7.4;
      if (wasGrounded && !G.keys.Space && G.vy <= 0 && Math.abs(floorY - pos.y) <= 0.6) {
        pos.y += (floorY - pos.y) * Math.min(1, dt * 24);
        G.vy = 0;
      } else {
        G.vy -= 22 * dt;
        pos.y = Math.max(floorY, pos.y + G.vy * dt);
        if (G.vy > 0 && G.ceilAt) {
          const ceilY = G.ceilAt(pos, 0.42, pos.y - G.eyeH);
          if (pos.y + 0.18 > ceilY) { pos.y = Math.max(floorY, ceilY - 0.18); G.vy = 0; }
        }
        if (pos.y === floorY && G.vy <= 0) {
          G.jpAir = false;
          if (!wasGrounded && prevVy < -3.5) {
            G.landDip = Math.min(0.11, Math.abs(prevVy) * 0.0085);
            snd.step(null, 0.24);
          }
          G.vy = 0;
        }
      }

      for (let i = 0; i < JP.length; i++) {
        if (Math.hypot(pos.x - JP[i].x, pos.z - JP[i].z) < 1.4 && pos.y - G.eyeH < 0.4) {
          G.vy = 14.5; G.jpAir = true; snd.jumpPad(); G.say('BOOST!', 0.6);
        }
      }
      if (pos.y <= floorY + 0.02 && G.vy <= 0) G.jpAir = false;
      resolve(pos, 0.45, Math.max(pos.y, floorY) - G.eyeH);

      const strafeCam = (G.keys.KeyD ? 1 : 0) - (G.keys.KeyA ? 1 : 0) + G.joyX;
      G.camRoll += (-strafeCam * 0.022 - G.camRoll) * Math.min(1, dt * 10);
      G.landDip += (0 - G.landDip) * Math.min(1, dt * 11);
      G.shake = Math.max(0, G.shake - dt * 2.4);
      const adsTarget = (G.ads && G.reloadT <= 0 && (G.boltCycleT || 0) <= 0 && !G.knifeOut && !G.jpAir) ? 1 : 0;
      G.adsV = (G.adsV || 0) + (adsTarget - (G.adsV || 0)) * (1 - Math.exp(-16 * dt));
      const scopeSway = (G.adsV > 0.72 && WEPS[G.wIdx].scope) ? 0.0022 : 0;
      const jpWobble = G.jpAir ? 0.009 : 0;
      cam.rotation.set(
        G.pitch - G.landDip * 0.4 + Math.sin(now * 0.0022) * scopeSway + Math.sin(now * 0.016) * jpWobble + R(-G.shake, G.shake) * 0.04,
        G.yaw + Math.cos(now * 0.0014) * scopeSway + Math.cos(now * 0.013) * jpWobble + R(-G.shake, G.shake) * 0.04,
        G.camRoll
      );

      // Smooth ADS / Sprint FOV easing
      const baseFov = G.cfg.fov + (canSprint ? 4 : 0);
      const adsFov = Math.min(G.cfg.fov, WEPS[G.wIdx].fov);
      const targetFov = baseFov + (adsFov - baseFov) * G.adsV;
      if (Math.abs(targetFov - cam.fov) > 0.01) {
        cam.fov += (targetFov - cam.fov) * (1 - Math.exp(-14 * dt));
        cam.updateProjectionMatrix();
      }

      if (mv > 0.15 && pos.y <= floorY + 0.03) {
        G.pst -= dt;
        if (G.pst <= 0) { G.pst = G.keys.ShiftLeft ? 0.27 : 0.4; snd.step(null, 0.14); }
      }
      G.updateListener(pos, G.yaw);

      G.fireT -= dt;
      G.meleeT = Math.max(0, G.meleeT - dt);
      if (G.reloadT > 0) {
        G.reloadT -= dt;
        if (G.reloadT <= 0) {
          const w = WEPS[G.wIdx], ws = G.wState[G.wIdx];
          if (G.net && G.net.active) {
            ws.ammo = w.mag;
          } else {
            const n = Math.min(w.mag - ws.ammo, Math.max(0, ws.res || 0));
            ws.ammo += n; ws.res -= n;
          }
          G.renderWepHud();
          if (G.resetWepParts) G.resetWepParts();
        }
      }

      let autoAim = false;
      G.stickyTarget = false;
      if (G.isTouchMode() && (G.E.length || (G.net && G.net.active && G.net.remotes.size))) {
        G.ray.setFromCamera({ x: 0, y: 0 }, cam);
        G.ray.far = 75;
        const ah = G.ray.intersectObjects(G.hitTargets)[0];
        const u = ah && ah.object.userData;
        if (u && (u.e || u.peerId)) {
          G.stickyTarget = true;
          if (G.cfg.auto && u.e) autoAim = true;
        }
      }
      if (!G.dead && (G.mouse || G.tFire || G.keys.KeyB || autoAim)) {
        if (G.knifeOut) {
          G.melee();
        } else {
          const ws = G.wState[G.wIdx];
          if (ws.ammo <= 0 && ws.res <= 0 && !G.net.active && G.overT <= 0) {
            snd.dryFire();
            G.selKnife(); G.melee(); G.say('Out of ammo — Combat Knife!', 1.2);
          } else if (!(WEPS[G.wIdx].semi && G.semiLock) && G.fireT <= 0) {
            if (ws.ammo <= 0 && G.overT <= 0) {
              snd.dryFire();
              G.fireT = 0.24;
              if (WEPS[G.wIdx].semi) G.semiLock = true;
            } else if (G.reloadT <= 0) {
              G.shoot();
            }
          }
        }
      }

      // Pickups & 2-Slot Weapon Swap
      G.nearCrate = null;
      for (let i = PK.length - 1; i >= 0; i--) {
        const k = PK[i]; k.t += dt; k.m.rotation.y += dt * 2.5; k.m.position.y = 0.6 + Math.sin(k.t * 4) * 0.15;
        if (k.m.userData.shad) k.m.userData.shad.position.y = -k.m.position.y + 0.03;
        const dist = Math.hypot(pos.x - k.m.position.x, pos.z - k.m.position.z);
        if (dist < 1.8 && k.d.type === 'wep') {
          const wNew = WEPS[k.d.wIdx];
          if (G.slots.includes(k.d.wIdx)) {
            G.wState[k.d.wIdx].res += Math.max(1, Math.ceil(wNew.mag * 0.5));
            G.renderWepHud(); G.say(`+${wNew.name} Ammo`, 1.2); snd.reload();
            scene.remove(k.m); PK.splice(i, 1);
            continue;
          } else if (G.slots[1] === -1) {
            G.wState[k.d.wIdx].ammo = k.d.ammo !== undefined ? k.d.ammo : wNew.mag;
            G.wState[k.d.wIdx].res = k.d.res !== undefined ? k.d.res : wNew.res;
            G.slots[1] = k.d.wIdx;
            G.selSlot(1);
            G.say(`🔓 EQUIPPED ${wNew.name.toUpperCase()}!`, 1.8); snd.reload();
            scene.remove(k.m); PK.splice(i, 1);
            continue;
          } else {
            G.nearCrate = k;
          }
        } else if (dist < 1.6 && k.d.type !== 'wep') {
          if (k.d.type === 'hp') { G.hp = Math.min(G.maxHp, G.hp + 25); G.say(k.d.msg, 1.2); }
          else if (k.d.type === 'ammo' || k.d.type === 'skillAmmo') {
            const amt = k.d.type === 'skillAmmo' ? [4, 6, 2, 1, 1, 0, 10] : null;
            G.slots.forEach(j => { if (j >= 0) G.wState[j].res += (amt && amt[j] !== undefined) ? amt[j] : Math.max(1, Math.ceil(WEPS[j].mag * 0.5)); });
            G.renderWepHud(); G.say(k.d.msg, 1.2);
          } else { G.overT = 6; G.say(k.d.msg, 1.2); }
          snd.reload(); scene.remove(k.m); PK.splice(i, 1);
          continue;
        }
        if (k.t > 18) { scene.remove(k.m); PK.splice(i, 1); }
      }
      const spEl = $('swapPrompt');
      if (spEl) {
        if (G.nearCrate) {
          const nw = WEPS[G.nearCrate.d.wIdx];
          spEl.style.display = 'block';
          spEl.innerHTML = `<kbd>E</kbd> Swap ${WEPS[G.wIdx].name} for ${nw.name}`;
        } else spEl.style.display = 'none';
      }

      // Waves & Blitz timer (or LAN FFA sync)
      if (G.net.active) {
        G.net.update(dt, now);
      } else {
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
            if (G.wave > 0) {
              if (G.diff !== 'hard') G.hp = Math.min(G.maxHp, G.hp + (G.mode === 'boss' ? 50 : 25));
              G.slots.forEach(j => { if (j >= 0) G.wState[j].res += Math.max(1, Math.ceil(WEPS[j].mag * 0.35)); });
              const waveWeps = [6, 1, 2, 3, 4];
              const wCrate = waveWeps[G.wave - 1];
              if (wCrate != null && !G.slots.includes(wCrate) && G.spawnWepCrate) {
                G.spawnWepCrate(0, 14, wCrate);
                G.say(`${WEPS[wCrate].name} Crate spawned at Temple!`, 2.2);
              }
            }
            nextWave(); G.waveDelay = G.mode === 'blitz' ? 1.2 : 3; G.renderWepHud();
          }
        }
        G.updateEnemies(dt, now);
        if (!G.airDrop && G.airDropWep < 0) {
          G.airDropT -= dt;
          if (G.airDropT <= 0) {
            G.airDropT = 65;
            const spots = { ruins: [[0, 0], [-14, 0], [14, 0]], shoothouse: [[0, 0], [-11, 0], [11, 0]], cargo: [[0, 0], [0, -14], [0, 14]] }[G.map] || [[0, 0]];
            const sp = spots[Math.floor(Math.random() * spots.length)];
            if (G.spawnAirDrop) G.spawnAirDrop(sp[0], sp[1], 5);
          }
        }
      }
      if (G.updateAirDrop && G.playing && !G.dead) {
        G.updateAirDrop(dt, pos, wIdx => {
          if (G.net && G.net.active && G.net.claimAirDrop) G.net.claimAirDrop(wIdx);
          else if (G.grantAirDropWep) G.grantAirDropWep(wIdx);
        });
      }
      G.updateProjectiles(dt);
      G.updateFX(dt);
    }

    G.kick = G.kick > 0 ? Math.max(0, G.kick - dt * 10) : Math.min(0, G.kick + dt * 8);
    if (G.recoilPitch > 0.0001) {
      const rec = G.recoilPitch * Math.min(1, dt * (G.fireT > 0 ? 2.5 : 8.5));
      G.recoilPitch -= rec;
      G.pitch = Math.max(-1.5, Math.min(1.5, G.pitch - rec));
    } else G.recoilPitch = 0;
    if (Math.abs(G.recoilYaw || 0) > 0.0001) {
      const recY = G.recoilYaw * Math.min(1, dt * (G.fireT > 0 ? 2.5 : 8.5));
      G.recoilYaw -= recY;
      G.yaw -= recY;
    } else G.recoilYaw = 0;

    const moving = G.keys.KeyW || G.keys.KeyS || G.keys.KeyA || G.keys.KeyD || G.joyX || G.joyY;
    const sprinting = G.playing && G.sprinting && moving && !G.ads && G.reloadT <= 0 && G.fireT <= 0;
    const adsV = G.adsV || 0;
    wepCtrl.update(
      dt,
      tC.set(G.playing ? G.velX : 0, G.playing ? G.vy : 0, G.playing ? G.velZ : 0),
      sprinting,
      !G.airborne,
      now
    );
    const scoped = G.playing && !G.dead && !G.knifeOut && adsV > 0.72 && WEPS[G.wIdx].scope && G.reloadT <= 0;
    gun.visible = G.playing && !G.dead && !scoped;
    if ($('scopeOverlay')) {
      $('scopeOverlay').style.display = scoped ? 'block' : 'none';
      if (scoped) $('scopeOverlay').style.opacity = Math.min(1, (adsV - 0.65) / 0.35).toFixed(2);
    }
    if (!G.dead) {
      const cr = $('cross');
      cr.style.display = scoped ? 'none' : 'block';
      const w = WEPS[G.wIdx];
      cr.className = G.knifeOut ? 'cross-knife' : (w && w.orbital ? 'cross-orbital' : (w && w.scope ? 'cross-sniper' : (w && w.pellets > 1 ? 'cross-shotgun' : '')));
      const targetBloom = (G.jpAir ? 24 : G.ads ? 2 : (G.airborne ? 16 : sprinting ? 13 : moving ? 8 : G.crouching ? 3.5 : 5)) + Math.abs(G.kick) * 7;
      G.crossBloom += (targetBloom - G.crossBloom) * Math.min(1, dt * 16);
      $('cross').style.setProperty('--gap', G.crossBloom.toFixed(1) + 'px');
    }
    muzzle.intensity = Math.max(0, muzzle.intensity - dt * 60);
    flash.visible = muzzle.intensity > 1;
    boomLight.intensity = Math.max(0, boomLight.intensity - dt * 20);

    G.dmgFlashT = Math.max(0, (G.dmgFlashT || 0) - dt);
    const hpRatio = G.hp / Math.max(1, G.maxHp);
    if (G.playing && !G.dead && hpRatio > 0 && hpRatio <= 0.3) {
      const crit = hpRatio <= 0.15;
      const beatPeriod = crit ? 0.62 : 0.92;
      G.hbT = (G.hbT || 0) - dt;
      if (G.hbT <= 0) {
        G.hbT = beatPeriod;
        if (snd.heartbeat) snd.heartbeat(crit);
      }
      const pulse = 0.22 + (crit ? 0.34 : 0.22) * (0.5 + 0.5 * Math.sin((now * 0.001) * (Math.PI * 2 / beatPeriod)));
      $('dmg').style.opacity = Math.max(pulse, G.dmgFlashT > 0 ? 0.8 : 0).toFixed(2);
    } else if (!G.dead) {
      G.hbT = 0;
      $('dmg').style.opacity = G.dmgFlashT > 0 ? '0.8' : '0';
    }

    G.updateTracers(dt);
    _fpsCnt++;
    if (now - _fpsT >= 500) {
      G.fps = Math.round((_fpsCnt * 1000) / (now - _fpsT));
      _fpsCnt = 0;
      _fpsT = now;
    }
    if (G.updateMapCosmetics) G.updateMapCosmetics(now, dt);
    if (!G.playing && !G.net.active && !G.dead && G.wave === 0 && G.score === 0) {
      const a = now * 0.00012;
      const rx = Math.min(26, (G.halfX || 22) - 4), rz = Math.min(26, (G.halfZ || 26) - 4);
      cam.position.set(Math.sin(a) * rx, G.map === 'shoothouse' ? 5.8 : (G.map === 'cargo' ? 7.5 : 9), Math.cos(a) * rz);
      cam.lookAt(0, 2, 0);
    }
    if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) $('msg').textContent = ''; }
    G.updateHud();
    radarT -= dt;
    if (radarT <= 0) { radarT = 0.05; G.radar(0.05); }
    ren.render(scene, cam);
  }

  requestAnimationFrame(loop);
})();
