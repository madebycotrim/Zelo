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
      rodapeExtra: 'Será removido automaticamente quando você falar no chat',
    })
      .setTitle('💤 Modo Ausente Ativado')
      .setDescription(
        `${interaction.user}, avisei aqui que você está ausente!\n> **Motivo:** ${reason}`
      );

    return interaction.reply({ embeds: [embed] });
  },
};
