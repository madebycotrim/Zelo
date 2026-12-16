const db = require('../db');

/**
 * Calcula a quantidade de XP necessária para avançar do nível atual para o próximo.
 * @param {number} level
 */
function xpForNextLevel(level) {
  return 100 * (level + 1) + 50 * level * level;
}

/**
 * Busca os dados de XP e nível de um membro (ou retorna valores iniciais se ainda não existir).
 * @param {string} guildId
 * @param {string} userId
 */
function getUserLevel(guildId, userId) {
  const row = db
    .prepare('SELECT * FROM levels WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);

  if (!row) {
    return {
      guild_id: guildId,
      user_id: userId,
      xp: 0,
      level: 0,
      total_messages: 0,
      last_xp_at: 0,
    };
  }

  return row;
}

/**
 * Adiciona XP a um membro respeitando o cooldown anti-farm.
 * @param {string} guildId
 * @param {string} userId
 * @param {number} xpGain
 * @param {number} [nowMs=Date.now()]
 * @param {number} [cooldownMs=60000]
 */
function addXp(guildId, userId, xpGain, nowMs = Date.now(), cooldownMs = 60000) {
  const current = getUserLevel(guildId, userId);

  // Sempre contabiliza a mensagem, mas só concede XP fora do cooldown
  if (nowMs - current.last_xp_at < cooldownMs) {
    db.prepare(
      `INSERT INTO levels (guild_id, user_id, xp, level, total_messages, last_xp_at)
       VALUES (?, ?, 0, 0, 1, 0)
       ON CONFLICT (guild_id, user_id)
       DO UPDATE SET total_messages = total_messages + 1`
    ).run(guildId, userId);

    return {
      awarded: false,
      leveledUp: false,
      xp: current.xp,
      level: current.level,
      previousLevel: current.level,
    };
  }

  let xp = current.xp + xpGain;
  let level = current.level;
  const previousLevel = current.level;

  while (xp >= xpForNextLevel(level)) {
    xp -= xpForNextLevel(level);
    level += 1;
  }

  db.prepare(
    `INSERT INTO levels (guild_id, user_id, xp, level, total_messages, last_xp_at)
     VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT (guild_id, user_id)
     DO UPDATE SET
       xp = excluded.xp,
       level = excluded.level,
       total_messages = total_messages + 1,
       last_xp_at = excluded.last_xp_at`
  ).run(guildId, userId, xp, level, nowMs);

  return {
    awarded: true,
    leveledUp: level > previousLevel,
    xp,
    level,
    previousLevel,
  };
}

/**
 * Retorna o ranking dos membros com maior nível e XP no servidor.
 * @param {string} guildId
 * @param {number} [limit=10]
 */
function getLeaderboard(guildId, limit = 10) {
  return db
    .prepare(
      `SELECT * FROM levels
       WHERE guild_id = ?
       ORDER BY level DESC, xp DESC, total_messages DESC
       LIMIT ?`
    )
    .all(guildId, limit);
}

/**
 * Retorna a posição atual do membro no ranking do servidor (1-based).
 * @param {string} guildId
 * @param {string} userId
 */
function getUserRank(guildId, userId) {
  const user = db
    .prepare('SELECT level, xp FROM levels WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);

  if (!user) return null;

  const row = db
    .prepare(
      `SELECT COUNT(*) + 1 AS rank
       FROM levels
       WHERE guild_id = ?
         AND (level > ? OR (level = ? AND xp > ?))`
    )
    .get(guildId, user.level, user.level, user.xp);

  return row ? row.rank : 1;
}

module.exports = {
  xpForNextLevel,
  getUserLevel,
  addXp,
  getLeaderboard,
  getUserRank,
};
