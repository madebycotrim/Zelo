const {
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { buildControlPanel } = require('../../utils/panelBuilder');
const PERSONA = require('../../utils/persona');

module.exports = {
  customId: 'painel_autosetup',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: PERSONA.apenasAdmin('executar a configuração automática'),
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferUpdate();

    const guild = interaction.guild;
    const settings = guildRepo.getSettings(guild.id);
    const patch = {};
    const createdNames = [];

    // 1. Canal de Registros (privado para Administradores e Cargo da Equipe)
    if (!settings.log_channel_id || !guild.channels.cache.has(settings.log_channel_id)) {
      const overwrites = [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: interaction.client.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.EmbedLinks,
            PermissionFlagsBits.AttachFiles,
          ],
        },
      ];
      if (settings.staff_role_id) {
        overwrites.push({
          id: settings.staff_role_id,
          allow: [PermissionFlagsBits.ViewChannel],
        });
      }

      const logCh = await guild.channels
        .create({
          name: '📋-registros-zelo',
          type: ChannelType.GuildText,
          topic: 'Canal privado de auditoria e alertas de segurança do Zelo.',
          permissionOverwrites: overwrites,
        })
        .catch(() => null);

      if (logCh) {
        patch.log_channel_id = logCh.id;
        createdNames.push(`${logCh}`);
      }
    }

    // 2. Canal de Boas-vindas
    if (
      !settings.welcome_channel_id ||
      !guild.channels.cache.has(settings.welcome_channel_id)
    ) {
      const welcomeCh = await guild.channels
        .create({
          name: '👋-boas-vindas',
          type: ChannelType.GuildText,
          topic: 'Boas-vindas e aniversários celebrados pelo Zelo!',
        })
        .catch(() => null);

      if (welcomeCh) {
        patch.welcome_channel_id = welcomeCh.id;
        createdNames.push(`${welcomeCh}`);
      }
    }

    // 3. Canal de Sugestões
    if (
      !settings.suggestion_channel_id ||
      !guild.channels.cache.has(settings.suggestion_channel_id)
    ) {
      const sugCh = await guild.channels
        .create({
          name: '💡-sugestoes',
          type: ChannelType.GuildText,
          topic: 'Use /sugerir para enviar ideias para a comunidade votar!',
        })
        .catch(() => null);

      if (sugCh) {
        patch.suggestion_channel_id = sugCh.id;
        createdNames.push(`${sugCh}`);
      }
    }

    // 4. Categoria de Chamados
    if (
      !settings.ticket_category_id ||
      !guild.channels.cache.has(settings.ticket_category_id)
    ) {
      const cat = await guild.channels
        .create({
          name: '🎫 Atendimento',
          type: ChannelType.GuildCategory,
        })
        .catch(() => null);

      if (cat) {
        patch.ticket_category_id = cat.id;
        createdNames.push(`**${cat.name}**`);
      }
    }

    const updated = guildRepo.updateSettings(guild.id, patch);
    const panel = buildControlPanel(guild, updated, 'sistemas');

    await interaction.editReply(panel);

    await interaction.followUp({
      content:
        createdNames.length > 0
          ? `✨ **Casa montada pelo Zelo!** Criei e conectei automaticamente:\n> ${createdNames.join(' • ')}`
          : '💙 Tudo já estava criado e conectado! Nenhum canal duplicado foi necessário.',
      flags: MessageFlags.Ephemeral,
    });
  },
};
