const db = require('../db');

/**
 * Registra uma nova infração no banco de dados.
 * @param {object} data
 * @param {string} data.guildId
 * @param {string} data.userId
 * @param {string} data.moderatorId
 * @param {'WARN' | 'TIMEOUT' | 'KICK' | 'BAN' | 'AUTOMOD'} data.type
 * @param {string} data.reason
 * @param {string | null} [data.duration]
 */
function createInfraction({
  guildId,
  userId,
  moderatorId,
  type,
  reason,
  duration = null,
}) {
  const result = db
    .prepare(
      `INSERT INTO infractions (guild_id, user_id, moderator_id, type, reason, duration)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(guildId, userId, moderatorId, type, reason, duration);

  return db
    .prepare('SELECT * FROM infractions WHERE id = ?')
    .get(result.lastInsertRowid);
}

/**
 * Retorna o histórico de infrações de um membro no servidor.
 * @param {string} guildId
 * @param {string} userId
 * @param {number} [limit=10]
 */
function getUserInfractions(guildId, userId, limit = 10) {
  return db
    .prepare(
      `SELECT * FROM infractions
       WHERE guild_id = ? AND user_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    )
    .all(guildId, userId, limit);
}

/**
 * Conta o total de infrações de um membro no servidor.
 * @param {string} guildId
 * @param {string} userId
 */
function countUserInfractions(guildId, userId) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS total
       FROM infractions
       WHERE guild_id = ? AND user_id = ?`
    )
    .get(guildId, userId);

  return row ? row.total : 0;
}

/**
 * Lista as infrações mais recentes de um servidor (útil para dashboard web).
 * @param {string} guildId
 * @param {number} [limit=50]
 */
function getGuildInfractions(guildId, limit = 50) {
  return db
    .prepare(
      `SELECT * FROM infractions
       WHERE guild_id = ?
       ORDER BY created_at DESC, id DESC
       LIMIT ?`
    )
    .all(guildId, limit);
}

module.exports = {
  createInfraction,
  getUserInfractions,
  countUserInfractions,
  getGuildInfractions,
};
