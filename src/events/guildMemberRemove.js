const { Events, EmbedBuilder } = require('discord.js');
const { sendLog } = require('../utils/logger');
const { syncMemberCounter } = require('../utils/memberCounter');

module.exports = {
  name: Events.GuildMemberRemove,

  async execute(member) {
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
    await syncMemberCounter(member.guild);
  },
};
