const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, formatarMoedas } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('jokenpo')
    .setDescription('Jogue Pedra, Papel ou Tesoura contra o Zelo (com aposta opcional em moedas)!')
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt
        .setName('aposta')
        .setDescription('Opcional: aposte moedas na partida (padrão: grátis valendo +15 moedas).')
        .setMinValue(10)
        .setMaxValue(10000)
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const bet = interaction.options.getInteger('aposta') || 0;

    if (bet > 0) {
      const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);
      if (acc.wallet < bet) {
        return interaction.reply({
          content: `❌ Saldo insuficiente! Você tem **${formatarMoedas(acc.wallet)}** na carteira.`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: bet > 0 ? `Observatório do Zelo • Aposta: ${formatarMoedas(bet)}` : 'Observatório do Zelo • Grátis (+15 moedas se vencer)',
    })
      .setTitle(`${emoji('gamer')} Duelo Estelar • Pedra, Papel ou Tesoura!`)
      .setDescription(
        `${interaction.user}, escolha sua jogada contra o **Zelo** clicando abaixo:`
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`rps:${interaction.user.id}:${bet}:pedra`).setLabel('Pedra').setEmoji('🪨').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`rps:${interaction.user.id}:${bet}:papel`).setLabel('Papel').setEmoji('📄').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(`rps:${interaction.user.id}:${bet}:tesoura`).setLabel('Tesoura').setEmoji('✂️').setStyle(ButtonStyle.Primary)
    );

    return interaction.reply({ embeds: [embed], components: [row] });
  },
};
