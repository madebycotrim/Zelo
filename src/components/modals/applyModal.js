const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  prefix: 'apply_modal:',

  async execute(interaction, client) {
    const settings = guildRepo.getSettings(interaction.guildId);
    const reviewChannel = settings.application_review_channel_id
      ? await interaction.guild.channels.fetch(settings.application_review_channel_id).catch(() => null)
      : null;

    if (!reviewChannel || !reviewChannel.isTextBased()) {
      return interaction.reply({
        content: '⚠️ O canal de análise de candidaturas não foi encontrado. Avise um administrador.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const idadeDisp = interaction.fields.getTextInputValue('app_idade_disp').trim();
    const experiencia = interaction.fields.getTextInputValue('app_experiencia').trim();
    const motivo = interaction.fields.getTextInputValue('app_motivo').trim();

    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: `ID do Candidato: ${interaction.user.id}`,
    })
      .setAuthor({
        name: `Nova Candidatura • ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .addFields(
        { name: '👤 Candidato', value: `${interaction.user} (\`${interaction.user.id}\`)`, inline: true },
        { name: '🕒 Idade e Disponibilidade', value: idadeDisp, inline: true },
        { name: '🛡️ Experiência', value: experiencia, inline: false },
        { name: '✨ Motivação', value: motivo, inline: false }
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`apply_review:approve:${interaction.user.id}`)
        .setLabel('Aprovar')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`apply_review:reject:${interaction.user.id}`)
        .setLabel('Recusar')
        .setEmoji('❌')
        .setStyle(ButtonStyle.Danger)
    );

    await reviewChannel.send({ embeds: [embed], components: [row] });

    await interaction.reply({
      content: '✅ Sua ficha foi enviada para a equipe! Você receberá uma mensagem privada assim que for analisada.',
      flags: MessageFlags.Ephemeral,
    });
  },
};
