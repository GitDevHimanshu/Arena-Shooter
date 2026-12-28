(() => {
  const G = window.Game;
  const { R } = G;
  const ROOTS = [65.41, 77.78, 58.27, 49.0];

  let ac = null, mas = null, mus = null, amb = null, ambF = null, ambHum = null, ambLfo = null, ambLfoG = null, nb = null, nextT = 0, mstep = 0, curAmb = '';

  function dest(p) {
    if (!p) return mas;
    const n = ac.createPanner();
    n.panningModel = 'HRTF';
    n.distanceModel = 'inverse';
    n.refDistance = 2.5;
    n.rolloffFactor = 1.3;
    if (n.positionX) { n.positionX.value = p.x; n.positionY.value = p.y + 1; n.positionZ.value = p.z; }
    else n.setPosition(p.x, p.y + 1, p.z);
    n.connect(mas);
    return n;
  }

  function tone(f, d, o = {}) {
    const t = o.t || ac.currentTime, s = ac.createOscillator(), g = ac.createGain();
    s.type = o.type || 'square';
    s.frequency.setValueAtTime(f, t);
    if (o.sl) s.frequency.exponentialRampToValueAtTime(Math.max(20, f + o.sl), t + d);
    g.gain.setValueAtTime(o.v || 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    let n = s;
    if (o.lp) { const l = ac.createBiquadFilter(); l.frequency.value = o.lp; s.connect(l); n = l; }
    n.connect(g);
    g.connect(o.out || dest(o.p));
    s.start(t);
    s.stop(t + d);
  }

  function noise(d, o = {}) {
    const t = o.t || ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), l = ac.createBiquadFilter();
    s.buffer = nb;
    l.type = o.hp ? 'highpass' : 'lowpass';
    l.frequency.value = o.f || 1500;
    g.gain.setValueAtTime(o.v || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    s.connect(l);
    l.connect(g);
    g.connect(o.out || dest(o.p));
    s.start(t);
    s.stop(t + d);
  }

  function sched() {
    if (amb) amb.gain.setTargetAtTime(G.playing ? 1 : 0, ac.currentTime, 0.15);
    if (!ac || !G.playing || !G.musicOn || ac.state !== 'running') return;
    if (mus && mus.gain.value <= 0.001) return;
    const wave = G.wave || 0;
    const mapId = G.map || curAmb || 'ruins';
    const boost = ((G.net && G.net.active) || (wave && wave % 5 === 0)) ? 6 : 0;
    const bpm = (mapId === 'shoothouse' ? 124 : mapId === 'cargo' ? 112 : 96) + boost;
    const sd = 60 / bpm / 4;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.25) {
      const s = mstep % 16, bar = (mstep >> 4) % 4, r = ROOTS[bar], o = { t: nextT, out: mus };
      if (mapId === 'shoothouse') {
        // Tactical Industrial CQB groove
        if (s % 4 === 0) tone(112, 0.14, { ...o, type: 'sine', v: 0.46, sl: -82 });
        if (s === 4 || s === 12) noise(0.1, { ...o, v: 0.22, f: 2400, hp: 1 });
        if (s % 2 === 1) noise(0.03, { ...o, v: 0.065, f: 7200, hp: 1 });
        if (s % 2 === 0 || s === 11 || s === 15) {
          tone(r * (s === 11 || s === 15 ? 2 : 1), sd * 1.25, { ...o, type: 'sawtooth', v: 0.16, lp: 460 });
        }
        const ind = [1, 1.189, 1.498, 1.335, 1.782, 1.498, 2, 1.189];
        if (s % 2 === 0) tone(r * 4 * ind[(s >> 1) & 7], sd * 0.9, { ...o, type: 'square', v: 0.038, lp: 1500 });
      } else if (mapId === 'cargo') {
        // Heavy Coastal Dockyard groove
        if (s === 0 || s === 3 || s === 8 || s === 11) tone(96, 0.18, { ...o, type: 'sine', v: 0.5, sl: -68 });
        if (s === 4 || s === 12) noise(0.12, { ...o, v: 0.2, f: 1800, hp: 1 });
        if (s % 2 === 1) noise(0.04, { ...o, v: s % 4 === 3 ? 0.075 : 0.045, f: 5200, hp: 1 });
        if (s % 2 === 0 || s === 14) {
          tone(r * (s === 6 || s === 14 ? 1.5 : 1), sd * 1.5, { ...o, type: 'sawtooth', v: 0.15, lp: 380 });
        }
        const dor = [1, 1.498, 1.189, 1.682, 1.498, 1.122, 2, 1.498];
        if (s === 0 || s === 6 || s === 10 || s === 14) {
          tone(r * 3 * dor[(s >> 1) & 7], sd * 2.2, { ...o, type: 'triangle', v: 0.07, lp: 1900 });
        }
      } else {
        // Overgrown Ruins: Mystical Phrygian / Temple ambience
        if (s === 0 || s === 6 || s === 10) tone(84, 0.22, { ...o, type: 'sine', v: 0.42, sl: -52 });
        if (s === 4 || s === 12) noise(0.09, { ...o, v: 0.12, f: 1400, hp: 1 });
        if (s % 4 === 2) noise(0.06, { ...o, v: 0.05, f: 4200, hp: 1 });
        if (s === 0 || s === 8) tone(r, sd * 6.5, { ...o, type: 'triangle', v: 0.14, lp: 300 });
        const phr = [1, 1.059, 1.335, 1.498, 1.587, 1.888, 1.498, 1.059];
        if (s % 3 === 0 || s === 10) {
          tone(r * 4 * phr[(s + bar) & 7], sd * 2.8, { ...o, type: 'triangle', v: 0.065, lp: 2100 });
        }
      }
      nextT += sd;
      mstep++;
    }
  }

  G.initAudio = () => {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    mas = ac.createGain();
    mas.gain.value = 0.8;
    mas.connect(ac.destination);
    mus = ac.createGain();
    mus.gain.value = (G.cfg ? G.cfg.vol : 0) / 100;
    mus.connect(mas);
    nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const a = nb.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
    // Ambient soundscape bed (waves/wind/industrial hum per map)
    amb = ac.createGain(); amb.gain.value = 0; amb.connect(mas);
    const ambSrc = ac.createBufferSource(); ambSrc.buffer = nb; ambSrc.loop = true;
    ambF = ac.createBiquadFilter(); ambF.type = 'bandpass'; ambF.frequency.value = 360; ambF.Q.value = 2.0;
    const ambN = ac.createGain(); ambN.gain.value = 0.055;
    ambHum = ac.createOscillator(); ambHum.type = 'triangle'; ambHum.frequency.value = 120;
    const ambHG = ac.createGain(); ambHG.gain.value = 0;
    ambLfo = ac.createOscillator(); ambLfo.frequency.value = 0.14;
    ambLfoG = ac.createGain(); ambLfoG.gain.value = 160;
    ambLfo.connect(ambLfoG); ambLfoG.connect(ambF.frequency);
    ambSrc.connect(ambF); ambF.connect(ambN); ambN.connect(amb);
    ambHum.connect(ambHG); ambHG.connect(amb);
    amb._hg = ambHG; amb._ng = ambN;
    ambSrc.start(); ambHum.start(); ambLfo.start();
    G.setAmbientMap(G.map || 'ruins');
    setInterval(sched, 50);
  };

  G.setAmbientMap = mapId => {
    curAmb = mapId || 'ruins';
    if (!ac || !amb) return;
    const t = ac.currentTime;
    if (curAmb === 'cargo') {
      ambF.type = 'lowpass'; ambF.frequency.setTargetAtTime(480, t, 0.2); ambF.Q.setTargetAtTime(0.8, t, 0.2);
      ambLfo.frequency.setTargetAtTime(0.14, t, 0.2); ambLfoG.gain.setTargetAtTime(260, t, 0.2);
      amb._ng.gain.setTargetAtTime(0.065, t, 0.2); amb._hg.gain.setTargetAtTime(0, t, 0.2);
    } else if (curAmb === 'shoothouse') {
      ambF.type = 'lowpass'; ambF.frequency.setTargetAtTime(900, t, 0.2); ambF.Q.setTargetAtTime(0.5, t, 0.2);
      ambLfo.frequency.setTargetAtTime(0.25, t, 0.2); ambLfoG.gain.setTargetAtTime(40, t, 0.2);
      amb._ng.gain.setTargetAtTime(0.022, t, 0.2); amb._hg.gain.setTargetAtTime(0.024, t, 0.2);
    } else {
      ambF.type = 'bandpass'; ambF.frequency.setTargetAtTime(340, t, 0.2); ambF.Q.setTargetAtTime(3.2, t, 0.2);
      ambLfo.frequency.setTargetAtTime(0.11, t, 0.2); ambLfoG.gain.setTargetAtTime(170, t, 0.2);
      amb._ng.gain.setTargetAtTime(0.05, t, 0.2); amb._hg.gain.setTargetAtTime(0, t, 0.2);
    }
  };

  G.setMusicVol = v => { if (mus) mus.gain.value = v; };
  G.resumeAudio = on => { if (ac) on ? ac.resume() : ac.suspend(); };
  G.updateListener = (pos, yaw) => {
    if (!ac) return;
    const L = ac.listener, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (L.positionX) {
      L.positionX.value = pos.x; L.positionY.value = pos.y; L.positionZ.value = pos.z;
      L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else {
      L.setPosition(pos.x, pos.y, pos.z);
      L.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  };

  const A = f => { if (ac && G.playing) f(); };
  G.snd = {
    shot(w = 1) {
      A(() => {
        const t = ac.currentTime;
        if (w === 3) {
          // Heavy Sniper: terrifying anti-materiel crack + sub boom + long echo + bolt cycle
          noise(0.055, { v: 0.48, f: 5400, hp: 1, t });
          tone(135, 0.34, { type: 'sine', v: 0.58, sl: -107, t });
          tone(175, 0.22, { type: 'sawtooth', v: 0.22, sl: -120, lp: 720, t });
          noise(0.68, { v: 0.38, f: 980, t: t + 0.02 });
          tone(760, 0.03, { type: 'triangle', v: 0.08, t: t + 0.30 });
          tone(980, 0.035, { type: 'triangle', v: 0.09, t: t + 0.39 });
        } else if (w === 2) {
          // Shotgun: thunderous chest-rattling blast + deep roar + echo + pump rack
          noise(0.07, { v: 0.5, f: 2800, hp: 1, t });
          tone(105, 0.3, { type: 'sine', v: 0.56, sl: -73, t });
          tone(125, 0.26, { type: 'sawtooth', v: 0.28, sl: -83, lp: 560, t });
          noise(0.48, { v: 0.44, f: 1250, t: t + 0.01 });
          noise(0.04, { v: 0.14, f: 2200, t: t + 0.25 });
          tone(420, 0.035, { type: 'triangle', v: 0.1, sl: 140, t: t + 0.25 });
          tone(610, 0.035, { type: 'triangle', v: 0.1, sl: -120, t: t + 0.32 });
        } else if (w === 4) {
          // Rocket Launcher: heavy cannon thump + ominous ignition roar + jet whoosh
          tone(84, 0.32, { type: 'sine', v: 0.56, sl: -56, t });
          tone(110, 0.36, { type: 'sawtooth', v: 0.24, sl: 140, lp: 640, t: t + 0.03 });
          noise(0.46, { v: 0.46, f: 720, t });
          noise(0.38, { v: 0.24, f: 2100, hp: 1, t: t + 0.06 });
        } else if (w === 5) {
          // Orbital Flare Canister: dark metallic clank + deep ominous flare whoosh (no high crack)
          tone(160, 0.14, { type: 'triangle', v: 0.35, sl: -95, t });
          tone(85, 0.35, { type: 'sawtooth', v: 0.28, sl: -35, lp: 340, t: t + 0.02 });
          noise(0.42, { v: 0.42, f: 820, t: t + 0.02 });
        } else if (w === 0) {
          // Pistol: sharp menacing bark + sub punch + crisp metallic slide snap + tight tail
          noise(0.04, { v: 0.38, f: 5000, hp: 1, t });
          tone(195, 0.12, { type: 'sine', v: 0.36, sl: -140, t });
          tone(250, 0.09, { type: 'sawtooth', v: 0.16, sl: -160, lp: 1100, t });
          noise(0.18, { v: 0.26, f: 1700, t: t + 0.01 });
          tone(1450, 0.02, { type: 'triangle', v: 0.08, sl: -400, t: t + 0.03 });
        } else if (w === 6) {
          // SMG: crisp high-RPM tactical snap + tight punch + short tail
          noise(0.03, { v: 0.34, f: 4600, hp: 1, t });
          tone(220, 0.08, { type: 'sine', v: 0.32, sl: -130, t });
          tone(280, 0.06, { type: 'sawtooth', v: 0.14, sl: -150, lp: 1200, t });
          noise(0.11, { v: 0.2, f: 2200, t: t + 0.008 });
        } else {
          // Assault Rifle: aggressive tactical crack + sub thump + gritty growl + echo tail
          noise(0.045, { v: 0.42, f: 4000, hp: 1, t });
          tone(140, 0.14, { type: 'sine', v: 0.42, sl: -95, t });
          tone(210, 0.12, { type: 'sawtooth', v: 0.2, sl: -125, lp: 920, t });
          noise(0.24, { v: 0.32, f: 1850, t: t + 0.01 });
        }
      });
    },
    step(p, v = 0.1) { A(() => noise(0.08, { p, v, f: 350 })); },
    growl(p, t) { A(() => tone(t === 'boss' ? 45 : t === 'tank' ? 60 : R(80, 130), 0.5, { p, type: 'sawtooth', v: 0.12, sl: -20, lp: 400 })); },
    shoot(p) { A(() => { noise(0.1, { p, v: 0.25, f: 3000, hp: 1 }); tone(500, 0.15, { p, v: 0.1, sl: -350 }); }); },
    dryFire() { A(() => { tone(1350, 0.018, { type: 'triangle', v: 0.14, sl: -450 }); noise(0.015, { v: 0.08, f: 4200, hp: 1 }); }); },
    boltCycle() {
      A(() => {
        const t = ac.currentTime;
        noise(0.045, { v: 0.14, f: 3400, hp: 1, t });
        tone(680, 0.032, { type: 'triangle', v: 0.12, sl: 180, t });
        tone(920, 0.028, { type: 'triangle', v: 0.13, sl: -160, t: t + 0.14 });
        noise(0.035, { v: 0.11, f: 4200, hp: 1, t: t + 0.14 });
      });
    },
    jumpPad() {
      A(() => {
        const t = ac.currentTime;
        tone(95, 0.22, { type: 'sine', v: 0.45, sl: -52, t });
        tone(145, 0.34, { type: 'triangle', v: 0.26, sl: 260, t });
        tone(290, 0.28, { type: 'sine', v: 0.14, sl: 340, t: t + 0.03 });
        noise(0.18, { v: 0.18, f: 1400, t: t + 0.02 });
      });
    },
    boom(p) { A(() => noise(0.8, { p, v: 0.8, f: 600 })); },
    orbitalLock(p) {
      A(() => {
        const t = ac.currentTime;
        // Scary detuned apocalyptic war-horn + deep rising sub-groan
        tone(58, 0.85, { type: 'sawtooth', v: 0.34, sl: 36, lp: 280, t });
        tone(60.5, 0.85, { type: 'sawtooth', v: 0.28, sl: 38, lp: 260, t });
        tone(116, 0.85, { p, type: 'triangle', v: 0.22, sl: 85, lp: 520, t });
        noise(0.85, { p, v: 0.24, f: 380, t });
      });
    },
    orbitalImpact(p) {
      A(() => {
        const t = ac.currentTime;
        // Massive chest-rattling seismic bass slam + long low-pass thunder (zero high sniper crack)
        tone(112, 1.15, { type: 'sine', v: 0.85, sl: -70, t });
        tone(82, 1.05, { type: 'sawtooth', v: 0.52, sl: -46, lp: 320, t });
        tone(56, 1.35, { type: 'triangle', v: 0.48, sl: -24, lp: 240, t: t + 0.04 });
        noise(1.55, { p, v: 0.9, f: 520, t });
        noise(1.2, { v: 0.45, f: 340, t: t + 0.03 });
      });
    },
    woodBreak(p) { A(() => { const t = ac.currentTime; noise(0.18, { p, v: 0.45, f: 1100, t }); tone(160, 0.12, { p, type: 'triangle', v: 0.25, sl: -95, t }); noise(0.14, { p, v: 0.28, f: 2200, t: t + 0.05 }); }); },
    die(p) { A(() => tone(200, 0.5, { p, type: 'sawtooth', v: 0.15, sl: -150, lp: 600 })); },
    hit(p, h) { A(() => tone(h ? 1100 : 450, 0.05, { p, v: 0.1 })); },
    kill(h) { A(() => { tone(h ? 1046 : 784, 0.07, { type: 'triangle', v: 0.22 }); tone(h ? 1568 : 1175, 0.14, { type: 'triangle', v: 0.22, t: ac.currentTime + 0.06 }); }); },
    death() { A(() => { noise(0.28, { v: 0.45, f: 420 }); tone(130, 0.55, { type: 'sawtooth', v: 0.28, sl: -95, lp: 450 }); }); },
    hurt() { A(() => tone(90, 0.25, { type: 'sawtooth', v: 0.2, sl: -40 })); },
    heartbeat(crit = false) {
      A(() => {
        const t = ac.currentTime;
        tone(62, 0.11, { type: 'sine', v: crit ? 0.36 : 0.24, sl: -24, t });
        tone(54, 0.13, { type: 'sine', v: crit ? 0.28 : 0.18, sl: -20, t: t + 0.15 });
      });
    },
    reload(dur = 1.2, w = -1) {
      A(() => {
        const t = ac.currentTime;
        if (w === 0) {
          // Pistol: quick mag drop + crisp mag slap + fast slide snap
          tone(580, 0.03, { v: 0.11, sl: -180, t });
          noise(0.04, { v: 0.1, f: 2600, hp: 1, t: t + 0.02 });
          tone(180, 0.05, { type: 'sine', v: 0.24, sl: -70, t: t + dur * 0.46 });
          noise(0.05, { v: 0.14, f: 1800, t: t + dur * 0.46 });
          tone(920, 0.03, { type: 'triangle', v: 0.13, sl: 220, t: t + dur * 0.78 });
          tone(1280, 0.035, { type: 'triangle', v: 0.14, sl: -280, t: t + dur * 0.84 });
        } else if (w === 1) {
          // Rifle: mag catch clack + solid polymer mag lock + charging handle rack
          tone(410, 0.04, { type: 'triangle', v: 0.13, sl: -140, t });
          noise(0.06, { v: 0.12, f: 1900, t: t + 0.03 });
          tone(145, 0.07, { type: 'sine', v: 0.3, sl: -60, t: t + dur * 0.48 });
          tone(360, 0.035, { v: 0.11, t: t + dur * 0.51 });
          noise(0.06, { v: 0.16, f: 2800, hp: 1, t: t + dur * 0.76 });
          tone(680, 0.04, { type: 'sawtooth', v: 0.12, sl: 180, lp: 1600, t: t + dur * 0.77 });
          tone(860, 0.045, { type: 'triangle', v: 0.15, sl: -200, t: t + dur * 0.85 });
        } else if (w === 2) {
          // Shotgun: 3 sequential shell loads + heavy pump-action rack
          for (const k of [0.2, 0.4, 0.58]) {
            noise(0.04, { v: 0.14, f: 2400, t: t + dur * k });
            tone(260, 0.04, { type: 'triangle', v: 0.15, sl: 90, t: t + dur * k + 0.01 });
          }
          noise(0.055, { v: 0.2, f: 2200, t: t + dur * 0.79 });
          tone(420, 0.04, { type: 'triangle', v: 0.14, sl: 140, t: t + dur * 0.79 });
          tone(620, 0.045, { type: 'triangle', v: 0.16, sl: -150, t: t + dur * 0.88 });
        } else if (w === 3) {
          // Sniper: heavy steel bolt lift + deep box-mag lock + bolt slam
          tone(520, 0.045, { type: 'triangle', v: 0.14, sl: 160, t });
          noise(0.07, { v: 0.13, f: 2100, t: t + 0.04 });
          tone(115, 0.085, { type: 'sine', v: 0.34, sl: -45, t: t + dur * 0.52 });
          tone(310, 0.04, { type: 'triangle', v: 0.13, t: t + dur * 0.55 });
          noise(0.06, { v: 0.18, f: 2600, hp: 1, t: t + dur * 0.79 });
          tone(740, 0.04, { type: 'triangle', v: 0.15, sl: -240, t: t + dur * 0.80 });
          tone(480, 0.05, { type: 'sine', v: 0.2, sl: -160, t: t + dur * 0.88 });
        } else if (w === 4) {
          // Rocket Launcher: breech hiss + hollow warhead slide-in + heavy clamp lock
          noise(0.14, { v: 0.16, f: 1400, hp: 1, t });
          tone(210, 0.07, { type: 'sawtooth', v: 0.12, sl: -90, lp: 700, t: t + 0.03 });
          tone(125, 0.12, { type: 'sine', v: 0.38, sl: -55, t: t + dur * 0.48 });
          noise(0.1, { v: 0.18, f: 900, t: t + dur * 0.48 });
          tone(280, 0.06, { type: 'triangle', v: 0.18, sl: -120, t: t + dur * 0.82 });
          tone(160, 0.07, { type: 'sine', v: 0.26, sl: -70, t: t + dur * 0.85 });
        } else if (w === 6) {
          // SMG: crisp high-RPM tactical snap + tight punch + short tail
          noise(0.03, { v: 0.34, f: 4600, hp: 1, t });
          tone(220, 0.08, { type: 'sine', v: 0.32, sl: -130, t });
          tone(280, 0.06, { type: 'sawtooth', v: 0.14, sl: -150, lp: 1200, t });
          noise(0.11, { v: 0.2, f: 2200, t: t + 0.008 });
        } else {
          // Generic pickup/equip chime
          tone(420, 0.04, { v: 0.09, t });
          tone(660, 0.045, { v: 0.09, t: t + 0.05 });
        }
      });
    }
  };
})();
