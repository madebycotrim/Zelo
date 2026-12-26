const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const pollRepo = require('../../database/repositories/pollRepo');
const { criarCartao } = require('../../utils/ui');
const { sendCommandMenu } = require('../../utils/commandMenus');

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('enquete')
    .setDescription('Cria uma enquete interativa com votação ao vivo por botões.')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('pergunta')
        .setDescription('Pergunta da enquete (deixe vazio para abrir o menu).')
        .setRequired(false)
        .setMaxLength(200)
    )
    .addStringOption((opt) =>
      opt
        .setName('opcao1')
        .setDescription('Primeira opção.')
        .setRequired(false)
        .setMaxLength(80)
    )
    .addStringOption((opt) =>
      opt
        .setName('opcao2')
        .setDescription('Segunda opção.')
        .setRequired(false)
        .setMaxLength(80)
    )
    .addStringOption((opt) =>
      opt
        .setName('opcao3')
        .setDescription('Terceira opção (opcional).')
        .setMaxLength(80)
    )
    .addStringOption((opt) =>
      opt
        .setName('opcao4')
        .setDescription('Quarta opção (opcional).')
        .setMaxLength(80)
    )
    .addStringOption((opt) =>
      opt
        .setName('opcao5')
        .setDescription('Quinta opção (opcional).')
        .setMaxLength(80)
    ),

  async execute(interaction, client) {
    const question = interaction.options.getString('pergunta');
    const options = [
      interaction.options.getString('opcao1'),
      interaction.options.getString('opcao2'),
      interaction.options.getString('opcao3'),
      interaction.options.getString('opcao4'),
      interaction.options.getString('opcao5'),
    ].filter(Boolean);

    if (!question || options.length < 2) {
      return sendCommandMenu(interaction, client, 'enquete');
    }

    const lines = options.map(
      (opt, idx) => `${NUMBER_EMOJIS[idx]} **${opt}**\n> ▱▱▱▱▱▱▱▱▱▱ \`0%\` (0 votos)`
    );

    const embed = criarCartao(interaction.client, {
      cor: 'principal',
      rodapeExtra: `Observatório do Zelo • Enquete de ${interaction.user.username} • 0 voto(s)`,
    })
      .setTitle(`📊 ${question}`)
      .setDescription(lines.join('\n\n'));

    const row = new ActionRowBuilder();
    options.forEach((opt, idx) => {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`poll_vote:${idx}`)
          .setLabel(opt.slice(0, 70))
          .setEmoji(NUMBER_EMOJIS[idx])
          .setStyle(ButtonStyle.Secondary)
      );
    });

    const sent = await interaction.channel.send({
      embeds: [embed],
      components: [row],
    });

    pollRepo.createPoll({
      messageId: sent.id,
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      authorId: interaction.user.id,
      question,
      options,
    });

    await interaction.reply({
      content: '✅ Enquete criada neste canal com sucesso!',
      flags: MessageFlags.Ephemeral,
    });
  },
};
