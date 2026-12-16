const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'profile_bio:',

  async execute(interaction) {
    const ownerId = interaction.customId.split(':')[1];
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('perfil'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const modal = new ModalBuilder()
      .setCustomId(`profile_bio_modal:${interaction.user.id}`)
      .setTitle('✏️ Editar Biografia do Perfil');

    const input = new TextInputBuilder()
      .setCustomId('bio_texto')
      .setLabel('Conte um pouco sobre você (máx. 180 chars)')
      .setPlaceholder('Ex: Jogador noturno, fã de café e parceiro do Zelo!')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMinLength(3)
      .setMaxLength(180);

    modal.addComponents(new ActionRowBuilder().addComponents(input));
    await interaction.showModal(modal);
  },
};
