const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { buildControlPanel } = require('../../utils/panelBuilder');
const { buildHelpPayload } = require('../../commands/utilidades/ajuda');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'onboard:',

  async execute(interaction, client) {
    const action = interaction.customId.split(':')[1];

    if (action === 'painel') {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({
          content: PERSONA.apenasAdmin('abrir o painel de configuração'),
          flags: MessageFlags.Ephemeral,
        });
      }
      const settings = guildRepo.getSettings(interaction.guildId);
      const panel = buildControlPanel(interaction.guild, settings, 'canais');
      return interaction.reply({ ...panel, flags: MessageFlags.Ephemeral });
    }

    if (action === 'ajuda') {
      const payload = buildHelpPayload(client, interaction.guild, 'home');
      return interaction.reply({
        embeds: payload.embeds,
        components: payload.components,
        files: payload.files,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
