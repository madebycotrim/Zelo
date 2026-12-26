const { Events, EmbedBuilder } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const { sendLog } = require('../utils/logger');

module.exports = {
  name: Events.MessageUpdate,

  async execute(oldMessage, newMessage) {
    if (!newMessage.guild) return;
    if (newMessage.author?.bot) return;
    const settings = guildRepo.getSettings(newMessage.guild.id);
    if (!settings.log_messages_enabled) return;

    const before = oldMessage.content;
    const after = newMessage.content;

    // Ignora atualizações de embed automático sem mudança de texto
    if (before === after) return;

    const embed = new EmbedBuilder()
      .setColor(0xfee75c)
      .setTitle('✏️ Mensagem Editada')
      .setURL(newMessage.url)
      .addFields(
        {
          name: 'Autor',
          value: newMessage.author
            ? `${newMessage.author} (\`${newMessage.author.id}\`)`
            : '`Desconhecido`',
          inline: true,
        },
        { name: 'Canal', value: `${newMessage.channel}`, inline: true },
        {
          name: 'Antes',
          value: before ? before.slice(0, 1000) : '`Indisponível (fora do cache)`',
          inline: false,
        },
        {
          name: 'Depois',
          value: after ? after.slice(0, 1000) : '`Sem texto`',
          inline: false,
        }
      )
      .setTimestamp();

    await sendLog(newMessage.guild, embed);
  },
};
