const fs = require('node:fs');
const path = require('node:path');

// Garante que a pasta de dados exista antes de abrir o arquivo SQLite
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'bot.db');

/**
 * Abre o SQLite usando `better-sqlite3` quando disponível, ou cai automaticamente
 * para o módulo nativo `node:sqlite` (Node 22.5+/26+) com interface 100% compatível.
 */
function openDatabase(filePath) {
  try {
    const BetterSqlite3 = require('better-sqlite3');
    return new BetterSqlite3(filePath);
  } catch {
    const { DatabaseSync } = require('node:sqlite');
    const nativeDb = new DatabaseSync(filePath);

    // Compatibilidade com db.pragma(...) do better-sqlite3
    nativeDb.pragma = (statement, options = {}) => {
      const sql = `PRAGMA ${statement}`;
      if (statement.includes('=')) {
        nativeDb.exec(sql);
        return undefined;
      }
      const rows = nativeDb.prepare(sql).all();
      if (options?.simple) {
        if (!rows.length) return undefined;
        const firstVal = Object.values(rows[0])[0];
        return firstVal;
      }
      return rows;
    };

    // Compatibilidade com db.transaction(fn) do better-sqlite3
    nativeDb.transaction = (fn) => (...args) => {
      nativeDb.exec('BEGIN');
      try {
        const result = fn(...args);
        nativeDb.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          nativeDb.exec('ROLLBACK');
        } catch {
          // Ignora se transação já foi encerrada
        }
        throw err;
      }
    };

    return nativeDb;
  }
}

const db = openDatabase(dbPath);

// WAL mode permite leitura e escrita simultâneas (ideal para integrar o bot com o dashboard web)
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

/**
 * Inicializa todas as tabelas e índices necessários no banco de dados.
 */
function initializeDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guild_settings (
      guild_id TEXT PRIMARY KEY,
      log_channel_id TEXT,
      welcome_channel_id TEXT,
      suggestion_channel_id TEXT,
      ticket_category_id TEXT,
      staff_role_id TEXT,
      autorole_id TEXT,
      antilink_enabled INTEGER NOT NULL DEFAULT 0,
      antispam_enabled INTEGER NOT NULL DEFAULT 0,
      xp_enabled INTEGER NOT NULL DEFAULT 1,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS infractions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      moderator_id TEXT NOT NULL,
      type TEXT NOT NULL,
      reason TEXT NOT NULL,
      duration TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE INDEX IF NOT EXISTS idx_infractions_guild_user
      ON infractions (guild_id, user_id);

    CREATE TABLE IF NOT EXISTS levels (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      xp INTEGER NOT NULL DEFAULT 0,
      level INTEGER NOT NULL DEFAULT 0,
      total_messages INTEGER NOT NULL DEFAULT 0,
      last_xp_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_levels_ranking
      ON levels (guild_id, level DESC, xp DESC);

    CREATE TABLE IF NOT EXISTS giveaways (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      message_id TEXT UNIQUE NOT NULL,
      host_id TEXT NOT NULL,
      prize TEXT NOT NULL,
      winners_count INTEGER NOT NULL DEFAULT 1,
      ends_at INTEGER NOT NULL,
      ended INTEGER NOT NULL DEFAULT 0,
      winner_ids TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS giveaway_entries (
      giveaway_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      joined_at INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY (giveaway_id, user_id),
      FOREIGN KEY (giveaway_id) REFERENCES giveaways(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT UNIQUE NOT NULL,
      user_id TEXT NOT NULL,
      claimed_by TEXT,
      status TEXT NOT NULL DEFAULT 'OPEN',
      created_at INTEGER NOT NULL DEFAULT (unixepoch()),
      closed_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_guild_user_status
      ON tickets (guild_id, user_id, status);

    CREATE TABLE IF NOT EXISTS suggestions (
      message_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      content TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING',
      decided_by TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS suggestion_votes (
      message_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      vote TEXT NOT NULL,
      PRIMARY KEY (message_id, user_id),
      FOREIGN KEY (message_id) REFERENCES suggestions(message_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS economy (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      wallet INTEGER NOT NULL DEFAULT 0,
      bank INTEGER NOT NULL DEFAULT 0,
      last_daily INTEGER NOT NULL DEFAULT 0,
      last_work INTEGER NOT NULL DEFAULT 0,
      streak INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS shop_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      role_id TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS inventory (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      item_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (guild_id, user_id, item_id),
      FOREIGN KEY (item_id) REFERENCES shop_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      message TEXT NOT NULL,
      remind_at INTEGER NOT NULL,
      sent INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS afk_users (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      since INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS level_roles (
      guild_id TEXT NOT NULL,
      level INTEGER NOT NULL,
      role_id TEXT NOT NULL,
      PRIMARY KEY (guild_id, level)
    );

    CREATE TABLE IF NOT EXISTS polls (
      message_id TEXT PRIMARY KEY,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS poll_votes (
      message_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      option_index INTEGER NOT NULL,
      PRIMARY KEY (message_id, user_id),
      FOREIGN KEY (message_id) REFERENCES polls(message_id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS banned_words (
      guild_id TEXT NOT NULL,
      word TEXT NOT NULL,
      PRIMARY KEY (guild_id, word)
    );

    CREATE TABLE IF NOT EXISTS starboard_posts (
      guild_id TEXT NOT NULL,
      source_message_id TEXT PRIMARY KEY,
      starboard_message_id TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT 'Nenhuma biografia definida ainda. Clique em Editar Biografia no /perfil!',
      reputation INTEGER NOT NULL DEFAULT 0,
      last_rep_at INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS zelo_mascot (
      guild_id TEXT PRIMARY KEY,
      happiness INTEGER NOT NULL DEFAULT 70,
      total_pets INTEGER NOT NULL DEFAULT 0,
      total_snacks INTEGER NOT NULL DEFAULT 0,
      last_care_at INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS daily_missions (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      day_key TEXT NOT NULL,
      messages_count INTEGER NOT NULL DEFAULT 0,
      economy_done INTEGER NOT NULL DEFAULT 0,
      care_done INTEGER NOT NULL DEFAULT 0,
      claimed INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id, day_key)
    );

    CREATE TABLE IF NOT EXISTS birthdays (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      day INTEGER NOT NULL,
      month INTEGER NOT NULL,
      last_celebrated_year INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS zelo_inventory (
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      item_key TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (guild_id, user_id, item_key)
    );

    CREATE TABLE IF NOT EXISTS auto_responses (
      guild_id TEXT NOT NULL,
      trigger_text TEXT NOT NULL,
      response_text TEXT NOT NULL,
      PRIMARY KEY (guild_id, trigger_text)
    );

    CREATE TABLE IF NOT EXISTS scheduled_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      content TEXT NOT NULL,
      interval_minutes INTEGER NOT NULL,
      next_run_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS weekly_stats (
      guild_id TEXT NOT NULL,
      week_key TEXT NOT NULL,
      user_id TEXT NOT NULL,
      messages INTEGER NOT NULL DEFAULT 0,
      care_actions INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guild_id, week_key, user_id)
    );

    CREATE TABLE IF NOT EXISTS user_pets (
      user_id TEXT PRIMARY KEY,
      last_guild_id TEXT,
      name TEXT NOT NULL,
      gender TEXT NOT NULL DEFAULT 'macho',
      color TEXT NOT NULL DEFAULT 'azul',
      personality TEXT NOT NULL DEFAULT 'guardiao',
      level INTEGER NOT NULL DEFAULT 1,
      xp INTEGER NOT NULL DEFAULT 0,
      hunger INTEGER NOT NULL DEFAULT 85,
      energy INTEGER NOT NULL DEFAULT 90,
      happiness INTEGER NOT NULL DEFAULT 85,
      hygiene INTEGER NOT NULL DEFAULT 90,
      is_sleeping INTEGER NOT NULL DEFAULT 0,
      equipped_hat TEXT NOT NULL DEFAULT 'none',
      equipped_outfit TEXT NOT NULL DEFAULT 'none',
      equipped_eyewear TEXT NOT NULL DEFAULT 'none',
      equipped_bg TEXT NOT NULL DEFAULT 'quarto',
      wins INTEGER NOT NULL DEFAULT 0,
      total_care INTEGER NOT NULL DEFAULT 0,
      last_updated_at INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS pet_inventory (
      user_id TEXT NOT NULL,
      item_id TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (user_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS marriages (
      guild_id TEXT NOT NULL,
      user1_id TEXT NOT NULL,
      user2_id TEXT NOT NULL,
      married_at INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY (guild_id, user1_id)
    );

    CREATE TABLE IF NOT EXISTS warn_rules (
      guild_id TEXT NOT NULL,
      warn_count INTEGER NOT NULL,
      action TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      PRIMARY KEY (guild_id, warn_count)
    );

    CREATE TABLE IF NOT EXISTS social_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'youtube',
      source_id TEXT NOT NULL,
      label TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      last_item_id TEXT,
      custom_message TEXT
    );

    CREATE TABLE IF NOT EXISTS user_presences (
      user_id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'offline',
      updated_at INTEGER NOT NULL DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS pet_friendships (
      user_a TEXT NOT NULL,
      user_b TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 0,
      last_interaction INTEGER NOT NULL DEFAULT (unixepoch()),
      PRIMARY KEY (user_a, user_b)
    );

    CREATE TABLE IF NOT EXISTS pet_cooldowns (
      user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, action)
    );

    CREATE TABLE IF NOT EXISTS pet_tricks (
      user_id TEXT NOT NULL,
      trick_id TEXT NOT NULL,
      mastery INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, trick_id)
    );
  `);

  // Migrações seguras para bancos já existentes
  ensureColumn('guild_settings', 'tempvoice_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'starboard_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'server_xp_boost_until', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'antiraid_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'antinuke_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'antiscam_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'antibot_enabled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'antiraid_autolock', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'antialt_days', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'welcome_message', 'TEXT');
  ensureColumn('guild_settings', 'welcome_color', "TEXT NOT NULL DEFAULT '#e8be6b'");
  ensureColumn('guild_settings', 'welcome_image', 'TEXT');
  ensureColumn('guild_settings', 'goodbye_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'goodbye_message', 'TEXT');
  ensureColumn('guild_settings', 'welcome_dm_enabled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'welcome_dm_message', 'TEXT');
  ensureColumn('guild_settings', 'log_messages_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'log_voice_enabled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'log_members_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'antighostping_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'antiinvite_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'anticaps_enabled', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'welcome_card_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'automod_ignored_channels', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('guild_settings', 'automod_ignored_roles', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('guild_settings', 'xp_ignored_channels', "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn('auto_responses', 'as_embed', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'events_enabled', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('guild_settings', 'member_counter_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'boost_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'boost_reward_coins', 'INTEGER NOT NULL DEFAULT 500');
  ensureColumn('guild_settings', 'boost_message', 'TEXT');
  ensureColumn('guild_settings', 'counting_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'counting_current', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'counting_last_user_id', 'TEXT');
  ensureColumn('guild_settings', 'counting_record', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('guild_settings', 'autothread_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'application_review_channel_id', 'TEXT');
  ensureColumn('guild_settings', 'application_role_id', 'TEXT');
  ensureColumn('guild_settings', 'last_weekly_summary', 'TEXT');
  ensureColumn('guild_settings', 'prefix', "TEXT NOT NULL DEFAULT '!'");
  ensureColumn('zelo_mascot', 'mascot_xp', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('zelo_mascot', 'mascot_level', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn('economy', 'last_crime', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('economy', 'last_rob', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('user_profiles', 'equipped_title', 'TEXT');
  ensureColumn('user_profiles', 'equipped_color', 'TEXT');
  ensureColumn('user_profiles', 'xp_boost_until', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('user_profiles', 'luck_charges', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('user_pets', 'equipped_decor', "TEXT NOT NULL DEFAULT 'none'");
  ensureColumn('user_pets', 'equipped_toy', "TEXT NOT NULL DEFAULT 'none'");
  ensureColumn('user_pets', 'is_hibernating', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('user_pets', 'hibernated_at', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('user_pets', 'bond_xp', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('user_pets', 'care_streak', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn('user_pets', 'last_care_day', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('user_pets', 'guardian_class', "TEXT NOT NULL DEFAULT 'none'");
  ensureColumn('user_pets', 'current_wish', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('user_pets', 'daily_buff', "TEXT NOT NULL DEFAULT ''");
  ensureColumn('user_pets', 'refused_count', 'INTEGER NOT NULL DEFAULT 0');
}

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((col) => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

initializeDatabase();

module.exports = db;
