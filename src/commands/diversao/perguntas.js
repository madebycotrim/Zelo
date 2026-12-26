const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');

const QUESTIONS = [
  {
    category: 'Tecnologia',
    question: 'Qual linguagem de programação roda nativamente no Node.js?',
    options: ['Python', 'JavaScript', 'Ruby', 'PHP'],
    correct: 1,
  },
  {
    category: 'Brasil',
    question: 'Qual é o maior bioma em extensão territorial do Brasil?',
    options: ['Cerrado', 'Mata Atlântica', 'Amazônia', 'Caatinga'],
    correct: 2,
  },
  {
    category: 'Jogos',
    question: 'Qual empresa criou o jogo Minecraft originalmente?',
    options: ['Valve', 'Epic Games', 'Mojang', 'Ubisoft'],
    correct: 2,
  },
  {
    category: 'Jogos',
    question: 'Em The Legend of Zelda, qual é o nome do protagonista jogável?',
    options: ['Zelda', 'Ganon', 'Link', 'Epona'],
    correct: 2,
  },
  {
    category: 'Conhecimentos Gerais',
    question: 'Qual é o maior planeta do Sistema Solar?',
    options: ['Saturno', 'Júpiter', 'Netuno', 'Marte'],
    correct: 1,
  },
  {
    category: 'Conhecimentos Gerais',
    question: 'Qual elemento químico tem o símbolo "Au"?',
    options: ['Prata', 'Alumínio', 'Ouro', 'Argônio'],
    correct: 2,
  },
  {
    category: 'Brasil',
    question: 'Em que ano o Brasil conquistou o pentacampeonato mundial de futebol?',
    options: ['1994', '1998', '2002', '2006'],
    correct: 2,
  },
  {
    category: 'Conhecimentos Gerais',
    question: 'Quantos estados possui o Brasil (sem contar o Distrito Federal)?',
    options: ['25', '26', '27', '28'],
    correct: 1,
  },
  {
    category: 'Tecnologia',
    question: 'Qual protocolo é usado para comunicação segura na web (cadeado no navegador)?',
    options: ['FTP', 'HTTP', 'HTTPS', 'SMTP'],
    correct: 2,
  },
  {
    category: 'Observatório do Zelo',
    question: 'De onde nasceu o Zelo, o guardião do Observatório?',
    options: ['De um fragmento de estrela-cadente azul-safira', 'De uma caverna vulcânica', 'De um castelo submarino', 'De uma nuvem de algodão'],
    correct: 0,
  },
  {
    category: 'Curiosidades',
    question: 'O que significa a palavra "zelo" na língua portuguesa?',
    options: ['Cuidado e dedicação', 'Pressa e descuido', 'Silêncio total', 'Frio intenso'],
    correct: 0,
  },
];

const activeQuizzes = new Map();

module.exports = {
  activeQuizzes,

  data: new SlashCommandBuilder()
    .setName('perguntas')
    .setDescription('Inicia um desafio de perguntas! Acerte para ganhar +150 moedas.')
    .setDMPermission(false),

  async execute(interaction) {
    const item = QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)];
    const letters = ['A', 'B', 'C', 'D'];

    const embed = criarCartao(interaction.client, {
      cor: 'principal',
      rodapeExtra: 'Observatório do Zelo • Acerte para ganhar +150 moedas!',
    })
      .setAuthor({
        name: `Desafio do Observatório • ${item.category}`,
        iconURL: interaction.client.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `### ${item.question}`,
          '',
          item.options.map((opt, idx) => `> **${letters[idx]})** ${opt}`).join('\n'),
        ].join('\n')
      );

    const row = new ActionRowBuilder();
    item.options.forEach((_, idx) => {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`quiz_ans:${idx}:${interaction.user.id}`)
          .setLabel(letters[idx])
          .setStyle(ButtonStyle.Primary)
      );
    });

    const files = anexarTemaZelo(embed, 'gamer');

    const sent = await interaction.reply({
      embeds: [embed],
      components: [row],
      files,
      fetchReply: true,
    });

    activeQuizzes.set(sent.id, {
      ...item,
      authorId: interaction.user.id,
      createdAt: Date.now(),
    });
  },
};
