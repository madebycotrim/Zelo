const {
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const PERSONA = require('../../utils/persona');

const ACTION_LABELS = {
  warn: 'Aplicar Aviso',
  timeout10m: 'Silenciar por 10 minutos',
  timeout1h: 'Silenciar por 1 hora',
  kick: 'Expulsar Membro',
  ban: 'Banir Membro',
};

module.exports = {
  prefix: 'mod_action:',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({
        content: PERSONA.semPermissao('Moderar Membros'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const [, action, targetUserId] = interaction.customId.split(':');
    const title = ACTION_LABELS[action] || 'Ação de Moderação';

    if (
      action === 'kick' &&
      !interaction.memberPermissions.has(PermissionFlagsBits.KickMembers)
    ) {
      return interaction.reply({
        content: PERSONA.semPermissao('Expulsar Membros'),
        flags: MessageFlags.Ephemeral,
      });
    }

    if (
      action === 'ban' &&
      !interaction.memberPermissions.has(PermissionFlagsBits.BanMembers)
    ) {
      return interaction.reply({
        content: PERSONA.semPermissao('Banir Membros'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const modal = new ModalBuilder()
      .setCustomId(`mod_modal:${action}:${targetUserId}`)
      .setTitle(`🛡️ ${title}`);

    const reasonInput = new TextInputBuilder()
      .setCustomId('motivo')
      .setLabel('Qual é o motivo desta punição?')
      .setPlaceholder('Ex: Desrespeito às regras do servidor...')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMinLength(3)
      .setMaxLength(500);

    modal.addComponents(new ActionRowBuilder().addComponents(reasonInput));

    await interaction.showModal(modal);
  },
};
