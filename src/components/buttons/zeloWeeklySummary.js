const { buildWeeklySummaryPayload } = require('../../utils/weeklyManager');

module.exports = {
  customId: 'zelo_weekly_summary',

  async execute(interaction, client) {
    const payload = buildWeeklySummaryPayload(client, interaction.guild);
    await interaction.reply(payload);
  },
};
