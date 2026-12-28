(() => {
  const G = window.Game;
  const { $, R, clamp, V, scene, cam, tA, tB } = G;

  // Per-weapon 3D models
  const gun = (G.gun = new THREE.Group());
  const gP = (geo, mat, x, y, z, par, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.userData.baseMat = mat;
    m.position.set(x, y, z); m.rotation.x = rx; par.add(m); return m;
  };
  const mDark = new THREE.MeshStandardMaterial({ map: G.metalTex, bumpMap: G.metalTex, bumpScale: 0.015, color: 0x334155, roughness: 0.4, metalness: 0.55 });
  const mSteel = new THREE.MeshStandardMaterial({ map: G.metalTex, bumpMap: G.metalTex, bumpScale: 0.015, color: 0x94a3b8, roughness: 0.3, metalness: 0.65 });
  const mWood = new THREE.MeshStandardMaterial({ map: G.woodTex, bumpMap: G.woodTex, bumpScale: 0.02, color: 0xb45309, roughness: 0.78 });
  const mCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const mOlive = new THREE.MeshStandardMaterial({ color: 0x3f4d36, roughness: 0.6 });
  const mGold = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const mScopeGlass = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.05, metalness: 0.85, transparent: true, opacity: 0.42, emissive: 0x0284c7, emissiveIntensity: 0.35 });
  const mGlove = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
  const mSleeve = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
  G.applyCharCosmetics = ch => {
    if (!ch) return;
    if (ch.suit) {
      mSleeve.color.setHex(ch.suit).multiplyScalar(0.95);
      mGlove.color.setHex(0x1e293b).lerp(mSleeve.color, 0.28);
    }
    if (ch.visor) mCyan.color.setHex(ch.visor);
  };
  const addHand = (par, x, y, z, sx = 1, rx = 0, ry = 0) => {
    const hg = new THREE.Group();
    hg.userData.isHand = true;
    hg.position.set(x, y, z); hg.rotation.set(rx, ry, 0);
    // Palm + curled fingers grip
    gP(new THREE.BoxGeometry(0.056, 0.05, 0.07), mGlove, 0, 0, 0, hg);
    gP(new THREE.BoxGeometry(0.058, 0.022, 0.036), mGlove, 0, -0.022, -0.018, hg, 0.45);
    // Articulated wrist + angled forearm sleeve + glowing skin cuff stripe
    const arm = new THREE.Group();
    arm.position.set(0.018 * sx, -0.022, 0.095);
    arm.rotation.set(0.24, -0.18 * sx, 0);
    gP(new THREE.CylinderGeometry(0.032, 0.038, 0.22, 8), mSleeve, 0, 0, 0.03, arm, Math.PI / 2);
    gP(new THREE.CylinderGeometry(0.035, 0.035, 0.018, 8), mCyan, 0, 0, -0.04, arm, Math.PI / 2);
    if (sx < 0) {
      gP(new THREE.BoxGeometry(0.044, 0.014, 0.032), mDark, 0, 0.032, -0.05, arm);
      gP(new THREE.BoxGeometry(0.028, 0.006, 0.022), mCyan, 0, 0.039, -0.05, arm);
    }
    hg.add(arm);
    par.add(hg);
  };

  // 0: Tactical Pistol
  const mPistol = new THREE.Group();
  gP(new THREE.BoxGeometry(0.048, 0.055, 0.24), mDark, 0, 0.02, -0.04, mPistol);
  gP(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8), mSteel, 0, 0.02, -0.18, mPistol, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.042, 0.13, 0.06), mDark, 0, -0.07, 0.04, mPistol, -0.22);
  const pistolMag = gP(new THREE.BoxGeometry(0.03, 0.11, 0.045), mSteel, 0, -0.075, 0.04, mPistol, -0.22);
  pistolMag.userData.baseY = -0.075;
  const pistolBolt = gP(new THREE.BoxGeometry(0.05, 0.032, 0.24), mSteel, 0, 0.032, -0.04, mPistol);
  pistolBolt.userData.baseZ = -0.04;
  addHand(mPistol, 0, -0.075, 0.055, 1, -0.2);
  addHand(mPistol, -0.025, -0.095, 0.035, -1, -0.1, 0.35);

  // 1: Assault Rifle
  const mRifle = new THREE.Group();
  gP(new THREE.BoxGeometry(0.068, 0.088, 0.5), mDark, 0, 0, -0.1, mRifle);
  gP(new THREE.BoxGeometry(0.058, 0.065, 0.22), mSteel, 0, 0.005, -0.34, mRifle);
  gP(new THREE.CylinderGeometry(0.016, 0.016, 0.32, 8), mSteel, 0, 0.012, -0.46, mRifle, Math.PI / 2);
  const rifleMag = gP(new THREE.BoxGeometry(0.044, 0.16, 0.075), mDark, 0, -0.12, -0.11, mRifle, 0.2);
  rifleMag.userData.baseY = -0.12;
  const rifleBolt = gP(new THREE.BoxGeometry(0.032, 0.024, 0.06), mSteel, -0.036, 0.035, -0.02, mRifle);
  rifleBolt.userData.baseZ = -0.02;
  gP(new THREE.BoxGeometry(0.056, 0.16, 0.078), mWood, 0, -0.11, 0.08, mRifle, -0.2);
  gP(new THREE.BoxGeometry(0.05, 0.11, 0.18), mWood, 0, -0.02, 0.22, mRifle);
  gP(new THREE.BoxGeometry(0.038, 0.042, 0.09), mSteel, 0, 0.065, -0.05, mRifle);
  gP(new THREE.BoxGeometry(0.015, 0.015, 0.01), new THREE.MeshBasicMaterial({ color: 0xff3333 }), 0, 0.07, -0.06, mRifle);
  addHand(mRifle, 0, -0.11, 0.09, 1, -0.2);
  addHand(mRifle, -0.02, -0.035, -0.22, -1, 0.08, 0.35);

  // 1: Double-Barrel Shotgun (hinged break-action)
  const mShot = new THREE.Group();
  gP(new THREE.BoxGeometry(0.082, 0.078, 0.22), mWood, 0, -0.02, 0.08, mShot);
  gP(new THREE.BoxGeometry(0.068, 0.15, 0.09), mWood, 0, -0.11, 0.15, mShot, -0.35);
  const shotHinge = new THREE.Group();
  shotHinge.position.set(0, -0.01, -0.03);
  mShot.add(shotHinge);
  gP(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8), mSteel, -0.024, 0.03, -0.25, shotHinge, Math.PI / 2);
  gP(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 8), mSteel, 0.024, 0.03, -0.25, shotHinge, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.07, 0.05, 0.2), mWood, 0, -0.02, -0.16, shotHinge);
  addHand(mShot, 0, -0.11, 0.16, 1, -0.25);
  addHand(shotHinge, -0.015, -0.035, -0.18, -1, 0.08, 0.32);

  // 3: Sniper Rifle (with high-zoom scope & 2-round mag)
  const mSniper = new THREE.Group();
  const mBlue = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.4 });
  gP(new THREE.BoxGeometry(0.068, 0.085, 0.48), mBlue, 0, 0, -0.06, mSniper);
  gP(new THREE.CylinderGeometry(0.015, 0.018, 0.56, 8), mSteel, 0, 0.015, -0.52, mSniper, Math.PI / 2);
  const sniperMag = gP(new THREE.BoxGeometry(0.042, 0.09, 0.085), mDark, 0, -0.075, -0.08, mSniper);
  sniperMag.userData.baseY = -0.075;
  const sniperBolt = gP(new THREE.BoxGeometry(0.045, 0.024, 0.05), mSteel, 0.035, 0.035, 0.02, mSniper);
  sniperBolt.userData.baseZ = 0.02;
  gP(new THREE.CylinderGeometry(0.026, 0.022, 0.24, 10), mDark, 0, 0.085, -0.06, mSniper, Math.PI / 2);
  gP(new THREE.CylinderGeometry(0.028, 0.028, 0.02, 10), mCyan, 0, 0.085, -0.18, mSniper, Math.PI / 2);
  gP(new THREE.CylinderGeometry(0.02, 0.02, 0.006, 12), mScopeGlass, 0, 0.085, 0.061, mSniper, Math.PI / 2);
  gP(new THREE.CylinderGeometry(0.024, 0.024, 0.006, 12), mScopeGlass, 0, 0.085, -0.182, mSniper, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.055, 0.15, 0.075), mDark, 0, -0.11, 0.08, mSniper, -0.15);
  gP(new THREE.BoxGeometry(0.05, 0.11, 0.2), mDark, 0, -0.02, 0.24, mSniper);
  addHand(mSniper, 0, -0.11, 0.09, 1, -0.15);
  addHand(mSniper, -0.02, -0.035, -0.22, -1, 0.08, 0.35);

  // 4: Rocket Launcher
  const mRock = new THREE.Group();
  gP(new THREE.CylinderGeometry(0.075, 0.075, 0.68, 12), mOlive, 0, 0.02, -0.18, mRock, Math.PI / 2);
  const rockMag = gP(new THREE.CylinderGeometry(0.09, 0.075, 0.12, 12), mDark, 0, 0.02, -0.54, mRock, Math.PI / 2);
  rockMag.userData.baseY = 0.02;
  gP(new THREE.CylinderGeometry(0.078, 0.078, 0.05, 12), mGold, 0, 0.02, -0.42, mRock, Math.PI / 2);
  gP(new THREE.BoxGeometry(0.04, 0.06, 0.12), mDark, -0.08, 0.05, -0.12, mRock);
  gP(new THREE.BoxGeometry(0.06, 0.16, 0.08), mDark, 0, -0.11, 0.06, mRock);
  addHand(mRock, 0, -0.11, 0.07, 1, -0.15);
  addHand(mRock, -0.04, -0.03, -0.18, -1, 0.05, 0.4);

  // Melee: Combat Knife
  const mKnife = (G.knifeModel = new THREE.Group());
  gP(new THREE.BoxGeometry(0.032, 0.11, 0.036), mDark, 0, -0.06, 0.02, mKnife, -0.2);
  gP(new THREE.BoxGeometry(0.055, 0.018, 0.06), mSteel, 0, 0.0, 0.0, mKnife);
  gP(new THREE.BoxGeometry(0.012, 0.18, 0.042), mSteel, 0, 0.095, -0.01, mKnife, 0.12);
  gP(new THREE.BoxGeometry(0.008, 0.06, 0.026), mSteel, 0, 0.19, -0.025, mKnife, 0.35);
  addHand(mKnife, 0, -0.065, 0.03, 1, -0.2);
  mKnife.position.set(0.02, -0.04, 0.06);
  mKnife.visible = false;
  gun.add(mKnife);

  // Air-Drop Exclusive 1-Shot Super-Weapon (5: Orbital Strike — Smoke Flare / Signal Beacon Canister)
  const mOrbital = new THREE.Group();
  const mFlareBand = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55, metalness: 0.25 });
  gP(new THREE.CylinderGeometry(0.026, 0.026, 0.19, 12), mDark, 0, 0.01, -0.02, mOrbital, -0.22); // Matte canister body
  gP(new THREE.CylinderGeometry(0.028, 0.028, 0.028, 12), mFlareBand, 0, 0.05, -0.029, mOrbital, -0.22); // Crimson hazard stripe
  gP(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 12), mSteel, 0, 0.095, -0.039, mOrbital, -0.22); // Steel top collar
  gP(new THREE.CylinderGeometry(0.027, 0.027, 0.02, 12), mSteel, 0, -0.075, 0.0, mOrbital, -0.22); // Steel base cap
  gP(new THREE.CylinderGeometry(0.014, 0.02, 0.024, 10), new THREE.MeshBasicMaterial({ color: 0xef4444 }), 0, 0.116, -0.044, mOrbital, -0.22); // Faint red flare tip
  gP(new THREE.TorusGeometry(0.012, 0.0028, 6, 12), mSteel, -0.032, 0.088, -0.037, mOrbital); // Pull-ring safety pin
  addHand(mOrbital, 0, -0.04, 0.015, 1, -0.15);

  // 6: SMG (P90-style Bullpup PDW — top horizontal mag, sloped frame, snub muzzle)
  const mSmg = new THREE.Group();
  gP(new THREE.BoxGeometry(0.056, 0.088, 0.34), mDark, 0, 0.0, -0.05, mSmg); // Monolithic bullpup body
  gP(new THREE.BoxGeometry(0.044, 0.055, 0.08), mDark, 0, -0.032, -0.23, mSmg, 0.38); // Sloped front thumbhole nose
  gP(new THREE.CylinderGeometry(0.015, 0.017, 0.05, 8), mSteel, 0, 0.012, -0.25, mSmg, Math.PI / 2); // Snub flash-hider
  gP(new THREE.BoxGeometry(0.038, 0.1, 0.046), mDark, 0, -0.075, 0.02, mSmg, -0.25); // Rear grip
  gP(new THREE.BoxGeometry(0.036, 0.075, 0.044), mDark, 0, -0.065, -0.17, mSmg, 0.22); // Front thumbhole grip
  // Top-mounted horizontal P90 magazine (lifts off the top on reload)
  const smgMag = gP(new THREE.BoxGeometry(0.044, 0.026, 0.24), mSteel, 0, 0.057, -0.07, mSmg);
  smgMag.userData.baseY = 0.057;
  smgMag.userData.dir = 1;
  const smgBolt = gP(new THREE.BoxGeometry(0.012, 0.016, 0.036), mSteel, 0.032, 0.025, -0.11, mSmg);
  smgBolt.userData.baseZ = -0.11;
  // Tall raised PDW reflex arch above the top magazine
  gP(new THREE.BoxGeometry(0.034, 0.022, 0.075), mDark, 0, 0.095, -0.16, mSmg);
  gP(new THREE.BoxGeometry(0.01, 0.034, 0.04), mDark, -0.016, 0.076, -0.16, mSmg);
  gP(new THREE.BoxGeometry(0.01, 0.034, 0.04), mDark, 0.016, 0.076, -0.16, mSmg);
  gP(new THREE.BoxGeometry(0.014, 0.012, 0.006), mCyan, 0, 0.095, -0.16, mSmg);
  addHand(mSmg, 0, -0.08, 0.025, 1, -0.22);
  addHand(mSmg, -0.02, -0.065, -0.17, -1, 0.18, 0.35);

  const wepModels = (G.wepModels = [mPistol, mRifle, mShot, mSniper, mRock, mOrbital, mSmg]);
  G.wepParts = [
    { mag: pistolMag, bolt: pistolBolt },
    { mag: rifleMag, bolt: rifleBolt },
    { hinge: shotHinge },
    { mag: sniperMag, bolt: sniperBolt },
    { mag: rockMag },
    {},
    { mag: smgMag, bolt: smgBolt }
  ];

  // Mastery Weapon Skins (1 ultra-distinct signature skin per weapon)
  G.WEP_SKINS = {
    Pistol: { id: 'Pistol', name: 'Obsidian Viper', color: '#10b981', kills: 600, hs: 150, wave: 0, tr: 0x34d399, desc: 'Obsidian slide, 24K gold barrel & emerald core' },
    Rifle: { id: 'Rifle', name: 'Hyperion Plasma', color: '#22d3ee', kills: 1000, hs: 0, wave: 12, tr: 0x22d3ee, desc: 'Titanium body with pulsing plasma core' },
    Shotgun: { id: 'Shotgun', name: 'Hellfire Dragon', color: '#f97316', kills: 750, hs: 180, wave: 0, tr: 0xf97316, desc: 'Crimson frame & molten-lava vents' },
    Sniper: { id: 'Sniper', name: 'Void Singularity', color: '#d946ef', kills: 550, hs: 250, wave: 0, tr: 0xe879f9, desc: 'Cosmic-black chassis with ultraviolet coils' },
    Rocket: { id: 'Rocket', name: 'Imperial Titan', color: '#facc15', kills: 500, hs: 0, wave: 15, tr: 0xfbbf24, desc: '24K gold & crimson reactor tube' },
    SMG: { id: 'SMG', name: 'Neon Ronin', color: '#f472b6', kills: 800, hs: 160, wave: 0, tr: 0xf472b6, desc: 'Pearl-white chassis, carbon shroud & neon-rose tech wings' },
    Knife: { id: 'Knife', name: 'Phantom Damascus', color: '#f43f5e', kills: 400, hs: 0, wave: 10, tr: 0xf43f5e, desc: 'Dark Damascus steel with glowing ruby edge' }
  };

  const makeSkinMats = (bodyHex, accHex, trimHex, glowHex, emHex, emInt = 0.7) => ({
    body: new THREE.MeshStandardMaterial({ map: G.metalTex, bumpMap: G.metalTex, bumpScale: 0.015, color: bodyHex, roughness: 0.24, metalness: 0.82, emissive: emHex, emissiveIntensity: emInt * 0.22 }),
    accent: new THREE.MeshStandardMaterial({ map: G.metalTex, color: accHex, roughness: 0.18, metalness: 0.92, emissive: glowHex, emissiveIntensity: emInt * 0.45 }),
    trim: new THREE.MeshStandardMaterial({ map: G.metalTex, color: trimHex, roughness: 0.28, metalness: 0.78, emissive: emHex, emissiveIntensity: emInt * 0.3 }),
    glow: new THREE.MeshBasicMaterial({ color: glowHex })
  });

  const SKIN_MATS = {
    Pistol: makeSkinMats(0x090d14, 0xfacc15, 0x064e3b, 0x10b981, 0x059669, 0.9),
    Rifle: makeSkinMats(0x0f172a, 0xe2e8f0, 0x0284c7, 0x22d3ee, 0x0891b2, 1.05),
    Shotgun: makeSkinMats(0x1c1917, 0xf97316, 0x7f1d1d, 0xfb923c, 0xea580c, 0.95),
    Sniper: makeSkinMats(0x1e1033, 0xd946ef, 0x4c1d95, 0xf0abfc, 0xa21caf, 0.95),
    Rocket: makeSkinMats(0x7f1d1d, 0xfacc15, 0x451a03, 0xfde047, 0xca8a04, 0.9),
    SMG: makeSkinMats(0xf1f5f9, 0x0f172a, 0x831843, 0xf472b6, 0xdb2777, 0.85),
    Knife: makeSkinMats(0x0f172a, 0xf43f5e, 0x881337, 0xfb7185, 0xe11d48, 1.1)
  };

  const WEAPON_GROUPS = { Pistol: mPistol, Rifle: mRifle, Shotgun: mShot, Sniper: mSniper, Rocket: mRock, SMG: mSmg, Knife: mKnife };

  // Physical 3D Geometry Transformations per Mastery Skin
  const skPistol = new THREE.Group();
  // Heavy angular Deagle compensator + glowing emerald side vents
  gP(new THREE.BoxGeometry(0.06, 0.072, 0.11), mDark, 0, 0.015, -0.2, skPistol);
  gP(new THREE.BoxGeometry(0.064, 0.014, 0.08), mCyan, 0, 0.025, -0.2, skPistol);
  gP(new THREE.BoxGeometry(0.02, 0.016, 0.24), mSteel, 0, 0.056, -0.04, skPistol); // Gold raised top rib
  gP(new THREE.BoxGeometry(0.056, 0.008, 0.21), mCyan, 0, 0.032, -0.04, skPistol); // Glowing slide side-strips
  gP(new THREE.BoxGeometry(0.034, 0.028, 0.04), mDark, 0, 0.072, -0.01, skPistol); // Open-frame reflex sight
  gP(new THREE.BoxGeometry(0.014, 0.012, 0.006), mCyan, 0, 0.074, -0.01, skPistol); // Reflex dot
  gP(new THREE.CylinderGeometry(0.032, 0.028, 0.045, 10), mSteel, 0, -0.145, 0.055, skPistol, -0.22); // Gold extended drum-base mag
  gP(new THREE.CylinderGeometry(0.034, 0.034, 0.01, 10), mCyan, 0, -0.155, 0.058, skPistol, -0.22); // Emerald mag ring
  skPistol.visible = false; mPistol.add(skPistol);

  const skRifle = new THREE.Group();
  // Twin glowing cyan plasma rails flanking the entire upper receiver
  gP(new THREE.BoxGeometry(0.014, 0.016, 0.56), mCyan, -0.04, 0.032, -0.14, skRifle);
  gP(new THREE.BoxGeometry(0.014, 0.016, 0.56), mCyan, 0.04, 0.032, -0.14, skRifle);
  // Exposed glowing plasma core chamber on left side of receiver
  gP(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 10), mCyan, -0.036, 0.005, -0.08, skRifle, Math.PI / 2);
  // Twin-prong railgun muzzle forks at the front
  gP(new THREE.BoxGeometry(0.018, 0.036, 0.24), mSteel, -0.036, 0.01, -0.5, skRifle);
  gP(new THREE.BoxGeometry(0.018, 0.036, 0.24), mSteel, 0.036, 0.01, -0.5, skRifle);
  for (let i = 0; i < 3; i++) {
    gP(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 10), mCyan, 0, 0.012, -0.38 - i * 0.075, skRifle, Math.PI / 2);
  }
  // Raised sci-fi carry-handle optic bridge
  gP(new THREE.BoxGeometry(0.042, 0.03, 0.22), mSteel, 0, 0.085, -0.06, skRifle);
  gP(new THREE.BoxGeometry(0.018, 0.035, 0.03), mDark, 0, 0.062, -0.14, skRifle);
  gP(new THREE.BoxGeometry(0.018, 0.035, 0.03), mDark, 0, 0.062, 0.02, skRifle);
  gP(new THREE.TorusGeometry(0.014, 0.004, 8, 12), mCyan, 0, 0.065, -0.06, skRifle);
  // Glowing magazine energy strip + angled foregrip
  gP(new THREE.BoxGeometry(0.05, 0.14, 0.02), mCyan, 0, -0.12, -0.11, skRifle, 0.2);
  gP(new THREE.BoxGeometry(0.036, 0.095, 0.04), mDark, 0, -0.075, -0.25, skRifle, 0.35);
  skRifle.visible = false; mRifle.add(skRifle);

  const skShot = new THREE.Group();
  gP(new THREE.BoxGeometry(0.078, 0.022, 0.44), mWood, 0, 0.056, -0.25, skShot); // Perforated top heat-shield
  for (let i = 0; i < 4; i++) {
    gP(new THREE.BoxGeometry(0.012, 0.026, 0.045), mCyan, 0, 0.074, -0.12 - i * 0.095, skShot, -0.35); // Dragon spine fins
  }
  gP(new THREE.BoxGeometry(0.088, 0.058, 0.075), mSteel, 0, 0.03, -0.49, skShot); // Twin heavy muzzle brake
  skShot.visible = false; shotHinge.add(skShot);
  const skShotSide = new THREE.Group();
  for (let i = 0; i < 4; i++) gP(new THREE.CylinderGeometry(0.009, 0.009, 0.04, 6), mGold, -0.048, -0.005, 0.04 + i * 0.028, skShotSide);
  skShotSide.visible = false; mShot.add(skShotSide);

  const skSniper = new THREE.Group();
  gP(new THREE.BoxGeometry(0.014, 0.022, 0.54), mSteel, -0.032, 0.015, -0.48, skSniper); // Left railgun fork
  gP(new THREE.BoxGeometry(0.014, 0.022, 0.54), mSteel, 0.032, 0.015, -0.48, skSniper); // Right railgun fork
  for (let i = 0; i < 3; i++) {
    gP(new THREE.BoxGeometry(0.082, 0.038, 0.018), mCyan, 0, 0.015, -0.34 - i * 0.14, skSniper); // Magnetic accelerator rings
  }
  gP(new THREE.CylinderGeometry(0.032, 0.028, 0.08, 10), mDark, 0, 0.085, -0.21, skSniper, Math.PI / 2); // Extended scope sunshade
  gP(new THREE.BoxGeometry(0.03, 0.032, 0.08), mWood, -0.045, 0.065, -0.06, skSniper); // Side rangefinder module
  gP(new THREE.CylinderGeometry(0.012, 0.01, 0.18, 6), mDark, -0.035, -0.04, -0.32, skSniper, Math.PI / 2); // Bipod leg L
  gP(new THREE.CylinderGeometry(0.012, 0.01, 0.18, 6), mDark, 0.035, -0.04, -0.32, skSniper, Math.PI / 2); // Bipod leg R
  skSniper.visible = false; mSniper.add(skSniper);

  const skRock = new THREE.Group();
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2 + Math.PI / 4;
    const fx = Math.cos(ang) * 0.086, fy = 0.02 + Math.sin(ang) * 0.086;
    const fin = gP(new THREE.BoxGeometry(0.016, 0.045, 0.34), mSteel, fx, fy, -0.26, skRock);
    fin.rotation.z = ang; // Armored radial reactor fins
  }
  gP(new THREE.ConeGeometry(0.048, 0.12, 10), mGold, 0, 0.02, -0.62, skRock, -Math.PI / 2); // Exposed warhead nose
  gP(new THREE.BoxGeometry(0.048, 0.042, 0.16), mDark, 0, 0.115, -0.14, skRock); // Top missile lock-on pod
  gP(new THREE.BoxGeometry(0.034, 0.014, 0.01), mCyan, 0, 0.115, -0.22, skRock); // Pod glowing sensor
  skRock.visible = false; mRock.add(skRock);

  const skKnife = new THREE.Group();
  gP(new THREE.BoxGeometry(0.014, 0.2, 0.056), mSteel, 0, 0.11, -0.014, skKnife, 0.12); // Wider Tanto blade body
  gP(new THREE.BoxGeometry(0.01, 0.17, 0.012), mCyan, 0, 0.11, -0.044, skKnife, 0.12); // Glowing ruby razor edge
  for (let i = 0; i < 3; i++) {
    gP(new THREE.BoxGeometry(0.016, 0.022, 0.018), mCyan, 0, 0.05 + i * 0.048, 0.016 - i * 0.006, skKnife, 0.45); // Serrated spine teeth
  }
  gP(new THREE.BoxGeometry(0.082, 0.02, 0.078), mSteel, 0, 0.0, 0.0, skKnife); // Extended winged crossguard
  gP(new THREE.TorusGeometry(0.022, 0.006, 8, 14), mSteel, 0, -0.125, 0.035, skKnife); // Karambit pommel ring
  skKnife.visible = false; mKnife.add(skKnife);

  const skSmg = new THREE.Group();
  // Top-mounted glowing neon-rose energy core visible along the P90 horizontal magazine
  gP(new THREE.BoxGeometry(0.022, 0.012, 0.21), mCyan, 0, 0.069, -0.07, skSmg);
  // Sloped carbon aero nose cone + right-side neon-rose laser pod
  gP(new THREE.BoxGeometry(0.062, 0.05, 0.12), mSteel, 0, 0.005, -0.21, skSmg);
  gP(new THREE.BoxGeometry(0.018, 0.022, 0.095), mSteel, 0.038, 0.004, -0.18, skSmg);
  gP(new THREE.CylinderGeometry(0.006, 0.006, 0.018, 8), mCyan, 0.038, 0.004, -0.23, skSmg, Math.PI / 2);
  // Twin swept cyber winglet fins flanking the raised reflex arch
  const wingL = gP(new THREE.BoxGeometry(0.01, 0.028, 0.15), mSteel, -0.034, 0.052, -0.12, skSmg);
  wingL.rotation.z = 0.38;
  const wingR = gP(new THREE.BoxGeometry(0.01, 0.028, 0.15), mSteel, 0.034, 0.052, -0.12, skSmg);
  wingR.rotation.z = -0.38;
  // Left-side glowing ammo-counter ticks (visible in first-person)
  for (let i = 0; i < 4; i++) {
    gP(new THREE.BoxGeometry(0.006, 0.016, 0.018), mCyan, -0.031, 0.018, 0.02 - i * 0.036, skSmg);
  }
  skSmg.visible = false; mSmg.add(skSmg);

  const SKIN_EXTRAS = { Pistol: skPistol, Rifle: skRifle, Shotgun: skShot, Sniper: skSniper, Rocket: skRock, SMG: skSmg, Knife: skKnife };

  G.equippedWepSkins = {};
  G.applyWepSkins = eq => {
    G.equippedWepSkins = eq || {};
    for (const [wName, grp] of Object.entries(WEAPON_GROUPS)) {
      const on = !!(eq && eq[wName]);
      if (SKIN_EXTRAS[wName]) SKIN_EXTRAS[wName].visible = on;
      if (wName === 'Shotgun') skShotSide.visible = on;
      const pal = SKIN_MATS[wName];
      const walk = node => {
        if (node.userData && node.userData.isHand) return;
        if (node.isMesh && node.userData.baseMat) {
          if (!on) { node.material = node.userData.baseMat; }
          else {
            const bm = node.userData.baseMat;
            if (bm === mScopeGlass) node.material = mScopeGlass;
            else if (bm === mCyan || bm === mGold || (bm !== mDark && bm !== mSteel && bm !== mWood && bm !== mBlue && bm !== mOlive)) node.material = pal.glow;
            else if (bm === mSteel) node.material = pal.accent;
            else if (bm === mWood) node.material = pal.trim;
            else node.material = pal.body;
          }
        }
        if (node.children) node.children.forEach(walk);
      };
      walk(grp);
    }
  };
  wepModels.forEach((m, i) => { m.visible = i === 0; gun.add(m); });
  const flash = (G.flash = new THREE.Mesh(new THREE.SphereGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffcc44 })));
  flash.position.z = -0.58; flash.visible = false;
  const muzzle = (G.muzzle = new THREE.PointLight(0xffaa44, 0, 14));
  muzzle.position.z = -0.75;
  gun.add(flash, muzzle);
  gun.position.set(0.25, -0.22, -0.45);
  cam.add(gun);

  const WEPS = (G.WEPS = [
    { name: 'Pistol', mag: 12, res: 60, rate: 0.16, dmg: 24, pellets: 1, spread: 0.012, rel: 1.0, fov: 62, len: 0.25, tr: 0xffee88, kick: 0.034, hkick: 0.006, spd: 0.88, shell: true, semi: true },
    { name: 'Rifle', mag: 24, res: 48, rate: 0.11, dmg: 20, pellets: 1, spread: 0.01, rel: 1.35, fov: 50, len: 0.52, tr: 0xffee88, kick: 0.044, hkick: 0.015, spd: 0.82, shell: true, falloffStart: 35, falloffEnd: 70, falloffMin: 0.75 },
    { name: 'Shotgun', mag: 2, res: 24, rate: 0.68, dmg: 18, pellets: 10, spread: 0.115, rel: 2.0, fov: 58, len: 0.44, tr: 0xffaa44, kick: 0.074, hkick: 0.022, spd: 0.85, shell: true, falloffStart: 16, falloffEnd: 32, falloffMin: 0.45 },
    { name: 'Sniper', mag: 4, res: 12, rate: 1.1, dmg: 95, pellets: 1, spread: 0.0005, rel: 2.8, fov: 22, len: 0.8, tr: 0x38bdf8, pierce: true, scope: true, kick: 0.088, hkick: 0.012, spd: 0.72 },
    { name: 'Rocket', mag: 2, res: 6, rate: 0.9, dmg: 95, pellets: 1, spread: 0, rel: 2.2, fov: 52, len: 0.56, rocket: true, kick: 0.074, hkick: 0.016, spd: 0.65 },
    { name: 'Orbital Strike', mag: 1, res: 0, rate: 0.9, dmg: 340, pellets: 1, spread: 0, rel: 1.5, fov: 55, len: 0.32, tr: 0xf43f5e, orbital: true, kick: 0.06, hkick: 0, spd: 0.88, semi: true, airdropOnly: true },
    { name: 'SMG', mag: 31, res: 93, rate: 0.065, dmg: 11, pellets: 1, spread: 0.022, rel: 1.55, fov: 56, len: 0.36, tr: 0x38bdf8, kick: 0.029, hkick: 0.019, spd: 0.87, shell: true, falloffStart: 18, falloffEnd: 36, falloffMin: 0.5 }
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

  G.spawnTracer = spawnTracer;

  function spawnSparks(pt, count = 5) {
    const n = Math.max(1, Math.round(count * (G.partMul || 1)));
    for (let i = 0; i < n; i++) {
      const s = spPool[spCur];
      spCur = (spCur + 1) % spPool.length;
      s.m.position.copy(pt);
      s.m.scale.setScalar(1);
      s.m.visible = true;
      s.vx = R(-3.5, 3.5); s.vy = R(1.2, 4.8); s.vz = R(-3.5, 3.5);
      s.t = 0.24;
    }
  }

  // Pooled brass shell casings (ring buffer of 16)
  const shPool = [];
  const shGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.042, 6);
  const shMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.3, metalness: 0.7 });
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(shGeo, shMat);
    m.visible = false;
    scene.add(m);
    shPool.push({ m, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, t: 0 });
  }
  let shCur = 0;

  function ejectShell(force = false) {
    if (!force && (G.partMul || 1) < 0.5) return;
    const s = shPool[shCur];
    shCur = (shCur + 1) % shPool.length;
    s.m.position.copy(cam.localToWorld(tA.set(0.28, -0.16, -0.46)));
    const right = V(1, 0, 0).applyEuler(cam.rotation);
    s.vx = right.x * R(1.8, 2.8) + R(-0.3, 0.3);
    s.vy = R(1.6, 2.6);
    s.vz = right.z * R(1.8, 2.8) + R(-0.3, 0.3);
    s.rx = R(8, 16); s.rz = R(8, 16);
    s.t = 0.65;
    s.m.visible = true;
  }

  // Pooled barrel smoke wisps for heavy weapons (ring buffer of 14)
  const smPool = [];
  const smGeo = new THREE.SphereGeometry(0.045, 7, 5);
  for (let i = 0; i < 14; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xd1d5db, transparent: true, opacity: 0, depthWrite: false });
    const m = new THREE.Mesh(smGeo, mat);
    m.visible = false;
    scene.add(m);
    smPool.push({ m, mat, vx: 0, vy: 0, vz: 0, t: 0 });
  }
  let smCur = 0;
  function spawnSmoke(pt, count = 3) {
    const n = Math.max(1, Math.round(count * (G.partMul || 1)));
    for (let i = 0; i < n; i++) {
      const s = smPool[smCur];
      smCur = (smCur + 1) % smPool.length;
      s.m.position.copy(pt);
      s.m.scale.setScalar(1);
      s.vx = R(-0.25, 0.25); s.vy = R(0.45, 0.9); s.vz = R(-0.25, 0.25);
      s.t = 0.65;
      s.mat.opacity = 0.38;
      s.m.visible = true;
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
    for (let i = 0; i < shPool.length; i++) {
      const s = shPool[i];
      if (!s.m.visible) continue;
      s.t -= dt;
      if (s.t <= 0) { s.m.visible = false; continue; }
      s.vy -= 14 * dt;
      s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
      s.m.rotation.x += s.rx * dt; s.m.rotation.z += s.rz * dt;
    }
    for (let i = 0; i < smPool.length; i++) {
      const s = smPool[i];
      if (!s.m.visible) continue;
      s.t -= dt;
      if (s.t <= 0) { s.m.visible = false; continue; }
      s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt;
      const p = 1 - s.t / 0.65;
      s.m.scale.setScalar(1 + p * 2.4);
      s.mat.opacity = 0.38 * (1 - p);
    }
  };

  const ray = (G.ray = new THREE.Raycaster());
  const rgeo = new THREE.SphereGeometry(0.22, 10, 8);
  const rm = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const WEP_RULES = { all: [0, 1, 6, 2, 3, 4], pistol: [0], smg: [6], rifle: [1], shotgun: [2], sniper: [3], rocket: [4] };
  G.allowedWeps = () => {
    if (G.net && G.net.active) return WEP_RULES[(G.net.opts && G.net.opts.wepRule) || 'all'] || WEP_RULES.all;
    return (G.slots || [0, -1]).filter(i => i >= 0);
  };

  G.slots = [0, -1];
  G.slotIdx = 0;
  G.knifeOut = false;
  G.knifeSwingT = 0;
  G.ggTier = 0;
  G.airDropWep = -1;

  G.ejectSniperShell = () => { ejectShell(true); if (G.snd && G.snd.boltCycle) G.snd.boltCycle(); };

  G.triggerInspect = () => {
    if (!G.playing || G.dead || G.reloadT > 0 || (G.boltCycleT || 0) > 0 || G.ads || G.knifeSwingT > 0) return;
    G.inspectDur = G.knifeOut ? 2.1 : 2.8;
    G.inspectT = G.inspectDur;
  };

  G.selAirDrop = () => {
    if (G.airDropWep < 0 || !WEPS[G.airDropWep] || !WEPS[G.airDropWep].airdropOnly) return;
    G.knifeOut = false; mKnife.visible = false;
    G.wIdx = G.airDropWep; G.reloadT = 0; G.boltCycleT = 0; G.inspectT = 0; G.drawT = 0.24;
    G.resetWepParts();
    wepModels.forEach((m, idx) => { m.visible = idx === G.wIdx; });
    flash.position.z = -WEPS[G.wIdx].len - 0.08;
    G.renderWepHud();
  };

  G.grantAirDropWep = wIdx => {
    if (!WEPS[wIdx] || !WEPS[wIdx].airdropOnly) return;
    G.airDropWep = wIdx;
    G.wState[wIdx].ammo = 1;
    G.wState[wIdx].res = 0;
    G.selAirDrop();
    G.snd.reload(0.5);
    G.say(`★ AIRDROP: ${WEPS[wIdx].name} (1 SHOT!)`, 2.4);
  };

  G.isGunGame = () => !!(G.net && G.net.active && G.net.opts && G.net.opts.teamMode === 'gun');

  G.setGunGameTier = tier => {
    const t = Math.max(0, Math.min(5, tier | 0));
    G.ggTier = t;
    if (t === 5) {
      G.slots = [-1, -1];
      G.selKnife();
    } else {
      G.slots = [t];
      G.slotIdx = 0;
      G.wState[t].ammo = WEPS[t].mag;
      G.wState[t].res = WEPS[t].res * 2;
      G.wIdx = -1;
      G.selSlot(0);
    }
  };

  G.selKnife = () => {
    const wasOut = G.knifeOut;
    G.knifeOut = true; G.reloadT = 0; G.boltCycleT = 0; G.ads = false;
    if (!wasOut) { G.inspectT = 0; G.drawT = 0.24; }
    G.resetWepParts();
    wepModels.forEach(m => { m.visible = false; });
    mKnife.visible = true;
    G.renderWepHud();
  };

  G.selSlot = s => {
    if (!G.slots || s < 0 || s >= G.slots.length || G.slots[s] < 0) return;
    G.knifeOut = false; mKnife.visible = false;
    G.slotIdx = s;
    const i = G.slots[s];
    if (i === G.wIdx && wepModels[i].visible) { G.renderWepHud(); return; }
    G.wIdx = i; G.reloadT = 0; G.boltCycleT = 0; G.inspectT = 0; G.drawT = 0.24;
    G.resetWepParts();
    wepModels.forEach((m, idx) => { m.visible = idx === i; });
    flash.position.z = -WEPS[i].len - 0.08;
    G.renderWepHud();
  };

  G.swapWeapon = crate => {
    if (!crate || !crate.d || crate.d.type !== 'wep' || (G.isGunGame && G.isGunGame())) return;
    const newIdx = crate.d.wIdx;
    const wNew = WEPS[newIdx];
    const oldIdx = G.slots[G.slotIdx];
    const oldAmmo = G.wState[oldIdx].ammo, oldRes = G.wState[oldIdx].res;
    G.wState[newIdx].ammo = crate.d.ammo !== undefined ? crate.d.ammo : wNew.mag;
    G.wState[newIdx].res = crate.d.res !== undefined ? crate.d.res : wNew.res;
    G.slots[G.slotIdx] = newIdx;
    crate.d = { type: 'wep', wIdx: oldIdx, ammo: oldAmmo, res: oldRes };
    crate.t = -12; // keep dropped gun on ground for 30s
    if (G.refreshPickup) G.refreshPickup(crate);
    G.selSlot(G.slotIdx);
    G.snd.reload(0.5);
    G.say(`Swapped to ${wNew.name}!`, 1.4);
  };

  let hmTimer = 0;
  G.showHitMarker = (isKill, isHead) => {
    const hm = $('hitmark');
    if (!hm) return;
    hm.className = isKill ? 'kill' : isHead ? 'head' : 'on';
    clearTimeout(hmTimer);
    hmTimer = setTimeout(() => { hm.className = ''; }, 110);
  };

  const WEP_ICONS = [
    '<svg class="wico" viewBox="0 0 28 14"><path d="M4 3h18v4H12l-2 5H6l1.5-5H4z" fill="currentColor"/></svg>',
    '<svg class="wico" viewBox="0 0 28 14"><path d="M2 5h22v2.5H16l-1 4h-2.5l.5-4H8l-2 4H3l1-4H2z" fill="currentColor"/></svg>',
    '<svg class="wico" viewBox="0 0 28 14"><path d="M2 5h23v2.5H10l-3 4H4l2-4H2z" fill="currentColor"/></svg>',
    '<svg class="wico" viewBox="0 0 28 14"><path d="M1 6h25v2H15l-1 4h-2l.5-4H7l-2 3H3l1-3H1zm9-3h7v2h-7z" fill="currentColor"/></svg>',
    '<svg class="wico" viewBox="0 0 28 14"><path d="M2 4h20l3 2.5-3 2.5H2v-2h4v3H4V7H2z" fill="currentColor"/></svg>',
    '<svg class="wico" viewBox="0 0 28 14"><circle cx="14" cy="7" r="4" fill="currentColor"/></svg>',
    '<svg class="wico" viewBox="0 0 28 14"><path d="M3 5h19v2.5H15l-1 4.5h-2.5l.5-4.5H9l-1 4H6l1-4H3z" fill="currentColor"/></svg>',
    '<svg class="wico" viewBox="0 0 28 14"><path d="M4 10l6-6 2 2-6 6zm8-8l11-1-3 7-6-4z" fill="currentColor"/></svg>'
  ];

  const shortWepName = name => ({ 'Assault Rifle': 'Rifle', 'Orbital Flare': 'Orbital' }[name] || name);

  G.renderWepHud = () => {
    const netInf = G.net && G.net.active;
    const slots = G.slots || [0, -1];
    const mkSlot = (wIdx, s) => {
      if (wIdx < 0) return `<div class="wslot empty"><div class="wtop"><span class="wnum">${s + 1}</span><span class="wmammo">—</span></div><div class="wlbl">Empty</div></div>`;
      const w = WEPS[wIdx], ws = G.wState[wIdx];
      const on = !G.knifeOut && s === G.slotIdx && G.wIdx !== G.airDropWep;
      return `<div class="wslot${on ? ' on' : ''}" data-s="${s}"><div class="wtop"><span class="wnum">${s + 1}</span>${WEP_ICONS[wIdx]}<span class="wammo">${ws.ammo}/${netInf ? '∞' : ws.res}</span><span class="wmammo">${ws.ammo}</span></div><div class="wlbl">${shortWepName(w.name)}</div></div>`;
    };

    const items = slots.map((wIdx, s) => ({
      html: mkSlot(wIdx, s),
      on: !G.knifeOut && s === G.slotIdx && G.wIdx !== G.airDropWep,
      label: wIdx >= 0 ? shortWepName(WEPS[wIdx].name) : 'Empty'
    }));
    if (G.airDropWep >= 0 && WEPS[G.airDropWep] && WEPS[G.airDropWep].airdropOnly) {
      const adOn = !G.knifeOut && G.wIdx === G.airDropWep;
      items.push({
        html: `<div class="wslot airdrop${adOn ? ' on' : ''}" data-s="airdrop"><div class="wtop"><span class="wnum">${slots.length + 1}</span><span class="wstar">★</span><span class="wammo">1</span><span class="wmammo">1</span></div><div class="wlbl">${shortWepName(WEPS[G.airDropWep].name)}</div></div>`,
        on: adOn,
        label: shortWepName(WEPS[G.airDropWep].name)
      });
    }
    items.push({
      html: `<div class="wslot${G.knifeOut ? ' on' : ''}" data-s="knife"><div class="wtop"><span class="wnum">${items.length + 1}</span>${WEP_ICONS[7]}<span class="wmammo">∞</span></div><div class="wlbl">Knife</div></div>`,
      on: !!G.knifeOut,
      label: 'Knife'
    });

    // Show up to 4 fixed-size 1-tap slots; if >4 ever exist, keep 3 + 1-tap Next cycle slot
    let barHtml;
    if (items.length <= 4) {
      barHtml = items.map(x => x.html).join('');
    } else {
      const shown = [items[0], items[1], items[items.length - 1]];
      const extras = items.slice(2, -1);
      const actIdx = extras.findIndex(x => x.on);
      const nextExtra = extras[(actIdx + 1) % extras.length];
      barHtml = shown.map(x => x.html).join('') +
        `<div class="wslot wmore${actIdx >= 0 ? ' on' : ''}" data-s="next"><div class="wtop"><span class="wstar">⇄</span><span class="wmammo">${actIdx >= 0 ? extras[actIdx].label : '+' + extras.length}</span></div><div class="wlbl">${actIdx >= 0 ? 'Next: ' + nextExtra.label : nextExtra.label}</div></div>`;
    }

    $('wep').innerHTML = `<div class="wbar">${barHtml}</div>`;
    $('wep').querySelectorAll('.wslot[data-s]').forEach(el => {
      const pick = e => {
        e.stopPropagation();
        if (!G.playing) return;
        const ds = el.dataset.s;
        if (ds === 'next') { if (G.cycleWep) G.cycleWep(1); return; }
        if (el.classList.contains('on')) { if (G.triggerInspect) G.triggerInspect(); return; }
        if (ds === 'knife') G.selKnife();
        else if (ds === 'airdrop') G.selAirDrop();
        else G.selSlot(+ds);
      };
      let sx = 0, sy = 0;
      el.onclick = pick;
      el.ontouchstart = e => {
        const t = e.changedTouches[0];
        if (t) { sx = t.clientX; sy = t.clientY; }
      };
      el.ontouchend = e => {
        const t = e.changedTouches[0];
        if (t && Math.hypot(t.clientX - sx, t.clientY - sy) < 12) {
          e.preventDefault();
          pick(e);
        }
      };
    });
  };

  G.resetWepParts = () => {
    G.wepParts.forEach(p => {
      if (p.mag) { p.mag.position.y = p.mag.userData.baseY; p.mag.visible = true; }
      if (p.bolt) p.bolt.position.z = p.bolt.userData.baseZ;
      if (p.hinge) p.hinge.rotation.x = 0;
    });
  };

  G.selWep = i => {
    const s = (G.slots || [0, -1]).indexOf(i);
    if (s >= 0) G.selSlot(s);
  };

  G.cycleWep = dir => {
    if (!G.playing || G.dead) return;
    const opts = [];
    const slots = G.slots || [0, -1];
    for (let s = 0; s < slots.length; s++) {
      if (slots[s] >= 0) opts.push({ type: 'slot', s });
    }
    if (G.airDropWep >= 0 && WEPS[G.airDropWep] && WEPS[G.airDropWep].airdropOnly) opts.push({ type: 'airdrop' });
    opts.push({ type: 'knife' });
    if (opts.length <= 1) return;
    let cur = opts.findIndex(o =>
      (o.type === 'knife' && G.knifeOut) ||
      (o.type === 'airdrop' && !G.knifeOut && G.wIdx === G.airDropWep) ||
      (o.type === 'slot' && !G.knifeOut && o.s === G.slotIdx && G.wIdx !== G.airDropWep)
    );
    if (cur < 0) cur = 0;
    const next = opts[(cur + (dir >= 0 ? 1 : -1) + opts.length) % opts.length];
    if (next.type === 'knife') G.selKnife();
    else if (next.type === 'airdrop') G.selAirDrop();
    else G.selSlot(next.s);
  };

  G.reload = () => {
    if (G.knifeOut) return;
    const w = WEPS[G.wIdx], ws = G.wState[G.wIdx];
    const inf = G.net && G.net.active;
    if (!w || w.airdropOnly || G.reloadT > 0 || ws.ammo === w.mag || (!inf && ws.res <= 0)) return;
    G.relDur = w.rel / G.rateMul;
    G.reloadT = G.relDur;
    G.snd.reload(G.relDur, G.wIdx);
  };

  G.melee = () => {
    if (G.dead || (G.meleeT || 0) > 0) return;
    G.meleeT = 0.40;
    G.knifeSwingT = 0.32;
    G.inspectT = 0;
    G.kick = -1.2;
    wepModels.forEach(m => { m.visible = false; });
    mKnife.visible = true;
    G.snd.step(null, 0.35);
    const fwd = V(0, 0, -1).applyEuler(cam.rotation).normalize();
    const fLenXZ = Math.max(0.001, Math.hypot(fwd.x, fwd.z));
    const fx = fwd.x / fLenXZ, fz = fwd.z / fLenXZ;
    const isBackstab = rotY => (fx * Math.sin(rotY) + fz * Math.cos(rotY)) > 0.35;
    let hitAny = false;
    for (let i = G.E.length - 1; i >= 0; i--) {
      const e = G.E[i], ep = e.g.position;
      tA.set(ep.x - cam.position.x, (ep.y + 1) - cam.position.y, ep.z - cam.position.z);
      const dist = tA.length();
      if (dist < 3.4 && tA.normalize().dot(fwd) > 0.35) {
        const back = isBackstab(e.g.rotation.y);
        e.hp -= (back ? 100 : 65) * G.dmgMul;
        e.hitT = 0.14;
        ep.x += fwd.x * 1.4; ep.z += fwd.z * 1.4;
        G.snd.hit(ep, back);
        G.showHitMarker(e.hp <= 0, back);
        if (e.hp <= 0) G.kill(e, back, true);
        hitAny = true;
      }
    }
    if (!hitAny && G.net && G.net.active) {
      for (const r of G.net.remotes.values()) {
        if (r.dead) continue;
        tA.set(r.g.position.x - cam.position.x, (r.g.position.y + 1) - cam.position.y, r.g.position.z - cam.position.z);
        if (tA.length() < 3.2 && tA.normalize().dot(fwd) > 0.35) {
          const back = isBackstab(r.g.rotation.y);
          G.net.sendHit(r.id, (back ? 100 : 65) * G.dmgMul, back, -1);
          G.snd.hit(r.g.position, back);
          G.showHitMarker(back, back);
        }
      }
    }
    if (G.destructibles && G.destructibles.length && G.damageBarricade) {
      const bMeshes = [];
      for (const b of G.destructibles) if (b && !b.dead && b.m) bMeshes.push(b.m);
      if (bMeshes.length) {
        ray.set(cam.position, fwd); ray.far = 3.6;
        const bHits = ray.intersectObjects(bMeshes, false);
        if (bHits.length && bHits[0].object.userData && bHits[0].object.userData.destructible) {
          spawnSparks(bHits[0].point, 5);
          G.damageBarricade(bHits[0].object.userData.destructible, 65 * G.dmgMul);
          G.snd.hit(bHits[0].point, false);
        }
      }
    }
  };

  G.shoot = () => {
    const w = WEPS[G.wIdx], ws = G.wState[G.wIdx];
    if (w.semi) G.semiLock = true;
    if (G.overT <= 0) ws.ammo--;
    G.fireT = w.rate / G.rateMul / (G.overT > 0 ? 1.6 : 1);
    G.kick = 1;
    G.boltKick = 1;
    G.inspectT = 0;
    if (w.scope && ws.ammo > 0) {
      G.boltCycleDur = Math.min(0.92, Math.max(0.65, G.fireT * 0.82));
      G.boltCycleT = G.boltCycleDur;
      G.boltShellDone = false;
    }
    const rk = w.kick * (G.ads ? 0.58 : 1);
    G.recoilPitch = Math.min(0.4, (G.recoilPitch || 0) + rk);
    G.pitch = clamp(G.pitch + rk, -1.5, 1.5);
    const hk = (w.hkick || 0) * (G.ads ? 0.58 : 1);
    if (hk > 0) {
      const hy = R(-hk, hk);
      G.recoilYaw = clamp((G.recoilYaw || 0) + hy, -0.18, 0.18);
      G.yaw += hy;
    }
    G.snd.shot(G.wIdx); flash.visible = true; muzzle.intensity = 4;
    if (w.shell) ejectShell();
    if (G.wIdx >= 2 && G.wIdx <= 4) spawnSmoke(cam.localToWorld(tA.set(G.ads ? 0 : 0.25, -0.18, -w.len - 0.52)), G.wIdx === 4 ? 4 : 3);

    if (w.rocket) {
      const dir = V(0, 0, -1).applyEuler(cam.rotation).normalize().multiplyScalar(34);
      const m = new THREE.Mesh(rgeo, rm);
      m.position.copy(cam.localToWorld(tA.set(0.2, -0.15, -0.9)));
      scene.add(m);
      G.PR.push({ m, v: dir, ally: true, dmg: w.dmg * G.dmgMul, t: 0 });
      if (G.net && G.net.active && G.net.sendRocket) G.net.sendRocket(m.position, dir);
      G.renderWepHud();
      if (ws.ammo <= 0) G.reload();
      return;
    }

    if (w.orbital) {
      ray.setFromCamera({ x: 0, y: 0 }, cam);
      ray.far = 140;
      const hits = ray.intersectObjects(G.hitTargets), h = hits[0];
      const tFloor = ray.ray.direction.y < -0.001 ? -ray.ray.origin.y / ray.ray.direction.y : -1;
      const useFloor = tFloor > 0 && tFloor < 140 && (!h || tFloor < h.distance);
      const start = cam.localToWorld(tB.set(0.25, -0.2, -0.7));
      let end;
      if (useFloor) {
        end = ray.ray.at(tFloor, tA).clone();
      } else if (h) {
        end = h.point.clone();
      } else {
        end = ray.ray.at(35, tA).clone();
        if (G.clampToMap) G.clampToMap(end, 1);
        end.y = G.groundAt ? G.groundAt(end, 0.5, 12) : 0;
      }
      if (G.clampToMap) G.clampToMap(end, 0.6);
      spawnTracer(start, end, w.tr, 0.35);
      if (G.net && G.net.active) G.net.sendShoot(start.x, start.y, start.z, end.x, end.y, end.z, G.wIdx);
      if (G.net && G.net.active && G.net.sendOrbital) G.net.sendOrbital(end);
      else if (G.callOrbitalStrike) G.callOrbitalStrike(end, true);
      G.airDropWep = -1; G.selSlot(G.slotIdx);
      return;
    }

    const getDistMul = (wep, d) => {
      let m = (wep.pellets > 1 && d <= 9) ? 1.25 : 1;
      if (wep.falloffStart && d > wep.falloffStart) {
        const span = Math.max(1, (wep.falloffEnd || wep.falloffStart + 20) - wep.falloffStart);
        const t = Math.min(1, (d - wep.falloffStart) / span);
        m *= 1 - (1 - (wep.falloffMin ?? 0.5)) * t;
      }
      return m;
    };

    const movePen = G.jpAir ? 3.8 : (G.airborne ? 2.15 : (G.sprinting ? 1.7 : (G.moving ? 1.25 : (G.crouching ? 0.78 : 1))));
    const sp = (w.scope && !G.ads ? 0.065 : w.spread * (G.ads ? (w.pellets > 1 ? 0.65 : 0.28) : 1.45)) * movePen;
    for (let p = 0; p < w.pellets; p++) {
      let sx = R(-sp, sp), sy = R(-sp, sp);
      if (w.pellets > 1) {
        if (p === 0) { sx = R(-0.15, 0.15) * sp; sy = R(-0.15, 0.15) * sp; }
        else {
          const ang = ((p - 1) / (w.pellets - 1)) * Math.PI * 2 + R(-0.22, 0.22);
          const rad = R(0.45, 1.05) * sp;
          sx = Math.cos(ang) * rad; sy = Math.sin(ang) * rad;
        }
      }
      ray.setFromCamera({ x: sx, y: sy }, cam);
      ray.far = 120;
      const hits = ray.intersectObjects(G.hitTargets), h = hits[0];
      const start = cam.localToWorld(tB.set(G.ads ? 0 : 0.25, -0.2, h && h.distance < 1.0 ? -h.distance * 0.5 : -0.9));
      const end = h ? h.point : ray.ray.at(80, tA);
      const trCol = (G.equippedWepSkins && G.equippedWepSkins[w.name] && G.WEP_SKINS[w.name]) ? G.WEP_SKINS[w.name].tr : w.tr;
      spawnTracer(start, end, trCol, w.pierce ? 0.14 : (w.pellets > 1 ? 0.13 : 0.06));
      if (G.net && G.net.active) G.net.sendShoot(start.x, start.y, start.z, end.x, end.y, end.z, G.wIdx);

      const toProcess = w.pierce ? hits : (h ? [h] : []);
      for (let k = 0; k < toProcess.length; k++) {
        const hit = toProcess[k], u = hit.object.userData;
        if (u && u.barrel) { spawnSparks(hit.point, 7); G.popBarrel(u.barrel); if (!w.pierce) break; }
        else if (u && u.shootLight) { spawnSparks(hit.point, 8); G.hitShootLight(u.shootLight); if (!w.pierce) break; }
        else if (u && u.destructible) { spawnSparks(hit.point, 5); G.damageBarricade(u.destructible, w.dmg * G.dmgMul); if (!w.pierce) break; }
        else if (u && u.peerId) {
          const distMul = getDistMul(w, hit.distance);
          G.net.sendHit(u.peerId, w.dmg * G.dmgMul * u.mult * distMul, u.head, G.wIdx);
          G.snd.hit(hit.point, u.head);
          G.showHitMarker(false, u.head);
          if (!w.pierce) break;
        } else if (u && u.e) {
          const e = u.e;
          const distMul = getDistMul(w, hit.distance);
          e.hp -= w.dmg * G.dmgMul * u.mult * distMul;
          e.hitT = 0.1;
          G.snd.hit(e.g.position, u.head);
          G.showHitMarker(e.hp <= 0, u.head);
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
