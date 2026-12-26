const { Events, ActivityType } = require('discord.js');
const { startGiveawayScheduler } = require('../utils/giveawayManager');
const { startBirthdayScheduler } = require('../utils/birthdayManager');
const { startScheduledMessages } = require('../utils/scheduledManager');
const { startWeeklySummaryScheduler } = require('../utils/weeklyManager');
const { startReminderScheduler } = require('../utils/reminderManager');
const { startSocialAlertsScheduler } = require('../utils/socialAlerts');
const { initInviteTracker } = require('../utils/inviteTracker');
const { syncAppEmojis } = require('../utils/emojis');
const db = require('../database/db');
const PERSONA = require('../utils/persona');

module.exports = {
  name: Events.ClientReady,
  once: true,

  async execute(client) {
    console.log(
      `[ZELO] 🔭 ${PERSONA.nome} está de plantão no Observatório como ${client.user.tag} em ${client.guilds.cache.size} servidor(es)!`
    );

    await syncAppEmojis(client);

    let index = 0;
    const atualizarPresenca = () => {
      const texto = PERSONA.statusRotativos[index % PERSONA.statusRotativos.length];
      client.user.setPresence({
        activities: [{ name: texto, state: texto, type: ActivityType.Custom }],
        status: 'online',
      });
      index += 1;
    };

    atualizarPresenca();
    setInterval(atualizarPresenca, 45_000);

    // Retoma automaticamente sorteios, aniversários, agendamentos e resumo semanal
    startGiveawayScheduler(client);
    startBirthdayScheduler(client);
    startScheduledMessages(client);
    startWeeklySummaryScheduler(client);
    startReminderScheduler(client);
    startSocialAlertsScheduler(client);
    initInviteTracker(client).catch(() => {});

    // Sincroniza o status real (Online/Ausente/Não Perturbe/Offline) dos membros no SQLite
    const upsertPresence = db.prepare(
      `INSERT INTO user_presences (user_id, status, updated_at)
       VALUES (?, ?, unixepoch())
       ON CONFLICT(user_id) DO UPDATE SET status = excluded.status, updated_at = unixepoch()`
    );
    for (const guild of client.guilds.cache.values()) {
      for (const [uid, presence] of guild.presences.cache) {
        if (presence?.user?.bot) continue;
        const st = presence?.status === 'invisible' ? 'offline' : presence?.status || 'offline';
        upsertPresence.run(uid, st);
      }
    }
  },
};
