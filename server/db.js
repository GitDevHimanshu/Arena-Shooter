const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const MODES = ['endless', 'blitz', 'boss'];
const ENV_FILE = path.join(__dirname, '..', '.env');
let pool = null;

function loadLocalEnv() {
  if (!fs.existsSync(ENV_FILE)) return;
  const lines = fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

async function init() {
  loadLocalEnv();
  const DATABASE_URL = process.env.DATABASE_URL || '';
  if (!DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Add your Supabase Postgres URI to .env or Render Environment Variables.');
  }
  pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      user_key TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      salt TEXT NOT NULL,
      hash TEXT NOT NULL,
      token TEXT UNIQUE NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS player_profiles (
      user_key TEXT PRIMARY KEY REFERENCES users(user_key) ON DELETE CASCADE,
      char_cfg JSONB NOT NULL DEFAULT '{}'::jsonb,
      settings JSONB NOT NULL DEFAULT '{}'::jsonb,
      hud_layout JSONB NOT NULL DEFAULT '{}'::jsonb,
      progress JSONB NOT NULL DEFAULT '{}'::jsonb,
      updated_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS leaderboard (
      mode TEXT NOT NULL,
      user_key TEXT NOT NULL REFERENCES users(user_key) ON DELETE CASCADE,
      name TEXT NOT NULL,
      score INTEGER NOT NULL DEFAULT 0,
      wave INTEGER NOT NULL DEFAULT 0,
      diff TEXT NOT NULL DEFAULT 'normal',
      ts BIGINT NOT NULL,
      PRIMARY KEY (mode, user_key)
    );
    CREATE INDEX IF NOT EXISTS idx_lb_mode_score ON leaderboard (mode, score DESC, wave DESC, ts ASC);
  `);
  console.log('Connected to Supabase Postgres (users, player_profiles, leaderboard ready).');
}

async function getUserByKey(key) {
  const { rows } = await pool.query(
    'SELECT user_key AS key, name, salt, hash, token, created_at FROM users WHERE user_key = $1',
    [key]
  );
  return rows[0] || null;
}

async function getUserByToken(authHeader) {
  const m = /^Bearer\s+([a-f0-9]+)$/i.exec(authHeader || '');
  if (!m) return null;
  const { rows } = await pool.query(
    'SELECT user_key AS key, name, salt, hash, token, created_at FROM users WHERE token = $1',
    [m[1]]
  );
  return rows[0] || null;
}

async function createUser({ key, name, salt, hash, token }) {
  const now = Date.now();
  await pool.query(
    'INSERT INTO users (user_key, name, salt, hash, token, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
    [key, name, salt, hash, token, now]
  );
  await pool.query(
    'INSERT INTO player_profiles (user_key, updated_at) VALUES ($1, $2) ON CONFLICT (user_key) DO NOTHING',
    [key, now]
  );
}

async function getProfile(key) {
  const { rows } = await pool.query(
    'SELECT char_cfg, settings, hud_layout, progress FROM player_profiles WHERE user_key = $1',
    [key]
  );
  return rows[0] || { char_cfg: {}, settings: {}, hud_layout: {}, progress: {} };
}

async function upsertProfile(key, patch = {}) {
  const cur = await getProfile(key);
  const next = {
    char_cfg: patch.char_cfg ? { ...cur.char_cfg, ...patch.char_cfg } : (cur.char_cfg || {}),
    settings: patch.settings ? { ...cur.settings, ...patch.settings } : (cur.settings || {}),
    hud_layout: patch.hud_layout !== undefined ? patch.hud_layout : (cur.hud_layout || {}),
    progress: patch.progress ? { ...cur.progress, ...patch.progress } : (cur.progress || {})
  };
  if (patch.progress && cur.progress) {
    next.progress.bestScore = Math.max(Number(cur.progress.bestScore || 0), Number(patch.progress.bestScore || 0));
    next.progress.bestWave = Math.max(Number(cur.progress.bestWave || 0), Number(patch.progress.bestWave || 0));
    next.progress.gamesPlayed = Number(cur.progress.gamesPlayed || 0) + Number(patch.progress.addGames || 0);
    next.progress.mpKills = Number(cur.progress.mpKills || 0) + Number(patch.progress.addMpKills || 0);
    next.progress.mpWins = Number(cur.progress.mpWins || 0) + Number(patch.progress.addMpWin || 0);
    if (patch.progress.addWepStats && typeof patch.progress.addWepStats === 'object') {
      const ws = { ...(cur.progress.wepStats || {}) };
      for (const w of ['Pistol', 'Rifle', 'Shotgun', 'Sniper', 'Rocket', 'Knife']) {
        const d = patch.progress.addWepStats[w];
        if (!d) continue;
        const prev = ws[w] || { kills: 0, hs: 0 };
        const addK = Math.min(500, Math.max(0, Math.floor(Number(d.kills) || 0)));
        const addH = Math.min(500, Math.max(0, Math.floor(Number(d.hs) || 0)));
        ws[w] = { kills: Number(prev.kills || 0) + addK, hs: Number(prev.hs || 0) + addH };
      }
      next.progress.wepStats = ws;
    }
    delete next.progress.addGames; delete next.progress.addMpKills; delete next.progress.addMpWin; delete next.progress.addWepStats;
  }
  const now = Date.now();
  await pool.query(
    `INSERT INTO player_profiles (user_key, char_cfg, settings, hud_layout, progress, updated_at)
     VALUES ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5::jsonb, $6)
     ON CONFLICT (user_key) DO UPDATE SET
       char_cfg = EXCLUDED.char_cfg,
       settings = EXCLUDED.settings,
       hud_layout = EXCLUDED.hud_layout,
       progress = EXCLUDED.progress,
       updated_at = EXCLUDED.updated_at`,
    [key, JSON.stringify(next.char_cfg), JSON.stringify(next.settings), JSON.stringify(next.hud_layout), JSON.stringify(next.progress), now]
  );
  return next;
}

async function getLeaderboard(mode) {
  const m = MODES.includes(mode) ? mode : 'endless';
  const { rows } = await pool.query(
    'SELECT user_key AS key, name, score, wave, diff, ts FROM leaderboard WHERE mode = $1 ORDER BY score DESC, wave DESC, ts ASC LIMIT 15',
    [m]
  );
  return rows;
}

async function submitScore(mode, user, score, wave, diff) {
  const now = Date.now();
  await pool.query(
    `INSERT INTO leaderboard (mode, user_key, name, score, wave, diff, ts)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (mode, user_key) DO UPDATE SET
       name = EXCLUDED.name,
       score = CASE WHEN EXCLUDED.score > leaderboard.score THEN EXCLUDED.score ELSE leaderboard.score END,
       wave = CASE WHEN EXCLUDED.score > leaderboard.score OR (EXCLUDED.score = leaderboard.score AND EXCLUDED.wave > leaderboard.wave) THEN EXCLUDED.wave ELSE leaderboard.wave END,
       diff = CASE WHEN EXCLUDED.score >= leaderboard.score THEN EXCLUDED.diff ELSE leaderboard.diff END,
       ts = CASE WHEN EXCLUDED.score > leaderboard.score THEN EXCLUDED.ts ELSE leaderboard.ts END`,
    [mode, user.key, user.name, score, wave, diff, now]
  );
  await upsertProfile(user.key, { progress: { bestScore: score, bestWave: wave, addGames: 1 } });
  return getLeaderboard(mode);
}

module.exports = {
  init,
  isPostgres: () => !!pool,
  getUserByKey,
  getUserByToken,
  createUser,
  getProfile,
  upsertProfile,
  getLeaderboard,
  submitScore
};
