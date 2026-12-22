(() => {
  const G = window.Game;
  const { R, V, tex, cols, solids } = G;

  const scene = (G.scene = new THREE.Scene());
  scene.fog = new THREE.Fog(0x9bd0f5, 12, 120);
  const cam = (G.cam = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 300));
  cam.rotation.order = 'YXZ';
  scene.add(cam);

  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const ren = (G.ren = new THREE.WebGLRenderer({ antialias: !isTouch }));
  ren.setSize(innerWidth, innerHeight);
  ren.shadowMap.enabled = true;
  ren.shadowMap.type = isTouch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  ren.toneMapping = THREE.ACESFilmicToneMapping;
  ren.toneMappingExposure = 1.06;
  ren.outputEncoding = THREE.sRGBEncoding;
  document.body.prepend(ren.domElement);
  G.cv = ren.domElement;

  addEventListener('resize', () => {
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    ren.setSize(innerWidth, innerHeight);
  });

  // Asset loading progress overlay
  const loadEl = document.getElementById('loadOverlay');
  const loadBar = document.getElementById('loadBar');
  const loadPct = document.getElementById('loadPct');
  const loadTxt = document.getElementById('loadTxt');
  const finishLoad = () => {
    if (!loadEl || loadEl.classList.contains('done')) return;
    if (loadBar) loadBar.style.width = '100%';
    if (loadPct) loadPct.textContent = '100%';
    if (loadTxt) loadTxt.textContent = 'Ready!';
    loadEl.classList.add('done');
    setTimeout(() => { loadEl.style.display = 'none'; }, 380);
  };
  THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => {
    const pct = total > 0 ? Math.min(100, Math.round((loaded / total) * 100)) : 100;
    if (loadBar) loadBar.style.width = pct + '%';
    if (loadPct) loadPct.textContent = pct + '%';
    if (loadTxt) loadTxt.textContent = 'Loading Textures...';
  };
  THREE.DefaultLoadingManager.onLoad = finishLoad;
  THREE.DefaultLoadingManager.onError = () => finishLoad();
  setTimeout(finishLoad, 6000);

  // Realistic generated textures + bump mapping
  const tl = new THREE.TextureLoader();
  const maxAniso = ren.capabilities.getMaxAnisotropy ? Math.min(8, ren.capabilities.getMaxAnisotropy()) : 4;
  function loadTex(url, rep = 1) {
    const t = tl.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rep, rep);
    t.anisotropy = maxAniso;
    return t;
  }

  const mossStone = loadTex('assets/textures/stone.webp', 1);
  const ruinsFloor = loadTex('assets/textures/floor.webp', 22);
  const plankT = (G.woodTex = loadTex('assets/textures/wood.webp', 1));
  const crateT = plankT;
  const brick = mossStone;
  const tile = ruinsFloor;
  G.metalTex = loadTex('assets/textures/metal.webp', 1);

  const skySunset = loadTex('assets/textures/sky_sunset.webp', 1);
  skySunset.encoding = THREE.sRGBEncoding;
  skySunset.mapping = THREE.EquirectangularReflectionMapping;

  // Procedural PBR textures for Tactical Shoot House
  const shFloorTex = tex(256, (g, w) => {
    g.fillStyle = '#334155'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 1600; i++) {
      const v = 42 + ((i * 37) % 28);
      g.fillStyle = `rgb(${v},${v + 8},${v + 18})`;
      g.fillRect((i * 73) % w, (i * 139) % w, 2, 2);
    }
    g.strokeStyle = 'rgba(15,23,42,0.55)'; g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, w - 3, w - 3);
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, w); g.moveTo(0, w / 2); g.lineTo(w, w / 2); g.stroke();
  }, 10);
  const shWallTex = tex(256, (g, w) => {
    g.fillStyle = '#1e293b'; g.fillRect(0, 0, w, w);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = '#0f172a'; g.fillRect(x, 0, 4, w);
      g.fillStyle = '#334155'; g.fillRect(x + 4, 0, 2, w);
      for (let y = 16; y < w; y += 48) {
        g.fillStyle = '#64748b'; g.fillRect(x + 8, y, 3, 3);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, w - 12, w, 12);
  }, 4);
  const hazardTex = tex(128, (g, w) => {
    g.fillStyle = '#eab308'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#0f172a';
    for (let i = -w; i < w * 2; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 16, 0); g.lineTo(i - 16, w); g.lineTo(i - 32, w); g.closePath(); g.fill();
    }
  }, 3);
  const targetTex = tex(128, (g, w) => {
    g.fillStyle = '#d97706'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#f8fafc'; g.fillRect(14, 10, w - 28, w - 16);
    g.fillStyle = '#1e293b';
    g.beginPath(); g.arc(w / 2, 34, 14, 0, Math.PI * 2); g.fill();
    g.fillRect(36, 52, 56, 62);
    g.strokeStyle = '#ef4444'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(w / 2, 76, 16, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(w / 2, 76, 7, 0, Math.PI * 2); g.stroke();
  }, 1);
  const breachTex = tex(128, (g, w) => {
    g.fillStyle = '#92400e'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#78350f';
    for (let y = 0; y < w; y += 16) g.fillRect(0, y, w, 2);
    g.strokeStyle = '#ef4444'; g.lineWidth = 10;
    g.beginPath(); g.moveTo(16, 16); g.lineTo(w - 16, w - 16); g.moveTo(w - 16, 16); g.lineTo(16, w - 16); g.stroke();
    g.fillStyle = '#facc15'; g.fillRect(14, w / 2 - 13, w - 28, 26);
    g.fillStyle = '#0f172a'; g.font = 'bold 18px system-ui,sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('BREACH', w / 2, w / 2 + 1);
  }, 1);
  const indoorEnvTex = tex(256, (g, w) => {
    const gr = g.createLinearGradient(0, 0, 0, w);
    gr.addColorStop(0, '#0f172a'); gr.addColorStop(0.22, '#bae6fd'); gr.addColorStop(0.45, '#1e293b'); gr.addColorStop(1, '#020617');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  indoorEnvTex.mapping = THREE.EquirectangularReflectionMapping;
  skySunset.wrapS = skySunset.wrapT = THREE.ClampToEdgeWrapping;
  const skyGeo = new THREE.SphereGeometry(165, 24, 16);
  const skyMatSunset = new THREE.MeshBasicMaterial({ map: skySunset, side: THREE.BackSide, fog: false });

  const hemi = new THREE.HemisphereLight(0xffffff, 0x8fa3b8, 1.05);
  scene.add(hemi);
  const sun = (G.sun = new THREE.DirectionalLight(0xfff8eb, 0.95));
  sun.position.set(25, 40, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -78; sc.right = sc.top = 78; sc.far = 180;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  G.boomLight = new THREE.PointLight(0xff8833, 0, 28);
  scene.add(G.boomLight);

  // Material cache to minimize GPU state switches
  const matCache = new Map();
  function getMat(t, tint, rough = 0.9, metal = 0) {
    const k = `${t.uuid}_${tint}_${rough}_${metal}`;
    let m = matCache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.04, color: tint, roughness: rough, metalness: metal });
      matCache.set(k, m);
    }
    return m;
  }

  const mapGroup = new THREE.Group();
  scene.add(mapGroup);

  function box(x, z, w, h, d, t, sc_ = 3, tint = 0xffffff, y0 = 0, rough = 0.9, metal = 0) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    const dm = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < 24; i++) uv.setXY(i, uv.getX(i) * dm[i >> 2][0] / sc_, uv.getY(i) * dm[i >> 2][1] / sc_);
    const m = new THREE.Mesh(g, getMat(t, tint, rough, metal));
    m.position.set(x, y0 + h / 2, z);
    m.castShadow = m.receiveShadow = true;
    mapGroup.add(m);
    solids.push(m);
    const col = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, h: y0 + h };
    cols.push(col);
    return { m, col };
  }

  function strip(x, y, z, w, h, d, col) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: col }));
    m.position.set(x, y, z);
    mapGroup.add(m);
    return m;
  }

  const JP = (G.JP = []);
  const destructibles = (G.destructibles = []);
  const jpGeo = new THREE.CylinderGeometry(1.3, 1.5, 0.16, 16);
  const jpMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.8 });

  function addJP(x, z, y = 0, power = 14.5) {
    const m = new THREE.Mesh(jpGeo, jpMat);
    m.position.set(x, y + 0.08, z);
    m.userData.noMerge = true;
    mapGroup.add(m);
    JP.push({ x, y, z, power, m });
  }

  function addBarricade(x, z, w, h, d) {
    const { m, col } = box(x, z, w, h, d, breachTex, Math.max(w, h), 0xffffff, 0, 0.92);
    const bd = { m, col, hp: 60, dead: false };
    m.userData = { destructible: bd, noMerge: true };
    destructibles.push(bd);
  }

  const plankChunks = [];
  const plankGeoA = new THREE.BoxGeometry(0.95, 0.22, 0.12);
  const plankGeoB = new THREE.BoxGeometry(0.65, 0.16, 0.1);

  G.damageBarricade = (bd, dmg, fromNet = false) => {
    if (!bd || bd.dead) return;
    bd.hp -= dmg;
    if (bd.hp > 0) {
      bd.m.rotation.z = R(-0.04, 0.04);
      bd.m.rotation.x = R(-0.03, 0.03);
      return;
    }
    bd.dead = true;
    if (!fromNet && G.net && G.net.active && G.net.sendMapEvt) {
      const bi = destructibles.indexOf(bd);
      if (bi >= 0) G.net.sendMapEvt('brk', bi);
    }
    const c = bd.col, cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
    const bw = Math.max(0.6, c.x1 - c.x0), bh = Math.max(1, c.h), bd_ = Math.max(0.4, c.z1 - c.z0);
    const m1 = getMat(plankT, 0xb45309, 0.92), m2 = getMat(breachTex, 0xffffff, 0.92);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(i % 2 ? plankGeoA : plankGeoB, i % 3 === 0 ? m2 : m1);
      m.position.set(cx + R(-bw * 0.4, bw * 0.4), R(0.3, bh * 0.9), cz + R(-bd_ * 0.4, bd_ * 0.4));
      m.rotation.set(R(0, 3), R(0, 3), R(0, 3));
      m.castShadow = true;
      scene.add(m);
      plankChunks.push({
        m, vx: R(-5.5, 5.5), vy: R(2.2, 6.8), vz: R(-5.5, 5.5),
        rx: R(-9, 9), ry: R(-9, 9), rz: R(-9, 9), t: 0
      });
    }
    if (G.snd && G.snd.woodBreak) G.snd.woodBreak({ x: cx, y: bh * 0.5, z: cz });
    mapGroup.remove(bd.m);
    const si = solids.indexOf(bd.m); if (si >= 0) solids.splice(si, 1);
    const ci = cols.indexOf(bd.col); if (ci >= 0) cols.splice(ci, 1);
    G.rebuildTargets();
  };

  G.MAPS = {
    ruins: { label: 'Overgrown Ruins', desc: '136×136 Temple, arches & towers', hx: 68, hz: 68 },
    shoothouse: { label: 'Tactical Shoot House', desc: '44×64 Indoor 1v1 CQB', hx: 22, hz: 32 }
  };

  function addFloor(w, d, tint, t = tile, rough = 0.9, metal = 0) {
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), getMat(t, tint, rough, metal));
    fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; mapGroup.add(fl);
  }

  function addWalls(hx, hz, tint, t = brick, rough = 0.9) {
    box(0, -hz - 0.5, hx * 2 + 2, 8, 1, t, 3, tint, 0, rough);
    box(0, hz + 0.5, hx * 2 + 2, 8, 1, t, 3, tint, 0, rough);
    box(-hx - 0.5, 0, 1, 8, hz * 2 + 2, t, 3, tint, 0, rough);
    box(hx + 0.5, 0, 1, 8, hz * 2 + 2, t, 3, tint, 0, rough);
  }

  function decoBox(x, y, z, w, h, d, t, sc_ = 2.5, tint = 0xffffff, rough = 0.95) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getMat(t, tint, rough));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    mapGroup.add(m);
    solids.push(m);
    return m;
  }

  function addTree(x, z) {
    // Tapered bark trunk + root stones + multi-layered irregular foliage canopy
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 3.4, 7), getMat(plankT, 0x6b3e1b, 0.95));
    trunk.position.set(x, 1.7, z); trunk.castShadow = trunk.receiveShadow = true;
    mapGroup.add(trunk);
    solids.push(trunk);
    cols.push({ x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5, y0: 0, h: 3.4 });
    const leafMat = getMat(ruinsFloor, 0x3f6212, 0.92);
    const leafMat2 = getMat(ruinsFloor, 0x4d7c0f, 0.92);
    [[0, 4.3, 0, 2.3, leafMat], [-1.1, 3.8, 0.8, 1.5, leafMat2], [1.0, 4.0, -0.7, 1.6, leafMat2]].forEach(([ox, oy, oz, r, mat]) => {
      const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), mat);
      lf.position.set(x + ox, oy, z + oz); lf.castShadow = true; mapGroup.add(lf);
    });
    decoBox(x + 0.6, 0.25, z + 0.4, 0.7, 0.5, 0.6, mossStone, 2, 0x78716c);
  }

  function addBrazier(x, z, y = 0) {
    box(x, z, 1.0, 0.9, 1.0, mossStone, 2, 0x57534e, y, 0.95);
    strip(x, y + 1.05, z, 0.6, 0.35, 0.6, 0xf97316);
    if (!isTouch) {
      const pl = new THREE.PointLight(0xff7b00, 1.2, 24);
      pl.position.set(x, y + 1.8, z);
      mapGroup.add(pl);
    }
  }

  const banners = [];
  function addBanner(x, z, col) {
    const sx = Math.sign(x), sz = Math.sign(z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4.2, 6), getMat(plankT, 0x451a03, 0.9));
    pole.position.set(x - sx * 3.8, 5.3, z - sz * 3.8);
    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 3.0, 0.08),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, emissive: col, emissiveIntensity: 0.18 })
    );
    cloth.position.set(x - sx * 3.8, 5.6, z - sz * 3.8);
    cloth.lookAt(0, 5.6, 0);
    cloth.userData.noMerge = true;
    mapGroup.add(pole, cloth);
    banners.push({ cloth, phase: (x + z) * 0.1 });
  }
  const shootLights = (G.shootLights = []);
  G.hitShootLight = (sl, fromNet = false) => {
    if (!sl) return;
    sl.offT = 6.0;
    sl.mat.color.setHex(0x1e293b);
    if (sl.pl) sl.pl.intensity = 0;
    if (G.snd && G.snd.hit) G.snd.hit(sl.pos, true);
    if (!fromNet && G.net && G.net.active && G.net.sendMapEvt) {
      const idx = shootLights.indexOf(sl);
      if (idx >= 0) G.net.sendMapEvt('lgt', idx);
    }
  };

  G.updateMapCosmetics = (now, dt = 0.016) => {
    for (let i = 0; i < banners.length; i++) {
      const b = banners[i];
      b.cloth.rotation.z = Math.sin(now * 0.0022 + b.phase) * 0.07;
      b.cloth.rotation.x = Math.cos(now * 0.0017 + b.phase) * 0.05;
    }
    for (let i = 0; i < shootLights.length; i++) {
      const sl = shootLights[i];
      if (sl.offT <= 0) continue;
      sl.offT -= dt;
      if (sl.offT <= 0) {
        sl.mat.color.setHex(0xe0f2fe);
        if (sl.pl) sl.pl.intensity = 0.75;
      } else if (sl.offT < 0.85) {
        const on = Math.random() < 0.35;
        sl.mat.color.setHex(on ? 0xe0f2fe : 0x1e293b);
        if (sl.pl) sl.pl.intensity = on ? 0.5 : 0;
      }
    }
    for (let i = plankChunks.length - 1; i >= 0; i--) {
      const k = plankChunks[i], m = k.m;
      k.t += dt;
      k.vy -= 20 * dt;
      m.position.x += k.vx * dt; m.position.y += k.vy * dt; m.position.z += k.vz * dt;
      m.rotation.x += k.rx * dt; m.rotation.y += k.ry * dt; m.rotation.z += k.rz * dt;
      if (m.position.y < 0.08) {
        m.position.y = 0.08;
        k.vy *= -0.35; k.vx *= 0.68; k.vz *= 0.68;
        k.rx *= 0.5; k.ry *= 0.5; k.rz *= 0.5;
      }
      if (k.t > 1.1) m.scale.multiplyScalar(Math.max(0.01, 1 - dt * 3.5));
      if (k.t > 1.65) { scene.remove(m); plankChunks.splice(i, 1); }
    }
  };

  function buildRuins() {
    // 136x136 Golden-Hour Overgrown Ruins with wide >=6m bot-safe lanes
    addFloor(136, 136, 0xd6d3d1, ruinsFloor, 0.95);
    addWalls(68, 68, 0xa8a29e, mossStone, 0.95);
    scene.fog.color.setHex(0xfdba74); scene.fog.near = 32; scene.fog.far = 165;
    hemi.color.setHex(0xfde68a); hemi.groundColor.setHex(0x312e81); hemi.intensity = 0.65;
    sun.position.set(-58, 20, -40);
    sun.color.setHex(0xffa94d); sun.intensity = 1.25;

    // Grand Stepped Center Temple (0.4m steps so both players & bots walk right up!)
    box(0, 0, 24, 0.4, 24, mossStone, 4, 0xa8a29e, 0, 0.95);
    box(0, 0, 17, 0.4, 17, mossStone, 3, 0xb5b0a8, 0.4, 0.95);
    box(0, 0, 10, 0.4, 10, mossStone, 3, 0xc2bcb4, 0.8, 0.95);
    box(0, 0, 4.5, 0.4, 4.5, mossStone, 2, 0xd6d3d1, 1.2, 0.95);
    [[-9, -9], [9, -9], [-9, 9], [9, 9]].forEach(([x, z]) => addBrazier(x, z, 0.4));

    // 4 Corner Watchtowers with wide clearance, architectural trim, crouch parapets, jump pads & banners
    [[-46, -46, 1, 0xef4444], [46, -46, -1, 0xfacc15], [-46, 46, 1, 0x22c55e], [46, 46, -1, 0x38bdf8]].forEach(([x, z, dir, col]) => {
      box(x, z, 9, 3.2, 9, mossStone, 3, 0xb5b0a8, 0, 0.95);
      decoBox(x, 3.1, z, 9.5, 0.3, 9.5, mossStone, 3, 0x78716c);
      decoBox(x, 0.2, z, 9.6, 0.4, 9.6, mossStone, 3, 0x78716c);
      // Waist-high crouch parapets on roof corners
      box(x - dir * 3.8, z, 1.2, 1.0, 5.5, mossStone, 2, 0x9ca3af, 3.2, 0.95);
      addJP(x - Math.sign(x) * 8, z);
      addBanner(x, z, col);
    });

    // 2 Elevated Broken Aqueduct Bridges (y0 = 2.8 so bots & players walk freely underneath)
    [[-34, 0], [34, 0]].forEach(([x]) => {
      box(x, 0, 4.4, 0.45, 36, mossStone, 3, 0x9ca3af, 2.8, 0.95);
      box(x, -16, 2.2, 2.8, 2.2, mossStone, 2, 0x78716c, 0, 0.95);
      box(x, 16, 2.2, 2.8, 2.2, mossStone, 2, 0x78716c, 0, 0.95);
    });

    // Spacious Pillar Colonnades with bases/capitals & Overhead Stone Archways (7-8m wide gaps for bots)
    for (const sz of [-1, 1]) {
      for (const px of [-24, -10, 10, 24]) {
        box(px, sz * 28, 2.2, 4.2, 2.2, mossStone, 2.5, 0xa8a29e, 0, 0.95);
        decoBox(px, 0.22, sz * 28, 2.7, 0.44, 2.7, mossStone, 2, 0x78716c);
        decoBox(px, 4.0, sz * 28, 2.7, 0.4, 2.7, mossStone, 2, 0x78716c);
      }
      box(-17, sz * 28, 16, 0.9, 2.4, mossStone, 3, 0x9ca3af, 4.2, 0.95);
      box(17, sz * 28, 16, 0.9, 2.4, mossStone, 3, 0x9ca3af, 4.2, 0.95);
    }

    // Perimeter rubble & moss rock clusters for natural wall transitions
    [[-64, -36], [64, 36], [-64, 36], [64, -36], [-36, -64], [36, 64]].forEach(([rx, rz]) => {
      decoBox(rx, 0.45, rz, 2.4, 0.9, 2.0, mossStone, 2, 0x6b7280);
      decoBox(rx + 1.4, 0.3, rz - 1.1, 1.5, 0.6, 1.4, ruinsFloor, 2, 0x4d7c0f);
    });

    // Destructible wooden barricades in wide flanking lanes
    [[-24, 0, 2.0, 2.6, 5.5], [24, 0, 2.0, 2.6, 5.5], [0, -28, 6.0, 2.6, 2.0], [0, 28, 6.0, 2.6, 2.0],
    [-46, 0, 5.5, 2.6, 2.0], [46, 0, 5.5, 2.6, 2.0]].forEach(([x, z, w, h, d]) => {
      addBarricade(x, z, w, h, d);
    });

    // Waist-high crouch cover around the center temple approaches
    [[-18, 0, 1.4, 1.15, 6.5], [18, 0, 1.4, 1.15, 6.5], [0, -18, 6.5, 1.15, 1.4], [0, 18, 6.5, 1.15, 1.4]].forEach(([x, z, w, h, d]) => {
      box(x, z, w, h, d, mossStone, 2, 0xb5b0a8, 0, 0.95);
    });

    // Outer flank broken stone walls (breaking long perimeter sightlines, >=6m bot clearance)
    [[-50, -20, 2.2, 2.6, 9], [50, 20, 2.2, 2.6, 9], [-50, 20, 2.2, 2.6, 9], [50, -20, 2.2, 2.6, 9],
    [-20, -48, 9, 2.6, 2.2], [20, 48, 9, 2.6, 2.2], [-20, 48, 9, 2.6, 2.2], [20, -48, 9, 2.6, 2.2]].forEach(([x, z, w, h, d]) => {
      box(x, z, w, h, d, mossStone, 2.5, 0x9ca3af, 0, 0.95);
    });

    // Scattered supply crates & low stone cover in open outer zones (deterministic for LAN sync)
    let rs = 9001;
    const sr = (a, b) => { rs = (rs * 1664525 + 1013904223) >>> 0; return a + (rs / 4294967296) * (b - a); };
    for (let i = 0; i < 18; i++) {
      let x, z;
      for (let k = 0; k < 40; k++) {
        x = sr(-58, 58); z = sr(-58, 58);
        if (Math.hypot(x, z) > 18 && !cols.some(c => x > c.x0 - 5.5 && x < c.x1 + 5.5 && z > c.z0 - 5.5 && z < c.z1 + 5.5)) {
          box(x, z, sr(2.2, 3.8), sr(1.3, 2.5), sr(2.2, 3.8), i % 2 ? crateT : mossStone, 2.5, i % 2 ? 0xd6d3d1 : 0xa8a29e, 0, 0.95);
          break;
        }
      }
    }

    // Stylized Overgrown Trees with overhead canopies
    [[-56, -24], [56, 24], [-56, 24], [56, -24], [-22, -52], [22, 52], [-22, 52], [22, -52]].forEach(([x, z]) => {
      addTree(x, z);
    });
  }

  function buildShootHouse() {
    // 44x64 Indoor CS:GO-style 1v1 CQB Training Range, symmetrical across Z=0
    addFloor(44, 64, 0xcbd5e1, shFloorTex, 0.78, 0.12);
    addWalls(22, 32, 0x94a3b8, shWallTex, 0.65);
    scene.fog.color.setHex(0x0b1220); scene.fog.near = 18; scene.fog.far = 96;
    hemi.color.setHex(0xbae6fd); hemi.groundColor.setHex(0x0f172a); hemi.intensity = 0.9;

    // Industrial ceiling, structural steel roof trusses & suspended light fixtures
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(46, 66), getMat(shWallTex, 0x1e293b, 0.9, 0.3));
    ceil.position.y = 8.0; ceil.rotation.x = Math.PI / 2; mapGroup.add(ceil);
    for (const lz of [-21, -7, 7, 21]) {
      decoBox(0, 7.75, lz, 44, 0.5, 0.45, G.metalTex, 2, 0x0f172a, 0.7);
      decoBox(0, 7.35, lz, 18, 0.18, 0.9, G.metalTex, 2, 0x1e293b, 0.5);
      const lm = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      const lMesh = new THREE.Mesh(new THREE.BoxGeometry(16, 0.12, 0.65), lm);
      lMesh.position.set(0, 7.22, lz);
      lMesh.userData.noMerge = true;
      mapGroup.add(lMesh);
      solids.push(lMesh);
      let pl = null;
      if (!isTouch) {
        pl = new THREE.PointLight(0xe0f2fe, 0.75, 36);
        pl.position.set(0, 6.8, lz); mapGroup.add(pl);
      }
      const sl = { mesh: lMesh, mat: lm, pl, pos: { x: 0, y: 7.2, z: lz }, offT: 0 };
      lMesh.userData.shootLight = sl;
      shootLights.push(sl);
    }
    // Overhead galvanized ventilation ducts & industrial wall piping
    for (const dx of [-13.5, 13.5]) decoBox(dx, 7.4, 0, 1.4, 0.7, 62, G.metalTex, 3, 0x64748b, 0.45);
    const pGeo = new THREE.CylinderGeometry(0.14, 0.14, 62, 8);
    const pYel = getMat(G.metalTex, 0xeab308, 0.45, 0.4), pRed = getMat(G.metalTex, 0xdc2626, 0.45, 0.4);
    for (const cx of [-21.4, 21.4]) {
      const py = new THREE.Mesh(pGeo, pYel); py.rotation.x = Math.PI / 2; py.position.set(cx, 4.6, 0); mapGroup.add(py);
      const pr = new THREE.Mesh(pGeo, pRed); pr.rotation.x = Math.PI / 2; pr.position.set(cx, 5.1, 0); mapGroup.add(pr);
    }
    // Signature Arena Jump Pads in side lanes & swaying quadrant banners
    addJP(-14, 0);
    addJP(14, 0);
    addBanner(-18, -28, 0x38bdf8);
    addBanner(18, -28, 0xf59e0b);
    addBanner(-18, 28, 0xf59e0b);
    addBanner(18, 28, 0x38bdf8);
    // Structural steel wall columns along X = ±21.6
    for (const cz of [-24, -12, 0, 12, 24]) {
      for (const cx of [-21.6, 21.6]) {
        decoBox(cx, 4.0, cz, 0.75, 8.0, 0.75, G.metalTex, 2, 0x334155, 0.6);
      }
    }

    // Glowing cyan (Mid) & amber (Flank) floor lane strips
    strip(0, 0.02, 0, 0.22, 0.02, 52, 0x38bdf8);
    for (const sx of [-14, 14]) strip(sx, 0.02, 0, 0.18, 0.02, 48, 0xf59e0b);

    // Center Overwatch Deck (6x6 at y=1.5) with caution hazard curb, waist-high cover & stepped ramps
    box(0, 0, 6.2, 1.5, 6.2, G.metalTex, 2, 0x64748b, 0, 0.55, 0.45);
    decoBox(0, 1.46, 0, 6.4, 0.14, 6.4, hazardTex, 1, 0xffffff, 0.7);
    const drumMat = getMat(G.metalTex, 0x1d4ed8, 0.45, 0.5);
    for (const [dx, dz] of [[-2.5, -2.5], [2.5, 2.5]]) {
      const dr = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.15, 12), drumMat);
      dr.position.set(dx, 2.08, dz); dr.castShadow = dr.receiveShadow = true; mapGroup.add(dr); solids.push(dr);
    }
    for (const sz of [-1, 1]) {
      // Split front peek wall into left/right cover wings, leaving a 2.3m center opening for stairs
      box(-1.95, sz * 2.8, 1.6, 1.05, 0.55, G.metalTex, 2, 0x38bdf8, 1.5, 0.45, 0.5);
      box(1.95, sz * 2.8, 1.6, 1.05, 0.55, G.metalTex, 2, 0x38bdf8, 1.5, 0.45, 0.5);
      for (let st = 0; st < 6; st++) {
        box(0, sz * (6.3 - st * 0.6), 2.8, 0.25 * (st + 1), 0.6, G.metalTex, 2, st % 2 ? 0x475569 : 0x334155, 0, 0.65, 0.25);
      }
    }

    // Symmetrical angled CQB doorway walls, plywood crouch cover & target silhouettes
    const tgtMat = getMat(targetTex, 0xffffff, 0.85, 0);
    const addSign = (text, bg, fg, x, y, z, w, h, rx = 0, ry = 0) => {
      const st = tex(256, (g, sz) => {
        g.fillStyle = bg; g.fillRect(0, 0, sz, sz);
        g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(10, 10, sz - 20, sz - 20);
        g.fillStyle = fg; g.font = 'bold 44px system-ui,sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, sz / 2, sz / 2);
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: st, transparent: true }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); mapGroup.add(m);
    };

    // Side Catwalk Balconies (x = ±19.2, y = 1.5) with 6-step end stairs & inner crouch railings
    for (const sx of [-1, 1]) {
      box(sx * 19.2, 0, 4.6, 0.35, 20, G.metalTex, 2, 0x475569, 1.15, 0.6, 0.35);
      box(sx * 17.05, 0, 0.28, 0.95, 19.6, G.metalTex, 2, 0xf59e0b, 1.5, 0.5, 0.4);
      for (const sz of [-1, 1]) {
        for (let st = 0; st < 6; st++) {
          box(sx * 19.2, sz * (13.3 - st * 0.6), 3.6, 0.25 * (st + 1), 0.6, G.metalTex, 2, st % 2 ? 0x475569 : 0x334155, 0, 0.65, 0.25);
        }
      }
    }

    for (const sz of [-1, 1]) {
      // Facility wall signs & floor lane stencils
      addSign('SHOOT HOUSE // 01', '#0f172a', '#38bdf8', 0, 5.2, sz * 31.8, 9, 2.2, 0, sz > 0 ? Math.PI : 0);
      addSign('LANE A', 'rgba(15,23,42,0.75)', '#f59e0b', -14, 0.03, sz * 18.5, 3.2, 1.4, -Math.PI / 2, sz > 0 ? 0 : Math.PI);
      addSign('MID', 'rgba(15,23,42,0.75)', '#38bdf8', 0, 0.03, sz * 14.5, 2.6, 1.4, -Math.PI / 2, sz > 0 ? 0 : Math.PI);
      addSign('LANE B', 'rgba(15,23,42,0.75)', '#f59e0b', 14, 0.03, sz * 18.5, 3.2, 1.4, -Math.PI / 2, sz > 0 ? 0 : Math.PI);

      // Inner lane divider walls creating Mid vs Side Halls (with wide 4.2m doorways)
      box(-7.5, sz * 11, 5.2, 3.4, 0.75, shWallTex, 2, 0x94a3b8, 0, 0.65);
      box(7.5, sz * 11, 5.2, 3.4, 0.75, shWallTex, 2, 0x94a3b8, 0, 0.65);
      // Side room doorway partitions & breachable wooden barricades
      box(-14.2, sz * 5.5, 4.6, 3.4, 0.75, plankT, 2, 0xb45309, 0, 0.9);
      box(14.2, sz * 5.5, 4.6, 3.4, 0.75, plankT, 2, 0xb45309, 0, 0.9);
      addBarricade(-10.2, sz * 5.5, 3.4, 2.5, 0.65);
      addBarricade(10.2, sz * 5.5, 3.4, 2.5, 0.65);

      // Mounted tactical shooting-range target boards
      for (const tx of [-14.2, 14.2]) {
        const tb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.12), tgtMat);
        tb.position.set(tx, 1.7, sz * 6.0); tb.castShadow = true; mapGroup.add(tb); solids.push(tb);
      }

      // Waist-high tactical crouch walls in outer corridors
      box(-13.8, sz * 16, 4.2, 1.18, 0.85, plankT, 2, 0xd97706, 0, 0.85);
      box(13.8, sz * 16, 4.2, 1.18, 0.85, plankT, 2, 0xd97706, 0, 0.85);

      // Spawn peek crates & mid-catwalk tactical cover
      box(-5.2, sz * 21.5, 2.6, 1.45, 2.2, G.metalTex, 2, 0x64748b, 0, 0.5, 0.4);
      box(5.2, sz * 21.5, 2.6, 1.45, 2.2, G.metalTex, 2, 0x64748b, 0, 0.5, 0.4);
      box(0, sz * 19.5, 2.8, 1.15, 1.1, hazardTex, 1.5, 0xffffff, 0, 0.75);
      addSign(sz > 0 ? 'SPAWN 01' : 'SPAWN 02', 'rgba(15,23,42,0.8)', '#e2e8f0', 0, 0.03, sz * 26, 4.4, 1.6, -Math.PI / 2, sz > 0 ? 0 : Math.PI);
    }
    for (const sx of [-19.2, 19.2]) box(sx, 0, 1.6, 1.05, 1.4, G.metalTex, 2, 0x475569, 1.5, 0.5, 0.4);
  }

  // Explosive barrels
  const BR = (G.BR = []);
  const bGeo = new THREE.CylinderGeometry(0.42, 0.42, 1.25, 12);
  const bRing = new THREE.CylinderGeometry(0.43, 0.43, 0.22, 12);
  const bMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
  const bBand = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

  G.spawnBarrels = () => {
    for (const b of BR) {
      scene.remove(b.g);
      const si = solids.indexOf(b.m); if (si >= 0) solids.splice(si, 1);
      const ci = cols.indexOf(b.c); if (ci >= 0) cols.splice(ci, 1);
    }
    BR.length = 0;
    const count = G.map === 'shoothouse' ? 4 : 8;
    let bs = G.map === 'shoothouse' ? 1337 : 4242;
    const br = (a, b) => { bs = (bs * 1664525 + 1013904223) >>> 0; return a + (bs / 4294967296) * (b - a); };
    for (let i = 0; i < count; i++) {
      let x = 0, z = 0;
      for (let k = 0; k < 35; k++) {
        x = br(-(G.halfX || 48) + 6, (G.halfX || 48) - 6);
        z = br(-(G.halfZ || 48) + 6, (G.halfZ || 48) - 6);
        const blocked = cols.some(c => c.h > 0.1 && x > c.x0 - 1 && x < c.x1 + 1 && z > c.z0 - 1 && z < c.z1 + 1);
        if (!blocked && Math.hypot(x, z) > 8) break;
      }
      const g = new THREE.Group(), m = new THREE.Mesh(bGeo, bMat), r = new THREE.Mesh(bRing, bBand);
      m.position.y = 0.625; r.position.y = 0.65; m.castShadow = m.receiveShadow = true;
      g.add(m, r); g.position.set(x, 0, z); scene.add(g);
      const c = { x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45, h: 1.25 };
      const b = { g, m, c, x, z, dead: false };
      m.userData = { barrel: b };
      solids.push(m); cols.push(c); BR.push(b);
    }
    G.rebuildTargets();
  };

  G.popBarrel = (b, fromNet = false) => {
    if (!b || b.dead) return;
    b.dead = true;
    if (!fromNet && G.net && G.net.active && G.net.sendMapEvt) {
      const bi = BR.indexOf(b);
      if (bi >= 0) G.net.sendMapEvt('brl', bi);
    }
    scene.remove(b.g);
    const si = solids.indexOf(b.m); if (si >= 0) solids.splice(si, 1);
    const ci = cols.indexOf(b.c); if (ci >= 0) cols.splice(ci, 1);
    G.rebuildTargets();
    G.boom(G.tC.set(b.x, 0.8, b.z), fromNet ? 0 : 45, 7, !fromNet, !fromNet);
  };

  // Distinct 3D Pickups + cached floating labels
  const PK = (G.PK = []);
  const pkLabelCache = new Map();
  function getPkLabel(text, col) {
    const k = text + col;
    if (!pkLabelCache.has(k)) {
      const t = tex(256, (g, w) => {
        g.fillStyle = 'rgba(15,23,42,0.82)';
        g.fillRect(18, 92, w - 36, 56);
        g.strokeStyle = col; g.lineWidth = 4;
        g.strokeRect(18, 92, w - 36, 56);
        g.fillStyle = '#fff'; g.font = 'bold 30px system-ui, sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, w / 2, 120);
      });
      pkLabelCache.set(k, new THREE.SpriteMaterial({ map: t, transparent: true }));
    }
    const sp = new THREE.Sprite(pkLabelCache.get(k));
    sp.scale.set(1.6, 1.6, 1);
    sp.position.y = 0.72;
    return sp;
  }

  const pkMats = {
    white: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
    red: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
    slate: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
    cyan: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.6 }),
    mag: new THREE.MeshBasicMaterial({ color: 0xd946ef }),
    gold: new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.4 })
  };

  const cShadTex = tex(64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.48)');
    gr.addColorStop(0.6, 'rgba(0,0,0,0.2)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });
  const cShadGeo = new THREE.PlaneGeometry(1, 1);
  const cShadMat = new THREE.MeshBasicMaterial({ map: cShadTex, transparent: true, depthWrite: false });
  G.makeContactShadow = (radius = 0.65) => {
    const m = new THREE.Mesh(cShadGeo, cShadMat);
    m.rotation.x = -Math.PI / 2;
    m.scale.set(radius * 2, radius * 2, 1);
    return m;
  };

  G.buildPlayerRig = ({ col = 0x38bdf8, visor = 0x38bdf8, gear = 'standard' } = {}) => {
    const g = new THREE.Group(), body = new THREE.Group();
    g.add(body);
    const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.48, metalness: 0.18 });
    const mh = new THREE.MeshStandardMaterial({ color: 0xd9a98a, roughness: 0.68 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x151922, roughness: 0.55 });
    const armor = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.35 });
    const eye = new THREE.MeshBasicMaterial({ color: visor });
    const trim = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.35 });
    const P = (geo, mat, x, y, z, par) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z); o.castShadow = true; par.add(o); return o;
    };
    const torso = P(new THREE.CylinderGeometry(0.36, 0.3, 1.04, 10), m, 0, 1.25, 0, body);
    P(new THREE.BoxGeometry(0.68, 0.56, 0.46), armor, 0, 0.16, 0.01, torso);
    P(new THREE.BoxGeometry(0.18, 0.18, 0.06), eye, 0, 0.2, 0.25, torso);
    P(new THREE.CylinderGeometry(0.34, 0.35, 0.14, 10), dark, 0, -0.42, 0, torso);
    if (gear === 'heavy') {
      // Wraith: swept aero-thruster jump-pack wings + glowing thruster nozzles
      P(new THREE.BoxGeometry(0.34, 0.52, 0.18), armor, 0, 0.18, -0.28, torso);
      for (const sx of [-1, 1]) {
        const wing = P(new THREE.BoxGeometry(0.54, 0.14, 0.18), trim, sx * 0.38, 0.32, -0.34, torso);
        wing.rotation.z = sx * 0.38; wing.rotation.y = -sx * 0.22;
        P(new THREE.CylinderGeometry(0.06, 0.08, 0.16, 8), eye, sx * 0.16, -0.06, -0.36, torso);
      }
    } else if (gear === 'recon') {
      // Phantom: flowing tactical cape + crossed back blades + high collar
      const cape = P(new THREE.BoxGeometry(0.78, 1.28, 0.06), dark, 0, -0.14, -0.34, torso);
      cape.rotation.x = 0.14;
      P(new THREE.BoxGeometry(0.78, 0.08, 0.07), trim, 0, -0.74, -0.42, torso).rotation.x = 0.14;
      for (const sx of [-1, 1]) {
        const blade = P(new THREE.BoxGeometry(0.06, 0.85, 0.03), trim, sx * 0.08, 0.32, -0.27, torso);
        blade.rotation.z = sx * 0.55;
      }
    } else if (gear === 'visor') {
      // Cyber-Ops: glowing spine reactor & angled shoulder wing-fins
      P(new THREE.BoxGeometry(0.16, 0.68, 0.14), dark, 0, 0.12, -0.27, torso);
      P(new THREE.BoxGeometry(0.08, 0.54, 0.06), eye, 0, 0.12, -0.34, torso);
      for (const sx of [-1, 1]) {
        const fin = P(new THREE.BoxGeometry(0.08, 0.42, 0.28), trim, sx * 0.48, 0.42, -0.06, torso);
        fin.rotation.z = -sx * 0.45;
      }
    }
    const head = P(new THREE.SphereGeometry(0.26, 12, 10), mh, 0, 2.08, 0, body);
    if (gear === 'recon') {
      // Pointed stealth hood + glowing X-mask
      P(new THREE.ConeGeometry(0.33, 0.52, 8), dark, 0, 0.16, -0.02, head);
      P(new THREE.BoxGeometry(0.3, 0.14, 0.14), armor, 0, -0.04, 0.2, head);
      P(new THREE.BoxGeometry(0.24, 0.06, 0.06), eye, 0, 0.04, 0.26, head);
    } else if (gear === 'heavy') {
      // Wraith: sleek swept Spec-Ops helmet + dual glowing cheek vents + split crest
      P(new THREE.SphereGeometry(0.29, 12, 10), dark, 0, 0.06, -0.02, head);
      P(new THREE.BoxGeometry(0.1, 0.14, 0.42), trim, 0, 0.24, -0.04, head);
      for (const sx of [-1, 1]) P(new THREE.BoxGeometry(0.12, 0.06, 0.14), eye, sx * 0.1, 0.03, 0.25, head);
    } else if (gear === 'visor') {
      // Mecha-helmet with twin antenna horns + wide wrap-around visor
      P(new THREE.BoxGeometry(0.48, 0.42, 0.48), armor, 0, 0.04, 0, head);
      P(new THREE.BoxGeometry(0.5, 0.12, 0.26), eye, 0, 0.04, 0.16, head);
      for (const sx of [-1, 1]) P(new THREE.BoxGeometry(0.06, 0.28, 0.14), trim, sx * 0.24, 0.26, -0.04, head);
    } else {
      P(new THREE.SphereGeometry(0.29, 12, 10), armor, 0, 0.06, -0.02, head);
      P(new THREE.BoxGeometry(0.38, 0.05, 0.32), trim, 0, 0.18, -0.02, head);
      P(new THREE.BoxGeometry(0.34, 0.08, 0.12), eye, 0, 0.03, 0.24, head);
    }
    const limb = (w, l, x, y, boot) => {
      const piv = new THREE.Group(); piv.position.set(x, y, 0); body.add(piv);
      P(new THREE.SphereGeometry(w * 0.54, 10, 8), dark, 0, 0, 0, piv);
      const mesh = P(new THREE.CylinderGeometry(w * 0.52, w * 0.42, l, 10), m, 0, -l / 2, 0, piv);
      if (boot) {
        P(new THREE.BoxGeometry(w + 0.04, 0.22, w + 0.1), dark, 0, -l / 2 + 0.11, 0.02, mesh);
        P(new THREE.SphereGeometry(w * 0.48, 8, 6), armor, 0, 0.04, 0.04, mesh);
      } else {
        P(new THREE.CylinderGeometry(w * 0.56, w * 0.56, 0.08, 10), trim, 0, -l * 0.25, 0, mesh);
      }
      return { piv, mesh };
    };
    const legL = limb(0.27, 0.72, -0.2, 0.72, true), legR = limb(0.27, 0.72, 0.2, 0.72, true);
    const armL = limb(0.21, 0.74, -0.48, 1.7, false), armR = limb(0.21, 0.74, 0.48, 1.7, false);
    const wMatWood = getMat(plankT, 0xb45309, 0.78);
    const wMatSteel = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.65 });
    const wMatBlue = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.45 });
    const wMatOlive = new THREE.MeshStandardMaterial({ color: 0x3f4d36, roughness: 0.6 });
    const wMatGold = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const mkW = () => { const wg = new THREE.Group(); wg.position.set(0, -0.58, 0.16); armR.mesh.add(wg); return wg; };
    const w0 = mkW(); P(new THREE.BoxGeometry(0.08, 0.09, 0.26), dark, 0, 0.02, 0.04, w0); P(new THREE.BoxGeometry(0.07, 0.12, 0.08), dark, 0, -0.06, -0.03, w0);
    const w1 = mkW(); P(new THREE.BoxGeometry(0.09, 0.11, 0.56), dark, 0, 0, 0.12, w1); P(new THREE.BoxGeometry(0.05, 0.05, 0.34), trim, 0, 0.07, 0.08, w1); P(new THREE.BoxGeometry(0.06, 0.16, 0.08), dark, 0, -0.1, 0.12, w1);
    const w2 = mkW(); P(new THREE.BoxGeometry(0.1, 0.1, 0.32), wMatWood, 0, -0.02, -0.02, w2); P(new THREE.CylinderGeometry(0.028, 0.028, 0.48, 8), wMatSteel, -0.03, 0.03, 0.26, w2).rotation.x = Math.PI / 2; P(new THREE.CylinderGeometry(0.028, 0.028, 0.48, 8), wMatSteel, 0.03, 0.03, 0.26, w2).rotation.x = Math.PI / 2;
    const w3 = mkW(); P(new THREE.BoxGeometry(0.09, 0.11, 0.52), wMatBlue, 0, 0, 0.08, w3); P(new THREE.CylinderGeometry(0.022, 0.025, 0.58, 8), wMatSteel, 0, 0.02, 0.46, w3).rotation.x = Math.PI / 2; P(new THREE.CylinderGeometry(0.035, 0.035, 0.26, 8), eye, 0, 0.11, 0.12, w3).rotation.x = Math.PI / 2;
    const w4 = mkW(); P(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 10), wMatOlive, 0, 0.04, 0.1, w4).rotation.x = Math.PI / 2; P(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 10), wMatGold, 0, 0.04, 0.36, w4).rotation.x = Math.PI / 2;
    const w5 = mkW(); P(new THREE.BoxGeometry(0.04, 0.1, 0.05), dark, 0, 0, 0, w5); P(new THREE.BoxGeometry(0.02, 0.04, 0.24), wMatSteel, 0, 0.02, 0.14, w5);
    const wepModels = [w0, w1, w2, w3, w4, w5];
    const setWep = idx => { wepModels.forEach((w, i) => { w.visible = i === (idx ?? 1); }); };
    setWep(1);
    return { g, body, torso, head, legL, legR, armL, armR, setWep, parts: [torso, head, legL.mesh, legR.mesh, armL.mesh, armR.mesh] };
  };

  function makePickupMesh(d) {
    const g = new THREE.Group();
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.x = rx; g.add(m); return m;
    };
    let lbl = 'ITEM', col = '#fff';
    if (d.type === 'hp') {
      add(new THREE.BoxGeometry(0.68, 0.42, 0.5), pkMats.white);
      add(new THREE.BoxGeometry(0.32, 0.45, 0.12), pkMats.red);
      add(new THREE.BoxGeometry(0.12, 0.45, 0.32), pkMats.red);
      lbl = '+25 HP'; col = '#22c55e';
    } else if (d.type === 'ammo' || d.type === 'skillAmmo') {
      add(new THREE.BoxGeometry(0.56, 0.42, 0.36), pkMats.slate);
      add(new THREE.BoxGeometry(0.58, 0.1, 0.38), pkMats.cyan, 0, 0.08, 0);
      for (const sx of [-0.14, 0, 0.14]) add(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 6), pkMats.brass, sx, 0.28, 0);
      lbl = 'AMMO'; col = '#38bdf8';
    } else if (d.type === 'over') {
      add(new THREE.OctahedronGeometry(0.34, 0), pkMats.mag);
      add(new THREE.TorusGeometry(0.45, 0.04, 6, 16), pkMats.cyan, 0, 0, 0, Math.PI / 2);
      lbl = 'OVERDRIVE'; col = '#d946ef';
    } else if (d.type === 'wep') {
      add(new THREE.BoxGeometry(0.76, 0.16, 0.38), pkMats.slate, 0, -0.14, 0);
      add(new THREE.BoxGeometry(0.78, 0.04, 0.4), pkMats.gold, 0, -0.05, 0);
      // Stylized gun silhouette on top of the weapon case
      add(new THREE.BoxGeometry(0.56, 0.14, 0.1), pkMats.gold, 0, 0.12, 0);
      add(new THREE.BoxGeometry(0.1, 0.18, 0.09), pkMats.slate, -0.16, 0.02, 0);
      const wn = (G.WEPS && G.WEPS[d.wIdx]) ? G.WEPS[d.wIdx].name.toUpperCase() : 'WEAPON';
      lbl = wn; col = '#facc15';
    }
    const sp = getPkLabel(lbl, col);
    g.add(sp);
    g.userData.label = sp;
    const shad = G.makeContactShadow(0.55);
    shad.position.y = -0.57;
    g.add(shad);
    g.userData.shad = shad;
    return g;
  }

  G.refreshPickup = k => {
    if (!k || !k.m || !k.d) return;
    if (k.m.userData.label) k.m.remove(k.m.userData.label);
    const wn = (G.WEPS && G.WEPS[k.d.wIdx]) ? G.WEPS[k.d.wIdx].name.toUpperCase() : 'WEAPON';
    const sp = getPkLabel(wn, '#facc15');
    k.m.add(sp);
    k.m.userData.label = sp;
  };

  const pkDefs = [
    { type: 'hp', msg: '+25 HP' },
    { type: 'ammo', msg: '+AMMO' },
    { type: 'over', msg: 'OVERDRIVE 6s!' }
  ];

  G.spawnWepCrate = (x, z, wIdx) => {
    const d = { type: 'wep', wIdx };
    const m = makePickupMesh(d);
    m.position.set(x, 0.6, z);
    scene.add(m);
    PK.push({ m, d, t: -10 });
  };

  G.dropPickup = (p, skill = false) => {
    if (!skill && Math.random() > 0.34) return;
    let d;
    const pool = [1, 2, 3, 4].filter(i => !G.slots || !G.slots.includes(i));
    if (pool.length && Math.random() < (skill ? 0.36 : 0.28)) {
      const wIdx = pool[Math.floor(Math.random() * Math.min(pool.length, Math.max(1, (G.wave || 1))))];
      d = { type: 'wep', wIdx };
    } else if (skill) {
      d = { type: 'skillAmmo', msg: '+SCAVENGED AMMO' };
    } else {
      d = pkDefs[Math.random() < 0.42 ? 0 : Math.random() < 0.8 ? 1 : 2];
    }
    const m = makePickupMesh(d);
    m.position.set(p.x, 0.6, p.z);
    scene.add(m);
    PK.push({ m, d, t: 0 });
  };

  const mapThumbs = {};
  G.getMapThumb = id => {
    if (mapThumbs[id]) return mapThumbs[id];
    const c = document.createElement('canvas');
    c.width = 240; c.height = 120;
    const g = c.getContext('2d');
    if (id === 'shoothouse') {
      const gr = g.createLinearGradient(0, 0, 0, 120);
      gr.addColorStop(0, '#0f172a'); gr.addColorStop(1, '#1e293b');
      g.fillStyle = gr; g.fillRect(0, 0, 240, 120);
      g.strokeStyle = '#38bdf8'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(120, 10); g.lineTo(120, 110); g.stroke();
      g.strokeStyle = '#f59e0b'; g.lineWidth = 2;
      g.strokeRect(24, 18, 192, 84);
      g.fillStyle = '#475569'; g.fillRect(96, 44, 48, 32);
      g.fillStyle = '#b45309'; g.fillRect(36, 52, 34, 16); g.fillRect(170, 52, 34, 16);
    } else {
      const gr = g.createLinearGradient(0, 0, 0, 120);
      gr.addColorStop(0, '#fb923c'); gr.addColorStop(0.55, '#fde68a'); gr.addColorStop(1, '#57534e');
      g.fillStyle = gr; g.fillRect(0, 0, 240, 120);
      g.fillStyle = '#a8a29e';
      g.fillRect(96, 36, 48, 48); g.fillRect(42, 46, 18, 28); g.fillRect(180, 46, 18, 28);
      g.fillStyle = '#4d7c0f';
      g.beginPath(); g.arc(32, 26, 14, 0, Math.PI * 2); g.arc(208, 92, 14, 0, Math.PI * 2); g.fill();
    }
    return (mapThumbs[id] = c.toDataURL());
  };

  function mergeStaticMapMeshes() {
    const solidSet = new Set(solids);
    const groups = new Map();
    for (let i = 0; i < mapGroup.children.length; i++) {
      const m = mapGroup.children[i];
      // Keep raycastable solids unmerged so Raycaster bounding-sphere & frustum culling stay fast
      if (!m.isMesh || m.userData.noMerge || !m.geometry || solidSet.has(m)) continue;
      const g = m.geometry;
      if (!g.attributes.position || !g.attributes.normal || !g.attributes.uv || !g.index) continue;
      const quad = (m.position.x >= 0 ? 1 : 0) + (m.position.z >= 0 ? 2 : 0);
      const key = `${m.material.uuid}|${quad}|${m.castShadow ? 1 : 0}|${m.receiveShadow ? 1 : 0}`;
      let list = groups.get(key);
      if (!list) { list = []; groups.set(key, list); }
      list.push(m);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      let vTot = 0, iTot = 0;
      for (const m of list) {
        vTot += m.geometry.attributes.position.count;
        iTot += m.geometry.index.count;
      }
      const pos = new Float32Array(vTot * 3), norm = new Float32Array(vTot * 3), uv = new Float32Array(vTot * 2);
      const idx = vTot > 65535 ? new Uint32Array(iTot) : new Uint16Array(iTot);
      let vOff = 0, iOff = 0;
      for (const m of list) {
        m.updateMatrix();
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrix);
        const gp = g.attributes.position, gn = g.attributes.normal, gu = g.attributes.uv, gi = g.index;
        pos.set(gp.array, vOff * 3);
        norm.set(gn.array, vOff * 3);
        uv.set(gu.array, vOff * 2);
        const ia = gi.array;
        for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
        vOff += gp.count;
        iOff += ia.length;
        g.dispose();
        mapGroup.remove(m);
        m.geometry.dispose();
      }
      const mg = new THREE.BufferGeometry();
      mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      mg.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
      mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      mg.setIndex(new THREE.BufferAttribute(idx, 1));
      mg.computeBoundingSphere();
      const first = list[0];
      const merged = new THREE.Mesh(mg, first.material);
      merged.castShadow = first.castShadow;
      merged.receiveShadow = first.receiveShadow;
      mapGroup.add(merged);
    }
  }

  G.loadMap = id => {
    const mapId = G.MAPS[id] ? id : (G.map && G.MAPS[G.map] ? G.map : 'ruins');
    G.map = mapId;
    const cfg = G.MAPS[mapId];
    G.halfX = cfg.hx;
    G.halfZ = cfg.hz;
    G.arenaHalf = Math.max(cfg.hx, cfg.hz);

    while (mapGroup.children.length) {
      const ch = mapGroup.children[0];
      mapGroup.remove(ch);
      if (ch.isMesh && ch.geometry && ch.geometry !== skyGeo && ch.geometry !== jpGeo) ch.geometry.dispose();
    }
    solids.length = 0;
    cols.length = 0;
    JP.length = 0;
    destructibles.length = 0;
    banners.length = 0;
    shootLights.length = 0;
    scene.environment = skySunset;
    const sky = new THREE.Mesh(skyGeo, skyMatSunset);
    sky.userData.noMerge = true;
    mapGroup.add(sky);
    if (mapId === 'shoothouse') buildShootHouse();
    else buildRuins();
    mergeStaticMapMeshes();
    G.spawnBarrels();
  };

  G.loadMap(localStorage.getItem('arena_map') || 'ruins');
})();
