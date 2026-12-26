const { Events, EmbedBuilder } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const { sendLog } = require('../utils/logger');
const { syncMemberCounter } = require('../utils/memberCounter');

module.exports = {
  name: Events.GuildMemberRemove,

  async execute(member) {
    const settings = guildRepo.getSettings(member.guild.id);

    // Mensagem de Despedida configurável pelo Painel Web
    if (settings.goodbye_channel_id) {
      const goodbyeCh = await member.guild.channels
        .fetch(settings.goodbye_channel_id)
        .catch(() => null);

      if (goodbyeCh && goodbyeCh.isTextBased()) {
        const template =
          settings.goodbye_message && settings.goodbye_message.trim()
            ? settings.goodbye_message
            : '**{usuario}** saiu de **{servidor}**. Agora somos **{total}** membros.';

        const text = template
          .replace(/\{membro\}/gi, member.user.tag)
          .replace(/\{usuario\}/gi, member.user.username)
          .replace(/\{servidor\}/gi, member.guild.name)
          .replace(/\{total\}/gi, String(member.guild.memberCount));

        const byeEmbed = new EmbedBuilder()
          .setColor(0x64748b)
          .setAuthor({
            name: `${member.user.username} saiu do servidor`,
            iconURL: member.user.displayAvatarURL({ size: 128 }),
          })
          .setDescription(text)
          .setTimestamp();

        await goodbyeCh.send({ embeds: [byeEmbed] }).catch(() => null);
      }
    }
    if (settings.log_members_enabled) {
      const joinedTs = member.joinedTimestamp
        ? Math.floor(member.joinedTimestamp / 1000)
        : null;

      const logEmbed = new EmbedBuilder()
        .setColor(0x99aab5)
        .setTitle('📤 Membro Saiu do Servidor')
        .setThumbnail(member.user.displayAvatarURL({ size: 128 }))
        .addFields(
          {
            name: 'Usuário',
            value: `${member.user.tag} (\`${member.id}\`)`,
            inline: true,
          },
          {
            name: 'Membros Restantes',
            value: `\`${member.guild.memberCount}\``,
            inline: true,
          },
          {
            name: 'Entrou em',
            value: joinedTs ? `<t:${joinedTs}:F> (<t:${joinedTs}:R>)` : '`Desconhecido`',
            inline: false,
          }
        )
        .setTimestamp();

      await sendLog(member.guild, logEmbed);
    }
    await syncMemberCounter(member.guild);
  },
};
