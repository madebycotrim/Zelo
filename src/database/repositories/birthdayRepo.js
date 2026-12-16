const db = require('../db');

function setBirthday(guildId, userId, day, month) {
  db.prepare(
    `INSERT INTO birthdays (guild_id, user_id, day, month)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET day = excluded.day, month = excluded.month`
  ).run(guildId, userId, day, month);
}

function removeBirthday(guildId, userId) {
  const res = db
    .prepare('DELETE FROM birthdays WHERE guild_id = ? AND user_id = ?')
    .run(guildId, userId);
  return res.changes > 0;
}

function getGuildBirthdays(guildId) {
  return db
    .prepare(
      'SELECT * FROM birthdays WHERE guild_id = ? ORDER BY month ASC, day ASC'
    )
    .all(guildId);
}

function getTodayBirthdays(day, month, year) {
  return db
    .prepare(
      `SELECT * FROM birthdays
       WHERE day = ? AND month = ? AND last_celebrated_year < ?`
    )
    .all(day, month, year);
}

function markCelebrated(guildId, userId, year) {
  db.prepare(
    `UPDATE birthdays
     SET last_celebrated_year = ?
     WHERE guild_id = ? AND user_id = ?`
  ).run(year, guildId, userId);
}

module.exports = {
  setBirthday,
  removeBirthday,
  getGuildBirthdays,
  getTodayBirthdays,
  markCelebrated,
};
