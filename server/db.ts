import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { INDIA_STATE_POLITICS } from "../src/lib/indiaStatesData.ts";

const dataDir = path.resolve(process.cwd(), "data");
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, "arena.sqlite");

function openArenaDatabase(): DatabaseSync {
  const initPragmas = `
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA wal_autocheckpoint = 1000;
    PRAGMA busy_timeout = 5000;
    PRAGMA cache_size = -16000;
    PRAGMA temp_store = MEMORY;
    PRAGMA foreign_keys = ON;
  `;
  try {
    const candidate = new DatabaseSync(dbPath);
    candidate.exec(initPragmas);
    return candidate;
  } catch {
    try {
      for (const suffix of ["", "-wal", "-shm"]) {
        fs.rmSync(`${dbPath}${suffix}`, { force: true });
      }
    } catch {
      // ignore cleanup error
    }
    const fresh = new DatabaseSync(dbPath);
    fresh.exec(initPragmas);
    return fresh;
  }
}

export const db = openArenaDatabase();

db.exec(`
  CREATE TABLE IF NOT EXISTS markets (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    question TEXT NOT NULL,
    question_hi TEXT,
    blurb TEXT NOT NULL,
    blurb_hi TEXT,
    closes_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    winning_outcome_id TEXT,
    settled_at INTEGER,
    settlement_note TEXT,
    sponsored INTEGER NOT NULL DEFAULT 0,
    sponsor TEXT,
    stake INTEGER NOT NULL DEFAULT 50,
    league TEXT NOT NULL,
    is_hot_battle INTEGER NOT NULL DEFAULT 0,
    resolution_oracle TEXT NOT NULL,
    resolution_rule TEXT NOT NULL,
    sybils_blocked INTEGER NOT NULL DEFAULT 0,
    blackout_active INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS outcomes (
    market_id TEXT NOT NULL,
    id TEXT NOT NULL,
    label TEXT NOT NULL,
    label_hi TEXT,
    color TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (market_id, id),
    FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    token TEXT PRIMARY KEY,
    handle TEXT NOT NULL,
    tier TEXT NOT NULL DEFAULT 'guest',
    phone_masked TEXT,
    city TEXT NOT NULL DEFAULT 'Lucknow',
    state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
    age_band TEXT NOT NULL DEFAULT '25-39',
    locale_type TEXT NOT NULL DEFAULT 'urban',
    rep INTEGER NOT NULL DEFAULT 1000,
    accuracy_pct REAL NOT NULL DEFAULT 74.0,
    avg_brier REAL NOT NULL DEFAULT 0.18,
    badge TEXT NOT NULL DEFAULT 'Guest Observer (0.25x)',
    is_superforecaster INTEGER NOT NULL DEFAULT 0,
    pow_solved INTEGER NOT NULL DEFAULT 0,
    streak_days INTEGER NOT NULL DEFAULT 1,
    last_vote_at INTEGER,
    badges TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ballots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    market_id TEXT NOT NULL,
    outcome_id TEXT NOT NULL,
    voter_token TEXT NOT NULL,
    trust_tier TEXT NOT NULL DEFAULT 'guest',
    weight REAL NOT NULL DEFAULT 0.25,
    confidence_pct REAL NOT NULL DEFAULT 70.0,
    stake_rep INTEGER NOT NULL DEFAULT 50,
    is_superforecaster INTEGER NOT NULL DEFAULT 0,
    city TEXT NOT NULL DEFAULT 'Lucknow',
    state TEXT NOT NULL DEFAULT 'Uttar Pradesh',
    age_band TEXT NOT NULL DEFAULT '25-39',
    locale_type TEXT NOT NULL DEFAULT 'urban',
    settled_brier REAL,
    settled_payout INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER,
    UNIQUE (market_id, voter_token),
    FOREIGN KEY (market_id, outcome_id) REFERENCES outcomes(market_id, id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_ballots_market_time ON ballots(market_id, created_at);

  CREATE TABLE IF NOT EXISTS debates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    market_id TEXT NOT NULL,
    handle TEXT NOT NULL,
    badge TEXT NOT NULL,
    accuracy_pct REAL NOT NULL,
    tier TEXT NOT NULL,
    outcome_id TEXT NOT NULL,
    body TEXT NOT NULL,
    upvotes INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reactions (
    market_id TEXT NOT NULL,
    emoji TEXT NOT NULL,
    label TEXT NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (market_id, emoji)
  );

  CREATE TABLE IF NOT EXISTS sponsored_campaigns (
    id TEXT PRIMARY KEY,
    brand_name TEXT NOT NULL,
    question TEXT NOT NULL,
    target_region TEXT NOT NULL,
    budget_inr INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS market_proposals (
    id TEXT PRIMARY KEY,
    proposer_token TEXT NOT NULL,
    proposer_handle TEXT NOT NULL,
    category TEXT NOT NULL,
    question TEXT NOT NULL,
    blurb TEXT NOT NULL,
    resolution_oracle TEXT NOT NULL,
    resolution_rule TEXT NOT NULL,
    options_json TEXT NOT NULL,
    closes_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    passcode_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    claimed_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS wall_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    market_id TEXT,
    outcome_id TEXT,
    city TEXT NOT NULL DEFAULT 'India',
    trust_tier TEXT NOT NULL DEFAULT 'guest',
    credibility_tag TEXT NOT NULL DEFAULT 'Anonymous Citizen',
    accuracy_rank REAL NOT NULL DEFAULT 50.0,
    author_badges TEXT NOT NULL DEFAULT '[]',
    streak_days INTEGER NOT NULL DEFAULT 0,
    is_pinned_pulse INTEGER NOT NULL DEFAULT 0,
    group_name TEXT,
    normalized_body TEXT,
    tone TEXT NOT NULL DEFAULT 'open',
    body TEXT NOT NULL,
    agree_count INTEGER NOT NULL DEFAULT 0,
    sharp_count INTEGER NOT NULL DEFAULT 0,
    flag_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    topic TEXT NOT NULL,
    description TEXT NOT NULL,
    is_private INTEGER NOT NULL DEFAULT 0,
    is_burn_room INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER,
    invite_code TEXT,
    market_id TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS group_members (
    group_id TEXT NOT NULL,
    voter_token TEXT NOT NULL,
    room_mask TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (group_id, voter_token),
    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS group_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id TEXT NOT NULL,
    room_mask TEXT NOT NULL,
    trust_tier TEXT NOT NULL DEFAULT 'guest',
    market_id TEXT,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (group_id) REFERENCES groups(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS constituency_votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    constituency_id TEXT NOT NULL,
    market_id TEXT NOT NULL,
    outcome_id TEXT NOT NULL,
    voter_token TEXT NOT NULL,
    weight REAL NOT NULL DEFAULT 1.0,
    created_at INTEGER NOT NULL,
    UNIQUE (constituency_id, voter_token)
  );

  CREATE TABLE IF NOT EXISTS watchlist (
    voter_token TEXT NOT NULL,
    market_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (voter_token, market_id),
    FOREIGN KEY (market_id) REFERENCES markets(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_watchlist_voter ON watchlist(voter_token, created_at DESC);

  CREATE TABLE IF NOT EXISTS webauthn_credentials (
    credential_id TEXT PRIMARY KEY,
    voter_token TEXT NOT NULL,
    public_key_spki TEXT NOT NULL,
    public_key_alg INTEGER NOT NULL DEFAULT -7,
    sign_count INTEGER NOT NULL DEFAULT 0,
    transports TEXT NOT NULL DEFAULT '[]',
    device_label TEXT NOT NULL DEFAULT 'Security Passkey',
    created_at INTEGER NOT NULL,
    last_used_at INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_webauthn_voter ON webauthn_credentials(voter_token);

  CREATE TABLE IF NOT EXISTS ask_india_questions (
    id TEXT PRIMARY KEY,
    voter_token TEXT NOT NULL,
    author_handle TEXT NOT NULL,
    author_city TEXT NOT NULL DEFAULT 'New Delhi',
    category TEXT NOT NULL DEFAULT 'elections',
    question TEXT NOT NULL,
    options_json TEXT NOT NULL,
    base_votes INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS ask_india_votes (
    question_id TEXT NOT NULL,
    voter_token TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (question_id, voter_token),
    FOREIGN KEY (question_id) REFERENCES ask_india_questions(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_ask_india_votes_qid ON ask_india_votes(question_id);
`);

export const UP_CONSTITUENCIES = [
  { id: "varanasi-north", seatNo: 388, name: "Varanasi North", zone: "Purvanchal", district: "Varanasi" },
  { id: "gorakhpur-urban", seatNo: 322, name: "Gorakhpur Urban", zone: "Purvanchal", district: "Gorakhpur" },
  { id: "azamgarh", seatNo: 347, name: "Azamgarh Sadar", zone: "Purvanchal", district: "Azamgarh" },
  { id: "ghazipur", seatNo: 375, name: "Ghazipur", zone: "Purvanchal", district: "Ghazipur" },
  { id: "lucknow-central", seatNo: 174, name: "Lucknow Central", zone: "Awadh", district: "Lucknow" },
  { id: "ayodhya", seatNo: 275, name: "Ayodhya", zone: "Awadh", district: "Ayodhya" },
  { id: "amethi", seatNo: 186, name: "Amethi", zone: "Awadh", district: "Amethi" },
  { id: "rae-bareli", seatNo: 180, name: "Rae Bareli", zone: "Awadh", district: "Rae Bareli" },
  { id: "noida", seatNo: 61, name: "Noida", zone: "West UP", district: "Gautam Buddha Nagar" },
  { id: "meerut", seatNo: 48, name: "Meerut", zone: "West UP", district: "Meerut" },
  { id: "agra-south", seatNo: 89, name: "Agra South", zone: "West UP", district: "Agra" },
  { id: "muzaffarnagar", seatNo: 14, name: "Muzaffarnagar", zone: "West UP", district: "Muzaffarnagar" },
  { id: "jhansi-nagar", seatNo: 223, name: "Jhansi Nagar", zone: "Bundelkhand", district: "Jhansi" },
  { id: "banda", seatNo: 235, name: "Banda", zone: "Bundelkhand", district: "Banda" },
  { id: "bareilly", seatNo: 124, name: "Bareilly", zone: "Rohilkhand", district: "Bareilly" },
  { id: "rampur", seatNo: 37, name: "Rampur", zone: "Rohilkhand", district: "Rampur" },
] as const;

