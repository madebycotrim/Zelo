const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { buildControlPanel } = require('../../utils/panelBuilder');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'painel_select:',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: PERSONA.apenasAdmin('alterar as configurações do servidor'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const [, field, tab] = interaction.customId.split(':');
    const selectedId = interaction.values[0] || null;

    // Validação extra quando o campo for um cargo
    if (
      (field === 'staff_role_id' || field === 'autorole_id') &&
      selectedId
    ) {
      const role = interaction.guild.roles.cache.get(selectedId);
      if (role && (role.managed || role.id === interaction.guildId)) {
        return interaction.reply({
          content:
            '❌ Não é possível selecionar `@everyone` ou um cargo gerenciado por bot.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    const updated = guildRepo.updateSettings(interaction.guildId, {
      [field]: selectedId,
    });

    const panel = buildControlPanel(
      interaction.guild,
      updated,
      tab || 'canais'
    );

    await interaction.update(panel);
  },
};
