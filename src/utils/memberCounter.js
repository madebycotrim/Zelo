const guildRepo = require('../database/repositories/guildRepo');

// Proteção contra rate-limit do Discord (máx. 1 renomeação de canal a cada 5 min por servidor)
const lastUpdateMap = new Map();
const UPDATE_COOLDOWN_MS = 5 * 60 * 1000;

/**
 * Atualiza o nome do canal contador de membros, respeitando rate-limits do Discord.
 * @param {import('discord.js').Guild} guild
 */
async function syncMemberCounter(guild) {
  if (!guild) return;

  const settings = guildRepo.getSettings(guild.id);
  if (!settings?.member_counter_channel_id) return;

  const now = Date.now();
  const last = lastUpdateMap.get(guild.id) || 0;
  if (now - last < UPDATE_COOLDOWN_MS) return;

  const channel = guild.channels.cache.get(settings.member_counter_channel_id);
  if (!channel) return;

  const desiredName = `👥 Membros: ${guild.memberCount}`;
  if (channel.name === desiredName) return;

  lastUpdateMap.set(guild.id, now);
  await channel.setName(desiredName, 'Atualização do contador do Zelo').catch(() => null);
}

module.exports = {
  syncMemberCounter,
};
