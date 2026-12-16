const db = require('../db');

function createScheduled({ guildId, channelId, content, intervalMinutes }) {
  const nextRunAt = Date.now() + intervalMinutes * 60 * 1000;
  const res = db
    .prepare(
      `INSERT INTO scheduled_messages (guild_id, channel_id, content, interval_minutes, next_run_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(guildId, channelId, content, intervalMinutes, nextRunAt);

  return db
    .prepare('SELECT * FROM scheduled_messages WHERE id = ?')
    .get(res.lastInsertRowid);
}

function removeScheduled(guildId, id) {
  const res = db
    .prepare('DELETE FROM scheduled_messages WHERE guild_id = ? AND id = ?')
    .run(guildId, id);
  return res.changes > 0;
}

function getGuildScheduled(guildId) {
  return db
    .prepare(
      'SELECT * FROM scheduled_messages WHERE guild_id = ? ORDER BY id ASC'
    )
    .all(guildId);
}

function getDueScheduled(nowMs = Date.now()) {
  return db
    .prepare('SELECT * FROM scheduled_messages WHERE next_run_at <= ?')
    .all(nowMs);
}

function advanceNextRun(id, intervalMinutes, nowMs = Date.now()) {
  const nextRunAt = nowMs + intervalMinutes * 60 * 1000;
  db.prepare(
    'UPDATE scheduled_messages SET next_run_at = ? WHERE id = ?'
  ).run(nextRunAt, id);
}

module.exports = {
  createScheduled,
  removeScheduled,
  getGuildScheduled,
  getDueScheduled,
  advanceNextRun,
};
