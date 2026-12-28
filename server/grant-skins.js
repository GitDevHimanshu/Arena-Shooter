const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const ENV_FILE = path.join(__dirname, '..', '.env');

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

const UNLOCK_REQS = {
  Pistol: { kills: 600, hs: 150 },
  Rifle: { kills: 1000, hs: 0 },
  Shotgun: { kills: 750, hs: 180 },
  Sniper: { kills: 550, hs: 250 },
  Rocket: { kills: 500, hs: 0 },
  SMG: { kills: 800, hs: 160 },
  Knife: { kills: 400, hs: 0 }
};

async function main() {
  loadLocalEnv();
  const targetName = (process.argv[2] || 'Hanna').trim();
  const userKey = targetName.toLowerCase();
  const DATABASE_URL = process.env.DATABASE_URL || '';
  if (!DATABASE_URL) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1') ? false : { rejectUnauthorized: false }
  });

  try {
    const { rows: users } = await pool.query('SELECT user_key, name FROM users WHERE user_key = $1', [userKey]);
    if (!users.length) {
      console.error(`User "${targetName}" (key: "${userKey}") not found in users table.`);
      process.exit(1);
    }

    const { rows: profRows } = await pool.query(
      'SELECT char_cfg, progress FROM player_profiles WHERE user_key = $1',
      [userKey]
    );
    const cur = profRows[0] || { char_cfg: {}, progress: {} };
    const curProg = cur.progress || {};
    const curWep = curProg.wepStats || {};

    const nextWep = { ...curWep };
    for (const [w, req] of Object.entries(UNLOCK_REQS)) {
      const prev = curWep[w] || { kills: 0, hs: 0 };
      nextWep[w] = {
        kills: Math.max(Number(prev.kills || 0), req.kills),
        hs: Math.max(Number(prev.hs || 0), req.hs)
      };
    }

    const nextProgress = {
      ...curProg,
      bestWave: Math.max(Number(curProg.bestWave || 0), 15),
      mpKills: Math.max(Number(curProg.mpKills || 0), 50),
      mpWins: Math.max(Number(curProg.mpWins || 0), 3),
      wepStats: nextWep
    };

    const nextCharCfg = {
      ...(cur.char_cfg || {}),
      wepSkins: {
        Pistol: true,
        Rifle: true,
        Shotgun: true,
        Sniper: true,
        Rocket: true,
        SMG: true,
        Knife: true
      }
    };

    await pool.query(
      `INSERT INTO player_profiles (user_key, char_cfg, progress, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, $4)
       ON CONFLICT (user_key) DO UPDATE SET
         char_cfg = EXCLUDED.char_cfg,
         progress = EXCLUDED.progress,
         updated_at = EXCLUDED.updated_at`,
      [userKey, JSON.stringify(nextCharCfg), JSON.stringify(nextProgress), Date.now()]
    );

    console.log(`Granted all weapon & character skins to "${users[0].name}" (${userKey}).`);
  } finally {
    await pool.end();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
