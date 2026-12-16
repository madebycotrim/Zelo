const { MessageFlags } = require('discord.js');
const giveawayRepo = require('../../database/repositories/giveawayRepo');
const {
  buildGiveawayEmbed,
  buildGiveawayRow,
} = require('../../utils/giveawayManager');

module.exports = {
  customId: 'giveaway_join',

  async execute(interaction) {
    const giveaway = giveawayRepo.getGiveawayByMessageId(interaction.message.id);
    if (!giveaway) {
      return interaction.reply({
        content: '❌ Este sorteio não foi encontrado no banco de dados.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (giveaway.ended || giveaway.ends_at <= Date.now()) {
      return interaction.reply({
        content: '⏰ Este sorteio já foi encerrado.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const { joined, count } = giveawayRepo.toggleEntry(
      giveaway.id,
      interaction.user.id
    );

    const updatedEmbed = buildGiveawayEmbed(giveaway, count);
    const updatedRow = buildGiveawayRow(count, false);

    await interaction.message
      .edit({ embeds: [updatedEmbed], components: [updatedRow] })
      .catch(() => null);

    await interaction.reply({
      content: joined
        ? `💙 Boa! Coloquei seu nome na urna do sorteio **${giveaway.prize}**. Estou na torcida por você!`
        : `👋 Tranquilo! Retirei sua participação do sorteio **${giveaway.prize}**.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
