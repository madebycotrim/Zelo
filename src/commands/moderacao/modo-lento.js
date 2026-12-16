const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const { sendCommandMenu } = require('../../utils/commandMenus');
const PERSONA = require('../../utils/persona');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('modo-lento')
    .setDescription('Define o intervalo de tempo entre mensagens no canal atual.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt
        .setName('segundos')
        .setDescription('Intervalo em segundos (0 para desativar). Deixe vazio para abrir o menu.')
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(21600)
    ),

  async execute(interaction, client) {
    const seconds = interaction.options.getInteger('segundos');
    if (seconds === null) {
      return sendCommandMenu(interaction, client, 'modo-lento');
    }
    await interaction.channel.setRateLimitPerUser(
      seconds,
      `Alterado por ${interaction.user.tag}`
    );

    const statusText =
      seconds === 0
        ? 'Modo lento **desativado**! Podem conversar livremente por aqui.'
        : `Calma na digitação! Defini o modo lento para **${seconds} segundo(s)** entre mensagens.`;

    const embed = new EmbedBuilder()
      .setColor(PERSONA.cores.principal)
      .setTitle('🐢 Modo Lento Atualizado')
      .setDescription(statusText)
      .addFields(
        { name: 'Canal', value: `${interaction.channel}`, inline: true },
        { name: 'Moderador', value: `${interaction.user}`, inline: true }
      )
      .setFooter({ text: PERSONA.rodape })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
    await sendLog(interaction.guild, embed);
  },
};
