(() => {
  const G = (window.Game = window.Game || {});
  G.DIFFS = {
    easy: { label: 'Easy', hp: 0.75, dmg: 0.7, spd: 0.85, sc: 0.8, acc: 0.11, cd: 1.65, drop: 0.46, startHp: 125 },
    normal: { label: 'Normal', hp: 1, dmg: 1, spd: 1, sc: 1, acc: 0.065, cd: 1.28, drop: 0.34, startHp: 100 },
    hard: { label: 'Hard', hp: 1.35, dmg: 1.35, spd: 1.15, sc: 1.5, acc: 0.03, cd: 1.0, drop: 0.22, startHp: 80 }
  };
  G.MODES = {
    endless: { label: 'Endless' },
    blitz: { label: '3-Min Blitz' },
    boss: { label: 'Boss Rush' }
  };
  G.diff = localStorage.getItem('arena_diff') || 'normal';
  G.mode = localStorage.getItem('arena_mode') || 'endless';
  if (!G.MODES[G.mode]) { G.mode = 'endless'; localStorage.setItem('arena_mode', 'endless'); }
  G.$ = id => document.getElementById(id);
  G.R = (a, b) => a + Math.random() * (b - a);
  G.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  G.V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

  // Reusable scratch vectors to eliminate per-frame allocations
  G.tA = G.V();
  G.tB = G.V();
  G.tC = G.V();

  G.tex = (w, draw, rep) => {
    const c = document.createElement('canvas');
    c.width = c.height = w;
    draw(c.getContext('2d'), w);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (rep) t.repeat.set(rep, rep);
    t.anisotropy = 4;
    return t;
  };

  // Shared collision & raycast target arrays
  G.cols = [];
  G.solids = [];
  G.hitTargets = [];
  G.rebuildTargets = () => {
    const out = G.hitTargets;
    out.length = 0;
    for (let i = 0; i < G.solids.length; i++) out.push(G.solids[i]);
    if (G.E) {
      for (let i = 0; i < G.E.length; i++) {
        const parts = G.E[i].parts;
        for (let j = 0; j < parts.length; j++) out.push(parts[j]);
      }
    }
    if (G.net && G.net.remotes) {
      for (const r of G.net.remotes.values()) {
        for (let j = 0; j < r.parts.length; j++) out.push(r.parts[j]);
      }
    }
    return out;
  };

  // 2D Uniform Spatial Hash Grid for O(1) collider lookups
  const CELL = 8, _grid = new Map(), _qOut = [];
  let _qStamp = 0;

  G.buildColGrid = () => {
    _grid.clear();
    for (let i = 0; i < G.cols.length; i++) {
      const c = G.cols[i];
      const gx0 = Math.floor(c.x0 / CELL), gx1 = Math.floor(c.x1 / CELL);
      const gz0 = Math.floor(c.z0 / CELL), gz1 = Math.floor(c.z1 / CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = gx * 100003 + gz;
          let arr = _grid.get(key);
          if (!arr) { arr = []; _grid.set(key, arr); }
          arr.push(c);
        }
      }
    }
  };

  function queryCols(x0, z0, x1, z1) {
    if (!_grid.size) return G.cols;
    _qStamp++;
    _qOut.length = 0;
    const gx0 = Math.floor(x0 / CELL), gx1 = Math.floor(x1 / CELL);
    const gz0 = Math.floor(z0 / CELL), gz1 = Math.floor(z1 / CELL);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const arr = _grid.get(gx * 100003 + gz);
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const c = arr[i];
          if (c._qid !== _qStamp) { c._qid = _qStamp; _qOut.push(c); }
        }
      }
    }
    return _qOut;
  }

  G.groundAt = (p, r, feetY) => {
    let gy = 0;
    const list = queryCols(p.x - r, p.z - r, p.x + r, p.z + r);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.h < 8 && p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r && feetY >= c.h - 0.55) {
        if (c.h > gy) gy = c.h;
      }
    }
    return gy;
  };

  G.ceilAt = (p, r, feetY) => {
    let cy = 1e9;
    const list = queryCols(p.x - r, p.z - r, p.x + r, p.z + r);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.y0 > feetY + 0.35 && p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r && c.y0 < cy) {
        cy = c.y0;
      }
    }
    return cy;
  };

  G.clampToMap = (p, r = 0.6) => {
    const lx = Math.max(2, (G.halfX || 48) - r - 0.5);
    const lz = Math.max(2, (G.halfZ || 48) - r - 0.5);
    p.x = G.clamp(p.x, -lx, lx);
    p.z = G.clamp(p.z, -lz, lz);
    return p;
  };

  G.resolve = (p, r, feetY = 0) => {
    G.clampToMap(p, r);
    const list = queryCols(p.x - r, p.z - r, p.x + r, p.z + r);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (feetY >= c.h - 0.55 || (c.y0 && feetY + 1.7 <= c.y0)) continue;
      const cx = G.clamp(p.x, c.x0, c.x1), cz = G.clamp(p.z, c.z0, c.z1);
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 0) { p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
        else p.x = c.x1 + r;
      }
    }
    G.clampToMap(p, r);
  };

  // Fast 2D slab ray-vs-AABB line-of-sight check (replaces 3D triangle raycast for AI)
  G.hasLOS = (x0, z0, x1, z1) => {
    const dx = x1 - x0, dz = z1 - z0;
    const invX = dx !== 0 ? 1 / dx : 1e9, invZ = dz !== 0 ? 1 / dz : 1e9;
    const list = queryCols(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1));
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.h < 1.45 || (c.y0 && c.y0 > 1.7)) continue;
      const tx1 = (c.x0 - x0) * invX, tx2 = (c.x1 - x0) * invX;
      let tmin = Math.min(tx1, tx2), tmax = Math.max(tx1, tx2);
      const tz1 = (c.z0 - z0) * invZ, tz2 = (c.z1 - z0) * invZ;
      tmin = Math.max(tmin, Math.min(tz1, tz2));
      tmax = Math.min(tmax, Math.max(tz1, tz2));
      if (tmax >= Math.max(0, tmin) && tmin < 1) return false;
    }
    return true;
  };
})();
