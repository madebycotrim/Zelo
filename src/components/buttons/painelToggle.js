const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { buildControlPanel } = require('../../utils/panelBuilder');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'painel_toggle:',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: PERSONA.apenasAdmin('ligar ou desligar os módulos do Zelo'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const field = interaction.customId.split(':')[1];
    const updated = guildRepo.toggleSetting(interaction.guildId, field);
    const panel = buildControlPanel(interaction.guild, updated, 'sistemas');

    await interaction.update(panel);
  },
};
