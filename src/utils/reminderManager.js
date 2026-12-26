const socialRepo = require('../database/repositories/socialRepo');
const { criarCartao } = require('./ui');

let started = false;

function startReminderScheduler(client) {
  if (started) return;
  started = true;

  setInterval(async () => {
    try {
      const due = socialRepo.getDueReminders(Date.now());
      for (const r of due) {
        socialRepo.markReminderSent(r.id);

        const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Sinal Estelar • Observatório do Zelo' })
          .setTitle('⏰ Alerta do Observatório • Seu Lembrete Chegou!')
          .setDescription(`> 📝 ${r.message}`);

        const channel = await client.channels.fetch(r.channel_id).catch(() => null);
        if (channel && channel.isTextBased()) {
          await channel
            .send({ content: `⏰ <@${r.user_id}>`, embeds: [embed] })
            .catch(() => null);
        } else {
          const user = await client.users.fetch(r.user_id).catch(() => null);
          if (user) {
            await user.send({ embeds: [embed] }).catch(() => null);
          }
        }
      }
    } catch (error) {
      console.error('[LEMBRETES] Erro no agendador:', error.message);
    }
  }, 15_000);
}

module.exports = {
  startReminderScheduler,
};
