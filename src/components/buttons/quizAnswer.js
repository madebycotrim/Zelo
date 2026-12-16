const { EmbedBuilder, MessageFlags } = require('discord.js');
const { activeQuizzes } = require('../../commands/diversao/perguntas');
const economyRepo = require('../../database/repositories/economyRepo');
const PERSONA = require('../../utils/persona');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  prefix: 'quiz_ans:',

  async execute(interaction) {
    const [, choiceStr, authorId] = interaction.customId.split(':');
    const choiceIndex = Number(choiceStr);

    if (interaction.user.id !== authorId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('perguntas'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const quiz = activeQuizzes.get(interaction.message.id);
    if (!quiz) {
      return interaction.reply({
        content: '⏰ Este quiz já expirou ou foi encerrado.',
        flags: MessageFlags.Ephemeral,
      });
    }

    activeQuizzes.delete(interaction.message.id);

    const isCorrect = choiceIndex === quiz.correct;
    const correctOption = quiz.options[quiz.correct];

    if (isCorrect) {
      economyRepo.addWallet(interaction.guildId, interaction.user.id, 150);
    }

    const embed = criarCartao(interaction.client, {
      cor: isCorrect ? 'sucesso' : 'perigo',
    })
      .setAuthor({
        name: isCorrect ? 'Mandou bem demais!' : 'Quase lá!',
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `> **Pergunta:** ${quiz.question}`,
          `> **Resposta certa:** \`${correctOption}\``,
          '',
          isCorrect
            ? `🎉 Boa, ${interaction.user}! Você acertou e garantiu **+150 moedas** na carteira!`
            : `💙 Poxa, escapou por pouco, ${interaction.user}! Tenta de novo no \`/perguntas\`!`,
        ].join('\n')
      );

    await interaction.update({ embeds: [embed], components: [] });
  },
};