function runSchemaMigrations() {
  const safeAlter = (sql: string) => {
    try {
      db.exec(sql);
    } catch {
      // Column already exists
    }
  };

  safeAlter("ALTER TABLE markets ADD COLUMN winning_outcome_id TEXT");
  safeAlter("ALTER TABLE markets ADD COLUMN settled_at INTEGER");
  safeAlter("ALTER TABLE markets ADD COLUMN settlement_note TEXT");
  safeAlter("ALTER TABLE markets ADD COLUMN blackout_active INTEGER NOT NULL DEFAULT 0");

  safeAlter("ALTER TABLE outcomes ADD COLUMN party TEXT");
  safeAlter("ALTER TABLE outcomes ADD COLUMN role TEXT");
  safeAlter("ALTER TABLE outcomes ADD COLUMN avatar_id TEXT");

  safeAlter("ALTER TABLE users ADD COLUMN age_band TEXT NOT NULL DEFAULT '25-39'");
  safeAlter("ALTER TABLE users ADD COLUMN locale_type TEXT NOT NULL DEFAULT 'urban'");
  safeAlter("ALTER TABLE users ADD COLUMN avg_brier REAL NOT NULL DEFAULT 0.18");
  safeAlter("ALTER TABLE users ADD COLUMN streak_days INTEGER NOT NULL DEFAULT 1");
  safeAlter("ALTER TABLE users ADD COLUMN last_vote_at INTEGER");
  safeAlter("ALTER TABLE users ADD COLUMN badges TEXT NOT NULL DEFAULT '[]'");
  safeAlter("ALTER TABLE users ADD COLUMN neon_user_id TEXT");
  safeAlter("ALTER TABLE users ADD COLUMN phone_hash TEXT");
  safeAlter("ALTER TABLE users ADD COLUMN webauthn_verified INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE users ADD COLUMN hardware_key_hash TEXT");

  safeAlter("ALTER TABLE ballots ADD COLUMN confidence_pct REAL NOT NULL DEFAULT 70.0");
  safeAlter("ALTER TABLE ballots ADD COLUMN stake_rep INTEGER NOT NULL DEFAULT 50");
  safeAlter("ALTER TABLE ballots ADD COLUMN age_band TEXT NOT NULL DEFAULT '25-39'");
  safeAlter("ALTER TABLE ballots ADD COLUMN locale_type TEXT NOT NULL DEFAULT 'urban'");
  safeAlter("ALTER TABLE ballots ADD COLUMN settled_brier REAL");
  safeAlter("ALTER TABLE ballots ADD COLUMN settled_payout INTEGER");
  safeAlter("ALTER TABLE ballots ADD COLUMN updated_at INTEGER");
  safeAlter("ALTER TABLE ballots ADD COLUMN ip_hash TEXT");
  safeAlter("ALTER TABLE ballots ADD COLUMN subnet_hash TEXT");
  safeAlter("ALTER TABLE ballots ADD COLUMN device_hash TEXT");
  safeAlter("ALTER TABLE ballots ADD COLUMN revision_count INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE ballots ADD COLUMN integrity_flag TEXT NOT NULL DEFAULT 'clean'");
  safeAlter("ALTER TABLE ballots ADD COLUMN hardware_key_hash TEXT");
  safeAlter("ALTER TABLE ballots ADD COLUMN hardware_id_hash TEXT");
  safeAlter("ALTER TABLE ballots ADD COLUMN hardware_integrity_hash TEXT");
  safeAlter("ALTER TABLE ballots ADD COLUMN hardware_rotation_epoch INTEGER");
  safeAlter("ALTER TABLE ballots ADD COLUMN webauthn_verified INTEGER NOT NULL DEFAULT 0");

  safeAlter("ALTER TABLE wall_posts ADD COLUMN accuracy_rank REAL NOT NULL DEFAULT 50.0");
  safeAlter("ALTER TABLE wall_posts ADD COLUMN is_pinned_pulse INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE wall_posts ADD COLUMN group_name TEXT");
  safeAlter("ALTER TABLE wall_posts ADD COLUMN normalized_body TEXT");
  safeAlter("ALTER TABLE wall_posts ADD COLUMN author_badges TEXT NOT NULL DEFAULT '[]'");
  safeAlter("ALTER TABLE wall_posts ADD COLUMN streak_days INTEGER NOT NULL DEFAULT 0");

  safeAlter("ALTER TABLE groups ADD COLUMN is_burn_room INTEGER NOT NULL DEFAULT 0");
  safeAlter("ALTER TABLE groups ADD COLUMN expires_at INTEGER");

  safeAlter("ALTER TABLE ask_india_votes ADD COLUMN ip_hash TEXT");
  safeAlter("ALTER TABLE ask_india_votes ADD COLUMN device_hash TEXT");

  // Covering indexes for O(1) user portfolio lookups, identity linking, anti-sybil checks, and market aggregations
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_ballots_voter_market ON ballots(voter_token, market_id);
    CREATE INDEX IF NOT EXISTS idx_ballots_market_outcome ON ballots(market_id, outcome_id);
    CREATE INDEX IF NOT EXISTS idx_ballots_market_created ON ballots(market_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_ballots_market_ip ON ballots(market_id, ip_hash);
    CREATE INDEX IF NOT EXISTS idx_ballots_market_device ON ballots(market_id, device_hash);
    CREATE INDEX IF NOT EXISTS idx_ballots_market_hwkey ON ballots(market_id, hardware_key_hash);
    CREATE INDEX IF NOT EXISTS idx_ballots_market_hwid ON ballots(market_id, hardware_id_hash);
    CREATE INDEX IF NOT EXISTS idx_ballots_market_subnet_time ON ballots(market_id, subnet_hash, created_at);
    CREATE INDEX IF NOT EXISTS idx_users_phone_hash ON users(phone_hash) WHERE phone_hash IS NOT NULL;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_neon_user_id ON users(neon_user_id) WHERE neon_user_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_ask_india_votes_device ON ask_india_votes(question_id, device_hash);
    CREATE INDEX IF NOT EXISTS idx_ask_india_votes_ip ON ask_india_votes(question_id, ip_hash);
  `);

  // Clean any legacy synthetic surge_* or diagnostic swarm_* ballots from test runs
  db.prepare("DELETE FROM ballots WHERE voter_token LIKE 'surge_%' OR voter_token LIKE 'swarm_user_%' OR voter_token LIKE 'diag_voter_%'").run();
  db.prepare("DELETE FROM users WHERE token LIKE 'swarm_user_%' OR token LIKE 'diag_voter_%'").run();
  db.prepare("DELETE FROM ask_india_votes WHERE voter_token LIKE 'swarm_user_%' OR voter_token LIKE 'test_audit_voter_%'").run();

  // Backfill diverse demographic strata on existing seeded ballots for genuine post-stratification
  db.exec(`
    UPDATE ballots
    SET
      locale_type = CASE (id % 5)
        WHEN 0 THEN 'rural'
        WHEN 1 THEN 'semi-urban'
        ELSE 'urban'
      END,
      age_band = CASE (id % 4)
        WHEN 0 THEN '18-24'
        WHEN 1 THEN '25-39'
        WHEN 2 THEN '40-59'
        ELSE '60+'
      END,
      confidence_pct = CASE (id % 5)
        WHEN 0 THEN 62
        WHEN 1 THEN 72
        WHEN 2 THEN 78
        WHEN 3 THEN 85
        ELSE 68
      END
    WHERE voter_token LIKE 'seed-%' AND locale_type = 'urban' AND age_band = '25-39'
  `);
}

function seedLeagueUsersAndSettledBenchmark() {
  const now = Date.now();
  const leagueSeed = [
    {
      token: "seed_usr_wankhede",
      handle: "Wankhede_Pulse",
      city: "Mumbai",
      state: "Maharashtra",
      rep: 4820,
      acc: 91.4,
      brier: 0.082,
      badge: "Top 1% IPL Forecaster",
      streak: 14,
      badges: ["OTP Verified", "Top 5% Calibrated", "14d Streak"],
    },
    {
      token: "seed_usr_lucknow",
      handle: "Lucknow_Quant",
      city: "Lucknow",
      state: "Uttar Pradesh",
      rep: 4390,
      acc: 89.2,
      brier: 0.095,
      badge: "UP Politics Specialist",
      streak: 11,
      badges: ["OTP Verified", "Top 5% Calibrated"],
    },
    {
      token: "seed_usr_awadh",
      handle: "Awadh_Forecaster",
      city: "Varanasi",
      state: "Uttar Pradesh",
      rep: 3760,
      acc: 86.8,
      brier: 0.114,
      badge: "Top 5% Macro & Polls",
      streak: 8,
      badges: ["OTP Verified", "Early Caller"],
    },
    {
      token: "seed_usr_mint",
      handle: "Mint_Street_Desk",
      city: "Bengaluru",
      state: "Karnataka",
      rep: 3410,
      acc: 85.4,
      brier: 0.128,
      badge: "RBI Policy Specialist",
      streak: 6,
      badges: ["OTP Verified", "Macro Hawk"],
    },
  ];

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users
      (token, handle, tier, phone_masked, city, state, age_band, locale_type, rep, accuracy_pct, avg_brier, badge, is_superforecaster, pow_solved, streak_days, badges, created_at)
    VALUES (?, ?, 'verified', '+91-XXXXXX4092', ?, ?, '25-39', 'urban', ?, ?, ?, ?, 1, 24, ?, ?, ?)
  `);

  for (const u of leagueSeed) {
    insertUser.run(
      u.token,
      u.handle,
      u.city,
      u.state,
      u.rep,
      u.acc,
      u.brier,
      u.badge,
      u.streak,
      JSON.stringify(u.badges),
      now - 30 * 86400_000,
    );
  }

  // Ensure seeded group members exist for accurate non-inflated member counts & group leaderboards
  const insertMember = db.prepare(`
    INSERT OR IGNORE INTO group_members (group_id, voter_token, room_mask, joined_at)
    VALUES (?, ?, ?, ?)
  `);
  const groupIds = ["grp-up-ground", "grp-ipl-tacticians", "grp-macro-hawks"];
  for (const gId of groupIds) {
    const exists = db.prepare("SELECT id FROM groups WHERE id = ?").get(gId);
    if (exists) {
      insertMember.run(gId, "seed_usr_lucknow", "Mask #14", now - 80_000_000);
      insertMember.run(gId, "seed_usr_awadh", "Mask #07", now - 60_000_000);
      insertMember.run(gId, "seed_usr_wankhede", "Mask #29", now - 40_000_000);
      insertMember.run(gId, "seed_usr_mint", "Mask #03", now - 20_000_000);
    }
  }

  // Seed one transparent resolved market in SQLite so the Settled Calibration Ledger has real verified records
  const settledExists = db
    .prepare("SELECT id FROM markets WHERE id = 'rbi-oct-2026-settled'")
    .get();
  if (!settledExists) {
    db.prepare(`
      INSERT INTO markets (id, category, question, question_hi, blurb, blurb_hi, closes_at, status, winning_outcome_id, settled_at, settlement_note, sponsored, sponsor, stake, league, is_hot_battle, resolution_oracle, resolution_rule, sybils_blocked, sort_order)
      VALUES ('rbi-oct-2026-settled', 'economy', 'RBI October 2026 MPC: Did RBI hold the Repo Rate steady?', 'RBI अक्टूबर 2026 MPC: क्या RBI ने रेपो रेट स्थिर रखा?', 'Resolved historical benchmark market verified against official RBI MPC statement.', 'आधिकारिक RBI MPC बयान के विरुद्ध सत्यापित पूर्ण बाज़ार।', ?, 'settled', 'hold', ?, 'Resolved to Hold Steady per official Reserve Bank of India MPC resolution.', 0, NULL, 50, 'RBI Macro Quarter', 0, 'Reserve Bank of India (RBI) Official Press Release', 'Resolves to Hold Steady if policy repo rate remained unchanged.', 27, 90)
    `).run(new Date(now - 20 * 86400_000).toISOString(), now - 19 * 86400_000);

    db.prepare(
      "INSERT OR IGNORE INTO outcomes (market_id, id, label, label_hi, color, sort_order) VALUES ('rbi-oct-2026-settled', 'hold', 'Hold Steady', 'दरें स्थिर', '#0d9488', 1)",
    ).run();
    db.prepare(
      "INSERT OR IGNORE INTO outcomes (market_id, id, label, label_hi, color, sort_order) VALUES ('rbi-oct-2026-settled', 'cut', 'Cut 25 bps', '25 bps कटौती', '#ea580c', 2)",
    ).run();

    const insBal = db.prepare(`
      INSERT OR IGNORE INTO ballots
        (market_id, outcome_id, voter_token, trust_tier, weight, confidence_pct, stake_rep, is_superforecaster, city, state, age_band, locale_type, settled_brier, settled_payout, created_at, updated_at)
      VALUES ('rbi-oct-2026-settled', ?, ?, 'verified', 1.0, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (let i = 0; i < 64; i++) {
      const win = i % 10 < 7;
      const isSuper = i % 6 === 0 ? 1 : 0;
      const outcomeId = isSuper ? (i % 12 === 0 ? "cut" : "hold") : win ? "hold" : "cut";
      const conf = outcomeId === "hold" ? 76 : 64;
      const brier = outcomeId === "hold" ? 0.0576 : 0.4096;
      const skillDelta = outcomeId === "hold" ? 24 : -16;
      insBal.run(
        outcomeId,
        i < 4 ? leagueSeed[i].token : `seed-settled-rbi-${i}`,
        conf,
        isSuper,
        i % 2 === 0 ? "Mumbai" : "Bengaluru",
        i % 2 === 0 ? "Maharashtra" : "Karnataka",
        i % 3 === 0 ? "40-59" : "25-39",
        i % 4 === 0 ? "semi-urban" : "urban",
        brier,
        skillDelta,
        now - (24 - (i % 12)) * 86400_000,
        now - (24 - (i % 12)) * 86400_000,
      );
    }
  }
}

function seedCommunityIfEmpty() {
  const constCnt = db.prepare("SELECT COUNT(*) as cnt FROM constituency_votes").get() as { cnt: number };
  if (constCnt.cnt === 0) {
    const insertSeatVote = db.prepare(`
      INSERT INTO constituency_votes (constituency_id, market_id, outcome_id, voter_token, weight, created_at)
      VALUES (?, 'up-election-2027', ?, ?, ?, ?)
    `);
    const nowSeat = Date.now();
    UP_CONSTITUENCIES.forEach((seat, sIdx) => {
      const counts: Record<string, number> =
        seat.zone === "Purvanchal"
          ? { bjp: 14, sp: 13, inc: 3, bsp: 3, oth: 2 }
          : seat.zone === "Awadh"
            ? { bjp: 15, sp: 10, inc: 6, bsp: 2, oth: 2 }
            : seat.zone === "West UP"
              ? { bjp: 16, sp: 12, inc: 3, bsp: 4, oth: 2 }
              : seat.zone === "Bundelkhand"
                ? { bjp: 13, sp: 11, inc: 3, bsp: 4, oth: 1 }
                : { bjp: 12, sp: 14, inc: 4, bsp: 3, oth: 2 };
      if (seat.id === "gorakhpur-urban" || seat.id === "ayodhya" || seat.id === "noida") {
        counts.bjp += 8;
      }
      if (seat.id === "azamgarh" || seat.id === "rampur") {
        counts.sp += 7;
      }
      if (seat.id === "rae-bareli" || seat.id === "amethi") {
        counts.inc += 9;
      }
      let seq = 0;
      for (const [outcomeId, num] of Object.entries(counts)) {
        for (let k = 0; k < num; k++) {
          seq++;
          insertSeatVote.run(
            seat.id,
            outcomeId,
            `seed-seat-${sIdx}-${seq}`,
            1.0,
            nowSeat - seq * 60_000,
          );
        }
      }
    });
  }

  const wallCnt = db.prepare("SELECT COUNT(*) as cnt FROM wall_posts").get() as { cnt: number };
  const now = Date.now();
  if (wallCnt.cnt === 0) {
    const insertWall = db.prepare(`
      INSERT INTO wall_posts (market_id, outcome_id, city, trust_tier, credibility_tag, accuracy_rank, is_pinned_pulse, group_name, normalized_body, tone, body, agree_count, sharp_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertWall.run(
      "up-election-2027",
      "sp",
      "Varanasi",
      "verified",
      "UP 2027 Ground Pulse · Group Consensus",
      95.0,
      1,
      "UP 2027 Ground Pulse",
      "varanasiboothwatchgroupconsensustighteningmargininruralpockets",
      "shift",
      "Group Consensus Summary: Varanasi & Purvanchal rural pockets show a tightening contest while urban belts hold steady.",
      58,
      31,
      now - 4200_000,
    );
    insertWall.run(
      "up-election-2027",
      "sp",
      "Prayagraj",
      "verified",
      "Verified Human (1.0x)",
      84.0,
      0,
      null,
      "notvchanneltalksaboutthisbutruralyouthturnout",
      "shift",
      "No TV channel talks about this, but rural youth turnout around Prayagraj & Kaushambi feels way tighter than headlines suggest. People are voting quietly without putting flags on bikes.",
      28,
      19,
      now - 5400_000,
    );
    insertWall.run(
      "rbi-repo-rate-dec",
      "hold",
      "Mumbai",
      "verified",
      "Top 5% Calibrated Voice",
      93.5,
      0,
      null,
      "vegetablepricesatlocalmandishaventcooledyet",
      "insight",
      "Vegetable prices at local mandis haven't cooled yet. Hard to see RBI rushing a 25 bps cut before food inflation settles below 4.5%.",
      22,
      15,
      now - 3600_000,
    );
    insertWall.run(
      "ipl-t20-chase-tonight",
      "chase",
      "Bengaluru",
      "verified",
      "Verified Human (1.0x)",
      81.0,
      0,
      null,
      "honestlygladthereszeromoneyherejustpurecricketlogic",
      "open",
      "Honestly glad there's zero money here—just pure cricket logic. Evening humidity is sticky tonight; chasing side has a huge dew advantage after the 13th over.",
      31,
      12,
      now - 1800_000,
    );
  }

  const grpCnt = db.prepare("SELECT COUNT(*) as cnt FROM groups").get() as { cnt: number };
  if (grpCnt.cnt === 0) {
    const insertGrp = db.prepare(`
      INSERT INTO groups (id, name, topic, description, is_private, is_burn_room, expires_at, invite_code, market_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMsg = db.prepare(`
      INSERT INTO group_messages (group_id, room_mask, trust_tier, market_id, body, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    insertGrp.run(
      "grp-up-ground",
      "UP 2027 Ground Pulse",
      "Elections",
      "Anonymous constituency-by-constituency notes from Lucknow, Varanasi, Kanpur & Doab belts.",
      0,
      0,
      null,
      null,
      "up-election-2027",
      now - 86400_000,
    );
    insertGrp.run(
      "grp-ipl-tacticians",
      "IPL Night Burn Room",
      "Cricket",
      "24h ephemeral match-day room: dew factor & chase probability. Auto-clears in 24h.",
      0,
      1,
      now + 22 * 3600_000,
      null,
      "ipl-t20-chase-tonight",
      now - 7200_000,
    );
    insertGrp.run(
      "grp-macro-hawks",
      "RBI & NIFTY Macro Desk",
      "Economy",
      "Rate-cut probabilities, CPI prints, and FII/DII flows without finfluencer spam.",
      0,
      0,
      null,
      null,
      "rbi-repo-rate-dec",
      now - 54000_000,
    );

    insertMsg.run("grp-up-ground", "Mask #14", "verified", "up-election-2027", "Kanpur urban traders are still leaning incumbent, while neighboring rural belts look super competitive.", now - 4000_000);
    insertMsg.run("grp-up-ground", "Mask #07", "verified", "up-election-2027", "Same vibe in Varanasi outskirts—expressway infra helps, but local candidate selection will decide.", now - 2200_000);
    insertMsg.run("grp-ipl-tacticians", "Mask #29", "verified", "ipl-t20-chase-tonight", "Grass cover looks thin today, ball won't grip after 9 PM. Messages here self-destruct after 24h.", now - 1500_000);
    insertMsg.run("grp-macro-hawks", "Mask #03", "verified", "rbi-repo-rate-dec", "Watching next week's bond yield reaction closely before locking my call.", now - 2500_000);
  }
}

function seedDatabaseIfEmpty() {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM markets").get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const now = Date.now();
  const hours = (h: number) => new Date(now + h * 3600_000).toISOString();

  const insertMarket = db.prepare(`
    INSERT INTO markets (id, category, question, question_hi, blurb, blurb_hi, closes_at, status, sponsored, sponsor, stake, league, is_hot_battle, resolution_oracle, resolution_rule, sybils_blocked, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertOutcome = db.prepare(`
    INSERT INTO outcomes (market_id, id, label, label_hi, color, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertDebate = db.prepare(`
    INSERT INTO debates (market_id, handle, badge, accuracy_pct, tier, outcome_id, body, upvotes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertReaction = db.prepare(`
    INSERT INTO reactions (market_id, emoji, label, count)
    VALUES (?, ?, ?, ?)
  `);

  insertMarket.run(
    "up-election-2027",
    "elections",
    "Who will win the Uttar Pradesh Assembly Election 2027?",
    "उत्तर प्रदेश विधानसभा चुनाव 2027 कौन जीतेगा?",
    "403-seat state legislative consensus. Weighted by verified human voters and post-stratified across UP districts.",
    "403 सीटों की विधानसभा का जनमत। यूपी के सभी जिलों से सत्यापित मतदाताओं के आधार पर।",
    hours(2760),
    0,
    null,
    50,
    "UP Election Cycle 2027",
    1,
    "Election Commission of India (ECI) Official Gazette",
    "Resolves to the political party or alliance securing 202+ seats in the 403-member UP Legislative Assembly.",
    142,
    1,
  );

  const upParties = [
    ["bjp", "BJP (Bharatiya Janata Party)", "भाजपा (BJP)", "#ea580c", 1],
    ["sp", "SP (Samajwadi Party)", "सपा (SP)", "#e11d48", 2],
    ["bsp", "BSP (Bahujan Samaj Party)", "बसपा (BSP)", "#0284c7", 3],
    ["inc", "Congress (INC)", "कांग्रेस (INC)", "#0d9488", 4],
    ["oth", "Others & Independents", "अन्य व निर्दलीय", "#7c3aed", 5],
  ] as const;

  for (const [id, label, labelHi, color, sort] of upParties) {
    insertOutcome.run("up-election-2027", id, label, labelHi, color, sort);
  }

  insertMarket.run(
    "ipl-t20-chase-tonight",
    "cricket",
    "T20 Match Night: Does the chasing side win tonight?",
    "टी20 मैच नाइट: क्या आज रात लक्ष्य का पीछा करने वाली टीम जीतेगी?",
    "Dew factor vs. scoreboard pressure in the final 6 overs. Zero-money fan consensus.",
    "आखिरी 6 ओवरों में ओस बनाम स्कोरबोर्ड का दबाव। बिना पैसे का शुद्ध प्रशंसक जनमत।",
    hours(5),
    0,
    null,
    25,
    "IPL Season 2027",
    1,
    "Official BCCI / IPL Match Scorecard",
    "Resolves to Chasing Side if team batting second wins (excluding Super Over tie-breakers).",
    63,
    2,
  );
  insertOutcome.run("ipl-t20-chase-tonight", "chase", "Chasing Side Wins", "पीछा करने वाली टीम", "#0d9488", 1);
  insertOutcome.run("ipl-t20-chase-tonight", "defend", "Defending Side Wins", "बचाव करने वाली टीम", "#ea580c", 2);
  insertOutcome.run("ipl-t20-chase-tonight", "super", "Super Over Tie", "सुपर ओवर टाई", "#0284c7", 3);

  insertMarket.run(
    "rbi-repo-rate-dec",
    "economy",
    "RBI MPC Policy: Will RBI cut the Repo Rate by 25 bps?",
    "RBI मौद्रिक नीति: क्या RBI रेपो रेट में 25 bps की कटौती करेगा?",
    "CPI food inflation vs. GDP growth momentum ahead of the Monetary Policy Committee statement.",
    "मुद्रास्फीति बनाम जीडीपी विकास दर पर RBI मौद्रिक नीति समिति के फैसले का अनुमान।",
    hours(420),
    0,
    null,
    50,
    "RBI Macro Quarter",
    0,
    "Reserve Bank of India (RBI) Official Press Release",
    "Resolves to Cut 25 bps if the benchmark policy repo rate is lowered by at least 0.25%.",
    38,
    3,
  );
  insertOutcome.run("rbi-repo-rate-dec", "cut", "Cut 25 bps", "25 bps कटौती", "#0d9488", 1);
  insertOutcome.run("rbi-repo-rate-dec", "hold", "Hold Steady", "दरें स्थिर रहेंगी", "#d97706", 2);
  insertOutcome.run("rbi-repo-rate-dec", "hike", "Hike / Surprise", "बढ़ोतरी / सरप्राइज", "#e11d48", 3);

  insertMarket.run(
    "nifty-26k-milestone",
    "shares",
    "Will NIFTY 50 close above 26,000 at month-end?",
    "क्या महीने के अंत में NIFTY 50 26,000 के ऊपर बंद होगा?",
    "FII outflows vs. domestic SIP inflows across large-cap banking and IT counters.",
    "विदेशी निवेश (FII) बनाम घरेलू SIP प्रवाह के बीच NIFTY 50 का मासिक स्तर।",
    hours(290),
    0,
    null,
    50,
    "RBI Macro Quarter",
    0,
    "National Stock Exchange (NSE) Closing Index",
    "Resolves to Above 26,000 if official NSE closing print on the final trading day exceeds 26,000.00.",
    29,
    4,
  );
  insertOutcome.run("nifty-26k-milestone", "above", "Above 26,000", "26,000 से ऊपर", "#0d9488", 1);
  insertOutcome.run("nifty-26k-milestone", "below", "Below 26,000", "26,000 से नीचे", "#e11d48", 2);

  insertMarket.run(
    "btc-120k-macro",
    "shares",
    "Will Bitcoin print above $120,000 before year-end?",
    "क्या साल के अंत से पहले बिटकॉइन $120,000 के पार जाएगा?",
    "Global institutional ETF inflows and sovereign liquidity sentiment.",
    "वैश्विक ETF निवेश और मैक्रो लिक्विडिटी पर आधारित अनुमान।",
    hours(720),
    0,
    null,
    50,
    "Global Macro League",
    0,
    "CME CF Bitcoin Reference Rate",
    "Resolves Yes if spot reference rate prints >= $120,000 UTC before Dec 31.",
    51,
    5,
  );
  insertOutcome.run("btc-120k-macro", "yes", "Yes · Above $120k", "हाँ · $120k के ऊपर", "#0d9488", 1);
  insertOutcome.run("btc-120k-macro", "no", "No · Stays Below", "नहीं · नीचे रहेगा", "#ea580c", 2);

  insertMarket.run(
    "ev-two-wheeler-tier2",
    "sponsored",
    "Ask India Pulse: Which EV 2-wheeler leads Tier-2 UP adoption?",
    "आस्क इंडिया पल्स: टियर-2 यूपी शहरों में कौन सा EV टू-व्हीलर आगे है?",
    "Sponsored consumer sentiment study across Lucknow, Kanpur, Varanasi, and Agra dealerships.",
    "लखनऊ, कानपुर, वाराणसी और आगरा में उपभोक्ता पसंद पर प्रायोजित सर्वेक्षण।",
    hours(600),
    1,
    "Bharat Mobility Labs",
    25,
    "UP Consumer Pulse",
    0,
    "VAHAN Registration & Verified Consumer Survey",
    "Measures live consumer brand preference in Tier-2 North Indian cities.",
    19,
    6,
  );
  insertOutcome.run("ev-two-wheeler-tier2", "tvs", "TVS iQube", "टीवीएस आईक्यूब", "#0284c7", 1);
  insertOutcome.run("ev-two-wheeler-tier2", "bajaj", "Bajaj Chetak", "बजाज चेतक", "#0d9488", 2);
  insertOutcome.run("ev-two-wheeler-tier2", "ola", "Ola Electric", "ओला इलेक्ट्रिक", "#ea580c", 3);
  insertOutcome.run("ev-two-wheeler-tier2", "ather", "Ather Energy", "एथर एनर्जी", "#d97706", 4);

  const upCities = [
    ["Lucknow", "Uttar Pradesh"],
    ["Varanasi", "Uttar Pradesh"],
    ["Kanpur", "Uttar Pradesh"],
    ["Agra", "Uttar Pradesh"],
    ["Prayagraj", "Uttar Pradesh"],
    ["Meerut", "Uttar Pradesh"],
    ["Noida", "Uttar Pradesh"],
    ["Gorakhpur", "Uttar Pradesh"],
    ["Ayodhya", "Uttar Pradesh"],
    ["Bareilly", "Uttar Pradesh"],
  ] as const;

  const metroCities = [
    ["Mumbai", "Maharashtra"],
    ["Bengaluru", "Karnataka"],
    ["New Delhi", "Delhi"],
    ["Hyderabad", "Telangana"],
    ["Chennai", "Tamil Nadu"],
    ["Pune", "Maharashtra"],
    ["Ahmedabad", "Gujarat"],
    ["Kolkata", "West Bengal"],
  ] as const;

  const insertBallot = db.prepare(`
    INSERT INTO ballots (market_id, outcome_id, voter_token, trust_tier, weight, confidence_pct, stake_rep, is_superforecaster, city, state, age_band, locale_type, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const locales = ["urban", "urban", "semi-urban", "rural", "rural"] as const;
  const ages = ["18-24", "25-39", "40-59", "60+"] as const;

  for (let i = 0; i < 220; i++) {
    const [city, state] = upCities[i % upCities.length];
    const isSuper = i % 9 === 0 ? 1 : 0;
    const isVerified = i % 5 !== 0 ? 1 : 0;
    const tier = isVerified ? "verified" : "guest";
    const weight = isVerified ? 1.0 : 0.25;
    const locale = locales[i % locales.length];
    const age = ages[i % ages.length];
    const wave = Math.sin(i / 14);
    const mod = (i * 37 + (city === "Varanasi" ? 3 : city === "Prayagraj" ? 11 : 0)) % 100;
    let outcome = "oth";
    if (isSuper) {
      if (mod < 36) outcome = "bjp";
      else if (mod < 74) outcome = "sp";
      else if (mod < 86) outcome = "bsp";
      else if (mod < 95) outcome = "inc";
    } else if (locale === "rural") {
      if (mod < 37) outcome = "bjp";
      else if (mod < 77) outcome = "sp";
      else if (mod < 89) outcome = "bsp";
      else if (mod < 96) outcome = "inc";
    } else {
      if (mod < 44 + Math.round(wave * 4)) outcome = "bjp";
      else if (mod < 74 + Math.round(wave * 3)) outcome = "sp";
      else if (mod < 86) outcome = "bsp";
      else if (mod < 95) outcome = "inc";
    }
    const createdAt = now - (220 - i) * 195_000;
    insertBallot.run(
      "up-election-2027",
      outcome,
      `seed-up-${i}`,
      tier,
      weight,
      62 + (i % 32),
      50,
      isSuper,
      city,
      state,
      age,
      locale,
      createdAt,
      createdAt,
    );
  }

  const otherSeeds: Array<{ marketId: string; choices: string[]; weights: number[]; superBias: string; count: number }> = [
    { marketId: "ipl-t20-chase-tonight", choices: ["chase", "defend", "super"], weights: [56, 38, 6], superBias: "chase", count: 140 },
    { marketId: "rbi-repo-rate-dec", choices: ["cut", "hold", "hike"], weights: [54, 41, 5], superBias: "hold", count: 150 },
    { marketId: "nifty-26k-milestone", choices: ["above", "below"], weights: [58, 42], superBias: "above", count: 130 },
    { marketId: "btc-120k-macro", choices: ["yes", "no"], weights: [60, 40], superBias: "yes", count: 145 },
    { marketId: "ev-two-wheeler-tier2", choices: ["tvs", "bajaj", "ola", "ather"], weights: [34, 28, 22, 16], superBias: "tvs", count: 120 },
  ];

  for (const seed of otherSeeds) {
    for (let i = 0; i < seed.count; i++) {
      const pool = seed.marketId === "ev-two-wheeler-tier2" ? upCities : metroCities;
      const [city, state] = pool[i % pool.length];
      const isSuper = i % 10 === 0 ? 1 : 0;
      const isVerified = i % 4 !== 0 ? 1 : 0;
      const tier = isVerified ? "verified" : "guest";
      const weight = isVerified ? 1.0 : 0.25;
      const locale = locales[i % locales.length];
      const age = ages[i % ages.length];
      let outcome = seed.choices[0];
      if (isSuper && i % 20 === 0) {
        outcome = seed.superBias;
      } else {
        const roll = (i * 29 + 11) % 100;
        let acc = 0;
        for (let k = 0; k < seed.choices.length; k++) {
          acc += seed.weights[k];
          if (roll < acc) {
            outcome = seed.choices[k];
            break;
          }
        }
      }
      const createdAt = now - (seed.count - i) * 240_000;
      insertBallot.run(
        seed.marketId,
        outcome,
        `seed-${seed.marketId}-${i}`,
        tier,
        weight,
        60 + (i % 35),
        50,
        isSuper,
        city,
        state,
        age,
        locale,
        createdAt,
        createdAt,
      );
    }
  }

  insertDebate.run(
    "up-election-2027",
    "Lucknow_Quant",
    "UP Politics Specialist",
    89.2,
    "verified",
    "bjp",
    "Infrastructure delivery along Purvanchal & Ganga Expressways plus booth-level mobilization keeps NDA ahead in urban and semi-urban seats.",
    42,
    now - 7200_000,
  );
  insertDebate.run(
    "up-election-2027",
    "Awadh_Forecaster",
    "Top 5% Macro & Polls",
    86.8,
    "verified",
    "sp",
    "PDA coalition arithmetic and agrarian youth consolidation in central Doab and Purvanchal create a much tighter margin than 2022.",
    37,
    now - 3600_000,
  );
  insertDebate.run(
    "ipl-t20-chase-tonight",
    "Wankhede_Pulse",
    "Top 1% IPL Forecaster",
    91.4,
    "verified",
    "chase",
    "Evening humidity is 74% — heavy dew after over 12 makes gripping the wet ball nearly impossible for finger spinners.",
    29,
    now - 1800_000,
  );
  insertDebate.run(
    "rbi-repo-rate-dec",
    "Mint_Street_Desk",
    "RBI Policy Specialist",
    85.4,
    "verified",
    "hold",
    "Headline CPI volatility from vegetable prices keeps the MPC cautious; superforecasters favor a stance shift before an actual 25 bps cut.",
    24,
    now - 5400_000,
  );

  const marketIds = [
    "up-election-2027",
    "ipl-t20-chase-tonight",
    "rbi-repo-rate-dec",
    "nifty-26k-milestone",
    "btc-120k-macro",
    "ev-two-wheeler-tier2",
  ];
  for (const mId of marketIds) {
    insertReaction.run(mId, "🔥", "Momentum Shift", mId === "up-election-2027" ? 34 : 18);
    insertReaction.run(mId, "📊", "Data Drop", mId === "up-election-2027" ? 21 : 12);
    insertReaction.run(mId, "⚡", "Turning Point", mId === "ipl-t20-chase-tonight" ? 41 : 15);
  }
}

function seedExpandedCivicCatalog() {
  const now = Date.now();
  const hours = (h: number) => new Date(now + h * 3600_000).toISOString();

  const insertMarket = db.prepare(`
    INSERT OR IGNORE INTO markets
      (id, category, question, question_hi, blurb, blurb_hi, closes_at, status, sponsored, sponsor, stake, league, is_hot_battle, resolution_oracle, resolution_rule, sybils_blocked, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open', 0, NULL, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertOutcome = db.prepare(`
    INSERT OR IGNORE INTO outcomes (market_id, id, label, label_hi, party, role, avatar_id, color, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const updateOutcomeMeta = db.prepare(`
    UPDATE outcomes
    SET label = ?, label_hi = COALESCE(?, label_hi), party = ?, role = ?, avatar_id = ?, color = ?
    WHERE market_id = ? AND id = ?
  `);

  const countBallotsFor = db.prepare("SELECT COUNT(*) as cnt FROM ballots WHERE market_id = ?");
  const insertBallot = db.prepare(`
    INSERT OR IGNORE INTO ballots
      (market_id, outcome_id, voter_token, trust_tier, weight, confidence_pct, stake_rep, is_superforecaster, city, state, age_band, locale_type, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertDebateIfNone = db.prepare(`
    INSERT INTO debates (market_id, handle, badge, accuracy_pct, tier, outcome_id, body, upvotes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const countDebatesFor = db.prepare("SELECT COUNT(*) as cnt FROM debates WHERE market_id = ?");
  const insertReaction = db.prepare(`
    INSERT OR IGNORE INTO reactions (market_id, emoji, label, count)
    VALUES (?, ?, ?, ?)
  `);

  const panIndiaCities: ReadonlyArray<readonly [string, string]> = [
    ["New Delhi", "Delhi"],
    ["Mumbai", "Maharashtra"],
    ["Lucknow", "Uttar Pradesh"],
    ["Bengaluru", "Karnataka"],
    ["Chennai", "Tamil Nadu"],
    ["Kolkata", "West Bengal"],
    ["Hyderabad", "Telangana"],
    ["Ahmedabad", "Gujarat"],
    ["Jaipur", "Rajasthan"],
    ["Patna", "Bihar"],
    ["Bhopal", "Madhya Pradesh"],
    ["Guwahati", "Assam"],
    ["Chandigarh", "Punjab"],
    ["Bhubaneswar", "Odisha"],
    ["Kochi", "Kerala"],
    ["Ranchi", "Jharkhand"],
    ["Srinagar", "Jammu & Kashmir"],
    ["Dehradun", "Uttarakhand"],
  ];

  const locales = ["urban", "urban", "semi-urban", "rural", "rural"] as const;
  const ages = ["18-24", "25-39", "40-59", "60+"] as const;

  const seedBallotsIfEmpty = (
    marketId: string,
    choices: Array<{ id: string; weight: number }>,
    cityPool: ReadonlyArray<readonly [string, string]>,
    count: number,
  ) => {
    const existing = countBallotsFor.get(marketId) as { cnt: number };
    if (existing.cnt > 0) return;

    const totalWeight = Math.max(
      1,
      choices.reduce((acc, c) => acc + c.weight, 0),
    );
    for (let i = 0; i < count; i++) {
      const [city, state] = cityPool[i % cityPool.length];
      const isSuper = i % 9 === 0 ? 1 : 0;
      const isVerified = i % 5 !== 0 ? 1 : 0;
      const tier = isVerified ? "verified" : "guest";
      const weight = isVerified ? 1.0 : 0.25;
      const locale = locales[i % locales.length];
      const age = ages[i % ages.length];

      const roll = ((i * 37 + 13) % 1000) / 1000;
      let acc = 0;
      let chosen = choices[0].id;
      for (const c of choices) {
        acc += c.weight / totalWeight;
        if (roll <= acc) {
          chosen = c.id;
          break;
        }
      }

      const createdAt = now - (count - i) * 180_000;
      insertBallot.run(
        marketId,
        chosen,
        `seed-${marketId}-${i}`,
        tier,
        weight,
        62 + (i % 33),
        50,
        isSuper,
        city,
        state,
        age,
        locale,
        createdAt,
        createdAt,
      );
    }

    insertReaction.run(marketId, "🔥", "Momentum Shift", Math.max(12, Math.round(count * 0.22)));
    insertReaction.run(marketId, "📊", "Data Drop", Math.max(8, Math.round(count * 0.14)));
    insertReaction.run(marketId, "⚡", "Turning Point", Math.max(10, Math.round(count * 0.18)));
  };

  // 1. Flagship National Poll: PM of India 2029 (Corrected Official Names, Party/Role Attributes & Portrait Avatars)
  insertMarket.run(
    "pm-india-2029",
    "elections",
    "Who should be the Prime Minister of India in 2029?",
    "2029 में भारत का अगला प्रधानमंत्री कौन होना चाहिए?",
    "Pan-India non-partisan public preference poll across 18+ states. Compare verified human ballots, Top 5% forecasters, and census-balanced MRP consensus.",
    "पूरे भारत के 18+ राज्यों से सत्यापित जनमत सर्वेक्षण। 2029 लोकसभा चुनाव के लिए प्रधानमंत्री पद की पसंद।",
    hours(8760),
    50,
    "2029 General Election",
    1,
    "Election Commission of India (ECI) — 19th Lok Sabha Mandate",
    "Resolves to the individual sworn in as Prime Minister of India following the 2029 General Election.",
    218,
    0,
  );
  db.prepare("UPDATE markets SET league = '2029 General Election' WHERE id = 'pm-india-2029'").run();

  const pmCandidates = [
    {
      id: "modi",
      label: "Narendra Modi",
      labelHi: "नरेंद्र मोदी",
      party: "BJP · NDA",
      role: "Incumbent Prime Minister of India",
      avatarId: "pm-modi",
      color: "#f97316",
      weight: 30,
      sort: 1,
    },
    {
      id: "rahul",
      label: "Rahul Gandhi",
      labelHi: "राहुल गांधी",
      party: "Indian National Congress (INC)",
      role: "Leader of the Opposition, Lok Sabha",
      avatarId: "pm-rahul",
      color: "#0284c7",
      weight: 21,
      sort: 2,
    },
    {
      id: "yogi",
      label: "Yogi Adityanath",
      labelHi: "योगी आदित्यनाथ",
      party: "Bharatiya Janata Party (BJP)",
      role: "Chief Minister of Uttar Pradesh",
      avatarId: "pm-yogi",
      color: "#ea580c",
      weight: 16,
      sort: 3,
    },
    {
      id: "akhilesh",
      label: "Akhilesh Yadav",
      labelHi: "अखिलेश यादव",
      party: "Samajwadi Party (SP)",
      role: "National President & MP, Kannauj",
      avatarId: "pm-akhilesh",
      color: "#e11d48",
      weight: 10,
      sort: 4,
    },
    {
      id: "vijay",
      label: "Joseph Vijay",
      labelHi: "जोसेफ विजय",
      party: "Tamilaga Vettri Kazhagam (TVK)",
      role: "Party President & CM, Tamil Nadu",
      avatarId: "pm-vijay",
      color: "#be123c",
      weight: 9,
      sort: 5,
    },
    {
      id: "kejriwal",
      label: "Arvind Kejriwal",
      labelHi: "अरविंद केजरीवाल",
      party: "Aam Aadmi Party (AAP)",
      role: "National Convenor & Former CM, Delhi",
      avatarId: "pm-kejriwal",
      color: "#0d9488",
      weight: 8,
      sort: 6,
    },
    {
      id: "himanta",
      label: "Himanta Biswa Sarma",
      labelHi: "हिमंत बिस्वा सरमा",
      party: "Bharatiya Janata Party (BJP)",
      role: "Chief Minister of Assam",
      avatarId: "pm-himanta",
      color: "#d97706",
      weight: 6,
      sort: 7,
    },
  ];

  for (const c of pmCandidates) {
    insertOutcome.run("pm-india-2029", c.id, c.label, c.labelHi, c.party, c.role, c.avatarId, c.color, c.sort);
    updateOutcomeMeta.run(c.label, c.labelHi, c.party, c.role, c.avatarId, c.color, "pm-india-2029", c.id);
  }
  seedBallotsIfEmpty(
    "pm-india-2029",
    pmCandidates.map((c) => ({ id: c.id, weight: c.weight })),
    panIndiaCities,
    260,
  );
  if ((countDebatesFor.get("pm-india-2029") as { cnt: number }).cnt === 0) {
    insertDebateIfNone.run(
      "pm-india-2029",
      "Lucknow_Quant",
      "UP Politics Specialist",
      89.2,
      "verified",
      "modi",
      "National leadership surveys still show strong incumbency recall on infrastructure and foreign policy, though state-level leaders are steadily expanding their pan-India footprint.",
      31,
      now - 5400_000,
    );
    insertDebateIfNone.run(
      "pm-india-2029",
      "Awadh_Forecaster",
      "Top 5% Macro & Polls",
      86.8,
      "verified",
      "rahul",
      "Opposition consolidation across Southern, Eastern, and Hindi-belt swing seats keeps the 2029 national race wide open on jobs and household inflation.",
      27,
      now - 2900_000,
    );
  }

  // 1B. Additional 2029 General Election Polls (NDA Face, Opposition Face & 543-Seat Majority)
  const election2029Suite: Array<{
    id: string;
    question: string;
    questionHi: string;
    blurb: string;
    blurbHi: string;
    isHot: number;
    oracle: string;
    rule: string;
    sybils: number;
    sortOrder: number;
    ballotCount: number;
    outcomes: Array<{
      id: string;
      label: string;
      labelHi: string;
      party: string;
      role: string;
      avatarId: string | null;
      color: string;
      weight: number;
    }>;
  }> = [
    {
      id: "pm-2029-nda-face",
      question: "2029 General Election: Who should be the NDA's Prime Ministerial candidate?",
      questionHi: "2029 लोकसभा चुनाव: NDA की ओर से प्रधानमंत्री पद का चेहरा कौन होना चाहिए?",
      blurb: "Tracks voter preference among prominent BJP and NDA national leaders ahead of the 2029 General Election campaign.",
      blurbHi: "2029 आम चुनाव के लिए NDA और भाजपा के प्रमुख राष्ट्रीय नेताओं में से प्रधानमंत्री चेहरे पर जनमत।",
      isHot: 1,
      oracle: "NDA Parliamentary Board Official Nomination",
      rule: "Resolves to the leader formally nominated by the NDA alliance as its Prime Ministerial face for the 2029 General Election.",
      sybils: 112,
      sortOrder: 1,
      ballotCount: 195,
      outcomes: [
        {
          id: "modi",
          label: "Narendra Modi",
          labelHi: "नरेंद्र मोदी",
          party: "BJP · NDA",
          role: "Incumbent Prime Minister of India",
          avatarId: "pm-modi",
          color: "#f97316",
          weight: 42,
        },
        {
          id: "yogi",
          label: "Yogi Adityanath",
          labelHi: "योगी आदित्यनाथ",
          party: "Bharatiya Janata Party (BJP)",
          role: "Chief Minister of Uttar Pradesh",
          avatarId: "pm-yogi",
          color: "#ea580c",
          weight: 30,
        },
        {
          id: "himanta",
          label: "Himanta Biswa Sarma",
          labelHi: "हिमंत बिस्वा सरमा",
          party: "Bharatiya Janata Party (BJP)",
          role: "Chief Minister of Assam",
          avatarId: "pm-himanta",
          color: "#d97706",
          weight: 14,
        },
        {
          id: "gadkari",
          label: "Nitin Gadkari / Other NDA Leader",
          labelHi: "नितिन गडकरी / अन्य NDA नेता",
          party: "BJP · NDA",
          role: "Senior Union Cabinet & NDA Leadership",
          avatarId: "pm-gadkari",
          color: "#ca8a04",
          weight: 14,
        },
      ],
    },
    {
      id: "pm-2029-opposition-face",
      question: "2029 General Election: Who should lead the Opposition & Non-NDA PM bid?",
      questionHi: "2029 लोकसभा चुनाव: विपक्ष और गैर-NDA की ओर से प्रधानमंत्री पद का प्रमुख चेहरा कौन हो?",
      blurb: "Compares national appeal across Congress, Samajwadi Party, Aam Aadmi Party, Tamilaga Vettri Kazhagam, and Trinamool leadership.",
      blurbHi: "कांग्रेस, समाजवादी पार्टी, आम आदमी पार्टी, टीवीके और क्षेत्रीय दलों के बीच विपक्षी नेतृत्व पर जनमत।",
      isHot: 1,
      oracle: "2029 Lok Sabha Opposition Coalition Consensus",
      rule: "Measures nationwide citizen preference for the primary non-NDA Prime Ministerial challenger in 2029.",
      sybils: 104,
      sortOrder: 2,
      ballotCount: 190,
      outcomes: [
        {
          id: "rahul",
          label: "Rahul Gandhi",
          labelHi: "राहुल गांधी",
          party: "Indian National Congress (INC)",
          role: "Leader of the Opposition, Lok Sabha",
          avatarId: "pm-rahul",
          color: "#0284c7",
          weight: 35,
        },
        {
          id: "akhilesh",
          label: "Akhilesh Yadav",
          labelHi: "अखिलेश यादव",
          party: "Samajwadi Party (SP)",
          role: "National President & MP, Kannauj",
          avatarId: "pm-akhilesh",
          color: "#e11d48",
          weight: 21,
        },
        {
          id: "vijay",
          label: "Joseph Vijay",
          labelHi: "जोसेफ विजय",
          party: "Tamilaga Vettri Kazhagam (TVK)",
          role: "Party President & CM, Tamil Nadu",
          avatarId: "pm-vijay",
          color: "#be123c",
          weight: 18,
        },
        {
          id: "kejriwal",
          label: "Arvind Kejriwal",
          labelHi: "अरविंद केजरीवाल",
          party: "Aam Aadmi Party (AAP)",
          role: "National Convenor & Former CM, Delhi",
          avatarId: "pm-kejriwal",
          color: "#0d9488",
          weight: 16,
        },
        {
          id: "mamata",
          label: "Mamata Banerjee / Joint Consensus",
          labelHi: "ममता बनर्जी / संयुक्त सहमति",
          party: "AITC · INDIA Front",
          role: "All India Trinamool Congress Chairperson",
          avatarId: "pm-mamata",
          color: "#16a34a",
          weight: 10,
        },
      ],
    },
    {
      id: "lok-sabha-2029-majority",
      question: "2029 General Election (543 Seats): Which alliance will cross the 272 majority mark?",
      questionHi: "2029 लोकसभा चुनाव (543 सीटें): 272 का बहुमत आंकड़ा कौन सा गठबंधन पार करेगा?",
      blurb: "National parliamentary forecast tracking seat-share expectations for NDA, INDIA bloc, and independent regional formations.",
      blurbHi: "19वीं लोकसभा के 543 निर्वाचन क्षेत्रों में NDA, INDIA और क्षेत्रीय दलों के बहुमत का अनुमान।",
      isHot: 1,
      oracle: "Election Commission of India (ECI) Official 2029 Lok Sabha Gazette",
      rule: "Resolves based on official pre-poll coalition seat totals crossing 272 of 543 elected Lok Sabha seats.",
      sybils: 134,
      sortOrder: 3,
      ballotCount: 210,
      outcomes: [
        {
          id: "nda-majority",
          label: "NDA Alliance (272+ Seats)",
          labelHi: "NDA गठबंधन (272+ सीटें)",
          party: "BJP · NDA",
          role: "National Democratic Alliance",
          avatarId: null,
          color: "#f97316",
          weight: 43,
        },
        {
          id: "india-majority",
          label: "INDIA Alliance (272+ Seats)",
          labelHi: "INDIA गठबंधन (272+ सीटें)",
          party: "INC · INDIA",
          role: "Indian National Developmental Inclusive Alliance",
          avatarId: null,
          color: "#0284c7",
          weight: 34,
        },
        {
          id: "hung-parliament",
          label: "Hung Parliament / Post-Poll Coalition",
          labelHi: "त्रिशंकु संसद / चुनाव-बाद गठबंधन",
          party: "Coalition",
          role: "No pre-poll bloc reaches 272 alone",
          avatarId: null,
          color: "#7c3aed",
          weight: 15,
        },
        {
          id: "regional-surge",
          label: "Independent & Regional Fronts Surge",
          labelHi: "क्षेत्रीय दलों का बड़ा उभार",
          party: "TVK · AAP · Regional",
          role: "Non-aligned state parties hold balance of power",
          avatarId: null,
          color: "#0d9488",
          weight: 8,
        },
      ],
    },
  ];

  for (const ep of election2029Suite) {
    insertMarket.run(
      ep.id,
      "elections",
      ep.question,
      ep.questionHi,
      ep.blurb,
      ep.blurbHi,
      hours(8760),
      50,
      "2029 General Election",
      ep.isHot,
      ep.oracle,
      ep.rule,
      ep.sybils,
      ep.sortOrder,
    );
    ep.outcomes.forEach((o, idx) => {
      insertOutcome.run(ep.id, o.id, o.label, o.labelHi, o.party, o.role, o.avatarId, o.color, idx + 1);
      updateOutcomeMeta.run(o.label, o.labelHi, o.party, o.role, o.avatarId, o.color, ep.id, o.id);
    });
    seedBallotsIfEmpty(
      ep.id,
      ep.outcomes.map((o) => ({ id: o.id, weight: o.weight })),
      panIndiaCities,
      ep.ballotCount,
    );
  }

  // 2. Public Approval Poll: Are you happy with current Central Government work?
  insertMarket.run(
    "govt-performance-2026",
    "elections",
    "Are you satisfied with the current Central Government's overall work?",
    "क्या आप वर्तमान केंद्र सरकार के कुल कामकाज से संतुष्ट हैं?",
    "Neutral 5-point citizen approval tracker measuring public satisfaction across infrastructure, jobs, inflation, welfare delivery, and governance.",
    "बुनियादी ढांचे, रोजगार, महंगाई और सुशासन पर केंद्र सरकार के कामकाज का निष्पक्ष जनमत आकलन।",
    hours(1440),
    50,
    "National Governance Tracker",
    1,
    "JanMat Verified Citizen Approval Index",
    "Tracks live national public sentiment across five balanced satisfaction tiers.",
    96,
    1,
  );
  const approvalOptions = [
    ["very-satisfied", "Very Satisfied", "पूरी तरह संतुष्ट", "Approval", "Strong endorsement of policies", "#0d9488", 27, 1],
    ["somewhat-satisfied", "Somewhat Satisfied", "आंशिक रूप से संतुष्ट", "Approval", "Positive overall, wants faster delivery", "#0284c7", 24, 2],
    ["neutral", "Neutral / Mixed", "तटस्थ / मिली-जुली राय", "Balanced", "Both strengths and concerns", "#d97706", 17, 3],
    ["somewhat-dissatisfied", "Somewhat Dissatisfied", "आंशिक असंतुष्ट", "Critique", "Concerned about prices or jobs", "#ea580c", 17, 4],
    ["very-dissatisfied", "Very Dissatisfied", "पूरी तरह असंतुष्ट", "Critique", "Seeks major policy course correction", "#e11d48", 15, 5],
  ] as const;
  for (const [id, label, labelHi, party, role, color, , sort] of approvalOptions) {
    insertOutcome.run("govt-performance-2026", id, label, labelHi, party, role, null, color, sort);
  }
  seedBallotsIfEmpty(
    "govt-performance-2026",
    approvalOptions.map((o) => ({ id: o[0], weight: o[6] })),
    panIndiaCities,
    185,
  );

  // Backfill party/role metadata onto UP Election 2027 outcomes so it matches state CM cards
  const upMeta: Array<[string, string, string]> = [
    ["bjp", "BJP / NDA", "Incumbent · Yogi Adityanath"],
    ["sp", "SP / INDIA", "Opposition · Akhilesh Yadav"],
    ["bsp", "BSP", "Mayawati"],
    ["inc", "INC", "Indian National Congress"],
    ["oth", "Regional / Ind", "Smaller Parties & Independents"],
  ];
  const stmtPatchUp = db.prepare(
    "UPDATE outcomes SET party = COALESCE(party, ?), role = COALESCE(role, ?) WHERE market_id = 'up-election-2027' AND id = ?",
  );
  for (const [id, party, role] of upMeta) {
    stmtPatchUp.run(party, role, id);
  }

  // 3. Economical, Sports, Academic, and World & Wars Flagship Polls
  const domainPolls: Array<{
    id: string;
    category: "elections" | "states" | "economy" | "cricket" | "football" | "shares" | "academic" | "world";
    question: string;
    questionHi: string;
    blurb: string;
    blurbHi: string;
    closesHours: number;
    league: string;
    isHot: number;
    oracle: string;
    rule: string;
    sybils: number;
    sortOrder: number;
    outcomes: Array<{ id: string; label: string; labelHi: string; party?: string; role?: string; color: string; weight: number }>;
    ballotCount: number;
  }> = [
    {
      id: "india-gdp-growth-fy27",
      category: "economy",
      question: "Will India's FY27 real GDP growth exceed 7.0%?",
      questionHi: "क्या वित्त वर्ष 2027 में भारत की वास्तविक GDP वृद्धि 7.0% से अधिक होगी?",
      blurb: "Tracks public and economist forecasts on manufacturing capex, services exports, monsoon recovery, and private consumption.",
      blurbHi: "मैन्युफैक्चरिंग निवेश, सेवा निर्यात और घरेलू खपत के आधार पर FY27 GDP विकास दर का अनुमान।",
      closesHours: 1920,
      league: "India Macro & Economy",
      isHot: 0,
      oracle: "Ministry of Statistics & Programme Implementation (MoSPI)",
      rule: "Resolves per provisional full-year FY27 Real GDP growth print published by MoSPI.",
      sybils: 44,
      sortOrder: 6,
      outcomes: [
        { id: "above-7", label: "Yes · Above 7.0%", labelHi: "हाँ · 7.0% से ऊपर", color: "#0d9488", weight: 46 },
        { id: "mid-6-7", label: "Moderate · 6.2%–7.0%", labelHi: "मध्यम · 6.2%–7.0%", color: "#0284c7", weight: 39 },
        { id: "below-6-2", label: "Below 6.2%", labelHi: "6.2% से नीचे", color: "#e11d48", weight: 15 },
      ],
      ballotCount: 140,
    },
    {
      id: "icc-cricket-wc-2027",
      category: "cricket",
      question: "Who will win the 2027 ICC Men's Cricket World Cup?",
      questionHi: "2027 आईसीसी पुरुष क्रिकेट विश्व कप कौन जीतेगा?",
      blurb: "Hosted across South Africa, Zimbabwe, and Namibia — pace-friendly conditions test top ODI batting lineups.",
      blurbHi: "दक्षिण अफ्रीका, जिम्बाब्वे और नामीबिया में होने वाले 2027 वनडे विश्व कप का विजेता अनुमान।",
      closesHours: 4800,
      league: "ICC Global Cricket",
      isHot: 1,
      oracle: "International Cricket Council (ICC) Official Final Result",
      rule: "Resolves to the official champion of the 2027 ICC Men's Cricket World Cup.",
      sybils: 82,
      sortOrder: 7,
      outcomes: [
        { id: "india", label: "India", labelHi: "भारत", color: "#0284c7", weight: 42 },
        { id: "australia", label: "Australia", labelHi: "ऑस्ट्रेलिया", color: "#eab308", weight: 23 },
        { id: "south-africa", label: "South Africa", labelHi: "दक्षिण अफ्रीका", color: "#16a34a", weight: 16 },
        { id: "england", label: "England", labelHi: "इंग्लैंड", color: "#7c3aed", weight: 11 },
        { id: "other-team", label: "New Zealand / Others", labelHi: "न्यूजीलैंड / अन्य", color: "#ea580c", weight: 8 },
      ],
      ballotCount: 165,
    },
    {
      id: "afc-asian-cup-india-2027",
      category: "football",
      question: "Can India qualify for the AFC Asian Cup 2027 knockout rounds?",
      questionHi: "क्या भारत AFC एशियन कप 2027 के नॉकआउट दौर में पहुँच पाएगा?",
      blurb: "Indian football fans weigh ISL youth talent, defensive organization, and qualifying fixtures ahead of Saudi Arabia 2027.",
      blurbHi: "आईएसएल युवा खिलाड़ियों और क्वालीफाइंग प्रदर्शन के आधार पर भारतीय फुटबॉल का अनुमान।",
      closesHours: 2400,
      league: "Indian & Global Football",
      isHot: 0,
      oracle: "Asian Football Confederation (AFC) Official Standings",
      rule: "Resolves to Knockout Round if India advances past the group stage of the AFC Asian Cup 2027.",
      sybils: 24,
      sortOrder: 8,
      outcomes: [
        { id: "knockout", label: "Yes · Reach Knockouts", labelHi: "हाँ · नॉकआउट दौर", color: "#0d9488", weight: 38 },
        { id: "group-stage", label: "Group Stage Exit", labelHi: "ग्रुप स्टेज तक", color: "#ea580c", weight: 44 },
        { id: "miss-qual", label: "Miss Main Tournament", labelHi: "मुख्य दौर से बाहर", color: "#e11d48", weight: 18 },
      ],
      ballotCount: 110,
    },
    {
      id: "nep-twice-yearly-boards",
      category: "academic",
      question: "Should CBSE & State Boards adopt twice-a-year board exams under NEP 2020?",
      questionHi: "क्या CBSE और राज्य बोर्डों को NEP 2020 के तहत साल में दो बार बोर्ड परीक्षा लागू करनी चाहिए?",
      blurb: "Students, parents, and educators weigh reduced single-day exam stress against academic calendar complexity and coaching workloads.",
      blurbHi: "छात्रों, अभिभावकों और शिक्षकों की राय: परीक्षा तनाव में कमी बनाम शैक्षणिक कैलेंडर का संतुलन।",
      closesHours: 1680,
      league: "Education & Academic Policy",
      isHot: 1,
      oracle: "Ministry of Education & CBSE Policy Notification",
      rule: "Civic consensus poll tracking nationwide academic stakeholder sentiment on biannual board exams.",
      sybils: 31,
      sortOrder: 9,
      outcomes: [
        { id: "strong-yes", label: "Strongly Support (Best Score Kept)", labelHi: "पूर्ण समर्थन (सर्वश्रेष्ठ अंक)", color: "#0d9488", weight: 44 },
        { id: "conditional", label: "Support with Lighter Syllabus", labelHi: "हल्के सिलेबस के साथ समर्थन", color: "#0284c7", weight: 28 },
        { id: "keep-single", label: "Keep Single Annual Exam", labelHi: "एक वार्षिक परीक्षा ही बेहतर", color: "#ea580c", weight: 18 },
        { id: "continuous", label: "Replace with Continuous Grading", labelHi: "सतत मूल्यांकन लागू हो", color: "#7c3aed", weight: 10 },
      ],
      ballotCount: 145,
    },
    {
      id: "ai-university-assessments",
      category: "academic",
      question: "Should Indian universities replace rote exams with AI-literacy & open-book projects?",
      questionHi: "क्या भारतीय विश्वविद्यालयों को रटने वाली परीक्षाओं की जगह AI-साक्षरता व ओपन-बुक प्रोजेक्ट अपनाने चाहिए?",
      blurb: "Debate across IITs, NITs, central universities, and state colleges on preparing graduates for an AI-native job market.",
      blurbHi: "उच्च शिक्षा में व्यावहारिक कौशल, ओपन-बुक परीक्षा और AI साक्षरता पर राष्ट्रीय शैक्षणिक जनमत।",
      closesHours: 1800,
      league: "Higher Education & Research",
      isHot: 0,
      oracle: "UGC & AICTE Curriculum Framework",
      rule: "Measures academic community preference between open-book project assessments, hybrid exams, and traditional closed-book tests.",
      sybils: 22,
      sortOrder: 10,
      outcomes: [
        { id: "hybrid", label: "Hybrid · 50% Projects + 50% Exams", labelHi: "हाइब्रिड · प्रोजेक्ट + परीक्षा", color: "#0284c7", weight: 48 },
        { id: "full-open", label: "Full Open-Book & AI-Assisted Labs", labelHi: "पूर्ण ओपन-बुक व प्रैक्टिकल", color: "#0d9488", weight: 34 },
        { id: "closed-book", label: "Keep Strict Closed-Book Exams", labelHi: "पारंपरिक बंद-किताब परीक्षा", color: "#e11d48", weight: 18 },
      ],
      ballotCount: 125,
    },
    {
      id: "russia-ukraine-ceasefire-2027",
      category: "world",
      question: "Will a durable ceasefire hold in the Russia–Ukraine war in 2027?",
      questionHi: "क्या 2027 में रूस-यूक्रेन युद्ध में एक स्थायी युद्धविराम लागू रह पाएगा?",
      blurb: "Geopolitical forecast assessing diplomatic mediation, security guarantees, European energy stability, and frontline realities.",
      blurbHi: "कूटनीतिक वार्ताओं, सुरक्षा गारंटी और वैश्विक शांति प्रयासों पर आधारित भू-राजनीतिक अनुमान।",
      closesHours: 3600,
      league: "World Affairs & Conflicts",
      isHot: 1,
      oracle: "United Nations & Verified Diplomatic Press Releases",
      rule: "Resolves to Formal Ceasefire if a signed bilateral ceasefire holds for 90+ consecutive days in 2027.",
      sybils: 54,
      sortOrder: 11,
      outcomes: [
        { id: "formal-ceasefire", label: "Formal Ceasefire Holds", labelHi: "औपचारिक युद्धविराम सफल", color: "#0d9488", weight: 31 },
        { id: "frozen-truce", label: "Fragile / Frozen Frontline Truce", labelHi: "अस्थायी / आंशिक विराम", color: "#d97706", weight: 41 },
        { id: "conflict-continues", label: "Active Conflict Continues", labelHi: "संघर्ष जारी रहेगा", color: "#e11d48", weight: 28 },
      ],
      ballotCount: 155,
    },
    {
      id: "middle-east-deescalation-2027",
      category: "world",
      question: "Will diplomatic talks achieve sustained de-escalation in the Middle East in 2027?",
      questionHi: "क्या कूटनीतिक वार्ताओं से 2027 में मध्य पूर्व में स्थायी तनाव-कमी संभव होगी?",
      blurb: "Tracks global consensus on regional ceasefire diplomacy, Red Sea maritime trade routes, and energy-market risk premiums.",
      blurbHi: "क्षेत्रीय शांति वार्ता, लाल सागर व्यापार मार्ग और ऊर्जा बाजार स्थिरता पर वैश्विक जनमत।",
      closesHours: 3200,
      league: "World Affairs & Conflicts",
      isHot: 0,
      oracle: "UN Security Council & International Diplomatic Communiqués",
      rule: "Resolves to Sustained Regional Truce if major cross-border hostilities pause for 90+ consecutive days.",
      sybils: 47,
      sortOrder: 12,
      outcomes: [
        { id: "sustained-truce", label: "Sustained Regional De-escalation", labelHi: "स्थायी क्षेत्रीय शांति समझौता", color: "#0d9488", weight: 29 },
        { id: "partial-pause", label: "Intermittent / Fragile Pauses", labelHi: "आंशिक व अस्थायी विराम", color: "#0284c7", weight: 44 },
        { id: "escalation", label: "Continued Regional Friction", labelHi: "तनाव जारी रहेगा", color: "#e11d48", weight: 27 },
      ],
      ballotCount: 135,
    },
    {
      id: "global-trade-tariffs-2027",
      category: "world",
      question: "Will major economies ease bilateral trade tariffs & supply-chain barriers in 2027?",
      questionHi: "क्या 2027 में प्रमुख अर्थव्यवस्थाएं द्विपक्षीय व्यापार टैरिफ में ढील देंगी?",
      blurb: "Evaluates US–China–EU–India trade negotiations, semiconductor supply chains, and global inflation impact.",
      blurbHi: "अमेरिका-चीन-यूरोप-भारत व्यापार वार्ताओं और सप्लाई चेन पर वैश्विक आर्थिक जनमत।",
      closesHours: 2880,
      league: "Global Economy & Diplomacy",
      isHot: 0,
      oracle: "WTO Trade Policy Review & Official Bilateral Trade Statements",
      rule: "Resolves to Tariffs Eased if at least two major bilateral tariff rollback deals take effect in 2027.",
      sybils: 28,
      sortOrder: 13,
      outcomes: [
        { id: "eased", label: "Tariffs Eased via Trade Deals", labelHi: "समझौतों से टैरिफ कम होंगे", color: "#0d9488", weight: 36 },
        { id: "status-quo", label: "Status Quo Persists", labelHi: "यथास्थिति बनी रहेगी", color: "#d97706", weight: 40 },
        { id: "fragmentation", label: "Higher Tariffs & Fragmentation", labelHi: "अधिक टैरिफ व प्रतिबंध", color: "#e11d48", weight: 24 },
      ],
      ballotCount: 120,
    },
    {
      id: "income-tax-15l-budget",
      category: "economy",
      question: "Union Budget Tax Relief: Should income up to ₹15 Lakh be made 100% tax-free under the New Tax Regime?",
      questionHi: "केंद्रीय बजट टैक्स राहत: क्या नई टैक्स व्यवस्था में ₹15 लाख तक की आय को पूरी तरह टैक्स-फ्री किया जाना चाहिए?",
      blurb: "Salaried middle-class voters and tax analysts weigh consumption boost from ₹15L exemption against retaining Old Regime 80C/HRA deductions or cutting GST on essentials.",
      blurbHi: "मध्यम वर्ग की क्रय शक्ति बढ़ाने के लिए ₹15 लाख तक आयकर छूट बनाम 80C कटौती और GST राहत पर राष्ट्रीय जनमत।",
      closesHours: 960,
      league: "Union Budget & Household Wallet",
      isHot: 1,
      oracle: "Ministry of Finance — Union Budget Finance Bill",
      rule: "Tracks nationwide citizen and tax-expert consensus on middle-class income tax slab reform.",
      sybils: 89,
      sortOrder: 4,
      outcomes: [
        { id: "tax-free-15l", label: "Yes · Make Up to ₹15L Tax-Free", labelHi: "हाँ · ₹15 लाख तक पूर्ण टैक्स-फ्री", color: "#0d9488", weight: 52 },
        { id: "keep-80c-hra", label: "Keep ₹12L Slab + Expand 80C/HRA", labelHi: "₹12L स्लैब + 80C/HRA छूट बढ़े", color: "#0284c7", weight: 29 },
        { id: "cut-gst-instead", label: "Prioritize GST Cut on Essentials", labelHi: "जरूरी वस्तुओं पर GST घटे", color: "#d97706", weight: 19 },
      ],
      ballotCount: 230,
    },
    {
      id: "quick-commerce-hidden-fees",
      category: "economy",
      question: "Should quick-commerce & food delivery apps be banned from charging hidden Platform, Rain & Handling fees?",
      questionHi: "क्या क्विक-कॉमर्स और फूड डिलीवरी ऐप्स पर छुपे हुए 'प्लेटफॉर्म, हैंडलिंग व रेन फीस' लगाने पर रोक लगनी चाहिए?",
      blurb: "Urban consumers debate drip-pricing dark patterns on Blinkit, Zepto, Zomato, and Swiggy ahead of Consumer Protection Authority guidelines.",
      blurbHi: "ऑनलाइन डिलीवरी ऐप्स द्वारा checkout पर जोड़े जाने वाले अतिरिक्त शुल्क और 'डार्क पैटर्न' पर उपभोक्ता जनमत।",
      closesHours: 720,
      league: "Consumer Rights & Digital Economy",
      isHot: 1,
      oracle: "Central Consumer Protection Authority (CCPA) Regulatory Directive",
      rule: "Measures consumer sentiment on mandatory all-inclusive pricing vs. capped platform fees.",
      sybils: 74,
      sortOrder: 5,
      outcomes: [
        { id: "ban-hidden-fees", label: "Yes · Mandate Single All-Inclusive Price", labelHi: "हाँ · केवल एक पारदर्शी कीमत हो", color: "#0d9488", weight: 56 },
        { id: "cap-at-5-rupees", label: "Cap Total Platform Fee at ₹5", labelHi: "अधिकतम ₹5 शुल्क की सीमा लगे", color: "#0284c7", weight: 28 },
        { id: "market-decide", label: "No · Let Free Market Decide", labelHi: "नहीं · बाज़ार पर छोड़ दें", color: "#ea580c", weight: 16 },
      ],
      ballotCount: 205,
    },
    {
      id: "work-week-disconnect-law",
      category: "economy",
      question: "Should India legally mandate a 40-hour work week and 'Right to Disconnect' after office hours?",
      questionHi: "क्या भारत में 40-घंटे का कार्य सप्ताह और ऑफिस समय के बाद 'राइट टू डिसकनेक्ट' कानून लागू होना चाहिए?",
      blurb: "Sparks intense debate across IT hubs, startups, and manufacturing corridors comparing burnout prevention against 70-hour nation-building arguments.",
      blurbHi: "आईटी और निजी क्षेत्र के कर्मचारियों के वर्क-लाइफ बैलेंस बनाम तेज़ आर्थिक उत्पादकता पर राष्ट्रीय बहस।",
      closesHours: 1200,
      league: "Workplace & Labour Policy",
      isHot: 1,
      oracle: "Ministry of Labour & Employment Legislative Gazette",
      rule: "Tracks workforce and employer consensus on statutory work-hour caps and after-hours communication rules.",
      sybils: 92,
      sortOrder: 5,
      outcomes: [
        { id: "strict-40hr-law", label: "Yes · Strict 40-Hr Cap + Overtime Pay", labelHi: "हाँ · 40 घंटे सीमा + ओवरटाइम वेतन", color: "#0d9488", weight: 49 },
        { id: "hybrid-45hr-cap", label: "Balanced 45-Hr 5-Day Standard", labelHi: "संतुलित 45-घंटे (5-दिन) नियम", color: "#0284c7", weight: 34 },
        { id: "flexible-growth", label: "No · High Growth Needs Flexibility", labelHi: "नहीं · तेज़ विकास के लिए लचीलापन जरूरी", color: "#e11d48", weight: 17 },
      ],
      ballotCount: 215,
    },
    {
      id: "ipl-2027-champion",
      category: "cricket",
      question: "IPL Championship: Which franchise will lift the upcoming Indian Premier League Trophy?",
      questionHi: "IPL चैंपियनशिप: आगामी इंडियन प्रीमियर लीग ट्रॉफी कौन सी टीम जीतेगी?",
      blurb: "Squad depth, Indian core strength, and home-fortress advantage across Chepauk, Wankhede, Chinnaswamy, Eden Gardens, and Uppal.",
      blurbHi: "चेन्नई, मुंबई, बेंगलुरु, कोलकाता और हैदराबाद सहित प्रमुख टीमों के बीच IPL खिताब का महा-मुकाबला।",
      closesHours: 1440,
      league: "IPL Season 2027",
      isHot: 1,
      oracle: "Official BCCI / IPL Final Match Scorecard",
      rule: "Resolves to the franchise winning the official IPL Championship Final.",
      sybils: 128,
      sortOrder: 2,
      outcomes: [
        { id: "csk", label: "Chennai Super Kings (CSK)", labelHi: "चेन्नई सुपर किंग्स (CSK)", color: "#eab308", weight: 27 },
        { id: "mi", label: "Mumbai Indians (MI)", labelHi: "मुंबई इंडियंस (MI)", color: "#0284c7", weight: 24 },
        { id: "rcb", label: "Royal Challengers Bengaluru (RCB)", labelHi: "रॉयल चैलेंजर्स बेंगलुरु (RCB)", color: "#e11d48", weight: 22 },
        { id: "kkr", label: "Kolkata Knight Riders (KKR)", labelHi: "कोलकाता नाइट राइडर्स (KKR)", color: "#7c3aed", weight: 14 },
        { id: "srh-others", label: "SRH / RR / GT / Others", labelHi: "SRH / RR / GT / अन्य", color: "#ea580c", weight: 13 },
      ],
      ballotCount: 245,
    },
    {
      id: "india-all-format-captain-2027",
      category: "cricket",
      question: "Indian Cricket Leadership: Who should captain India across formats into the 2027 World Cup cycle?",
      questionHi: "भारतीय क्रिकेट नेतृत्व: 2027 विश्व कप चक्र में भारत का प्रमुख कप्तान किसे होना चाहिए?",
      blurb: "Fans and cricket tacticians weigh workload management, tactical sharpness under pressure, and dressing-room leadership.",
      blurbHi: "रोहित-कोहली के अगले दौर में भारतीय टीम की कमान संभालने के लिए सबसे सक्षम कप्तान पर प्रशंसक जनमत।",
      closesHours: 1680,
      league: "BCCI National Selection",
      isHot: 1,
      oracle: "BCCI Senior Men's Selection Committee Announcement",
      rule: "Tracks fan and expert preference for India's primary leadership face entering the 2027 ODI World Cup.",
      sybils: 86,
      sortOrder: 4,
      outcomes: [
        { id: "bumrah", label: "Jasprit Bumrah", labelHi: "जसप्रीत बुमराह", color: "#0284c7", weight: 37 },
        { id: "gill", label: "Shubman Gill", labelHi: "शुभमन गिल", color: "#0d9488", weight: 28 },
        { id: "pant", label: "Rishabh Pant", labelHi: "ऋषभ पंत", color: "#ea580c", weight: 20 },
        { id: "sky-hardik", label: "Suryakumar Yadav / Hardik Pandya", labelHi: "सूर्यकुमार यादव / हार्दिक पांड्या", color: "#7c3aed", weight: 15 },
      ],
      ballotCount: 195,
    },
    {
      id: "grad-career-future-2030",
      category: "academic",
      question: "Future of Indian Jobs: Which career path offers the strongest security & growth for graduates over the next 5 years?",
      questionHi: "भारतीय युवाओं का भविष्य: अगले 5 वर्षों में स्नातकों के लिए कौन सा करियर सबसे सुरक्षित और उच्च-विकास वाला होगा?",
      blurb: "Students, engineers, and educators compare AI disruption against civil service stability, deep-tech semiconductors, and entrepreneurship.",
      blurbHi: "AI के दौर में भारतीय युवाओं और छात्रों के लिए सबसे बेहतरीन करियर विकल्प पर देशव्यापी सर्वेक्षण।",
      closesHours: 1920,
      league: "Youth Careers & Skills 2030",
      isHot: 1,
      oracle: "NASSCOM & All-India Graduate Employability Index",
      rule: "Measures national student and professional consensus on top career trajectories through 2030.",
      sybils: 61,
      sortOrder: 6,
      outcomes: [
        { id: "ai-semiconductor", label: "AI, Data & Semiconductor Engineering", labelHi: "AI, डेटा व सेमीकंडक्टर इंजीनियरिंग", color: "#0284c7", weight: 41 },
        { id: "upsc-govt", label: "UPSC & Central/State Govt Services", labelHi: "UPSC व सरकारी प्रशासनिक सेवा", color: "#0d9488", weight: 26 },
        { id: "startup-creator", label: "Own Startup / Digital Business", labelHi: "अपना स्टार्टअप / डिजिटल बिज़नेस", color: "#ea580c", weight: 19 },
        { id: "healthcare-biotech", label: "Healthcare, Medicine & Biotech", labelHi: "हेल्थकेयर, मेडिकल व बायोटेक", color: "#7c3aed", weight: 14 },
      ],
      ballotCount: 185,
    },
    {
      id: "best-indian-tech-metro-2030",
      category: "states",
      question: "India Metro Showdown: Which city will offer the best tech jobs, infrastructure & quality of life over the next 5 years?",
      questionHi: "भारतीय मेट्रो मुकाबला: अगले 5 वर्षों में टेक नौकरी, इंफ्रास्ट्रक्चर और जीवन स्तर के लिए कौन सा शहर सर्वश्रेष्ठ रहेगा?",
      blurb: "Compares metro rail expansion, housing affordability, water/traffic resilience, and GCC/startup hiring across India's top hubs.",
      blurbHi: "रोजगार के अवसर, मेट्रो कनेक्टिविटी, किफायती आवास और ट्रैफिक व्यवस्था में भारत का नंबर-1 शहर कौन बनेगा?",
      closesHours: 2160,
      league: "Urban India Infrastructure Index",
      isHot: 1,
      oracle: "Ministry of Housing & Urban Affairs Ease of Living Index",
      rule: "Tracks pan-India urban resident consensus across 18 cities.",
      sybils: 94,
      sortOrder: 4,
      outcomes: [
        { id: "hyderabad", label: "Hyderabad", labelHi: "हैदराबाद", color: "#0d9488", weight: 31 },
        { id: "bengaluru", label: "Bengaluru", labelHi: "बेंगलुरु", color: "#0284c7", weight: 27 },
        { id: "pune", label: "Pune", labelHi: "पुणे", color: "#ea580c", weight: 17 },
        { id: "ncr-gurugram-noida", label: "Gurugram / Noida (Delhi NCR)", labelHi: "गुरुग्राम / नोएडा (NCR)", color: "#7c3aed", weight: 14 },
        { id: "ahmedabad-gift", label: "Ahmedabad / GIFT City", labelHi: "अहमदाबाद / गिफ्ट सिटी", color: "#d97706", weight: 11 },
      ],
      ballotCount: 210,
    },
    {
      id: "gps-fastag-highway-tolls",
      category: "elections",
      question: "National Highway Policy: Should satellite GPS tolling replace physical FASTag toll plazas across India?",
      questionHi: "राष्ट्रीय राजमार्ग नीति: क्या पूरे भारत में FASTag टोल प्लाजा की जगह सैटेलाइट GPS टोल प्रणाली लागू होनी चाहिए?",
      blurb: "Weighs congestion-free pay-per-kilometer highway travel against vehicle location privacy and toll-free recovery demands.",
      blurbHi: "जितने किलोमीटर यात्रा उतना ही टोल बनाम लोकेशन प्राइवेसी और लागत वसूली के बाद टोल-मुक्त राजमार्ग पर जनमत।",
      closesHours: 1560,
      league: "National Infrastructure & Policy",
      isHot: 0,
      oracle: "MoRTH & NHAI Official GNSS Notification",
      rule: "Measures commuter consensus on satellite GNSS highway tolling.",
      sybils: 48,
      sortOrder: 7,
      outcomes: [
        { id: "pay-exact-km", label: "Yes · Pay Only Exact KM Driven", labelHi: "हाँ · केवल तय किलोमीटर का टोल लगे", color: "#0d9488", weight: 47 },
        { id: "toll-free-recovery", label: "End Tolls Once Highway Cost Recovers", labelHi: "लागत निकलने पर टोल पूरी तरह बंद हो", color: "#0284c7", weight: 36 },
        { id: "keep-fastag", label: "Keep FASTag (Avoid GPS Tracking)", labelHi: "FASTag ही रहे (प्राइवेसी सुरक्षा)", color: "#e11d48", weight: 17 },
      ],
      ballotCount: 165,
    },
    {
      id: "india-unsc-permanent-seat-2030",
      category: "world",
      question: "Global Geopolitics: What will be India's strongest lever to secure a permanent UN Security Council seat?",
      questionHi: "वैश्विक कूटनीति: संयुक्त राष्ट्र सुरक्षा परिषद (UNSC) में भारत की स्थायी सीट के लिए सबसे प्रभावी रणनीति क्या होगी?",
      blurb: "Evaluates India's diplomatic leverage as the world's 3rd-largest economy, Global South voice, and G4 reform coalition partner.",
      blurbHi: "तीसरी सबसे बड़ी अर्थव्यवस्था, ग्लोबल साउथ नेतृत्व और G4 गठबंधन के माध्यम से UNSC सुधार पर भारतीय जनमत।",
      closesHours: 3600,
      league: "India Global Diplomacy",
      isHot: 1,
      oracle: "MEA & UN General Assembly Charter Reform Resolution",
      rule: "Tracks foreign-policy consensus on India's pathway to permanent UNSC membership.",
      sybils: 53,
      sortOrder: 8,
      outcomes: [
        { id: "econ-tech-leverage", label: "Top-3 Economy & Defense/Tech Leverage", labelHi: "शीर्ष-3 अर्थव्यवस्था व रक्षा/टेक शक्ति", color: "#0d9488", weight: 46 },
        { id: "global-south-bloc", label: "Lead Unified Global South Coalition", labelHi: "ग्लोबल साउथ देशों का संयुक्त नेतृत्व", color: "#0284c7", weight: 29 },
        { id: "g4-charter-push", label: "G4 Joint Charter Reform (India-Japan-Germany-Brazil)", labelHi: "G4 संयुक्त चार्टर सुधार प्रस्ताव", color: "#d97706", weight: 15 },
        { id: "veto-deadlock", label: "P5 Veto Deadlock Persists Past 2030", labelHi: "P5 वीटो गतिरोध 2030 के बाद भी रहेगा", color: "#e11d48", weight: 10 },
      ],
      ballotCount: 155,
    },
  ];

  const insertGoldMarket = () => {
    insertMarket.run(
      "gold-1lakh-vs-nifty",
      "shares",
      "Asset Clash 2027: Will 24K Gold cross ₹1,00,000 per 10g before NIFTY 50 hits 28,000?",
      "निवेश मुकाबला 2027: क्या NIFTY 50 के 28,000 छूने से पहले 24K सोना ₹1,00,000 प्रति 10 ग्राम पार करेगा?",
      "Pits Indian household gold demand and central-bank bullion buying against domestic equity SIP inflows.",
      "भारतीय परिवारों की सोने में बचत बनाम शेयर बाज़ार के SIP निवेश में कौन सा लक्ष्य पहले पूरा होगा?",
      hours(1800),
      50,
      "Wealth & Markets Clash",
      1,
      "MCX Spot Gold & NSE NIFTY 50 Official Print",
      "Resolves to whichever benchmark milestone prints first during official Indian market hours.",
      67,
      4,
    );
    const goldOutcomes = [
      { id: "gold-first", label: "24K Gold Hits ₹1,00,000/10g First", labelHi: "सोना पहले ₹1,00,000/10g छुएगा", color: "#eab308", weight: 48 },
      { id: "nifty-first", label: "NIFTY 50 Hits 28,000 First", labelHi: "NIFTY 50 पहले 28,000 पार करेगा", color: "#0d9488", weight: 39 },
      { id: "neither-soon", label: "Neither Crosses Within 6 Months", labelHi: "अगले 6 महीनों में दोनों नहीं", color: "#0284c7", weight: 13 },
    ];
    goldOutcomes.forEach((o, idx) => {
      insertOutcome.run("gold-1lakh-vs-nifty", o.id, o.label, o.labelHi, null, null, null, o.color, idx + 1);
    });
    seedBallotsIfEmpty(
      "gold-1lakh-vs-nifty",
      goldOutcomes.map((o) => ({ id: o.id, weight: o.weight })),
      panIndiaCities,
      190,
    );
  };
  insertGoldMarket();

  for (const p of domainPolls) {
    insertMarket.run(
      p.id,
      p.category,
      p.question,
      p.questionHi,
      p.blurb,
      p.blurbHi,
      hours(p.closesHours),
      50,
      p.league,
      p.isHot,
      p.oracle,
      p.rule,
      p.sybils,
      p.sortOrder,
    );
    p.outcomes.forEach((o, idx) => {
      insertOutcome.run(p.id, o.id, o.label, o.labelHi, o.party ?? null, o.role ?? null, null, o.color, idx + 1);
    });
    seedBallotsIfEmpty(
      p.id,
      p.outcomes.map((o) => ({ id: o.id, weight: o.weight })),
      panIndiaCities,
      p.ballotCount,
    );
  }

  // Seed initial Jan Chaupal debates on the newly injected high-velocity polls
  const newPollDebates: Array<[string, string, string, number, string, string, number]> = [
    [
      "income-tax-15l-budget",
      "Mint_Street_Desk",
      "RBI Policy Specialist",
      85.4,
      "tax-free-15l",
      "Raising the tax-free threshold to ₹15L directly boosts urban disposable income and domestic consumption without complex paperwork.",
      34,
    ],
    [
      "quick-commerce-hidden-fees",
      "Lucknow_Quant",
      "UP Politics Specialist",
      89.2,
      "ban-hidden-fees",
      "Adding platform, handling, and rain surge fees at the final payment screen erodes consumer trust—upfront all-inclusive pricing is overdue.",
      41,
    ],
    [
      "ipl-2027-champion",
      "Wankhede_Pulse",
      "Top 1% IPL Forecaster",
      91.4,
      "csk",
      "Spin choke in the middle overs at Chepauk plus death-over calmness still gives CSK and MI the highest playoff conversion rate.",
      38,
    ],
    [
      "best-indian-tech-metro-2030",
      "Awadh_Forecaster",
      "Top 5% Macro & Polls",
      86.8,
      "hyderabad",
      "Outer Ring Road infra and faster commercial clearances have given Hyderabad a real edge, though Bengaluru's deep-tech talent pool remains unmatched.",
      29,
    ],
  ];
  for (const [mId, handle, badge, acc, outId, body, up] of newPollDebates) {
    if ((countDebatesFor.get(mId) as { cnt: number }).cnt === 0) {
      insertDebateIfNone.run(mId, handle, badge, acc, "verified", outId, body, up, now - 3200_000);
    }
  }

  // 4. All-States CM Chair Polls (30 remaining States & Legislative UTs; UP is already live via up-election-2027)
  let stateSort = 100;
  for (const st of INDIA_STATE_POLITICS) {
    if (!st.pollId || st.pollId === "up-election-2027" || st.contenders.length === 0) continue;
    stateSort++;

    const question = `${st.name} CM Chair Poll: Which party should form the next government?`;
    const questionHi = `${st.nameHi} मुख्यमंत्री पद पोल: अगला नेतृत्व किस दल को मिलना चाहिए?`;
    const blurb = `Incumbent CM: ${st.chiefMinister} (${st.rulingPartyFull} · ${st.rulingCoalition}). ${st.assemblySeats}-seat Legislative Assembly consensus across ${st.majorCities.join(", ")}.`;
    const blurbHi = `वर्तमान मुख्यमंत्री: ${st.chiefMinister} (${st.rulingParty})। ${st.assemblySeats} सीटों वाली विधानसभा के लिए राज्यवार लाइव जनमत।`;

    insertMarket.run(
      st.pollId,
      "states",
      question,
      questionHi,
      blurb,
      blurbHi,
      hours(4320),
      50,
      `${st.name} Assembly (${st.assemblySeats} Seats)`,
      0,
      "Election Commission of India (ECI) State Assembly Mandate",
      `Resolves to the party or coalition forming the ${st.name} state government in the ${st.assemblySeats}-seat Assembly.`,
      18 + (stateSort % 35),
      stateSort,
    );

    st.contenders.forEach((c, idx) => {
      insertOutcome.run(
        st.pollId,
        c.id,
        c.label,
        c.labelHi,
        c.party,
        c.role,
        null,
        c.color,
        idx + 1,
      );
    });

    const stateCities: ReadonlyArray<readonly [string, string]> = st.majorCities.map((city) => [
      city,
      st.name,
    ]);
    seedBallotsIfEmpty(
      st.pollId,
      st.contenders.map((c) => ({ id: c.id, weight: c.seedWeight })),
      stateCities.length > 0 ? stateCities : [[st.capital, st.name]],
      st.assemblySeats >= 175 ? 95 : st.assemblySeats >= 90 ? 70 : 48,
    );
  }
}

function seedAskIndiaQuestions() {
  const now = Date.now();
  const insertAsk = db.prepare(`
    INSERT OR IGNORE INTO ask_india_questions
      (id, voter_token, author_handle, author_city, category, question, options_json, base_votes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seeds: Array<{
    id: string;
    handle: string;
    city: string;
    category: string;
    question: string;
    options: string[];
    baseVotes: number;
    ageHours: number;
  }> = [
    {
      id: "ask-upi-credit-limit",
      handle: "Bengaluru_FinDesk",
      city: "Bengaluru",
      category: "economy",
      question: "Should RBI raise the UPI Lite offline transaction limit to ₹2,000 across metros?",
      options: ["Yes · Raise to ₹2,000", "Keep ₹1,000 Cap", "Make Optional per Bank"],
      baseVotes: 42,
      ageHours: 6,
    },
    {
      id: "ask-simultaneous-polls-2029",
      handle: "Awadh_CivicPulse",
      city: "Lucknow",
      category: "elections",
      question: "Should One Nation, One Election be phased in starting with the 2029 Lok Sabha cycle?",
      options: ["Support Full Rollout", "Phase Over Two Cycles", "Keep Separate Schedules"],
      baseVotes: 31,
      ageHours: 11,
    },
    {
      id: "ask-ai-deepfake-election-ban",
      handle: "Cyberabad_Watch",
      city: "Hyderabad",
      category: "elections",
      question: "Should ECI disqualify candidates whose campaigns distribute unmarked AI voice or video deepfakes?",
      options: ["Yes · Immediate Disqualification", "Heavy Fine + Takedown", "Mandatory AI Watermark Only"],
      baseVotes: 29,
      ageHours: 9,
    },
    {
      id: "ask-vande-bharat-sleeper-fares",
      handle: "Patna_RailYatri",
      city: "Patna",
      category: "economy",
      question: "Should Indian Railways cap Vande Bharat Sleeper fares within 15% of Rajdhani Express 3AC rates?",
      options: ["Yes · Cap Within 15%", "Dynamic Aviation-Style Pricing", "Add Non-AC Jan Sadharan Coaches"],
      baseVotes: 27,
      ageHours: 12,
    },
    {
      id: "ask-metro-night-transit",
      handle: "Mumbai_Commuter",
      city: "Mumbai",
      category: "states",
      question: "Should Indian metro rail networks run 24×7 weekend night service in Tier-1 cities?",
      options: ["Yes · Every Weekend", "Late Until 2 AM Only", "Not Cost Effective"],
      baseVotes: 24,
      ageHours: 14,
    },
    {
      id: "ask-wfh-tier2-incentives",
      handle: "Indore_TechHub",
      city: "Bhopal",
      category: "states",
      question: "Should IT companies receive tax incentives for hiring 30%+ permanent remote engineers from Tier-2/3 towns?",
      options: ["Yes · Decongest Big Metros", "Build Tier-2 IT Parks Instead", "Leave to Companies"],
      baseVotes: 22,
      ageHours: 16,
    },
    {
      id: "ask-ipl-impact-player",
      handle: "Chepauk_Tactician",
      city: "Chennai",
      category: "cricket",
      question: "Should BCCI abolish the Impact Player rule in IPL 2027 to restore all-rounder balance?",
      options: ["Abolish Rule", "Keep Current Rule", "Limit to 1 Per 5 Matches"],
      baseVotes: 19,
      ageHours: 18,
    },
    {
      id: "ask-womens-ipl-expansion",
      handle: "Wankhede_FanClub",
      city: "Mumbai",
      category: "cricket",
      question: "Should the Women's Premier League (WPL) expand from 5 to 8 city franchises next season?",
      options: ["Yes · Expand to 8 Teams", "Add 2 Teams Gradually", "Keep 5 Teams for Now"],
      baseVotes: 17,
      ageHours: 20,
    },
    {
      id: "ask-cuet-single-window",
      handle: "DU_AcademicWatch",
      city: "New Delhi",
      category: "academic",
      question: "Should CUET-UG move to a single national exam window with guaranteed 15-day results?",
      options: ["Yes · Single Window", "Keep Multi-Shift", "Return to Board Merit"],
      baseVotes: 14,
      ageHours: 23,
    },
    {
      id: "ask-india-eu-fta-2027",
      handle: "Pune_TradeDesk",
      city: "Pune",
      category: "world",
      question: "Will India and the European Union sign a comprehensive Free Trade Agreement by 2027?",
      options: ["Yes · Full FTA Signed", "Partial Sector Deal", "Stalls Past 2027"],
      baseVotes: 9,
      ageHours: 29,
    },
  ];

  for (const s of seeds) {
    insertAsk.run(
      s.id,
      `seed-${s.id}`,
      s.handle,
      s.city,
      s.category,
      s.question,
      JSON.stringify(s.options),
      s.baseVotes,
      now - s.ageHours * 3600_000,
    );
  }
}

runSchemaMigrations();
seedDatabaseIfEmpty();
seedExpandedCivicCatalog();
seedCommunityIfEmpty();
seedLeagueUsersAndSettledBenchmark();
seedAskIndiaQuestions();
