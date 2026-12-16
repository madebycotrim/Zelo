const {
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const ticketRepo = require('../../database/repositories/ticketRepo');
const { sendLog } = require('../../utils/logger');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  customId: 'ticket_open',

  async execute(interaction) {
    const settings = guildRepo.getSettings(interaction.guildId);

    // Verifica se o usuário já tem um ticket aberto no servidor
    const existingTicket = ticketRepo.getOpenTicketByUser(
      interaction.guildId,
      interaction.user.id
    );

    if (existingTicket) {
      const existingChannel = await interaction.guild.channels
        .fetch(existingTicket.channel_id)
        .catch(() => null);

      if (existingChannel) {
        return interaction.reply({
          content: `⚠️ Você já possui um chamado aberto em ${existingChannel}.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      // Canal foi apagado manualmente; fecha o registro antigo
      ticketRepo.closeTicket(existingTicket.channel_id);
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const safeUsername = interaction.user.username
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 14) || 'usuario';

    const permissionOverwrites = [
      {
        id: interaction.guild.roles.everyone.id,
        deny: [PermissionFlagsBits.ViewChannel],
      },
      {
        id: interaction.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
        ],
      },
      {
        id: interaction.client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      },
    ];

    if (settings.staff_role_id) {
      permissionOverwrites.push({
        id: settings.staff_role_id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AttachFiles,
        ],
      });
    }

    const channel = await interaction.guild.channels.create({
      name: `chamado-${safeUsername}`,
      type: ChannelType.GuildText,
      parent: settings.ticket_category_id || null,
      topic: `Chamado de ${interaction.user.tag} (${interaction.user.id})`,
      permissionOverwrites,
    });

    const ticket = ticketRepo.createTicket(
      interaction.guildId,
      channel.id,
      interaction.user.id
    );

    const welcomeEmbed = criarCartao(interaction.client, {
      cor: 'principal',
      rodapeExtra: `Chamado #${ticket.id}`,
    })
      .setAuthor({
        name: `Atendimento #${ticket.id} • ${interaction.user.username}`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `Oba, ${interaction.user}! Preparei esta sala privada pra você falar com a equipe.`,
          '',
          '> Conte direitinho o que precisa abaixo.',
          settings.staff_role_id
            ? `> Nossa equipe (<@&${settings.staff_role_id}>) já foi avisada e chega já!`
            : '> Nossa equipe vai te responder assim que possível!',
        ].join('\n')
      );

    const controlsRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('ticket_claim')
        .setLabel('Assumir Chamado')
        .setEmoji('🙋')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('ticket_close')
        .setLabel('Fechar Chamado')
        .setEmoji('🔒')
        .setStyle(ButtonStyle.Danger)
    );

    const files = anexarTemaZelo(welcomeEmbed, 'atendente');

    await channel.send({
      content: settings.staff_role_id
        ? `${interaction.user} | <@&${settings.staff_role_id}>`
        : `${interaction.user}`,
      embeds: [welcomeEmbed],
      components: [controlsRow],
      files,
    });

    await interaction.editReply({
      content: `✅ Seu chamado foi criado com sucesso: ${channel}`,
    });

    const logEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle(`📩 Chamado #${ticket.id} Aberto`)
      .addFields(
        { name: 'Autor', value: `${interaction.user} (\`${interaction.user.id}\`)`, inline: true },
        { name: 'Canal', value: `${channel} (\`${channel.id}\`)`, inline: true }
      )
      .setTimestamp();

    await sendLog(interaction.guild, logEmbed);
  },
};
