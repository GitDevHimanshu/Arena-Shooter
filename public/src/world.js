(() => {
  const G = window.Game;
  const { R, V, tex, cols, solids } = G;

  const scene = (G.scene = new THREE.Scene());
  scene.fog = new THREE.Fog(0x9bd0f5, 12, 120);
  const cam = (G.cam = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 300));
  cam.rotation.order = 'YXZ';
  scene.add(cam);

  const ren = (G.ren = new THREE.WebGLRenderer({ antialias: true }));
  ren.setSize(innerWidth, innerHeight);
  ren.shadowMap.enabled = true;
  ren.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(ren.domElement);
  G.cv = ren.domElement;

  addEventListener('resize', () => {
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    ren.setSize(innerWidth, innerHeight);
  });

  // Procedural textures
  const brick = tex(256, (g, w) => {
    g.fillStyle = '#2c2f3a'; g.fillRect(0, 0, w, w);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) {
      g.fillStyle = `hsl(225,12%,${30 + Math.random() * 14}%)`;
      g.fillRect(c * 64 + (r % 2) * 32 - 32 + 2, r * 32 + 2, 60, 28);
    }
  });
  const crateT = tex(256, (g, w) => {
    g.fillStyle = '#8a6034'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`;
      g.fillRect(Math.random() * w, Math.random() * w, 2, 24);
    }
    g.strokeStyle = '#4b3219'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, w - 14);
    g.lineWidth = 9; g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, w - 10); g.moveTo(w - 10, 10); g.lineTo(10, w - 10); g.stroke();
  });
  const tile = tex(256, (g, w) => {
    g.fillStyle = '#3a404d'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? 255 : 0},${Math.random() < 0.5 ? 255 : 0},255,.04)`;
      g.fillRect(Math.random() * w, Math.random() * w, 3, 3);
    }
    g.strokeStyle = '#171a21'; g.lineWidth = 5; g.strokeRect(0, 0, w, w);
  }, 20);
  const skyDay = tex(512, (g, w) => {
    const gr = g.createLinearGradient(0, 0, 0, w);
    gr.addColorStop(0, '#3b82f6'); gr.addColorStop(0.55, '#7dd3fc'); gr.addColorStop(1, '#e0f2fe');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
    g.fillStyle = '#fff9c4'; g.beginPath(); g.arc(380, 95, 28, 0, 7); g.fill();
  });

  scene.add(new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), new THREE.MeshBasicMaterial({ map: skyDay, side: THREE.BackSide, fog: false })));
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8fa3b8, 1.05));
  const sun = (G.sun = new THREE.DirectionalLight(0xfff8eb, 0.95));
  sun.position.set(25, 40, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -55; sc.right = sc.top = 55; sc.far = 140;
  scene.add(sun);
  G.boomLight = new THREE.PointLight(0xff8833, 0, 28);
  scene.add(G.boomLight);

  // Material cache to minimize GPU state switches
  const matCache = new Map();
  function getMat(t, tint) {
    const k = t.uuid + '_' + tint;
    let m = matCache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ map: t, color: tint, roughness: 0.9 });
      matCache.set(k, m);
    }
    return m;
  }

  G.arenaHalf = 48;
  const S = 96, H = 48;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(S, S), getMat(tile, 0xdbe4ef));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  function box(x, z, w, h, d, t, sc_ = 3, tint = 0xffffff) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
    const dm = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let i = 0; i < 24; i++) uv.setXY(i, uv.getX(i) * dm[i >> 2][0] / sc_, uv.getY(i) * dm[i >> 2][1] / sc_);
    const m = new THREE.Mesh(g, getMat(t, tint));
    m.position.set(x, h / 2, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    solids.push(m);
    cols.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h });
  }

  const JP = (G.JP = []);
  const jpGeo = new THREE.CylinderGeometry(1.3, 1.5, 0.16, 16);
  const jpMat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.8 });
  function addJP(x, z) {
    const m = new THREE.Mesh(jpGeo, jpMat);
    m.position.set(x, 0.08, z);
    scene.add(m);
    JP.push({ x, z, m });
  }

  // Sunlit Citadel layout
  box(0, -H - 0.5, S + 2, 8, 1, brick, 3, 0xe2e8f0);
  box(0, H + 0.5, S + 2, 8, 1, brick, 3, 0xe2e8f0);
  box(-H - 0.5, 0, 1, 8, S + 2, brick, 3, 0xe2e8f0);
  box(H + 0.5, 0, 1, 8, S + 2, brick, 3, 0xe2e8f0);
  [[-16, -16], [16, -16], [-16, 16], [16, 16]].forEach(([x, z]) => {
    box(x, z, 5.5, 2.4, 5.5, brick, 3, 0xdbe4ef);
    addJP(x + (x > 0 ? 5 : -5), z);
  });
  [[-28, 0], [28, 0], [0, -28], [0, 28]].forEach(([x, z]) => {
    box(x, z, x === 0 ? 8 : 2.2, 1.5, z === 0 ? 8 : 2.2, brick, 3, 0xcbd5e1);
  });
  for (let i = 0; i < 16; i++) {
    let x, z;
    do { x = R(-H + 6, H - 6); z = R(-H + 6, H - 6); }
    while (Math.hypot(x, z) < 10 || cols.some(c => x > c.x0 - 3 && x < c.x1 + 3 && z > c.z0 - 3 && z < c.z1 + 3));
    box(x, z, R(2, 4), R(1.5, 3.2), R(2, 4), crateT, 2.5, 0xf1f5f9);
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
    for (let i = 0; i < 8; i++) {
      let x, z;
      for (let k = 0; k < 30; k++) {
        x = R(-G.arenaHalf + 6, G.arenaHalf - 6);
        z = R(-G.arenaHalf + 6, G.arenaHalf - 6);
        if (Math.hypot(x, z) > 9 && !cols.some(c => x > c.x0 - 1 && x < c.x1 + 1 && z > c.z0 - 1 && z < c.z1 + 1)) break;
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

  G.popBarrel = b => {
    if (b.dead) return;
    b.dead = true;
    scene.remove(b.g);
    const si = solids.indexOf(b.m); if (si >= 0) solids.splice(si, 1);
    const ci = cols.indexOf(b.c); if (ci >= 0) cols.splice(ci, 1);
    G.rebuildTargets();
    G.boom(G.tC.set(b.x, 0.8, b.z), 45, 7, true, true);
  };

  // Pickups
  const PK = (G.PK = []);
  const pkGeo = new THREE.BoxGeometry(0.55, 0.55, 0.55);
  const pkDefs = [
    { type: 'hp', col: 0x22c55e, mat: new THREE.MeshBasicMaterial({ color: 0x22c55e }), msg: '+25 HP' },
    { type: 'ammo', col: 0x38bdf8, mat: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }), msg: '+AMMO' },
    { type: 'over', col: 0xd946ef, mat: new THREE.MeshBasicMaterial({ color: 0xd946ef }), msg: 'OVERDRIVE 6s!' }
  ];

  G.dropPickup = p => {
    if (Math.random() > 0.38) return;
    const d = pkDefs[Math.random() < 0.45 ? 0 : Math.random() < 0.78 ? 1 : 2];
    const m = new THREE.Mesh(pkGeo, d.mat);
    m.position.set(p.x, 0.6, p.z);
    scene.add(m);
    PK.push({ m, d, t: 0 });
  };
})();
