const db = require('../db');

function setResponse(guildId, trigger, response, asEmbed = 0) {
  const key = trigger.trim().toLowerCase();
  if (!key) return false;
  db.prepare(
    `INSERT INTO auto_responses (guild_id, trigger_text, response_text, as_embed)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (guild_id, trigger_text)
     DO UPDATE SET response_text = excluded.response_text, as_embed = excluded.as_embed`
  ).run(guildId, key, response.trim(), asEmbed ? 1 : 0);
  return true;
}

function removeResponse(guildId, trigger) {
  const key = trigger.trim().toLowerCase();
  const res = db
    .prepare(
      'DELETE FROM auto_responses WHERE guild_id = ? AND trigger_text = ?'
    )
    .run(guildId, key);
  return res.changes > 0;
}

function getResponses(guildId) {
  return db
    .prepare(
      'SELECT * FROM auto_responses WHERE guild_id = ? ORDER BY trigger_text ASC'
    )
    .all(guildId);
}

function findExactMatch(guildId, messageContent) {
  const key = String(messageContent || '').trim().toLowerCase();
  if (!key) return null;
  return db
    .prepare(
      'SELECT * FROM auto_responses WHERE guild_id = ? AND trigger_text = ?'
    )
    .get(guildId, key);
}

module.exports = {
  setResponse,
  removeResponse,
  getResponses,
  findExactMatch,
};
