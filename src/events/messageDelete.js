const { Events, EmbedBuilder } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const { sendLog } = require('../utils/logger');
const { saveDeletedMessage } = require('../utils/snipeCache');

module.exports = {
  name: Events.MessageDelete,

  async execute(message) {
    if (!message.guild) return;
    if (message.author?.bot) return;

    // Salva em cache temporário em memória (10 min) para o comando /snipe da equipe
    if (message.author && (message.content || message.attachments?.size > 0)) {
      saveDeletedMessage(message.channelId, {
        authorTag: message.author.tag || message.author.username,
        authorAvatar: message.author.displayAvatarURL({ size: 128 }),
        content: message.content ? message.content.slice(0, 1024) : '',
        attachmentsCount: message.attachments?.size || 0,
      });
    }

    const settings = guildRepo.getSettings(message.guild.id);

    // Detector de Menção Fantasma (Ghost Ping)
    if (
      settings.antighostping_enabled &&
      message.author &&
      !message.author.bot &&
      message.channel?.isTextBased?.()
    ) {
      const mentionedUsers = message.mentions?.users
        ? [...message.mentions.users.values()].filter((u) => !u.bot && u.id !== message.author.id)
        : [];
      const mentionedRoles = message.mentions?.roles
        ? [...message.mentions.roles.values()]
        : [];

      if (mentionedUsers.length > 0 || mentionedRoles.length > 0) {
        const targets = [
          ...mentionedUsers.map((u) => `${u}`),
          ...mentionedRoles.map((r) => `${r}`),
        ].slice(0, 6);

        const ghostEmbed = new EmbedBuilder()
          .setColor(0xe8be6b)
          .setTitle('👻 Menção Fantasma Detectada!')
          .setDescription(
            `${message.author} marcou ${targets.join(', ')} e apagou a mensagem logo em seguida.`
          )
          .setTimestamp();

        await message.channel.send({ embeds: [ghostEmbed] }).catch(() => null);
      }
    }

    if (!settings.log_messages_enabled) return;

    // Mensagens parciais não cacheadas podem não ter autor ou conteúdo
    const authorText = message.author
      ? `${message.author} (\`${message.author.id}\`)`
      : '`Desconhecido (mensagem fora do cache)`';

    const content = message.content
      ? message.content.slice(0, 1024)
      : '`Sem texto (pode conter apenas anexos/embeds ou estar fora do cache)`';

    const embed = new EmbedBuilder()
      .setColor(0xed4245)
      .setTitle('🗑️ Mensagem Apagada')
      .addFields(
        { name: 'Autor', value: authorText, inline: true },
        { name: 'Canal', value: `${message.channel}`, inline: true },
        { name: 'Conteúdo', value: content, inline: false }
      )
      .setTimestamp();

    if (message.attachments?.size > 0) {
      const attachmentList = [...message.attachments.values()]
        .map((a) => a.name || a.url)
        .slice(0, 5)
        .join(', ');
      embed.addFields({ name: 'Anexos', value: attachmentList, inline: false });
    }

    await sendLog(message.guild, embed);
  },
};
