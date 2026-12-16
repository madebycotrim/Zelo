const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  AttachmentBuilder,
  MessageFlags,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');
const { sendCommandMenu } = require('../../utils/commandMenus');
const PERSONA = require('../../utils/persona');

const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;
const LINK_REGEX =
  /(https?:\/\/[^\s]+|www\.[^\s]+|discord\.gg\/[^\s]+|discord\.com\/invite\/[^\s]+)/i;

const FILTER_LABELS = {
  bots: '🤖 Apenas bots',
  humanos: '👤 Apenas humanos',
  links: '🔗 Apenas links/convites',
  anexos: '🖼️ Apenas imagens/anexos/embeds',
  comandos: '⌨️ Apenas respostas de comandos',
};

function matchesFilter(msg, { targetUser, filtro, contem, incluirFixadas }) {
  if (!incluirFixadas && msg.pinned) return false;
  if (targetUser && msg.author.id !== targetUser.id) return false;

  if (filtro === 'bots' && !msg.author.bot) return false;
  if (filtro === 'humanos' && msg.author.bot) return false;
  if (filtro === 'links' && !LINK_REGEX.test(msg.content || '')) return false;
  if (
    filtro === 'anexos' &&
    msg.attachments.size === 0 &&
    msg.embeds.length === 0
  ) {
    return false;
  }
  if (filtro === 'comandos' && !msg.interactionMetadata && !msg.interaction) {
    return false;
  }

  if (contem) {
    const text = (msg.content || '').toLowerCase();
    if (!text.includes(contem.toLowerCase())) return false;
  }

  return true;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('limpar')
    .setDescription('Faxina inteligente no canal (até 500 msgs) com filtros e proteção de fixadas.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addIntegerOption((opt) =>
      opt
        .setName('quantidade')
        .setDescription('Quantas mensagens apagar (1 a 500). Deixe vazio para abrir o menu.')
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(500)
    )
    .addUserOption((opt) =>
      opt
        .setName('usuario')
        .setDescription('Apagar apenas mensagens deste usuário.')
    )
    .addStringOption((opt) =>
      opt
        .setName('filtro')
        .setDescription('Filtrar por tipo de mensagem.')
        .addChoices(
          { name: '🤖 Apenas bots', value: 'bots' },
          { name: '👤 Apenas humanos', value: 'humanos' },
          { name: '🔗 Apenas links e convites', value: 'links' },
          { name: '🖼️ Apenas imagens, anexos ou embeds', value: 'anexos' },
          { name: '⌨️ Apenas respostas de comandos', value: 'comandos' }
        )
    )
    .addStringOption((opt) =>
      opt
        .setName('contem')
        .setDescription('Apagar apenas mensagens que contenham este texto.')
        .setMaxLength(100)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('incluir_fixadas')
        .setDescription('Apagar também mensagens fixadas? (Padrão: Não, ficam protegidas)')
    ),

  async execute(interaction, client) {
    const amount = interaction.options.getInteger('quantidade');
    if (!amount) {
      return sendCommandMenu(interaction, client, 'limpar');
    }
    const targetUser = interaction.options.getUser('usuario');
    const filtro = interaction.options.getString('filtro');
    const contem = interaction.options.getString('contem')?.trim() || null;
    const incluirFixadas = interaction.options.getBoolean('incluir_fixadas') || false;

    const botMember = interaction.guild.members.me;
    const perms = interaction.channel.permissionsFor(botMember);
    if (
      !perms?.has(PermissionFlagsBits.ManageMessages) ||
      !perms?.has(PermissionFlagsBits.ReadMessageHistory)
    ) {
      return interaction.reply({
        content: PERSONA.semPermissao('Gerenciar Mensagens e Ver Histórico de Mensagens'),
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const cutoff = Date.now() - FOURTEEN_DAYS_MS + 60_000;
    const collected = [];
    let skippedOld = 0;
    let skippedPinned = 0;
    let beforeId = undefined;
    let scannedBatches = 0;
    const maxBatches = Math.min(8, Math.ceil(amount / 50) + 2);

    while (collected.length < amount && scannedBatches < maxBatches) {
      const batch = await interaction.channel.messages
        .fetch({ limit: 100, ...(beforeId ? { before: beforeId } : {}) })
        .catch(() => null);

      if (!batch || batch.size === 0) break;
      scannedBatches += 1;

      let reachedTooOld = false;

      for (const msg of batch.values()) {
        if (msg.createdTimestamp < cutoff) {
          skippedOld += 1;
          reachedTooOld = true;
          continue;
        }
        if (!incluirFixadas && msg.pinned) {
          skippedPinned += 1;
          continue;
        }
        if (matchesFilter(msg, { targetUser, filtro, contem, incluirFixadas })) {
          collected.push(msg);
          if (collected.length >= amount) break;
        }
      }

      beforeId = batch.last()?.id;
      if (batch.size < 100 || reachedTooOld) break;
    }

    if (collected.length === 0) {
      return interaction.editReply({
        content:
          '⚠️ Nenhuma mensagem elegível encontrada com esses filtros (lembre-se: mensagens com mais de **14 dias** ou **fixadas** são ignoradas).',
      });
    }

    // Apaga em lotes de até 100 mensagens
    const deletedMessages = [];
    for (let i = 0; i < collected.length; i += 100) {
      const chunk = collected.slice(i, i + 100);
      const res = await interaction.channel.bulkDelete(chunk, true).catch(() => null);
      if (res) {
        for (const m of res.values()) deletedMessages.push(m);
      }
    }

    // Contabiliza quantas mensagens foram apagadas por autor
    const authorCounts = new Map();
    for (const m of deletedMessages) {
      const label = m.author ? `${m.author.tag}` : 'Desconhecido';
      authorCounts.set(label, (authorCounts.get(label) || 0) + 1);
    }

    const topAuthors = [...authorCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([tag, count]) => `• **${tag}** — \`${count}\``)
      .join('\n');

    const activeFilters = [];
    if (targetUser) activeFilters.push(`👤 Usuário: ${targetUser}`);
    if (filtro) activeFilters.push(FILTER_LABELS[filtro]);
    if (contem) activeFilters.push(`🔍 Contém: \`${contem}\``);
    if (!incluirFixadas) activeFilters.push('📌 Fixadas protegidas');

    const notes = [];
    if (skippedPinned > 0) notes.push(`📌 \`${skippedPinned}\` fixada(s) preservada(s)`);
    if (skippedOld > 0) notes.push(`⏳ \`${skippedOld}\` com +14 dias ignorada(s)`);

    const replyEmbed = criarCartao(client, {
      cor: 'sucesso',
      rodapeExtra: `Faxina em #${interaction.channel.name}`,
    })
      .setAuthor({
        name: 'Faxina Concluída pelo Zelo',
        iconURL: client.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        `${emoji('escudo')} Apaguei **${deletedMessages.length}** mensagem(ns) e deixei o canal brilhando!`
      )
      .addFields(
        {
          name: '🎛️ Filtros Aplicados',
          value: activeFilters.join('\n') || 'Nenhum (limpeza geral)',
          inline: true,
        },
        {
          name: '👥 Autores Limpos',
          value: topAuthors || '`Sem detalhes`',
          inline: true,
        }
      );

    if (notes.length > 0) {
      replyEmbed.addFields({
        name: 'ℹ️ Observações',
        value: notes.join('  •  '),
        inline: false,
      });
    }

    const files = anexarTemaZelo(replyEmbed, 'guardiao');
    await interaction.editReply({ embeds: [replyEmbed], files });

    // Log de auditoria com resumo + transcrição .txt das mensagens removidas
    const logEmbed = criarCartao(client, {
      cor: 'alerta',
      rodapeExtra: 'Auditoria de Limpeza',
    })
      .setTitle('🧹 Limpeza de Mensagens Executada')
      .addFields(
        { name: 'Canal', value: `${interaction.channel}`, inline: true },
        { name: 'Moderador', value: `${interaction.user}`, inline: true },
        { name: 'Apagadas', value: `\`${deletedMessages.length}\``, inline: true },
        {
          name: 'Filtros',
          value: activeFilters.join(' • ') || 'Limpeza geral',
          inline: false,
        },
        {
          name: 'Resumo por Autor',
          value: topAuthors || '`Sem detalhes`',
          inline: false,
        }
      );

    const transcriptLines = deletedMessages
      .slice()
      .reverse()
      .map((m) => {
        const dt = new Date(m.createdTimestamp).toLocaleString('pt-BR');
        const body = (m.content || '[sem texto / anexo ou embed]').replace(/\r?\n/g, ' ');
        return `[${dt}] ${m.author?.tag || 'Desconhecido'}: ${body}`;
      });

    const transcriptFile = new AttachmentBuilder(
      Buffer.from(transcriptLines.join('\n'), 'utf-8'),
      { name: `limpeza-${interaction.channel.name}-${Date.now()}.txt` }
    );

    await sendLog(interaction.guild, logEmbed, [transcriptFile]);
  },
};
