const {
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const PERSONA = require('../../utils/persona');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  customId: 'raid_lockdown_now',

  async execute(interaction, client) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: PERSONA.apenasAdmin('ativar o bloqueio geral de emergência'),
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const everyone = interaction.guild.roles.everyone;
    const textChannels = interaction.guild.channels.cache.filter(
      (c) => c.type === ChannelType.GuildText
    );

    let locked = 0;
    for (const ch of textChannels.values()) {
      const ok = await ch.permissionOverwrites
        .edit(
          everyone,
          { SendMessages: false },
          { reason: `Emergência Anti-Raid acionada por ${interaction.user.tag}` }
        )
        .then(() => true)
        .catch(() => false);
      if (ok) locked += 1;
    }

    const embed = criarCartao(client, { cor: 'perigo' })
      .setTitle('🚨 Bloqueio Geral de Emergência Ativado')
      .setDescription(
        `${interaction.user} acionou o escudo de emergência do Zelo!\n> **Canais trancados:** \`${locked}/${textChannels.size}\`\n> Para liberar depois, use \`/bloqueio-geral acao:Desativar\`.`
      );

    await interaction.editReply({ embeds: [embed] });
    await sendLog(interaction.guild, embed);
  },
};
