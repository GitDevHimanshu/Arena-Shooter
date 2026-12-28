(() => {
  const G = window.Game;
  const { $, R, clamp, scene, cam, tex, snd } = G;

  const COLORS = [0x38bdf8, 0xf97316, 0x22c55e, 0xd946ef, 0xfacc15, 0xf43f5e];
  const TEAM_COLS = { red: 0xef4444, blue: 0x3b82f6 };
  const SPAWNS = [[-54, 0], [54, 0], [0, -54], [0, 54], [-36, -54], [36, 54]];
  const SH_SPAWNS = [[0, 26], [0, -26], [-15, 24], [15, -24], [15, 24], [-15, -24]];
  const CARGO_SPAWNS = [[0, 35], [0, -35], [-18, 26], [18, -26], [-18, -26], [18, 26]];
  const MAP_IDS = ['ruins', 'shoothouse', 'cargo'];
  const getSpawns = () => {
    const list = G.map === 'shoothouse' ? SH_SPAWNS : (G.map === 'cargo' ? CARGO_SPAWNS : SPAWNS);
    const lx = Math.max(2, (G.halfX || 48) - 2), lz = Math.max(2, (G.halfZ || 48) - 2);
    return list.map(([x, z]) => [clamp(x, -lx, lx), clamp(z, -lz, lz)]);
  };

  const net = (G.net = {
    active: false,
    inLobby: false,
    isHost: false,
    code: '',
    id: '',
    ws: null,
    pcs: new Map(),     // peerId -> RTCPeerConnection
    dcs: new Map(),     // peerId -> RTCDataChannel
    remotes: new Map(), // peerId -> remote rig & interp state
    roster: new Map(),  // Host authoritative state
    savedStats: new Map(), // nameLower -> { kills, deaths, col } for rejoin
    opts: { killLimit: 20, timeLimit: 300, wepRule: 'all', map: G.map || 'ruins', teamMode: 'ffa', randomMap: false },
    teamScores: { red: 0, blue: 0 },
    myTeam: 'red',
    prefPrimary: 1,
    matchT: 0,
    myPing: 0,
    onLobbyUpdate: null,
    onMatchStart: null,
    onMatchEnd: null,
    onRoomClosed: null,
    onStatus: null
  });

  function myName() {
    return (G.authName || localStorage.getItem('arena_name') || 'Player').slice(0, 16);
  }

  function makeTag(text, colHex) {
    const t = tex(256, (g, w) => {
      g.fillStyle = 'rgba(15,23,42,0.75)';
      g.fillRect(16, 86, w - 32, 64);
      g.strokeStyle = '#' + colHex.toString(16).padStart(6, '0');
      g.lineWidth = 4;
      g.strokeRect(16, 86, w - 32, 64);
      g.fillStyle = '#ffffff';
      g.font = 'bold 34px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, 118);
    });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
    sp.scale.set(2.2, 2.2, 1);
    sp.position.set(0, 2.45, 0);
    sp.visible = false;
    return sp;
  }

  function makeRemoteRig(id, name, col, visor = 0x38bdf8, gear = 'standard') {
    const { g, body, legL, legR, armL, armR, setWep, parts, head, torso } = G.buildPlayerRig({ col, visor, gear });
    const tag = makeTag(name, col);
    g.add(tag);

    const shield = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.35 })
    );
    shield.position.set(0, 1.15, 0);
    shield.visible = false;
    g.add(shield);
    const shad = G.makeContactShadow ? G.makeContactShadow(0.65) : null;
    if (shad) { shad.position.y = 0.03; g.add(shad); }

    parts.forEach(p => { p.userData = { peerId: id, mult: p === head ? 2.4 : p === torso ? 1 : 0.6, head: p === head }; });
    scene.add(g);
    const r = {
      id, name, col, visor, gear, g, body, tag, shield, shad, setWep, parts, legL, legR, armL, armR,
      tx: 0, ty: 0, tz: 0, tyaw: 0, vx: 0, vz: 0, lastSnapT: 0, ph: 0,
      hp: 100, kills: 0, deaths: 0, dead: false, deathAnim: 0, crouch: false, crouchV: 0,
      strafe: 0, sprint: false, prot: false, ping: 0
    };
    net.remotes.set(id, r);
    G.rebuildTargets();
    return r;
  }

  const deathBursts = [];
  const burstGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  function spawnDeathBurst(x, y, z, col) {
    const mat = new THREE.MeshBasicMaterial({ color: col });
    const n = Math.max(4, Math.round(14 * (G.partMul || 1)));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(burstGeo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      deathBursts.push({ m, vx: R(-5, 5), vy: R(2.5, 7.5), vz: R(-5, 5), t: 0.75 });
    }
  }

  function applySnapshot(r, p) {
    const newTx = p.x, newTy = p.y - (p.crouch ? 1.0 : 1.7), newTz = p.z;
    const nowMs = performance.now();
    const wasDead = r.dead;
    if (Math.hypot(newTx - r.g.position.x, newTz - r.g.position.z) > 10 || !r.lastSnapT) {
      r.g.position.set(newTx, newTy, newTz);
      r.vx = 0; r.vz = 0;
    } else {
      const snapDt = Math.max(0.02, (nowMs - r.lastSnapT) / 1000);
      r.vx = clamp((newTx - r.tx) / snapDt, -14, 14);
      r.vz = clamp((newTz - r.tz) / snapDt, -14, 14);
    }
    r.tx = newTx; r.ty = newTy; r.tz = newTz;
    r.tyaw = p.yaw + Math.PI;
    r.lastSnapT = nowMs;
    r.hp = p.hp; r.kills = p.kills; r.deaths = p.deaths; r.dead = p.dead;
    r.crouch = !!p.crouch; r.strafe = p.st || 0; r.sprint = !!p.sp;
    r.prot = !!p.prot; r.ping = p.ping || 0;
    if (r.setWep && typeof p.w === 'number') r.setWep(p.w);

    if (!wasDead && p.dead) {
      r.deathAnim = 1.25;
      r.g.visible = true;
      r.tag.visible = false;
      r.shield.visible = false;
      spawnDeathBurst(r.g.position.x, r.g.position.y + 1.1, r.g.position.z, r.col);
    } else if (wasDead && !p.dead) {
      r.deathAnim = 0;
      r.body.rotation.set(0, 0, 0);
      r.body.position.y = 0;
      r.g.visible = true;
    } else if (!p.dead) {
      r.g.visible = true;
    }
  }

  function closeRoomAndExit(reason = 'Match was ended') {
    const wasActive = net.active;
    net.leave();
    if (wasActive && net.onRoomClosed) net.onRoomClosed(reason);
    else if (net.onStatus) net.onStatus(reason);
  }

  function removeRemote(id) {
    const r = net.remotes.get(id);
    if (r) { scene.remove(r.g); net.remotes.delete(id); G.rebuildTargets(); }
    const pc = net.pcs.get(id);
    if (pc) { clearTimeout(pc._relayT); pc.close(); net.pcs.delete(id); }
    net.dcs.delete(id);
    const rp = net.roster.get(id);
    if (rp) {
      if (net.isHost && net.active) net.savedStats.set(rp.name.toLowerCase(), { kills: rp.kills, deaths: rp.deaths, col: rp.col });
      net.roster.delete(id);
    }
    if (net.onLobbyUpdate) net.onLobbyUpdate();
  }

  function sendDc(dc, obj) {
    if (dc && dc.readyState === 'open') {
      try { dc.send(JSON.stringify(obj)); } catch { }
    }
  }

  function broadcastDc(obj, exceptId = null) {
    const raw = JSON.stringify(obj);
    for (const [id, dc] of net.dcs) {
      if (id !== exceptId && dc.readyState === 'open') {
        try { dc.send(raw); } catch { }
      }
    }
  }

  function pickSafeSpawn() {
    const spList = getSpawns();
    let best = spList[0], bestD = -1;
    for (const sp of spList) {
      let minD = 999;
      for (const p of net.roster.values()) {
        if (!p.dead) minD = Math.min(minD, Math.hypot(sp[0] - p.x, sp[1] - p.z));
      }
      if (minD > bestD) { bestD = minD; best = sp; }
    }
    return best;
  }

  let endWinTimer = null;

  function endMatch(reason) {
    clearTimeout(endWinTimer); endWinTimer = null;
    net.ending = false;
    if (!net.isHost || !net.active) return;
    net.active = false;
    const isGun = net.opts.teamMode === 'gun';
    const standings = [...net.roster.values()]
      .map(p => ({ id: p.id, name: p.name, kills: p.kills, deaths: p.deaths, ping: p.ping || 0, team: p.team || 'red', ggTier: p.ggTier || 0 }))
      .sort((a, b) => (isGun ? (b.ggTier - a.ggTier) : 0) || b.kills - a.kills || a.deaths - b.deaths);
    broadcastDc({ t: 'end', reason, standings, teamScores: net.teamScores });
    if (net.onMatchEnd) net.onMatchEnd(reason, standings, net.teamScores);
  }

  function scheduleEnd(reason, banner, killer, target) {
    if (net.ending || !net.isHost || !net.active) return;
    net.ending = true;
    const payload = {
      t: 'fin',
      banner: banner || '🏆 MATCH COMPLETE!',
      killerId: killer ? killer.id : '',
      killer: killer ? killer.name : '',
      targetId: target ? target.id : ''
    };
    broadcastDc(payload);
    if (payload.targetId === net.id && !G.dead) G.ffaDie(payload.killer, payload.killerId);
    if (G.say) G.say(payload.banner, 1.3);
    endWinTimer = setTimeout(() => {
      net.ending = false;
      endMatch(reason);
    }, 1200);
  }

  function handleData(fromId, raw) {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.t === 'ping') { sendDc(net.dcs.get(fromId), { t: 'pong', ts: msg.ts }); return; }
    if (msg.t === 'pong') {
      const rtt = Math.max(1, Math.round(performance.now() - msg.ts));
      if (net.isHost) { const p = net.roster.get(fromId); if (p) p.ping = rtt; }
      else net.myPing = rtt;
      return;
    }

    if (net.isHost) {
      if (msg.t === 'u') {
        const p = net.roster.get(fromId);
        if (!p) return;
        p.x = msg.x; p.y = msg.y; p.z = msg.z; p.yaw = msg.y_;
        p.crouch = !!msg.c; p.wIdx = msg.w || 0;
        p.st = msg.st || 0; p.sp = !!msg.sp;
        if (msg.col) p.col = msg.col;
        if (msg.vis) p.visor = msg.vis;
        if (msg.gr) p.gear = msg.gr;
        if (msg.ws) p.wepSkins = msg.ws;
        if (typeof msg.pg === 'number') p.ping = msg.pg;
        return;
      }
      if (msg.t === 'sh') {
        broadcastDc({ ...msg, id: fromId }, fromId);
        if (G.spawnTracer) G.spawnTracer({ x: msg.ox, y: msg.oy, z: msg.oz }, { x: msg.ex, y: msg.ey, z: msg.ez }, G.WEPS[msg.w || 0].tr, 0.06);
        snd.shoot({ x: msg.ox, y: msg.oy, z: msg.oz });
        return;
      }
      if (msg.t === 'rk') {
        broadcastDc(msg, fromId);
        if (G.spawnVisualRocket) G.spawnVisualRocket(msg.ox, msg.oy, msg.oz, msg.vx, msg.vy, msg.vz);
        snd.shoot({ x: msg.ox, y: msg.oy, z: msg.oz });
        return;
      }
      if (msg.t === 'orb') {
        broadcastDc({ t: 'orb', x: msg.x, y: msg.y, z: msg.z, from: fromId }, fromId);
        if (G.callOrbitalStrike) G.callOrbitalStrike({ x: msg.x, y: msg.y, z: msg.z }, false);
        return;
      }
      if (msg.t === 'mev') {
        broadcastDc(msg, fromId);
        if (msg.k === 'brk' && G.destructibles && G.destructibles[msg.i]) G.damageBarricade(G.destructibles[msg.i], 9999, true);
        else if (msg.k === 'brl' && G.BR && G.BR[msg.i]) G.popBarrel(G.BR[msg.i], true);
        else if (msg.k === 'lgt' && G.shootLights && G.shootLights[msg.i]) G.hitShootLight(G.shootLights[msg.i], true);
        return;
      }
      if (msg.t === 'hit') {
        applyDamage(msg.targetId, fromId, msg.dmg, msg.hs, msg.w);
        return;
      }
      if (msg.t === 'adp') {
        if (G.airDrop) {
          const w = G.airDrop.wIdx;
          if (G.clearAirDrop) G.clearAirDrop();
          sendDc(net.dcs.get(fromId), { t: 'adg', w });
          broadcastDc({ t: 'adp' });
        }
        return;
      }
    } else {
      if (msg.t === 'roomEnd') {
        closeRoomAndExit('Match was ended');
        return;
      }
      if (msg.t === 'opts') {
        net.opts = msg.opts;
        if (net.opts.map && G.map !== net.opts.map && G.loadMap) G.loadMap(net.opts.map);
        if (net.onLobbyUpdate) net.onLobbyUpdate();
        return;
      }
      if (msg.t === 'teams') {
        if (msg.teams && msg.teams[net.id]) net.myTeam = msg.teams[net.id];
        if (net.onLobbyUpdate) net.onLobbyUpdate();
        return;
      }
      if (msg.t === 'start') {
        net.active = true;
        net.teamScores = { red: 0, blue: 0 };
        if (msg.team) net.myTeam = msg.team;
        if (msg.opts) {
          net.opts = msg.opts;
          if (net.opts.map && G.map !== net.opts.map && G.loadMap) G.loadMap(net.opts.map);
        }
        net.matchT = msg.matchT || 0;
        if (net.onMatchStart) net.onMatchStart(msg.sp, msg.rejoin);
        return;
      }
      if (msg.t === 'fin') {
        if (msg.targetId === net.id && !G.dead) G.ffaDie(msg.killer, msg.killerId);
        if (G.say) G.say(msg.banner || '🏆 MATCH COMPLETE!', 1.3);
        return;
      }
      if (msg.t === 'end') {
        net.active = false;
        if (msg.teamScores) net.teamScores = msg.teamScores;
        if (net.onMatchEnd) net.onMatchEnd(msg.reason, msg.standings, msg.teamScores || net.teamScores);
        return;
      }
      if (msg.t === 's') {
        if (typeof msg.m === 'number') {
          const hostMap = MAP_IDS[msg.m] || 'ruins';
          if (G.map !== hostMap && G.loadMap) G.loadMap(hostMap);
        }
        if (typeof msg.tl === 'number') net.matchT = msg.tl;
        if (msg.ts) net.teamScores = msg.ts;
        const seen = new Set();
        for (const p of msg.list) {
          if (p.id === net.id) {
            G.hp = p.hp; G.myKills = p.kills; G.myDeaths = p.deaths; G.spawnProt = !!p.prot;
            if (p.tm) net.myTeam = p.tm;
            if (net.opts.teamMode === 'gun' && typeof p.gg === 'number' && p.gg !== G.ggTier && G.setGunGameTier) {
              G.setGunGameTier(p.gg);
            }
            if (p.dead && !G.dead) G.ffaDie(p.killer, p.killerId);
            else if (!p.dead && G.dead && net.active) G.ffaRespawn(p.x, p.z);
            continue;
          }
          seen.add(p.id);
          let r = net.remotes.get(p.id);
          if (r && (r.col !== (p.col || r.col) || r.visor !== (p.vis || r.visor) || r.gear !== (p.gr || r.gear))) {
            scene.remove(r.g); net.remotes.delete(p.id); r = null;
          }
          if (!r) r = makeRemoteRig(p.id, p.name, p.col, p.vis, p.gr);
          r.team = p.tm || 'red';
          applySnapshot(r, p);
        }
        for (const id of [...net.remotes.keys()]) {
          if (!seen.has(id)) {
            const r = net.remotes.get(id);
            if (r) { scene.remove(r.g); net.remotes.delete(id); G.rebuildTargets(); }
          }
        }
        return;
      }
      if (msg.t === 'sh') {
        if (G.spawnTracer) G.spawnTracer({ x: msg.ox, y: msg.oy, z: msg.oz }, { x: msg.ex, y: msg.ey, z: msg.ez }, G.WEPS[msg.w || 0].tr, 0.06);
        snd.shoot({ x: msg.ox, y: msg.oy, z: msg.oz });
        return;
      }
      if (msg.t === 'rk') {
        if (G.spawnVisualRocket) G.spawnVisualRocket(msg.ox, msg.oy, msg.oz, msg.vx, msg.vy, msg.vz);
        snd.shoot({ x: msg.ox, y: msg.oy, z: msg.oz });
        return;
      }
      if (msg.t === 'orb') {
        if (msg.from !== net.id && G.callOrbitalStrike) G.callOrbitalStrike({ x: msg.x, y: msg.y, z: msg.z }, false);
        return;
      }
      if (msg.t === 'mev') {
        if (msg.k === 'brk' && G.destructibles && G.destructibles[msg.i]) G.damageBarricade(G.destructibles[msg.i], 9999, true);
        else if (msg.k === 'brl' && G.BR && G.BR[msg.i]) G.popBarrel(G.BR[msg.i], true);
        else if (msg.k === 'lgt' && G.shootLights && G.shootLights[msg.i]) G.hitShootLight(G.shootLights[msg.i], true);
        return;
      }
      if (msg.t === 'dmg') {
        G.hurt(0, { x: msg.ax, z: msg.az });
        return;
      }
      if (msg.t === 'gg') {
        if (G.setGunGameTier) G.setGunGameTier(msg.tier);
        const wName = msg.tier >= 5 ? 'Combat Knife (FINAL!)' : (G.WEPS[msg.tier] ? G.WEPS[msg.tier].name : '');
        G.say('PROMOTED: ' + wName, 1.6);
        snd.kill(true);
        return;
      }
      if (msg.t === 'ad') {
        if (G.spawnAirDrop) G.spawnAirDrop(msg.x, msg.z, msg.w);
        return;
      }
      if (msg.t === 'adp') {
        if (G.clearAirDrop) G.clearAirDrop();
        return;
      }
      if (msg.t === 'adg') {
        if (G.grantAirDropWep) G.grantAirDropWep(msg.w);
        return;
      }
      if (msg.t === 'kf') {
        if (G.addKillFeed) G.addKillFeed(msg.a, msg.w, msg.v, msg.hs, msg.sk);
        if (msg.aId === net.id) {
          snd.kill(msg.hs); if (G.showHitMarker) G.showHitMarker(true, msg.hs);
          if (G.recordWepKill) G.recordWepKill(msg.w, !!msg.hs);
        }
      }
    }
  }

  function applyDamage(targetId, attackerId, dmg, hs, wIdx) {
    const target = net.roster.get(targetId);
    const attacker = net.roster.get(attackerId);
    if (!target || target.dead || target.protT > 0 || net.ending) return;
    if (net.opts.teamMode === 'tdm' && attacker && attacker.id !== target.id && attacker.team === target.team) return;
    target.hp -= dmg;
    if (target.id === net.id) G.hurt(0, attacker ? { x: attacker.x, z: attacker.z } : null);
    else if (attacker) sendDc(net.dcs.get(target.id), { t: 'dmg', ax: attacker.x, az: attacker.z });
    if (target.hp <= 0) {
      target.hp = 0;
      target.dead = true;
      target.respT = 3.0;
      target.deaths++;
      target.killer = attacker ? attacker.name : '';
      target.killerId = attacker ? attacker.id : '';
      if (attacker && attacker.id !== target.id) {
        attacker.kills++;
        if (net.opts.teamMode === 'tdm') net.teamScores[attacker.team || 'red']++;
      }
      const wepName = (wIdx === -1) ? 'Knife' : (G.WEPS[wIdx || 0] || G.WEPS[0]).name;
      const sk = (attacker && attacker.wepSkins && attacker.wepSkins[wepName] && G.WEP_SKINS && G.WEP_SKINS[wepName]) ? G.WEP_SKINS[wepName].name : '';
      const kf = { t: 'kf', a: attacker ? attacker.name : '?', w: wepName, v: target.name, hs: !!hs, sk, aId: attacker ? attacker.id : '', vId: target.id };
      if (G.addKillFeed) G.addKillFeed(kf.a, kf.w, kf.v, kf.hs, kf.sk);
      if (attacker && attacker.id === net.id) {
        snd.kill(hs); if (G.showHitMarker) G.showHitMarker(true, hs);
        if (G.recordWepKill) G.recordWepKill(wepName, !!hs);
      }
      broadcastDc(kf);
      if (target.id === net.id) G.ffaDie(target.killer, target.killerId);
      if (net.opts.teamMode === 'gun' && attacker && attacker.id !== target.id) {
        if ((attacker.ggTier || 0) >= 5) {
          scheduleEnd(`${attacker.name} Won Gun Game!`, '⚔ FINAL KNIFE KILL!', attacker, target);
          return;
        }
        attacker.ggTier = (attacker.ggTier || 0) + 1;
        if (attacker.id === net.id) {
          if (G.setGunGameTier) G.setGunGameTier(attacker.ggTier);
          const wName = attacker.ggTier >= 5 ? 'Combat Knife (FINAL!)' : G.WEPS[attacker.ggTier].name;
          G.say('PROMOTED: ' + wName, 1.6);
        } else {
          sendDc(net.dcs.get(attacker.id), { t: 'gg', tier: attacker.ggTier });
        }
      } else if (net.opts.killLimit > 0) {
        if (net.opts.teamMode === 'tdm') {
          const tk = attacker ? net.teamScores[attacker.team || 'red'] : 0;
          if (tk >= net.opts.killLimit) scheduleEnd(`${(attacker.team || 'red').toUpperCase()} Team Reached Kill Limit`, '🏆 TEAM VICTORY!', attacker, target);
        } else if (attacker && attacker.kills >= net.opts.killLimit) {
          scheduleEnd('Kill Limit Reached', '🏆 FINAL KILL!', attacker, target);
        }
      }
    }
  }

  function onChannelReady(peerId) {
    if (net.onLobbyUpdate) net.onLobbyUpdate();
    const dc = net.dcs.get(peerId);
    if (net.isHost && dc && dc.readyState === 'open') {
      if (!net.active) {
        sendDc(dc, { t: 'opts', opts: net.opts });
      } else {
        const sp = pickSafeSpawn();
        const rp = net.roster.get(peerId);
        if (rp) { rp.x = sp[0]; rp.z = sp[1]; rp.protT = 2.0; }
        sendDc(dc, { t: 'start', sp, opts: net.opts, matchT: net.matchT, rejoin: true });
      }
    }
  }

  function activateRelay(peerId) {
    const existing = net.dcs.get(peerId);
    if (existing && existing.readyState === 'open') return;
    if (!net.ws || net.ws.readyState !== 1) return;
    const vdc = {
      readyState: 'open',
      isRelay: true,
      send(raw) {
        if (net.ws && net.ws.readyState === 1) {
          net.ws.send(JSON.stringify({ type: 'relay', to: peerId, data: raw }));
        }
      }
    };
    net.dcs.set(peerId, vdc);
    onChannelReady(peerId);
  }

  function setupPeer(peerId, initiator) {
    const pc = new RTCPeerConnection({ iceServers: [] });
    pc._cands = [];
    pc._remoteReady = false;
    net.pcs.set(peerId, pc);

    pc.onicecandidate = e => {
      if (e.candidate && net.ws && net.ws.readyState === 1) {
        net.ws.send(JSON.stringify({ type: 'sig', to: peerId, cand: e.candidate }));
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') activateRelay(peerId);
      else if (pc.connectionState === 'closed') removeRemote(peerId);
    };

    // Automatic LAN WebSocket relay fallback if WebRTC P2P is blocked by mDNS/firewall
    pc._relayT = setTimeout(() => activateRelay(peerId), 2500);

    const bindDc = dc => {
      net.dcs.set(peerId, dc);
      dc.onopen = () => {
        clearTimeout(pc._relayT);
        net.dcs.set(peerId, dc);
        onChannelReady(peerId);
      };
      dc.onmessage = e => handleData(peerId, e.data);
      dc.onclose = () => {
        const cur = net.dcs.get(peerId);
        if (cur === dc) {
          removeRemote(peerId);
          if (!net.isHost && net.active) closeRoomAndExit('Disconnected from Host — Match ended');
        }
      };
    };

    if (initiator) {
      const dc = pc.createDataChannel('game', { ordered: false, maxRetransmits: 0 });
      bindDc(dc);
      pc.createOffer().then(off => pc.setLocalDescription(off)).then(() => {
        if (net.ws && net.ws.readyState === 1) {
          net.ws.send(JSON.stringify({ type: 'sig', to: peerId, sdp: pc.localDescription }));
        }
      }).catch(() => activateRelay(peerId));
    } else {
      pc.ondatachannel = e => bindDc(e.channel);
    }
    return pc;
  }

  function connectWs(onOpen) {
    net.leave();
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    net.ws = ws;
    ws.onopen = () => {
      if (ws._hb) clearInterval(ws._hb);
      ws._hb = setInterval(() => {
        if (ws.readyState === 1) ws.send('{"type":"ping"}');
      }, 25000);
      if (onOpen) onOpen();
    };
    ws.onclose = () => {
      if (ws._hb) clearInterval(ws._hb);
      if (!net.isHost && net.active) closeRoomAndExit('Disconnected from Host — Match ended');
    };
    ws.onerror = () => { if (net.onStatus) net.onStatus('Cannot connect to LAN server.'); };
    ws.onmessage = async e => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'err') { if (net.onStatus) net.onStatus(msg.msg); return; }
      if (msg.type === 'created') {
        net.id = msg.id; net.code = msg.code; net.isHost = true; net.inLobby = true;
        try { sessionStorage.setItem('arena_last_room', JSON.stringify({ code: msg.code, ts: Date.now() })); } catch { }
        net.opts.map = G.map || 'ruins';
        const ch = G.charCfg || {};
        net.myTeam = 'red';
        net.roster.set(net.id, { id: net.id, name: myName(), x: 0, y: 1.7, z: 0, yaw: 0, crouch: false, wIdx: 0, st: 0, sp: false, hp: 100, kills: 0, deaths: 0, dead: false, respT: 0, protT: 2, ping: 0, team: 'red', col: ch.suit || COLORS[0], visor: ch.visor || 0x38bdf8, gear: ch.gear || 'standard', wepSkins: G.equippedWepSkins || {} });
        if (net.onLobbyUpdate) net.onLobbyUpdate();
      } else if (msg.type === 'joined') {
        net.id = msg.id; net.code = msg.code; net.isHost = false; net.inLobby = true;
        try { sessionStorage.setItem('arena_last_room', JSON.stringify({ code: msg.code, ts: Date.now() })); } catch { }
        setupPeer(msg.hostId, false);
        if (net.onLobbyUpdate) net.onLobbyUpdate();
      } else if (msg.type === 'peer-join') {
        const saved = net.savedStats.get(String(msg.name || '').toLowerCase());
        const col = saved ? saved.col : COLORS[net.roster.size % COLORS.length];
        const team = net.roster.size % 2 === 0 ? 'red' : 'blue';
        net.roster.set(msg.id, {
          id: msg.id, name: msg.name, x: 0, y: 1.7, z: 0, yaw: 0, crouch: false, wIdx: 0, st: 0, sp: false,
          hp: 100, kills: saved ? saved.kills : 0, deaths: saved ? saved.deaths : 0, dead: false, respT: 0, protT: 2, ping: 0, team, col
        });
        setupPeer(msg.id, true);
        if (net.onLobbyUpdate) net.onLobbyUpdate();
      } else if (msg.type === 'peer-left') {
        removeRemote(msg.id);
      } else if (msg.type === 'host-left') {
        try { sessionStorage.removeItem('arena_last_room'); } catch { }
        closeRoomAndExit('Host left the match — Match ended');
      } else if (msg.type === 'relay') {
        handleData(msg.from, msg.data);
      } else if (msg.type === 'sig') {
        const pc = net.pcs.get(msg.from) || setupPeer(msg.from, false);
        if (msg.sdp) {
          await pc.setRemoteDescription(msg.sdp);
          pc._remoteReady = true;
          while (pc._cands.length) {
            pc.addIceCandidate(pc._cands.shift()).catch(() => {});
          }
          if (msg.sdp.type === 'offer') {
            const ans = await pc.createAnswer();
            await pc.setLocalDescription(ans);
            if (net.ws && net.ws.readyState === 1) {
              net.ws.send(JSON.stringify({ type: 'sig', to: msg.from, sdp: pc.localDescription }));
            }
          }
        } else if (msg.cand) {
          if (pc._remoteReady) pc.addIceCandidate(msg.cand).catch(() => {});
          else pc._cands.push(msg.cand);
        }
      }
    };
  }

  net.host = () => connectWs(() => net.ws.send(JSON.stringify({ type: 'create' })));
  net.join = code => connectWs(() => net.ws.send(JSON.stringify({ type: 'join', code, name: myName() })));

  net.setOpts = opts => {
    net.opts = { ...net.opts, ...opts };
    if (net.opts.teamMode === 'gun') { net.opts.timeLimit = 0; net.opts.wepRule = 'all'; }
    if (net.opts.map && G.map !== net.opts.map && G.loadMap) G.loadMap(net.opts.map);
    if (net.isHost) broadcastDc({ t: 'opts', opts: net.opts });
  };

  net.toggleTeam = peerId => {
    if (!net.isHost) return;
    const p = net.roster.get(peerId);
    if (!p) return;
    p.team = p.team === 'red' ? 'blue' : 'red';
    if (peerId === net.id) net.myTeam = p.team;
    const teams = {};
    for (const [id, pl] of net.roster) teams[id] = pl.team || 'red';
    broadcastDc({ t: 'teams', teams });
    if (net.onLobbyUpdate) net.onLobbyUpdate();
  };

  net.startMatch = () => {
    if (!net.isHost) return;
    clearTimeout(endWinTimer); endWinTimer = null;
    net.ending = false;
    if (net.opts.teamMode === 'gun') { net.opts.timeLimit = 0; net.opts.wepRule = 'all'; }
    if (net.opts.randomMap) {
      const allMaps = (G.MAPS && Object.keys(G.MAPS).length) ? Object.keys(G.MAPS) : MAP_IDS;
      const pool = allMaps.length > 1 ? allMaps.filter(id => id !== net.opts.map) : allMaps;
      net.opts.map = pool[Math.floor(Math.random() * pool.length)];
    } else {
      net.opts.map = net.opts.map || G.map || 'ruins';
    }
    if (G.map !== net.opts.map && G.loadMap) G.loadMap(net.opts.map);
    net.active = true;
    net.airDropT = 30;
    net.savedStats.clear();
    net.teamScores = { red: 0, blue: 0 };
    net.matchT = net.opts.timeLimit > 0 ? net.opts.timeLimit : 0;
    const spList = getSpawns();
    let idx = 0;
    for (const p of net.roster.values()) {
      const sp = spList[idx % spList.length];
      p.x = sp[0]; p.z = sp[1]; p.hp = 100; p.kills = 0; p.deaths = 0; p.dead = false; p.protT = 2.0; p.killer = ''; p.killerId = ''; p.ggTier = 0;
      if (p.id === net.id) net.myTeam = p.team || 'red';
      else sendDc(net.dcs.get(p.id), { t: 'start', sp, opts: net.opts, matchT: net.matchT, team: p.team || 'red' });
      idx++;
    }
    if (net.onMatchStart) net.onMatchStart(spList[0], false);
  };

  net.leave = () => {
    clearTimeout(endWinTimer); endWinTimer = null;
    net.active = false; net.ending = false; net.inLobby = false; net.isHost = false; net.code = ''; net.matchT = 0; net.myPing = 0;
    G.spawnProt = false; G.killerId = null;
    net.savedStats.clear();
    for (const id of [...net.remotes.keys()]) removeRemote(id);
    for (const pc of net.pcs.values()) pc.close();
    net.pcs.clear(); net.dcs.clear(); net.roster.clear();
    if (net.ws) { net.ws.close(); net.ws = null; }
  };

  net.claimAirDrop = wIdx => {
    if (!net.active) return;
    if (net.isHost) {
      if (G.grantAirDropWep) G.grantAirDropWep(wIdx);
      broadcastDc({ t: 'adp' });
    } else {
      sendDc(net.dcs.values().next().value, { t: 'adp', w: wIdx });
    }
  };

  net.sendOrbital = pt => {
    if (G.callOrbitalStrike) G.callOrbitalStrike(pt, true);
    if (!net.active) return;
    const msg = { t: 'orb', x: +pt.x.toFixed(2), y: +(pt.y || 0).toFixed(2), z: +pt.z.toFixed(2), from: net.id };
    if (net.isHost) broadcastDc(msg);
    else sendDc(net.dcs.values().next().value, msg);
  };

  net.sendHit = (targetId, dmg, hs, wIdx) => {
    if (!net.active) return;
    if (net.isHost) applyDamage(targetId, net.id, dmg, hs, wIdx);
    else sendDc(net.dcs.values().next().value, { t: 'hit', targetId, dmg, hs, w: wIdx });
  };

  net.sendShoot = (ox, oy, oz, ex, ey, ez, wIdx) => {
    if (!net.active) return;
    const msg = { t: 'sh', ox: +ox.toFixed(2), oy: +oy.toFixed(2), oz: +oz.toFixed(2), ex: +ex.toFixed(2), ey: +ey.toFixed(2), ez: +ez.toFixed(2), w: wIdx };
    if (net.isHost) broadcastDc({ ...msg, id: net.id });
    else sendDc(net.dcs.values().next().value, msg);
  };

  net.sendRocket = (pos, vel) => {
    if (!net.active) return;
    const msg = { t: 'rk', ox: +pos.x.toFixed(2), oy: +pos.y.toFixed(2), oz: +pos.z.toFixed(2), vx: +vel.x.toFixed(2), vy: +vel.y.toFixed(2), vz: +vel.z.toFixed(2) };
    if (net.isHost) broadcastDc(msg);
    else sendDc(net.dcs.values().next().value, msg);
  };

  net.sendMapEvt = (k, i) => {
    if (!net.active) return;
    const msg = { t: 'mev', k, i };
    if (net.isHost) broadcastDc(msg);
    else sendDc(net.dcs.values().next().value, msg);
  };

  let syncT = 0, pingT = 0;
  net.update = (dt, now) => {
    if (!net.active) return;

    // Update elimination burst particles
    for (let i = deathBursts.length - 1; i >= 0; i--) {
      const b = deathBursts[i];
      b.t -= dt;
      if (b.t <= 0) { scene.remove(b.m); deathBursts.splice(i, 1); continue; }
      b.vy -= 18 * dt;
      b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt;
      b.m.scale.setScalar(b.t / 0.75);
    }

    // Frame-rate independent interpolation + crouch/strafe/sprint/shield/death visuals
    const nowMs = performance.now();
    const k = 1 - Math.exp(-18 * dt);
    const fx = -Math.sin(G.yaw || 0), fz = -Math.cos(G.yaw || 0);
    const cp = cam.position;
    const isTdm = net.opts.teamMode === 'tdm';
    for (const r of net.remotes.values()) {
      if (r.dead) {
        if (r.deathAnim > 0) {
          r.deathAnim -= dt;
          r.body.rotation.x += (-Math.PI / 2 - r.body.rotation.x) * Math.min(1, dt * 10);
          r.body.position.y += (0.25 - r.body.position.y) * Math.min(1, dt * 10);
          if (r.deathAnim <= 0) r.g.visible = false;
        }
        continue;
      }
      const lead = Math.min(0.05, Math.max(0, (nowMs - r.lastSnapT) / 1000));
      const ex = r.tx + r.vx * lead, ez = r.tz + r.vz * lead;
      const dx = ex - r.g.position.x, dz = ez - r.g.position.z;
      const mv = Math.hypot(dx, dz) > 0.03 ? 1 : 0;
      r.g.position.x += dx * k;
      r.g.position.y += (r.ty - r.g.position.y) * k;
      r.g.position.z += dz * k;
      const dYaw = ((r.tyaw - r.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      r.g.rotation.y += dYaw * k;

      r.crouchV += ((r.crouch ? 1 : 0) - r.crouchV) * k;
      r.body.scale.y = 1 - r.crouchV * 0.36;
      r.tag.position.y = 2.45 - r.crouchV * 0.65;
      if (isTdm && (r.team || 'red') === (net.myTeam || 'red')) {
        r.tag.visible = true;
      } else {
        const rx = r.g.position.x - cp.x, rz = r.g.position.z - cp.z;
        const rd = Math.hypot(rx, rz);
        const dot = rd > 0.01 ? (rx * fx + rz * fz) / rd : 1;
        r.tag.visible = rd <= 28 && dot > 0.978 && (!G.hasLOS || G.hasLOS(cp.x, cp.z, r.g.position.x, r.g.position.z));
      }
      r.body.rotation.z += (-r.strafe * 0.14 - r.body.rotation.z) * k;
      r.body.rotation.x += ((r.sprint ? 0.16 : 0) - r.body.rotation.x) * k;

      r.shield.visible = !!r.prot;
      if (r.shad) r.shad.visible = !r.dead;
      if (r.prot) r.shield.material.opacity = 0.25 + 0.18 * Math.sin(now * 0.012);

      r.ph += dt * (r.sprint ? 15 : 10) * mv;
      const sw = Math.sin(r.ph) * 0.7 * mv;
      r.legL.piv.rotation.x = sw; r.legR.piv.rotation.x = -sw;
      r.armL.piv.rotation.x = -sw * 0.6; r.armR.piv.rotation.x = -1.2;
    }

    pingT -= dt;
    if (pingT <= 0) {
      pingT = 2.0;
      if (net.isHost) broadcastDc({ t: 'ping', ts: nowMs });
      else sendDc(net.dcs.values().next().value, { t: 'ping', ts: nowMs });
    }

    syncT -= dt;
    if (syncT > 0) return;
    syncT = 0.05; // 20 Hz

    const p = cam.position;
    const crouch = G.tCrouch || G.keys.KeyC || G.keys.ControlLeft || G.keys.ControlRight;
    const strafe = +((G.keys.KeyD ? 1 : 0) - (G.keys.KeyA ? 1 : 0) + (G.joyX || 0)).toFixed(2);
    const moving = G.keys.KeyW || G.keys.KeyS || G.keys.KeyA || G.keys.KeyD || G.joyX || G.joyY;
    const sprint = !!(G.keys.ShiftLeft && moving && !crouch && !G.ads);

    if (net.isHost) {
      if (net.opts.timeLimit > 0 && !net.ending) {
        net.matchT = Math.max(0, net.matchT - 0.05);
        if (net.matchT <= 0) { scheduleEnd('Time Limit Reached', '⏱ TIME UP!'); return; }
      }
      if (net.opts.teamMode !== 'gun' && !G.airDrop) {
        net.airDropT = (net.airDropT || 30) - 0.05;
        if (net.airDropT <= 0) {
          net.airDropT = 65;
          const spots = { ruins: [[0, 0], [-14, 0], [14, 0]], shoothouse: [[0, 0], [-11, 0], [11, 0]], cargo: [[0, 0], [0, -14], [0, 14]] }[G.map] || [[0, 0]];
          const sp = spots[Math.floor(Math.random() * spots.length)];
          if (G.spawnAirDrop) G.spawnAirDrop(sp[0], sp[1], 5);
          broadcastDc({ t: 'ad', x: sp[0], z: sp[1], w: 5 });
        }
      }
      const me = net.roster.get(net.id);
      if (me) {
        const ch = G.charCfg || {};
        me.x = +p.x.toFixed(2); me.y = +p.y.toFixed(2); me.z = +p.z.toFixed(2);
        me.yaw = +G.yaw.toFixed(3); me.crouch = !!crouch; me.wIdx = G.knifeOut ? -1 : G.wIdx; me.st = strafe; me.sp = sprint;
        if (ch.suit) me.col = ch.suit;
        if (ch.visor) me.visor = ch.visor;
        if (ch.gear) me.gear = ch.gear;
        me.wepSkins = G.equippedWepSkins || {};
        G.hp = me.hp; G.myKills = me.kills; G.myDeaths = me.deaths; G.spawnProt = me.protT > 0;
      }
      for (const pl of net.roster.values()) {
        if (pl.protT > 0) pl.protT = Math.max(0, pl.protT - 0.05);
        if (pl.dead && !net.ending) {
          pl.respT -= 0.05;
          if (pl.respT <= 0) {
            const sp = pickSafeSpawn();
            pl.x = sp[0]; pl.z = sp[1]; pl.hp = 100; pl.dead = false; pl.protT = 2.0; pl.killer = ''; pl.killerId = '';
            if (pl.id === net.id) G.ffaRespawn(sp[0], sp[1]);
          }
        }
        const effCol = net.opts.teamMode === 'tdm' ? TEAM_COLS[pl.team || 'red'] : pl.col;
        const effVis = net.opts.teamMode === 'tdm' ? TEAM_COLS[pl.team || 'red'] : pl.visor;
        if (pl.id !== net.id) {
          let r = net.remotes.get(pl.id);
          if (r && (r.col !== (effCol || r.col) || r.visor !== (effVis || r.visor) || r.gear !== (pl.gear || r.gear))) {
            scene.remove(r.g); net.remotes.delete(pl.id); r = null;
          }
          if (!r) r = makeRemoteRig(pl.id, pl.name, effCol, effVis, pl.gear);
          r.team = pl.team || 'red';
          applySnapshot(r, { ...pl, col: effCol, vis: effVis, w: pl.wIdx, prot: pl.protT > 0 });
        }
      }
      const list = [...net.roster.values()].map(pl => {
        const effCol = net.opts.teamMode === 'tdm' ? TEAM_COLS[pl.team || 'red'] : pl.col;
        const effVis = net.opts.teamMode === 'tdm' ? TEAM_COLS[pl.team || 'red'] : pl.visor;
        return {
          id: pl.id, name: pl.name, x: pl.x, y: pl.y, z: pl.z, yaw: pl.yaw, crouch: pl.crouch, w: pl.wIdx,
          st: pl.st, sp: pl.sp, hp: pl.hp, kills: pl.kills, deaths: pl.deaths, dead: pl.dead,
          prot: pl.protT > 0 ? 1 : 0, ping: pl.ping || 0, killer: pl.killer, killerId: pl.killerId,
          col: effCol, vis: effVis, gr: pl.gear, tm: pl.team || 'red', gg: pl.ggTier || 0
        };
      });
      broadcastDc({ t: 's', tl: +net.matchT.toFixed(1), m: Math.max(0, MAP_IDS.indexOf(G.map)), ts: net.teamScores, list });
    } else {
      const ch = G.charCfg || {};
      sendDc(net.dcs.values().next().value, {
        t: 'u', x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2),
        y_: +G.yaw.toFixed(3), c: crouch ? 1 : 0, w: G.knifeOut ? -1 : G.wIdx, st: strafe, sp: sprint ? 1 : 0, pg: net.myPing,
        col: ch.suit, vis: ch.visor, gr: ch.gear, ws: G.equippedWepSkins || {}
      });
    }
  };
})();
