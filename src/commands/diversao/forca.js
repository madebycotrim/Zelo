const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { criarCartao } = require('../../utils/ui');

const WORDS = [
  { word: 'DISCORD', hint: 'Plataforma de comunidades e voz' },
  { word: 'JAVASCRIPT', hint: 'Linguagem do Node.js' },
  { word: 'SERVIDOR', hint: 'Onde os membros se reúnem' },
  { word: 'ALGORITMO', hint: 'Sequência lógica de passos' },
  { word: 'TECLADO', hint: 'Periférico usado para digitar' },
  { word: 'ASTRONAUTA', hint: 'Viaja para o espaço' },
  { word: 'CHOCOLATE', hint: 'Doce amado no mundo inteiro' },
  { word: 'GUITARRA', hint: 'Instrumento musical de cordas' },
  { word: 'MINECRAFT', hint: 'Jogo famoso de blocos' },
  { word: 'UNIVERSO', hint: 'Tudo o que existe no espaço' },
  { word: 'OBSERVATORIO', hint: 'A casa do Zelo entre as estrelas' },
  { word: 'CONSTELACAO', hint: 'Conjunto de estrelas ligadas no céu' },
  { word: 'COMETA', hint: 'Corpo celeste brilhante que deu origem ao Zelo' },
  { word: 'PROGRAMADOR', hint: 'Pessoa que escreve código' },
  { word: 'DIAMANTE', hint: 'Pedra preciosa muito resistente' },
];

const STAGES = [
  '```\n  +---+\n  |   |\n      |\n      |\n      |\n      |\n=========\n```',
  '```\n  +---+\n  |   |\n  O   |\n      |\n      |\n      |\n=========\n```',
  '```\n  +---+\n  |   |\n  O   |\n  |   |\n      |\n      |\n=========\n```',
  '```\n  +---+\n  |   |\n  O   |\n /|   |\n      |\n      |\n=========\n```',
  '```\n  +---+\n  |   |\n  O   |\n /|\\  |\n      |\n      |\n=========\n```',
  '```\n  +---+\n  |   |\n  O   |\n /|\\  |\n /    |\n      |\n=========\n```',
  '```\n  +---+\n  |   |\n  O   |\n /|\\  |\n / \\  |\n      |\n=========\n```',
];

const activeHangman = new Map();

function buildHangmanEmbed(game, status = 'PLAYING', client = null) {
  const displayWord = game.word
    .split('')
    .map((ch) => (game.guessed.has(ch) || status !== 'PLAYING' ? ch : '_'))
    .join(' ');

  const triedList =
    game.tried.length > 0 ? game.tried.join(', ') : 'Nenhuma ainda';

  let cor = 'principal';
  let title = '🔭 Jogo da Forca Estelar';
  let footer = `Restam ${6 - game.errors} tentativa(s) • Clique no botão abaixo para chutar`;

  if (status === 'WON') {
    cor = 'sucesso';
    title = '🌠 Jogo da Forca — Vitória!';
    footer = 'Parabéns! Você decifrou a palavra e ganhou +200 moedas!';
  } else if (status === 'LOST') {
    cor = 'perigo';
    title = '💫 Jogo da Forca — Fim de Jogo!';
    footer = `A palavra era: ${game.word} • Use /forca ou /hangman para jogar de novo`;
  }

  return criarCartao(client, { cor, rodapeExtra: footer })
    .setTitle(title)
    .setDescription(
      [
        STAGES[Math.min(game.errors, 6)],
        `🔤 **Palavra:** \`${displayWord}\``,
        `💡 **Dica:** ${game.hint}`,
      ].join('\n')
    )
    .addFields(
      { name: '📜 Letras Tentadas', value: `\`${triedList}\``, inline: true },
      { name: '❤️ Tentativas Restantes', value: `\`${Math.max(0, 6 - game.errors)}/6\``, inline: true }
    );
}

module.exports = {
  activeHangman,
  buildHangmanEmbed,

  data: new SlashCommandBuilder()
    .setName('forca')
    .setDescription('Inicia um Jogo da Forca interativo! Vença para ganhar +200 moedas.')
    .setDMPermission(false),

  async execute(interaction) {
    const pick = WORDS[Math.floor(Math.random() * WORDS.length)];
    const game = {
      word: pick.word,
      hint: pick.hint,
      guessed: new Set(),
      tried: [],
      errors: 0,
      authorId: interaction.user.id,
    };

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`forca_guess:${interaction.user.id}`)
        .setLabel('Chutar Letra ou Palavra')
        .setEmoji('🔤')
        .setStyle(ButtonStyle.Primary)
    );

    const sent = await interaction.reply({
      embeds: [buildHangmanEmbed(game, 'PLAYING', interaction.client)],
      components: [row],
      fetchReply: true,
    });

    activeHangman.set(sent.id, game);
  },
};
