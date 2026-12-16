const { Events, ActivityType } = require('discord.js');
const { startGiveawayScheduler } = require('../utils/giveawayManager');
const { startBirthdayScheduler } = require('../utils/birthdayManager');
const { startScheduledMessages } = require('../utils/scheduledManager');
const { startWeeklySummaryScheduler } = require('../utils/weeklyManager');
const { startReminderScheduler } = require('../utils/reminderManager');
const { syncAppEmojis } = require('../utils/emojis');
const petRepo = require('../database/repositories/petRepo');
const PERSONA = require('../utils/persona');

module.exports = {
  name: Events.ClientReady,
  once: true,

  async execute(client) {
    console.log(
      `[ZELO] 💙 ${PERSONA.nome} está de plantão como ${client.user.tag} em ${client.guilds.cache.size} servidor(es)!`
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

    // Verifica periodicamente (15 min) monstrinhos que atingiram estado crítico e entraram em hibernação
    setTimeout(() => petRepo.scanAndNotifyHibernation(client).catch(() => {}), 30_000);
    setInterval(() => petRepo.scanAndNotifyHibernation(client).catch(() => {}), 15 * 60_000);
  },
};
