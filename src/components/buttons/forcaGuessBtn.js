const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const { activeHangman } = require('../../commands/diversao/forca');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'forca_guess:',

  async execute(interaction) {
    const authorId = interaction.customId.split(':')[1];
    if (interaction.user.id !== authorId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('forca'),
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!activeHangman.has(interaction.message.id)) {
      return interaction.reply({
        content: '⏰ Esta partida já foi encerrada.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const modal = new ModalBuilder()
      .setCustomId(`forca_modal:${interaction.message.id}`)
      .setTitle('🪢 Chutar Letra ou Palavra');

    const input = new TextInputBuilder()
      .setCustomId('palpite')
      .setLabel('Digite 1 letra ou tente a palavra inteira')
      .setPlaceholder('Ex: A ou DISCORD')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMinLength(1)
      .setMaxLength(25);

    modal.addComponents(new ActionRowBuilder().addComponents(input));
    await interaction.showModal(modal);
  },
};
