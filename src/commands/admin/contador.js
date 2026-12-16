const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('contador')
    .setDescription('Cria ou desativa o canal contador automático de membros no topo do servidor.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('ativar')
        .setDescription('Cria um canal de voz trancado exibindo o total de membros ao vivo.')
    )
    .addSubcommand((sub) =>
      sub
        .setName('desativar')
        .setDescription('Remove o canal contador automático de membros.')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    const settings = guildRepo.getSettings(guild.id);

    if (sub === 'ativar') {
      if (
        settings.member_counter_channel_id &&
        guild.channels.cache.has(settings.member_counter_channel_id)
      ) {
        return interaction.reply({
          content: `💙 O contador de membros já está ativo em <#${settings.member_counter_channel_id}>!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const channel = await guild.channels.create({
        name: `👥 Membros: ${guild.memberCount}`,
        type: ChannelType.GuildVoice,
        position: 0,
        permissionOverwrites: [
          {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.Connect],
            allow: [PermissionFlagsBits.ViewChannel],
          },
        ],
      });

      guildRepo.updateSettings(guild.id, {
        member_counter_channel_id: channel.id,
      });

      return interaction.reply({
        content: `📊 Prontinho! Criei o contador automático ${channel} no topo do servidor — eu atualizo o número sempre que alguém entrar ou sair!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (settings.member_counter_channel_id) {
      const ch = guild.channels.cache.get(settings.member_counter_channel_id);
      if (ch) {
        await ch.delete('Contador de membros desativado').catch(() => null);
      }
      guildRepo.updateSettings(guild.id, { member_counter_channel_id: null });
    }

    return interaction.reply({
      content: '✅ Contador automático de membros desativado e removido.',
      flags: MessageFlags.Ephemeral,
    });
  },
};
