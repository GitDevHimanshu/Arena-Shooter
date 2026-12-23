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
    const wave = G.wave || 0;
    const bpm = (G.net && G.net.active) || (wave && wave % 5 === 0) ? 124 : 114;
    const sd = 60 / bpm / 4;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.25) {
      const s = mstep % 16, bar = (mstep >> 4) % 4, r = ROOTS[bar], o = { t: nextT, out: mus };
      // Tight kick + crisp snare + driving hi-hat groove
      if (s === 0 || s === 6 || s === 10) tone(105, 0.16, { ...o, type: 'sine', v: 0.48, sl: -75 });
      if (s === 4 || s === 12) noise(0.11, { ...o, v: 0.2, f: 2100, hp: 1 });
      if (s % 2 === 1) noise(0.035, { ...o, v: s % 4 === 2 ? 0.08 : 0.05, f: 6500, hp: 1 });
      // Rolling octave bassline
      const bassMul = (s === 3 || s === 11 || s === 15) ? 2 : 1;
      if (s % 2 === 0 || s === 11 || s === 15) {
        tone(r * bassMul, sd * 1.4, { ...o, type: 'sawtooth', v: 0.16, lp: 420 });
      }
      // Atmospheric minor-7th synth arp
      const arp = [1, 1.189, 1.498, 1.782, 1.498, 1.189, 2, 1.498];
      if (s % 2 === 0) {
        tone(r * 4 * arp[(s >> 1) & 7], sd * 1.7, { ...o, type: 'triangle', v: 0.065, lp: 2200 });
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
    mus.gain.value = (G.cfg ? G.cfg.vol : 30) / 100;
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
          // Heavy Sniper: supersonic crack + deep sub punch + echoing tail + bolt click
          noise(0.06, { v: 0.42, f: 4500, hp: 1, t });
          tone(145, 0.28, { type: 'sine', v: 0.5, sl: -112, t });
          noise(0.55, { v: 0.36, f: 1150, t });
          tone(760, 0.03, { type: 'triangle', v: 0.08, t: t + 0.28 });
          tone(980, 0.035, { type: 'triangle', v: 0.09, t: t + 0.36 });
        } else if (w === 2) {
          noise(0.24, { v: 0.46, f: 1500, t });
          tone(115, 0.2, { type: 'sawtooth', v: 0.24, sl: -80, t });
        } else if (w === 4) {
          noise(0.32, { v: 0.4, f: 850, t });
          tone(95, 0.25, { type: 'sine', v: 0.38, sl: -55, t });
        } else if (w === 0) {
          noise(0.08, { v: 0.28, f: 3200, t });
          tone(220, 0.08, { type: 'sawtooth', v: 0.13, sl: -140, t });
        } else {
          noise(0.11, { v: 0.35, f: 2500, t });
          tone(160, 0.11, { type: 'sawtooth', v: 0.16, sl: -110, t });
        }
      });
    },
    step(p, v = 0.1) { A(() => noise(0.08, { p, v, f: 350 })); },
    growl(p, t) { A(() => tone(t === 'boss' ? 45 : t === 'tank' ? 60 : R(80, 130), 0.5, { p, type: 'sawtooth', v: 0.12, sl: -20, lp: 400 })); },
    shoot(p) { A(() => { noise(0.1, { p, v: 0.25, f: 3000, hp: 1 }); tone(500, 0.15, { p, v: 0.1, sl: -350 }); }); },
    boom(p) { A(() => noise(0.8, { p, v: 0.8, f: 600 })); },
    woodBreak(p) { A(() => { const t = ac.currentTime; noise(0.18, { p, v: 0.45, f: 1100, t }); tone(160, 0.12, { p, type: 'triangle', v: 0.25, sl: -95, t }); noise(0.14, { p, v: 0.28, f: 2200, t: t + 0.05 }); }); },
    die(p) { A(() => tone(200, 0.5, { p, type: 'sawtooth', v: 0.15, sl: -150, lp: 600 })); },
    hit(p, h) { A(() => tone(h ? 1100 : 450, 0.05, { p, v: 0.1 })); },
    kill(h) { A(() => { tone(h ? 1046 : 784, 0.07, { type: 'triangle', v: 0.22 }); tone(h ? 1568 : 1175, 0.14, { type: 'triangle', v: 0.22, t: ac.currentTime + 0.06 }); }); },
    death() { A(() => { noise(0.28, { v: 0.45, f: 420 }); tone(130, 0.55, { type: 'sawtooth', v: 0.28, sl: -95, lp: 450 }); }); },
    hurt() { A(() => tone(90, 0.25, { type: 'sawtooth', v: 0.2, sl: -40 })); },
    reload(dur = 1.2) {
      A(() => {
        const t = ac.currentTime;
        tone(420, 0.04, { v: 0.09, t });
        noise(0.05, { v: 0.08, f: 1800, t: t + 0.02 });
        tone(190, 0.06, { type: 'triangle', v: 0.14, sl: 110, t: t + dur * 0.55 });
        tone(620, 0.035, { v: 0.09, t: t + dur * 0.80 });
        tone(880, 0.045, { v: 0.1, t: t + dur * 0.86 });
      });
    }
  };
})();
