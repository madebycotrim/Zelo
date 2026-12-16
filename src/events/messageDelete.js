const { Events, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../utils/logger');

module.exports = {
  name: Events.MessageDelete,

  async execute(message) {
    if (!message.guild) return;
    if (message.author?.bot) return;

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
