const db = require('../db');

function setAfk(guildId, userId, reason) {
  db.prepare(
    `INSERT INTO afk_users (guild_id, user_id, reason, since)
     VALUES (?, ?, ?, unixepoch())
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET reason = excluded.reason, since = unixepoch()`
  ).run(guildId, userId, reason);

  return getAfk(guildId, userId);
}

function getAfk(guildId, userId) {
  return db
    .prepare('SELECT * FROM afk_users WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
}

function removeAfk(guildId, userId) {
  const res = db
    .prepare('DELETE FROM afk_users WHERE guild_id = ? AND user_id = ?')
    .run(guildId, userId);
  return res.changes > 0;
}

module.exports = {
  setAfk,
  getAfk,
  removeAfk,
};
