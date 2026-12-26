const { SlashCommandBuilder } = require('discord.js');
const socialRepo = require('../../database/repositories/socialRepo');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Ativa seu modo ausente: o Zelo avisa quem te marcar até você voltar!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('motivo')
        .setDescription('Motivo da ausência (opcional).')
        .setMaxLength(150)
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const reason =
      interaction.options.getString('motivo')?.trim() || 'Volto já!';

    socialRepo.setAfk(interaction.guildId, interaction.user.id, reason);

    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: 'Desativado automaticamente assim que você enviar uma nova mensagem',
    })
      .setAuthor({
        name: `${interaction.user.username} entrou em modo ausente`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setTitle('🌙 Modo Ausente Ativado')
      .setDescription(
        [
          `${interaction.user}, anotei no radar do Observatório que você saiu rapidinho!`,
          `> 📝 **Motivo:** ${reason}`,
          '',
          'Sempre que alguém te mencionar, eu aviso que você está ausente.',
        ].join('\n')
      );

    return interaction.reply({ embeds: [embed] });
  },
};
