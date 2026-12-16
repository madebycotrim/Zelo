const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const suggestionRepo = require('../../database/repositories/suggestionRepo');
const { isStaff } = require('../../utils/permissions');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'sugestao_status:',

  async execute(interaction) {
    const settings = guildRepo.getSettings(interaction.guildId);
    if (!isStaff(interaction.member, settings)) {
      return interaction.reply({
        content: PERSONA.apenasEquipe('aceitar ou recusar sugestões'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const suggestion = suggestionRepo.getSuggestion(interaction.message.id);
    if (!suggestion) {
      return interaction.reply({
        content: '❌ Sugestão não encontrada no banco de dados.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const decision = interaction.customId.split(':')[1];
    const isAccepted = decision === 'accepted';
    const nextStatus = isAccepted ? 'ACCEPTED' : 'REJECTED';

    suggestionRepo.updateStatus(
      interaction.message.id,
      nextStatus,
      interaction.user.id
    );

    const counts = suggestionRepo.getVoteCounts(interaction.message.id);
    const updatedEmbed = EmbedBuilder.from(interaction.message.embeds[0])
      .setColor(isAccepted ? 0x57f287 : 0xed4245)
      .setFields(
        {
          name: '📊 Status',
          value: isAccepted
            ? `✅ Aceita por ${interaction.user}`
            : `❌ Recusada por ${interaction.user}`,
          inline: true,
        },
        { name: '👍 Aprovações', value: `\`${counts.up}\``, inline: true },
        { name: '👎 Reprovações', value: `\`${counts.down}\``, inline: true }
      )
      .setFooter({ text: '💙 Zelo • Votação encerrada pela equipe.' });

    const disabledVoteRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('sugestao_vote:up')
        .setLabel(`Aprovar (${counts.up})`)
        .setEmoji('👍')
        .setStyle(ButtonStyle.Success)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId('sugestao_vote:down')
        .setLabel(`Reprovar (${counts.down})`)
        .setEmoji('👎')
        .setStyle(ButtonStyle.Danger)
        .setDisabled(true)
    );

    await interaction.message.edit({
      embeds: [updatedEmbed],
      components: [disabledVoteRow],
    });

    await interaction.reply({
      content: isAccepted
        ? '✅ Sugestão marcada como **Aceita**.'
        : '❌ Sugestão marcada como **Recusada**.',
      flags: MessageFlags.Ephemeral,
    });
  },
};
