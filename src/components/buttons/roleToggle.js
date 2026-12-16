const { MessageFlags } = require('discord.js');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'role_toggle:',

  async execute(interaction) {
    const roleId = interaction.customId.split(':')[1];
    const role = interaction.guild.roles.cache.get(roleId);

    if (!role) {
      return interaction.reply({
        content: '❌ Esse cargo não existe mais no servidor.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const botMember = interaction.guild.members.me;
    if (botMember && role.position >= botMember.roles.highest.position) {
      return interaction.reply({
        content: PERSONA.hierarquiaBot(`o cargo **${role.name}**`),
        flags: MessageFlags.Ephemeral,
      });
    }

    const member = interaction.member;
    if (member.roles.cache.has(roleId)) {
      await member.roles.remove(role, 'Painel de cargos');
      return interaction.reply({
        content: `💙 Prontinho! Retirei o cargo ${role} do seu perfil.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    await member.roles.add(role, 'Painel de cargos');
    return interaction.reply({
      content: `💙 Feito! Entreguei o cargo ${role} pra você.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
