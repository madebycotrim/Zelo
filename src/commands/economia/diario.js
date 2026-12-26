const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const missionRepo = require('../../database/repositories/missionRepo');
const mascotRepo = require('../../database/repositories/mascotRepo');
const PERSONA = require('../../utils/persona');
const { criarCartao, formatarMoedas } = require('../../utils/ui');

function formatDuration(ms) {
  const totalSec = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return `${hours}h ${minutes}m ${seconds}s`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('diario')
    .setDescription('Resgata sua recompensa diária de moedas (com bônus de sequência).')
    .setDMPermission(false),

  async execute(interaction) {
    const result = economyRepo.claimDaily(interaction.guildId, interaction.user.id);

    if (!result.ok) {
      return interaction.reply({
        content: PERSONA.aguarde(
          formatDuration(result.remainingMs),
          'pegar sua recompensa diária novamente'
        ),
        flags: MessageFlags.Ephemeral,
      });
    }

    missionRepo.markEconomyDone(interaction.guildId, interaction.user.id);

    // Bônus coletivo de evolução do Zelo no servidor!
    const mascot = mascotRepo.getMascot(interaction.guildId);
    const bonusPct = mascot.stage.dailyBonusPct || 0;
    let totalReward = result.reward;
    let extraCoins = 0;

    if (bonusPct > 0) {
      extraCoins = Math.round((result.reward * bonusPct) / 100);
      economyRepo.addWallet(interaction.guildId, interaction.user.id, extraCoins);
      totalReward += extraCoins;
    }

    const updatedAcc = economyRepo.getAccount(
      interaction.guildId,
      interaction.user.id
    );

    const bonusLine =
      extraCoins > 0
        ? `\n> ${mascot.stage.title} garantiu **+${extraCoins} moedas extras (+${bonusPct}%)** de bônus coletivo!`
        : '';

    const embed = criarCartao(interaction.client, {
      cor: 'sucesso',
      rodapeExtra: 'Observatório do Zelo • Volte todo dia para aumentar sua sequência!',
    })
      .setAuthor({
        name: `Recompensa Estelar Diária • ${interaction.user.username}`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `✨ Oba! Separei **${formatarMoedas(totalReward)}** do Cofre do Observatório pra você hoje — já estão brilhando na sua bolsa!${bonusLine}`,
          '',
          '> 💡 **Próximos passos:** faça `/missoes` (+400 moedas) ou confira prêmios na `/loja`!',
        ].join('\n')
      )
      .addFields(
        { name: '🔥 Sequência', value: `\`${result.streak} dia(s)\``, inline: true },
        { name: '👝 Bolsa', value: `\`${formatarMoedas(updatedAcc.wallet)}\``, inline: true }
      );

    await interaction.reply({ embeds: [embed] });
  },
};
