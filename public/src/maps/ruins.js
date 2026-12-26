(() => {
  const G = window.Game;

  G.registerMap('ruins', {
    label: 'Overgrown Ruins',
    desc: '136×136 Temple, arches & towers',
    hx: 68,
    hz: 68,
    env: 'sunset',
    sky: 'sunset',
    thumb(g) {
      const gr = g.createLinearGradient(0, 0, 0, 120);
      gr.addColorStop(0, '#fb923c'); gr.addColorStop(0.55, '#fde68a'); gr.addColorStop(1, '#57534e');
      g.fillStyle = gr; g.fillRect(0, 0, 240, 120);
      g.fillStyle = '#a8a29e';
      g.fillRect(96, 36, 48, 48); g.fillRect(42, 46, 18, 28); g.fillRect(180, 46, 18, 28);
      g.fillStyle = '#4d7c0f';
      g.beginPath(); g.arc(32, 26, 14, 0, Math.PI * 2); g.arc(208, 92, 14, 0, Math.PI * 2); g.fill();
    },
    build(W) {
      const {
        R, tex, cols, mapGroup, hemi, sun, isTouch,
        addFloor, box, decoBox, addTree, addBrazier, addBanner, addJP, addBarricade, getMat,
        texs: { mossStone, ruinsFloor, plankT, crateT }
      } = W;

      // 136x136 Golden-Hour Overgrown Ruins with wide >=6m bot-safe lanes & open valley scenery
      addFloor(136, 136, 0xd6d3d1, ruinsFloor, 0.95);
      W.scene.fog.color.setHex(0xfb923c); W.scene.fog.near = 42; W.scene.fog.far = 200;
      hemi.color.setHex(0xfdba74); hemi.groundColor.setHex(0x2e1065); hemi.intensity = 0.55;
      sun.position.set(-65, 13, -45);
      sun.color.setHex(0xff8c42); sun.intensity = 0.82;

      // Expansive mixed valley outside the temple: sunlit desert sand, green overgrowth & swamp marshland (y = -0.35)
      const outerRuinsTex = tex(512, (g, sz) => {
        g.fillStyle = '#b9a275'; g.fillRect(0, 0, sz, sz);
        for (let i = 0; i < 28; i++) {
          g.fillStyle = i % 2 ? 'rgba(218,192,142,0.38)' : 'rgba(176,144,96,0.32)';
          g.beginPath(); g.ellipse(R(0, sz), R(0, sz), R(35, 95), R(22, 65), R(0, 3), 0, Math.PI * 2); g.fill();
        }
        for (let i = 0; i < 36; i++) {
          g.fillStyle = i % 2 ? 'rgba(116,148,72,0.52)' : 'rgba(92,126,56,0.48)';
          g.beginPath(); g.ellipse(R(0, sz), R(0, sz), R(24, 75), R(18, 55), R(0, 3), 0, Math.PI * 2); g.fill();
        }
        for (let i = 0; i < 10; i++) {
          const sx = R(40, sz - 40), sy = R(40, sz - 40), rx = R(18, 42), ry = R(12, 30);
          g.fillStyle = 'rgba(94,78,56,0.55)';
          g.beginPath(); g.ellipse(sx, sy, rx + 8, ry + 6, 0.3, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(54,88,76,0.72)';
          g.beginPath(); g.ellipse(sx, sy, rx, ry, 0.3, 0, Math.PI * 2); g.fill();
        }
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

      // Mostly solid 6.2m ruined perimeter walls with narrow 8m broken breaches so outside scenery peeks through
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

      // Surrounding Forest Trees, Mossy Boulders & Distant Ancient Indian-Style Temple Ruins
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
      [[-9, -9], [9, -9], [-9, 9], [9, 9]].forEach(([x, z]) => {
        addBrazier(x, z, 0.4);
        if (!isTouch) {
          const tl = new THREE.PointLight(0xff7b29, 0.75, 18);
          tl.position.set(x, 2.3, z); mapGroup.add(tl);
        }
      });

      // Mossy overgrowth strips & weathered stone rubble at wall breaches and pillar bases
      for (const sz of [-1, 1]) {
        for (const bx of [-35, 35]) {
          decoBox(bx - 2.2, 2.25, sz * 67.6, 2.4, 0.7, 1.3, mossStone, 2, 0x78716c);
          decoBox(bx + 2.4, 2.1, sz * 67.6, 2.0, 0.5, 1.2, mossStone, 2, 0x9ca3af);
          decoBox(bx, 0.12, sz * 65.8, 7.5, 0.24, 2.6, ruinsFloor, 2, 0x4d7c0f);
        }
        decoBox(0, 0.03, sz * 28, 52, 0.06, 3.6, ruinsFloor, 6, 0x5c7a38);
      }
      for (const sx of [-1, 1]) {
        for (const bz of [-35, 35]) {
          decoBox(sx * 67.6, 2.25, bz - 2.2, 1.3, 0.7, 2.4, mossStone, 2, 0x78716c);
          decoBox(sx * 67.6, 2.1, bz + 2.4, 1.2, 0.5, 2.0, mossStone, 2, 0x9ca3af);
          decoBox(sx * 65.8, 0.12, bz, 2.6, 0.24, 7.5, ruinsFloor, 2, 0x4d7c0f);
        }
      }

      // 4 Corner Watchtowers with wide clearance, architectural trim, crouch parapets, jump pads & banners
      [[-46, -46, 1, 0xef4444], [46, -46, -1, 0xfacc15], [-46, 46, 1, 0x22c55e], [46, 46, -1, 0x38bdf8]].forEach(([x, z, dir, col]) => {
        box(x, z, 9, 3.2, 9, mossStone, 3, 0xb5b0a8, 0, 0.95);
        decoBox(x, 3.1, z, 9.5, 0.3, 9.5, mossStone, 3, 0x78716c);
        decoBox(x, 0.2, z, 9.6, 0.4, 9.6, mossStone, 3, 0x78716c);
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

      // Outer flank Ruin Gates (tall stone archways — walkable through the center, too tall to perch on)
      [[-50, -20, 2.2, 4.8, 9], [50, 20, 2.2, 4.8, 9], [-50, 20, 2.2, 4.8, 9], [50, -20, 2.2, 4.8, 9],
      [-20, -48, 9, 4.8, 2.2], [20, 48, 9, 4.8, 2.2], [-20, 48, 9, 4.8, 2.2], [20, -48, 9, 4.8, 2.2]].forEach(([x, z, w, h, d]) => {
        const alongX = w > d;
        const span = alongX ? w : d, thick = alongX ? d : w, off = span * 0.5 - thick * 0.5;
        for (const s of [-1, 1]) {
          const px = alongX ? x + s * off : x, pz = alongX ? z : z + s * off;
          box(px, pz, thick, h, thick, mossStone, 2.5, 0x9ca3af, 0, 0.95);
          decoBox(px, 0.25, pz, thick + 0.45, 0.5, thick + 0.45, mossStone, 2, 0x78716c);
          decoBox(px, h - 0.22, pz, thick + 0.45, 0.44, thick + 0.45, mossStone, 2, 0x78716c);
          decoBox(alongX ? px - s * (thick * 0.65) : px, h - 1.35, alongX ? pz : pz - s * (thick * 0.65), alongX ? 0.9 : thick * 0.9, 0.7, alongX ? thick * 0.9 : 0.9, mossStone, 2, 0x9ca3af);
        }
        box(x, z, alongX ? span : thick, 1.15, alongX ? thick : span, mossStone, 3, 0xa8a29e, h - 1.15, 0.95);
        decoBox(x, h + 0.16, z, (alongX ? span : thick) + 0.5, 0.32, (alongX ? thick : span) + 0.5, mossStone, 3, 0x78716c);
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
  });
})();
