const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const suggestionRepo = require('../../database/repositories/suggestionRepo');

module.exports = {
  prefix: 'sugestao_vote:',

  async execute(interaction) {
    const suggestion = suggestionRepo.getSuggestion(interaction.message.id);
    if (!suggestion) {
      return interaction.reply({
        content: '❌ Sugestão não encontrada no banco de dados.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (suggestion.status !== 'PENDING') {
      return interaction.reply({
        content: '🔒 A votação desta sugestão já foi encerrada pela equipe.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const voteType =
      interaction.customId.split(':')[1] === 'up' ? 'UP' : 'DOWN';
    const { action, counts } = suggestionRepo.setVote(
      interaction.message.id,
      interaction.user.id,
      voteType
    );

    const currentEmbed = EmbedBuilder.from(interaction.message.embeds[0]);
    currentEmbed.setFields(
      { name: '📊 Status', value: '🟡 Em votação', inline: true },
      { name: '👍 Aprovações', value: `\`${counts.up}\``, inline: true },
      { name: '👎 Reprovações', value: `\`${counts.down}\``, inline: true }
    );

    const voteRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('sugestao_vote:up')
        .setLabel(`Aprovar (${counts.up})`)
        .setEmoji('👍')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('sugestao_vote:down')
        .setLabel(`Reprovar (${counts.down})`)
        .setEmoji('👎')
        .setStyle(ButtonStyle.Danger)
    );

    const staffRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('sugestao_status:accepted')
        .setLabel('Aceitar (Equipe)')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('sugestao_status:rejected')
        .setLabel('Recusar (Equipe)')
        .setEmoji('❌')
        .setStyle(ButtonStyle.Secondary)
    );

    await interaction.message.edit({
      embeds: [currentEmbed],
      components: [voteRow, staffRow],
    });

    const feedbackMap = {
      added:
        voteType === 'UP'
          ? '👍 Seu voto positivo foi registrado!'
          : '👎 Seu voto negativo foi registrado!',
      changed:
        voteType === 'UP'
          ? '🔄 Seu voto foi alterado para **Aprovar 👍**.'
          : '🔄 Seu voto foi alterado para **Reprovar 👎**.',
      removed: '🗑️ Seu voto foi removido desta sugestão.',
    };

    await interaction.reply({
      content: feedbackMap[action],
      flags: MessageFlags.Ephemeral,
    });
  },
};
