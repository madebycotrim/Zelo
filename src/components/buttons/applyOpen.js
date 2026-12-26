const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');

module.exports = {
  prefix: 'apply_open:',

  async execute(interaction) {
    const settings = guildRepo.getSettings(interaction.guildId);
    if (!settings.application_review_channel_id) {
      return interaction.reply({
        content: '⚠️ As candidaturas ainda não têm um canal de análise configurado pela equipe.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const modal = new ModalBuilder()
      .setCustomId(`apply_modal:${interaction.user.id}`)
      .setTitle('📝 Ficha de Candidatura');

    const q1 = new TextInputBuilder()
      .setCustomId('app_idade_disp')
      .setLabel('Qual sua idade e disponibilidade diária?')
      .setPlaceholder('Ex: 18 anos, disponível à tarde e à noite (3h/dia)')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(120);

    const q2 = new TextInputBuilder()
      .setCustomId('app_experiencia')
      .setLabel('Você já tem experiência em moderação/equipe?')
      .setPlaceholder('Conte brevemente sua experiência em outros servidores ou comunidades.')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(500);

    const q3 = new TextInputBuilder()
      .setCustomId('app_motivo')
      .setLabel('Por que você quer fazer parte da equipe?')
      .setPlaceholder('O que você gostaria de melhorar ou ajudar por aqui?')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(600);

    modal.addComponents(
      new ActionRowBuilder().addComponents(q1),
      new ActionRowBuilder().addComponents(q2),
      new ActionRowBuilder().addComponents(q3)
    );

    await interaction.showModal(modal);
  },
};
