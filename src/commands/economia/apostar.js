const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const missionRepo = require('../../database/repositories/missionRepo');
const zeloShopRepo = require('../../database/repositories/zeloShopRepo');
const { sendCommandMenu } = require('../../utils/commandMenus');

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
        content: `❌ Você não tem **${amount.toLocaleString('pt-BR')} moedas** na carteira (saldo atual: **${acc.wallet.toLocaleString('pt-BR')}**).`,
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
      ? '\n🍀 *Seu Amuleto da Sorte brilhou nesta rodada (65% de chance)!*'
      : '';

    const embed = new EmbedBuilder()
      .setColor(won ? 0x2ecc71 : 0xe74c3c)
      .setTitle(won ? '🎰 Uhuuu! Você Ganhou!' : '🎰 Eita... Não foi dessa vez!')
      .setDescription(
        (won
          ? `A sorte brilhou pra você! Ganhou **+${amount.toLocaleString('pt-BR')} moedas** — até eu comemorei aqui!`
          : `Poxa, escapou por pouco... Você perdeu **-${amount.toLocaleString('pt-BR')} moedas**.`) +
          luckNote
      )
      .addFields({
        name: '💵 Carteira Atual',
        value: `\`${updated.wallet.toLocaleString('pt-BR')} moedas\``,
        inline: true,
      })
      .setFooter({ text: '💙 Zelo • Jogue com responsabilidade!' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};
