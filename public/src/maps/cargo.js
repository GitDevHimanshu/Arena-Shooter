(() => {
  const G = window.Game;

  G.registerMap('cargo', {
    label: 'Cargo Yard',
    desc: '64×84 CS-style shipping containers & gantry',
    hx: 32,
    hz: 42,
    env: 'day',
    sky: 'day',
    thumb(g) {
      const gr = g.createLinearGradient(0, 0, 0, 120);
      gr.addColorStop(0, '#1e293b'); gr.addColorStop(1, '#334155');
      g.fillStyle = gr; g.fillRect(0, 0, 240, 120);
      g.fillStyle = '#b91c1c'; g.fillRect(26, 36, 52, 48);
      g.fillStyle = '#1d4ed8'; g.fillRect(162, 36, 52, 48);
      g.fillStyle = '#c2410c'; g.fillRect(96, 48, 48, 28);
      g.fillStyle = '#facc15'; g.fillRect(18, 20, 204, 6);
    },
    build(W) {
      const {
        R, tex, cols, solids, mapGroup, hemi, sun, isTouch,
        addFloor, box, decoBox, strip, addJP, addBarricade, getMat,
        texs: { ruinsFloor, plankT, hazardTex }
      } = W;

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
      W.scene.fog.color.setHex(0xd6c3a5); W.scene.fog.near = 56; W.scene.fog.far = 230;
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

      const waterStrip = new THREE.Mesh(new THREE.PlaneGeometry(200, 440), getMat(G.metalTex, 0x0284c7, 0.2, 0.35));
      waterStrip.rotation.x = -Math.PI / 2; waterStrip.position.set(132, -1.05, 0);
      waterStrip.userData.noMerge = true;
      mapGroup.add(waterStrip);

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

      // Concrete Pier Retaining Skirt & Natural Physical Dock Guardrails / Hazard Curbs
      const pierM = getMat(asphaltTex, 0x475569, 0.9);
      for (const [px, pz, pw, pd] of [[0, -42.4, 65.6, 0.8], [0, 42.4, 65.6, 0.8], [-32.4, 0, 0.8, 85.6], [32.4, 0, 0.8, 85.6]]) {
        const sk = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.5, pd), pierM);
        sk.position.set(px, -0.65, pz); mapGroup.add(sk);
      }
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

      // Distant Harbor Scenery out on the Water (Moored Cargo Ship + Port Cranes)
      const addShipMesh = (x, y, z, w, h, d, col) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), getMat(G.metalTex, col, 0.7, 0.25));
        m.position.set(x, y, z); mapGroup.add(m);
      };
      addShipMesh(68, 0.6, -12, 14, 4.8, 56, 0x1e293b);
      addShipMesh(68, 3.3, -12, 13.6, 0.8, 54, 0x991b1b);
      addShipMesh(68, 7.2, 8, 11, 7.0, 9, 0xe2e8f0);
      addShipMesh(65, 5.2, -16, 4.2, 3.2, 9, 0xb91c1c);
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

      const addCont = (x, y, z, col, longZ = true) => {
        const w = longZ ? 3.0 : 7.0, d = longZ ? 7.0 : 3.0;
        box(x, z, w, 2.6, d, contTex, 2, col, y, 0.58, 0.35);
      };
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

      // A few small, narrow angled wooden plank bridges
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
          addCont(xBase - 1.6, 0, sz * 15, sz > 0 ? C_RED : C_BLU, true);
          addCont(xBase + 1.6, 0, sz * 15, sz > 0 ? C_SL : C_ORG, true);
          addCrate(xBase, 2.6, sz * 15, 1.35);
          for (let st = 0; st < 10; st++) {
            box(xBase, sz * (24.0 - st * 0.6), 3.4, 0.26 * (st + 1), 0.64, G.metalTex, 2, st % 2 ? 0x64748b : 0x475569, 0, 0.6, 0.35);
          }
        }
        box(xBase, 0, 3.4, 0.28, 23.2, G.metalTex, 2, 0x475569, 2.34, 0.55, 0.4);
        box(xBase - sx * 1.58, 0, 0.2, 0.9, 23, G.metalTex, 2, 0xf59e0b, 2.62, 0.5, 0.4);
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

      // Single clean overhead steel gantry crane at Z = 0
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

      // Side Jump Pads
      addJP(-24.5, 0);
      addJP(24.5, 0);
    }
  });
})();
