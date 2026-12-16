const db = require('../db');

/**
 * Retorna a chave da semana atual (ex: "2026-W50") no fuso de Brasília.
 */
function getWeekKey(nowMs = Date.now()) {
  const br = new Date(nowMs - 3 * 60 * 60 * 1000);
  const target = new Date(
    Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), br.getUTCDate())
  );
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function recordMessage(guildId, userId) {
  const weekKey = getWeekKey();
  db.prepare(
    `INSERT INTO weekly_stats (guild_id, week_key, user_id, messages)
     VALUES (?, ?, ?, 1)
     ON CONFLICT (guild_id, week_key, user_id)
     DO UPDATE SET messages = messages + 1`
  ).run(guildId, weekKey, userId);
}

function recordCare(guildId, userId) {
  const weekKey = getWeekKey();
  db.prepare(
    `INSERT INTO weekly_stats (guild_id, week_key, user_id, care_actions)
     VALUES (?, ?, ?, 1)
     ON CONFLICT (guild_id, week_key, user_id)
     DO UPDATE SET care_actions = care_actions + 1`
  ).run(guildId, weekKey, userId);
}

function getWeeklySummary(guildId, weekKey = getWeekKey()) {
  const totals = db
    .prepare(
      `SELECT
         COALESCE(SUM(messages), 0) AS totalMessages,
         COALESCE(SUM(care_actions), 0) AS totalCare,
         COUNT(DISTINCT user_id) AS activeMembers
       FROM weekly_stats
       WHERE guild_id = ? AND week_key = ?`
    )
    .get(guildId, weekKey);

  const topChatters = db
    .prepare(
      `SELECT user_id, messages
       FROM weekly_stats
       WHERE guild_id = ? AND week_key = ? AND messages > 0
       ORDER BY messages DESC
       LIMIT 3`
    )
    .all(guildId, weekKey);

  const topCarer = db
    .prepare(
      `SELECT user_id, care_actions
       FROM weekly_stats
       WHERE guild_id = ? AND week_key = ? AND care_actions > 0
       ORDER BY care_actions DESC
       LIMIT 1`
    )
    .get(guildId, weekKey);

  return {
    weekKey,
    totalMessages: totals?.totalMessages || 0,
    totalCare: totals?.totalCare || 0,
    activeMembers: totals?.activeMembers || 0,
    topChatters,
    topCarer: topCarer || null,
  };
}

module.exports = {
  getWeekKey,
  recordMessage,
  recordCare,
  getWeeklySummary,
};
