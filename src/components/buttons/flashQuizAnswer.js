const { MessageFlags } = require('discord.js');
const { activeFlashQuizzes } = require('../../utils/flashEvents');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  prefix: 'flash_quiz:',

  async execute(interaction, client) {
    const choiceIdx = Number(interaction.customId.split(':')[1]);
    const quiz = activeFlashQuizzes.get(interaction.message.id);

    if (!quiz) {
      return interaction.reply({
        content: '💙 Esse desafio relâmpago já foi vencido ou encerrado!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (quiz.attempted.has(interaction.user.id)) {
      return interaction.reply({
        content: '💙 Você já tentou responder este desafio! Deixa a chance pra galera!',
        flags: MessageFlags.Ephemeral,
      });
    }

    quiz.attempted.add(interaction.user.id);

    if (choiceIdx !== quiz.ans) {
      return interaction.reply({
        content: '💙 Quase! Essa alternativa não era a certa — o desafio continua valendo!',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Primeiro a acertar vence!
    activeFlashQuizzes.delete(interaction.message.id);
    economyRepo.addWallet(interaction.guildId, interaction.user.id, 180);

    const winEmbed = criarCartao(client, { cor: 'sucesso' })
      .setAuthor({
        name: `🏆 ${interaction.user.username} acertou primeiro!`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `> **Pergunta:** ${quiz.q}`,
          `> **Resposta certa:** \`${quiz.opts[quiz.ans]}\``,
          '',
          `🎉 Rápido demais! ${interaction.user} levou **+180 moedas** do Zelo!`,
        ].join('\n')
      );

    await interaction.update({
      embeds: [winEmbed],
      components: [],
      files: [],
    });
  },
};
