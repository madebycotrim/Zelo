const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { buildControlPanel } = require('../../utils/panelBuilder');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'painel_refresh:',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: PERSONA.apenasAdmin('atualizar o painel de controle'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const tab = interaction.customId.split(':')[1] || 'canais';
    const settings = guildRepo.getSettings(interaction.guildId);
    const panel = buildControlPanel(interaction.guild, settings, tab);

    await interaction.update(panel);
  },
};
