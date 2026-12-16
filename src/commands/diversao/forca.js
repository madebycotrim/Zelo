const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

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

function buildHangmanEmbed(game, status = 'PLAYING') {
  const displayWord = game.word
    .split('')
    .map((ch) => (game.guessed.has(ch) || status !== 'PLAYING' ? ch : '_'))
    .join(' ');

  const triedList =
    game.tried.length > 0 ? game.tried.join(', ') : 'Nenhuma ainda';

  let color = 0x5865f2;
  let title = '🪢 Jogo da Forca';
  let footer = `Restam ${6 - game.errors} tentativa(s) • Clique no botão para chutar!`;

  if (status === 'WON') {
    color = 0x57f287;
    title = '🎉 Jogo da Forca — Vitória!';
    footer = 'Parabéns! Você acertou a palavra e ganhou +200 moedas!';
  } else if (status === 'LOST') {
    color = 0xed4245;
    title = '💀 Jogo da Forca — Fim de Jogo!';
    footer = `A palavra era: ${game.word}`;
  }

  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(
      `${STAGES[Math.min(game.errors, 6)]}\n**Palavra:** \`${displayWord}\`\n💡 **Dica:** ${game.hint}`
    )
    .addFields({
      name: '🔤 Letras Tentadas',
      value: `\`${triedList}\``,
    })
    .setFooter({ text: footer })
    .setTimestamp();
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
      embeds: [buildHangmanEmbed(game, 'PLAYING')],
      components: [row],
      fetchReply: true,
    });

    activeHangman.set(sent.id, game);
  },
};
