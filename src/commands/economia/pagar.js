const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const { sendCommandMenu } = require('../../utils/commandMenus');
const { criarCartao, criarAviso, formatarMoedas } = require('../../utils/ui');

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
        embeds: [
          criarAviso(
            client,
            'Destinatário inválido',
            'Você não pode transferir moedas para si mesmo ou para um bot.',
            { dica: 'Escolha outro membro do servidor para enviar suas moedas!' }
          ),
        ],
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
      const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);
      return interaction.reply({
        embeds: [
          criarAviso(
            client,
            'Saldo insuficiente na carteira',
            `Você tem **${formatarMoedas(acc.wallet)}** na carteira e tentou enviar **${formatarMoedas(amount)}**.`,
            { dica: 'Se tiver moedas guardadas no cofre, saque primeiro com /banco sacar.' }
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = criarCartao(client, {
      cor: 'sucesso',
      rodapeExtra: 'Transferência concluída na hora • /banco para ver seu saldo',
    })
      .setTitle('💸 Transferência Estelar Realizada!')
      .setDescription(`Que generosidade! ${interaction.user} enviou **${formatarMoedas(amount)}** para ${target}.`)
      .addFields(
        { name: '👤 Enviado por', value: `${interaction.user}`, inline: true },
        { name: '🎁 Recebido por', value: `${target}`, inline: true },
        { name: '👝 Sua carteira agora', value: `\`${formatarMoedas(res.sender.wallet)}\``, inline: true }
      );

    await interaction.reply({ embeds: [embed] });
  },
};
