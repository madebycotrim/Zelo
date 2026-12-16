const db = require('../db');

function createReminder({ guildId, channelId, userId, message, remindAt }) {
  const res = db
    .prepare(
      `INSERT INTO reminders (guild_id, channel_id, user_id, message, remind_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(guildId, channelId, userId, message, remindAt);

  return db
    .prepare('SELECT * FROM reminders WHERE id = ?')
    .get(res.lastInsertRowid);
}

function getDueReminders(nowMs = Date.now()) {
  return db
    .prepare(
      'SELECT * FROM reminders WHERE sent = 0 AND remind_at <= ? ORDER BY remind_at ASC'
    )
    .all(nowMs);
}

function markSent(id) {
  db.prepare('UPDATE reminders SET sent = 1 WHERE id = ?').run(id);
}

function getUserReminders(guildId, userId) {
  return db
    .prepare(
      `SELECT * FROM reminders
       WHERE guild_id = ? AND user_id = ? AND sent = 0
       ORDER BY remind_at ASC`
    )
    .all(guildId, userId);
}

module.exports = {
  createReminder,
  getDueReminders,
  markSent,
  getUserReminders,
};
