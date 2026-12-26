const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const { activeChests } = require('../../commands/economia/bau');
const economyRepo = require('../../database/repositories/economyRepo');

module.exports = {
  customId: 'chest_claim',

  async execute(interaction) {
    const chest = activeChests.get(interaction.message.id);
    if (!chest) {
      return interaction.reply({
        content: '💙 Ops! Esse baú já foi esvaziado ou expirou.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (chest.claimedBy.has(interaction.user.id)) {
      return interaction.reply({
        content: '💙 Ei, você já pegou sua parte desse baú! Deixa pros outros também!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (chest.claimedBy.size >= chest.maxWinners) {
      activeChests.delete(interaction.message.id);
      return interaction.reply({
        content: '💙 Chegou por um triz... o baú acabou de esvaziar!',
        flags: MessageFlags.Ephemeral,
      });
    }

    chest.claimedBy.add(interaction.user.id);
    economyRepo.addWallet(
      interaction.guildId,
      interaction.user.id,
      chest.prizePerUser
    );

    const remaining = chest.maxWinners - chest.claimedBy.size;
    const finished = remaining <= 0;
    if (finished) {
      activeChests.delete(interaction.message.id);
    }

    const winnersList = [...chest.claimedBy].map((id) => `<@${id}>`).join(', ');
    const updatedEmbed = EmbedBuilder.from(interaction.message.embeds[0])
      .setColor(finished ? 0x2b2d31 : 0xf59e0b)
      .setDescription(
        finished
          ? `🌠 **Baú Estelar esvaziado!**\n\n🪙 **Prêmio por viajante:** \`${chest.prizePerUser.toLocaleString('pt-BR')} moedas\`\n🏆 **Quem garantiu:** ${winnersList}`
          : [
              `✨ <@${chest.hostId}> soltou um Baú Estelar cheio de moedas no Observatório!`,
              '',
              `🪙 **Prêmio por viajante:** \`${chest.prizePerUser.toLocaleString('pt-BR')} moedas\``,
              `🏃 **Vagas restantes:** \`${remaining}/${chest.maxWinners}\``,
              `🏆 **Já pegaram:** ${winnersList}`,
            ].join('\n')
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('chest_claim')
        .setLabel(
          finished ? 'Baú Esvaziado' : `Abrir Baú (${remaining} vagas)`
        )
        .setEmoji('🎁')
        .setStyle(finished ? ButtonStyle.Secondary : ButtonStyle.Success)
        .setDisabled(finished)
    );

    await interaction.message
      .edit({ embeds: [updatedEmbed], components: [row] })
      .catch(() => null);

    await interaction.reply({
      content: `🎉 Rápido no gatilho! Você abriu o baú do Zelo e pegou **+${chest.prizePerUser.toLocaleString('pt-BR')} moedas**!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
