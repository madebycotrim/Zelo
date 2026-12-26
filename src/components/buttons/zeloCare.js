const { MessageFlags } = require('discord.js');
const mascotRepo = require('../../database/repositories/mascotRepo');
const missionRepo = require('../../database/repositories/missionRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const weeklyRepo = require('../../database/repositories/weeklyRepo');
const { buildMascotView } = require('../../commands/comunidade/zelo');
const PERSONA = require('../../utils/persona');

// Cooldown de 5 minutos por usuário para evitar spam de clique
const careCooldowns = new Map();
const CARE_COOLDOWN_MS = 5 * 60 * 1000;

module.exports = {
  prefix: 'zelo_care:',

  async execute(interaction, client) {
    const type = interaction.customId.split(':')[1];
    const key = `${interaction.guildId}:${interaction.user.id}`;
    const now = Date.now();
    const last = careCooldowns.get(key) || 0;

    if (now - last < CARE_COOLDOWN_MS) {
      const mins = Math.ceil((CARE_COOLDOWN_MS - (now - last)) / 60000);
      return interaction.reply({
        content: PERSONA.aguarde(`${mins} minuto(s)`, 'fazer carinho no Zelo de novo'),
        flags: MessageFlags.Ephemeral,
      });
    }

    careCooldowns.set(key, now);
    const updated = mascotRepo.interactMascot(interaction.guildId, type);
    missionRepo.markCareDone(interaction.guildId, interaction.user.id);
    weeklyRepo.recordCare(interaction.guildId, interaction.user.id);

    // Atualiza o cartão do Zelo ao vivo
    const view = buildMascotView(interaction.guild, client);
    await interaction.message.edit(view).catch(() => null);

    // 45% de chance de o Zelo retribuir com moedas surpresa quando feliz!
    let bonusText = '';
    if (updated.happiness >= 75 && Math.random() < 0.45) {
      const bonus = Math.floor(Math.random() * 41) + 25; // 25 a 65 moedas
      economyRepo.addWallet(interaction.guildId, interaction.user.id, bonus);
      bonusText = `\n🌠 De tão feliz no Observatório, o Zelo soltou **+${bonus} moedas** pra você!`;
    }

    const baseMsg =
      type === 'snack'
        ? `🍪 Nhac! Obrigado pelo biscoito estelar, ${interaction.user}! (Felicidade do Zelo: **${updated.happiness}%**)`
        : `🤗 Awn, que carinho gostoso aqui na cúpula, ${interaction.user}! (Felicidade do Zelo: **${updated.happiness}%**)`;

    await interaction.reply({
      content: `${baseMsg}${bonusText}`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
