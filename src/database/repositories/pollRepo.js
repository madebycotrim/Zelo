const db = require('../db');

function createPoll({ messageId, guildId, channelId, authorId, question, options }) {
  db.prepare(
    `INSERT INTO polls (message_id, guild_id, channel_id, author_id, question, options_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(messageId, guildId, channelId, authorId, question, JSON.stringify(options));
}

function getPoll(messageId) {
  const row = db
    .prepare('SELECT * FROM polls WHERE message_id = ?')
    .get(messageId);
  if (!row) return null;
  return {
    ...row,
    options: JSON.parse(row.options_json),
  };
}

function votePoll(messageId, userId, optionIndex) {
  const existing = db
    .prepare('SELECT option_index FROM poll_votes WHERE message_id = ? AND user_id = ?')
    .get(messageId, userId);

  let action;
  if (existing && existing.option_index === optionIndex) {
    db.prepare(
      'DELETE FROM poll_votes WHERE message_id = ? AND user_id = ?'
    ).run(messageId, userId);
    action = 'removed';
  } else if (existing) {
    db.prepare(
      'UPDATE poll_votes SET option_index = ? WHERE message_id = ? AND user_id = ?'
    ).run(optionIndex, messageId, userId);
    action = 'changed';
  } else {
    db.prepare(
      'INSERT INTO poll_votes (message_id, user_id, option_index) VALUES (?, ?, ?)'
    ).run(messageId, userId, optionIndex);
    action = 'added';
  }

  return { action, counts: getPollCounts(messageId) };
}

function getPollCounts(messageId) {
  const rows = db
    .prepare(
      `SELECT option_index, COUNT(*) AS total
       FROM poll_votes
       WHERE message_id = ?
       GROUP BY option_index`
    )
    .all(messageId);

  const map = new Map();
  let totalVotes = 0;
  for (const row of rows) {
    map.set(row.option_index, row.total);
    totalVotes += row.total;
  }

  return { byIndex: map, totalVotes };
}

module.exports = {
  createPoll,
  getPoll,
  votePoll,
  getPollCounts,
};
