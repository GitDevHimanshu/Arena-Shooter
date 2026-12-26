const express = require('express');
const http = require('http');
const os = require('os');
const crypto = require('crypto');
const path = require('path');
const { WebSocketServer } = require('ws');
const db = require('./db');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MODES = ['endless', 'blitz', 'boss'];
const DIFFS = ['easy', 'normal', 'hard'];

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

function hashPin(pin, salt) {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

app.use(express.json({ limit: '16kb' }));
app.use(express.static(PUBLIC_DIR));

app.get('/api/lan-info', (req, res) => {
  res.json({ urls: getLanUrls(), port: PORT });
});

app.post('/api/auth', async (req, res) => {
  try {
    const rawName = String((req.body && req.body.name) || '').replace(/[^\w\s-]/g, '').trim().slice(0, 16);
    const pin = String((req.body && req.body.pin) || '').trim();
    if (rawName.length < 2) return res.status(400).json({ error: 'Name must be 2-16 characters' });
    if (!/^\d{4}$/.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 4 digits' });

    const key = rawName.toLowerCase();
    const existing = await db.getUserByKey(key);

    if (!existing) {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPin(pin, salt);
      const token = crypto.randomBytes(24).toString('hex');
      await db.createUser({ key, name: rawName, salt, hash, token });
      const profile = await db.getProfile(key);
      return res.json({ ok: true, name: rawName, token, isNew: true, profile });
    }

    const attempt = Buffer.from(hashPin(pin, existing.salt), 'hex');
    const stored = Buffer.from(existing.hash, 'hex');
    if (attempt.length !== stored.length || !crypto.timingSafeEqual(attempt, stored)) {
      return res.status(401).json({ error: 'Handle already claimed or wrong PIN' });
    }

    const profile = await db.getProfile(key);
    return res.json({ ok: true, name: existing.name, token: existing.token, isNew: false, profile });
  } catch (err) {
    console.error('Auth error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/me', async (req, res) => {
  try {
    const user = await db.getUserByToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Not signed in' });
    const profile = await db.getProfile(user.key);
    res.json({ name: user.name, profile });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/profile', async (req, res) => {
  try {
    const user = await db.getUserByToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Not signed in' });
    res.json({ profile: await db.getProfile(user.key) });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

app.put('/api/profile', async (req, res) => {
  try {
    const user = await db.getUserByToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Not signed in' });
    const profile = await db.upsertProfile(user.key, req.body || {});
    res.json({ ok: true, profile });
  } catch (err) {
    console.error('Profile save error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.get('/api/leaderboard', async (req, res) => {
  try {
    const mode = MODES.includes(req.query.mode) ? req.query.mode : 'endless';
    const entries = await db.getLeaderboard(mode);
    res.set('Cache-Control', 'no-store').json({ mode, entries });
  } catch (err) {
    console.error('Leaderboard fetch error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/leaderboard', async (req, res) => {
  try {
    const user = await db.getUserByToken(req.headers.authorization);
    if (!user) return res.status(401).json({ error: 'Sign in with your handle & PIN first' });

    const data = req.body || {};
    const mode = MODES.includes(data.mode) ? data.mode : null;
    if (!mode) return res.status(400).json({ error: 'Invalid mode' });

    const score = Math.max(0, Math.floor(Number(data.score) || 0));
    const wave = Math.max(0, Math.floor(Number(data.wave) || 0));
    const diff = DIFFS.includes(data.diff) ? data.diff : 'normal';

    const entries = await db.submitScore(mode, user, score, wave, diff);
    res.set('Cache-Control', 'no-store').json({ mode, entries, name: user.name });
  } catch (err) {
    console.error('Leaderboard submit error:', err);
    res.status(500).json({ error: 'Server error' });
  }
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
    if (msg.type === 'ping') return;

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

db.init().then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Arena Shooter server running at http://localhost:${PORT}`);
    const lans = getLanUrls();
    if (lans.length) console.log('LAN URLs for nearby players:', lans.join(', '));
  });
}).catch(err => {
  console.error('Database init failed:', err);
  process.exit(1);
});
