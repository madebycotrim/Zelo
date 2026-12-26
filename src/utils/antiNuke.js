const { AuditLogEvent, EmbedBuilder } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const infractionRepo = require('../database/repositories/infractionRepo');
const { sendLog } = require('./logger');
const PERSONA = require('./persona');

// Detecta 3+ ações destrutivas (deletar canal/cargo ou banir) em 20 segundos
const NUKE_WINDOW_MS = 20_000;
const NUKE_THRESHOLD = 3;

const actionTracker = new Map();
const neutralizedCooldown = new Map();

/**
 * Registra uma ação destrutiva e neutraliza o executor se passar do limite Anti-Nuke.
 * @param {import('discord.js').Guild} guild
 * @param {number} auditType - AuditLogEvent
 * @param {string} actionLabel - Descrição legível da ação
 */
async function trackDestructiveAction(guild, auditType, actionLabel) {
  if (!guild) return;
  const settings = guildRepo.getSettings(guild.id);
  if (!settings.antinuke_enabled) return;

  // Aguarda um pequeno instante para o Discord gravar o Audit Log
  await new Promise((r) => setTimeout(r, 700));

  const logs = await guild
    .fetchAuditLogs({ type: auditType, limit: 1 })
    .catch(() => null);
  const entry = logs?.entries?.first();
  if (!entry || !entry.executor) return;

  // Ignora entradas antigas (> 10s)
  if (Date.now() - entry.createdTimestamp > 10_000) return;

  const executor = entry.executor;
  // Nunca punir o dono do servidor nem o próprio Zelo
  if (executor.id === guild.ownerId || executor.id === guild.client.user.id) {
    return;
  }

  const now = Date.now();
  const key = `${guild.id}:${executor.id}`;
  const recent = (actionTracker.get(key) || []).filter(
    (ts) => now - ts < NUKE_WINDOW_MS
  );
  recent.push(now);
  actionTracker.set(key, recent);

  if (recent.length < NUKE_THRESHOLD) return;

  const lastNeutralized = neutralizedCooldown.get(key) || 0;
  if (now - lastNeutralized < 60_000) return;
  neutralizedCooldown.set(key, now);
  actionTracker.delete(key);

  const member = await guild.members.fetch(executor.id).catch(() => null);
  let strippedRoles = 0;

  if (member && member.manageable) {
    const removable = member.roles.cache.filter(
      (r) => r.id !== guild.id && !r.managed && r.editable
    );
    if (removable.size > 0) {
      await member.roles
        .remove(removable, 'Escudo Anti-Nuke do Zelo: ações destrutivas em massa detectadas')
        .then(() => {
          strippedRoles = removable.size;
        })
        .catch(() => null);
    }
  }

  infractionRepo.createInfraction({
    guildId: guild.id,
    userId: executor.id,
    moderatorId: guild.client.user.id,
    type: 'AUTOMOD',
    reason: `Anti-Nuke acionado: ${NUKE_THRESHOLD}+ ações (${actionLabel}) em 20s`,
    duration: strippedRoles > 0 ? `${strippedRoles} cargo(s) removido(s)` : 'Alerta crítico',
  });

  const alertEmbed = new EmbedBuilder()
    .setColor(PERSONA.cores.perigo)
    .setTitle('🚨 ESCUDO ANTI-NUKE ACIONADO!')
    .setDescription(
      [
        `Detectei **${NUKE_THRESHOLD} ou mais ações destrutivas (${actionLabel})** em menos de 20 segundos!`,
        '',
        `**Executor:** ${executor} (\`${executor.id}\`)`,
        `**Ação do Zelo:** ${
          strippedRoles > 0
            ? `Removi **${strippedRoles} cargo(s)** do executor imediatamente para conter o ataque.`
            : 'Não consegui remover os cargos (verifique se o cargo do Zelo está no topo da hierarquia).'
        }`,
      ].join('\n')
    )
    .setFooter({ text: PERSONA.rodape })
    .setTimestamp();

  await sendLog(guild, alertEmbed);
}

module.exports = {
  AuditLogEvent,
  trackDestructiveAction,
};
