const { MessageFlags } = require('discord.js');
const profileRepo = require('../../database/repositories/profileRepo');

module.exports = {
  prefix: 'profile_bio_modal:',

  async execute(interaction) {
    const bio = interaction.fields.getTextInputValue('bio_texto').trim();
    profileRepo.setBio(interaction.guildId, interaction.user.id, bio);

    await interaction.reply({
      content: `💙 Prontinho! Sua nova biografia ficou show:\n> ${bio}\n*(Use \`/perfil\` novamente para ver o cartão atualizado!)*`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
