const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { activeChests } = require('../commands/economia/bau');
const { criarCartao, formatarMoedas, anexarTemaZelo } = require('./ui');

// Só dispara quando o servidor tiver movimento real (30 msgs + 45 min de intervalo)
const MESSAGES_REQUIRED = 30;
const COOLDOWN_MS = 45 * 60 * 1000;

const messageCounts = new Map();
const lastEventAt = new Map();
const activeFlashQuizzes = new Map();

const FLASH_QUESTIONS = [
  {
    q: 'Qual é o maior planeta do Sistema Solar?',
    opts: ['Marte', 'Júpiter', 'Saturno', 'Vênus'],
    ans: 1,
  },
  {
    q: 'Quantos lados tem um hexágono?',
    opts: ['5', '6', '7', '8'],
    ans: 1,
  },
  {
    q: 'Qual linguagem roda nativamente no Node.js?',
    opts: ['Python', 'Java', 'JavaScript', 'C#'],
    ans: 2,
  },
  {
    q: 'Qual é a capital da Austrália?',
    opts: ['Sydney', 'Melbourne', 'Camberra', 'Perth'],
    ans: 2,
  },
  {
    q: 'Em qual país nasceu o jogo Minecraft?',
    opts: ['Suécia', 'Japão', 'Estados Unidos', 'Canadá'],
    ans: 0,
  },
  {
    q: 'Qual elemento químico tem o símbolo "Fe"?',
    opts: ['Flúor', 'Ferro', 'Fósforo', 'Frâncio'],
    ans: 1,
  },
];

/**
 * Contabiliza atividade e, quando o chat estiver movimentado, faz o Zelo aparecer
 * espontaneamente com um Baú Surpresa ou Desafio Relâmpago!
 */
async function maybeTriggerFlashEvent(message, settings) {
  if (!settings?.events_enabled) return;

  const guildId = message.guild.id;
  const now = Date.now();
  const last = lastEventAt.get(guildId) || 0;

  if (now - last < COOLDOWN_MS) return;

  const count = (messageCounts.get(guildId) || 0) + 1;
  messageCounts.set(guildId, count);

  if (count < MESSAGES_REQUIRED) return;

  messageCounts.set(guildId, 0);
  lastEventAt.set(guildId, now);

  const isChest = Math.random() < 0.5;

  try {
    if (isChest) {
      const prizePerUser = (Math.floor(Math.random() * 3) + 2) * 50; // 100, 150 ou 200
      const maxWinners = 3;

      const embed = criarCartao(message.client, {
        cor: 'ouro',
        rodapeExtra: 'Evento Relâmpago • Observatório do Zelo',
      })
        .setAuthor({
          name: '🌠 Um Baú Estelar caiu do Observatório!',
          iconURL: message.client.user.displayAvatarURL({ size: 128 }),
        })
        .setDescription(
          [
            'Vi lá do Observatório que essa constelação tá super animada e soltei um baú pra vocês! 💙',
            '',
            `> 🪙 **Prêmio por viajante:** \`${formatarMoedas(prizePerUser)}\``,
            `> 🏃 **Vagas:** \`${maxWinners}/${maxWinners}\``,
          ].join('\n')
        );

      const files = anexarTemaZelo(embed, 'loja');
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('chest_claim')
          .setLabel(`Abrir Baú (${maxWinners} vagas)`)
          .setEmoji('🎁')
          .setStyle(ButtonStyle.Success)
      );

      const sent = await message.channel.send({
        embeds: [embed],
        components: [row],
        files,
      });

      activeChests.set(sent.id, {
        prizePerUser,
        maxWinners,
        hostId: message.client.user.id,
        claimedBy: new Set(),
      });
    } else {
      const item =
        FLASH_QUESTIONS[Math.floor(Math.random() * FLASH_QUESTIONS.length)];
      const letters = ['A', 'B', 'C', 'D'];

      const embed = criarCartao(message.client, {
        cor: 'principal',
        rodapeExtra: 'Observatório do Zelo • Primeiro que acertar leva +180 moedas!',
      })
        .setAuthor({
          name: '⚡ Desafio Estelar do Observatório!',
          iconURL: message.client.user.displayAvatarURL({ size: 128 }),
        })
        .setDescription(
          [
            `### ${item.q}`,
            '',
            item.opts.map((opt, idx) => `> **${letters[idx]})** ${opt}`).join('\n'),
          ].join('\n')
        );

      const files = anexarTemaZelo(embed, 'gamer');
      const row = new ActionRowBuilder();
      item.opts.forEach((_, idx) => {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`flash_quiz:${idx}`)
            .setLabel(letters[idx])
            .setStyle(ButtonStyle.Primary)
        );
      });

      const sent = await message.channel.send({
        embeds: [embed],
        components: [row],
        files,
      });

      activeFlashQuizzes.set(sent.id, {
        ...item,
        attempted: new Set(),
      });
    }
  } catch (error) {
    console.error('[EVENTO RELÂMPAGO] Falha ao enviar evento:', error.message);
  }
}

module.exports = {
  activeFlashQuizzes,
  maybeTriggerFlashEvent,
};
