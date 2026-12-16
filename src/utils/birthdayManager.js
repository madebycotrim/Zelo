const { EmbedBuilder } = require('discord.js');
const birthdayRepo = require('../database/repositories/birthdayRepo');
const guildRepo = require('../database/repositories/guildRepo');
const PERSONA = require('./persona');
const { criarCartao, anexarTemaZelo } = require('./ui');

let started = false;

/**
 * Verifica periodicamente os aniversariantes do dia (fuso de Brasília)
 * e envia parabéns no canal de boas-vindas do servidor.
 */
function startBirthdayScheduler(client) {
  if (started) return;
  started = true;

  const checkBirthdays = async () => {
    try {
      const now = new Date(Date.now() - 3 * 60 * 60 * 1000);
      const day = now.getUTCDate();
      const month = now.getUTCMonth() + 1;
      const year = now.getUTCFullYear();

      const list = birthdayRepo.getTodayBirthdays(day, month, year);
      for (const entry of list) {
        birthdayRepo.markCelebrated(entry.guild_id, entry.user_id, year);

        const settings = guildRepo.getSettings(entry.guild_id);
        if (!settings?.welcome_channel_id) continue;

        const channel = await client.channels
          .fetch(settings.welcome_channel_id)
          .catch(() => null);
        if (!channel || !channel.isTextBased()) continue;

        const embed = criarCartao(client, { cor: 'ouro' })
          .setTitle('🎂 Parabéns! Hoje tem festa no servidor!')
          .setDescription(
            `Oba!! Hoje é aniversário de <@${entry.user_id}>! 🎉\nO **Zelo** deseja um dia incrível, cheio de alegria e boas vitórias! Deixe seus parabéns no chat!`
          );

        const files = anexarTemaZelo(embed, 'festeiro');

        await channel
          .send({ content: `🎉 <@${entry.user_id}>`, embeds: [embed], files })
          .catch(() => null);
      }
    } catch (error) {
      console.error('[ANIVERSÁRIO] Erro ao verificar aniversários:', error.message);
    }
  };

  checkBirthdays();
  setInterval(checkBirthdays, 30 * 60 * 1000); // A cada 30 minutos
}

module.exports = {
  startBirthdayScheduler,
};
