const { CATEGORY_ORDER, buildHelpPayload } = require('../../commands/utilidades/ajuda');

module.exports = {
  prefix: 'help_nav:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const action = parts[1];
    const currentView = parts[2] || 'home';

    let nextView = 'home';

    if (action === 'home') {
      nextView = 'home';
    } else if (action === 'reactions') {
      nextView = 'reactions';
    } else if (action === 'next' || action === 'prev') {
      const idx = CATEGORY_ORDER.indexOf(currentView);
      if (idx === -1) {
        nextView = action === 'next' ? CATEGORY_ORDER[0] : CATEGORY_ORDER[CATEGORY_ORDER.length - 1];
      } else {
        const delta = action === 'next' ? 1 : -1;
        const nextIdx = (idx + delta + CATEGORY_ORDER.length) % CATEGORY_ORDER.length;
        nextView = CATEGORY_ORDER[nextIdx];
      }
    }

    const payload = buildHelpPayload(client, interaction.guild, nextView);
    await interaction.update(payload);
  },
};
