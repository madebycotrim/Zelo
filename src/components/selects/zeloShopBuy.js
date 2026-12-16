const { MessageFlags } = require('discord.js');
const zeloShopRepo = require('../../database/repositories/zeloShopRepo');
const { buildShopView } = require('../../commands/economia/loja');
const PERSONA = require('../../utils/persona');
const { formatarMoedas } = require('../../utils/ui');

module.exports = {
  prefix: 'zelo_shop_buy:',

  async execute(interaction, client) {
    const ownerId = interaction.customId.split(':')[1];
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('loja'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const itemKey = interaction.values[0];
    const res = zeloShopRepo.buyNativeItem(
      interaction.guildId,
      interaction.user.id,
      itemKey
    );

    if (!res.ok) {
      return interaction.reply({
        content: `💙 ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Atualiza a vitrine com o novo saldo
    const updatedView = buildShopView(
      client,
      interaction.guild,
      interaction.user,
      'zelo'
    );
    await interaction.message.edit(updatedView).catch(() => null);

    await interaction.reply({
      content: `🎉 Boa! Você comprou ${res.item.emoji} **${res.item.name}** por **${formatarMoedas(res.item.price)}**!\n🎒 Clique na aba **Minha Mochila** para equipar ou usar agora mesmo!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
