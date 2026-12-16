const db = require('../db');

/**
 * Registra um novo ticket aberto.
 * @param {string} guildId
 * @param {string} channelId
 * @param {string} userId
 */
function createTicket(guildId, channelId, userId) {
  const result = db
    .prepare(
      `INSERT INTO tickets (guild_id, channel_id, user_id, status)
       VALUES (?, ?, ?, 'OPEN')`
    )
    .run(guildId, channelId, userId);

  return db
    .prepare('SELECT * FROM tickets WHERE id = ?')
    .get(result.lastInsertRowid);
}

/**
 * Busca um ticket pelo ID do canal.
 * @param {string} channelId
 */
function getTicketByChannel(channelId) {
  return db
    .prepare('SELECT * FROM tickets WHERE channel_id = ?')
    .get(channelId);
}

/**
 * Verifica se o usuário já possui um ticket aberto no servidor.
 * @param {string} guildId
 * @param {string} userId
 */
function getOpenTicketByUser(guildId, userId) {
  return db
    .prepare(
      `SELECT * FROM tickets
       WHERE guild_id = ? AND user_id = ? AND status = 'OPEN'
       LIMIT 1`
    )
    .get(guildId, userId);
}

/**
 * Define o membro da equipe que assumiu o ticket.
 * @param {string} channelId
 * @param {string} staffId
 */
function claimTicket(channelId, staffId) {
  db.prepare('UPDATE tickets SET claimed_by = ? WHERE channel_id = ?').run(
    staffId,
    channelId
  );

  return getTicketByChannel(channelId);
}

/**
 * Marca o ticket como fechado.
 * @param {string} channelId
 */
function closeTicket(channelId) {
  db.prepare(
    `UPDATE tickets
     SET status = 'CLOSED', closed_at = unixepoch()
     WHERE channel_id = ?`
  ).run(channelId);

  return getTicketByChannel(channelId);
}

/**
 * Lista tickets do servidor (útil para dashboard web).
 * @param {string} guildId
 * @param {'OPEN' | 'CLOSED' | null} [status=null]
 */
function getGuildTickets(guildId, status = null) {
  if (status) {
    return db
      .prepare(
        `SELECT * FROM tickets
         WHERE guild_id = ? AND status = ?
         ORDER BY created_at DESC`
      )
      .all(guildId, status);
  }

  return db
    .prepare(
      `SELECT * FROM tickets
       WHERE guild_id = ?
       ORDER BY created_at DESC`
    )
    .all(guildId);
}

module.exports = {
  createTicket,
  getTicketByChannel,
  getOpenTicketByUser,
  claimTicket,
  closeTicket,
  getGuildTickets,
};
