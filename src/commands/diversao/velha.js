const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { criarCartao } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');

// Partidas ativas: gameId -> { xId, oId, isBot, board: string[9], turn: 'X'|'O', guildId }
const activeGames = new Map();

function buildBoardComponents(gameId, board, finished = false) {
  const rows = [];
  for (let r = 0; r < 3; r += 1) {
    const row = new ActionRowBuilder();
    for (let c = 0; c < 3; c += 1) {
      const idx = r * 3 + c;
      const cell = board[idx];
      const btn = new ButtonBuilder()
        .setCustomId(`ttt:${gameId}:${idx}`)
        .setStyle(
          cell === 'X'
            ? ButtonStyle.Primary
            : cell === 'O'
            ? ButtonStyle.Danger
            : ButtonStyle.Secondary
        )
        .setLabel(cell === 'X' ? 'X' : cell === 'O' ? 'O' : '·')
        .setDisabled(finished || cell !== '');
      row.addComponents(btn);
    }
    rows.push(row);
  }
  return rows;
}

module.exports = {
  activeGames,
  buildBoardComponents,

  data: new SlashCommandBuilder()
    .setName('velha')
    .setDescription('Jogue Jogo da Velha interativo no chat contra um amigo ou contra o Zelo!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt
        .setName('oponente')
        .setDescription('Amigo para desafiar (deixe vazio para jogar contra o Zelo).')
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const opp = interaction.options.getUser('oponente');
    const vsBot = !opp || opp.bot || opp.id === interaction.user.id;
    const oUser = vsBot ? client.user : opp;
    const gameId = `${Date.now().toString(36)}${Math.floor(Math.random() * 999)}`;

    const board = Array(9).fill('');
    activeGames.set(gameId, {
      xId: interaction.user.id,
      oId: oUser.id,
      isBot: vsBot,
      board,
      turn: 'X',
      guildId: interaction.guildId,
    });

    // Limpa partidas antigas da memória após 10 min
    setTimeout(() => activeGames.delete(gameId), 10 * 60_000);

    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: 'Observatório do Zelo • Prêmio do vencedor: +40 moedas',
    })
      .setTitle(`${emoji('gamer')} Jogo da Velha Estelar`)
      .setDescription(
        [
          `❌ ${interaction.user}  🆚  ⭕ ${oUser}`,
          '',
          `> Vez de **${interaction.user.username}** (❌)! Clique em uma casa abaixo:`,
        ].join('\n')
      );

    return interaction.reply({
      embeds: [embed],
      components: buildBoardComponents(gameId, board, false),
    });
  },
};
