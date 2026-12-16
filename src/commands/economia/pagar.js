const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const { sendCommandMenu } = require('../../utils/commandMenus');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('pagar')
    .setDescription('Transfere moedas da sua carteira para outro membro.')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt
        .setName('usuario')
        .setDescription('Membro que vai receber (deixe vazio para escolher no menu).')
        .setRequired(false)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('quantia')
        .setDescription('Quantidade de moedas para enviar.')
        .setRequired(false)
        .setMinValue(1)
    ),

  async execute(interaction, client) {
    const target = interaction.options.getUser('usuario');
    const amount = interaction.options.getInteger('quantia');
    if (!target || !amount) {
      return sendCommandMenu(interaction, client, 'pagar');
    }

    if (target.bot || target.id === interaction.user.id) {
      return interaction.reply({
        content: '❌ Você não pode transferir moedas para si mesmo ou para um bot.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const res = economyRepo.transfer(
      interaction.guildId,
      interaction.user.id,
      target.id,
      amount
    );

    if (!res) {
      return interaction.reply({
        content: '❌ Saldo insuficiente na carteira para realizar esta transferência.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.reply({
      content: `💸 Que generosidade! ${interaction.user} enviou **${amount.toLocaleString('pt-BR')} moedas** para ${target}!`,
    });
  },
};
