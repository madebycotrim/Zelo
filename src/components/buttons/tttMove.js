const { MessageFlags } = require('discord.js');
const { activeGames, buildBoardComponents } = require('../../commands/diversao/velha');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');

const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return board[a];
    }
  }
  if (board.every((cell) => cell !== '')) return 'DRAW';
  return null;
}

function pickBotMove(board) {
  // 1. Tenta vencer
  for (const [a, b, c] of WIN_LINES) {
    const vals = [board[a], board[b], board[c]];
    if (vals.filter((v) => v === 'O').length === 2 && vals.includes('')) {
      return [a, b, c][vals.indexOf('')];
    }
  }
  // 2. Bloqueia jogador
  for (const [a, b, c] of WIN_LINES) {
    const vals = [board[a], board[b], board[c]];
    if (vals.filter((v) => v === 'X').length === 2 && vals.includes('')) {
      return [a, b, c][vals.indexOf('')];
    }
  }
  // 3. Centro ou aleatório
  if (board[4] === '') return 4;
  const open = board.map((v, i) => (v === '' ? i : -1)).filter((i) => i !== -1);
  return open[Math.floor(Math.random() * open.length)];
}

module.exports = {
  prefix: 'ttt:',

  async execute(interaction, client) {
    const [, gameId, idxStr] = interaction.customId.split(':');
    const idx = parseInt(idxStr, 10);
    const game = activeGames.get(gameId);

    if (!game) {
      return interaction.reply({
        content: '⌛ Esta partida já foi encerrada! Use `/velha` para iniciar uma nova.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const expectedUserId = game.turn === 'X' ? game.xId : game.oId;
    if (interaction.user.id !== expectedUserId) {
      return interaction.reply({
        content: `🎮 Calma! Agora é a vez de <@${expectedUserId}> jogar.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (game.board[idx] !== '') return;

    game.board[idx] = game.turn;
    let result = checkWinner(game.board);

    if (!result && game.isBot) {
      const botIdx = pickBotMove(game.board);
      if (botIdx !== undefined) {
        game.board[botIdx] = 'O';
        result = checkWinner(game.board);
      }
    } else if (!result) {
      game.turn = game.turn === 'X' ? 'O' : 'X';
    }

    if (result) {
      activeGames.delete(gameId);
      let desc = '';
      if (result === 'DRAW') {
        desc = `🤝 **Empate!** Ninguém cedeu espaço no tabuleiro!`;
      } else {
        const winnerId = result === 'X' ? game.xId : game.oId;
        if (winnerId !== client.user.id) {
          economyRepo.addWallet(game.guildId, winnerId, 40);
          desc = `${emoji('festa')} 🏆 <@${winnerId}> (**${result}**) venceu o Jogo da Velha e ganhou **+40 moedas**!`;
        } else {
          desc = `${emoji('gamer')} **Zelo (⭕)** venceu essa rodada! Quer revanche? Use \`/velha\`!`;
        }
      }

      const embed = criarCartao(client, { cor: result === 'DRAW' ? 'alerta' : 'sucesso' })
        .setTitle('🎮 Jogo da Velha — Fim de Jogo!')
        .setDescription(`❌ <@${game.xId}>  🆚  ⭕ <@${game.oId}>\n\n> ${desc}`);

      return interaction.update({
        embeds: [embed],
        components: buildBoardComponents(gameId, game.board, true),
      });
    }

    const nextId = game.turn === 'X' ? game.xId : game.oId;
    const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Prêmio do vencedor: +40 moedas' })
      .setTitle(`${emoji('gamer')} Jogo da Velha`)
      .setDescription(
        `❌ <@${game.xId}>  🆚  ⭕ <@${game.oId}>\n\n> Vez de <@${nextId}> (**${game.turn}**)!`
      );

    return interaction.update({
      embeds: [embed],
      components: buildBoardComponents(gameId, game.board, false),
    });
  },
};
