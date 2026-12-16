const { MessageFlags } = require('discord.js');

module.exports = {
  prefix: 'verify_member:',

  async execute(interaction) {
    const roleId = interaction.customId.split(':')[1];
    const role = interaction.guild.roles.cache.get(roleId);

    if (!role) {
      return interaction.reply({
        content: '🌩️ Opa! O cargo de verificação configurado sumiu do servidor. Avise a equipe!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (interaction.member.roles.cache.has(roleId)) {
      return interaction.reply({
        content: '💙 Relaxa, você já passou pela minha verificação e já é de casa!',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.member.roles.add(role, 'Verificação por botão (Zelo)');

    await interaction.reply({
      content: `💙 Oba! Verificação feita — entreguei o cargo ${role} e abri as portas do servidor pra você!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
