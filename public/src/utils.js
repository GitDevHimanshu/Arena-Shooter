(() => {
  const G = (window.Game = window.Game || {});
  G.DIFFS = {
    easy: { label: 'Easy', hp: 0.75, dmg: 0.7, spd: 0.85, sc: 0.8 },
    normal: { label: 'Normal', hp: 1, dmg: 1, spd: 1, sc: 1 },
    hard: { label: 'Hard', hp: 1.35, dmg: 1.35, spd: 1.15, sc: 1.5 }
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

  G.groundAt = (p, r, feetY) => {
    let gy = 0;
    for (let i = 0; i < G.cols.length; i++) {
      const c = G.cols[i];
      if (c.h < 8 && p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r && feetY >= c.h - 0.55) {
        if (c.h > gy) gy = c.h;
      }
    }
    return gy;
  };

  G.ceilAt = (p, r, feetY) => {
    let cy = 1e9;
    for (let i = 0; i < G.cols.length; i++) {
      const c = G.cols[i];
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
    for (let i = 0; i < G.cols.length; i++) {
      const c = G.cols[i];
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
    for (let i = 0; i < G.cols.length; i++) {
      const c = G.cols[i];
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
