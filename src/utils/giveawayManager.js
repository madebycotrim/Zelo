const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const giveawayRepo = require('../database/repositories/giveawayRepo');

/**
 * Converte uma string de duração (ex: 30s, 10m, 2h, 1d) para milissegundos.
 * Retorna null se o formato for inválido.
 * @param {string} input
 * @returns {number | null}
 */
function parseDuration(input) {
  const match = String(input || '')
    .trim()
    .toLowerCase()
    .match(/^(\d+)(s|m|h|d)$/);

  if (!match) return null;

  const value = Number(match[1]);
  const unit = match[2];

  if (value <= 0) return null;

  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return value * multipliers[unit];
}

/**
 * Seleciona ganhadores aleatórios sem repetição usando Fisher-Yates.
 * @param {string[]} entries
 * @param {number} count
 * @returns {string[]}
 */
function pickWinners(entries, count) {
  const pool = [...entries];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

/**
 * Monta o embed de um sorteio (ativo ou encerrado).
 */
function buildGiveawayEmbed(giveaway, entriesCount, winnerIds = null) {
  const endsTimestamp = Math.floor(giveaway.ends_at / 1000);
  const ended = Boolean(giveaway.ended || winnerIds !== null);

  const embed = new EmbedBuilder()
    .setColor(ended ? 0x2b2d31 : 0xfacc15)
    .setTitle(`🌠 ${giveaway.prize}`)
    .setFooter({ text: `Observatório do Zelo • Sorteio #${giveaway.id}` })
    .setTimestamp(giveaway.ends_at);

  if (ended) {
    const winnersText =
      winnerIds && winnerIds.length > 0
        ? winnerIds.map((id) => `<@${id}>`).join(', ')
        : 'Nenhum participante válido.';

    embed.setDescription(
      [
        `🏆 **Ganhador(es):** ${winnersText}`,
        `👥 **Participantes:** ${entriesCount}`,
        `👤 **Organizador:** <@${giveaway.host_id}>`,
        `⏰ **Encerrado:** <t:${endsTimestamp}:R>`,
      ].join('\n')
    );
  } else {
    embed.setDescription(
      [
        'Clique no botão **Participar 🎉** abaixo para entrar no sorteio!',
        '',
        `🏆 **Ganhadores:** ${giveaway.winners_count}`,
        `👥 **Participantes:** ${entriesCount}`,
        `👤 **Organizador:** <@${giveaway.host_id}>`,
        `⏰ **Encerra:** <t:${endsTimestamp}:R> (<t:${endsTimestamp}:f>)`,
      ].join('\n')
    );
  }

  return embed;
}

/**
 * Monta o botão de participação do sorteio.
 */
function buildGiveawayRow(entriesCount, ended = false) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('giveaway_join')
      .setLabel(ended ? `Encerrado (${entriesCount})` : `Participar (${entriesCount})`)
      .setEmoji('🎉')
      .setStyle(ended ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setDisabled(ended)
  );
}

/**
 * Encerra um sorteio, sorteia os ganhadores, atualiza a mensagem original e anuncia no canal.
 */
async function endGiveaway(client, giveaway) {
  const entries = giveawayRepo.getEntries(giveaway.id);
  const winners = pickWinners(entries, giveaway.winners_count);

  const updatedGiveaway = giveawayRepo.markEnded(giveaway.id, winners);

  try {
    const channel = await client.channels
      .fetch(giveaway.channel_id)
      .catch(() => null);
    if (!channel || !channel.isTextBased()) return updatedGiveaway;

    const message = await channel.messages
      .fetch(giveaway.message_id)
      .catch(() => null);

    if (message) {
      const embed = buildGiveawayEmbed(updatedGiveaway, entries.length, winners);
      const row = buildGiveawayRow(entries.length, true);
      await message.edit({ embeds: [embed], components: [row] }).catch(() => null);
    }

    if (winners.length > 0) {
      const mentions = winners.map((id) => `<@${id}>`).join(', ');
      await channel.send({
        content: `🌠 As estrelas sorriram! Parabéns ${mentions}, vocês levaram **${giveaway.prize}** no sorteio do Observatório!`,
      });
    } else {
      await channel.send({
        content: `🔭 O sorteio **${giveaway.prize}** encerrou sem participantes suficientes... fica para a próxima constelação!`,
      });
    }
  } catch (error) {
    console.error(`[SORTEIO] Erro ao encerrar sorteio #${giveaway.id}:`, error.message);
  }

  return updatedGiveaway;
}

/**
 * Realiza um novo sorteio (reroll) para um sorteio já encerrado.
 */
async function rerollGiveaway(client, messageId) {
  const giveaway = giveawayRepo.getGiveawayByMessageId(messageId);
  if (!giveaway) {
    return { ok: false, error: 'Sorteio não encontrado com esse ID de mensagem.' };
  }

  if (!giveaway.ended) {
    return { ok: false, error: 'Esse sorteio ainda está em andamento.' };
  }

  const entries = giveawayRepo.getEntries(giveaway.id);
  if (entries.length === 0) {
    return { ok: false, error: 'Esse sorteio não possui participantes.' };
  }

  const winners = pickWinners(entries, giveaway.winners_count);
  const updated = giveawayRepo.markEnded(giveaway.id, winners);

  const channel = await client.channels
    .fetch(giveaway.channel_id)
    .catch(() => null);

  if (channel && channel.isTextBased()) {
    const message = await channel.messages
      .fetch(giveaway.message_id)
      .catch(() => null);

    if (message) {
      const embed = buildGiveawayEmbed(updated, entries.length, winners);
      const row = buildGiveawayRow(entries.length, true);
      await message.edit({ embeds: [embed], components: [row] }).catch(() => null);
    }

    const mentions = winners.map((id) => `<@${id}>`).join(', ');
    await channel.send({
      content: `🔄 **Novo sorteio na área!** Parabéns ${mentions}, a sorte sorriu pra vocês em **${giveaway.prize}**!`,
    });
  }

  return { ok: true, winners, giveaway: updated };
}

let schedulerStarted = false;

/**
 * Inicia a verificação periódica de sorteios vencidos (resiste a reinicializações do bot).
 */
function startGiveawayScheduler(client) {
  if (schedulerStarted) return;
  schedulerStarted = true;

  const checkGiveaways = async () => {
    try {
      const now = Date.now();
      const active = giveawayRepo.getActiveGiveaways();
      for (const giveaway of active) {
        if (giveaway.ends_at <= now) {
          await endGiveaway(client, giveaway);
        }
      }
    } catch (error) {
      console.error('[SORTEIO] Erro no agendador de sorteios:', error.message);
    }
  };

  // Executa imediatamente ao iniciar e depois a cada 10 segundos
  checkGiveaways();
  setInterval(checkGiveaways, 10_000);
}

module.exports = {
  parseDuration,
  pickWinners,
  buildGiveawayEmbed,
  buildGiveawayRow,
  endGiveaway,
  rerollGiveaway,
  startGiveawayScheduler,
};
