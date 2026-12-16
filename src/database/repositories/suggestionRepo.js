const db = require('../db');

/**
 * Registra uma nova sugestão para persistência de votos e status.
 */
function createSuggestion({ messageId, guildId, channelId, authorId, content }) {
  db.prepare(
    `INSERT INTO suggestions (message_id, guild_id, channel_id, author_id, content)
     VALUES (?, ?, ?, ?, ?)`
  ).run(messageId, guildId, channelId, authorId, content);

  return getSuggestion(messageId);
}

/**
 * Busca uma sugestão pelo ID da mensagem.
 * @param {string} messageId
 */
function getSuggestion(messageId) {
  return db
    .prepare('SELECT * FROM suggestions WHERE message_id = ?')
    .get(messageId);
}

/**
 * Registra, troca ou remove o voto de um usuário (voto único por usuário).
 * @param {string} messageId
 * @param {string} userId
 * @param {'UP' | 'DOWN'} vote
 */
function setVote(messageId, userId, vote) {
  const existing = db
    .prepare(
      'SELECT vote FROM suggestion_votes WHERE message_id = ? AND user_id = ?'
    )
    .get(messageId, userId);

  let action;
  if (existing && existing.vote === vote) {
    db.prepare(
      'DELETE FROM suggestion_votes WHERE message_id = ? AND user_id = ?'
    ).run(messageId, userId);
    action = 'removed';
  } else if (existing) {
    db.prepare(
      'UPDATE suggestion_votes SET vote = ? WHERE message_id = ? AND user_id = ?'
    ).run(vote, messageId, userId);
    action = 'changed';
  } else {
    db.prepare(
      'INSERT INTO suggestion_votes (message_id, user_id, vote) VALUES (?, ?, ?)'
    ).run(messageId, userId, vote);
    action = 'added';
  }

  return { action, counts: getVoteCounts(messageId) };
}

/**
 * Conta os votos positivos e negativos de uma sugestão.
 * @param {string} messageId
 */
function getVoteCounts(messageId) {
  const rows = db
    .prepare(
      `SELECT vote, COUNT(*) AS total
       FROM suggestion_votes
       WHERE message_id = ?
       GROUP BY vote`
    )
    .all(messageId);

  let up = 0;
  let down = 0;
  for (const row of rows) {
    if (row.vote === 'UP') up = row.total;
    if (row.vote === 'DOWN') down = row.total;
  }

  return { up, down };
}

/**
 * Atualiza o status da sugestão (aceita ou recusada pela Staff).
 * @param {string} messageId
 * @param {'ACCEPTED' | 'REJECTED'} status
 * @param {string} decidedBy
 */
function updateStatus(messageId, status, decidedBy) {
  db.prepare(
    'UPDATE suggestions SET status = ?, decided_by = ? WHERE message_id = ?'
  ).run(status, decidedBy, messageId);

  return getSuggestion(messageId);
}

module.exports = {
  createSuggestion,
  getSuggestion,
  setVote,
  getVoteCounts,
  updateStatus,
};
