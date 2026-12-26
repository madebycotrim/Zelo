const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const missionRepo = require('../../database/repositories/missionRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'mission_claim:',

  async execute(interaction) {
    const authorId = interaction.customId.split(':')[1];
    if (interaction.user.id !== authorId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('missoes'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const res = missionRepo.claimAllCompleted(
      interaction.guildId,
      interaction.user.id
    );

    if (!res.ok) {
      return interaction.reply({
        content: `💙 ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    economyRepo.addWallet(interaction.guildId, interaction.user.id, res.reward);

    const disabledRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`mission_claim:${authorId}`)
        .setLabel('Recompensa Resgatada!')
        .setEmoji('🎉')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true)
    );

    await interaction.update({ components: [disabledRow] });
    await interaction.followUp({
      content: `🌠 Uhuuu! Você completou todas as missões diárias do **Observatório do Zelo** e recebeu **+${res.reward} moedas** na carteira!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
