const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, formatarMoedas, anexarTemaZelo } = require('../../utils/ui');
const { sendCommandMenu } = require('../../utils/commandMenus');

// Baús ativos em memória: messageId -> { totalPerWinner, maxWinners, claimedBy: Set }
const activeChests = new Map();

module.exports = {
  activeChests,

  data: new SlashCommandBuilder()
    .setName('bau')
    .setDescription('Solta um Baú de Moedas do Zelo no chat! Os primeiros a clicar levam o prêmio.')
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt
        .setName('premio')
        .setDescription('Moedas por pessoa (deixe vazio para abrir o menu).')
        .setRequired(false)
        .setMinValue(50)
        .setMaxValue(100000)
    )
    .addIntegerOption((opt) =>
      opt
        .setName('vagas')
        .setDescription('Quantas pessoas podem abrir o baú (1 a 10, padrão: 3).')
        .setMinValue(1)
        .setMaxValue(10)
    ),

  async execute(interaction, client) {
    const prizePerUser = interaction.options.getInteger('premio');
    if (!prizePerUser) {
      return sendCommandMenu(interaction, client, 'bau');
    }
    const maxWinners = interaction.options.getInteger('vagas') || 3;
    const totalCost = prizePerUser * maxWinners;

    const isAdmin = interaction.memberPermissions.has(
      PermissionFlagsBits.Administrator
    );

    // Se não for administrador, debita o valor total da própria carteira do membro!
    if (!isAdmin) {
      const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);
      if (acc.wallet < totalCost) {
        return interaction.reply({
          content: `💙 Opa! Para soltar esse baú de **${totalCost.toLocaleString('pt-BR')} moedas** (${maxWinners}x ${prizePerUser.toLocaleString('pt-BR')}), você precisa desse saldo na carteira (você tem **${acc.wallet.toLocaleString('pt-BR')}**).`,
          flags: MessageFlags.Ephemeral,
        });
      }
      economyRepo.addWallet(interaction.guildId, interaction.user.id, -totalCost);
    }

    const embed = criarCartao(interaction.client, {
      cor: 'ouro',
      rodapeExtra: 'Vila do Zelo • Clique rápido antes que acabe!',
    })
      .setAuthor({
        name: 'Um Baú da Vila apareceu na praça!',
        iconURL: interaction.client.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `🏡 ${interaction.user} abriu um baú recheado de moedas na praça da **Vila do Zelo**!`,
          '',
          `> 🪙 **Prêmio por morador:** \`${formatarMoedas(prizePerUser)}\``,
          `> 🏃 **Vagas disponíveis:** \`${maxWinners}/${maxWinners}\``,
        ].join('\n')
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('chest_claim')
        .setLabel(`Abrir Baú (${maxWinners} vagas)`)
        .setEmoji('🎁')
        .setStyle(ButtonStyle.Success)
    );

    const files = anexarTemaZelo(embed, 'loja');

    const sent = await interaction.channel.send({
      embeds: [embed],
      components: [row],
      files,
    });

    activeChests.set(sent.id, {
      prizePerUser,
      maxWinners,
      hostId: interaction.user.id,
      claimedBy: new Set(),
    });

    await interaction.reply({
      content: `🎉 Baú solto no canal! ${isAdmin ? '*(Modo Administrador: sem desconto da carteira)*' : `*(Debitado ${totalCost.toLocaleString('pt-BR')} moedas da sua carteira)*`}`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
