const { EmbedBuilder, MessageFlags } = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const ticketRepo = require('../../database/repositories/ticketRepo');
const { isStaff } = require('../../utils/permissions');
const PERSONA = require('../../utils/persona');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  customId: 'ticket_claim',

  async execute(interaction) {
    const settings = guildRepo.getSettings(interaction.guildId);
    if (!isStaff(interaction.member, settings)) {
      return interaction.reply({
        content: PERSONA.apenasEquipe('assumir chamados de atendimento'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const ticket = ticketRepo.getTicketByChannel(interaction.channelId);
    if (!ticket || ticket.status !== 'OPEN') {
      return interaction.reply({
        content: '❌ Este canal não corresponde a um chamado ativo.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (ticket.claimed_by) {
      return interaction.reply({
        content: `⚠️ Este chamado já foi assumido por <@${ticket.claimed_by}>.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    ticketRepo.claimTicket(interaction.channelId, interaction.user.id);

    const embed = criarCartao(interaction.client, { cor: 'sucesso' })
      .setDescription(
        `🙋 Ótima notícia! ${interaction.user} assumiu o chamado **#${ticket.id}** e vai cuidar de tudo agora!`
      );

    await interaction.reply({ embeds: [embed] });
  },
};
