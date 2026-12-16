const guildRepo = require('../database/repositories/guildRepo');

/**
 * Envia um embed (e arquivos opcionais) para o canal de logs configurado no servidor.
 * Falhas de permissão ou canal removido são tratadas silenciosamente para não derrubar o bot.
 *
 * @param {import('discord.js').Guild} guild
 * @param {import('discord.js').EmbedBuilder} embed
 * @param {import('discord.js').AttachmentBuilder[]} [files]
 */
async function sendLog(guild, embed, files = []) {
  if (!guild) return;

  try {
    const settings = guildRepo.getSettings(guild.id);
    if (!settings?.log_channel_id) return;

    const channel =
      guild.channels.cache.get(settings.log_channel_id) ||
      (await guild.channels.fetch(settings.log_channel_id).catch(() => null));

    if (!channel || !channel.isTextBased()) return;

    const payload = { embeds: [embed] };
    if (files.length > 0) {
      payload.files = files;
    }

    await channel.send(payload);
  } catch (error) {
    console.error(`[LOGS] Falha ao enviar log no servidor ${guild.id}:`, error.message);
  }
}

module.exports = {
  sendLog,
};
