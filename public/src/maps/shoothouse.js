(() => {
  const G = window.Game;

  G.registerMap('shoothouse', {
    label: 'Tactical Shoot House',
    desc: '44×64 Indoor 1v1 CQB',
    hx: 22,
    hz: 32,
    env: 'sunset',
    sky: 'sunset',
    thumb(g) {
      const gr = g.createLinearGradient(0, 0, 0, 120);
      gr.addColorStop(0, '#0f172a'); gr.addColorStop(1, '#1e293b');
      g.fillStyle = gr; g.fillRect(0, 0, 240, 120);
      g.strokeStyle = '#38bdf8'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(120, 10); g.lineTo(120, 110); g.stroke();
      g.strokeStyle = '#f59e0b'; g.lineWidth = 2;
      g.strokeRect(24, 18, 192, 84);
      g.fillStyle = '#475569'; g.fillRect(96, 44, 48, 32);
      g.fillStyle = '#b45309'; g.fillRect(36, 52, 34, 16); g.fillRect(170, 52, 34, 16);
    },
    build(W) {
      const {
        tex, cols, solids, mapGroup, hemi, sun, isTouch, shootLights,
        addFloor, addWalls, box, decoBox, strip, addJP, addBarricade, getMat,
        texs: { shFloorTex, shWallTex, hazardTex, targetTex, plankT }
      } = W;

      // 44x64 Indoor CS:GO-style 1v1 CQB Training Range, symmetrical across Z=0
      addFloor(44, 64, 0xcbd5e1, shFloorTex, 0.68, 0.16);
      addWalls(22, 32, 0x94a3b8, shWallTex, 0.65);
      W.scene.fog.color.setHex(0x090d16); W.scene.fog.near = 16; W.scene.fog.far = 88;
      hemi.color.setHex(0x64748b); hemi.groundColor.setHex(0x090d16); hemi.intensity = 0.34;
      sun.intensity = 0;

      // Industrial ceiling, structural steel roof trusses & suspended light fixtures with hanging rods + haze cones
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(46, 66), getMat(shWallTex, 0x1e293b, 0.9, 0.3));
      ceil.position.y = 8.0; ceil.rotation.x = Math.PI / 2; mapGroup.add(ceil);
      const coneGeo = new THREE.CylinderGeometry(2.8, 5.4, 5.4, 12, 1, true);
      for (const lz of [-21, -7, 7, 21]) {
        decoBox(0, 7.75, lz, 44, 0.5, 0.45, G.metalTex, 2, 0x0f172a, 0.7);
        decoBox(0, 7.35, lz, 18, 0.18, 0.9, G.metalTex, 2, 0x1e293b, 0.5);
        for (const rx of [-7.5, 7.5]) decoBox(rx, 7.6, lz, 0.08, 0.65, 0.08, G.metalTex, 1, 0x475569, 0.5);
        const lm = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
        const lMesh = new THREE.Mesh(new THREE.BoxGeometry(16, 0.12, 0.65), lm);
        lMesh.position.set(0, 7.22, lz);
        lMesh.userData.noMerge = true;
        mapGroup.add(lMesh);
        solids.push(lMesh);
        const cone = new THREE.Mesh(
          coneGeo,
          new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.042, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
        );
        cone.position.set(0, 4.45, lz);
        cone.scale.set(1.65, 1, 0.45);
        cone.userData.noMerge = true;
        mapGroup.add(cone);
        const baseInt = isTouch ? 1.15 : 1.35;
        const pl = new THREE.PointLight(0xe0f2fe, baseInt, 36);
        pl.position.set(0, 6.7, lz); mapGroup.add(pl);
        const sl = { mesh: lMesh, mat: lm, pl, cone, baseInt, pos: { x: 0, y: 7.2, z: lz }, offT: 0 };
        lMesh.userData.shootLight = sl;
        shootLights.push(sl);
      }

      // Overhead galvanized ventilation ducts, mesh cable trays & industrial wall piping
      for (const dx of [-13.5, 13.5]) {
        decoBox(dx, 7.4, 0, 1.4, 0.7, 62, G.metalTex, 3, 0x64748b, 0.45);
        const trayX = dx - Math.sign(dx) * 1.9;
        decoBox(trayX, 7.45, 0, 0.65, 0.08, 62, G.metalTex, 2, 0x334155, 0.55);
        decoBox(trayX, 7.52, 0, 0.28, 0.06, 62, G.metalTex, 2, 0x0f172a, 0.8);
      }
      const pGeo = new THREE.CylinderGeometry(0.14, 0.14, 62, 8);
      const pYel = getMat(G.metalTex, 0xeab308, 0.45, 0.4), pRed = getMat(G.metalTex, 0xdc2626, 0.45, 0.4);
      for (const cx of [-21.4, 21.4]) {
        const py = new THREE.Mesh(pGeo, pYel); py.rotation.x = Math.PI / 2; py.position.set(cx, 4.6, 0); mapGroup.add(py);
        const pr = new THREE.Mesh(pGeo, pRed); pr.rotation.x = Math.PI / 2; pr.position.set(cx, 5.1, 0); mapGroup.add(pr);
      }
      const extGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.55, 8);
      for (const [ex, ez] of [[-21.2, -12], [21.2, 12], [-21.2, 24], [21.2, -24]]) {
        const ext = new THREE.Mesh(extGeo, pRed); ext.position.set(ex, 1.35, ez); mapGroup.add(ext);
        decoBox(ex, 1.55, ez + (ez > 0 ? -1.4 : 1.4), 0.18, 0.65, 0.48, G.metalTex, 1, 0x475569, 0.55);
      }

      // Heavy steel roll-up bay door frames behind spawns & angled catwalk support struts
      for (const sz of [-1, 1]) {
        decoBox(0, 1.9, sz * 31.85, 8.2, 3.8, 0.25, shWallTex, 2, 0x475569, 0.55);
        decoBox(0, 3.9, sz * 31.7, 8.8, 0.35, 0.45, hazardTex, 2, 0xffffff, 0.65);
      }
      for (const sx of [-1, 1]) {
        for (const cz of [-8, 0, 8]) {
          decoBox(sx * 17.8, 0.6, cz, 0.22, 1.2, 0.22, G.metalTex, 1, 0x334155, 0.55);
        }
      }

      // Signature Arena Jump Pads in side lanes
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
        box(-1.95, sz * 2.8, 1.6, 1.05, 0.55, G.metalTex, 2, 0x38bdf8, 1.5, 0.45, 0.5);
        box(1.95, sz * 2.8, 1.6, 1.05, 0.55, G.metalTex, 2, 0x38bdf8, 1.5, 0.45, 0.5);
        for (let st = 0; st < 6; st++) {
          box(0, sz * (6.3 - st * 0.6), 2.8, 0.25 * (st + 1), 0.6, G.metalTex, 2, st % 2 ? 0x475569 : 0x334155, 0, 0.65, 0.25);
        }
      }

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
        addSign('SHOOT HOUSE // 01', '#0f172a', '#38bdf8', 0, 5.2, sz * 31.8, 9, 2.2, 0, sz > 0 ? Math.PI : 0);
        addSign('LANE A', 'rgba(15,23,42,0.75)', '#f59e0b', -14, 0.03, sz * 18.5, 3.2, 1.4, -Math.PI / 2, sz > 0 ? 0 : Math.PI);
        addSign('MID', 'rgba(15,23,42,0.75)', '#38bdf8', 0, 0.03, sz * 14.5, 2.6, 1.4, -Math.PI / 2, sz > 0 ? 0 : Math.PI);
        addSign('LANE B', 'rgba(15,23,42,0.75)', '#f59e0b', 14, 0.03, sz * 18.5, 3.2, 1.4, -Math.PI / 2, sz > 0 ? 0 : Math.PI);

        box(-7.5, sz * 11, 5.2, 3.4, 0.75, shWallTex, 2, 0x94a3b8, 0, 0.65);
        box(7.5, sz * 11, 5.2, 3.4, 0.75, shWallTex, 2, 0x94a3b8, 0, 0.65);
        box(-14.2, sz * 5.5, 4.6, 3.4, 0.75, plankT, 2, 0xb45309, 0, 0.9);
        box(14.2, sz * 5.5, 4.6, 3.4, 0.75, plankT, 2, 0xb45309, 0, 0.9);
        addBarricade(-10.2, sz * 5.5, 3.4, 2.5, 0.65);
        addBarricade(10.2, sz * 5.5, 3.4, 2.5, 0.65);

        for (const tx of [-14.2, 14.2]) {
          const tb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.5, 0.12), tgtMat);
          tb.position.set(tx, 1.7, sz * 6.0); tb.castShadow = true; mapGroup.add(tb); solids.push(tb);
        }

        box(-13.8, sz * 16, 4.0, 1.12, 0.82, shWallTex, 2, 0x64748b, 0, 0.72);
        decoBox(-13.8, 1.14, sz * 16, 4.05, 0.12, 0.86, hazardTex, 1.5, 0xffffff, 0.7);
        box(13.8, sz * 16, 4.0, 1.12, 0.82, shWallTex, 2, 0x64748b, 0, 0.72);
        decoBox(13.8, 1.14, sz * 16, 4.05, 0.12, 0.86, hazardTex, 1.5, 0xffffff, 0.7);
        addTireStack(-16.1, sz * 16);
        addTireStack(16.1, sz * 16);
        addTireStack(-3.8, sz * 14.5);
        addTireStack(3.8, sz * 14.5);

        box(-5.2, sz * 21.5, 2.6, 1.45, 2.2, G.metalTex, 2, 0x64748b, 0, 0.5, 0.4);
        box(5.2, sz * 21.5, 2.6, 1.45, 2.2, G.metalTex, 2, 0x64748b, 0, 0.5, 0.4);
        box(0, sz * 19.5, 2.8, 1.15, 1.1, hazardTex, 1.5, 0xffffff, 0, 0.75);
        addSign(sz > 0 ? 'SPAWN 01' : 'SPAWN 02', 'rgba(15,23,42,0.8)', '#e2e8f0', 0, 0.03, sz * 26, 4.4, 1.6, -Math.PI / 2, sz > 0 ? 0 : Math.PI);
      }

      // Yellow/black steel safety bollards guarding center deck & catwalk stair entrances
      const bolGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.92, 10);
      const bolCapGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.14, 10);
      const bolCapM = getMat(G.metalTex, 0x0f172a, 0.6, 0.4);
      const addBollard = (bx, bz) => {
        const b = new THREE.Mesh(bolGeo, pYel); b.position.set(bx, 0.46, bz); b.castShadow = true; mapGroup.add(b); solids.push(b);
        const c = new THREE.Mesh(bolCapGeo, bolCapM); c.position.set(bx, 0.92, bz); mapGroup.add(c);
        cols.push({ x0: bx - 0.15, x1: bx + 0.15, z0: bz - 0.15, z1: bz + 0.15, y0: 0, h: 1.0 });
      };
      for (const sz of [-1, 1]) {
        addBollard(-1.7, sz * 6.8); addBollard(1.7, sz * 6.8);
        addBollard(-17.1, sz * 13.8); addBollard(17.1, sz * 13.8);
      }

      for (const sx of [-19.2, 19.2]) box(sx, 0, 1.6, 1.05, 1.4, G.metalTex, 2, 0x475569, 1.5, 0.5, 0.4);
    }
  });
})();
