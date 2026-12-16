const { MessageFlags } = require('discord.js');
const profileRepo = require('../../database/repositories/profileRepo');
const missionRepo = require('../../database/repositories/missionRepo');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'profile_rep:',

  async execute(interaction) {
    const targetId = interaction.customId.split(':')[1];
    if (targetId === interaction.user.id) {
      return interaction.reply({
        content: '💙 Opa, dar reputação pra si mesmo não vale! Elogie um amigo!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const res = profileRepo.giveRep(
      interaction.guildId,
      interaction.user.id,
      targetId
    );

    if (!res.ok) {
      const hours = Math.floor(res.remainingMs / 3600000);
      const mins = Math.ceil((res.remainingMs % 3600000) / 60000);
      return interaction.reply({
        content: PERSONA.aguarde(`${hours}h ${mins}m`, 'dar reputação novamente'),
        flags: MessageFlags.Ephemeral,
      });
    }

    missionRepo.markCareDone(interaction.guildId, interaction.user.id);

    await interaction.reply({
      content: `💙 Que legal! ${interaction.user} deu **+1 ponto de reputação** para <@${targetId}>! (Total: **${res.targetProfile.reputation}**)`,
    });
  },
};
