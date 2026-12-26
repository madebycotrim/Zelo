const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { getLastDeletedMessage } = require('../../utils/snipeCache');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('snipe')
    .setDescription('Mostra a última mensagem apagada recentemente neste canal (somente equipe).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false),

  async execute(interaction, client) {
    const entry = getLastDeletedMessage(interaction.channelId);
    if (!entry) {
      return interaction.reply({
        content: '🔭 Nenhuma mensagem apagada nos últimos 10 minutos neste canal.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = criarCartao(client, {
      cor: 'aviso',
      rodapeExtra: 'Cache temporário de 10 min • Observatório do Zelo',
    })
      .setAuthor({
        name: `Última mensagem apagada • ${entry.authorTag}`,
        iconURL: entry.authorAvatar || undefined,
      })
      .setDescription(entry.content || '*(Sem texto — apenas anexo ou mídia)*')
      .addFields({
        name: '🕒 Apagada',
        value: `<t:${Math.floor(entry.deletedAt / 1000)}:R>`,
        inline: true,
      });

    if (entry.attachmentsCount > 0) {
      embed.addFields({
        name: '📎 Anexos',
        value: `${entry.attachmentsCount} arquivo(s)`,
        inline: true,
      });
    }

    await interaction.reply({
      embeds: [embed],
      flags: MessageFlags.Ephemeral,
    });
  },
};
