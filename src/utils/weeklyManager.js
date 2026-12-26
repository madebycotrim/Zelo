const guildRepo = require('../database/repositories/guildRepo');
const weeklyRepo = require('../database/repositories/weeklyRepo');
const mascotRepo = require('../database/repositories/mascotRepo');
const { criarCartao, anexarTemaZelo } = require('./ui');

const MEDALS = ['🥇', '🥈', '🥉'];

/**
 * Monta o cartão do Resumo da Semana do Zelo ("Wrapped Semanal" do servidor).
 */
function buildWeeklySummaryPayload(client, guild) {
  const summary = weeklyRepo.getWeeklySummary(guild.id);
  const mascot = mascotRepo.getMascot(guild.id);

  const topChatText =
    summary.topChatters.length > 0
      ? summary.topChatters
          .map(
            (row, idx) =>
              `> ${MEDALS[idx]} <@${row.user_id}> — \`${row.messages}\` mensagens`
          )
          .join('\n')
      : '> *Nenhuma mensagem registrada nesta semana ainda.*';

  const topCarerText = summary.topCarer
    ? `<@${summary.topCarer.user_id}> (\`${summary.topCarer.care_actions}\` carinho(s))`
    : '`Ninguém ainda — visite /zelo!`';

  const embed = criarCartao(client, {
    cor: 'ouro',
    rodapeExtra: `Observatório do Zelo • Semana ${summary.weekKey}`,
  })
    .setAuthor({
      name: `Relatório Semanal do Observatório • ${guild.name}`,
      iconURL: guild.iconURL({ size: 128 }) || undefined,
    })
    .setDescription(
      [
        'Olha só como nossa constelação brilhou nesta semana! 🔭💙',
        '',
        `💬 **Mensagens trocadas:** \`${summary.totalMessages.toLocaleString('pt-BR')}\``,
        `👥 **Viajantes ativos:** \`${summary.activeMembers}\``,
        `🤗 **Carinhos no Zelo:** \`${summary.totalCare}\``,
      ].join('\n')
    )
    .addFields(
      { name: '🏆 Estrelas do Chat', value: topChatText, inline: false },
      { name: '💙 Maior Guardião do Zelo', value: topCarerText, inline: true },
      {
        name: '✨ Estágio do Zelo',
        value: `${mascot.stage.title} (Nível \`${mascot.mascot_level}\`)`,
        inline: true,
      }
    );

  const files = anexarTemaZelo(embed, 'festeiro');
  return { embeds: [embed], files };
}

let started = false;

/**
 * Envia o Resumo da Semana automaticamente todo domingo a partir das 12h (Brasília)
 * no canal de boas-vindas de cada servidor configurado.
 */
function startWeeklySummaryScheduler(client) {
  if (started) return;
  started = true;

  const check = async () => {
    try {
      const br = new Date(Date.now() - 3 * 60 * 60 * 1000);
      const isSunday = br.getUTCDay() === 0;
      const hour = br.getUTCHours();
      if (!isSunday || hour < 12) return;

      const weekKey = weeklyRepo.getWeekKey();
      const allSettings = guildRepo.getAllSettings();

      for (const settings of allSettings) {
        if (!settings.welcome_channel_id) continue;
        if (settings.last_weekly_summary === weekKey) continue;

        const guild = client.guilds.cache.get(settings.guild_id);
        if (!guild) continue;

        const summary = weeklyRepo.getWeeklySummary(guild.id, weekKey);
        if (summary.totalMessages === 0) continue;

        guildRepo.updateSettings(guild.id, { last_weekly_summary: weekKey });

        const channel = await guild.channels
          .fetch(settings.welcome_channel_id)
          .catch(() => null);
        if (!channel || !channel.isTextBased()) continue;

        const payload = buildWeeklySummaryPayload(client, guild);
        await channel.send(payload).catch(() => null);
      }
    } catch (error) {
      console.error('[RESUMO SEMANAL] Erro no agendador:', error.message);
    }
  };

  setInterval(check, 30 * 60 * 1000); // Verifica a cada 30 minutos
}

module.exports = {
  buildWeeklySummaryPayload,
  startWeeklySummaryScheduler,
};
