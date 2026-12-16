const { Events, ChannelType, PermissionFlagsBits } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');

// Guarda os IDs das salas temporárias criadas em memória para remoção automática ao esvaziar
const tempChannels = new Set();

module.exports = {
  name: Events.VoiceStateUpdate,

  async execute(oldState, newState) {
    const guild = newState.guild || oldState.guild;
    if (!guild) return;

    const settings = guildRepo.getSettings(guild.id);

    // 1. Usuário entrou no canal gatilho ("Criar Call")
    if (
      settings.tempvoice_channel_id &&
      newState.channelId === settings.tempvoice_channel_id &&
      newState.member &&
      !newState.member.user.bot
    ) {
      try {
        const triggerChannel = newState.channel;
        const created = await guild.channels.create({
          name: `🔊 Sala de ${newState.member.displayName}`.slice(0, 90),
          type: ChannelType.GuildVoice,
          parent: triggerChannel?.parentId || null,
          permissionOverwrites: [
            {
              id: newState.member.id,
              allow: [
                PermissionFlagsBits.ManageChannels,
                PermissionFlagsBits.MoveMembers,
                PermissionFlagsBits.Connect,
                PermissionFlagsBits.Speak,
              ],
            },
          ],
        });

        tempChannels.add(created.id);
        await newState.member.voice.setChannel(created).catch(() => null);
      } catch (error) {
        console.error('[VOZ TEMP] Falha ao criar sala temporária:', error.message);
      }
    }

    // 2. Remove a sala temporária automaticamente quando o último membro sair
    if (oldState.channelId && tempChannels.has(oldState.channelId)) {
      const oldChannel = oldState.channel;
      if (oldChannel && oldChannel.members.size === 0) {
        tempChannels.delete(oldChannel.id);
        await oldChannel
          .delete('Sala de voz temporária esvaziada')
          .catch(() => null);
      }
    }
  },
};
