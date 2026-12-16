const { MessageFlags } = require('discord.js');
const { buildShopView } = require('../../commands/economia/loja');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'zelo_shop_tab:',

  async execute(interaction, client) {
    const [, tab, ownerId] = interaction.customId.split(':');
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('loja'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const view = buildShopView(client, interaction.guild, interaction.user, tab);
    await interaction.update(view);
  },
};
