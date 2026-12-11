const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, '..', 'data');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const LB_FILE = path.join(DATA_DIR, 'leaderboard.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const MODES = ['endless', 'blitz', 'boss'];
const DIFFS = ['easy', 'normal', 'hard'];

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function readBoards() {
  const parsed = readJson(LB_FILE, {});
  for (const m of MODES) if (!Array.isArray(parsed[m])) parsed[m] = [];
  return parsed;
}

function readUsers() {
  return readJson(USERS_FILE, {});
}

function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

function findUserByToken(users, authHeader) {
  const m = /^Bearer\s+([a-f0-9]+)$/i.exec(authHeader || '');
  if (!m) return null;
  const tok = m[1];
  for (const key of Object.keys(users)) {
    if (users[key].token === tok) return { key, ...users[key] };
  }
  return null;
}

app.use(express.json({ limit: '4kb' }));
app.use(express.static(PUBLIC_DIR));

app.post('/api/auth', (req, res) => {
  const rawName = String((req.body && req.body.name) || '').replace(/[^\w\s-]/g, '').trim().slice(0, 16);
  const pin = String((req.body && req.body.pin) || '').trim();
  if (rawName.length < 2) return res.status(400).json({ error: 'Name must be 2-16 characters' });
  if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits' });

  const users = readUsers();
  const key = rawName.toLowerCase();
  const existing = users[key];

  if (!existing) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPin(pin, salt);
    const token = crypto.randomBytes(24).toString('hex');
    users[key] = { name: rawName, salt, hash, token, createdAt: Date.now() };
    writeJson(USERS_FILE, users);
    return res.json({ ok: true, name: rawName, token, isNew: true });
  }

  const attempt = Buffer.from(hashPin(pin, existing.salt), 'hex');
  const stored = Buffer.from(existing.hash, 'hex');
  if (attempt.length !== stored.length || !crypto.timingSafeEqual(attempt, stored)) {
    return res.status(401).json({ error: 'Handle already claimed or wrong PIN' });
  }

  return res.json({ ok: true, name: existing.name, token: existing.token, isNew: false });
});

app.get('/api/me', (req, res) => {
  const user = findUserByToken(readUsers(), req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'Not signed in' });
  res.json({ name: user.name });
});

app.get('/api/leaderboard', (req, res) => {
  const mode = MODES.includes(req.query.mode) ? req.query.mode : 'endless';
  const boards = readBoards();
  res.set('Cache-Control', 'no-store').json({ mode, entries: boards[mode].slice(0, 15) });
});

app.post('/api/leaderboard', (req, res) => {
  const user = findUserByToken(readUsers(), req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'Sign in with your handle & PIN first' });

  const data = req.body || {};
  const mode = MODES.includes(data.mode) ? data.mode : null;
  if (!mode) return res.status(400).json({ error: 'Invalid mode' });

  const score = Math.max(0, Math.floor(Number(data.score) || 0));
  const wave = Math.max(0, Math.floor(Number(data.wave) || 0));
  const diff = DIFFS.includes(data.diff) ? data.diff : 'normal';

  const boards = readBoards();
  const idx = boards[mode].findIndex(e => (e.key || e.name.toLowerCase()) === user.key);
  if (idx >= 0) {
    const prev = boards[mode][idx];
    if (score > prev.score || (score === prev.score && wave > prev.wave)) {
      boards[mode][idx] = { key: user.key, name: user.name, score, wave, diff, ts: Date.now() };
    }
  } else {
    boards[mode].push({ key: user.key, name: user.name, score, wave, diff, ts: Date.now() });
  }

  boards[mode].sort((a, b) => b.score - a.score || b.wave - a.wave || a.ts - b.ts);
  boards[mode] = boards[mode].slice(0, 50);
  writeJson(LB_FILE, boards);

  res.set('Cache-Control', 'no-store').json({ mode, entries: boards[mode].slice(0, 15), name: user.name });
});

app.listen(PORT, () => {
  console.log(`Arena Shooter Express server running at http://localhost:${PORT}`);
});
