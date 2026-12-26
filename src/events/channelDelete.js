const { Events } = require('discord.js');
const { AuditLogEvent, trackDestructiveAction } = require('../utils/antiNuke');

module.exports = {
  name: Events.ChannelDelete,

  async execute(channel) {
    if (!channel.guild) return;
    await trackDestructiveAction(
      channel.guild,
      AuditLogEvent.ChannelDelete,
      'exclusão de canais'
    );
  },
};
