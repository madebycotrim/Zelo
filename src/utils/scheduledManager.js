const scheduledRepo = require('../database/repositories/scheduledRepo');
const { criarCartao } = require('./ui');

let started = false;

/**
 * Verifica a cada 60s se há mensagens recorrentes prontas para envio.
 */
function startScheduledMessages(client) {
  if (started) return;
  started = true;

  const check = async () => {
    try {
      const now = Date.now();
      const due = scheduledRepo.getDueScheduled(now);

      for (const job of due) {
        scheduledRepo.advanceNextRun(job.id, job.interval_minutes, now);

        const channel = await client.channels
          .fetch(job.channel_id)
          .catch(() => null);
        if (!channel || !channel.isTextBased()) continue;

        const embed = criarCartao(client, {
          cor: 'principal',
          rodapeExtra: `Recado automático #${job.id}`,
        }).setDescription(job.content);

        await channel.send({ embeds: [embed] }).catch(() => null);
      }
    } catch (error) {
      console.error('[AGENDAMENTO] Erro ao enviar mensagem recorrente:', error.message);
    }
  };

  check();
  setInterval(check, 60_000);
}

module.exports = {
  startScheduledMessages,
};
