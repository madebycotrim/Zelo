const { Events } = require('discord.js');
const { AuditLogEvent, trackDestructiveAction } = require('../utils/antiNuke');

module.exports = {
  name: Events.GuildBanAdd,

  async execute(ban) {
    if (!ban.guild) return;
    await trackDestructiveAction(
      ban.guild,
      AuditLogEvent.MemberBanAdd,
      'banimentos em massa'
    );
  },
};
