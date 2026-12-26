const { Events } = require('discord.js');
const { AuditLogEvent, trackDestructiveAction } = require('../utils/antiNuke');

module.exports = {
  name: Events.GuildRoleDelete,

  async execute(role) {
    if (!role.guild) return;
    await trackDestructiveAction(
      role.guild,
      AuditLogEvent.RoleDelete,
      'exclusão de cargos'
    );
  },
};
