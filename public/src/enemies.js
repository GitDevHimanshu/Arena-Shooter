(() => {
  const G = window.Game;
  const { R, clamp, V, scene, cam, cols, tA, tB, groundAt, resolve, hasLOS, snd } = G;

  const T = (G.T = {
    grunt: { hp: 50, sp: 2.5, s: 1, c: 0xa04030, melee: 10, sc: 100 },
    runner: { hp: 30, sp: 5.6, s: 0.85, c: 0xd0b020, melee: 8, sc: 120 },
    tank: { hp: 220, sp: 1.7, s: 1.5, c: 0x3c6b3c, melee: 25, sc: 300 },
    shooter: { hp: 45, sp: 2.7, s: 1, c: 0x3060c0, rng: [9, 15], cd: 1.8, dmg: 8, sc: 150 },
    thrower: { hp: 60, sp: 2.3, s: 1.1, c: 0xc06020, rng: [13, 21], cd: 3.4, dmg: 30, sc: 200 },
    boss: { hp: 900, sp: 2.3, s: 2.4, c: 0x702080, rng: [8, 14], cd: 2.2, dmg: 12, melee: 30, sc: 2000 }
  });

  const geo = {};
  const BX = (w, h, d) => (geo[[w, h, d]] ??= new THREE.BoxGeometry(w, h, d));
  const CY = (rt, rb, l) => (geo['c' + rt + rb + l] ??= new THREE.CylinderGeometry(rt, rb, l, 10));
  const SP = r => (geo['s' + r] ??= new THREE.SphereGeometry(r, 12, 10));
  const EYE = new THREE.MeshBasicMaterial({ color: 0xff3333 });
  const FLASH_M = new THREE.MeshBasicMaterial({ color: 0xffdd55 });
  const DARK = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.55 });
  const ARMOR = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.2 });
  const CORE = new THREE.MeshBasicMaterial({ color: 0xa855f7 });
  const CORE_ORG = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  const CORE_YEL = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const bossHornGeo = new THREE.ConeGeometry(0.08, 0.4, 6);

  function mk(type) {
    const d = T[type], g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: d.c, roughness: 0.65 });
    const mh = new THREE.MeshStandardMaterial({ color: type === 'boss' ? 0x3b0764 : 0xc49576, roughness: 0.65 });
    const castBotShadow = !(G.isTouchMode && G.isTouchMode());
    const P = (ge, mat, x, y, z, par) => {
      const o = new THREE.Mesh(ge, mat);
      o.position.set(x, y, z);
      if (castBotShadow && par === g) o.castShadow = true;
      par.add(o); return o;
    };
    const torso = P(CY(0.36, 0.3, 1.02), m, 0, 1.25, 0, g);
    // Tactical chestplate, belt & neck
    P(BX(0.66, 0.54, 0.46), ARMOR, 0, 0.16, 0.01, torso);
    P(CY(0.33, 0.34, 0.14), DARK, 0, -0.42, 0, torso);
    P(CY(0.12, 0.14, 0.16), DARK, 0, 0.56, 0, torso);
    if (type === 'boss') P(BX(0.24, 0.24, 0.08), CORE, 0, 0.18, 0.25, torso);
    if (type === 'runner') {
      for (const sx of [-0.18, 0.18]) {
        P(BX(0.1, 0.42, 0.18), DARK, sx, 0.14, -0.28, torso);
        P(BX(0.06, 0.1, 0.04), CORE_YEL, sx, 0.02, -0.37, torso);
      }
    }
    if (type === 'thrower') {
      P(BX(0.46, 0.52, 0.26), ARMOR, 0, 0.14, -0.32, torso);
      P(BX(0.28, 0.14, 0.06), CORE_ORG, 0, 0.22, -0.45, torso);
    }

    const head = P(SP(0.26), mh, 0, 2.08, 0, g);
    // Rounded tactical helmet dome & glowing visor
    P(SP(0.285), ARMOR, 0, 0.06, -0.02, head);
    P(BX(0.34, 0.08, 0.12), EYE, 0, 0.03, 0.24, head);
    if (type === 'boss') {
      for (const sx of [-1, 1]) {
        const h = P(bossHornGeo, DARK, sx * 0.22, 0.32, 0, head);
        h.rotation.z = -sx * 0.4;
      }
    }

    const limb = (w, l, x, y, boot) => {
      const piv = new THREE.Group(); piv.position.set(x, y, 0); g.add(piv);
      P(SP(w * 0.54), DARK, 0, 0, 0, piv);
      const mesh = P(CY(w * 0.52, w * 0.42, l), m, 0, -l / 2, 0, piv);
      if (boot) {
        P(BX(w + 0.04, 0.22, w + 0.1), DARK, 0, -l / 2 + 0.11, 0.02, mesh);
        P(SP(w * 0.48), ARMOR, 0, 0.04, 0.04, mesh);
      } else if (type === 'tank' || type === 'boss') {
        P(SP(w * 0.72), ARMOR, 0, l / 2 - 0.04, 0, mesh);
      }
      return { piv, mesh };
    };
    const legL = limb(0.27, 0.72, -0.2, 0.72, true), legR = limb(0.27, 0.72, 0.2, 0.72, true);
    const armL = limb(0.21, 0.74, -0.48, 1.7, false), armR = limb(0.21, 0.74, 0.48, 1.7, false);
    if (type === 'tank') {
      P(BX(0.32, 0.22, 0.34), ARMOR, 0, 0.34, 0, armL.mesh);
      P(BX(0.32, 0.22, 0.34), ARMOR, 0, 0.34, 0, armR.mesh);
      P(BX(0.08, 0.54, 0.36), DARK, -0.14, -0.16, 0.14, armL.mesh);
    }
    let flash = null;
    if (d.rng) {
      P(BX(0.11, 0.14, 0.58), DARK, 0, -0.58, 0.18, armR.mesh);
      if (type === 'shooter') {
        P(BX(0.06, 0.08, 0.28), ARMOR, 0, -0.48, 0.22, armR.mesh);
        P(BX(0.05, 0.05, 0.04), EYE, 0, -0.48, 0.37, armR.mesh);
      }
      flash = new THREE.Mesh(SP(0.13), FLASH_M);
      flash.position.set(0, -0.58, 0.54);
      flash.visible = false;
      armR.mesh.add(flash);
    }
    g.scale.setScalar(d.s);
    const shad = G.makeContactShadow ? G.makeContactShadow(0.65) : null;
    if (shad) { shad.position.y = 0.03; g.add(shad); }

    const df = G.DIFFS[G.diff];
    const hp = d.hp * df.hp * (G.map === 'cargo' ? 0.85 : 1) * (1 + G.wave * (type === 'boss' ? 0.1 : 0.12));
    const e = {
      type, d, g, hp, max: hp, torso, head, legL, legR, armL, armR, m, mh, shad, flash,
      parts: [torso, head, legL.mesh, legR.mesh, armL.mesh, armR.mesh],
      ph: R(0, 6), atk: R(0.8, 2), mT: 0, cnt: 0, strafe: Math.random() < 0.5 ? 1 : -1,
      flank: type === 'runner' && (G.wave || 0) >= 3 && Math.random() < 0.5 ? (Math.random() < 0.5 ? -1 : 1) : 0,
      sT: 0, los: false, losT: 0, hitT: 0, flinchT: 0, flashT: 0, gT: R(2, 6), ps: 0, swing: 0, gy: 0, stuckT: 0, detourT: 0
    };
    e.parts.forEach(p => { p.userData = { e, mult: p === head ? 2.4 : p === torso ? 1 : 0.6, head: p === head }; });
    return e;
  }

  const E = (G.E = []), Q = (G.Q = []), PR = (G.PR = []), RG = (G.RG = []), FX = (G.FX = []), DY = [];

  G.spawn = type => {
    const e = mk(type);
    const hx = (G.halfX || 48) - 7, hz = (G.halfZ || 48) - 7;
    let sx, sz;
    for (let k = 0; k < 40; k++) {
      sx = R(-hx, hx); sz = R(-hz, hz);
      const blocked = cols.some(c => c.h > 0.5 && !c.y0 && sx > c.x0 - 1.5 && sx < c.x1 + 1.5 && sz > c.z0 - 1.5 && sz < c.z1 + 1.5);
      if (!blocked && Math.hypot(sx - cam.position.x, sz - cam.position.z) >= 16) break;
    }
    e.g.position.set(sx, 0, sz);
    scene.add(e.g);
    E.push(e);
    G.rebuildTargets();
    snd.growl(e.g.position, type);
  };

  const pgeo = new THREE.SphereGeometry(0.14, 8, 6);
  const ggeo = new THREE.SphereGeometry(0.3, 10, 8);
  const pm = new THREE.MeshBasicMaterial({ color: 0xff3355 });
  const gm = new THREE.MeshBasicMaterial({ color: 0xff7700 });
  const fxGeo = new THREE.SphereGeometry(1, 12, 8); // shared geometry for all explosions

  function proj(e, v, gren) {
    const m = new THREE.Mesh(gren ? ggeo : pgeo, gren ? gm : pm), o = e.g.position;
    m.position.set(o.x, o.y + e.d.s * 1.6, o.z);
    scene.add(m);
    const baseDmg = e.d.dmg || Math.round((e.d.melee || 14) * 1.15);
    PR.push({ m, v, g: gren, dmg: baseDmg * G.DIFFS[G.diff].dmg * (G.map === 'cargo' ? 0.85 : 1) * (1 + G.wave * 0.04) * (gren && e.type === 'boss' ? 1.2 : 1), t: 0 });
  }
  function shot(e, x, y, z) {
    const sp = (G.DIFFS[G.diff] && G.DIFFS[G.diff].acc) || 0.03;
    proj(e, V(x + R(-sp, sp), y + R(-sp, sp), z + R(-sp, sp)).normalize().multiplyScalar(30), 0);
  }
  function lob(e, tx, tz, ty = 0.3) {
    const T_ = clamp(Math.hypot(tx, tz) / 13, 0.8, 2.2), y0 = e.g.position.y + e.d.s * 1.6;
    proj(e, V(tx / T_, (ty - y0 + 9 * T_ * T_) / T_, tz / T_), 1);
  }

  // Ring-buffer pool of 10 explosion spheres (eliminates per-explosion Mesh/Material allocation & dispose)
  const boomPool = [];
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(fxGeo, new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.9 }));
    m.visible = false;
    scene.add(m);
    boomPool.push({ m, t: 0, r: 2, active: false });
  }
  let boomCur = 0;

  G.boom = (p, dmg, rad, hurtE = false, hurtP = true) => {
    const slot = boomPool[boomCur];
    boomCur = (boomCur + 1) % boomPool.length;
    slot.m.position.copy(p);
    slot.m.scale.setScalar(0.3);
    slot.m.material.opacity = 0.9;
    slot.m.visible = true;
    slot.t = 0;
    slot.r = rad || 2;
    if (!FX.includes(slot)) FX.push(slot);
    G.boomLight.position.copy(p); G.boomLight.position.y += 1; G.boomLight.intensity = 8;
    snd.boom(p);
    const pd = p.distanceTo(cam.position);
    if (pd < 24) G.shake = Math.min(1, G.shake + (1 - pd / 24) * 0.6);
    if (dmg && hurtP) {
      const d = p.distanceTo(tA.set(cam.position.x, cam.position.y - 0.6, cam.position.z));
      if (d < rad) {
        const selfDmg = dmg * (1 - d / rad);
        if (G.net && G.net.active) G.net.sendHit(G.net.id, selfDmg, false, 4);
        else G.hurt(selfDmg, p);
      }
    }
    if (dmg && hurtE) {
      for (let i = E.length - 1; i >= 0; i--) {
        const e = E[i], d = p.distanceTo(e.g.position);
        if (d < rad) { e.hp -= dmg * (1 - d / rad * 0.65); e.hitT = 0.12; if (e.hp <= 0) G.kill(e, false); }
      }
      if (G.destructibles && G.damageBarricade) {
        const bRad = rad + 1.2;
        for (const bd of G.destructibles) {
          if (!bd || bd.dead || !bd.m) continue;
          const d = p.distanceTo(bd.m.position);
          if (d < bRad) G.damageBarricade(bd, dmg * (1 - d / bRad * 0.5));
        }
      }
      if (G.net && G.net.active) {
        for (const r of G.net.remotes.values()) {
          if (!r.dead) {
            const d = p.distanceTo(tA.set(r.g.position.x, r.g.position.y + 1.0, r.g.position.z));
            if (d < rad) {
              G.net.sendHit(r.id, dmg * (1 - d / rad * 0.65), false, 4);
              if (G.showHitMarker) G.showHitMarker(false, false);
              snd.hit(r.g.position, false);
            }
          }
        }
      }
      for (let i = 0; i < G.BR.length; i++) {
        const b = G.BR[i];
        if (!b.dead && p.distanceTo(tA.set(b.x, 0.6, b.z)) < rad) G.popBarrel(b);
      }
    }
  };

  function attack(e) {
    const d = e.d, o = e.g.position, y = 1.5 * d.s;
    const tx = cam.position.x - o.x, ty = cam.position.y - 0.4 - y, tz = cam.position.z - o.z;
    const L = Math.hypot(tx, ty, tz);
    e.swing = 0.3;
    e.flashT = 0.06;
    if (e.type === 'shooter') shot(e, tx / L, ty / L, tz / L);
    else if (e.type === 'thrower') lob(e, tx, tz);
    else if (e.cnt++ % 3 === 2) for (let i = -1; i <= 1; i++) lob(e, tx + i * 5, tz + R(-3, 3));
    else for (let i = -2; i <= 2; i++) { const a = i * 0.14, c = Math.cos(a), s = Math.sin(a); shot(e, (tx * c - tz * s) / L, ty / L, (tx * s + tz * c) / L); }
    snd.shoot(o);
  }

  G.kill = (e, hs, melee = false) => {
    const idx = E.indexOf(e); if (idx < 0) return;
    E.splice(idx, 1);
    const gp = e.g.position.clone();
    if (e.flash) e.flash.visible = false;
    const kb = hs || melee ? 7.5 : 5.2;
    tA.set(gp.x - cam.position.x, 0, gp.z - cam.position.z).normalize().multiplyScalar(kb);
    DY.push({ e, vx: tA.x, vy: hs || melee ? 3.2 : 2.2, vz: tA.z, yOff: 0, t: 0 });
    G.rebuildTargets();
    const pts = Math.round((e.d.sc + (hs ? 50 : 0) + (melee ? 40 : 0)) * G.DIFFS[G.diff].sc);
    G.score += pts;
    const wName = (melee || G.knifeOut) ? 'Knife' : (G.WEPS[G.wIdx] ? G.WEPS[G.wIdx].name : 'Pistol');
    if (G.recordWepKill) G.recordWepKill(wName, !!hs);
    snd.die(gp);
    G.dropPickup(gp, hs || melee);
    G.streak++; G.streakT = 3.5;
    if (hs) G.say('HEADSHOT! +' + pts, 1);
    else if (melee) G.say('MELEE KILL! +' + pts, 1);
    else if (G.streak >= 3) G.say('STREAK x' + G.streak + '!', 1.2);
    if (e.type === 'boss') { G.boom(tB.set(gp.x, 1, gp.z), 0, 5, false, false); G.hp = G.diff === 'hard' ? Math.min(G.maxHp, G.hp + 25) : G.maxHp; }
  };

  G.updateEnemies = (dt, now) => {
    const pos = cam.position;
    for (let i = 0; i < E.length; i++) {
      const e = E[i], d = e.d, gp = e.g.position;
      const dx = pos.x - gp.x, dz = pos.z - gp.z, dist = Math.hypot(dx, dz) || 1;
      const nx = dx / dist, nz = dz / dist;
      let mx = 0, mz = 0, aim = false;
      e.atk -= dt; e.mT -= dt;
      let tx = pos.x, tz = pos.z;
      const inCargoCont = G.map === 'cargo' && Math.abs(Math.abs(pos.x) - 5.5) < 1.55 && Math.abs(pos.z) < 3.65 && (pos.y - G.eyeH) < 1.5;
      if (inCargoCont) {
        const cx = pos.x >= 0 ? 5.5 : -5.5;
        if (Math.abs(gp.x - cx) >= 1.15 || Math.abs(gp.z) >= 4.7) {
          tx = cx;
          tz = gp.z >= 0 ? 4.4 : -4.4;
        }
      } else if (e.flank && dist > 11 && (pos.y - G.eyeH) < 1.5) {
        const off = Math.min(13, dist * 0.55);
        const lx = Math.max(4, (G.halfX || 48) - 3), lz = Math.max(4, (G.halfZ || 48) - 3);
        tx = clamp(pos.x - nz * e.flank * off, -lx, lx);
        tz = clamp(pos.z + nx * e.flank * off, -lz, lz);
      }
      e.jpCd = Math.max(0, (e.jpCd || 0) - dt);
      const onCargoStair = G.map === 'cargo' && Math.abs(Math.abs(gp.x) - 17.5) < 1.6 && Math.abs(gp.z) > 18.0 && Math.abs(gp.z) < 25.8;
      if ((dist < 14 || onCargoStair) && pos.y - G.eyeH >= 1.5 && (e.gy || 0) < pos.y - G.eyeH - 1.0 && (!e.vy || e.vy <= 0)) {
        let bestJp = null, bestJpScore = 24, bestJpD = 14;
        if (G.JP && G.JP.length && e.jpCd <= 0) {
          for (let j = 0; j < G.JP.length; j++) {
            const jp = G.JP[j];
            if (Math.abs(jp.y - (e.gy || 0)) > 1.2) continue;
            const jd = Math.hypot(jp.x - gp.x, jp.z - gp.z);
            const score = jd + Math.hypot(pos.x - jp.x, pos.z - jp.z) * 0.6;
            if (jd < 14 && score < bestJpScore) { bestJpScore = score; bestJpD = jd; bestJp = jp; }
          }
        }
        let usedStair = false;
        if (G.map === 'shoothouse' && dist < 12 && Math.hypot(pos.x, pos.z) < 4.5 && Math.abs(gp.x) > 1.1 && Math.abs(gp.z) < 9) {
          tx = 0; tz = (gp.z >= 0 ? 1 : -1) * 7.2; usedStair = true;
        } else if (G.map === 'cargo') {
          const stX = gp.x >= 0 ? 17.5 : -17.5, sDir = gp.z >= 0 ? 1 : -1;
          const onStairLane = Math.abs(gp.x - stX) < 1.6 && Math.abs(gp.z) > 18.0 && Math.abs(gp.z) < 25.8;
          const playerOnOuterDeck = Math.abs(pos.x) > 13.5 && Math.abs(pos.z) > 10;
          const stD = Math.hypot(stX - gp.x, sDir * 25.2 - gp.z);
          if (onStairLane || (playerOnOuterDeck && (!bestJp || stD < bestJpD))) {
            tx = stX;
            tz = onStairLane ? sDir * 17.2 : sDir * 25.2;
            usedStair = true;
          }
        }
        if (!usedStair && bestJp) {
          tx = bestJp.x; tz = bestJp.z;
        } else if (!usedStair && d.melee) {
          const baseY = e.gy || 0;
          let bestStep = null, bestStepScore = dist;
          for (let k = 0; k < cols.length; k++) {
            const c = cols[k];
            if (c.h <= baseY + 0.4 || c.h > baseY + 1.85) continue;
            const cx = (c.x0 + c.x1) * 0.5, cz = (c.z0 + c.z1) * 0.5;
            const cd = Math.hypot(cx - gp.x, cz - gp.z);
            const pd = Math.hypot(pos.x - cx, pos.z - cz);
            if (cd < 6.5 && pd + 0.8 < dist && pd < bestStepScore) {
              bestStepScore = pd; bestStep = { x: cx, z: cz };
            }
          }
          if (bestStep) { tx = bestStep.x; tz = bestStep.z; }
        }
      }
      const sdx = tx - gp.x, sdz = tz - gp.z, sdist = Math.hypot(sdx, sdz) || 1;
      const snx = sdx / sdist, snz = sdz / sdist;
      if (d.rng) {
        e.losT -= dt;
        if (e.losT <= 0) { e.losT = 0.35; e.los = hasLOS(gp.x, gp.z, pos.x, pos.z); }
        const [lo, hi] = d.rng;
        if (!e.los || dist > hi) { mx = snx; mz = snz; }
        else if (dist < lo) { mx = -nx; mz = -nz; }
        else { e.sT -= dt; if (e.sT <= 0) { e.sT = R(1, 2.5); e.strafe *= -1; } mx = -nz * e.strafe; mz = nx * e.strafe; }
        aim = e.los && dist < hi + 8;
        if (aim && e.atk <= 0) { e.atk = d.cd * ((G.DIFFS[G.diff] && G.DIFFS[G.diff].cd) || 1) * (G.map === 'cargo' ? 1.12 : 1) * R(0.8, 1.2); attack(e); }
      } else if (dist > 1.1 * d.s) { mx = snx; mz = snz; }

      e.lobCd = Math.max(0, (e.lobCd || 0) - dt);
      if (G.map === 'cargo' && d.melee && !d.rng && !e.airborne && dist < 10 && pos.y - G.eyeH >= (e.gy || 0) + 2.2) {
        e.perchT = (e.perchT || 0) + dt;
        if (e.perchT >= 1.8 && e.lobCd <= 0) {
          e.lobCd = R(2.6, 3.6);
          e.swing = 0.3;
          lob(e, dx, dz, Math.max(0.3, pos.y - G.eyeH + 0.35));
          snd.shoot(gp);
        }
      } else {
        e.perchT = Math.max(0, (e.perchT || 0) - dt * 2);
      }
      e.hopCd = Math.max(0, (e.hopCd || 0) - dt);
      if (d.melee && dist < 1.1 * d.s + (d.rng ? 2.4 : 1.7) && Math.abs((pos.y - G.eyeH) - gp.y) < 2.2 && e.mT <= 0) {
        e.mT = 0.9; e.swing = 0.3; G.hurt(d.melee * G.DIFFS[G.diff].dmg * (G.map === 'cargo' ? 0.85 : 1) * (1 + G.wave * 0.03), gp);
      } else if (d.melee && e.mT <= 0 && !e.airborne && G.destructibles && G.destructibles.length && G.damageBarricade) {
        for (let b = 0; b < G.destructibles.length; b++) {
          const bd = G.destructibles[b];
          if (!bd || bd.dead || !bd.col) continue;
          const cx = clamp(gp.x, bd.col.x0, bd.col.x1), cz = clamp(gp.z, bd.col.z0, bd.col.z1);
          if (Math.hypot(gp.x - cx, gp.z - cz) < 1.35 * d.s && (e.gy || 0) < bd.col.h + 0.5) {
            e.mT = 0.9; e.swing = 0.3;
            G.damageBarricade(bd, 25);
            snd.hit(bd.m.position, false);
            break;
          }
        }
      }
      const mvE = mx || mz ? 1 : 0, spd = d.sp * G.DIFFS[G.diff].spd * (G.map === 'cargo' ? 0.92 : 1) * (1 + Math.min(G.wave, 10) * 0.04);
      if (e.detourT > 0) {
        e.detourT -= dt;
        mx = -nz * e.strafe; mz = nx * e.strafe;
      }
      const ox = gp.x, oz = gp.z;
      if (e.airborne) {
        gp.x += (e.jpVx != null ? e.jpVx : mx * spd) * dt;
        gp.z += (e.jpVz != null ? e.jpVz : mz * spd) * dt;
        e.vy = (e.vy || 0) - 18 * dt;
        e.airY = (e.airY != null ? e.airY : e.gy || 0) + e.vy * dt;
        const floorY = groundAt(gp, 0.45 * d.s, e.airY);
        if (e.airY <= floorY && e.vy <= 0) {
          e.gy = floorY; e.airY = floorY; e.vy = 0; e.airborne = false; e.jpVx = e.jpVz = null;
        } else {
          e.gy = e.airY;
        }
        resolve(gp, 0.45 * d.s, e.gy);
        e.visY = e.gy;
      } else {
        gp.x += mx * spd * dt; gp.z += mz * spd * dt;
        e.gy = groundAt(gp, 0.45 * d.s, e.gy || 0);
        resolve(gp, 0.45 * d.s, e.gy);
        e.visY = e.visY == null ? e.gy : e.visY + (e.gy - e.visY) * Math.min(1, dt * 16);
        if (G.JP && G.JP.length && e.jpCd <= 0 && dist < 16 && pos.y - G.eyeH >= (e.gy || 0) + 1.2) {
          for (let j = 0; j < G.JP.length; j++) {
            const jp = G.JP[j];
            if (Math.hypot(gp.x - jp.x, gp.z - jp.z) < 1.55 && Math.abs((e.gy || 0) - jp.y) < 1.1) {
              e.vy = jp.power || 14.5;
              e.airY = (e.gy || 0) + 0.15;
              e.airborne = true;
              e.jpCd = 2.6;
              const jSpd = Math.max(spd, 6.2);
              e.jpVx = nx * jSpd; e.jpVz = nz * jSpd;
              if (dist < 32 && snd.jumpPad) snd.jumpPad(gp);
              break;
            }
          }
        }
      }
      if (!e.airborne && d.melee && (e.hopCd || 0) <= 0 && dist < 9 && pos.y - G.eyeH >= (e.gy || 0) + 0.65 && Math.hypot(gp.x - ox, gp.z - oz) < spd * dt * 0.45) {
        e.climbWait = (e.climbWait || 0) + dt;
        const px = gp.x + snx * (0.65 * d.s + 0.35), pz = gp.z + snz * (0.65 * d.s + 0.35), baseY = e.gy || 0;
        for (let k = 0; k < cols.length; k++) {
          const c = cols[k];
          const climbH = c.h - baseY;
          if (px > c.x0 && px < c.x1 && pz > c.z0 && pz < c.z1 && climbH > 0.35 && climbH <= 2.9) {
            if (climbH > 1.85 && e.climbWait < 1.6) break;
            e.vy = climbH <= 1.85 ? 8.0 : Math.sqrt(2 * 18 * (climbH + 0.45));
            e.airY = baseY + 0.12; e.airborne = true; e.hopCd = climbH <= 1.85 ? 1.4 : 4.0;
            e.climbWait = 0;
            const hSpd = climbH <= 1.85 ? Math.max(spd, 4.4) : Math.max(spd * 0.85, 3.8);
            e.jpVx = snx * hSpd; e.jpVz = snz * hSpd;
            break;
          }
        }
      } else {
        e.climbWait = 0;
      }
      if (mvE && e.detourT <= 0 && !e.airborne) {
        if (Math.hypot(gp.x - ox, gp.z - oz) < spd * dt * 0.25) {
          e.stuckT += dt;
          if (e.stuckT > 0.35) { e.stuckT = 0; e.detourT = 0.85; e.strafe *= -1; }
        } else e.stuckT = 0;
      }
      e.g.rotation.y = Math.atan2(dx, dz);
      e.ph += dt * spd * 2.4 * mvE;
      const sw = Math.sin(e.ph) * 0.8 * mvE;
      gp.y = e.visY + Math.abs(Math.sin(e.ph)) * 0.1 * d.s * mvE;
      if (e.shad) e.shad.position.y = -(gp.y - e.visY) / d.s + 0.03;
      e.legL.piv.rotation.x = sw; e.legR.piv.rotation.x = -sw;
      if (aim) {
        e.armR.piv.rotation.set(-1.5, -0.22, 0);
        e.armL.piv.rotation.set(-1.35, 0.45, 0);
      } else {
        e.armL.piv.rotation.set(-sw * 0.7, 0, 0);
        e.armR.piv.rotation.set(sw * 0.7, 0, 0);
      }
      if (e.swing > 0) { e.swing -= dt; if (!aim) e.armR.piv.rotation.x = -2.4 * Math.sin(Math.max(0, e.swing) / 0.3 * Math.PI); }
      if (e.flash) { e.flashT = Math.max(0, e.flashT - dt); e.flash.visible = e.flashT > 0; }
      if (mvE && Math.sign(sw) !== e.ps && sw) { e.ps = Math.sign(sw); if (dist < 30) snd.step(gp, 0.12 + 0.1 * d.s); }
      e.gT -= dt; if (e.gT <= 0) { e.gT = R(4, 9); snd.growl(gp, e.type); }
      if (e.hitT > 0 && e.flinchT <= 0) e.flinchT = 0.14;
      e.flinchT = Math.max(0, e.flinchT - dt);
      const fl = e.flinchT > 0 ? -0.26 * (e.flinchT / 0.14) : 0;
      if (e.torso) e.torso.rotation.x = fl;
      e.head.rotation.x = fl * 1.4;
      e.hitT -= dt; const em = e.hitT > 0 ? 0x886666 : 0; e.m.emissive.setHex(em); e.mh.emissive.setHex(em);
    }
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
      const a = E[i].g.position, b = E[j].g.position;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = 0.5 * (E[i].d.s + E[j].d.s);
      if (d < m && d > 0) { const p = (m - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; }
    }
  };

  G.updateProjectiles = dt => {
    const pos = cam.position;
    for (let i = PR.length - 1; i >= 0; i--) {
      const p = PR[i], q = p.m.position;
      p.t += dt;
      if (p.g) p.v.y -= 18 * dt;
      q.addScaledVector(p.v, dt);
      const mx = q.x - p.v.x * dt * 0.5, my = q.y - p.v.y * dt * 0.5, mz = q.z - p.v.z * dt * 0.5;
      let hitCol = false;
      for (let k = 0; k < cols.length; k++) {
        const c = cols[k], y0 = c.y0 || 0;
        if ((q.x > c.x0 && q.x < c.x1 && q.z > c.z0 && q.z < c.z1 && q.y >= y0 && q.y < c.h) ||
          (mx > c.x0 && mx < c.x1 && mz > c.z0 && mz < c.z1 && my >= y0 && my < c.h)) { hitCol = true; break; }
      }
      if (p.visual) {
        let hitP = q.distanceTo(tA.set(pos.x, pos.y - 0.6, pos.z)) < 1.05;
        if (!hitP && G.net && G.net.active) {
          for (const r of G.net.remotes.values()) {
            if (!r.dead && q.distanceTo(tA.set(r.g.position.x, r.g.position.y + 1.0, r.g.position.z)) < 1.05) { hitP = true; break; }
          }
        }
        if (q.y < 0.2 || hitCol || hitP || p.t > 5) { G.boom(q, 0, 5.5, false, false); scene.remove(p.m); PR.splice(i, 1); }
      } else if (p.ally) {
        let hitE = false;
        for (let k = 0; k < E.length; k++) {
          const e = E[k];
          if (q.distanceTo(tA.set(e.g.position.x, e.d.s * 1.2, e.g.position.z)) < e.d.s * 0.95) { hitE = true; break; }
        }
        if (!hitE && G.net && G.net.active) {
          for (const r of G.net.remotes.values()) {
            if (!r.dead && q.distanceTo(tA.set(r.g.position.x, r.g.position.y + 1.0, r.g.position.z)) < 1.05) { hitE = true; break; }
          }
        }
        if (q.y < 0.2 || hitCol || hitE || p.t > 5) { G.boom(q, p.dmg, 5.5, true, true); scene.remove(p.m); PR.splice(i, 1); }
      } else {
        const nearP = q.distanceTo(tA.set(pos.x, pos.y - 0.6, pos.z)) < (p.g ? 1.2 : 0.7);
        if (q.y < 0.25 || nearP || hitCol || p.t > 6) {
          if (p.g) G.boom(q, p.dmg, 3.5, false, true);
          else if (nearP) G.hurt(p.dmg, tB.set(q.x - p.v.x * 0.2, 0, q.z - p.v.z * 0.2));
          scene.remove(p.m); PR.splice(i, 1);
        }
      }
    }
  };

  const orbGeo = new THREE.CylinderGeometry(1, 1, 40, 14);
  const orbRingGeo = new THREE.RingGeometry(0.88, 1.0, 28);
  const orbShockGeo = new THREE.RingGeometry(0.75, 1.0, 28);
  const ORB = [];
  G.callOrbitalStrike = (pt, ally = true) => {
    const p = G.V(pt.x, pt.y || 0, pt.z);
    const g = new THREE.Group();
    g.position.copy(p);
    const beam = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.7, depthWrite: false }));
    beam.position.y = 20; beam.scale.set(0.08, 1, 0.08);
    const core = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }));
    core.position.y = 20; core.visible = false;
    const ring = new THREE.Mesh(orbRingGeo, new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; ring.scale.setScalar(7.5);
    const shock = new THREE.Mesh(orbShockGeo, new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    shock.rotation.x = -Math.PI / 2; shock.position.y = 0.12; shock.visible = false;
    g.add(beam, core, ring, shock);
    scene.add(g);
    ORB.push({ g, beam, core, ring, shock, pt: p, ally, t: 0, mainDone: false, afterDone: false });
    if (snd.orbitalLock) snd.orbitalLock(p);
    else if (snd.jumpPad) snd.jumpPad(p);
  };

  G.updateFX = dt => {
    for (let i = ORB.length - 1; i >= 0; i--) {
      const o = ORB[i];
      o.t += dt;
      if (!o.mainDone) {
        const p = Math.min(1, o.t / 0.85);
        o.beam.scale.set(0.08 + Math.sin(o.t * 36) * 0.025, 1, 0.08 + Math.sin(o.t * 36) * 0.025);
        o.beam.material.opacity = 0.55 + Math.sin(o.t * 30) * 0.25;
        o.ring.scale.setScalar(7.5 * (1.15 - p * 0.55));
        o.ring.rotation.z += dt * (4 + p * 8);
        if (o.t >= 0.85) {
          o.mainDone = true;
          o.ring.visible = false;
          o.core.visible = true;
          o.shock.visible = true;
          if (snd.orbitalImpact) snd.orbitalImpact(o.pt);
          G.boom(o.pt, o.ally ? 340 * G.dmgMul : 0, 7.5, o.ally, o.ally);
          if (o.pt.distanceTo(cam.position) < 32) G.shake = Math.min(1, (G.shake || 0) + 0.45);
          for (let k = 0; k < E.length; k++) {
            const e = E[k], ep = e.g.position;
            const kx = ep.x - o.pt.x, kz = ep.z - o.pt.z, kd = Math.hypot(kx, kz);
            if (kd > 0 && kd < 10) {
              const push = (1 - kd / 10) * 3.8;
              ep.x += (kx / kd) * push; ep.z += (kz / kd) * push;
              resolve(ep, 0.45 * e.d.s, e.gy || 0);
            }
          }
        }
      } else {
        const post = o.t - 0.85;
        const fade = Math.max(0, 1 - post / 0.5);
        o.beam.scale.set(2.2 * (1 - post * 0.7), 1, 2.2 * (1 - post * 0.7));
        o.beam.material.opacity = 0.75 * fade;
        o.core.scale.set(0.95 * fade, 1, 0.95 * fade);
        o.core.material.opacity = 0.95 * fade;
        o.shock.scale.setScalar(0.8 + post * 22);
        o.shock.material.opacity = 0.9 * fade;
        if (!o.afterDone && o.t >= 1.2) {
          o.afterDone = true;
          G.boom(o.pt, o.ally ? 140 * G.dmgMul : 0, 5.5, o.ally, o.ally);
        }
        if (post >= 0.5) {
          scene.remove(o.g);
          o.beam.material.dispose(); o.core.material.dispose();
          o.ring.material.dispose(); o.shock.material.dispose();
          ORB.splice(i, 1);
        }
      }
    }
    for (let i = FX.length - 1; i >= 0; i--) {
      const f = FX[i];
      f.t += dt;
      f.m.scale.setScalar(0.3 + f.t * f.r * 3);
      f.m.material.opacity = Math.max(0, 0.9 - f.t * 2.2);
      if (f.t > 0.4) { f.m.visible = false; f.active = false; FX.splice(i, 1); }
    }
    for (let i = DY.length - 1; i >= 0; i--) {
      const d = DY[i], g = d.e.g;
      d.t += dt;
      const p = Math.min(1, d.t / 0.42);
      g.rotation.x = -p * (Math.PI / 2);
      const damp = Math.max(0, 1 - d.t * 2.1);
      g.position.x += d.vx * dt * damp;
      g.position.z += d.vz * dt * damp;
      resolve(g.position, 0.45 * d.e.d.s, d.e.gy);
      d.vy -= 18 * dt;
      d.yOff = Math.max(0, d.yOff + d.vy * dt);
      g.position.y = d.e.gy + d.yOff + 0.22 * p;
      if (d.t > 0.75) { g.scale.multiplyScalar(Math.max(0.01, 1 - dt * 6)); }
      if (d.t > 1.1) { scene.remove(g); DY.splice(i, 1); }
    }
    const lim = G.arenaHalf - 1;
    for (let i = RG.length - 1; i >= 0; i--) {
      const r = RG[i], m = r.m;
      r.t += dt; r.v.y -= 22 * dt;
      m.position.addScaledVector(r.v, dt);
      m.rotation.x += r.w.x * dt; m.rotation.y += r.w.y * dt; m.rotation.z += r.w.z * dt;
      if (m.position.y < r.r) { m.position.y = r.r; r.v.y *= -0.35; r.v.x *= 0.7; r.v.z *= 0.7; r.w.multiplyScalar(0.6); }
      m.position.x = clamp(m.position.x, -lim, lim);
      m.position.z = clamp(m.position.z, -lim, lim);
      if (r.t > 3.5) m.scale.multiplyScalar(1 - dt * 2.5);
      if (r.t > 5) { scene.remove(m); RG.splice(i, 1); }
    }
  };
  const visRGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const visRMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  G.spawnVisualRocket = (ox, oy, oz, vx, vy, vz) => {
    const m = new THREE.Mesh(visRGeo, visRMat);
    m.position.set(ox, oy, oz);
    scene.add(m);
    PR.push({ m, v: V(vx, vy, vz), visual: true, t: 0 });
  };
})();
