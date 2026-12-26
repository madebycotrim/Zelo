const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, formatarMoedas } = require('../../utils/ui');

function buildBankView(client, guildId, user, isSelf) {
  const acc = economyRepo.getAccount(guildId, user.id);
  const total = acc.wallet + acc.bank;

  const embed = criarCartao(client, {
    cor: 'ouro',
    rodapeExtra: 'Observatório do Zelo • Ganhe moedas em /diario, /missoes, /monstro e /perguntas',
  })
    .setAuthor({
      name: `Cofre Estelar • ${user.username}`,
      iconURL: user.displayAvatarURL({ size: 128 }),
    })
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .setDescription(`🪙 **Tesouro Total:** \`${formatarMoedas(total)}\``)
    .addFields(
      {
        name: '👝 Bolsa',
        value: `\`${formatarMoedas(acc.wallet)}\``,
        inline: true,
      },
      {
        name: '🏛️ Cofre do Observatório',
        value: `\`${formatarMoedas(acc.bank)}\``,
        inline: true,
      },
      {
        name: '🔥 Sequência Diária',
        value: `\`${acc.streak} dia(s)\``,
        inline: true,
      }
    );

  const components = [];
  if (isSelf) {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`bank_quick:deposit:${user.id}`)
        .setLabel('Guardar no Cofre')
        .setEmoji('🏛️')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(acc.wallet <= 0),
      new ButtonBuilder()
        .setCustomId(`bank_quick:withdraw:${user.id}`)
        .setLabel('Retirar da Bolsa')
        .setEmoji('👝')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(acc.bank <= 0)
    );
    components.push(row);
  }

  return { embeds: [embed], components };
}

module.exports = {
  buildBankView,

  data: new SlashCommandBuilder()
    .setName('banco')
    .setDescription('Consulte seu saldo, deposite no cofre ou saque moedas da sua conta.')
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('saldo')
        .setDescription('Mostra a carteira, o cofre do banco e a sequência diária.')
        .addUserOption((opt) =>
          opt
            .setName('usuario')
            .setDescription('Membro para consultar o saldo (padrão: você).')
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('depositar')
        .setDescription('Guarda moedas da carteira no cofre do banco.')
        .addStringOption((opt) =>
          opt
            .setName('quantia')
            .setDescription('Valor inteiro ou "tudo".')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('sacar')
        .setDescription('Retira moedas do cofre do banco para a carteira.')
        .addStringOption((opt) =>
          opt
            .setName('quantia')
            .setDescription('Valor inteiro ou "tudo".')
            .setRequired(true)
        )
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'saldo') {
      const target = interaction.options.getUser('usuario') || interaction.user;
      const view = buildBankView(
        client,
        interaction.guildId,
        target,
        target.id === interaction.user.id
      );
      return interaction.reply(view);
    }

    const raw = interaction.options.getString('quantia', true).trim().toLowerCase();
    const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);

    if (sub === 'depositar') {
      const amount = raw === 'tudo' || raw === 'all' ? acc.wallet : Number(raw);
      if (!Number.isInteger(amount) || amount <= 0) {
        return interaction.reply({
          content: '💙 Informe um número inteiro positivo ou digite `tudo`.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const updated = economyRepo.deposit(
        interaction.guildId,
        interaction.user.id,
        amount
      );
      if (!updated) {
        return interaction.reply({
          content: `💙 Saldo insuficiente na carteira! Você tem **${formatarMoedas(acc.wallet)}**.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply({
        content: `🏦 Cofre fechado! Guardei **${formatarMoedas(amount)}** bem protegidas no banco pra você!\n💵 Carteira: \`${updated.wallet.toLocaleString('pt-BR')}\` • 🏦 Banco: \`${updated.bank.toLocaleString('pt-BR')}\``,
      });
    }

    // sacar
    const amount = raw === 'tudo' || raw === 'all' ? acc.bank : Number(raw);
    if (!Number.isInteger(amount) || amount <= 0) {
      return interaction.reply({
        content: '💙 Informe um número inteiro positivo ou digite `tudo`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const updated = economyRepo.withdraw(
      interaction.guildId,
      interaction.user.id,
      amount
    );
    if (!updated) {
      return interaction.reply({
        content: `💙 Saldo insuficiente no cofre! Você tem **${formatarMoedas(acc.bank)}** guardadas.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    return interaction.reply({
      content: `💵 Tá na mão! Retirei **${formatarMoedas(amount)}** do banco para sua carteira.\n💵 Carteira: \`${updated.wallet.toLocaleString('pt-BR')}\` • 🏦 Banco: \`${updated.bank.toLocaleString('pt-BR')}\``,
    });
  },
};
