const db = require('../db');

/**
 * Retorna a chave do dia atual no fuso de Brasília (YYYY-MM-DD).
 */
function getTodayKey() {
  const now = new Date();
  const br = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return br.toISOString().slice(0, 10);
}

function getMissionProgress(guildId, userId, dayKey = getTodayKey()) {
  db.prepare(
    `INSERT OR IGNORE INTO daily_missions (guild_id, user_id, day_key)
     VALUES (?, ?, ?)`
  ).run(guildId, userId, dayKey);

  return db
    .prepare(
      'SELECT * FROM daily_missions WHERE guild_id = ? AND user_id = ? AND day_key = ?'
    )
    .get(guildId, userId, dayKey);
}

function incrementMessages(guildId, userId) {
  const dayKey = getTodayKey();
  getMissionProgress(guildId, userId, dayKey);
  db.prepare(
    `UPDATE daily_missions
     SET messages_count = MIN(10, messages_count + 1)
     WHERE guild_id = ? AND user_id = ? AND day_key = ?`
  ).run(guildId, userId, dayKey);
}

function markEconomyDone(guildId, userId) {
  const dayKey = getTodayKey();
  getMissionProgress(guildId, userId, dayKey);
  db.prepare(
    `UPDATE daily_missions
     SET economy_done = 1
     WHERE guild_id = ? AND user_id = ? AND day_key = ?`
  ).run(guildId, userId, dayKey);
}

function markCareDone(guildId, userId) {
  const dayKey = getTodayKey();
  getMissionProgress(guildId, userId, dayKey);
  db.prepare(
    `UPDATE daily_missions
     SET care_done = 1
     WHERE guild_id = ? AND user_id = ? AND day_key = ?`
  ).run(guildId, userId, dayKey);
}

function claimAllCompleted(guildId, userId) {
  const dayKey = getTodayKey();
  const prog = getMissionProgress(guildId, userId, dayKey);

  if (prog.claimed) {
    return { ok: false, error: 'Você já resgatou o prêmio das missões de hoje!' };
  }

  const allDone =
    prog.messages_count >= 10 && prog.economy_done === 1 && prog.care_done === 1;

  if (!allDone) {
    return {
      ok: false,
      error: 'Complete as 3 missões diárias primeiro para abrir o pacote de recompensa!',
    };
  }

  db.prepare(
    `UPDATE daily_missions
     SET claimed = 1
     WHERE guild_id = ? AND user_id = ? AND day_key = ?`
  ).run(guildId, userId, dayKey);

  return { ok: true, reward: 400 };
}

module.exports = {
  getTodayKey,
  getMissionProgress,
  incrementMessages,
  markEconomyDone,
  markCareDone,
  claimAllCompleted,
};
