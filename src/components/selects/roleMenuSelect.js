const { MessageFlags } = require('discord.js');

module.exports = {
  customId: 'role_menu_select',

  async execute(interaction) {
    const selectedIds = interaction.values;
    const member = interaction.member;
    const botMember = interaction.guild.members.me;

    const added = [];
    const removed = [];
    const failed = [];

    for (const roleId of selectedIds) {
      const role = interaction.guild.roles.cache.get(roleId);
      if (!role) {
        failed.push(`ID \`${roleId}\` (não encontrado)`);
        continue;
      }

      if (botMember && role.position >= botMember.roles.highest.position) {
        failed.push(`${role.name} (acima do cargo do bot)`);
        continue;
      }

      if (member.roles.cache.has(roleId)) {
        await member.roles.remove(role, 'Painel de cargos (menu)');
        removed.push(`${role}`);
      } else {
        await member.roles.add(role, 'Painel de cargos (menu)');
        added.push(`${role}`);
      }
    }

    const lines = [];
    if (added.length > 0) lines.push(`➕ **Adicionados:** ${added.join(', ')}`);
    if (removed.length > 0) lines.push(`➖ **Removidos:** ${removed.join(', ')}`);
    if (failed.length > 0) lines.push(`⚠️ **Falha:** ${failed.join(', ')}`);

    await interaction.reply({
      content: lines.join('\n') || 'Nenhuma alteração realizada.',
      flags: MessageFlags.Ephemeral,
    });
  },
};
