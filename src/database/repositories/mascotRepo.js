const db = require('../db');

function xpForNextMascotLevel(level) {
  return level * 200;
}

/**
 * Retorna o estágio de evolução e o bônus global no /diario conforme o nível coletivo do Zelo.
 * @param {number} level
 */
function getEvolutionStage(level) {
  if (level >= 10) {
    return {
      title: '👑 Zelo Constelação Lendária',
      dailyBonusPct: 30,
    };
  }
  if (level >= 6) {
    return {
      title: '🛡️ Zelo Guardião Celeste',
      dailyBonusPct: 20,
    };
  }
  if (level >= 3) {
    return {
      title: '🔭 Zelo Observador',
      dailyBonusPct: 10,
    };
  }
  return {
    title: '✨ Zelo Faísca Estelar',
    dailyBonusPct: 0,
  };
}

function getMascot(guildId) {
  db.prepare(
    'INSERT OR IGNORE INTO zelo_mascot (guild_id) VALUES (?)'
  ).run(guildId);

  const row = db
    .prepare('SELECT * FROM zelo_mascot WHERE guild_id = ?')
    .get(guildId);

  const level = row.mascot_level || 1;
  const xp = row.mascot_xp || 0;
  let happiness = row.happiness;

  // Decaimento suave se ninguém interagiu há mais de 24h (mínimo 30)
  if (row.last_care_at > 0) {
    const hoursIdle = Math.floor((Date.now() - row.last_care_at) / 3600000);
    if (hoursIdle >= 24) {
      const decay = Math.min(30, Math.floor(hoursIdle / 12) * 5);
      happiness = Math.max(30, happiness - decay);
    }
  }

  return {
    ...row,
    happiness,
    mascot_level: level,
    mascot_xp: xp,
    next_level_xp: xpForNextMascotLevel(level),
    stage: getEvolutionStage(level),
  };
}

function addMascotXp(guildId, amount) {
  const current = getMascot(guildId);
  let xp = current.mascot_xp + amount;
  let level = current.mascot_level;

  while (xp >= xpForNextMascotLevel(level)) {
    xp -= xpForNextMascotLevel(level);
    level += 1;
  }

  db.prepare(
    'UPDATE zelo_mascot SET mascot_xp = ?, mascot_level = ? WHERE guild_id = ?'
  ).run(xp, level, guildId);

  return {
    leveledUp: level > current.mascot_level,
    mascot: getMascot(guildId),
  };
}

function interactMascot(guildId, type) {
  const current = getMascot(guildId);
  const gain = type === 'snack' ? 8 : 5;
  const xpGain = type === 'snack' ? 20 : 12;
  const nextHappiness = Math.min(100, current.happiness + gain);
  const petInc = type === 'pet' ? 1 : 0;
  const snackInc = type === 'snack' ? 1 : 0;

  db.prepare(
    `UPDATE zelo_mascot
     SET happiness = ?,
         total_pets = total_pets + ?,
         total_snacks = total_snacks + ?,
         last_care_at = ?
     WHERE guild_id = ?`
  ).run(nextHappiness, petInc, snackInc, Date.now(), guildId);

  const evo = addMascotXp(guildId, xpGain);
  return evo.mascot;
}

function addHappiness(guildId, delta = 2, xpDelta = 3) {
  const current = getMascot(guildId);
  const nextHappiness = Math.min(100, current.happiness + delta);
  db.prepare(
    'UPDATE zelo_mascot SET happiness = ?, last_care_at = ? WHERE guild_id = ?'
  ).run(nextHappiness, Date.now(), guildId);
  const evo = addMascotXp(guildId, xpDelta);
  return evo.mascot;
}

module.exports = {
  xpForNextMascotLevel,
  getEvolutionStage,
  getMascot,
  addMascotXp,
  interactMascot,
  addHappiness,
};
