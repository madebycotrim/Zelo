const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');
const infractionRepo = require('../database/repositories/infractionRepo');
const { sendLog } = require('./logger');
const PERSONA = require('./persona');

function getWarnRules(guildId) {
  return db
    .prepare('SELECT * FROM warn_rules WHERE guild_id = ? ORDER BY warn_count ASC')
    .all(guildId);
}

function setWarnRule(guildId, warnCount, action, durationMinutes = 60) {
  db.prepare(
    `INSERT INTO warn_rules (guild_id, warn_count, action, duration_minutes)
     VALUES (?, ?, ?, ?)
     ON CONFLICT (guild_id, warn_count)
     DO UPDATE SET action = excluded.action, duration_minutes = excluded.duration_minutes`
  ).run(guildId, warnCount, action, durationMinutes);
  return getWarnRules(guildId);
}

function removeWarnRule(guildId, warnCount) {
  db.prepare('DELETE FROM warn_rules WHERE guild_id = ? AND warn_count = ?').run(guildId, warnCount);
  return getWarnRules(guildId);
}

/**
 * Avalia se o membro atingiu uma regra de escalonamento automático após receber um aviso (WARN).
 */
async function checkWarnEscalation(guild, member) {
  if (!guild || !member) return null;
  const totalWarns =
    db
      .prepare(
        "SELECT COUNT(*) AS c FROM infractions WHERE guild_id = ? AND user_id = ? AND type = 'WARN'"
      )
      .get(guild.id, member.id)?.c || 0;

  const rule = db
    .prepare('SELECT * FROM warn_rules WHERE guild_id = ? AND warn_count = ?')
    .get(guild.id, totalWarns);

  if (!rule) return null;

  let applied = false;
  let actionLabel = rule.action;

  if (rule.action === 'TIMEOUT' && member.moderatable) {
    const mins = Math.max(1, Number(rule.duration_minutes) || 60);
    await member
      .timeout(mins * 60 * 1000, `Escalonamento automático: ${totalWarns} avisos`)
      .then(() => {
        applied = true;
        actionLabel = `Timeout de ${mins} min`;
      })
      .catch(() => null);
  } else if (rule.action === 'KICK' && member.kickable) {
    await member
      .kick(`Escalonamento automático: ${totalWarns} avisos`)
      .then(() => {
        applied = true;
        actionLabel = 'Expulsão automática';
      })
      .catch(() => null);
  } else if (rule.action === 'BAN' && member.bannable) {
    await member
      .ban({ reason: `Escalonamento automático: ${totalWarns} avisos` })
      .then(() => {
        applied = true;
        actionLabel = 'Banimento automático';
      })
      .catch(() => null);
  }

  if (applied) {
    infractionRepo.createInfraction({
      guildId: guild.id,
      userId: member.id,
      moderatorId: guild.client.user.id,
      type: rule.action,
      reason: `Escalonamento automático ao atingir ${totalWarns} aviso(s)`,
      duration: rule.action === 'TIMEOUT' ? `${rule.duration_minutes}m` : null,
    });

    const embed = new EmbedBuilder()
      .setColor(PERSONA.cores.perigo)
      .setTitle('⚖️ Escalonamento Automático de Punição')
      .setDescription(
        `${member.user} atingiu **${totalWarns} aviso(s)** e recebeu **${actionLabel}** automaticamente.`
      )
      .setTimestamp();
    await sendLog(guild, embed);
  }

  return { applied, actionLabel, totalWarns };
}

module.exports = {
  getWarnRules,
  setWarnRule,
  removeWarnRule,
  checkWarnEscalation,
};
