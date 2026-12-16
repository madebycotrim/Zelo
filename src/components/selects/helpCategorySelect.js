const { buildHelpPayload } = require('../../commands/utilidades/ajuda');

module.exports = {
  customId: 'help_category_select',

  async execute(interaction, client) {
    const selectedCategory = interaction.values[0];
    const payload = buildHelpPayload(client, interaction.guild, selectedCategory);
    await interaction.update(payload);
  },
};
