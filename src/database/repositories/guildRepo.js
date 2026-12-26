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
  'antinuke_enabled',
  'antiscam_enabled',
  'antibot_enabled',
  'antiraid_autolock',
  'antialt_days',
  'welcome_message',
  'welcome_color',
  'welcome_image',
  'goodbye_channel_id',
  'goodbye_message',
  'welcome_dm_enabled',
  'welcome_dm_message',
  'log_messages_enabled',
  'log_voice_enabled',
  'log_members_enabled',
  'antighostping_enabled',
  'antiinvite_enabled',
  'anticaps_enabled',
  'welcome_card_enabled',
  'automod_ignored_channels',
  'automod_ignored_roles',
  'xp_ignored_channels',
  'events_enabled',
  'member_counter_channel_id',
  'boost_channel_id',
  'boost_reward_coins',
  'boost_message',
  'counting_channel_id',
  'counting_current',
  'counting_last_user_id',
  'counting_record',
  'autothread_channel_id',
  'application_review_channel_id',
  'application_role_id',
  'last_weekly_summary',
  'prefix',
]);

const TOGGLE_FIELDS = new Set([
  'antilink_enabled',
  'antispam_enabled',
  'xp_enabled',
  'antiraid_enabled',
  'antinuke_enabled',
  'antiscam_enabled',
  'antibot_enabled',
  'antiraid_autolock',
  'welcome_dm_enabled',
  'log_messages_enabled',
  'log_voice_enabled',
  'log_members_enabled',
  'antighostping_enabled',
  'antiinvite_enabled',
  'anticaps_enabled',
  'welcome_card_enabled',
  'automod_ignored_channels',
  'automod_ignored_roles',
  'xp_ignored_channels',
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
      if (key === 'antialt_days') {
        const days = Math.max(0, Math.min(365, Number(value) || 0));
        return [key, Math.floor(days)];
      }
      if (key === 'boost_reward_coins') {
        const coins = Math.max(0, Math.min(100000, Number(value) || 0));
        return [key, Math.floor(coins)];
      }
      if (key === 'counting_current' || key === 'counting_record') {
        return [key, Math.max(0, Math.floor(Number(value) || 0))];
      }
      if (
        key === 'automod_ignored_channels' ||
        key === 'automod_ignored_roles' ||
        key === 'xp_ignored_channels'
      ) {
        const arr = Array.isArray(value)
          ? value.map((v) => String(v).trim()).filter(Boolean)
          : typeof value === 'string'
          ? (() => {
              try {
                const parsed = JSON.parse(value);
                return Array.isArray(parsed) ? parsed.map(String) : [];
              } catch {
                return [];
              }
            })()
          : [];
        return [key, JSON.stringify([...new Set(arr)].slice(0, 50))];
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
