const { EmbedBuilder, MessageFlags } = require('discord.js');
const pollRepo = require('../../database/repositories/pollRepo');
const { barraProgresso } = require('../../utils/ui');

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];

function buildBar(percent) {
  const filled = Math.round((percent / 100) * 10);
  return `${'█'.repeat(filled)}${'░'.repeat(10 - filled)}`;
}

module.exports = {
  prefix: 'poll_vote:',

  async execute(interaction) {
    const optionIndex = Number(interaction.customId.split(':')[1]);
    const poll = pollRepo.getPoll(interaction.message.id);

    if (!poll) {
      return interaction.reply({
        content: '❌ Enquete não encontrada no banco de dados.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const { action, counts } = pollRepo.votePoll(
      interaction.message.id,
      interaction.user.id,
      optionIndex
    );

    const lines = poll.options.map((opt, idx) => {
      const votes = counts.byIndex.get(idx) || 0;
      const bar = barraProgresso(votes, counts.totalVotes, 10, true);
      return `${NUMBER_EMOJIS[idx]} **${opt}**\n> ${bar} (${votes} voto${votes === 1 ? '' : 's'})`;
    });

    const updatedEmbed = EmbedBuilder.from(interaction.message.embeds[0])
      .setDescription(lines.join('\n\n'))
      .setFooter({
        text: `💙 Zelo • Enquete • ${counts.totalVotes} voto(s) no total`,
      });

    await interaction.message.edit({ embeds: [updatedEmbed] });

    const optionName = poll.options[optionIndex] || `Opção ${optionIndex + 1}`;
    const feedback = {
      added: `✅ Voto registrado em **${optionName}**!`,
      changed: `🔄 Seu voto foi alterado para **${optionName}**!`,
      removed: `🗑️ Seu voto em **${optionName}** foi removido.`,
    };

    await interaction.reply({
      content: feedback[action],
      flags: MessageFlags.Ephemeral,
    });
  },
};
