const { MessageFlags } = require('discord.js');
const {
  activeHangman,
  buildHangmanEmbed,
} = require('../../commands/diversao/forca');
const economyRepo = require('../../database/repositories/economyRepo');

module.exports = {
  prefix: 'forca_modal:',

  async execute(interaction) {
    const messageId = interaction.customId.split(':')[1];
    const game = activeHangman.get(messageId);

    if (!game) {
      return interaction.reply({
        content: '⏰ Esta partida já foi encerrada.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const rawGuess = interaction.fields
      .getTextInputValue('palpite')
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (!/^[A-Z]+$/.test(rawGuess)) {
      return interaction.reply({
        content: '❌ Digite apenas letras (sem números ou espaços).',
        flags: MessageFlags.Ephemeral,
      });
    }

    let status = 'PLAYING';

    if (rawGuess.length === 1) {
      if (game.tried.includes(rawGuess)) {
        return interaction.reply({
          content: `⚠️ Você já tentou a letra **${rawGuess}**!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      game.tried.push(rawGuess);
      if (game.word.includes(rawGuess)) {
        game.guessed.add(rawGuess);
      } else {
        game.errors += 1;
      }

      const allRevealed = game.word
        .split('')
        .every((ch) => game.guessed.has(ch));
      if (allRevealed) status = 'WON';
      else if (game.errors >= 6) status = 'LOST';
    } else {
      // Tentativa da palavra completa
      if (rawGuess === game.word) {
        status = 'WON';
      } else {
        game.errors += 1;
        if (game.errors >= 6) status = 'LOST';
      }
    }

    if (status === 'WON') {
      activeHangman.delete(messageId);
      economyRepo.addWallet(interaction.guildId, interaction.user.id, 200);
    } else if (status === 'LOST') {
      activeHangman.delete(messageId);
    }

    const targetMessage = await interaction.channel.messages
      .fetch(messageId)
      .catch(() => null);

    if (targetMessage) {
      await targetMessage
        .edit({
          embeds: [buildHangmanEmbed(game, status)],
          components: status === 'PLAYING' ? targetMessage.components : [],
        })
        .catch(() => null);
    }

    const feedback =
      status === 'WON'
        ? `🎉 Uhuuu! Você acertou **${game.word}** e levou **+200 moedas** do Zelo!`
        : status === 'LOST'
          ? `💙 Poxa, quase! A palavra era **${game.word}** — tenta outra vez no \`/forca\`!`
          : `💙 Anotei seu palpite **${rawGuess}**!`;

    await interaction.reply({
      content: feedback,
      flags: MessageFlags.Ephemeral,
    });
  },
};
