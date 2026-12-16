const { MessageFlags } = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, formatarMoedas } = require('../../utils/ui');
const PERSONA = require('../../utils/persona');

const CHOICES = {
  pedra: { label: 'Pedra', emoji: '🪨', beats: 'tesoura' },
  papel: { label: 'Papel', emoji: '📄', beats: 'pedra' },
  tesoura: { label: 'Tesoura', emoji: '✂️', beats: 'papel' },
};

module.exports = {
  prefix: 'rps:',

  async execute(interaction, client) {
    const [, authorId, betStr, userPick] = interaction.customId.split(':');
    const bet = parseInt(betStr, 10) || 0;

    if (interaction.user.id !== authorId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('jokenpo'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const keys = Object.keys(CHOICES);
    const botPick = keys[Math.floor(Math.random() * keys.length)];
    const u = CHOICES[userPick];
    const b = CHOICES[botPick];

    let outcome = 'draw';
    if (u.beats === botPick) outcome = 'win';
    else if (b.beats === userPick) outcome = 'lose';

    let resultLine = '🤝 **Empate!** Ninguém perdeu moedas.';
    let cor = 'alerta';

    if (outcome === 'win') {
      const reward = bet > 0 ? bet : 15;
      economyRepo.addWallet(interaction.guildId, authorId, reward);
      resultLine = `🎉 **Você venceu!** Ganhou **+${formatarMoedas(reward)}**!`;
      cor = 'sucesso';
    } else if (outcome === 'lose') {
      if (bet > 0) {
        economyRepo.addWallet(interaction.guildId, authorId, -bet);
        resultLine = `😅 **Zelo venceu!** Você perdeu **-${formatarMoedas(bet)}**.`;
      } else {
        resultLine = `😅 **Zelo venceu essa!** Tente de novo com \`/jokenpo\`!`;
      }
      cor = 'perigo';
    }

    const embed = criarCartao(client, { cor })
      .setTitle('🎮 Resultado do Jokenpô')
      .setDescription(
        [
          `Você jogou: ${u.emoji} **${u.label}**`,
          `Zelo jogou: ${b.emoji} **${b.label}**`,
          '',
          `> ${resultLine}`,
        ].join('\n')
      );

    return interaction.update({ embeds: [embed], components: [] });
  },
};
