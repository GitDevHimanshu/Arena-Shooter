const express = require('express');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, '..', 'data');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const LB_FILE = path.join(DATA_DIR, 'leaderboard.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const MODES = ['endless', 'blitz', 'boss'];
const DIFFS = ['easy', 'normal', 'hard'];
const SKIN_UNLOCKS = { default: 1, carbon: 3, arctic: 6, crimson: 9, neon: 12, gold: 16 };
const xpForNext = lvl => 150 + lvl * 120 + lvl * lvl * 25;
function levelFromXp(xp = 0) {
  let lvl = 1, rem = Math.max(0, Math.floor(xp));
  while (rem >= xpForNext(lvl)) { rem -= xpForNext(lvl); lvl++; }
  return lvl;
}

function getLanUrls() {
  const real = [];
  const fallback = [];
  const nets = os.networkInterfaces();
  const isVirtual = name => /vethernet|wsl|hyper-v|docker|vmware|virtualbox|vbox|loopback/i.test(name);
  const rank = ip => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : 2);
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        const target = isVirtual(name) ? fallback : real;
        target.push(net.address);
      }
    }
  }
  const list = real.length ? real : fallback;
  list.sort((a, b) => rank(a) - rank(b));
  return list.map(ip => `http://${ip}:${PORT}`);
}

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

app.get('/api/lan-info', (req, res) => {
  res.json({ urls: getLanUrls(), port: PORT });
});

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
    users[key] = { name: rawName, salt, hash, token, xp: 0, skin: 'default', createdAt: Date.now() };
    writeJson(USERS_FILE, users);
    return res.json({ ok: true, name: rawName, token, xp: 0, skin: 'default', isNew: true });
  }

  const attempt = Buffer.from(hashPin(pin, existing.salt), 'hex');
  const stored = Buffer.from(existing.hash, 'hex');
  if (attempt.length !== stored.length || !crypto.timingSafeEqual(attempt, stored)) {
    return res.status(401).json({ error: 'Handle already claimed or wrong PIN' });
  }

  return res.json({ ok: true, name: existing.name, token: existing.token, xp: existing.xp || 0, skin: existing.skin || 'default', isNew: false });
});

app.get('/api/me', (req, res) => {
  const user = findUserByToken(readUsers(), req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'Not signed in' });
  res.json({ name: user.name, xp: user.xp || 0, skin: user.skin || 'default' });
});

app.post('/api/progress', (req, res) => {
  const users = readUsers();
  const user = findUserByToken(users, req.headers.authorization);
  if (!user) return res.status(401).json({ error: 'Not signed in' });
  const rec = users[user.key];
  const addXp = Math.max(0, Math.min(500, Math.floor(Number(req.body && req.body.addXp) || 0)));
  rec.xp = (rec.xp || 0) + addXp;
  const lvl = levelFromXp(rec.xp);
  const reqSkin = req.body && typeof req.body.skin === 'string' ? req.body.skin : null;
  if (reqSkin && SKIN_UNLOCKS[reqSkin] && lvl >= SKIN_UNLOCKS[reqSkin]) rec.skin = reqSkin;
  writeJson(USERS_FILE, users);
  res.json({ ok: true, xp: rec.xp, skin: rec.skin || 'default', level: lvl });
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

// WebRTC Signaling Server for Local/LAN P2P Free-For-All
const wss = new WebSocketServer({ server, path: '/ws' });
const rooms = new Map();

function genCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? genCode() : code;
}

function sendWs(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

wss.on('connection', ws => {
  ws.peerId = crypto.randomBytes(4).toString('hex');
  ws.roomCode = null;

  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'create') {
      const code = genCode();
      rooms.set(code, { host: ws, peers: new Map([[ws.peerId, ws]]) });
      ws.roomCode = code;
      sendWs(ws, { type: 'created', code, id: ws.peerId });
      return;
    }

    if (msg.type === 'join') {
      const code = String(msg.code || '').toUpperCase().trim();
      const room = rooms.get(code);
      if (!room) return sendWs(ws, { type: 'err', msg: 'Room not found' });
      if (room.peers.size >= 6) return sendWs(ws, { type: 'err', msg: 'Room is full (max 6)' });
      ws.roomCode = code;
      room.peers.set(ws.peerId, ws);
      sendWs(ws, { type: 'joined', code, id: ws.peerId, hostId: room.host.peerId });
      sendWs(room.host, { type: 'peer-join', id: ws.peerId, name: String(msg.name || 'Player').slice(0, 16) });
      return;
    }

    if (msg.type === 'sig' && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const target = room && room.peers.get(msg.to);
      if (target) sendWs(target, { type: 'sig', from: ws.peerId, sdp: msg.sdp, cand: msg.cand });
      return;
    }

    if (msg.type === 'relay' && ws.roomCode) {
      const room = rooms.get(ws.roomCode);
      const target = room && room.peers.get(msg.to);
      if (target) sendWs(target, { type: 'relay', from: ws.peerId, data: msg.data });
    }
  });

  ws.on('close', () => {
    const code = ws.roomCode;
    if (!code) return;
    const room = rooms.get(code);
    if (!room) return;
    room.peers.delete(ws.peerId);
    if (room.host === ws) {
      for (const p of room.peers.values()) sendWs(p, { type: 'host-left' });
      rooms.delete(code);
    } else {
      sendWs(room.host, { type: 'peer-left', id: ws.peerId });
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Arena Shooter server running at http://localhost:${PORT}`);
  const lans = getLanUrls();
  if (lans.length) console.log('LAN URLs for nearby players:', lans.join(', '));
});
