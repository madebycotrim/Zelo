const db = require('../db');

/**
 * Cria um novo sorteio persistido no SQLite.
 */
function createGiveaway({
  guildId,
  channelId,
  messageId,
  hostId,
  prize,
  winnersCount,
  endsAt,
}) {
  const result = db
    .prepare(
      `INSERT INTO giveaways (guild_id, channel_id, message_id, host_id, prize, winners_count, ends_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(guildId, channelId, messageId, hostId, prize, winnersCount, endsAt);

  return getGiveawayById(result.lastInsertRowid);
}

/**
 * Busca um sorteio pelo ID interno.
 * @param {number} id
 */
function getGiveawayById(id) {
  return db.prepare('SELECT * FROM giveaways WHERE id = ?').get(id);
}

/**
 * Busca um sorteio pelo ID da mensagem no Discord.
 * @param {string} messageId
 */
function getGiveawayByMessageId(messageId) {
  return db
    .prepare('SELECT * FROM giveaways WHERE message_id = ?')
    .get(messageId);
}

/**
 * Lista todos os sorteios ativos (ainda não encerrados).
 */
function getActiveGiveaways() {
  return db
    .prepare('SELECT * FROM giveaways WHERE ended = 0 ORDER BY ends_at ASC')
    .all();
}

/**
 * Alterna a participação de um usuário em um sorteio.
 * Retorna `{ joined: boolean, count: number }`.
 * @param {number} giveawayId
 * @param {string} userId
 */
function toggleEntry(giveawayId, userId) {
  const existing = db
    .prepare(
      'SELECT 1 FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?'
    )
    .get(giveawayId, userId);

  let joined;
  if (existing) {
    db.prepare(
      'DELETE FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?'
    ).run(giveawayId, userId);
    joined = false;
  } else {
    db.prepare(
      'INSERT INTO giveaway_entries (giveaway_id, user_id) VALUES (?, ?)'
    ).run(giveawayId, userId);
    joined = true;
  }

  return { joined, count: countEntries(giveawayId) };
}

/**
 * Retorna os IDs de todos os participantes de um sorteio.
 * @param {number} giveawayId
 * @returns {string[]}
 */
function getEntries(giveawayId) {
  return db
    .prepare('SELECT user_id FROM giveaway_entries WHERE giveaway_id = ?')
    .all(giveawayId)
    .map((row) => row.user_id);
}

/**
 * Conta o número atual de participantes de um sorteio.
 * @param {number} giveawayId
 */
function countEntries(giveawayId) {
  const row = db
    .prepare(
      'SELECT COUNT(*) AS total FROM giveaway_entries WHERE giveaway_id = ?'
    )
    .get(giveawayId);

  return row ? row.total : 0;
}

/**
 * Marca um sorteio como encerrado e salva a lista de ganhadores.
 * @param {number} id
 * @param {string[]} winnerIds
 */
function markEnded(id, winnerIds) {
  db.prepare(
    'UPDATE giveaways SET ended = 1, winner_ids = ? WHERE id = ?'
  ).run(JSON.stringify(winnerIds), id);

  return getGiveawayById(id);
}

module.exports = {
  createGiveaway,
  getGiveawayById,
  getGiveawayByMessageId,
  getActiveGiveaways,
  toggleEntry,
  getEntries,
  countEntries,
  markEnded,
};
