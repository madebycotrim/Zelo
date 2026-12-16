const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { buildControlPanel } = require('../../utils/panelBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('painel')
    .setDescription('Abre o painel interativo de configuração do servidor.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false),

  async execute(interaction) {
    const settings = guildRepo.getSettings(interaction.guildId);
    const panel = buildControlPanel(interaction.guild, settings, 'canais');

    await interaction.reply({
      ...panel,
      flags: MessageFlags.Ephemeral,
    });
  },
};
