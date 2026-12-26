const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const missionRepo = require('../../database/repositories/missionRepo');
const zeloShopRepo = require('../../database/repositories/zeloShopRepo');
const { sendCommandMenu } = require('../../utils/commandMenus');
const { criarCartao, criarAviso, formatarMoedas, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('apostar')
    .setDescription('Aposta moedas da sua carteira na roleta da sorte (50% de dobrar).')
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt
        .setName('quantia')
        .setDescription('Quantidade de moedas para apostar (deixe vazio para abrir o menu).')
        .setRequired(false)
        .setMinValue(10)
    ),

  async execute(interaction, client) {
    const amount = interaction.options.getInteger('quantia');
    if (!amount) {
      return sendCommandMenu(interaction, client, 'apostar');
    }
    const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);

    if (acc.wallet < amount) {
      return interaction.reply({
        embeds: [
          criarAviso(
            client,
            'Saldo insuficiente na carteira',
            `Você tentou apostar **${formatarMoedas(amount)}**, mas tem **${formatarMoedas(acc.wallet)}** na carteira.`,
            { dica: 'Use /diario, /missoes ou saque do cofre com /banco sacar!' }
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    missionRepo.markEconomyDone(interaction.guildId, interaction.user.id);

    const usedLuck = zeloShopRepo.consumeLuckCharge(
      interaction.guildId,
      interaction.user.id
    );
    const winChance = usedLuck ? 0.65 : 0.48;
    const won = Math.random() < winChance;
    const updated = economyRepo.addWallet(
      interaction.guildId,
      interaction.user.id,
      won ? amount : -amount
    );

    const luckNote = usedLuck
      ? '\n> 🍀 *Seu Amuleto da Estrela-Guia brilhou nesta rodada (65% de chance)!*'
      : '';

    const embed = criarCartao(client, {
      cor: won ? 'sucesso' : 'perigo',
      rodapeExtra: 'Use /apostar ou /bet sem valor para escolher por botões • Jogue com moderação!',
    })
      .setAuthor({
        name: `Roleta Estelar • ${interaction.user.username}`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setTitle(won ? '🌠 Uhuuu! As Estrelas Brilharam!' : '💫 Eita... Não foi dessa vez!')
      .setDescription(
        (won
          ? `A sorte estelar brilhou pra você! Ganhou **+${formatarMoedas(amount)}** — até eu comemorei no Observatório!`
          : `Poxa, escapou por um cometa... Você perdeu **-${formatarMoedas(amount)}**.`) +
          luckNote
      )
      .addFields(
        { name: '🎲 Aposta', value: `\`${formatarMoedas(amount)}\``, inline: true },
        { name: '👝 Carteira Atual', value: `\`${formatarMoedas(updated.wallet)}\``, inline: true }
      );

    const files = anexarTemaZelo(embed, 'loja');
    await interaction.reply({ embeds: [embed], files });
  },
};
