(() => {
  const G = window.Game;
  const { R, V, tex, cols, solids } = G;

  const scene = (G.scene = new THREE.Scene());
  scene.fog = new THREE.Fog(0x9bd0f5, 12, 120);
  const cam = (G.cam = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 450));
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

  // Realistic procedural atmospheric sky dome (GLSL Rayleigh/horizon scattering + wispy FBM clouds, zero seams)
  const skyEnvSunset = tex(256, (g, w) => {
    const gr = g.createLinearGradient(0, 0, 0, w);
    gr.addColorStop(0, '#1e293b'); gr.addColorStop(0.45, '#ea580c'); gr.addColorStop(0.55, '#fdba74'); gr.addColorStop(1, '#451a03');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  skyEnvSunset.encoding = THREE.sRGBEncoding; skyEnvSunset.mapping = THREE.EquirectangularReflectionMapping;
  const skyEnvDay = tex(256, (g, w) => {
    const gr = g.createLinearGradient(0, 0, 0, w);
    gr.addColorStop(0, '#1d4ed8'); gr.addColorStop(0.45, '#7dd3fc'); gr.addColorStop(0.55, '#e0f2fe'); gr.addColorStop(1, '#64748b');
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });
  skyEnvDay.encoding = THREE.sRGBEncoding; skyEnvDay.mapping = THREE.EquirectangularReflectionMapping;

  function makeSkyMat(topCol, midCol, horCol, sunCol, cloudLit, cloudShad, sunDir) {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(topCol) },
        uMid: { value: new THREE.Color(midCol) },
        uHor: { value: new THREE.Color(horCol) },
        uSunC: { value: new THREE.Color(sunCol) },
        uCLit: { value: new THREE.Color(cloudLit) },
        uCShad: { value: new THREE.Color(cloudShad) },
        uSun: { value: new THREE.Vector3(...sunDir).normalize() }
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop, uMid, uHor, uSunC, uCLit, uCShad, uSun;
        varying vec3 vPos;
        float hash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = m * p * 2.03;
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec3 d = normalize(vPos);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.24, h));
          col = mix(col, uTop, smoothstep(0.18, 0.85, h));
          float sDot = max(dot(d, uSun), 0.0);
          col += uSunC * (pow(sDot, 6.0) * 0.28 + pow(sDot, 64.0) * 0.32 + smoothstep(0.9985, 0.9996, sDot) * 0.45);
          if (d.y > 0.01) {
            vec2 uv = d.xz / (d.y + 0.22) * 1.35;
            float n = fbm(uv + vec2(1.7, -2.3));
            float n2 = fbm(uv * 2.2 - vec2(0.8, 1.4));
            float den = smoothstep(0.47, 0.78, n * 0.7 + n2 * 0.3) * smoothstep(0.01, 0.16, d.y);
            vec3 cCol = mix(uCShad, uCLit, clamp(n2 * 0.85 + pow(sDot, 3.0) * 0.5, 0.0, 1.0));
            col = mix(col, cCol, den * 0.72);
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
  }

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
  const skyGeo = new THREE.SphereGeometry(360, 24, 16);
  const skyMatSunset = makeSkyMat(0x1e1b4b, 0x7c2d12, 0xfb923c, 0xfdba74, 0xfed7aa, 0x573b3a, [-0.75, 0.12, -0.55]);
  const skyMatDay = makeSkyMat(0x1e40af, 0x60a5fa, 0xdbeafe, 0xfffbeb, 0xffffff, 0x94a3b8, [0.5, 0.55, 0.35]);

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
    shoothouse: { label: 'Tactical Shoot House', desc: '44×64 Indoor 1v1 CQB', hx: 22, hz: 32 },
    cargo: { label: 'Cargo Yard', desc: '64×84 CS-style shipping containers & gantry', hx: 32, hz: 42 }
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
    // 136x136 Golden-Hour Overgrown Ruins with wide >=6m bot-safe lanes & open valley scenery
    addFloor(136, 136, 0xd6d3d1, ruinsFloor, 0.95);
    scene.fog.color.setHex(0xfb923c); scene.fog.near = 42; scene.fog.far = 200;
    hemi.color.setHex(0xfdba74); hemi.groundColor.setHex(0x2e1065); hemi.intensity = 0.55;
    sun.position.set(-65, 13, -45);
    sun.color.setHex(0xff8c42); sun.intensity = 0.82;

    // Expansive mixed valley outside the temple: sunlit desert sand, green overgrowth & swamp marshland (y = -0.35)
    const outerRuinsTex = tex(512, (g, sz) => {
      g.fillStyle = '#b9a275'; g.fillRect(0, 0, sz, sz);
      // Warm desert sand dunes
      for (let i = 0; i < 28; i++) {
        g.fillStyle = i % 2 ? 'rgba(218,192,142,0.38)' : 'rgba(176,144,96,0.32)';
        g.beginPath(); g.ellipse(R(0, sz), R(0, sz), R(35, 95), R(22, 65), R(0, 3), 0, Math.PI * 2); g.fill();
      }
      // Green overgrown meadow & mossy patches
      for (let i = 0; i < 36; i++) {
        g.fillStyle = i % 2 ? 'rgba(116,148,72,0.52)' : 'rgba(92,126,56,0.48)';
        g.beginPath(); g.ellipse(R(0, sz), R(0, sz), R(24, 75), R(18, 55), R(0, 3), 0, Math.PI * 2); g.fill();
      }
      // Murky swamp mud & marsh pools
      for (let i = 0; i < 10; i++) {
        const sx = R(40, sz - 40), sy = R(40, sz - 40), rx = R(18, 42), ry = R(12, 30);
        g.fillStyle = 'rgba(94,78,56,0.55)';
        g.beginPath(); g.ellipse(sx, sy, rx + 8, ry + 6, 0.3, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(54,88,76,0.72)';
        g.beginPath(); g.ellipse(sx, sy, rx, ry, 0.3, 0, Math.PI * 2); g.fill();
      }
      // Scattered pebbles & stone fragments
      for (let i = 0; i < 420; i++) {
        g.fillStyle = i % 2 ? 'rgba(168,162,158,0.35)' : 'rgba(104,96,84,0.28)';
        g.fillRect(R(0, sz), R(0, sz), R(3, 9), R(3, 8));
      }
    });
    const meadowMat = getMat(outerRuinsTex, 0xffffff, 0.92, 0);
    if (meadowMat.map) { meadowMat.map = meadowMat.map.clone(); meadowMat.map.repeat.set(14, 14); meadowMat.map.needsUpdate = true; }
    const meadow = new THREE.Mesh(new THREE.CircleGeometry(350, 36), meadowMat);
    meadow.rotation.x = -Math.PI / 2; meadow.position.y = -0.35; meadow.receiveShadow = true;
    meadow.userData.noMerge = true;
    mapGroup.add(meadow);

    // Shallow glistening swamp pools outside the broken walls
    const swampM = getMat(G.metalTex, 0x2f5e52, 0.18, 0.35);
    for (const [wx, wz, wr] of [[-86, -24, 13], [88, 22, 14], [-22, -88, 12], [26, 86, 15]]) {
      const sp = new THREE.Mesh(new THREE.CircleGeometry(wr, 18), swampM);
      sp.rotation.x = -Math.PI / 2; sp.position.set(wx, -0.31, wz);
      sp.userData.noMerge = true; mapGroup.add(sp);
    }

    // Mostly solid 6.2m ruined perimeter walls with narrow 7m broken breaches so outside scenery peeks through
    const addRuinedSide = (isX, sign) => {
      const segs = [[-54, 28, 6.2], [-35, 8, 1.9], [0, 62, 6.2], [35, 8, 1.9], [54, 28, 6.2]];
      for (const [pos, len, h] of segs) {
        const isBreach = h < 3;
        if (isX) {
          decoBox(sign * 67.6, h * 0.5, pos, 1.4, h, len, mossStone, 3, isBreach ? 0x78716c : 0xa8a29e, 0.95);
          if (!isBreach) decoBox(sign * 67.6, h + 0.2, pos, 1.8, 0.4, len + 0.4, mossStone, 3, 0x78716c, 0.95);
        } else {
          decoBox(pos, h * 0.5, sign * 67.6, len, h, 1.4, mossStone, 3, isBreach ? 0x78716c : 0xa8a29e, 0.95);
          if (!isBreach) decoBox(pos, h + 0.2, sign * 67.6, len + 0.4, 0.4, 1.8, mossStone, 3, 0x78716c, 0.95);
        }
      }
      if (isX) cols.push({ x0: sign * 67.6 - 0.7, x1: sign * 67.6 + 0.7, z0: -68.2, z1: 68.2, y0: 0, h: 6.2 });
      else cols.push({ x0: -68.2, x1: 68.2, z0: sign * 67.6 - 0.7, z1: sign * 67.6 + 0.7, y0: 0, h: 6.2 });
    };
    addRuinedSide(false, -1);
    addRuinedSide(false, 1);
    addRuinedSide(true, -1);
    addRuinedSide(true, 1);

    // Surrounding Forest Trees, Mossy Boulders & Distant Ruined Temple Silhouettes
    const outTrunkM = getMat(plankT, 0x5c3415, 0.95);
    const outLeafM = getMat(ruinsFloor, 0x3f6212, 0.92);
    const outRockM = getMat(mossStone, 0x78716c, 0.95);
    const outTrees = [
      [-78, -62, 1.4], [-82, -28, 1.6], [-76, 8, 1.3], [-84, 42, 1.5], [-78, 72, 1.4],
      [78, -66, 1.5], [84, -22, 1.3], [77, 16, 1.6], [82, 52, 1.4], [76, 78, 1.3],
      [-52, -80, 1.5], [-18, -78, 1.3], [22, -82, 1.6], [56, -78, 1.4],
      [-50, 80, 1.4], [-14, 82, 1.5], [24, 79, 1.3], [58, 82, 1.5]
    ];
    for (const [tx, tz, sc] of outTrees) {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * sc, 0.5 * sc, 3.4 * sc, 7), outTrunkM);
      tr.position.set(tx, -0.35 + 1.7 * sc, tz); mapGroup.add(tr);
      for (const [ox, oy, oz, r] of [[0, 3.8, 0, 2.0], [-1.0, 3.2, 0.7, 1.5], [1.0, 3.3, -0.6, 1.5]]) {
        const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(r * sc, 0), outLeafM);
        lf.position.set(tx + ox * sc, -0.35 + oy * sc, tz + oz * sc); mapGroup.add(lf);
      }
    }
    for (const [rx, rz, rs] of [[-74, -44, 1.8], [75, -38, 2.0], [-73, 28, 1.6], [74, 34, 1.9], [-36, -74, 1.7], [38, 75, 1.8]]) {
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), outRockM);
      rk.position.set(rx, 0.2, rz); rk.scale.set(1.4, 0.8, 1.1); mapGroup.add(rk);
    }
    // Distant Ancient Indian-Style Temple Ruins, Stepped Shikharas & Stone Archways outside the map
    const addTempleShikhara = (tx, tz, sc = 1) => {
      const tiers = [[7.2, 3.2], [5.4, 2.8], [3.8, 2.6], [2.4, 2.2]];
      let y = -0.35;
      for (const [tw, th] of tiers) {
        decoBox(tx, y + th * 0.5 * sc, tz, tw * sc, th * sc, tw * sc, mossStone, 2.5, 0xa8a29e, 0.95);
        decoBox(tx, y + th * sc, tz, (tw + 0.5) * sc, 0.35 * sc, (tw + 0.5) * sc, mossStone, 2, 0x78716c, 0.95);
        y += th * sc;
      }
      decoBox(tx, y + 0.6 * sc, tz, 1.3 * sc, 1.2 * sc, 1.3 * sc, mossStone, 1.5, 0xd97706, 0.85);
    };
    for (const [ox, oz, sc] of [[-96, -84, 1.2], [98, -80, 1.1], [-94, 86, 1.15], [96, 84, 1.25]]) {
      addTempleShikhara(ox, oz, sc);
    }
    const addOuterArch = (ax, az, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(ax, -0.35, az); g.rotation.y = rotY;
      const pM = getMat(mossStone, 0xa8a29e, 0.95), tM = getMat(mossStone, 0x78716c, 0.95);
      for (const px of [-3.2, 3.2]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 1.6), pM); pil.position.set(px, 3.1, 0); g.add(pil);
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.7, 2.1), tM); base.position.set(px, 0.35, 0); g.add(base);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(8.8, 1.4, 2.0), tM); top.position.set(0, 6.7, 0); g.add(top);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.9, 1.5), pM); crown.position.set(0, 7.85, 0); g.add(crown);
      mapGroup.add(g);
    };
    for (const [ax, az, ry] of [
      [-84, 0, Math.PI / 2], [84, 0, Math.PI / 2], [0, -84, 0], [0, 84, 0],
      [-84, -44, Math.PI / 2], [84, 44, Math.PI / 2], [-44, 84, 0], [44, -84, 0]
    ]) addOuterArch(ax, az, ry);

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

    // Spacious Pillar Colonnades with bases/capitals & Corbelled Stone Archways across all spans
    for (const sz of [-1, 1]) {
      for (const px of [-24, -10, 10, 24]) {
        box(px, sz * 28, 2.2, 4.2, 2.2, mossStone, 2.5, 0xa8a29e, 0, 0.95);
        decoBox(px, 0.22, sz * 28, 2.7, 0.44, 2.7, mossStone, 2, 0x78716c);
        decoBox(px, 4.0, sz * 28, 2.7, 0.4, 2.7, mossStone, 2, 0x78716c);
        // Stepped arch corbel brackets on both sides of every pillar
        for (const sx of [-1, 1]) {
          decoBox(px + sx * 1.65, 3.65, sz * 28, 1.2, 0.85, 2.1, mossStone, 2, 0x9ca3af);
          decoBox(px + sx * 2.55, 3.9, sz * 28, 0.9, 0.5, 2.0, mossStone, 2, 0x78716c);
        }
      }
      box(0, sz * 28, 50, 0.95, 2.4, mossStone, 6, 0x9ca3af, 4.2, 0.95);
      decoBox(0, 5.25, sz * 28, 50.6, 0.35, 2.7, mossStone, 6, 0x78716c);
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
    scene.fog.color.setHex(0x090d16); scene.fog.near = 16; scene.fog.far = 88;
    hemi.color.setHex(0x64748b); hemi.groundColor.setHex(0x090d16); hemi.intensity = 0.34;
    sun.intensity = 0;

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
      const pl = new THREE.PointLight(0xe0f2fe, isTouch ? 1.15 : 1.35, 36);
      pl.position.set(0, 6.7, lz); mapGroup.add(pl);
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
    // Signature Arena Jump Pads in side lanes (no floating banners)
    addJP(-14, 0);
    addJP(14, 0);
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

    // Rubber tire stacks & concrete/hazard barriers in side lanes and mid-chokes
    const tireM = getMat(shFloorTex, 0x18181b, 0.92, 0.05);
    const tireGeo = new THREE.TorusGeometry(0.4, 0.16, 8, 14);
    const addTireStack = (x, z) => {
      for (let i = 0; i < 3; i++) {
        const t = new THREE.Mesh(tireGeo, tireM);
        t.rotation.x = Math.PI / 2;
        t.position.set(x + (i % 2 ? 0.04 : -0.03), 0.16 + i * 0.31, z);
        t.castShadow = t.receiveShadow = true; mapGroup.add(t); solids.push(t);
      }
      cols.push({ x0: x - 0.56, x1: x + 0.56, z0: z - 0.56, z1: z + 0.56, y0: 0, h: 1.05 });
    };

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

      // Concrete/hazard tactical crouch barriers & rubber tire stacks in side lanes and mid-chokes
      box(-13.8, sz * 16, 4.0, 1.12, 0.82, shWallTex, 2, 0x64748b, 0, 0.72);
      decoBox(-13.8, 1.14, sz * 16, 4.05, 0.12, 0.86, hazardTex, 1.5, 0xffffff, 0.7);
      box(13.8, sz * 16, 4.0, 1.12, 0.82, shWallTex, 2, 0x64748b, 0, 0.72);
      decoBox(13.8, 1.14, sz * 16, 4.05, 0.12, 0.86, hazardTex, 1.5, 0xffffff, 0.7);
      addTireStack(-16.1, sz * 16);
      addTireStack(16.1, sz * 16);
      addTireStack(-3.8, sz * 14.5);
      addTireStack(3.8, sz * 14.5);

      // Spawn peek crates & mid-catwalk tactical cover
      box(-5.2, sz * 21.5, 2.6, 1.45, 2.2, G.metalTex, 2, 0x64748b, 0, 0.5, 0.4);
      box(5.2, sz * 21.5, 2.6, 1.45, 2.2, G.metalTex, 2, 0x64748b, 0, 0.5, 0.4);
      box(0, sz * 19.5, 2.8, 1.15, 1.1, hazardTex, 1.5, 0xffffff, 0, 0.75);
      addSign(sz > 0 ? 'SPAWN 01' : 'SPAWN 02', 'rgba(15,23,42,0.8)', '#e2e8f0', 0, 0.03, sz * 26, 4.4, 1.6, -Math.PI / 2, sz > 0 ? 0 : Math.PI);
    }
    for (const sx of [-19.2, 19.2]) box(sx, 0, 1.6, 1.05, 1.4, G.metalTex, 2, 0x475569, 1.5, 0.5, 0.4);
  }

  function buildCargo() {
    // 64x84 CS:GO-style Shipping Container Yard with walk-through containers, catwalks & overhead gantry crane
    const asphaltTex = tex(256, (g, sz) => {
      g.fillStyle = '#334155'; g.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = i % 3 === 0 ? 'rgba(15,23,42,0.28)' : (i % 3 === 1 ? 'rgba(100,116,139,0.2)' : 'rgba(71,85,105,0.22)');
        g.fillRect(R(0, sz), R(0, sz), R(2, 6), R(2, 6));
      }
      g.strokeStyle = 'rgba(15,23,42,0.35)'; g.lineWidth = 2;
      for (let y = 0; y < sz; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(sz, y); g.stroke(); }
    });
    const contTex = tex(256, (g, sz) => {
      g.fillStyle = '#cbd5e1'; g.fillRect(0, 0, sz, sz);
      for (let x = 0; x < sz; x += 16) {
        g.fillStyle = 'rgba(15,23,42,0.26)'; g.fillRect(x, 0, 6, sz);
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 6, 0, 4, sz);
      }
      g.strokeStyle = 'rgba(15,23,42,0.55)'; g.lineWidth = 10; g.strokeRect(5, 5, sz - 10, sz - 10);
      g.fillStyle = 'rgba(15,23,42,0.45)'; g.fillRect(18, 22, 54, 18);
    });
    const crateTex = tex(128, (g, sz) => {
      g.fillStyle = '#92400e'; g.fillRect(0, 0, sz, sz);
      g.strokeStyle = '#451a03'; g.lineWidth = 8; g.strokeRect(4, 4, sz - 8, sz - 8);
      g.beginPath(); g.moveTo(8, 8); g.lineTo(sz - 8, sz - 8); g.moveTo(sz - 8, 8); g.lineTo(8, sz - 8); g.stroke();
    });

    addFloor(64, 84, 0x94a3b8, asphaltTex, 0.88, 0.08);
    scene.fog.color.setHex(0xd6c3a5); scene.fog.near = 56; scene.fog.far = 230;
    hemi.color.setHex(0xfffbeb); hemi.groundColor.setHex(0x785c3a); hemi.intensity = 1.05;
    sun.position.set(25, 40, 15); sun.color.setHex(0xfff8eb); sun.intensity = 0.95;

    // Expansive Coastal Beach Sand & Shallow Harbor Shoreline surrounding the Dockyard (y = -1.2)
    const beachTex = tex(256, (g, sz) => {
      g.fillStyle = '#d6be96'; g.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 650; i++) {
        g.fillStyle = i % 2 ? 'rgba(180,148,104,0.22)' : 'rgba(245,232,204,0.22)';
        g.fillRect(R(0, sz), R(0, sz), R(4, 16), R(4, 14));
      }
    });
    const beachMat = getMat(beachTex, 0xe2cca4, 0.96, 0);
    if (beachMat.map) { beachMat.map = beachMat.map.clone(); beachMat.map.repeat.set(36, 36); beachMat.map.needsUpdate = true; }
    const beach = new THREE.Mesh(new THREE.CircleGeometry(350, 36), beachMat);
    beach.rotation.x = -Math.PI / 2; beach.position.y = -1.2; beach.receiveShadow = true;
    beach.userData.noMerge = true;
    mapGroup.add(beach);

    // Shallow turquoise harbor water strip on the East ship-berth side (y = -1.05)
    const waterStrip = new THREE.Mesh(new THREE.PlaneGeometry(200, 440), getMat(G.metalTex, 0x0284c7, 0.2, 0.35));
    waterStrip.rotation.x = -Math.PI / 2; waterStrip.position.set(132, -1.05, 0);
    waterStrip.userData.noMerge = true;
    mapGroup.add(waterStrip);

    // Lush green coastal terrain inland (West/North/South) so it feels like a coastal port, not a desert
    const grassMat = getMat(ruinsFloor, 0x3f6212, 0.94);
    const inlandGrass = new THREE.Mesh(new THREE.PlaneGeometry(200, 440), grassMat);
    inlandGrass.rotation.x = -Math.PI / 2; inlandGrass.position.set(-138, -1.08, 0);
    inlandGrass.userData.noMerge = true;
    mapGroup.add(inlandGrass);

    // Coastal Palm Trees, Leafy Trees & Shoreline Boulders outside the pier
    const trunkM = getMat(plankT, 0x78350f, 0.95);
    const palmLeafM = getMat(ruinsFloor, 0x15803d, 0.88);
    const bushLeafM = getMat(ruinsFloor, 0x4d7c0f, 0.9);
    const rockM = getMat(asphaltTex, 0x57534e, 0.95);
    const addPalm = (px, pz, h = 6.5, lean = 0.14) => {
      const g = new THREE.Group();
      g.position.set(px, -1.2, pz);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, h, 7), trunkM);
      tr.position.y = h * 0.5; tr.rotation.z = lean; g.add(tr);
      const topX = -Math.sin(lean) * h * 0.5, topY = Math.cos(lean) * h;
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 2.8), palmLeafM);
        fr.position.set(topX + Math.sin(ang) * 1.15, topY - 0.15, Math.cos(ang) * 1.15);
        fr.rotation.set(-0.35, ang, 0); g.add(fr);
      }
      mapGroup.add(g);
    };
    const addCoastTree = (tx, tz, sc = 1) => {
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * sc, 0.44 * sc, 3.2 * sc, 7), trunkM);
      tr.position.set(tx, -1.2 + 1.6 * sc, tz); mapGroup.add(tr);
      for (const [ox, oy, oz, r] of [[0, 3.6, 0, 1.8], [-0.9, 3.0, 0.6, 1.35], [0.9, 3.1, -0.5, 1.4]]) {
        const lf = new THREE.Mesh(new THREE.DodecahedronGeometry(r * sc, 0), bushLeafM);
        lf.position.set(tx + ox * sc, -1.2 + oy * sc, tz + oz * sc); mapGroup.add(lf);
      }
    };
    for (const [px, pz, h, l] of [
      [-37, -34, 7.2, 0.16], [-39, -12, 6.4, -0.14], [-38, 16, 7.6, 0.15], [-40, 38, 6.8, -0.12],
      [-18, -50, 7.0, 0.14], [14, -52, 6.5, -0.15], [-16, 51, 7.4, -0.14], [18, 50, 6.8, 0.12],
      [37, -46, 6.2, -0.16], [38, 46, 6.6, 0.15]
    ]) addPalm(px, pz, h, l);
    for (const [tx, tz, sc] of [
      [-48, -46, 1.3], [-52, -22, 1.4], [-46, 4, 1.2], [-50, 28, 1.5], [-45, 48, 1.3],
      [-28, -58, 1.2], [4, -58, 1.3], [-26, 58, 1.3], [6, 57, 1.2], [-64, -36, 1.6], [-62, 18, 1.5]
    ]) addCoastTree(tx, tz, sc);
    for (const [rx, rz, rs] of [[-35, -24, 1.4], [-36, 26, 1.7], [35, -36, 1.3], [36, 36, 1.5], [10, -47, 1.6], [-12, 47, 1.4]]) {
      const rk = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 0), rockM);
      rk.position.set(rx, -0.7, rz); rk.scale.set(1.3, 0.75, 1.1); mapGroup.add(rk);
    }

    // Concrete Pier Retaining Skirt & Natural Physical Dock Guardrails / Hazard Curbs (no closed box walls!)
    const pierM = getMat(asphaltTex, 0x475569, 0.9);
    for (const [px, pz, pw, pd] of [[0, -42.4, 65.6, 0.8], [0, 42.4, 65.6, 0.8], [-32.4, 0, 0.8, 85.6], [32.4, 0, 0.8, 85.6]]) {
      const sk = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.5, pd), pierM);
      sk.position.set(px, -0.65, pz); mapGroup.add(sk);
    }
    // Waist-high steel harbor guardrails + concrete dock bollards (physical edge barrier with open sea view)
    for (const sz of [-1, 1]) {
      box(0, sz * 41.8, 64, 0.32, 0.45, hazardTex, 16, 0xffffff, 0, 0.75);
      decoBox(0, 1.05, sz * 41.8, 63.6, 0.09, 0.1, G.metalTex, 8, 0xeab308, 0.45);
      decoBox(0, 0.65, sz * 41.8, 63.6, 0.06, 0.08, G.metalTex, 8, 0x94a3b8, 0.5);
      for (let x = -30; x <= 30; x += 5) {
        decoBox(x, 0.62, sz * 41.8, 0.12, 0.95, 0.12, G.metalTex, 1, 0x334155, 0.55);
      }
      cols.push({ x0: -32.2, x1: 32.2, z0: sz * 41.8 - 0.35, z1: sz * 41.8 + 0.35, y0: 0, h: 1.5 });
    }
    for (const sx of [-1, 1]) {
      box(sx * 31.8, 0, 0.45, 0.32, 84, hazardTex, 20, 0xffffff, 0, 0.75);
      decoBox(sx * 31.8, 1.05, 0, 0.1, 0.09, 83.6, G.metalTex, 10, 0xeab308, 0.45);
      decoBox(sx * 31.8, 0.65, 0, 0.08, 0.06, 83.6, G.metalTex, 10, 0x94a3b8, 0.5);
      for (let z = -40; z <= 40; z += 5) {
        decoBox(sx * 31.8, 0.62, z, 0.12, 0.95, 0.12, G.metalTex, 1, 0x334155, 0.55);
      }
      cols.push({ x0: sx * 31.8 - 0.35, x1: sx * 31.8 + 0.35, z0: -42.2, z1: 42.2, y0: 0, h: 1.5 });
    }

    // Distant Harbor Scenery out on the Sea (Moored Cargo Ship + Port Cranes)
    const addShipMesh = (x, y, z, w, h, d, col) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getMat(G.metalTex, col, 0.7, 0.25));
      m.position.set(x, y, z); mapGroup.add(m);
    };
    addShipMesh(68, 0.6, -12, 14, 4.8, 56, 0x1e293b); // Ship hull
    addShipMesh(68, 3.3, -12, 13.6, 0.8, 54, 0x991b1b); // Deck trim
    addShipMesh(68, 7.2, 8, 11, 7.0, 9, 0xe2e8f0);     // Bridge superstructure
    addShipMesh(65, 5.2, -16, 4.2, 3.2, 9, 0xb91c1c);  // Ship containers
    addShipMesh(71, 5.2, -16, 4.2, 3.2, 9, 0x1d4ed8);
    addShipMesh(68, 5.2, -28, 8.5, 3.2, 9, 0xc2410c);
    for (const [cx, cz] of [[-74, 24], [-74, -26]]) {
      addShipMesh(cx, 10, cz, 2.2, 22, 2.2, 0xd97706);
      addShipMesh(cx + 8, 20, cz, 22, 1.6, 2.0, 0xeab308);
    }

    // Yard lane & loading bay markings
    strip(0, 0.02, 0, 0.25, 0.02, 74, 0xfacc15);
    for (const sx of [-13, 13]) strip(sx, 0.02, 0, 0.18, 0.02, 70, 0xf59e0b);
    for (const sz of [-24, 0, 24]) strip(0, 0.02, sz, 56, 0.02, 0.18, 0x64748b);

    // Helper: Solid Shipping Container (3.0m wide x 2.6m tall x 7.0m long)
    const addCont = (x, y, z, col, longZ = true) => {
      const w = longZ ? 3.0 : 7.0, d = longZ ? 7.0 : 3.0;
      box(x, z, w, 2.6, d, contTex, 2, col, y, 0.58, 0.35);
    };
    // Helper: Walk-Through Open Shipping Container (open along Z ends!)
    const addOpenCont = (x, z, col) => {
      box(x - 1.45, z, 0.25, 2.6, 7.0, contTex, 2, col, 0, 0.58, 0.35);
      box(x + 1.45, z, 0.25, 2.6, 7.0, contTex, 2, col, 0, 0.58, 0.35);
      box(x, z, 3.15, 0.22, 7.0, contTex, 2, col, 2.5, 0.58, 0.35);
    };
    const addCrate = (x, y, z, s = 1.45) => box(x, z, s, s, s, crateTex, 1, 0xffffff, y, 0.88);
    const addBarrier = (x, z, w, d) => box(x, z, w, 1.15, d, hazardTex, 1.5, 0xffffff, 0, 0.78, 0.2);

    const C_RED = 0xb91c1c, C_BLU = 0x1d4ed8, C_ORG = 0xc2410c, C_GRN = 0x15803d, C_SL = 0x475569;

    // Mid Yard: Dense Cover-Game Shipping Containers, Walk-Throughs & Tactical Crates
    addOpenCont(-5.5, 0, C_BLU);
    addOpenCont(5.5, 0, C_RED);
    addCont(0, 0, -14, C_ORG, false);
    addCont(0, 0, 14, C_GRN, false);
    // Extra staggered mid-yard cover containers & crate clusters
    addCont(-9.5, 0, -22, C_RED, true);
    addCont(9.5, 0, -22, C_BLU, true);
    addCont(-9.5, 0, 22, C_GRN, true);
    addCont(9.5, 0, 22, C_ORG, true);
    addCont(-3.2, 0, -25, C_SL, false);
    addCont(3.2, 0, 25, C_SL, false);
    addCrate(0, 0, 0, 1.55);
    addCrate(-2.2, 0, -7, 1.35);
    addCrate(2.2, 0, 7, 1.35);
    addCrate(-5.2, 0, -18, 1.4);
    addCrate(5.2, 0, 18, 1.4);
    addBarrier(-4.2, -21, 2.8, 0.7);
    addBarrier(4.2, 21, 2.8, 0.7);
    addBarrier(0, -10.5, 3.2, 0.7);
    addBarrier(0, 10.5, 3.2, 0.7);
    addBarricade(0, -6.5, 3.8, 2.5, 0.65);
    addBarricade(0, 6.5, 3.8, 2.5, 0.65);

    // A few small, narrow angled wooden plank bridges (not all containers connected)
    const addWoodBridge = (x1, z1, x2, z2) => {
      const cx = (x1 + x2) * 0.5, cz = (z1 + z2) * 0.5;
      const len = Math.hypot(x2 - x1, z2 - z1) + 0.5;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, len), getMat(plankT, 0xb45309, 0.9));
      m.position.set(cx, 2.52, cz); m.rotation.y = ang;
      m.castShadow = m.receiveShadow = true; mapGroup.add(m); solids.push(m);
      const steps = Math.max(3, Math.ceil(len / 1.0));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, px = x1 + (x2 - x1) * t, pz = z1 + (z2 - z1) * t;
        cols.push({ x0: px - 0.65, x1: px + 0.65, z0: pz - 0.65, z1: pz + 0.65, y0: 2.35, h: 2.61 });
      }
    };
    addWoodBridge(-15.8, -13.2, -3.4, -14.2);
    addWoodBridge(15.8, 13.2, 3.4, 14.2);
    addWoodBridge(19.0, 9.6, 25.0, 11.2);

    // West & East Flanks: Accessible Container Platforms (y = 2.6) + Steel Stairs + Connecting Catwalk
    for (const sx of [-1, 1]) {
      const xBase = sx * 17.5;
      for (const sz of [-1, 1]) {
        // Ground-level container pair forming a wide elevated deck at y = 2.6
        addCont(xBase - 1.6, 0, sz * 15, sz > 0 ? C_RED : C_BLU, true);
        addCont(xBase + 1.6, 0, sz * 15, sz > 0 ? C_SL : C_ORG, true);
        addCrate(xBase, 2.6, sz * 15, 1.35);
        // 10-step steel staircase at z = sz * 24.0 -> sz * 18.6 (overlaps deck cleanly)
        for (let st = 0; st < 10; st++) {
          box(xBase, sz * (24.0 - st * 0.6), 3.4, 0.26 * (st + 1), 0.64, G.metalTex, 2, st % 2 ? 0x64748b : 0x475569, 0, 0.6, 0.35);
        }
      }
      // Steel catwalk bridge connecting North & South container decks across Z = 0
      box(xBase, 0, 3.4, 0.28, 23.2, G.metalTex, 2, 0x475569, 2.34, 0.55, 0.4);
      box(xBase - sx * 1.58, 0, 0.2, 0.9, 23, G.metalTex, 2, 0xf59e0b, 2.62, 0.5, 0.4);
      // Outer yard dense container & crate cover along the flanks
      addCont(sx * 26.5, 0, -10, C_GRN, true);
      addCont(sx * 26.5, 0, 10, C_ORG, true);
      addCont(sx * 26.5, 0, -24, C_BLU, true);
      addCont(sx * 26.5, 0, 24, C_SL, true);
      addCrate(sx * 22.5, 0, -4, 1.45);
      addCrate(sx * 22.5, 0, 4, 1.45);
    }

    // Spawn Yard Cover (North & South)
    for (const sz of [-1, 1]) {
      addCont(-9.5, 0, sz * 33, sz > 0 ? C_BLU : C_RED, false);
      addCont(9.5, 0, sz * 33, sz > 0 ? C_ORG : C_GRN, false);
      addCont(-21.5, 0, sz * 34, C_SL, false);
      addCont(21.5, 0, sz * 34, C_RED, false);
      addCrate(0, 0, sz * 28, 1.5);
      addBarrier(0, sz * 32.5, 3.6, 0.75);
    }

    // Single clean overhead steel gantry crane at Z = 0 (slate steel with a small yellow trolley)
    decoBox(0, 9.2, 0, 62, 0.75, 0.85, G.metalTex, 4, 0x475569, 0.55);
    for (const gx of [-29.5, 29.5]) decoBox(gx, 4.6, 0, 0.85, 9.2, 0.85, G.metalTex, 2, 0x334155, 0.6);
    decoBox(0, 8.75, 0, 2.4, 0.55, 1.3, hazardTex, 1, 0xfacc15, 0.55);

    // Tall Corner Dockyard Floodlight Towers with warm spotlights
    const flPoleM = getMat(G.metalTex, 0x334155, 0.6, 0.5);
    const flGlowM = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    for (const [fx, fz] of [[-28.5, -38.5], [28.5, -38.5], [-28.5, 38.5], [28.5, 38.5]]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 10.5, 8), flPoleM);
      mast.position.set(fx, 5.25, fz); mast.castShadow = true; mapGroup.add(mast);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.35), flPoleM);
      bar.position.set(fx, 10.5, fz); bar.rotation.y = Math.atan2(-fx, -fz); mapGroup.add(bar);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.32, 0.14), flGlowM);
      lamp.position.set(fx - Math.sign(fx) * 0.15, 10.42, fz - Math.sign(fz) * 0.15);
      lamp.rotation.y = Math.atan2(-fx, -fz); mapGroup.add(lamp);
      if (!isTouch) {
        const pl = new THREE.PointLight(0xfde68a, 0.65, 38);
        pl.position.set(fx - Math.sign(fx) * 1.2, 9.8, fz - Math.sign(fz) * 1.2);
        mapGroup.add(pl);
      }
    }

    // Parked Yellow/Black Forklifts & Wooden Pallet Stacks as realistic waist-high cover
    const addForklift = (x, z, ry) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z); g.rotation.y = ry;
      const yM = getMat(G.metalTex, 0xeab308, 0.45, 0.35), dM = getMat(G.metalTex, 0x1e293b, 0.75, 0.3);
      const tireM = getMat(asphaltTex, 0x0f172a, 0.95, 0), forkM = getMat(G.metalTex, 0x64748b, 0.4, 0.6);
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.78, 1.95), yM); body.position.set(0, 0.56, -0.2);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.25, 0.8), dM); hood.position.set(0, 1.04, -0.55);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 1.35), dM); roof.position.set(0, 1.92, -0.15);
      const mastL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.95, 0.12), dM); mastL.position.set(-0.36, 1.02, 0.84);
      const mastR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.95, 0.12), dM); mastR.position.set(0.36, 1.02, 0.84);
      const fL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.05), forkM); fL.position.set(-0.32, 0.14, 1.35);
      const fR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.05), forkM); fR.position.set(0.32, 0.14, 1.35);
      const pal = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 1.05), getMat(plankT, 0xb45309, 0.9)); pal.position.set(0, 0.24, 1.38);
      g.add(body, hood, roof, mastL, mastR, fL, fR, pal);
      for (const [px, pz] of [[-0.5, -0.75], [0.5, -0.75], [-0.5, 0.45], [0.5, 0.45]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.06), dM);
        post.position.set(px, 1.46, pz); g.add(post);
      }
      for (const [wx, wz, r] of [[-0.62, -0.72, 0.24], [0.62, -0.72, 0.24], [-0.62, 0.56, 0.28], [0.62, 0.56, 0.28]]) {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.18, 10), tireM);
        wh.rotation.z = Math.PI / 2; wh.position.set(wx, r, wz); g.add(wh);
      }
      for (const hx of [-0.36, 0.36]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.06), flGlowM);
        hl.position.set(hx, 0.92, 0.78); g.add(hl);
      }
      g.traverse(c => { if (c.isMesh) { c.castShadow = c.receiveShadow = true; solids.push(c); } });
      mapGroup.add(g);
      const bw = Math.abs(Math.sin(ry)) > 0.5 ? 1.25 : 0.75;
      const bd = Math.abs(Math.sin(ry)) > 0.5 ? 0.75 : 1.25;
      cols.push({ x0: x - bw, x1: x + bw, z0: z - bd, z1: z + bd, y0: 0, h: 1.95 });
    };
    addForklift(-9.2, -10.5, 0.42);
    addForklift(9.2, 10.5, -2.72);
    addForklift(-12.5, 29, 1.25);
    addForklift(12.5, -29, -1.85);

    // Side Jump Pads (no floating flags)
    addJP(-24.5, 0);
    addJP(24.5, 0);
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
    const count = G.map === 'shoothouse' ? 4 : (G.map === 'cargo' ? 6 : 8);
    let bs = G.map === 'shoothouse' ? 1337 : (G.map === 'cargo' ? 2026 : 4242);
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
    } else if (id === 'cargo') {
      const gr = g.createLinearGradient(0, 0, 0, 120);
      gr.addColorStop(0, '#1e293b'); gr.addColorStop(1, '#334155');
      g.fillStyle = gr; g.fillRect(0, 0, 240, 120);
      g.fillStyle = '#b91c1c'; g.fillRect(26, 36, 52, 48);
      g.fillStyle = '#1d4ed8'; g.fillRect(162, 36, 52, 48);
      g.fillStyle = '#c2410c'; g.fillRect(96, 48, 48, 28);
      g.fillStyle = '#facc15'; g.fillRect(18, 20, 204, 6);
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
    const isCargo = mapId === 'cargo';
    scene.environment = isCargo ? skyEnvDay : skyEnvSunset;
    const sky = new THREE.Mesh(skyGeo, isCargo ? skyMatDay : skyMatSunset);
    sky.userData.noMerge = true;
    mapGroup.add(sky);
    if (mapId === 'shoothouse') buildShootHouse();
    else if (mapId === 'cargo') buildCargo();
    else buildRuins();
    if (G.setAmbientMap) G.setAmbientMap(mapId);
    mergeStaticMapMeshes();
    G.spawnBarrels();
  };

  G.loadMap(localStorage.getItem('arena_map') || 'ruins');
})();
