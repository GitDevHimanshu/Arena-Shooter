(() => {
  const G = window.Game;
  const { $, clamp, cam, ren, sun, cv, cols, groundAt, snd } = G;

  // Settings & persistence
  const isTouchMode = (G.isTouchMode = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0);
  const DEF_CFG = { sens: 1, inv: false, fov: 75, auto: false, holdAds: false, shad: true, vol: 0, gfx: isTouchMode() ? 'med' : 'high' };
  const cfg = (G.cfg = { ...DEF_CFG, ...JSON.parse(localStorage.getItem('arena_cfg') || '{}') });
  delete cfg.touch;
  cfg.auto = false;
  if (!['low', 'med', 'high'].includes(cfg.gfx)) cfg.gfx = isTouchMode() ? 'med' : 'high';

  const menu = $('menu'), shopEl = $('shop'), setEl = $('set');
  G.keys = {};
  G.joyX = 0; G.joyY = 0; G.tFire = false; G.tCrouch = false; G.mouse = false;
  let shopOpen = false, setOpen = false;

  G.updateTouchUi = () => {
    $('hud').style.display = G.playing ? 'block' : 'none';
    $('touch').style.display = (G.playing && isTouchMode()) ? 'block' : 'none';
    if (!G.playing && $('scopeOverlay')) $('scopeOverlay').style.display = 'none';
    if ($('tBoard')) $('tBoard').style.display = (G.net && G.net.active) ? 'inline-block' : 'none';
  };

  function applyCfg() {
    const g = cfg.gfx || (isTouchMode() ? 'med' : 'high');
    const pr = g === 'low' ? 1 : g === 'med' ? Math.min(devicePixelRatio, 1.35) : Math.min(devicePixelRatio, 2);
    ren.setPixelRatio(pr);
    G.partMul = g === 'low' ? 0.35 : g === 'med' ? 0.7 : 1;
    ren.shadowMap.enabled = cfg.shad;
    sun.castShadow = cfg.shad;
    const sm = g === 'high' ? 1024 : 512;
    if (sun.shadow.mapSize.width !== sm) {
      sun.shadow.mapSize.set(sm, sm);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    if ($('sGfx')) $('sGfx').querySelectorAll('[data-gfx]').forEach(b => b.classList.toggle('on', b.dataset.gfx === g));
    G.setMusicVol(cfg.vol / 100);
    cam.fov = cfg.fov;
    cam.updateProjectionMatrix();
    $('sSens').value = cfg.sens; $('sSensV').textContent = Number(cfg.sens).toFixed(1);
    $('sInv').checked = cfg.inv; $('sFov').value = cfg.fov; $('sFovV').textContent = cfg.fov;
    cfg.auto = false;
    $('sAuto').checked = false; $('sAuto').disabled = true; $('sHoldAds').checked = cfg.holdAds; $('sShad').checked = cfg.shad; $('sVol').value = cfg.vol; $('sVolV').textContent = cfg.vol;
    localStorage.setItem('arena_cfg', JSON.stringify(cfg));
    G.updateTouchUi();
    if (G.syncProfile) G.syncProfile({ settings: { ...cfg, seenChar: localStorage.getItem('arena_seen_char') === '1' } });
  }
  applyCfg();

  ['sSens', 'sInv', 'sFov', 'sAuto', 'sHoldAds', 'sShad', 'sVol'].forEach(id => {
    $(id).oninput = () => {
      cfg.sens = +$('sSens').value; cfg.inv = $('sInv').checked;
      cfg.fov = +$('sFov').value; cfg.auto = false; cfg.holdAds = $('sHoldAds').checked; cfg.shad = $('sShad').checked; cfg.vol = +$('sVol').value;
      applyCfg();
    };
  });
  if ($('sGfx')) $('sGfx').querySelectorAll('[data-gfx]').forEach(b => {
    b.onclick = () => {
      cfg.gfx = b.dataset.gfx;
      cfg.shad = cfg.gfx !== 'low';
      applyCfg();
    };
  });

  let userMinimized = false;
  const FS_MAX_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;display:block"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
  const FS_MIN_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;display:block"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';

  function syncFullscreenBtns() {
    const isFs = !!document.fullscreenElement;
    [$('tFull'), $('menuFullBtn')].forEach(b => {
      if (!b) return;
      b.innerHTML = isFs ? FS_MIN_SVG : FS_MAX_SVG;
      b.title = isFs ? 'Minimize / Exit Fullscreen' : 'Fullscreen';
    });
  }

  function enterFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { });
        if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['KeyW', 'KeyR']).catch(() => { });
        syncFullscreenBtns();
      }).catch(() => { });
    }
  }

  function toggleFullscreen(e) {
    if (e) e.stopPropagation();
    if (document.fullscreenElement) {
      userMinimized = true;
      document.exitFullscreen().catch(() => { });
    } else {
      userMinimized = false;
      enterFullscreen();
    }
  }

  document.addEventListener('fullscreenchange', syncFullscreenBtns);
  document.addEventListener('pointerdown', e => {
    if (userMinimized || document.fullscreenElement || !isTouchMode()) return;
    if (e.target && e.target.closest && e.target.closest('#tFull, #menuFullBtn')) return;
    enterFullscreen();
  }, true);
  if (isTouchMode()) enterFullscreen();
  syncFullscreenBtns();

  function startPlay() {
    G.initAudio();
    menu.classList.remove('paused', 'gameover');
    if ($('quitBtn')) $('quitBtn').textContent = '✕ QUIT TO MENU';
    if (G.dead) G.reset();
    else if (!G.playing && G.wave === 0 && G.score === 0 && !G.net.active) cam.position.set(0, 1.7, G.map === 'cargo' ? 35 : (G.map === 'shoothouse' ? 26 : 24));
    if (isTouchMode()) {
      if (!userMinimized) enterFullscreen();
      G.playing = true; menu.style.display = 'none'; G.resumeAudio(true); G.updateTouchUi();
    } else cv.requestPointerLock();
  }

  function pausePlay() {
    G.playing = false; G.ads = false; G.mouse = false; G.tFire = false;
    $('ffaBoard').style.display = 'none';
    if (document.pointerLockElement) document.exitPointerLock();
    G.resumeAudio(false);
    if (!G.dead && !shopOpen && !setOpen) {
      $('title').textContent = 'PAUSED';
      $('sub').textContent = 'Game paused.';
      $('playBtn').textContent = '▶ RESUME';
      $('multiBtn').style.display = 'none';
      $('quitBtn').style.display = 'inline-block';
      menu.classList.add('paused');
      menu.style.display = 'flex';
    }
    G.updateTouchUi();
  }

  let wasPlayingBeforeSet = false;
  function toggleSet() {
    setOpen = !setOpen;
    if (setOpen) {
      wasPlayingBeforeSet = G.playing;
      if (shopOpen) { shopOpen = false; shopEl.style.display = 'none'; }
      pausePlay(); menu.style.display = 'none'; setEl.style.display = 'flex';
    } else {
      setEl.style.display = 'none';
      if (!G.dead && (wasPlayingBeforeSet || $('title').textContent === 'PAUSED' || (G.net && G.net.active))) {
        wasPlayingBeforeSet = false;
        startPlay();
      } else {
        menu.style.display = 'flex';
      }
    }
  }
  $('setBtn').onclick = e => { e.stopPropagation(); toggleSet(); };
  $('setClose').onclick = () => toggleSet();
  let invOpen = false, curInvTab = 'char';
  const syncCharNewBadge = () => {
    const seen = localStorage.getItem('arena_seen_char') === '1';
    if ($('invBtnNew')) $('invBtnNew').style.display = seen ? 'none' : 'inline-block';
  };
  syncCharNewBadge();
  function toggleInv(show) {
    invOpen = show !== undefined ? show : !invOpen;
    const invEl = $('invModal');
    if (invEl) invEl.style.display = invOpen ? 'flex' : 'none';
    menu.style.display = invOpen ? 'none' : 'flex';
    if (invOpen) {
      localStorage.setItem('arena_seen_char', '1');
      syncCharNewBadge();
      if (curInvTab === 'char') renderChar();
      else renderWepSkins();
      if (G.syncProfile) G.syncProfile({ settings: { seenChar: true } });
    }
  }
  if ($('invBtn')) $('invBtn').onclick = e => { e.stopPropagation(); toggleInv(true); };
  if ($('invClose')) $('invClose').onclick = () => toggleInv(false);
  document.querySelectorAll('#invTabs [data-itab]').forEach(b => {
    b.onclick = () => {
      curInvTab = b.dataset.itab;
      document.querySelectorAll('#invTabs [data-itab]').forEach(x => x.classList.toggle('on', x === b));
      document.querySelectorAll('#invModal .inv-pane').forEach(p => p.classList.toggle('on', p.dataset.pane === curInvTab));
      if (curInvTab === 'char') renderChar();
      else renderWepSkins();
    };
  });

  // Shop
  const UPGRADES = [
    { label: 'Max HP +25 & Heal', cost: 300, fn: () => { G.maxHp += 25; G.hp = G.maxHp; } },
    { label: '+20% Weapon Damage', cost: 450, fn: () => { G.dmgMul += 0.2; } },
    { label: '+20% Fire & Reload', cost: 400, fn: () => { G.rateMul += 0.2; } },
    { label: '+15% Move Speed', cost: 350, fn: () => { G.spdMul += 0.15; } }
  ];
  function renderShop() {
    $('shopPts').textContent = `Available Score: ${G.score}`;
    $('shopGrid').innerHTML = UPGRADES.map((u, i) => `<button data-i="${i}" ${G.score < u.cost ? 'disabled' : ''}>${u.label}<br><small>${u.cost} pts</small></button>`).join('');
    $('shopGrid').querySelectorAll('button').forEach(b => {
      b.onclick = () => {
        const u = UPGRADES[+b.dataset.i];
        if (G.score < u.cost) return;
        G.score -= u.cost; u.fn(); snd.reload(); renderShop();
      };
    });
  }
  function toggleShop() {
    if (G.dead) return;
    shopOpen = !shopOpen;
    if (shopOpen) {
      G.ads = false; G.mouse = false; G.tFire = false;
      if (document.pointerLockElement) document.exitPointerLock();
      G.playing = false; G.updateTouchUi(); renderShop(); shopEl.style.display = 'flex';
    } else {
      shopEl.style.display = 'none'; startPlay();
    }
  }
  $('shopClose').onclick = () => toggleShop();

  let soloOpen = false, pendingJoinCode = '';
  const SUITS = [0x38bdf8, 0xef4444, 0x22c55e, 0xf59e0b, 0xa855f7, 0xf43f5e];
  const GEARS = [['standard', 'Vanguard'], ['heavy', 'Wraith'], ['recon', 'Phantom'], ['visor', 'Cyber-Ops']];
  const GEAR_REQS = {
    standard: { label: 'Default', check: () => true },
    heavy: { label: 'Reach Wave 5', check: p => (p.bestWave || 0) >= 5 },
    recon: { label: '10 MP Kills or Wave 10', check: p => (p.mpKills || 0) >= 10 || (p.bestWave || 0) >= 10 },
    visor: { label: '3 MP Wins or 50 MP Kills', check: p => (p.mpWins || 0) >= 3 || (p.mpKills || 0) >= 50 }
  };
  G.cloudProgress = G.cloudProgress || {};
  function isGearUnlocked(k) {
    const req = GEAR_REQS[k];
    if (!req) return true;
    const p = {
      ...G.cloudProgress,
      bestWave: Math.max(Number(G.cloudProgress.bestWave || 0), Number(localStorage.getItem('arena_best_wave') || 0))
    };
    return req.check(p);
  }
  const savedChar = JSON.parse(localStorage.getItem('arena_char') || '{}');
  const randCol = () => SUITS[Math.floor(Math.random() * SUITS.length)];
  const charCfg = (G.charCfg = { gear: savedChar.gear || 'standard', suit: randCol(), visor: randCol(), wepSkins: savedChar.wepSkins || {} });
  if (G.applyWepSkins) G.applyWepSkins(charCfg.wepSkins);

  function getWepStats() {
    if (G.authToken && G.cloudProgress && G.cloudProgress.wepStats) return G.cloudProgress.wepStats;
    try { return JSON.parse(localStorage.getItem('arena_wep_stats') || '{}'); } catch { return {}; }
  }
  function getBestWave() {
    return Math.max(Number((G.cloudProgress && G.cloudProgress.bestWave) || 0), Number(localStorage.getItem('arena_best_wave') || 0));
  }
  function isSkinUnlocked(wName) {
    const sk = G.WEP_SKINS && G.WEP_SKINS[wName];
    if (!sk) return false;
    const st = getWepStats()[wName] || { kills: 0, hs: 0 };
    return (st.kills || 0) >= sk.kills && (!sk.hs || (st.hs || 0) >= sk.hs) && (!sk.wave || getBestWave() >= sk.wave);
  }
  let wRen = null, wScene = null, wCam = null;
  const skinThumbCache = {};
  function getWepSkinThumb(wName) {
    if (skinThumbCache[wName]) return skinThumbCache[wName];
    if (!G.WEAPON_GROUPS || !G.WEAPON_GROUPS[wName] || !G.applyWepSkins) return '';
    if (!wRen) {
      wRen = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      wRen.setPixelRatio(1);
      wRen.setSize(180, 84, false);
      wScene = new THREE.Scene();
      wCam = new THREE.PerspectiveCamera(34, 180 / 84, 0.02, 10);
      wScene.add(new THREE.HemisphereLight(0xf8fafc, 0x0f172a, 1.35));
      const dl1 = new THREE.DirectionalLight(0xffffff, 1.45); dl1.position.set(2, 3, 3); wScene.add(dl1);
      const dl2 = new THREE.DirectionalLight(0x7dd3fc, 0.65); dl2.position.set(-2, -1, -2); wScene.add(dl2);
    }
    const grp = G.WEAPON_GROUPS[wName];
    const prevEq = { ...(G.equippedWepSkins || {}) };
    const prevVis = grp.visible;
    G.applyWepSkins({ [wName]: true });
    grp.visible = true;
    const clone = grp.clone(true);
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    clone.traverse(n => { if (n.userData && n.userData.isHand) n.visible = false; });
    const piv = new THREE.Group();
    piv.add(clone);
    piv.rotation.set(0.14, wName === 'Knife' ? 0.55 : 0.95, wName === 'Knife' ? -0.35 : 0.05);
    piv.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(piv);
    const center = box.getCenter(new THREE.Vector3());
    const sz = box.getSize(new THREE.Vector3());
    piv.position.sub(center);
    wScene.add(piv);
    const dist = Math.max(sz.x * 0.65, sz.y * 1.45, sz.z * 0.6) / Math.tan((34 * Math.PI) / 360) * 0.68;
    wCam.position.set(0, 0, Math.max(0.32, dist));
    wCam.lookAt(0, 0, 0);
    wRen.render(wScene, wCam);
    const url = wRen.domElement.toDataURL('image/png');
    wScene.remove(piv);
    grp.visible = prevVis;
    G.applyWepSkins(prevEq);
    skinThumbCache[wName] = url;
    return url;
  }

  function renderWepSkins() {
    const el = $('wepSkinsGrid');
    if (!el || !G.WEP_SKINS) return;
    const stats = getWepStats();
    const bw = getBestWave();
    const list = Object.values(G.WEP_SKINS);
    const unlockedCount = list.filter(sk => isSkinUnlocked(sk.id)).length;
    if ($('wepSkinsCount')) $('wepSkinsCount').textContent = `${unlockedCount}/${list.length}`;
    el.innerHTML = list.map(sk => {
      const st = stats[sk.id] || { kills: 0, hs: 0 };
      const k = Math.min(sk.kills, st.kills || 0);
      const ok = isSkinUnlocked(sk.id);
      const eq = !!(charCfg.wepSkins && charCfg.wepSkins[sk.id] && ok);
      let reqTxt = `${st.kills || 0}/${sk.kills} Kills`;
      let pct = Math.min(1, k / sk.kills);
      if (sk.hs) {
        reqTxt += ` • ${st.hs || 0}/${sk.hs} HS`;
        pct = Math.min(1, (pct + Math.min(1, (st.hs || 0) / sk.hs)) * 0.5);
      } else if (sk.wave) {
        reqTxt += ` • W${bw}/${sk.wave}`;
        pct = Math.min(1, (pct + Math.min(1, bw / sk.wave)) * 0.5);
      }
      const thumb = getWepSkinThumb(sk.id);
      return `<div class="wskin-card${ok ? ' unlocked' : ''}${eq ? ' on' : ''}" style="--sk:${sk.color}">
        <div class="ws-top"><span class="ws-wep">${sk.id}</span><span class="ws-name">${sk.name}</span></div>
        ${thumb ? `<div class="ws-prev-wrap"><img class="ws-prev" src="${thumb}" alt="${sk.name}"></div>` : ''}
        <div class="ws-desc">${sk.desc}</div>
        <div class="ws-bar"><div class="ws-fill" style="width:${Math.round(pct * 100)}%"></div></div>
        <div class="ws-bot"><span class="ws-req">${reqTxt}</span><button type="button" class="ws-btn${eq ? ' on' : ''}" data-ws="${sk.id}" ${ok ? '' : 'disabled'}>${ok ? (eq ? 'EQUIPPED ✓' : 'EQUIP') : '🔒 LOCKED'}</button></div>
      </div>`;
    }).join('');
    el.querySelectorAll('[data-ws]').forEach(b => {
      b.onclick = () => {
        const w = b.dataset.ws;
        if (!isSkinUnlocked(w)) return;
        charCfg.wepSkins = { ...(charCfg.wepSkins || {}), [w]: !(charCfg.wepSkins && charCfg.wepSkins[w]) };
        saveChar();
        renderWepSkins();
      };
    });
  }

  G.recordWepKill = (wepName, isHs) => {
    if (!G.WEP_SKINS || !G.WEP_SKINS[wepName]) return;
    const wasUnlocked = isSkinUnlocked(wepName);
    const local = (() => { try { return JSON.parse(localStorage.getItem('arena_wep_stats') || '{}'); } catch { return {}; } })();
    const prevL = local[wepName] || { kills: 0, hs: 0 };
    local[wepName] = { kills: (prevL.kills || 0) + 1, hs: (prevL.hs || 0) + (isHs ? 1 : 0) };
    localStorage.setItem('arena_wep_stats', JSON.stringify(local));
    if (G.authToken) {
      G.cloudProgress.wepStats = G.cloudProgress.wepStats || {};
      const prevC = G.cloudProgress.wepStats[wepName] || { kills: 0, hs: 0 };
      G.cloudProgress.wepStats[wepName] = { kills: (prevC.kills || 0) + 1, hs: (prevC.hs || 0) + (isHs ? 1 : 0) };
      if (G.syncProfile) G.syncProfile({ progress: { addWepStats: { [wepName]: { kills: 1, hs: isHs ? 1 : 0 } } } });
    }
    if (!wasUnlocked && isSkinUnlocked(wepName)) {
      if (G.say) G.say(`★ MASTERY SKIN UNLOCKED: ${G.WEP_SKINS[wepName].name}!`, 3.2);
      if (G.snd && G.snd.kill) G.snd.kill(true);
    }
  };
  G.randomizeCharColor = () => {
    charCfg.suit = randCol();
    charCfg.visor = charCfg.suit;
    if (G.applyCharCosmetics) G.applyCharCosmetics(charCfg);
    if (setOpen && curSetTab === 'char') renderChar();
  };
  G.randomizeCharColor();

  // Live 3D Character Preview inside Settings -> Character tab
  let pRen = null, pScene = null, pCam = null, pRig = null, pRaf = 0;
  function initChar3d() {
    if (pRen || !G.buildPlayerRig) return;
    const c = $('charPrev'); if (!c) return;
    pRen = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true });
    pRen.setPixelRatio(Math.min(devicePixelRatio, 2));
    pRen.setSize(c.width, c.height, false);
    pScene = new THREE.Scene();
    pCam = new THREE.PerspectiveCamera(40, c.width / c.height, 0.1, 20);
    pCam.position.set(0, 1.35, 3.6);
    pCam.lookAt(0, 1.15, 0);
    pScene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.1));
    const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(2, 4, 3); pScene.add(dl);
    const tick = now => {
      pRaf = requestAnimationFrame(tick);
      if (!invOpen || curInvTab !== 'char') return;
      if (pRig) pRig.g.rotation.y = Math.sin(now * 0.0012) * 0.65 - 0.3;
      pRen.render(pScene, pCam);
    };
    pRaf = requestAnimationFrame(tick);
  }

  function renderChar() {
    initChar3d();
    if (!isGearUnlocked(charCfg.gear)) charCfg.gear = 'standard';
    if (pScene && G.buildPlayerRig) {
      if (pRig) pScene.remove(pRig.g);
      pRig = G.buildPlayerRig({ col: charCfg.suit, visor: charCfg.visor, gear: charCfg.gear });
      pRig.armR.piv.rotation.x = -1.1;
      pRig.armL.piv.rotation.x = -0.35;
      pScene.add(pRig.g);
    }
    const hintEl = $('charUnlockHint');
    if (hintEl) hintEl.textContent = '';
    $('charGear').innerHTML = GEARS.map(([k, l]) => {
      const ok = isGearUnlocked(k);
      const req = GEAR_REQS[k] ? GEAR_REQS[k].label : '';
      return `<button type="button" class="mopt${charCfg.gear === k ? ' on' : ''}${ok ? '' : ' locked'}" style="padding:6px 11px;font-size:12px" data-g="${k}" title="${ok ? l : 'Unlock: ' + req}">${ok ? '' : '🔒 '}${l}</button>`;
    }).join('');
    $('charGear').querySelectorAll('[data-g]').forEach(b => {
      b.onclick = () => {
        const k = b.dataset.g;
        if (!isGearUnlocked(k)) {
          if (hintEl && GEAR_REQS[k]) hintEl.textContent = `🔒 ${GEARS.find(g => g[0] === k)[1]}: ${GEAR_REQS[k].label}`;
          return;
        }
        charCfg.gear = k;
        saveChar();
      };
    });
  }
  function saveChar() {
    localStorage.setItem('arena_char', JSON.stringify({ gear: charCfg.gear, wepSkins: charCfg.wepSkins || {} }));
    if (G.applyCharCosmetics) G.applyCharCosmetics(charCfg);
    if (G.applyWepSkins) G.applyWepSkins(charCfg.wepSkins || {});
    renderChar();
    if (G.syncProfile) G.syncProfile({ char_cfg: { gear: charCfg.gear, wepSkins: charCfg.wepSkins || {} } });
  }
  function hasCallsign() { return !!(G.authToken && G.authName); }
  function requireCallsign() {
    if (hasCallsign()) return true;
    $('subStatus').textContent = 'Set your Callsign & 4-digit PIN first to play Multiplayer.';
    if ($('aName')) $('aName').focus();
    return false;
  }

  function toggleSolo(show) {
    soloOpen = show !== undefined ? show : !soloOpen;
    $('soloModal').style.display = soloOpen ? 'flex' : 'none';
    menu.style.display = soloOpen ? 'none' : 'flex';
  }
  $('soloClose').onclick = () => toggleSolo(false);
  $('soloPlayBtn').onclick = () => { $('soloModal').style.display = 'none'; soloOpen = false; startPlay(); };
  $('multiBtn').onclick = e => { e.stopPropagation(); toggleLan(true); };

  function renderMapGrid(elId, activeId, onPick) {
    const el = $(elId);
    if (!el || !G.MAPS) return;
    el.innerHTML = Object.entries(G.MAPS).map(([id, m]) =>
      `<div class="map-card${activeId === id ? ' on' : ''}" data-map="${id}">
        <img src="${G.getMapThumb(id)}" alt="${m.label}">
        <div class="mc-info"><div class="mc-name">${m.label}</div><div class="mc-desc">${m.desc}</div></div>
      </div>`
    ).join('');
    el.querySelectorAll('.map-card').forEach(c => {
      c.onclick = e => { e.stopPropagation(); onPick(c.dataset.map); };
    });
  }

  if (!G.map && G.loadMap) G.loadMap(localStorage.getItem('arena_map') || 'ruins');

  function renderOpts() {
    renderMapGrid('soloMapGrid', G.map, id => {
      localStorage.setItem('arena_map', id);
      if (G.loadMap) G.loadMap(id);
      G.reset();
      renderOpts();
      if (G.syncProfile) G.syncProfile({ progress: { map: id } });
    });
    $('modeSel').innerHTML = Object.entries(G.MODES).map(([k, v]) => `<button class="mopt${G.mode === k ? ' on' : ''}" data-mode="${k}">${v.label}</button>`).join('');
    $('diffSel').innerHTML = Object.entries(G.DIFFS).map(([k, v]) => `<button class="mopt${G.diff === k ? ' on' : ''}" data-diff="${k}">${v.label}</button>`).join('');
    if ($('title').textContent === 'ARENA SHOOTER' && G.MAPS[G.map]) $('sub').textContent = G.MAPS[G.map].label;
    if ($('menuSetupPill') && G.MAPS[G.map] && G.MODES[G.mode] && G.DIFFS[G.diff]) {
      $('menuSetupPill').textContent = `${G.MAPS[G.map].label} • ${G.MODES[G.mode].label} • ${G.DIFFS[G.diff].label}`;
    }
    $('modeSel').querySelectorAll('.mopt').forEach(b => {
      b.onclick = e => {
        e.stopPropagation();
        G.mode = b.dataset.mode;
        localStorage.setItem('arena_mode', G.mode);
        G.reset();
        renderOpts();
        if (G.syncProfile) G.syncProfile({ progress: { mode: G.mode } });
      };
    });
    $('diffSel').querySelectorAll('.mopt').forEach(b => {
      b.onclick = e => {
        e.stopPropagation();
        G.diff = b.dataset.diff;
        localStorage.setItem('arena_diff', G.diff);
        G.reset();
        renderOpts();
        if (G.syncProfile) G.syncProfile({ progress: { diff: G.diff } });
      };
    });
  }
  renderOpts();

  const lbEl = $('lb');
  let lbOpen = false, lbMode = G.mode;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderLb(entries, err) {
    $('lbTabs').innerHTML = Object.entries(G.MODES).filter(([k]) => k !== 'gungame').map(([k, v]) => `<button class="mopt${lbMode === k ? ' on' : ''}" data-m="${k}">${v.label}</button>`).join('');
    $('lbTabs').querySelectorAll('.mopt').forEach(b => {
      b.onclick = () => { lbMode = b.dataset.m; fetchLb(lbMode); };
    });
    if (err) {
      $('lbList').innerHTML = `<p style="color:#94a3b8;text-align:center">${err}</p>`;
      return;
    }
    if (!entries.length) {
      $('lbList').innerHTML = `<p style="color:#94a3b8;text-align:center">No scores yet for ${G.MODES[lbMode].label}. Be the first!</p>`;
      return;
    }
    $('lbList').innerHTML = `<div class="lbrow head"><span>#</span><span>Player</span><span>Score</span><span>Wave</span><span>Diff</span></div>` +
      entries.map((e, i) => {
        const topCls = i === 0 ? ' top1' : i === 1 ? ' top2' : i === 2 ? ' top3' : '';
        const meCls = G.authName && e.name.toLowerCase() === G.authName.toLowerCase() ? ' me' : '';
        return `<div class="lbrow${topCls}${meCls}"><span>${i + 1}</span><span>${esc(e.name)}</span><span>${e.score}</span><span>W${e.wave}</span><span class="lbdiff">${esc(e.diff || 'normal')}</span></div>`;
      }).join('');
  }

  async function fetchLb(mode) {
    renderLb([], 'Loading...');
    try {
      const r = await fetch(`/api/leaderboard?mode=${encodeURIComponent(mode)}`);
      if (!r.ok) throw new Error();
      const d = await r.json();
      renderLb(d.entries || []);
    } catch {
      renderLb([], 'Server offline. Run "npm start" for global leaderboards.');
    }
  }

  function toggleLb(show) {
    lbOpen = show !== undefined ? show : !lbOpen;
    if (lbOpen) {
      lbMode = ['endless', 'blitz', 'boss'].includes(G.mode) ? G.mode : 'endless';
      menu.style.display = 'none';
      lbEl.style.display = 'flex';
      fetchLb(lbMode);
    } else {
      lbEl.style.display = 'none';
      menu.style.display = 'flex';
    }
  }
  $('lbBtn').onclick = e => { e.stopPropagation(); toggleLb(true); };
  $('lbClose').onclick = () => toggleLb(false);

  // Lightweight Callsign + 4-Digit PIN Auth + Cloud Profile Sync
  G.authToken = localStorage.getItem('arena_token') || '';
  G.authName = localStorage.getItem('arena_name') || '';
  G.pendingSubmit = false;
  let syncTimer = null, pendingPatch = {}, applyingCloud = false;

  function getRankInfo(p) {
    const pts = (p.mpWins || 0) * 50 + (p.mpKills || 0) * 5 + (p.bestWave || 0) * 10 + (p.gamesPlayed || 0) * 5;
    if (pts >= 400) return { name: 'Apex', col: '#facc15' };
    if (pts >= 180) return { name: 'Vanguard', col: '#c084fc' };
    if (pts >= 60) return { name: 'Operative', col: '#38bdf8' };
    return { name: 'Recruit', col: '#94a3b8' };
  }

  function renderCareerCard() {
    const el = $('careerCard');
    if (!el) return;
    if (!G.authToken || !G.authName) { el.style.display = 'none'; return; }
    const p = G.cloudProgress || {};
    const gp = Number(p.gamesPlayed || 0), wins = Number(p.mpWins || 0), kills = Number(p.mpKills || 0);
    const bestScore = Math.max(Number(p.bestScore || 0), Number(localStorage.getItem('arena_best') || 0));
    const bestWave = Math.max(Number(p.bestWave || 0), Number(localStorage.getItem('arena_best_wave') || 0));
    const winPct = gp > 0 ? Math.min(100, Math.round((wins / gp) * 100)) : 0;
    const rk = getRankInfo({ gamesPlayed: gp, mpWins: wins, mpKills: kills, bestWave });
    el.style.display = 'block';
    el.innerHTML = `<div class="cr-head"><span>CAREER PROFILE</span><span class="cr-rank" style="color:${rk.col}">${rk.name}</span></div>
      <div class="cr-grid">
        <div class="cr-stat"><b>${bestScore}</b><span>Best Score</span></div>
        <div class="cr-stat"><b>W${bestWave}</b><span>Best Wave</span></div>
        <div class="cr-stat"><b>${gp}</b><span>Games</span></div>
        <div class="cr-stat"><b>${kills}</b><span>MP Kills</span></div>
        <div class="cr-stat"><b>${wins}</b><span>MP Wins</span></div>
        <div class="cr-stat"><b>${winPct}%</b><span>Win Rate</span></div>
      </div>`;
  }

  G.syncProfile = patch => {
    if (!G.authToken || applyingCloud) return;
    if (patch.char_cfg) pendingPatch.char_cfg = { ...(pendingPatch.char_cfg || {}), ...patch.char_cfg };
    if (patch.settings) pendingPatch.settings = { ...(pendingPatch.settings || {}), ...patch.settings };
    if (patch.hud_layout !== undefined) pendingPatch.hud_layout = patch.hud_layout;
    if (patch.progress) {
      const prevAddWs = pendingPatch.progress && pendingPatch.progress.addWepStats;
      pendingPatch.progress = { ...(pendingPatch.progress || {}), ...patch.progress };
      if (patch.progress.addWepStats) {
        const mergedWs = { ...(prevAddWs || {}) };
        for (const [wk, wd] of Object.entries(patch.progress.addWepStats)) {
          const curD = mergedWs[wk] || { kills: 0, hs: 0 };
          mergedWs[wk] = { kills: (curD.kills || 0) + (wd.kills || 0), hs: (curD.hs || 0) + (wd.hs || 0) };
        }
        pendingPatch.progress.addWepStats = mergedWs;
      }
      const p = G.cloudProgress;
      if (patch.progress.bestScore !== undefined) p.bestScore = Math.max(Number(p.bestScore || 0), Number(patch.progress.bestScore || 0));
      if (patch.progress.bestWave !== undefined) p.bestWave = Math.max(Number(p.bestWave || 0), Number(patch.progress.bestWave || 0));
      if (patch.progress.addGames) p.gamesPlayed = Number(p.gamesPlayed || 0) + Number(patch.progress.addGames || 0);
      if (patch.progress.addMpKills) p.mpKills = Number(p.mpKills || 0) + Number(patch.progress.addMpKills || 0);
      if (patch.progress.addMpWin) p.mpWins = Number(p.mpWins || 0) + Number(patch.progress.addMpWin || 0);
      renderCareerCard();
      if (invOpen && curInvTab === 'char') renderChar();
      if (invOpen && curInvTab === 'skins') renderWepSkins();
    }
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      const body = pendingPatch; pendingPatch = {};
      try {
        const res = await fetch('/api/profile', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${G.authToken}` },
          body: JSON.stringify(body)
        });
        if (res.ok) {
          const d = await res.json();
          if (d && d.profile && d.profile.progress) {
            G.cloudProgress = d.profile.progress;
            renderCareerCard();
          }
        }
      } catch { }
    }, 450);
  };

  function applyCloudProfile(p) {
    if (!p) return;
    applyingCloud = true;
    try {
      if (p.char_cfg) {
        if (p.char_cfg.gear) charCfg.gear = p.char_cfg.gear;
        if (p.char_cfg.wepSkins) charCfg.wepSkins = p.char_cfg.wepSkins;
        localStorage.setItem('arena_char', JSON.stringify({ gear: charCfg.gear, wepSkins: charCfg.wepSkins || {} }));
        if (G.applyCharCosmetics) G.applyCharCosmetics(charCfg);
        if (G.applyWepSkins) G.applyWepSkins(charCfg.wepSkins || {});
      }
      if (p.settings && Object.keys(p.settings).length) {
        if (p.settings.seenChar) { localStorage.setItem('arena_seen_char', '1'); syncCharNewBadge(); }
        Object.assign(cfg, p.settings);
        delete cfg.seenChar;
        applyCfg();
      }
      if (p.hud_layout && Object.keys(p.hud_layout).length) {
        hudLayout = p.hud_layout;
        localStorage.setItem('arena_touch_layout', JSON.stringify(hudLayout));
        applyHudLayout();
      }
      if (p.progress) {
        G.cloudProgress = p.progress;
        const cBest = Number(p.progress.bestScore || 0);
        const cWave = Number(p.progress.bestWave || 0);
        if (G.setBest) G.setBest(cBest, cWave);
        if (!p.progress.wepStats) localStorage.removeItem('arena_wep_stats');
        let optsDirty = false;
        if (p.progress.map && G.MAPS && G.MAPS[p.progress.map] && G.map !== p.progress.map) {
          localStorage.setItem('arena_map', p.progress.map);
          if (G.loadMap) G.loadMap(p.progress.map);
          optsDirty = true;
        }
        if (p.progress.mode && G.MODES && G.MODES[p.progress.mode] && G.mode !== p.progress.mode) {
          G.mode = p.progress.mode;
          localStorage.setItem('arena_mode', G.mode);
          optsDirty = true;
        }
        if (p.progress.diff && G.DIFFS && G.DIFFS[p.progress.diff] && G.diff !== p.progress.diff) {
          G.diff = p.progress.diff;
          localStorage.setItem('arena_diff', G.diff);
          optsDirty = true;
        }
        if (optsDirty) renderOpts();
      }
      renderCareerCard();
      if (invOpen && curInvTab === 'char') renderChar();
      if (invOpen && curInvTab === 'skins') renderWepSkins();
    } finally { applyingCloud = false; }
  }

  if (G.authToken) {
    fetch('/api/me', { headers: { Authorization: `Bearer ${G.authToken}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d && d.profile) applyCloudProfile(d.profile); })
      .catch(() => { });
  }

  G.submitScore = async () => {
    if (!['endless', 'blitz', 'boss'].includes(G.mode)) return;
    if (!G.authToken || G.score <= 0) {
      if (G.score > 0 && !G.authToken) {
        G.pendingSubmit = true;
        $('subStatus').textContent = 'Claim / Login with a Callsign & 4-digit PIN below to save your score.';
      }
      return;
    }
    $('subStatus').textContent = 'Saving score...';
    try {
      const r = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${G.authToken}` },
        body: JSON.stringify({ mode: G.mode, score: G.score, wave: G.wave, diff: G.diff })
      });
      if (r.status === 401) {
        G.authToken = ''; G.authName = '';
        localStorage.removeItem('arena_token');
        renderAuth();
        G.pendingSubmit = true;
        $('subStatus').textContent = 'Session expired. Please sign in again to save your score.';
        return;
      }
      if (!r.ok) throw new Error();
      G.pendingSubmit = false;
      $('subStatus').textContent = `Score saved to ${G.MODES[G.mode].label} leaderboard as ${G.authName}!`;
      if (G.syncProfile) G.syncProfile({ progress: { bestScore: G.score, bestWave: G.wave } });
    } catch {
      $('subStatus').textContent = 'Could not reach server to save score.';
    }
  };

  function renderAuth(msg = '') {
    const bar = $('authBar'), warn = $('authWarn');
    if (G.authToken && G.authName) {
      warn.style.display = 'none';
      bar.className = 'authbar signed';
      bar.innerHTML = `<div class="auth-user"><span class="dot"></span><span>${esc(G.authName)}</span><small>• Ready</small></div><button id="authOut" class="authsw">Switch</button>`;
      $('authOut').onclick = e => {
        e.stopPropagation();
        G.authToken = ''; G.authName = ''; G.cloudProgress = {};
        localStorage.removeItem('arena_token');
        renderAuth();
      };
    } else {
      warn.style.display = 'flex';
      bar.className = 'authbar';
      bar.innerHTML = `<input id="aName" type="text" maxlength="16" placeholder="Callsign" value="${esc(G.authName)}"><input id="aPin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN"><button id="authBtn" class="authgo">Set / Login</button><div id="authMsg">${esc(msg)}</div>`;
      $('aName').onclick = e => e.stopPropagation();
      $('aPin').onclick = e => e.stopPropagation();
      $('authBtn').onclick = async e => {
        e.stopPropagation();
        const name = $('aName').value.trim(), pin = $('aPin').value.trim();
        $('authMsg').textContent = '';
        try {
          const r = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, pin })
          });
          const d = await r.json();
          if (!r.ok) { $('authMsg').textContent = d.error || 'Auth failed'; return; }
          G.authToken = d.token; G.authName = d.name;
          localStorage.setItem('arena_token', d.token);
          localStorage.setItem('arena_name', d.name);
          if (d.isNew) {
            G.syncProfile({
              char_cfg: { gear: charCfg.gear },
              settings: { ...cfg, seenChar: localStorage.getItem('arena_seen_char') === '1' },
              hud_layout: hudLayout,
              progress: { bestScore: Number(localStorage.getItem('arena_best')) || 0, map: G.map }
            });
          } else if (d.profile) applyCloudProfile(d.profile);
          renderAuth();
          $('subStatus').textContent = '';
          if (pendingJoinCode) {
            const c = pendingJoinCode; pendingJoinCode = '';
            toggleLan(true); $('lanCodeIn').value = c; G.net.join(c);
          } else if (G.pendingSubmit && G.score > 0) G.submitScore();
        } catch {
          $('authMsg').textContent = 'Server offline';
        }
      };
    }
    renderCareerCard();
  }
  renderAuth();

  // LAN / Nearby P2P FFA Lobby
  const lanEl = $('lan');
  let lanOpen = false, lanBaseUrl = location.origin;

  const WEP_LABELS = { all: 'All Weapons', pistol: 'Pistols Only', smg: 'SMGs Only', rifle: 'Rifles Only', shotgun: 'Shotguns Only', sniper: 'Snipers Only', rocket: 'Rockets Only' };

  G.addKillFeed = (attacker, wep, victim, hs, sk) => {
    const kf = $('killfeed');
    if (!kf) return;
    const item = document.createElement('div');
    const skInfo = sk && G.WEP_SKINS && G.WEP_SKINS[wep];
    item.className = 'kf-item' + (hs ? ' hs' : '') + (sk ? ' skin' : '');
    if (skInfo) item.style.borderRightColor = skInfo.color;
    const wepTxt = sk ? `${wep} ★ ${sk}` : wep;
    item.innerHTML = `<b>${esc(attacker)}</b><span class="kf-wep"${skInfo ? ` style="color:${skInfo.color}"` : ''}>[${esc(wepTxt)}${hs ? ' ⚡' : ''}]</span><b>${esc(victim)}</b>`;
    kf.prepend(item);
    while (kf.children.length > 5) kf.lastChild.remove();
    setTimeout(() => item.remove(), 4500);
  };

  function renderLan() {
    const net = G.net;
    $('lanPre').style.display = net.inLobby ? 'none' : 'grid';
    $('lanRoom').style.display = net.inLobby ? 'block' : 'none';
    const rWrap = $('lanRejoinWrap');
    if (rWrap) {
      let last = null;
      try { last = JSON.parse(sessionStorage.getItem('arena_last_room') || 'null'); } catch { }
      const valid = !net.inLobby && last && last.code && (Date.now() - (last.ts || 0) < 900000);
      rWrap.style.display = valid ? 'block' : 'none';
      if (valid && $('lanRejoinBtn')) {
        $('lanRejoinBtn').textContent = `↻ Rejoin Room ${last.code}`;
        $('lanRejoinBtn').dataset.code = last.code;
      }
    }
    if (!net.inLobby) return;
    $('lanRole').textContent = net.isHost ? 'HOSTING ROOM' : 'JOINED ROOM';
    $('lanCodeOut').textContent = net.code;
    $('lanStartBtn').style.display = net.isHost ? 'inline-block' : 'none';
    $('lanOptsBtn').style.display = net.isHost ? 'inline-block' : 'none';
    if ($('lanCopyBtn')) $('lanCopyBtn').style.display = net.isHost ? 'inline-flex' : 'none';
    const isGun = net.opts.teamMode === 'gun';
    const ml = net.opts.randomMap ? '🎲 Random Map' : ((G.MAPS[net.opts.map || 'ruins'] || {}).label || 'Overgrown Ruins');
    const tm = net.opts.teamMode === 'tdm' ? 'TDM (Red vs Blue)' : (isGun ? 'Gun Game' : 'FFA');
    const kl = net.opts.killLimit > 0 ? `${net.opts.killLimit} Kills` : 'Unlimited Kills';
    const tl = net.opts.timeLimit > 0 ? `${Math.round(net.opts.timeLimit / 60)} Min` : 'No Time Limit';
    const wl = WEP_LABELS[net.opts.wepRule || 'all'] || 'All Weapons';
    $('lanOptSum').textContent = isGun
      ? `${tm}  •  ${ml}  •  6 Tiers (Knife Win)  •  Unlimited Time`
      : `${tm}  •  ${ml}  •  ${kl}  •  ${tl}  •  ${wl}`;
    if (net.isHost) {
      renderMapGrid('lanMapGrid', net.opts.randomMap ? '' : (net.opts.map || G.map), id => {
        G.net.setOpts({ map: id, randomMap: false });
        renderLan();
      });
      if ($('lanMapGrid')) $('lanMapGrid').style.opacity = net.opts.randomMap ? '0.55' : '1';
      if ($('optRandMap')) $('optRandMap').checked = !!net.opts.randomMap;
      if ($('optTeam')) $('optTeam').value = net.opts.teamMode || 'ffa';
      $('optKills').value = String(net.opts.killLimit);
      $('optTime').value = String(net.opts.timeLimit);
      $('optWeps').value = net.opts.wepRule || 'all';
      if (typeof syncLanOptVisibility === 'function') syncLanOptVisibility();
    }
    const isTdm = net.opts.teamMode === 'tdm';
    if (net.isHost) {
      const rows = [...net.roster.values()].map(p => {
        const dc = net.dcs.get(p.id);
        const t = p.team || 'red';
        const col = isTdm ? (t === 'red' ? '#ef4444' : '#3b82f6') : '#' + (p.col || 0x38bdf8).toString(16).padStart(6, '0');
        const isH = p.id === net.id, ready = dc && dc.readyState === 'open';
        const badge = isH ? '<span class="lan-badge host">HOST</span>' : (ready ? `<span class="lan-badge ready">${dc.isRelay ? 'LAN' : 'READY'}</span>` : '<span class="lan-badge wait">WAIT</span>');
        const tBtn = isTdm ? `<button type="button" class="team-pill ${t}" data-tpid="${p.id}" title="Click to switch team">${t.toUpperCase()}</button>` : '';
        return `<div class="lan-peer"><span class="lan-pinfo"><span class="lan-dot" style="background:${col};color:${col}"></span>${esc(p.name)}</span><span style="display:flex;align-items:center;gap:6px">${tBtn}${badge}</span></div>`;
      });
      $('lanPeers').innerHTML = `<div style="color:#94a3b8;font-size:11px;letter-spacing:1px;margin-bottom:4px">PLAYERS (${rows.length}/6)${isTdm ? ' — Click team to swap' : ''}</div>` + rows.join('');
      if (isTdm) {
        $('lanPeers').querySelectorAll('[data-tpid]').forEach(b => {
          b.onclick = e => { e.stopPropagation(); G.net.toggleTeam(b.dataset.tpid); };
        });
      }
    } else {
      const dc = net.dcs.values().next().value;
      const ready = dc && dc.readyState === 'open';
      const myT = net.myTeam || 'red';
      const tTag = isTdm ? `<span class="team-pill ${myT}" style="cursor:default;margin-right:6px">${myT.toUpperCase()}</span>` : '';
      $('lanPeers').innerHTML = ready
        ? `<div class="lan-peer"><span class="lan-pinfo"><span class="lan-dot" style="background:#22c55e;color:#22c55e"></span>Connected to Host</span><span>${tTag}<span class="lan-badge ready">READY</span></span></div>`
        : '<div class="lan-peer"><span class="lan-pinfo"><span class="lan-dot" style="background:#facc15;color:#facc15"></span>Connecting P2P...</span><span class="lan-badge wait">WAIT</span></div>';
    }
  }

  function toggleLan(show) {
    const next = show !== undefined ? show : !lanOpen;
    if (next && !requireCallsign()) return;
    lanOpen = next;
    if (lanOpen) {
      menu.style.display = 'none';
      lanEl.style.display = 'flex';
      $('lanMsg').textContent = '';
      fetch('/api/lan-info').then(r => r.json()).then(d => {
        if (d.urls && d.urls.length) lanBaseUrl = d.urls[0];
        renderLan();
      }).catch(() => { });
      renderLan();
    } else {
      lanEl.style.display = 'none';
      menu.style.display = 'flex';
    }
  }

  $('lanClose').onclick = () => { $('lanOptsModal').style.display = 'none'; toggleLan(false); };
  $('lanHostBtn').onclick = () => { $('lanMsg').textContent = ''; G.net.host(); };
  $('lanOptsBtn').onclick = () => { if (typeof syncLanOptVisibility === 'function') syncLanOptVisibility(); $('lanOptsModal').style.display = 'flex'; };
  $('lanOptsClose').onclick = () => { $('lanOptsModal').style.display = 'none'; renderLan(); };
  if ($('lanCopyBtn')) $('lanCopyBtn').onclick = async e => {
    e.stopPropagation();
    const code = $('lanCodeOut') ? $('lanCodeOut').textContent.trim() : '';
    if (!code) return;
    try { await navigator.clipboard.writeText(code); } catch { }
    $('lanMsg').style.color = '#4ade80';
    $('lanMsg').textContent = `Copied Room Code: ${code}`;
    setTimeout(() => { if ($('lanMsg').textContent.startsWith('Copied')) { $('lanMsg').textContent = ''; $('lanMsg').style.color = '#f87171'; } }, 2000);
  };
  if ($('lanRejoinBtn')) $('lanRejoinBtn').onclick = () => {
    const code = $('lanRejoinBtn').dataset.code;
    if (!code) return;
    $('lanMsg').textContent = '';
    $('lanCodeIn').value = code;
    G.net.join(code);
  };
  $('lanJoinBtn').onclick = () => {
    const c = $('lanCodeIn').value.trim().toUpperCase();
    if (c.length !== 4) { $('lanMsg').textContent = 'Enter 4-character room code'; return; }
    $('lanMsg').textContent = '';
    G.net.join(c);
  };
  $('lanCodeIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('lanJoinBtn').click(); } };

  // Auto-open & join if opened via ?join=CODE invite link
  const joinParam = new URLSearchParams(location.search).get('join');
  if (joinParam && /^[A-Z0-9]{4}$/i.test(joinParam.trim())) {
    const code = joinParam.trim().toUpperCase();
    if (hasCallsign()) {
      toggleLan(true);
      $('lanCodeIn').value = code;
      G.net.join(code);
    } else {
      pendingJoinCode = code;
      $('subStatus').textContent = `Set your Callsign & PIN to join room ${code}.`;
    }
  }
  let savedNonGunKills = '20', savedNonGunTime = '300', savedNonGunWep = 'all';
  function syncLanOptVisibility() {
    const isGun = ($('optTeam') ? $('optTeam').value : 'ffa') === 'gun';
    const show = isGun ? 'none' : '';
    ['optKills', 'optTime', 'optWeps'].forEach(id => {
      const el = $(id), lbl = document.querySelector(`label[for="${id}"]`);
      if (el) el.style.display = show;
      if (lbl) lbl.style.display = show;
    });
    if ($('gunGameInfo')) $('gunGameInfo').style.display = isGun ? 'block' : 'none';
  }
  const pushLanOpts = () => {
    const teamMode = $('optTeam') ? $('optTeam').value : 'ffa';
    const isGun = teamMode === 'gun';
    if (!isGun) {
      if ($('optKills')) savedNonGunKills = $('optKills').value;
      if ($('optTime') && $('optTime').value !== '0') savedNonGunTime = $('optTime').value;
      if ($('optWeps')) savedNonGunWep = $('optWeps').value;
    }
    G.net.setOpts({
      teamMode,
      killLimit: isGun ? 0 : +$('optKills').value,
      timeLimit: isGun ? 0 : +$('optTime').value,
      wepRule: isGun ? 'all' : $('optWeps').value
    });
    syncLanOptVisibility();
  };
  if ($('optTeam')) $('optTeam').onchange = () => {
    const isGun = $('optTeam').value === 'gun';
    if (isGun) {
      if ($('optKills')) savedNonGunKills = $('optKills').value;
      if ($('optTime') && $('optTime').value !== '0') savedNonGunTime = $('optTime').value;
      if ($('optWeps')) savedNonGunWep = $('optWeps').value;
      if ($('optKills')) $('optKills').value = '0';
      if ($('optTime')) $('optTime').value = '0';
      if ($('optWeps')) $('optWeps').value = 'all';
    } else {
      if ($('optKills') && $('optKills').value === '0') $('optKills').value = savedNonGunKills || '20';
      if ($('optTime') && $('optTime').value === '0') $('optTime').value = savedNonGunTime || '300';
      if ($('optWeps')) $('optWeps').value = savedNonGunWep || 'all';
    }
    pushLanOpts();
  };
  $('optKills').onchange = pushLanOpts;
  $('optTime').onchange = pushLanOpts;
  $('optWeps').onchange = pushLanOpts;
  if ($('optRandMap')) $('optRandMap').onchange = () => {
    G.net.setOpts({ randomMap: $('optRandMap').checked });
    renderLan();
  };
  syncLanOptVisibility();
  $('swapPrompt').onclick = () => { if (G.playing && G.nearCrate) G.swapWeapon(G.nearCrate); };
  $('swapPrompt').ontouchstart = e => { e.preventDefault(); e.stopPropagation(); if (G.playing && G.nearCrate) G.swapWeapon(G.nearCrate); };

  let endUnlockT = null;
  $('lanStartBtn').onclick = () => G.net.startMatch();
  $('lanLeaveBtn').onclick = () => { G.net.leave(); renderLan(); };
  $('ffaRematchBtn').onclick = () => { if ($('ffaRematchBtn').disabled) return; $('ffaEnd').style.display = 'none'; G.net.startMatch(); };
  $('ffaLeaveBtn').onclick = () => {
    if ($('ffaLeaveBtn').disabled) return;
    clearTimeout(endUnlockT);
    $('ffaEnd').style.display = 'none';
    G.net.leave();
    G.reset();
    menu.classList.remove('paused', 'gameover');
    $('title').textContent = 'ARENA SHOOTER';
    $('sub').textContent = (G.MAPS[G.map] && G.MAPS[G.map].label) || 'Overgrown Ruins';
    $('playBtn').textContent = '▶ SOLO';
    if ($('multiBtn')) $('multiBtn').style.display = '';
    if ($('quitBtn')) { $('quitBtn').style.display = 'none'; $('quitBtn').textContent = '✕ QUIT TO MENU'; }
    menu.style.display = 'flex';
    G.updateTouchUi();
  };

  G.net.onLobbyUpdate = renderLan;
  G.net.onStatus = msg => { $('lanMsg').textContent = msg; renderLan(); };
  G.net.onMatchStart = (sp, rejoin) => {
    clearTimeout(endUnlockT);
    lanOpen = false; lanEl.style.display = 'none';
    $('ffaEnd').style.display = 'none';
    G.reset(true);
    if (rejoin) G.say('Rejoined active match!', 2);
    if (sp) {
      const tp = G.clampToMap ? G.clampToMap({ x: sp[0], z: sp[1] }, 0.6) : { x: sp[0], z: sp[1] };
      cam.position.set(tp.x, sp[2] || 1.7, tp.z);
    }
    if (!isTouchMode() && !G.net.isHost) {
      $('title').textContent = rejoin ? 'REJOINED MATCH!' : 'MATCH STARTED!';
      $('sub').textContent = 'Click Enter Match to lock mouse and play.';
      $('playBtn').textContent = '▶ ENTER MATCH';
      $('multiBtn').style.display = 'none';
      $('quitBtn').style.display = 'inline-block';
      menu.classList.add('paused');
      menu.style.display = 'flex';
      return;
    }
    startPlay();
  };
  G.net.onRoomClosed = reason => {
    clearTimeout(endUnlockT);
    G.playing = false; G.dead = false; G.ads = false; G.mouse = false; G.tFire = false; G.tCrouch = false;
    if (document.pointerLockElement) document.exitPointerLock();
    G.reset();
    lanOpen = false; shopOpen = false; setOpen = false;
    $('lan').style.display = 'none';
    $('lanOptsModal').style.display = 'none';
    $('ffaEnd').style.display = 'none';
    $('ffaBoard').style.display = 'none';
    $('shop').style.display = 'none';
    $('set').style.display = 'none';
    if ($('soloModal')) $('soloModal').style.display = 'none';
    if ($('invModal')) $('invModal').style.display = 'none';
    if ($('tdmBar')) $('tdmBar').style.display = 'none';
    $('deathCam').style.display = 'none';
    $('title').textContent = 'ARENA SHOOTER';
    $('sub').textContent = (G.MAPS[G.map] && G.MAPS[G.map].label) || 'Overgrown Ruins';
    $('playBtn').textContent = '▶ SOLO';
    $('multiBtn').style.display = '';
    if ($('quitBtn')) $('quitBtn').style.display = 'none';
    menu.classList.remove('paused');
    menu.style.display = 'flex';
    const st = $('subStatus');
    st.textContent = `⚠ ${reason || 'Host left the match — Match ended'}`;
    st.style.cssText = 'background:rgba(239,68,68,0.18);border:1px solid #ef4444;color:#fecaca;padding:6px 10px;border-radius:6px;font-weight:700;margin:6px 0';
    clearTimeout(st._t);
    st._t = setTimeout(() => { st.style.cssText = ''; st.textContent = ''; }, 6000);
    G.updateTouchUi();
  };
  G.net.onMatchEnd = (reason, standings, teamScores) => {
    G.playing = false; G.dead = false; G.mouse = false; G.tFire = false;
    G.gun.visible = true; $('cross').style.display = 'block'; document.body.classList.remove('dead-fx');
    $('ffaBoard').style.display = 'none';
    if ($('tdmBar')) $('tdmBar').style.display = 'none';
    $('deathCam').style.display = 'none';
    if (document.pointerLockElement) document.exitPointerLock();
    const list = standings || [];
    const isTdm = G.net.opts.teamMode === 'tdm';
    const ts = teamScores || G.net.teamScores || { red: 0, blue: 0 };
    let winTeam = '';
    if (isTdm) {
      winTeam = ts.red > ts.blue ? 'red' : (ts.blue > ts.red ? 'blue' : 'draw');
      $('ffaEndTitle').textContent = winTeam === 'draw' ? '🤝 DRAW!' : `🏆 ${winTeam.toUpperCase()} TEAM WINS!`;
      $('ffaEndSub').textContent = `RED ${ts.red}  –  ${ts.blue} BLUE  •  ${reason || 'Match Complete'}`;
    } else {
      const winner = list[0] ? list[0].name : 'Nobody';
      $('ffaEndTitle').textContent = `🏆 ${winner} WINS!`;
      $('ffaEndSub').textContent = reason || 'Match Complete';
    }
    const minDeaths = list.length ? Math.min(...list.map(r => r.deaths)) : 0;
    const medals = ['🥇', '🥈', '🥉'];
    const calcSc = r => Math.max(0, r.kills * 100 - r.deaths * 25);
    const myIdx = list.findIndex(r => r.id === G.net.id);
    const myRow = myIdx >= 0 ? list[myIdx] : null;
    if ($('ffaMyStat')) {
      if (myRow) {
        $('ffaMyStat').textContent = `You placed #${myIdx + 1} • ${calcSc(myRow)} pts • ${myRow.kills}K / ${myRow.deaths}D`;
        $('ffaMyStat').style.display = 'inline-flex';
      } else $('ffaMyStat').style.display = 'none';
    }
    if ($('ffaPodium')) {
      $('ffaPodium').innerHTML = list.slice(0, 3).map((r, i) => {
        const tag = i === 0 ? 'MVP' : (r.deaths === minDeaths ? 'SURVIVOR' : 'CONTENDER');
        return `<div class="pod-card p${i + 1}"><div class="pod-rank">${medals[i]}</div><div class="pod-name">${esc(r.name)}</div><div class="pod-kd">${r.kills}K / ${r.deaths}D • ${calcSc(r)} pts</div><div class="pod-tag">${tag}</div></div>`;
      }).join('');
    }
    $('ffaEndList').innerHTML = `<div class="ffarow head"><span>#</span><span>Player</span><span>K</span><span>D</span><span>Score</span><span>Ping</span></div>` +
      list.map((r, i) => {
        const sc = calcSc(r);
        const me = r.id === G.net.id;
        const tBadge = isTdm ? `<span class="team-pill ${r.team || 'red'}" style="cursor:default;margin-right:4px">${(r.team || 'red')[0].toUpperCase()}</span>` : '';
        return `<div class="ffarow${me ? ' me' : ''}"><span>${i + 1}</span><span>${tBadge}${esc(r.name)}</span><span>${r.kills}</span><span>${r.deaths}</span><span>${sc}</span><span>${r.ping ? r.ping + 'ms' : '-'}</span></div>`;
      }).join('');
    $('ffaRematchBtn').style.display = G.net.isHost ? 'inline-flex' : 'none';
    if ($('ffaWaitBtn')) $('ffaWaitBtn').style.display = G.net.isHost ? 'none' : 'inline-flex';
    $('ffaRematchBtn').disabled = true;
    $('ffaLeaveBtn').disabled = true;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    clearTimeout(endUnlockT);
    endUnlockT = setTimeout(() => {
      $('ffaRematchBtn').disabled = false;
      $('ffaLeaveBtn').disabled = false;
    }, 1500);
    $('ffaEnd').style.display = 'flex';
    const won = isTdm
      ? (winTeam !== 'draw' && (myRow ? myRow.team : G.net.myTeam) === winTeam ? 1 : 0)
      : (list.length > 0 && list[0].id === G.net.id ? 1 : 0);
    if (G.syncProfile) G.syncProfile({ progress: { addGames: 1, addMpKills: myRow ? myRow.kills : 0, addMpWin: won } });
  };

  $('quitBtn').onclick = e => {
    e.stopPropagation();
    G.playing = false; G.dead = false; G.ads = false; G.mouse = false; G.tFire = false;
    if (document.pointerLockElement) document.exitPointerLock();
    if (G.net && G.net.active) G.net.leave();
    G.reset();
    menu.classList.remove('paused', 'gameover');
    $('title').textContent = 'ARENA SHOOTER';
    $('sub').textContent = (G.MAPS[G.map] && G.MAPS[G.map].label) || 'Overgrown Ruins';
    $('playBtn').textContent = '▶ SOLO';
    if ($('multiBtn')) $('multiBtn').style.display = '';
    $('quitBtn').style.display = 'none';
    $('quitBtn').textContent = '✕ QUIT TO MENU';
    menu.style.display = 'flex';
    G.updateTouchUi();
  };

  $('playBtn').onclick = () => {
    const t = $('title').textContent;
    if (G.dead || t === 'PAUSED' || t === 'MATCH STARTED!' || t === 'REJOINED MATCH!') { startPlay(); return; }
    toggleSolo(true);
  };
  document.addEventListener('pointerlockchange', () => {
    if (isTouchMode()) return;
    G.playing = document.pointerLockElement === cv;
    if (G.playing) menu.classList.remove('paused', 'gameover');
    if (shopOpen && G.playing) { shopOpen = false; shopEl.style.display = 'none'; }
    if (setOpen && G.playing) { setOpen = false; setEl.style.display = 'none'; }
    const endOpen = $('ffaEnd').style.display === 'flex';
    menu.style.display = (G.playing || G.soloDeathAnim || shopOpen || setOpen || endOpen) ? 'none' : 'flex';
    G.resumeAudio(G.playing || G.soloDeathAnim);
    if (!G.playing && !G.dead && !shopOpen && !setOpen) {
      menu.classList.remove('gameover');
      menu.classList.add('paused');
      $('title').textContent = 'PAUSED';
      $('sub').textContent = 'Game paused.';
      $('playBtn').textContent = '▶ RESUME';
      $('multiBtn').style.display = 'none';
      $('quitBtn').textContent = '✕ QUIT TO MENU';
      $('quitBtn').style.display = 'inline-flex';
    }
    G.updateTouchUi();
  });

  addEventListener('beforeunload', e => {
    if (G.playing || (G.net && G.net.active)) { e.preventDefault(); e.returnValue = ''; }
  });

  addEventListener('keydown', e => {
    const typing = e.target && (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable);
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyW' && G.playing) { e.preventDefault(); e.stopPropagation(); }
    if (!typing) G.keys[e.code] = true;
    if (!typing && e.code === 'KeyO' && !G.dead) { toggleSet(); return; }
    if (!typing && e.code === 'KeyU' && !G.dead && (G.playing || shopOpen) && !setOpen) { toggleShop(); return; }
    if (e.code === 'Escape' && invOpen) { toggleInv(false); return; }
    if (e.code === 'Escape' && setOpen) { toggleSet(); return; }
    if (e.code === 'Escape' && lbOpen) { toggleLb(false); return; }
    if (e.code === 'Escape' && lanOpen) { toggleLan(false); return; }
    if (e.code === 'Escape' && soloOpen) { toggleSolo(false); return; }
    if (e.code === 'Tab' && G.net.active && G.playing) { e.preventDefault(); $('ffaBoard').style.display = 'block'; return; }
    if (!G.playing) return;
    if (e.code === 'KeyR') G.reload();
    if (e.code === 'KeyF') G.melee();
    if (e.code === 'KeyE' && G.nearCrate) G.swapWeapon(G.nearCrate);
    if (e.code === 'KeyM') { G.musicOn = !G.musicOn; G.say(G.musicOn ? 'Music on' : 'Music off', 1); }
    if (/^Digit[1-7]$/.test(e.code) && !(G.isGunGame && G.isGunGame())) {
      const n = +e.code.slice(5) - 1;
      if (n === G.slots.length) G.selKnife();
      else if (n === G.slots.length + 1 && G.airDropWep >= 5 && G.selAirDrop) G.selAirDrop();
      else if (n < G.slots.length) G.selSlot(n);
    }
    if ((e.code === 'KeyY' || e.code === 'KeyI') && G.triggerInspect) G.triggerInspect();
  });
  addEventListener('keyup', e => {
    G.keys[e.code] = false;
    if (e.code === 'KeyB') G.semiLock = false;
    if (e.code === 'Tab') $('ffaBoard').style.display = 'none';
  });
  addEventListener('wheel', e => {
    if (!G.playing || (G.isGunGame && G.isGunGame())) return;
    const valid = G.slots.map((w, i) => (w >= 0 ? i : -1)).filter(i => i >= 0);
    const order = G.airDropWep >= 5 ? [...valid, 'airdrop', 'knife'] : [...valid, 'knife'];
    const cur = G.knifeOut ? 'knife' : (G.wIdx === G.airDropWep && G.airDropWep >= 5 ? 'airdrop' : G.slotIdx);
    const idx = Math.max(0, order.indexOf(cur));
    const next = order[(idx + (e.deltaY > 0 ? 1 : order.length - 1)) % order.length];
    if (next === 'knife') G.selKnife();
    else if (next === 'airdrop' && G.selAirDrop) G.selAirDrop();
    else G.selSlot(next);
  });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousedown', e => { if (e.button === 0) G.mouse = true; if (e.button === 2 && G.playing) G.ads = true; });
  addEventListener('mouseup', e => { if (e.button === 0) { G.mouse = false; G.semiLock = false; } if (e.button === 2) G.ads = false; });
  addEventListener('mousemove', e => {
    if (!G.playing || document.pointerLockElement !== cv) return;
    if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
    const adsMul = G.ads ? (G.WEPS[G.wIdx].scope ? 0.35 : 0.55) : 1;
    const sens = 0.0022 * cfg.sens * adsMul, inv = cfg.inv ? -1 : 1;
    G.yaw -= e.movementX * sens;
    G.pitch = clamp(G.pitch - e.movementY * sens * inv, -1.5, 1.5);
  });

  // Touch joystick & look
  let joyId = null, lookId = null, lx = 0, ly = 0;
  const joyEl = $('joy'), joyK = $('joyK'), lookEl = $('lookZone');
  function setJoy(t) {
    const r = joyEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const base = (r.width - joyK.offsetWidth) / 2, max = Math.max(24, base);
    let dx = t.clientX - cx, dy = t.clientY - cy, d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    joyK.style.left = (base + dx) + 'px'; joyK.style.top = (base + dy) + 'px';
    G.joyX = dx / max; G.joyY = dy / max;
  }
  joyEl.ontouchstart = e => { e.preventDefault(); if (hudEditing || joyId !== null) return; const t = e.changedTouches[0]; joyId = t.identifier; setJoy(t); };
  joyEl.ontouchmove = e => { e.preventDefault(); if (hudEditing) return; for (const t of e.changedTouches) if (t.identifier === joyId) setJoy(t); };
  const endJoy = e => { for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; G.joyX = G.joyY = 0; joyK.style.left = ''; joyK.style.top = ''; } };
  joyEl.ontouchend = endJoy; joyEl.ontouchcancel = endJoy;

  function applyTouchLook(dx, dy) {
    const adsMul = G.ads ? (G.WEPS[G.wIdx].scope ? 0.35 : 0.55) : 1;
    const stickyMul = G.stickyTarget ? 0.55 : 1;
    const sens = 0.0042 * cfg.sens * adsMul * stickyMul, inv = cfg.inv ? -1 : 1;
    G.yaw -= clamp(dx, -80, 80) * sens;
    G.pitch = clamp(G.pitch - clamp(dy, -80, 80) * sens * inv, -1.5, 1.5);
  }

  lookEl.ontouchstart = e => { e.preventDefault(); if (hudEditing || lookId !== null) return; const t = e.changedTouches[0]; lookId = t.identifier; lx = t.clientX; ly = t.clientY; };
  lookEl.ontouchmove = e => {
    e.preventDefault(); if (!G.playing || hudEditing) return;
    for (const t of e.changedTouches) if (t.identifier === lookId) {
      applyTouchLook(t.clientX - lx, t.clientY - ly);
      lx = t.clientX; ly = t.clientY;
    }
  };
  const endLook = e => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; };
  lookEl.ontouchend = endLook; lookEl.ontouchcancel = endLook;

  let fireId = null, fx = 0, fy = 0;
  $('tFire').ontouchstart = e => {
    if (hudEditing) return; e.preventDefault(); e.stopPropagation();
    const t = e.changedTouches[0];
    fireId = t.identifier; fx = t.clientX; fy = t.clientY;
    G.tFire = true; $('tFire').classList.add('on');
  };
  $('tFire').ontouchmove = e => {
    if (hudEditing || !G.playing) return; e.preventDefault(); e.stopPropagation();
    for (const t of e.changedTouches) if (t.identifier === fireId) {
      applyTouchLook(t.clientX - fx, t.clientY - fy);
      fx = t.clientX; fy = t.clientY;
    }
  };
  const endFire = e => {
    if (hudEditing) return; e.preventDefault();
    for (const t of e.changedTouches) if (t.identifier === fireId) fireId = null;
    if (fireId === null) { G.tFire = false; G.semiLock = false; $('tFire').classList.remove('on'); }
  };
  $('tFire').ontouchend = endFire;
  $('tFire').ontouchcancel = endFire;
  $('tAds').ontouchstart = e => {
    if (hudEditing) return; e.preventDefault(); e.stopPropagation();
    G.ads = cfg.holdAds ? true : !G.ads;
    $('tAds').classList.toggle('on', G.ads);
  };
  const endTouchAds = e => {
    if (hudEditing || !cfg.holdAds) return; e.preventDefault();
    G.ads = false; $('tAds').classList.remove('on');
  };
  $('tAds').ontouchend = endTouchAds;
  $('tAds').ontouchcancel = endTouchAds;
  $('tJump').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); if (G.playing && cam.position.y <= groundAt(cam.position, 0.45, cam.position.y - G.eyeH) + G.eyeH + 0.05) G.vy = 7.4; };
  $('tCrouch').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); G.tCrouch = !G.tCrouch; $('tCrouch').classList.toggle('on', G.tCrouch); };
  $('tRel').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); if (G.playing) G.reload(); };
  $('tPause').onclick = e => { e.stopPropagation(); if (!hudEditing) pausePlay(); };
  $('tBoard').onclick = e => {
    e.stopPropagation();
    if (!hudEditing && G.net && G.net.active) {
      $('ffaBoard').style.display = $('ffaBoard').style.display === 'block' ? 'none' : 'block';
    }
  };
  $('tSet').onclick = e => { e.stopPropagation(); if (!hudEditing) toggleSet(); };
  $('tFull').onclick = toggleFullscreen;
  if ($('tInspect')) $('tInspect').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); if (G.playing && G.triggerInspect) G.triggerInspect(); };
  if ($('menuFullBtn')) $('menuFullBtn').onclick = toggleFullscreen;

  // Customizable Mobile Touch HUD Layout Editor
  const EDIT_IDS = ['joy', 'tFire', 'tAds', 'tJump', 'tCrouch', 'tRel', 'tInspect'];
  let hudLayout = JSON.parse(localStorage.getItem('arena_touch_layout') || '{}');
  let hudEditing = false, selCtrl = null, dragCtrl = null, dragOx = 0, dragOy = 0;

  function applyHudLayout() {
    EDIT_IDS.forEach(id => {
      const el = $(id), d = hudLayout[id];
      if (!d) { el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.transform = el.style.opacity = ''; return; }
      if (d.x != null) { el.style.left = d.x + '%'; el.style.right = 'auto'; }
      if (d.y != null) { el.style.top = d.y + '%'; el.style.bottom = 'auto'; }
      el.style.transform = `scale(${d.scale || 1})`;
      el.style.opacity = d.alpha != null ? d.alpha : '';
    });
  }
  applyHudLayout();

  function selectCtrl(id) {
    selCtrl = id;
    EDIT_IDS.forEach(k => $(k).classList.toggle('ehsel', k === id));
    const d = hudLayout[id] || {};
    $('ehSel').textContent = id.replace(/^t/, '') + ' selected';
    $('ehScale').value = d.scale || 1;
    $('ehAlpha').value = d.alpha != null ? d.alpha : 0.85;
  }

  function setHudEdit(on) {
    hudEditing = on;
    $('hudEdit').style.display = on ? 'block' : 'none';
    $('touch').style.display = on ? 'block' : ((G.playing && isTouchMode()) ? 'block' : 'none');
    $('tTop').style.display = on ? 'none' : 'flex';
    $('lookZone').style.pointerEvents = on ? 'none' : 'auto';
    EDIT_IDS.forEach(id => $(id).classList.toggle('editing', on));
    if (on) {
      setEl.style.display = 'none';
      selectCtrl('tFire');
    } else {
      EDIT_IDS.forEach(id => $(id).classList.remove('ehsel'));
      localStorage.setItem('arena_touch_layout', JSON.stringify(hudLayout));
      setEl.style.display = 'flex';
    }
  }

  EDIT_IDS.forEach(id => {
    const el = $(id);
    el.addEventListener('pointerdown', e => {
      if (!hudEditing) return;
      e.preventDefault(); e.stopPropagation();
      selectCtrl(id);
      dragCtrl = id;
      const r = el.getBoundingClientRect();
      dragOx = e.clientX - r.left; dragOy = e.clientY - r.top;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!hudEditing || dragCtrl !== id) return;
      const r = el.getBoundingClientRect();
      const x = clamp((e.clientX - dragOx) / innerWidth * 100, 0, 100 - r.width / innerWidth * 100);
      const y = clamp((e.clientY - dragOy) / innerHeight * 100, 8, 100 - r.height / innerHeight * 100);
      hudLayout[id] = { ...(hudLayout[id] || {}), x: +x.toFixed(2), y: +y.toFixed(2) };
      applyHudLayout();
    });
    el.addEventListener('pointerup', () => { if (dragCtrl === id) dragCtrl = null; });
  });

  $('ehScale').oninput = () => {
    if (!selCtrl) return;
    hudLayout[selCtrl] = { ...(hudLayout[selCtrl] || {}), scale: +$('ehScale').value };
    applyHudLayout();
  };
  $('ehAlpha').oninput = () => {
    if (!selCtrl) return;
    hudLayout[selCtrl] = { ...(hudLayout[selCtrl] || {}), alpha: +$('ehAlpha').value };
    applyHudLayout();
  };
  $('ehReset').onclick = () => { hudLayout = {}; localStorage.removeItem('arena_touch_layout'); applyHudLayout(); selectCtrl(selCtrl || 'tFire'); if (G.syncProfile) G.syncProfile({ hud_layout: {} }); };
  $('ehDone').onclick = () => { setHudEdit(false); if (G.syncProfile) G.syncProfile({ hud_layout: hudLayout }); };
  $('sEditHud').onclick = () => setHudEdit(true);

  // Throttled Radar (~20 FPS)
  const mini = $('mini'), mc = mini.getContext('2d');
  let radarT = 0;
  let miniBg = null, miniBgMap = '', miniBgCols = -1, miniBgHalf = 48;
  function ensureMiniCache() {
    const half = G.arenaHalf || 48;
    if (miniBg && miniBgMap === G.map && miniBgCols === cols.length && miniBgHalf === half) return;
    miniBgMap = G.map; miniBgCols = cols.length; miniBgHalf = half;
    if (!miniBg) { miniBg = document.createElement('canvas'); miniBg.width = miniBg.height = 512; }
    const bgc = miniBg.getContext('2d'), sc = 512 / (half * 2);
    bgc.clearRect(0, 0, 512, 512);
    bgc.fillStyle = '#3d4a66';
    for (let i = 0; i < cols.length; i++) {
      const q = cols[i];
      bgc.fillRect((q.x0 + half) * sc, (q.z0 + half) * sc, Math.max(1, (q.x1 - q.x0) * sc), Math.max(1, (q.z1 - q.z0) * sc));
    }
  }

  G.radar = dt => {
    if (G.net && G.net.active) {
      if (mini.style.display !== 'none') mini.style.display = 'none';
      return;
    }
    if (mini.style.display !== 'block') mini.style.display = 'block';
    radarT -= dt;
    if (radarT > 0) return;
    radarT = 0.05;
    ensureMiniCache();
    const S = 85, k = S / 32, c = Math.cos(G.yaw), s = Math.sin(G.yaw), pos = cam.position;
    const M = (x, z) => { const dx = x - pos.x, dz = z - pos.z; return [S + (dx * c - dz * s) * k, S + (dx * s + dz * c) * k]; };
    mc.clearRect(0, 0, 170, 170); mc.save(); mc.beginPath(); mc.arc(S, S, S - 2, 0, 7); mc.clip();
    mc.fillStyle = '#061018cc'; mc.fillRect(0, 0, 170, 170);
    mc.save();
    mc.translate(S, S);
    mc.rotate(G.yaw);
    mc.scale(k, k);
    mc.translate(-pos.x, -pos.z);
    mc.drawImage(miniBg, -miniBgHalf, -miniBgHalf, miniBgHalf * 2, miniBgHalf * 2);
    mc.restore();
    for (let i = 0; i < G.PK.length; i++) { const [a, b] = M(G.PK[i].m.position.x, G.PK[i].m.position.z); mc.fillStyle = '#4ade80'; mc.fillRect(a - 2, b - 2, 4, 4); }
    for (let i = 0; i < G.PR.length; i++) { const p = G.PR[i], [a, b] = M(p.m.position.x, p.m.position.z); mc.fillStyle = p.ally ? '#38bdf8' : '#ff0'; mc.fillRect(a - 1, b - 1, 3, 3); }
    for (let i = 0; i < G.E.length; i++) {
      const e = G.E[i], [a, b] = M(e.g.position.x, e.g.position.z);
      mc.fillStyle = e.type === 'boss' ? '#f0f' : e.d.rng ? '#fa0' : '#f33';
      mc.beginPath(); mc.arc(a, b, e.type === 'boss' ? 6 : 3.5, 0, 7); mc.fill();
    }
    if (G.net.active) {
      for (const r of G.net.remotes.values()) {
        if (r.dead) continue;
        const [a, b] = M(r.g.position.x, r.g.position.z);
        mc.fillStyle = '#facc15';
        mc.beginPath(); mc.arc(a, b, 4, 0, 7); mc.fill();
      }
    }
    if (G.airDrop) {
      let [ax, ay] = M(G.airDrop.x, G.airDrop.z);
      const dx = ax - S, dy = ay - S, dist = Math.hypot(dx, dy), maxR = S - 10;
      if (dist > maxR && dist > 0.001) { ax = S + dx / dist * maxR; ay = S + dy / dist * maxR; }
      const pulse = 4.5 + Math.sin(performance.now() * 0.008) * 1.1;
      mc.fillStyle = '#facc15'; mc.strokeStyle = '#0f172a'; mc.lineWidth = 1.5;
      mc.beginPath(); mc.moveTo(ax, ay - pulse); mc.lineTo(ax + pulse, ay); mc.lineTo(ax, ay + pulse); mc.lineTo(ax - pulse, ay); mc.closePath();
      mc.fill(); mc.stroke();
    }
    mc.restore();
    // Subtle outer compass ring & cardinal markers
    mc.strokeStyle = 'rgba(136, 204, 255, 0.85)'; mc.lineWidth = 2; mc.beginPath(); mc.arc(S, S, S - 2, 0, 7); mc.stroke();
    mc.strokeStyle = 'rgba(148, 163, 184, 0.35)'; mc.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - G.yaw;
      const r0 = i % 2 === 0 ? S - 7 : S - 5;
      mc.beginPath(); mc.moveTo(S + Math.cos(a) * r0, S + Math.sin(a) * r0); mc.lineTo(S + Math.cos(a) * (S - 2), S + Math.sin(a) * (S - 2)); mc.stroke();
    }
    const dirs = [['N', s, -c, '#38bdf8'], ['E', c, s, 'rgba(226,232,240,0.75)'], ['S', -s, c, 'rgba(226,232,240,0.75)'], ['W', -c, -s, 'rgba(226,232,240,0.75)']];
    mc.font = 'bold 9.5px system-ui, sans-serif'; mc.textAlign = 'center'; mc.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      const [lbl, dx, dy, col] = dirs[i], px = S + dx * (S - 11), py = S + dy * (S - 11);
      mc.fillStyle = 'rgba(2, 6, 23, 0.78)'; mc.beginPath(); mc.arc(px, py, 6.5, 0, 7); mc.fill();
      mc.fillStyle = col; mc.fillText(lbl, px, py + 0.5);
    }
    mc.fillStyle = '#4f8'; mc.beginPath(); mc.moveTo(S, S - 7); mc.lineTo(S - 5, S + 5); mc.lineTo(S + 5, S + 5); mc.fill();
  };

  const _hud = {};
  G.updateHud = () => {
    const hpPct = (G.hp / G.maxHp * 100).toFixed(1) + '%';
    const hpCol = G.hp > G.maxHp * 0.5 ? '#3c6' : G.hp > G.maxHp * 0.25 ? '#ca3' : '#d33';
    if (_hud.hpPct !== hpPct) { _hud.hpPct = hpPct; $('hp').style.width = hpPct; }
    if (_hud.hpCol !== hpCol) { _hud.hpCol = hpCol; $('hp').style.background = hpCol; }
    const ws = G.wState[G.wIdx];
    const ammoTxt = G.knifeOut ? 'Combat Knife: ∞' : G.reloadT > 0 ? 'Reloading...' : `${G.WEPS[G.wIdx].name}: ${ws.ammo} / ${G.net.active ? '∞' : ws.res}${G.overT > 0 ? '  ⚡OVERDRIVE' : ''}`;
    if (_hud.ammo !== ammoTxt) { _hud.ammo = ammoTxt; $('ammo').textContent = ammoTxt; }
    const relVis = G.reloadT > 0 ? 'block' : 'none';
    if (_hud.relVis !== relVis) { _hud.relVis = relVis; $('relwrap').style.display = relVis; }
    if (G.reloadT > 0) $('relfill').style.width = ((1 - G.reloadT / G.relDur) * 100) + '%';
    const rh = $('relHint');
    if (rh) {
      const cw = G.WEPS && G.WEPS[G.wIdx];
      const showRel = G.playing && !G.dead && !G.knifeOut && G.reloadT <= 0 && cw && !cw.airdropOnly && ws.ammo <= Math.max(1, Math.floor(cw.mag * 0.2)) && (ws.res > 0 || G.net.active);
      const rhDisp = showRel ? 'block' : 'none';
      if (_hud.rhDisp !== rhDisp) {
        _hud.rhDisp = rhDisp;
        rh.style.display = rhDisp;
        if (showRel) rh.textContent = isTouchMode() ? 'RELOAD' : 'RELOAD [R]';
      }
    }
    const ph = $('perfHud');
    if (ph) {
      const isMp = !!(G.net && G.net.active);
      ph.classList.toggle('mp', isMp);
      const fps = G.fps || 60;
      const pingTxt = isMp ? (G.net.isHost ? 'HOST' : `${G.net.myPing || 0}ms`) : '';
      const perfStr = isMp
        ? `ROOM: <b>${G.net.code || '----'}</b> • ${fps} FPS • ${pingTxt}`
        : `${fps} FPS`;
      if (_hud.perf !== perfStr) {
        _hud.perf = perfStr;
        ph.innerHTML = `<div class="perf-pill">${perfStr}</div>`;
      }
    }
    if (G.net.active) {
      if (mini.style.display !== 'none') mini.style.display = 'none';
      const isTdm = G.net.opts.teamMode === 'tdm';
      if ($('tdmBar')) {
        $('tdmBar').style.display = isTdm ? 'flex' : 'none';
        if (isTdm) {
          const ts = G.net.teamScores || { red: 0, blue: 0 };
          $('tdmRed').textContent = ts.red || 0;
          $('tdmBlue').textContent = ts.blue || 0;
        }
      }
      if ($('top')) $('top').classList.toggle('under-tdm', isTdm);
      const kl = G.net.opts.killLimit > 0 ? `/${G.net.opts.killLimit}K` : 'K';
      const touch = isTouchMode();
      const isGun = G.net.opts.teamMode === 'gun';
      const ggName = (G.ggTier || 0) >= 5 ? 'Knife' : (G.WEPS[G.ggTier || 0] ? G.WEPS[G.ggTier || 0].name : 'Pistol');
      const modeTag = isTdm ? `TDM ${(G.net.myTeam || 'red').toUpperCase()}` : (isGun ? `GG ${(G.ggTier || 0) + 1}/6` : 'FFA');
      const wvTxt = isGun
        ? `Tier ${(G.ggTier || 0) + 1}/6 • ${ggName}`
        : (touch ? `${G.myKills || 0}${kl}` : `${modeTag} • ${G.myKills || 0}${kl}`);
      const scTxt = touch ? '' : `${G.net.myPing || 0}ms • <kbd>Tab</kbd>`;
      if (_hud.wave !== wvTxt) { _hud.wave = wvTxt; $('wave').textContent = wvTxt; }
      if (_hud.score !== scTxt) { _hud.score = scTxt; $('score').innerHTML = scTxt; }
      $('score').style.display = scTxt ? 'block' : 'none';
      if ($('shieldBadge')) $('shieldBadge').style.display = (G.spawnProt && !G.dead) ? 'block' : 'none';
      if ($('ffaBoard').style.display === 'block') {
        const myPing = G.net.isHost ? 0 : (G.net.myPing || 0);
        const rows = [{ name: G.authName || localStorage.getItem('arena_name') || 'You', kills: G.myKills || 0, deaths: G.myDeaths || 0, ping: myPing, team: G.net.myTeam || 'red', me: true }];
        for (const r of G.net.remotes.values()) rows.push({ name: r.name, kills: r.kills, deaths: r.deaths, ping: r.ping || 0, team: r.team || 'red' });
        rows.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
        $('ffaBoard').innerHTML = `<div style="font-size:11px;color:#94a3b8;margin-bottom:4px;text-align:center">${modeTag} • Room <b>${G.net.code}</b> • Players ${rows.length}</div>` +
          `<div class="ffarow head"><span>#</span><span>Player</span><span>K</span><span>D</span><span>Score</span><span>Ping</span></div>` +
          rows.map((r, i) => {
            const sc = Math.max(0, r.kills * 100 - r.deaths * 25);
            const pCol = r.ping < 50 ? '#4ade80' : r.ping < 120 ? '#facc15' : '#f87171';
            const pTxt = r.ping ? `<span style="color:${pCol}">${r.ping}ms</span>` : '<span style="color:#94a3b8">Host</span>';
            const tBadge = isTdm ? `<span class="team-pill ${r.team || 'red'}" style="cursor:default;margin-right:4px">${(r.team || 'red')[0].toUpperCase()}</span>` : '';
            return `<div class="ffarow${r.me ? ' me' : ''}"><span>${i + 1}</span><span>${tBadge}${esc(r.name)}</span><span>${r.kills}</span><span>${r.deaths}</span><span>${sc}</span><span>${pTxt}</span></div>`;
          }).join('');
      }
    } else {
      if (mini.style.display !== 'block') mini.style.display = 'block';
      if ($('tdmBar')) $('tdmBar').style.display = 'none';
      if ($('top')) $('top').classList.remove('under-tdm');
      $('score').style.display = 'block';
      if ($('shieldBadge')) $('shieldBadge').style.display = 'none';
      const wvTxt = 'Wave ' + G.wave + '  •  Enemies ' + (G.E.length + G.Q.length);
      const scTxt = 'Score ' + G.score;
      if (_hud.wave !== wvTxt) { _hud.wave = wvTxt; $('wave').textContent = wvTxt; }
      if (_hud.score !== scTxt) { _hud.score = scTxt; $('score').textContent = scTxt; }
    }
    const tEl = $('timer');
    if (G.net.active && G.net.opts.timeLimit > 0) {
      const s = Math.max(0, Math.ceil(G.net.matchT));
      tEl.style.display = 'block';
      tEl.style.color = s <= 30 ? '#ef4444' : '#38bdf8';
      tEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    } else if (!G.net.active && G.mode === 'blitz') {
      const s = Math.max(0, Math.ceil(G.blitzT));
      tEl.style.display = 'block';
      tEl.style.color = '#38bdf8';
      tEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    } else tEl.style.display = 'none';
    const b = G.E.find(e => e.type === 'boss');
    $('boss').style.display = b ? 'block' : 'none';
    if (b) $('bossbar').style.width = Math.max(0, b.hp / b.max * 100) + '%';
  };

  // Embedded PWA Install / Download App
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => { });
  }
  let pwaPrompt = null;
  const pwaBtn = $('pwaBtn');
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches || !!navigator.standalone;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (pwaBtn && isIos && !isStandalone) pwaBtn.style.display = 'flex';
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    pwaPrompt = e;
    if (pwaBtn && !isStandalone) pwaBtn.style.display = 'flex';
  });
  window.addEventListener('appinstalled', () => {
    pwaPrompt = null;
    if (pwaBtn) pwaBtn.style.display = 'none';
    if ($('subStatus')) $('subStatus').textContent = 'App installed! Launch Arena Shooter from your home screen.';
  });
  if (pwaBtn) {
    pwaBtn.onclick = async e => {
      e.stopPropagation();
      if (pwaPrompt) {
        pwaPrompt.prompt();
        const choice = await pwaPrompt.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') pwaBtn.style.display = 'none';
        pwaPrompt = null;
      } else if (isIos) {
        if ($('subStatus')) $('subStatus').textContent = 'Tap Share in Safari, then "Add to Home Screen" to install!';
      }
    };
  }

  // Backdrop click-to-close on modals
  [['shop', 'shopClose'], ['set', 'setClose'], ['invModal', 'invClose'], ['lb', 'lbClose'], ['lan', 'lanClose'], ['lanOptsModal', 'lanOptsClose'], ['soloModal', 'soloClose']].forEach(([mId, cId]) => {
    const mEl = $(mId), cEl = $(cId);
    if (mEl && cEl) mEl.addEventListener('click', e => { if (e.target === mEl) cEl.click(); });
  });

  // Swipe-to-swap weapon bar & ammo area on touchscreens
  function bindSwipeSwap(el) {
    if (!el) return;
    let swId = null, swX = 0, swY = 0;
    el.addEventListener('touchstart', e => {
      if (!G.playing || hudEditing || swId !== null) return;
      const t = e.changedTouches[0];
      swId = t.identifier; swX = t.clientX; swY = t.clientY;
    }, { passive: true });
    el.addEventListener('touchend', e => {
      for (const t of e.changedTouches) {
        if (t.identifier !== swId) continue;
        swId = null;
        if (!G.playing || hudEditing) continue;
        const dx = t.clientX - swX, dy = t.clientY - swY;
        if (Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy) * 1.15 && G.cycleWep) {
          e.preventDefault();
          e.stopPropagation();
          G.cycleWep(dx < 0 ? 1 : -1);
        }
      }
    }, { passive: false });
    el.addEventListener('touchcancel', () => { swId = null; }, { passive: true });
  }
  bindSwipeSwap($('wep'));
  bindSwipeSwap($('stats'));
})();
