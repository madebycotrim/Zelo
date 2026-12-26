const { PermissionFlagsBits, EmbedBuilder, MessageFlags } = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');

module.exports = {
  prefix: 'apply_review:',

  async execute(interaction) {
    if (
      !interaction.memberPermissions?.has(PermissionFlagsBits.ManageRoles) &&
      !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
    ) {
      return interaction.reply({
        content: '🔒 Apenas membros da equipe com permissão de gerenciar cargos podem avaliar candidaturas.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const [, decision, candidateId] = interaction.customId.split(':');
    const approved = decision === 'approve';
    const settings = guildRepo.getSettings(interaction.guildId);

    const member = await interaction.guild.members.fetch(candidateId).catch(() => null);
    let roleGrantedText = '';

    if (approved && member && settings.application_role_id) {
      const added = await member.roles
        .add(settings.application_role_id, `Candidatura aprovada por ${interaction.user.tag}`)
        .then(() => true)
        .catch(() => false);
      roleGrantedText = added
        ? `\n🎖️ Cargo <@&${settings.application_role_id}> entregue automaticamente.`
        : '\n⚠️ Não consegui entregar o cargo automaticamente (verifique a hierarquia do Zelo).';
    }

    if (member) {
      await member
        .send(
          approved
            ? `🎉 Parabéns! Sua candidatura em **${interaction.guild.name}** foi **APROVADA** pela equipe! Bem-vindo(a) ao time!`
            : `💙 Obrigado por se candidatar em **${interaction.guild.name}**. Desta vez sua ficha não foi aprovada, mas você poderá tentar novamente no futuro!`
        )
        .catch(() => null);
    }

    const oldEmbed = interaction.message.embeds[0];
    const updated = oldEmbed ? EmbedBuilder.from(oldEmbed) : new EmbedBuilder();
    updated
      .setColor(approved ? 0x38d9a9 : 0xf87171)
      .addFields({
        name: approved ? '✅ Aprovado' : '❌ Recusado',
        value: `Decidido por ${interaction.user}${roleGrantedText}`,
        inline: false,
      });

    await interaction.update({ embeds: [updated], components: [] });
  },
};
