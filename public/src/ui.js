(() => {
  const G = window.Game;
  const { $, clamp, cam, ren, sun, cv, cols, groundAt, snd } = G;

  // Settings & persistence
  const DEF_CFG = { touch: 'auto', sens: 1, inv: false, fov: 75, auto: false, gyro: 'off', gyroSens: 1, shad: true, vol: 30 };
  const cfg = (G.cfg = { ...DEF_CFG, ...JSON.parse(localStorage.getItem('arena_cfg') || '{}') });
  const isTouchMode = (G.isTouchMode = () => cfg.touch === 'on' || (cfg.touch === 'auto' && ('ontouchstart' in window || navigator.maxTouchPoints > 0)));

  const menu = $('menu'), shopEl = $('shop'), setEl = $('set');
  G.keys = {};
  G.joyX = 0; G.joyY = 0; G.tFire = false; G.tCrouch = false; G.mouse = false;
  let shopOpen = false, setOpen = false;

  G.updateTouchUi = () => { $('touch').style.display = (G.playing && isTouchMode()) ? 'block' : 'none'; };

  function applyCfg() {
    const touch = isTouchMode();
    ren.setPixelRatio(touch ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 2));
    ren.shadowMap.enabled = cfg.shad;
    sun.castShadow = cfg.shad;
    const sm = touch ? 512 : 1024;
    if (sun.shadow.mapSize.width !== sm) {
      sun.shadow.mapSize.set(sm, sm);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    G.setMusicVol(cfg.vol / 100);
    $('sTouch').value = cfg.touch; $('sSens').value = cfg.sens; $('sSensV').textContent = Number(cfg.sens).toFixed(1);
    $('sInv').checked = cfg.inv; $('sFov').value = cfg.fov; $('sFovV').textContent = cfg.fov;
    $('sAuto').checked = cfg.auto; $('sGyro').value = cfg.gyro; $('sGyroSens').value = cfg.gyroSens;
    $('sGyroSensV').textContent = Number(cfg.gyroSens).toFixed(1);
    $('sShad').checked = cfg.shad; $('sVol').value = cfg.vol; $('sVolV').textContent = cfg.vol;
    localStorage.setItem('arena_cfg', JSON.stringify(cfg));
    G.updateTouchUi();
  }
  applyCfg();

  // Gyroscope aiming (devicemotion rotationRate + iOS permission)
  let gyroBound = false, lastGyroT = 0;
  function onGyroMotion(e) {
    if (!G.playing || hudEditing || !isTouchMode()) return;
    if (cfg.gyro === 'off' || (cfg.gyro === 'ads' && !G.ads)) { lastGyroT = 0; return; }
    const rr = e.rotationRate;
    if (!rr || (rr.alpha == null && rr.beta == null)) return;
    const now = performance.now();
    const dt = lastGyroT ? clamp((now - lastGyroT) / 1000, 0, 0.05) : 0.016;
    lastGyroT = now;

    const ang = screen.orientation ? screen.orientation.angle : (window.orientation || 0);
    let rYaw = rr.beta || 0, rPitch = rr.alpha || 0;
    if (ang === 90) { rYaw = -(rr.alpha || 0); rPitch = rr.beta || 0; }
    else if (ang === -90 || ang === 270) { rYaw = rr.alpha || 0; rPitch = -(rr.beta || 0); }
    else if (ang === 180) { rYaw = -(rr.beta || 0); rPitch = -(rr.alpha || 0); }

    if (Math.abs(rYaw) < 0.4) rYaw = 0;
    if (Math.abs(rPitch) < 0.4) rPitch = 0;
    const k = (Math.PI / 180) * cfg.gyroSens * (G.ads ? 0.65 : 1) * dt;
    const inv = cfg.inv ? -1 : 1;
    G.yaw += rYaw * k;
    G.pitch = clamp(G.pitch + rPitch * k * inv, -1.5, 1.5);
  }

  async function enableGyro() {
    if (gyroBound) return;
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        const res = await DeviceMotionEvent.requestPermission();
        if (res !== 'granted') { cfg.gyro = 'off'; applyCfg(); return; }
      }
      addEventListener('devicemotion', onGyroMotion);
      gyroBound = true;
    } catch {
      cfg.gyro = 'off'; applyCfg();
    }
  }
  if (cfg.gyro !== 'off' && !(typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function')) {
    enableGyro();
  }

  ['sTouch', 'sSens', 'sInv', 'sFov', 'sAuto', 'sGyro', 'sGyroSens', 'sShad', 'sVol'].forEach(id => {
    $(id).oninput = () => {
      cfg.touch = $('sTouch').value; cfg.sens = +$('sSens').value; cfg.inv = $('sInv').checked;
      cfg.fov = +$('sFov').value; cfg.auto = $('sAuto').checked; cfg.gyro = $('sGyro').value;
      cfg.gyroSens = +$('sGyroSens').value; cfg.shad = $('sShad').checked; cfg.vol = +$('sVol').value;
      if (cfg.gyro !== 'off') enableGyro();
      applyCfg();
    };
  });

  function enterFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
      el.requestFullscreen().then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    }
  }

  function startPlay() {
    G.initAudio();
    if (G.dead) G.reset();
    if (isTouchMode()) {
      enterFullscreen();
      if (cfg.gyro !== 'off') enableGyro();
      G.playing = true; menu.style.display = 'none'; G.resumeAudio(true); G.updateTouchUi();
    } else cv.requestPointerLock();
  }

  function pausePlay() {
    G.playing = false; G.ads = false; G.mouse = false; G.tFire = false;
    if (document.pointerLockElement) document.exitPointerLock();
    G.resumeAudio(false);
    if (!G.dead && !shopOpen && !setOpen) {
      $('title').textContent = 'PAUSED';
      $('sub').textContent = 'Game paused.';
      $('playBtn').textContent = '▶ RESUME';
      menu.style.display = 'flex';
    }
    G.updateTouchUi();
  }

  function toggleSet() {
    setOpen = !setOpen;
    if (setOpen) {
      if (shopOpen) { shopOpen = false; shopEl.style.display = 'none'; }
      pausePlay(); menu.style.display = 'none'; setEl.style.display = 'flex';
    } else {
      setEl.style.display = 'none';
      if (!G.dead && $('title').textContent === 'PAUSED') startPlay();
      else menu.style.display = 'flex';
    }
  }
  $('setBtn').onclick = e => { e.stopPropagation(); toggleSet(); };
  $('setClose').onclick = () => toggleSet();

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

  function renderOpts() {
    $('modeSel').innerHTML = Object.entries(G.MODES).map(([k, v]) => `<button class="mopt${G.mode === k ? ' on' : ''}" data-mode="${k}">${v.label}</button>`).join('');
    $('diffSel').innerHTML = Object.entries(G.DIFFS).map(([k, v]) => `<button class="mopt${G.diff === k ? ' on' : ''}" data-diff="${k}">${v.label}</button>`).join('');
    $('modeSel').querySelectorAll('.mopt').forEach(b => {
      b.onclick = e => {
        e.stopPropagation();
        G.mode = b.dataset.mode;
        localStorage.setItem('arena_mode', G.mode);
        G.reset();
        renderOpts();
      };
    });
    $('diffSel').querySelectorAll('.mopt').forEach(b => {
      b.onclick = e => {
        e.stopPropagation();
        G.diff = b.dataset.diff;
        localStorage.setItem('arena_diff', G.diff);
        G.reset();
        renderOpts();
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
    $('lbTabs').innerHTML = Object.entries(G.MODES).map(([k, v]) => `<button class="mopt${lbMode === k ? ' on' : ''}" data-m="${k}">${v.label}</button>`).join('');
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
      entries.map((e, i) => `<div class="lbrow${G.authName && e.name.toLowerCase() === G.authName.toLowerCase() ? ' me' : ''}"><span>${i + 1}</span><span>${esc(e.name)}</span><span>${e.score}</span><span>W${e.wave}</span><span class="lbdiff">${esc(e.diff || 'normal')}</span></div>`).join('');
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
      lbMode = G.mode;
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

  // Lightweight Callsign + 4-Digit PIN Auth
  G.authToken = localStorage.getItem('arena_token') || '';
  G.authName = localStorage.getItem('arena_name') || '';
  G.pendingSubmit = false;

  G.submitScore = async () => {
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
    } catch {
      $('subStatus').textContent = 'Could not reach server to save score.';
    }
  };

  function renderAuth(msg = '') {
    const bar = $('authBar'), warn = $('authWarn');
    if (G.authToken && G.authName) {
      warn.style.display = 'none';
      bar.innerHTML = `<span style="color:#94a3b8;font-size:14px">Callsign: <b style="color:#fff">${esc(G.authName)}</b></span><button id="authOut" class="mbtn" style="padding:6px 12px;font-size:13px">Switch</button>`;
      $('authOut').onclick = e => {
        e.stopPropagation();
        G.authToken = ''; G.authName = '';
        localStorage.removeItem('arena_token');
        renderAuth();
      };
    } else {
      warn.style.display = 'block';
      bar.innerHTML = `<input id="aName" type="text" maxlength="16" placeholder="Callsign" value="${esc(G.authName)}"><input id="aPin" type="password" inputmode="numeric" maxlength="4" placeholder="PIN"><button id="authBtn" class="mbtn" style="padding:8px 14px;font-size:14px">Claim / Login</button><div id="authMsg">${esc(msg)}</div>`;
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
          renderAuth();
          if (G.pendingSubmit && G.score > 0) G.submitScore();
        } catch {
          $('authMsg').textContent = 'Server offline';
        }
      };
    }
  }
  renderAuth();

  $('playBtn').onclick = () => startPlay();
  document.addEventListener('pointerlockchange', () => {
    if (isTouchMode()) return;
    G.playing = document.pointerLockElement === cv;
    if (shopOpen && G.playing) { shopOpen = false; shopEl.style.display = 'none'; }
    if (setOpen && G.playing) { setOpen = false; setEl.style.display = 'none'; }
    menu.style.display = (G.playing || shopOpen || setOpen) ? 'none' : 'flex';
    G.resumeAudio(G.playing);
    if (!G.playing && !G.dead && !shopOpen && !setOpen) {
      $('title').textContent = 'PAUSED';
      $('sub').textContent = 'Game paused.';
      $('playBtn').textContent = '▶ RESUME';
    }
    G.updateTouchUi();
  });

  function doDash() {
    if (G.dashCd > 0) return;
    const f = (G.keys.KeyW ? 1 : 0) - (G.keys.KeyS ? 1 : 0) - G.joyY;
    const s = (G.keys.KeyD ? 1 : 0) - (G.keys.KeyA ? 1 : 0) + G.joyX;
    const df = f || s ? f : 1, ds = f || s ? s : 0, ln = Math.hypot(df, ds) || 1;
    G.dashV.set((-Math.sin(G.yaw) * df + Math.cos(G.yaw) * ds) / ln * 24, 0, (-Math.cos(G.yaw) * df - Math.sin(G.yaw) * ds) / ln * 24);
    G.dashT = 0.14; G.dashCd = 1.8; snd.step(null, 0.25);
  }

  addEventListener('keydown', e => {
    G.keys[e.code] = true;
    if (e.code === 'KeyO' && !G.dead) { toggleSet(); return; }
    if (e.code === 'KeyB' && !G.dead && (G.playing || shopOpen) && !setOpen) { toggleShop(); return; }
    if (e.code === 'Escape' && setOpen) { toggleSet(); return; }
    if (e.code === 'Escape' && lbOpen) { toggleLb(false); return; }
    if (!G.playing) return;
    if (e.code === 'KeyR') G.reload();
    if (e.code === 'KeyM') { G.musicOn = !G.musicOn; G.say(G.musicOn ? 'Music on' : 'Music off', 1); }
    if (e.code === 'Digit1') G.selWep(0);
    if (e.code === 'Digit2') G.selWep(1);
    if (e.code === 'Digit3') G.selWep(2);
    if (e.code === 'Digit4') G.selWep(3);
    if (e.code === 'KeyQ') doDash();
  });
  addEventListener('keyup', e => { G.keys[e.code] = false; });
  addEventListener('wheel', e => { if (G.playing) G.selWep((G.wIdx + (e.deltaY > 0 ? 1 : -1) + G.WEPS.length) % G.WEPS.length); });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousedown', e => { if (e.button === 0) G.mouse = true; if (e.button === 2 && G.playing) G.ads = true; });
  addEventListener('mouseup', e => { if (e.button === 0) G.mouse = false; if (e.button === 2) G.ads = false; });
  addEventListener('mousemove', e => {
    if (!G.playing || document.pointerLockElement !== cv) return;
    if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
    const sens = 0.0022 * cfg.sens * (G.ads ? 0.55 : 1), inv = cfg.inv ? -1 : 1;
    G.yaw -= e.movementX * sens;
    G.pitch = clamp(G.pitch - e.movementY * sens * inv, -1.5, 1.5);
  });

  // Touch joystick & look
  let joyId = null, lookId = null, lx = 0, ly = 0;
  const joyEl = $('joy'), joyK = $('joyK'), lookEl = $('lookZone');
  function setJoy(t) {
    const r = joyEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = 42;
    let dx = t.clientX - cx, dy = t.clientY - cy, d = Math.hypot(dx, dy);
    if (d > max) { dx = dx / d * max; dy = dy / d * max; }
    joyK.style.left = (42 + dx) + 'px'; joyK.style.top = (42 + dy) + 'px';
    G.joyX = dx / max; G.joyY = dy / max;
  }
  joyEl.ontouchstart = e => { e.preventDefault(); if (hudEditing || joyId !== null) return; const t = e.changedTouches[0]; joyId = t.identifier; setJoy(t); };
  joyEl.ontouchmove = e => { e.preventDefault(); if (hudEditing) return; for (const t of e.changedTouches) if (t.identifier === joyId) setJoy(t); };
  const endJoy = e => { for (const t of e.changedTouches) if (t.identifier === joyId) { joyId = null; G.joyX = G.joyY = 0; joyK.style.left = '42px'; joyK.style.top = '42px'; } };
  joyEl.ontouchend = endJoy; joyEl.ontouchcancel = endJoy;

  lookEl.ontouchstart = e => { e.preventDefault(); if (hudEditing || lookId !== null) return; const t = e.changedTouches[0]; lookId = t.identifier; lx = t.clientX; ly = t.clientY; };
  lookEl.ontouchmove = e => {
    e.preventDefault(); if (!G.playing || hudEditing) return;
    for (const t of e.changedTouches) if (t.identifier === lookId) {
      const sens = 0.0042 * cfg.sens * (G.ads ? 0.55 : 1), inv = cfg.inv ? -1 : 1;
      const dx = clamp(t.clientX - lx, -80, 80), dy = clamp(t.clientY - ly, -80, 80);
      G.yaw -= dx * sens;
      G.pitch = clamp(G.pitch - dy * sens * inv, -1.5, 1.5);
      lx = t.clientX; ly = t.clientY;
    }
  };
  const endLook = e => { for (const t of e.changedTouches) if (t.identifier === lookId) lookId = null; };
  lookEl.ontouchend = endLook; lookEl.ontouchcancel = endLook;

  $('tFire').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); G.tFire = true; $('tFire').classList.add('on'); };
  $('tFire').ontouchend = e => { if (hudEditing) return; e.preventDefault(); G.tFire = false; $('tFire').classList.remove('on'); };
  $('tAds').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); G.ads = !G.ads; $('tAds').classList.toggle('on', G.ads); };
  $('tJump').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); if (G.playing && cam.position.y <= groundAt(cam.position, 0.45, cam.position.y - G.eyeH) + G.eyeH + 0.05) G.vy = 7.4; };
  $('tCrouch').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); G.tCrouch = !G.tCrouch; $('tCrouch').classList.toggle('on', G.tCrouch); };
  $('tDash').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); if (G.playing) doDash(); };
  $('tRel').ontouchstart = e => { if (hudEditing) return; e.preventDefault(); e.stopPropagation(); if (G.playing) G.reload(); };
  $('tPause').onclick = e => { e.stopPropagation(); if (!hudEditing) pausePlay(); };
  $('tShop').onclick = e => { e.stopPropagation(); if (!hudEditing) toggleShop(); };
  $('tSet').onclick = e => { e.stopPropagation(); if (!hudEditing) toggleSet(); };
  $('tFull').onclick = e => {
    e.stopPropagation();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else enterFullscreen();
  };

  // Customizable Mobile Touch HUD Layout Editor
  const EDIT_IDS = ['joy', 'tFire', 'tAds', 'tJump', 'tCrouch', 'tDash', 'tRel'];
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
  $('ehReset').onclick = () => { hudLayout = {}; localStorage.removeItem('arena_touch_layout'); applyHudLayout(); selectCtrl(selCtrl || 'tFire'); };
  $('ehDone').onclick = () => setHudEdit(false);
  $('sEditHud').onclick = () => setHudEdit(true);

  // Throttled Radar (~20 FPS)
  const mini = $('mini'), mc = mini.getContext('2d');
  let radarT = 0;
  G.radar = dt => {
    radarT -= dt;
    if (radarT > 0) return;
    radarT = 0.05;
    const S = 85, k = S / 32, c = Math.cos(G.yaw), s = Math.sin(G.yaw), pos = cam.position;
    const M = (x, z) => { const dx = x - pos.x, dz = z - pos.z; return [S + (dx * c - dz * s) * k, S + (dx * s + dz * c) * k]; };
    mc.clearRect(0, 0, 170, 170); mc.save(); mc.beginPath(); mc.arc(S, S, S - 2, 0, 7); mc.clip();
    mc.fillStyle = '#061018cc'; mc.fillRect(0, 0, 170, 170);
    mc.fillStyle = '#3d4a66';
    for (let i = 0; i < cols.length; i++) {
      const q = cols[i];
      mc.beginPath();
      let [a, b] = M(q.x0, q.z0); mc.moveTo(a, b);
      [a, b] = M(q.x1, q.z0); mc.lineTo(a, b);
      [a, b] = M(q.x1, q.z1); mc.lineTo(a, b);
      [a, b] = M(q.x0, q.z1); mc.lineTo(a, b);
      mc.fill();
    }
    for (let i = 0; i < G.PK.length; i++) { const [a, b] = M(G.PK[i].m.position.x, G.PK[i].m.position.z); mc.fillStyle = '#4ade80'; mc.fillRect(a - 2, b - 2, 4, 4); }
    for (let i = 0; i < G.PR.length; i++) { const p = G.PR[i], [a, b] = M(p.m.position.x, p.m.position.z); mc.fillStyle = p.ally ? '#38bdf8' : '#ff0'; mc.fillRect(a - 1, b - 1, 3, 3); }
    for (let i = 0; i < G.E.length; i++) {
      const e = G.E[i], [a, b] = M(e.g.position.x, e.g.position.z);
      mc.fillStyle = e.type === 'boss' ? '#f0f' : e.d.rng ? '#fa0' : '#f33';
      mc.beginPath(); mc.arc(a, b, e.type === 'boss' ? 6 : 3.5, 0, 7); mc.fill();
    }
    mc.restore(); mc.strokeStyle = '#8cf'; mc.lineWidth = 2; mc.beginPath(); mc.arc(S, S, S - 2, 0, 7); mc.stroke();
    mc.fillStyle = '#4f8'; mc.beginPath(); mc.moveTo(S, S - 7); mc.lineTo(S - 5, S + 5); mc.lineTo(S + 5, S + 5); mc.fill();
  };

  G.updateHud = () => {
    $('hp').style.width = (G.hp / G.maxHp * 100) + '%';
    $('hp').style.background = G.hp > G.maxHp * 0.5 ? '#3c6' : G.hp > G.maxHp * 0.25 ? '#ca3' : '#d33';
    const ws = G.wState[G.wIdx];
    $('ammo').textContent = G.reloadT > 0 ? 'Reloading...' : `${G.WEPS[G.wIdx].name}: ${ws.ammo} / ${ws.res}${G.overT > 0 ? '  ⚡OVERDRIVE' : ''}`;
    $('dashfill').style.width = ((1 - G.dashCd / 1.8) * 100) + '%';
    $('relwrap').style.display = G.reloadT > 0 ? 'block' : 'none';
    if (G.reloadT > 0) $('relfill').style.width = ((1 - G.reloadT / G.relDur) * 100) + '%';
    $('wave').textContent = 'Wave ' + G.wave + '  •  Enemies ' + (G.E.length + G.Q.length);
    $('score').textContent = 'Score ' + G.score;
    const tEl = $('timer');
    if (G.mode === 'blitz') {
      const s = Math.max(0, Math.ceil(G.blitzT));
      tEl.style.display = 'block';
      tEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    } else tEl.style.display = 'none';
    const b = G.E.find(e => e.type === 'boss');
    $('boss').style.display = b ? 'block' : 'none';
    if (b) $('bossbar').style.width = Math.max(0, b.hp / b.max * 100) + '%';
  };
})();
