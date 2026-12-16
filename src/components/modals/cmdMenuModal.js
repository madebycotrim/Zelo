const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const suggestionRepo = require('../../database/repositories/suggestionRepo');
const pollRepo = require('../../database/repositories/pollRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, formatarMoedas } = require('../../utils/ui');
const { sendLog } = require('../../utils/logger');

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

module.exports = {
  prefix: 'cmenu_mod:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const action = parts[1];
    const extra = parts[2] || '';

    // 1. Limpeza personalizada
    if (action === 'limpar_custom') {
      const qty = Math.min(500, Math.max(1, parseInt(interaction.fields.getTextInputValue('qty'), 10) || 0));
      const contains = interaction.fields.getTextInputValue('contains').trim().toLowerCase();
      if (!qty) return interaction.reply({ content: '❌ Informe um número válido entre 1 e 500.', flags: MessageFlags.Ephemeral });

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      let remaining = qty;
      let total = 0;
      let beforeId;
      for (let i = 0; i < 6 && remaining > 0; i += 1) {
        const batch = await interaction.channel.messages.fetch({ limit: 100, ...(beforeId ? { before: beforeId } : {}) }).catch(() => null);
        if (!batch || batch.size === 0) break;
        const eligible = [...batch.values()].filter((m) => !m.pinned && (!contains || (m.content || '').toLowerCase().includes(contains))).slice(0, remaining);
        if (eligible.length > 0) {
          const res = await interaction.channel.bulkDelete(eligible, true).catch(() => null);
          if (res) {
            total += res.size;
            remaining -= res.size;
          }
        }
        beforeId = batch.last()?.id;
        if (batch.size < 100) break;
      }
      return interaction.editReply({ content: `🧹 Faxina personalizada concluída: **${total}** mensagem(ns) apagada(s)!` });
    }

    // 2. Desbanir
    if (action === 'desbanir') {
      const userId = interaction.fields.getTextInputValue('user_id').trim();
      const reason = interaction.fields.getTextInputValue('reason').trim() || 'Não informado.';
      const ban = await interaction.guild.bans.fetch(userId).catch(() => null);
      if (!ban) return interaction.reply({ content: `❌ Nenhum banimento encontrado para \`${userId}\`.`, flags: MessageFlags.Ephemeral });

      await interaction.guild.members.unban(userId, reason);
      const embed = criarCartao(client, { cor: 'sucesso' })
        .setTitle('✅ Usuário Desbanido')
        .setDescription(`**${ban.user.tag}** (\`${ban.user.id}\`) foi desbanido por ${interaction.user}.\n> **Motivo:** ${reason}`);
      await sendLog(interaction.guild, embed);
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // 3. Sugerir
    if (action === 'sugerir') {
      const content = interaction.fields.getTextInputValue('content').trim();
      const settings = guildRepo.getSettings(interaction.guildId);
      if (!settings.suggestion_channel_id) {
        return interaction.reply({ content: '❌ O canal de sugestões ainda não foi configurado no `/painel`.', flags: MessageFlags.Ephemeral });
      }
      const ch = await interaction.guild.channels.fetch(settings.suggestion_channel_id).catch(() => null);
      if (!ch || !ch.isTextBased()) {
        return interaction.reply({ content: '❌ Canal de sugestões não encontrado.', flags: MessageFlags.Ephemeral });
      }

      const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Vote nos botões abaixo (1 voto por membro)' })
        .setAuthor({ name: `Sugestão de ${interaction.user.username}`, iconURL: interaction.user.displayAvatarURL({ size: 128 }) })
        .setDescription(`> ${content}`)
        .addFields(
          { name: '📊 Situação', value: '🟡 Em votação', inline: true },
          { name: '👍 Aprovações', value: '`0`', inline: true },
          { name: '👎 Reprovações', value: '`0`', inline: true }
        );
      const voteRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('sugestao_vote:up').setLabel('Aprovar (0)').setEmoji('👍').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('sugestao_vote:down').setLabel('Reprovar (0)').setEmoji('👎').setStyle(ButtonStyle.Danger)
      );
      const staffRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('sugestao_status:accepted').setLabel('Aceitar (Equipe)').setEmoji('✅').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('sugestao_status:rejected').setLabel('Recusar (Equipe)').setEmoji('❌').setStyle(ButtonStyle.Secondary)
      );
      const sent = await ch.send({ embeds: [embed], components: [voteRow, staffRow] });
      suggestionRepo.createSuggestion({ messageId: sent.id, guildId: interaction.guildId, channelId: ch.id, authorId: interaction.user.id, content });
      return interaction.reply({ content: `💡 Sugestão enviada em ${ch}!`, flags: MessageFlags.Ephemeral });
    }

    // 4. Enquete
    if (action === 'enquete') {
      const question = interaction.fields.getTextInputValue('question').trim();
      const options = interaction.fields
        .getTextInputValue('options')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5);

      if (options.length < 2) {
        return interaction.reply({ content: '❌ Informe pelo menos **2 opções** (uma por linha).', flags: MessageFlags.Ephemeral });
      }

      const lines = options.map((opt, idx) => `${NUMBER_EMOJIS[idx]} **${opt}**\n> ▱▱▱▱▱▱▱▱▱▱ \`0%\` (0 votos)`);
      const embed = criarCartao(client, { cor: 'principal', rodapeExtra: `Enquete de ${interaction.user.username} • 0 voto(s)` })
        .setTitle(`📊 ${question}`)
        .setDescription(lines.join('\n\n'));
      const row = new ActionRowBuilder();
      options.forEach((opt, idx) => {
        row.addComponents(
          new ButtonBuilder().setCustomId(`poll_vote:${idx}`).setLabel(opt.slice(0, 70)).setEmoji(NUMBER_EMOJIS[idx]).setStyle(ButtonStyle.Secondary)
        );
      });
      const sent = await interaction.channel.send({ embeds: [embed], components: [row] });
      pollRepo.createPoll({ messageId: sent.id, guildId: interaction.guildId, channelId: interaction.channelId, authorId: interaction.user.id, question, options });
      return interaction.reply({ content: '✅ Enquete publicada neste canal!', flags: MessageFlags.Ephemeral });
    }

    // 5. Pagar
    if (action === 'pagar') {
      const targetId = extra;
      const amount = parseInt(interaction.fields.getTextInputValue('amount'), 10) || 0;
      if (amount < 1) return interaction.reply({ content: '❌ Informe um valor maior que 0.', flags: MessageFlags.Ephemeral });

      const ok = economyRepo.transfer(interaction.guildId, interaction.user.id, targetId, amount);
      if (!ok) return interaction.reply({ content: '❌ Saldo insuficiente na carteira.', flags: MessageFlags.Ephemeral });
      return interaction.reply({ content: `💸 ${interaction.user} enviou **${formatarMoedas(amount)}** para <@${targetId}>!` });
    }
  },
};
