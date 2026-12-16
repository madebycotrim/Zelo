const db = require('../db');

const ALLOWED_FIELDS = new Set([
  'log_channel_id',
  'welcome_channel_id',
  'suggestion_channel_id',
  'ticket_category_id',
  'staff_role_id',
  'autorole_id',
  'antilink_enabled',
  'antispam_enabled',
  'xp_enabled',
  'tempvoice_channel_id',
  'starboard_channel_id',
  'server_xp_boost_until',
  'antiraid_enabled',
  'events_enabled',
  'member_counter_channel_id',
  'last_weekly_summary',
  'prefix',
]);

const TOGGLE_FIELDS = new Set([
  'antilink_enabled',
  'antispam_enabled',
  'xp_enabled',
  'antiraid_enabled',
  'events_enabled',
  'member_counter_channel_id',
  'last_weekly_summary',
  'prefix',
]);

/**
 * Garante que exista um registro de configuração para o servidor e retorna os dados atuais.
 * @param {string} guildId
 */
function getSettings(guildId) {
  db.prepare(
    'INSERT OR IGNORE INTO guild_settings (guild_id) VALUES (?)'
  ).run(guildId);

  return db
    .prepare('SELECT * FROM guild_settings WHERE guild_id = ?')
    .get(guildId);
}

/**
 * Atualiza um ou mais campos de configuração do servidor.
 * @param {string} guildId
 * @param {Record<string, string | number | null>} patch
 */
function updateSettings(guildId, patch) {
  getSettings(guildId);

  const entries = Object.entries(patch)
    .filter(([key]) => ALLOWED_FIELDS.has(key))
    .map(([key, value]) => {
      if (key === 'prefix') {
        const clean = String(value || '!').trim().replace(/\s+/g, '').slice(0, 5);
        return [key, clean || '!'];
      }
      return [key, value];
    });
  if (entries.length === 0) {
    return getSettings(guildId);
  }

  const setClause = entries.map(([key]) => `${key} = ?`).join(', ');
  const values = entries.map(([, value]) => value);

  db.prepare(
    `UPDATE guild_settings
     SET ${setClause}, updated_at = unixepoch()
     WHERE guild_id = ?`
  ).run(...values, guildId);

  return getSettings(guildId);
}

/**
 * Alterna (liga/desliga) uma configuração booleana do servidor.
 * @param {string} guildId
 * @param {'antilink_enabled' | 'antispam_enabled' | 'xp_enabled'} field
 */
function toggleSetting(guildId, field) {
  if (!TOGGLE_FIELDS.has(field)) {
    throw new Error(`Campo inválido para alternância: ${field}`);
  }

  const current = getSettings(guildId);
  const nextValue = current[field] ? 0 : 1;
  return updateSettings(guildId, { [field]: nextValue });
}

/**
 * Lista as configurações de todos os servidores (útil para APIs de dashboard web).
 */
function getAllSettings() {
  return db.prepare('SELECT * FROM guild_settings').all();
}

module.exports = {
  getSettings,
  updateSettings,
  toggleSetting,
  getAllSettings,
};
