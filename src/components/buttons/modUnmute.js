const {
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'mod_unmute:',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({
        content: PERSONA.semPermissao('Moderar Membros'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const targetId = interaction.customId.split(':')[1];
    const member = await interaction.guild.members
      .fetch(targetId)
      .catch(() => null);

    if (!member) {
      return interaction.reply({
        content: '💙 Esse usuário não está mais no servidor.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!member.isCommunicationDisabled()) {
      return interaction.reply({
        content: '💙 Esse membro já não está mais silenciado!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!member.moderatable) {
      return interaction.reply({
        content: PERSONA.hierarquiaBot('este membro'),
        flags: MessageFlags.Ephemeral,
      });
    }

    await member.timeout(null, `Silenciamento removido por ${interaction.user.tag}`);

    const logEmbed = new EmbedBuilder()
      .setColor(PERSONA.cores.sucesso)
      .setTitle('🔊 Silenciamento Removido')
      .addFields(
        { name: 'Usuário', value: `${member.user} (\`${member.id}\`)`, inline: true },
        { name: 'Moderador', value: `${interaction.user}`, inline: true }
      )
      .setFooter({ text: PERSONA.rodape })
      .setTimestamp();

    await sendLog(interaction.guild, logEmbed);

    await interaction.reply({
      content: `🔊 Prontinho! Removi o silenciamento de ${member.user} — já pode voltar a conversar!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
