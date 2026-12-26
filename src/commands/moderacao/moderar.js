const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const infractionRepo = require('../../database/repositories/infractionRepo');
const { criarCartao } = require('../../utils/ui');
const { sendCommandMenu } = require('../../utils/commandMenus');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('moderar')
    .setDescription('Abre a ficha de moderação interativa de um membro.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt
        .setName('usuario')
        .setDescription('Membro que você deseja moderar (deixe vazio para escolher no menu).')
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const targetUser = interaction.options.getUser('usuario');
    if (!targetUser) {
      return sendCommandMenu(interaction, client, 'moderar');
    }
    const targetMember = await interaction.guild.members
      .fetch(targetUser.id)
      .catch(() => null);

    const totalInfractions = infractionRepo.countUserInfractions(
      interaction.guildId,
      targetUser.id
    );

    const createdTs = Math.floor(targetUser.createdTimestamp / 1000);
    const joinedTs = targetMember?.joinedTimestamp
      ? Math.floor(targetMember.joinedTimestamp / 1000)
      : null;

    const isMuted = Boolean(targetMember?.isCommunicationDisabled());
    const statusText = !targetMember
      ? '⚪ Fora do servidor'
      : isMuted
        ? `🔇 Silenciado até <t:${Math.floor(targetMember.communicationDisabledUntilTimestamp / 1000)}:R>`
        : '🟢 Situação normal';

    const highestRole =
      targetMember && targetMember.roles.highest.id !== interaction.guildId
        ? `${targetMember.roles.highest}`
        : '`Sem cargo`';

    const embed = criarCartao(client, {
      cor: isMuted ? 'alerta' : 'perigo',
      rodapeExtra: 'Observatório do Zelo • Todas as punições exigem motivo',
    })
      .setAuthor({
        name: `Radar de Moderação • ${targetUser.tag}`,
        iconURL: targetUser.displayAvatarURL({ size: 128 }),
      })
      .setThumbnail(targetUser.displayAvatarURL({ size: 256 }))
      .addFields(
        {
          name: '👤 Identificação',
          value: `> ${targetUser}\n> Código: \`${targetUser.id}\``,
          inline: true,
        },
        {
          name: '📌 Situação & Conduta',
          value: `> ${statusText}\n> Infrações: \`${totalInfractions}\` • Cargo: ${highestRole}`,
          inline: true,
        },
        {
          name: '📅 Datas',
          value: [
            `> **Conta criada:** <t:${createdTs}:d> (<t:${createdTs}:R>)`,
            `> **Entrada:** ${joinedTs ? `<t:${joinedTs}:d> (<t:${joinedTs}:R>)` : '`Não está no servidor`'}`,
          ].join('\n'),
          inline: false,
        }
      );

    const actionsRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`mod_action:warn:${targetUser.id}`)
        .setLabel('Aviso')
        .setEmoji('⚠️')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`mod_action:timeout10m:${targetUser.id}`)
        .setLabel('Silenciar 10m')
        .setEmoji('🔇')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`mod_action:timeout1h:${targetUser.id}`)
        .setLabel('Silenciar 1h')
        .setEmoji('⏳')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`mod_action:kick:${targetUser.id}`)
        .setLabel('Expulsar')
        .setEmoji('👢')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`mod_action:ban:${targetUser.id}`)
        .setLabel('Banir')
        .setEmoji('🔨')
        .setStyle(ButtonStyle.Danger)
    );

    const historyRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`mod_history:${targetUser.id}`)
        .setLabel('Ver Histórico')
        .setEmoji('📜')
        .setStyle(ButtonStyle.Secondary)
    );

    if (isMuted) {
      historyRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`mod_unmute:${targetUser.id}`)
          .setLabel('Remover Silenciamento')
          .setEmoji('🔊')
          .setStyle(ButtonStyle.Success)
      );
    }

    await interaction.reply({
      embeds: [embed],
      components: [actionsRow, historyRow],
      flags: MessageFlags.Ephemeral,
    });
  },
};
