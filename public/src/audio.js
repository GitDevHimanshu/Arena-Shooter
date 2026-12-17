(() => {
  const G = window.Game;
  const { R } = G;
  const ROOTS = [55, 65.41, 49, 41.2];

  let ac = null, mas = null, mus = null, nb = null, nextT = 0, mstep = 0;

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
    if (!ac || !G.playing || !G.musicOn || ac.state !== 'running') return;
    const wave = G.wave || 0;
    const sd = 60 / (wave && wave % 5 === 0 ? 132 : 108) / 4;
    if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05;
    while (nextT < ac.currentTime + 0.25) {
      const s = mstep % 16, r = ROOTS[(mstep >> 4) % 4], o = { t: nextT, out: mus };
      if (s % 4 === 0) tone(120, 0.18, { ...o, type: 'sine', v: 0.5, sl: -90 });
      if (s === 4 || s === 12) noise(0.12, { ...o, v: 0.25, f: 1800, hp: 1 });
      if (wave > 1 && s % 2) noise(0.04, { ...o, v: 0.08, f: 7000, hp: 1 });
      if (s % 2 === 0) tone(r * (s % 8 === 6 ? 1.5 : 1), sd * 1.8, { ...o, type: 'sawtooth', v: 0.22, lp: 300 + Math.min(wave, 10) * 60 });
      if (wave >= 3 && s % 2) tone(r * 4 * [1, 1.2, 1.5, 1.2][(s >> 1) & 3], sd, { ...o, v: 0.05, lp: 2000 });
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
    setInterval(sched, 50);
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
    shot() { A(() => { noise(0.12, { v: 0.35, f: 2500 }); tone(150, 0.12, { type: 'sawtooth', v: 0.15, sl: -100 }); }); },
    step(p, v = 0.1) { A(() => noise(0.08, { p, v, f: 350 })); },
    growl(p, t) { A(() => tone(t === 'boss' ? 45 : t === 'tank' ? 60 : R(80, 130), 0.5, { p, type: 'sawtooth', v: 0.12, sl: -20, lp: 400 })); },
    shoot(p) { A(() => { noise(0.1, { p, v: 0.25, f: 3000, hp: 1 }); tone(500, 0.15, { p, v: 0.1, sl: -350 }); }); },
    boom(p) { A(() => noise(0.8, { p, v: 0.8, f: 600 })); },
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
