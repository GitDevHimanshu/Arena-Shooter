(() => {
  const G = window.Game;
  const { $, R, clamp, V, scene, cam, tA, tB } = G;

  // Per-weapon 3D models
  const gun = (G.gun = new THREE.Group());
  const gP = (geo, mat, x, y, z, par, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.x = rx; par.add(m); return m;
  };
  const mDark = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.5 });
  const mSteel = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35 });
  const mWood = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.8 });
  const mCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const mOlive = new THREE.MeshStandardMaterial({ color: 0x3f4d36, roughness: 0.6 });
  const mGold = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  // 0: Assault Rifle
  const mRifle = new THREE.Group();
  gP(new THREE.BoxGeometry(0.07, 0.09, 0.48), mDark, 0, 0, -0.1, mRifle);
  gP(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 8), mSteel, 0, 0.01, -0.42, mRifle, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.05, 0.15, 0.08), mDark, 0, -0.12, -0.1, mRifle, 0.2);
  gP(new THREE.BoxGeometry(0.06, 0.16, 0.08), mWood, 0, -0.11, 0.08, mRifle, -0.2);
  gP(new THREE.BoxGeometry(0.04, 0.04, 0.08), mSteel, 0, 0.065, -0.05, mRifle);
  gP(new THREE.BoxGeometry(0.015, 0.015, 0.01), new THREE.MeshBasicMaterial({ color: 0xff3333 }), 0, 0.07, -0.06, mRifle);

  // 1: Double-Barrel Shotgun
  const mShot = new THREE.Group();
  gP(new THREE.BoxGeometry(0.085, 0.08, 0.34), mWood, 0, -0.02, 0.02, mShot);
  gP(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 8), mSteel, -0.024, 0.025, -0.28, mShot, Math.PI / 2);
  gP(new THREE.CylinderGeometry(0.022, 0.022, 0.46, 8), mSteel, 0.024, 0.025, -0.28, mShot, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.07, 0.05, 0.18), mWood, 0, -0.03, -0.2, mShot);
  gP(new THREE.BoxGeometry(0.07, 0.15, 0.09), mWood, 0, -0.11, 0.14, mShot, -0.35);

  // 2: Railgun
  const mRail = new THREE.Group();
  const mBlue = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.4 });
  gP(new THREE.BoxGeometry(0.08, 0.1, 0.45), mBlue, 0, 0, -0.06, mRail);
  gP(new THREE.BoxGeometry(0.025, 0.03, 0.58), mSteel, -0.032, 0.02, -0.32, mRail);
  gP(new THREE.BoxGeometry(0.025, 0.03, 0.58), mSteel, 0.032, 0.02, -0.32, mRail);
  gP(new THREE.BoxGeometry(0.02, 0.022, 0.54), mCyan, 0, 0.02, -0.3, mRail);
  for (const z of [-0.22, -0.36, -0.5]) gP(new THREE.TorusGeometry(0.042, 0.008, 6, 12), mCyan, 0, 0.02, z, mRail);
  gP(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), mDark, 0, 0.08, -0.05, mRail, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.06, 0.16, 0.08), mDark, 0, -0.12, 0.08, mRail, -0.15);

  // 3: Rocket Launcher
  const mRock = new THREE.Group();
  gP(new THREE.CylinderGeometry(0.075, 0.075, 0.68, 12), mOlive, 0, 0.02, -0.18, mRock, Math.PI / 2);
  gP(new THREE.CylinderGeometry(0.09, 0.075, 0.12, 12), mDark, 0, 0.02, -0.54, mRock, Math.PI / 2);
  gP(new THREE.CylinderGeometry(0.078, 0.078, 0.05, 12), mGold, 0, 0.02, -0.42, mRock, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.04, 0.06, 0.12), mDark, -0.08, 0.05, -0.12, mRock);
  gP(new THREE.BoxGeometry(0.06, 0.16, 0.08), mDark, 0, -0.11, 0.06, mRock);

  const wepModels = (G.wepModels = [mRifle, mShot, mRail, mRock]);
  wepModels.forEach((m, i) => { m.visible = i === 0; gun.add(m); });
  const flash = (G.flash = new THREE.Mesh(new THREE.SphereGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffcc44 })));
  flash.position.z = -0.58; flash.visible = false;
  const muzzle = (G.muzzle = new THREE.PointLight(0xffaa44, 0, 14));
  muzzle.position.z = -0.75;
  gun.add(flash, muzzle);
  gun.position.set(0.25, -0.22, -0.45);
  cam.add(gun);

  const WEPS = (G.WEPS = [
    { name: 'Rifle', mag: 30, res: 120, rate: 0.11, dmg: 25, pellets: 1, spread: 0.008, rel: 1.2, fov: 48, len: 0.5, tr: 0xffee88, kick: 0.02 },
    { name: 'Shotgun', mag: 8, res: 32, rate: 0.65, dmg: 14, pellets: 8, spread: 0.065, rel: 1.5, fov: 58, len: 0.42, tr: 0xffaa44, kick: 0.055 },
    { name: 'Railgun', mag: 5, res: 20, rate: 0.95, dmg: 90, pellets: 1, spread: 0, rel: 1.7, fov: 36, len: 0.72, tr: 0x38bdf8, pierce: true, kick: 0.04 },
    { name: 'Rocket', mag: 4, res: 16, rate: 0.85, dmg: 110, pellets: 1, spread: 0, rel: 1.8, fov: 52, len: 0.56, rocket: true, kick: 0.05 }
  ]);

  // Pooled tracer lines (ring buffer of 28) to avoid per-shot BufferGeometry/Material allocation
  const trPool = [];
  for (let i = 0; i < 28; i++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffee88, transparent: true, opacity: 0 });
    const line = new THREE.Line(geo, mat);
    line.visible = false;
    line.frustumCulled = false;
    scene.add(line);
    trPool.push({ line, geo, mat, t: 0, dur: 0.06 });
  }
  let trCur = 0;

  function spawnTracer(p0, p1, col, dur) {
    const item = trPool[trCur];
    trCur = (trCur + 1) % trPool.length;
    const arr = item.geo.attributes.position.array;
    arr[0] = p0.x; arr[1] = p0.y; arr[2] = p0.z;
    arr[3] = p1.x; arr[4] = p1.y; arr[5] = p1.z;
    item.geo.attributes.position.needsUpdate = true;
    item.mat.color.setHex(col);
    item.mat.opacity = 1;
    item.t = dur;
    item.dur = dur;
    item.line.visible = true;
  }

  // Pooled impact sparks (ring buffer of 48)
  const spPool = [];
  const spGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
  const spMat = new THREE.MeshBasicMaterial({ color: 0xffdd66 });
  for (let i = 0; i < 48; i++) {
    const m = new THREE.Mesh(spGeo, spMat);
    m.visible = false;
    scene.add(m);
    spPool.push({ m, vx: 0, vy: 0, vz: 0, t: 0 });
  }
  let spCur = 0;

  function spawnSparks(pt, count = 5) {
    for (let i = 0; i < count; i++) {
      const s = spPool[spCur];
      spCur = (spCur + 1) % spPool.length;
      s.m.position.copy(pt);
      s.m.scale.setScalar(1);
      s.m.visible = true;
      s.vx = R(-3.5, 3.5); s.vy = R(1.2, 4.8); s.vz = R(-3.5, 3.5);
      s.t = 0.24;
    }
  }

  G.updateTracers = dt => {
    for (let i = 0; i < trPool.length; i++) {
      const item = trPool[i];
      if (!item.line.visible) continue;
      item.t -= dt;
      if (item.t <= 0) item.line.visible = false;
      else item.mat.opacity = item.t / item.dur;
    }
    for (let i = 0; i < spPool.length; i++) {
      const s = spPool[i];
      if (!s.m.visible) continue;
      s.t -= dt;
      if (s.t <= 0) { s.m.visible = false; continue; }
      s.vy -= 18 * dt;
      s.m.position.x += s.vx * dt;
      s.m.position.y += s.vy * dt;
      s.m.position.z += s.vz * dt;
      s.m.scale.setScalar(s.t / 0.24);
    }
  };

  const ray = (G.ray = new THREE.Raycaster());
  const rgeo = new THREE.SphereGeometry(0.22, 10, 8);
  const rm = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  G.renderWepHud = () => {
    $('wep').innerHTML = WEPS.map((w, i) => `<div class="wslot${i === G.wIdx ? ' on' : ''}" data-i="${i}">${i + 1} ${w.name} (${G.wState[i].ammo}/${G.wState[i].res})</div>`).join('');
    $('wep').querySelectorAll('.wslot').forEach(el => {
      const pick = e => { e.stopPropagation(); if (G.playing) G.selWep(+el.dataset.i); };
      el.onclick = pick;
      el.ontouchstart = e => { e.preventDefault(); pick(e); };
    });
  };

  G.selWep = i => {
    if (i < 0 || i >= WEPS.length || i === G.wIdx) return;
    G.wIdx = i; G.reloadT = 0;
    wepModels.forEach((m, idx) => { m.visible = idx === i; });
    flash.position.z = -WEPS[i].len - 0.08;
    G.renderWepHud();
  };

  G.reload = () => {
    const w = WEPS[G.wIdx], ws = G.wState[G.wIdx];
    if (G.reloadT > 0 || ws.ammo === w.mag || ws.res <= 0) return;
    G.relDur = w.rel / G.rateMul;
    G.reloadT = G.relDur;
    G.snd.reload();
  };

  G.shoot = () => {
    const w = WEPS[G.wIdx], ws = G.wState[G.wIdx];
    if (G.overT <= 0) ws.ammo--;
    G.fireT = w.rate / G.rateMul / (G.overT > 0 ? 1.6 : 1);
    G.kick = 1;
    G.pitch = clamp(G.pitch + w.kick * (G.ads ? 0.6 : 1), -1.5, 1.5);
    G.snd.shot(); flash.visible = true; muzzle.intensity = 4;

    if (w.rocket) {
      const dir = V(0, 0, -1).applyEuler(cam.rotation).normalize();
      const m = new THREE.Mesh(rgeo, rm);
      m.position.copy(cam.localToWorld(tA.set(0.2, -0.15, -0.9)));
      scene.add(m);
      G.PR.push({ m, v: dir.multiplyScalar(34), ally: true, dmg: w.dmg * G.dmgMul, t: 0 });
      G.renderWepHud();
      if (ws.ammo <= 0) G.reload();
      return;
    }

    const sp = w.spread * (G.ads ? 0.45 : 1);
    const start = cam.localToWorld(tB.set(G.ads ? 0 : 0.25, -0.2, -0.9));
    for (let p = 0; p < w.pellets; p++) {
      ray.setFromCamera({ x: R(-sp, sp), y: R(-sp, sp) }, cam);
      ray.far = 120;
      const hits = ray.intersectObjects(G.hitTargets), h = hits[0];
      const end = h ? h.point : ray.ray.at(80, tA);
      spawnTracer(start, end, w.tr, w.pierce ? 0.14 : 0.06);

      const toProcess = w.pierce ? hits : (h ? [h] : []);
      for (let k = 0; k < toProcess.length; k++) {
        const hit = toProcess[k], u = hit.object.userData;
        if (u && u.barrel) { spawnSparks(hit.point, 7); G.popBarrel(u.barrel); if (!w.pierce) break; }
        else if (u && u.e) {
          const e = u.e;
          e.hp -= w.dmg * G.dmgMul * u.mult;
          e.hitT = 0.1;
          G.snd.hit(e.g.position, u.head);
          $('cross').style.borderColor = '#f33';
          setTimeout(() => ($('cross').style.borderColor = ''), 90);
          if (e.hp <= 0) G.kill(e, u.head);
        } else {
          spawnSparks(hit.point, w.pellets > 1 ? 2 : 5);
          if (w.pierce) break;
        }
      }
    }
    G.renderWepHud();
    if (ws.ammo <= 0) G.reload();
  };
})();
