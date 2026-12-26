const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const suggestionRepo = require('../../database/repositories/suggestionRepo');
const { criarCartao } = require('../../utils/ui');
const { sendCommandMenu } = require('../../utils/commandMenus');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('sugerir')
    .setDescription('Envia uma sugestão para votação da comunidade.')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('sugestao')
        .setDescription('Descreva sua ideia (ou deixe vazio para abrir o menu).')
        .setRequired(false)
        .setMinLength(5)
        .setMaxLength(1500)
    ),

  async execute(interaction, client) {
    const content = interaction.options.getString('sugestao');
    if (!content) {
      return sendCommandMenu(interaction, client, 'sugerir');
    }
    const settings = guildRepo.getSettings(interaction.guildId);

    if (!settings.suggestion_channel_id) {
      return interaction.reply({
        content:
          '❌ O canal de sugestões ainda não foi configurado. Peça a um administrador para configurar no `/painel`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const channel = await interaction.guild.channels
      .fetch(settings.suggestion_channel_id)
      .catch(() => null);

    if (!channel || !channel.isTextBased()) {
      return interaction.reply({
        content:
          '❌ O canal de sugestões configurado não foi encontrado. Verifique no `/painel`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = criarCartao(interaction.client, {
      cor: 'principal',
      rodapeExtra: 'Observatório do Zelo • Vote nos botões abaixo (1 voto por viajante)',
    })
      .setAuthor({
        name: `Ideia para a Constelação • ${interaction.user.username}`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(`> ${content}`)
      .addFields(
        { name: '📊 Situação', value: '🟡 Em votação', inline: true },
        { name: '👍 Aprovações', value: '`0`', inline: true },
        { name: '👎 Reprovações', value: '`0`', inline: true }
      );

    const voteRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('sugestao_vote:up')
        .setLabel('Aprovar (0)')
        .setEmoji('👍')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('sugestao_vote:down')
        .setLabel('Reprovar (0)')
        .setEmoji('👎')
        .setStyle(ButtonStyle.Danger)
    );

    const staffRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('sugestao_status:accepted')
        .setLabel('Aceitar (Equipe)')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('sugestao_status:rejected')
        .setLabel('Recusar (Equipe)')
        .setEmoji('❌')
        .setStyle(ButtonStyle.Secondary)
    );

    const sent = await channel.send({
      embeds: [embed],
      components: [voteRow, staffRow],
    });

    suggestionRepo.createSuggestion({
      messageId: sent.id,
      guildId: interaction.guildId,
      channelId: channel.id,
      authorId: interaction.user.id,
      content,
    });

    await interaction.reply({
      content: `💡 Boa ideia! Já levei sua sugestão lá para ${channel} para a galera votar!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
