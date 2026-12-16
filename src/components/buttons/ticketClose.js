const {
  EmbedBuilder,
  AttachmentBuilder,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const ticketRepo = require('../../database/repositories/ticketRepo');
const { isStaff } = require('../../utils/permissions');
const { sendLog } = require('../../utils/logger');
const PERSONA = require('../../utils/persona');

/**
 * Coleta até 200 mensagens do canal em ordem cronológica e gera um arquivo .txt de transcrição.
 * @param {import('discord.js').TextChannel} channel
 * @param {object} ticket
 */
async function generateTranscriptBuffer(channel, ticket) {
  const allMessages = [];
  let lastId;

  // Busca em lotes de 100 (até 200 mensagens para evitar uso excessivo de memória)
  for (let i = 0; i < 2; i += 1) {
    const batch = await channel.messages
      .fetch({ limit: 100, ...(lastId ? { before: lastId } : {}) })
      .catch(() => null);

    if (!batch || batch.size === 0) break;
    allMessages.push(...batch.values());
    lastId = batch.last().id;
    if (batch.size < 100) break;
  }

  allMessages.reverse();

  const header = [
    '====================================================',
    `TRANSCRIÇÃO DO CHAMADO #${ticket.id}`,
    `Servidor: ${channel.guild.name} (${channel.guild.id})`,
    `Canal: #${channel.name} (${channel.id})`,
    `Autor ID: ${ticket.user_id}`,
    `Assumido por: ${ticket.claimed_by || 'Ninguém'}`,
    `Gerado em: ${new Date().toLocaleString('pt-BR')}`,
    '====================================================',
    '',
  ];

  const lines = allMessages.map((msg) => {
    const dateStr = new Date(msg.createdTimestamp).toLocaleString('pt-BR');
    const attachments =
      msg.attachments.size > 0
        ? ` [Anexos: ${[...msg.attachments.values()].map((a) => a.url).join(', ')}]`
        : '';
    const content = msg.content || '(sem texto / embed)';
    return `[${dateStr}] ${msg.author.tag} (${msg.author.id}): ${content}${attachments}`;
  });

  const fullText = [...header, ...lines].join('\n');
  return Buffer.from(fullText, 'utf-8');
}

module.exports = {
  customId: 'ticket_close',

  async execute(interaction) {
    const ticket = ticketRepo.getTicketByChannel(interaction.channelId);
    if (!ticket || ticket.status !== 'OPEN') {
      return interaction.reply({
        content: '❌ Este canal não corresponde a um ticket ativo.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const settings = guildRepo.getSettings(interaction.guildId);
    const isOwner = interaction.user.id === ticket.user_id;

    if (!isOwner && !isStaff(interaction.member, settings)) {
      return interaction.reply({
        content: PERSONA.apenasEquipe('fechar chamados de outras pessoas'),
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.reply({
      content:
        '🔒 Gerando transcrição e encerrando o chamado... Este canal será excluído em **5 segundos**.',
    });

    ticketRepo.closeTicket(interaction.channelId);

    const transcriptBuffer = await generateTranscriptBuffer(
      interaction.channel,
      ticket
    );
    const transcriptFile = new AttachmentBuilder(transcriptBuffer, {
      name: `transcricao-chamado-${ticket.id}.txt`,
    });

    const logEmbed = new EmbedBuilder()
      .setColor(0xe74c3c)
      .setTitle(`🔒 Chamado #${ticket.id} Fechado`)
      .addFields(
        { name: 'Autor do Chamado', value: `<@${ticket.user_id}> (\`${ticket.user_id}\`)`, inline: true },
        { name: 'Fechado por', value: `${interaction.user} (\`${interaction.user.id}\`)`, inline: true },
        {
          name: 'Assumido por',
          value: ticket.claimed_by ? `<@${ticket.claimed_by}>` : '`Ninguém`',
          inline: true,
        },
        { name: 'Canal', value: `#${interaction.channel.name}`, inline: true }
      )
      .setFooter({ text: 'A transcrição completa segue anexada em .txt.' })
      .setTimestamp();

    await sendLog(interaction.guild, logEmbed, [transcriptFile]);

    setTimeout(() => {
      interaction.channel
        .delete(`Ticket #${ticket.id} fechado por ${interaction.user.tag}`)
        .catch(() => null);
    }, 5_000);
  },
};
