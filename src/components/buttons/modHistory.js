const {
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const infractionRepo = require('../../database/repositories/infractionRepo');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'mod_history:',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({
        content: PERSONA.semPermissao('Moderar Membros'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const targetUserId = interaction.customId.split(':')[1];
    const infractions = infractionRepo.getUserInfractions(
      interaction.guildId,
      targetUserId,
      10
    );

    if (infractions.length === 0) {
      return interaction.reply({
        content: `💙 Ficha limpinha! <@${targetUserId}> é exemplar e não tem nenhuma infração por aqui.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const lines = infractions.map((inf) => {
      const duracao = inf.duration ? ` (${inf.duration})` : '';
      const tipo = PERSONA.traduzirTipoInfracao(inf.type);
      return `**#${inf.id} • ${tipo}${duracao}** — <t:${inf.created_at}:d>\n• **Moderador:** <@${inf.moderator_id}>\n• **Motivo:** ${inf.reason}`;
    });

    const embed = new EmbedBuilder()
      .setColor(0xfee75c)
      .setTitle('📜 Histórico de Infrações (Últimas 10)')
      .setDescription(lines.join('\n\n').slice(0, 4000))
      .setFooter({ text: `Usuário ID: ${targetUserId}` })
      .setTimestamp();

    await interaction.reply({
      embeds: [embed],
      flags: MessageFlags.Ephemeral,
    });
  },
};
