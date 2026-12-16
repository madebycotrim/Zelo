const db = require('../db');

// --- Casamentos ---
function getMarriage(guildId, userId) {
  return db
    .prepare(
      'SELECT * FROM marriages WHERE guild_id = ? AND (user1_id = ? OR user2_id = ?)'
    )
    .get(guildId, userId, userId);
}

function createMarriage(guildId, user1Id, user2Id) {
  const now = Math.floor(Date.now() / 1000);
  db.prepare(
    'INSERT OR REPLACE INTO marriages (guild_id, user1_id, user2_id, married_at) VALUES (?, ?, ?, ?)'
  ).run(guildId, user1Id, user2Id, now);
  return getMarriage(guildId, user1Id);
}

function deleteMarriage(guildId, userId) {
  db.prepare(
    'DELETE FROM marriages WHERE guild_id = ? AND (user1_id = ? OR user2_id = ?)'
  ).run(guildId, userId, userId);
}

// --- AFK ---
function setAfk(guildId, userId, reason) {
  db.prepare(
    `INSERT INTO afk_users (guild_id, user_id, reason, since)
     VALUES (?, ?, ?, unixepoch())
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET reason = excluded.reason, since = unixepoch()`
  ).run(guildId, userId, reason.slice(0, 200));
}

function getAfk(guildId, userId) {
  return db
    .prepare('SELECT * FROM afk_users WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
}

function clearAfk(guildId, userId) {
  db.prepare('DELETE FROM afk_users WHERE guild_id = ? AND user_id = ?').run(
    guildId,
    userId
  );
}

// --- Lembretes ---
function createReminder({ guildId, channelId, userId, message, remindAt }) {
  const res = db
    .prepare(
      `INSERT INTO reminders (guild_id, channel_id, user_id, message, remind_at, sent)
       VALUES (?, ?, ?, ?, ?, 0)`
    )
    .run(guildId, channelId, userId, message.slice(0, 400), remindAt);
  return Number(res.lastInsertRowid);
}

function getDueReminders(nowMs = Date.now()) {
  return db
    .prepare('SELECT * FROM reminders WHERE sent = 0 AND remind_at <= ?')
    .all(nowMs);
}

function markReminderSent(id) {
  db.prepare('UPDATE reminders SET sent = 1 WHERE id = ?').run(id);
}

module.exports = {
  getMarriage,
  createMarriage,
  deleteMarriage,
  setAfk,
  getAfk,
  clearAfk,
  createReminder,
  getDueReminders,
  markReminderSent,
};
