const { SlashCommandBuilder } = require('discord.js');
const levelRepo = require('../../database/repositories/levelRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, formatarMoedas } = require('../../utils/ui');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('classificacao')
    .setDescription('Exibe o Top 10 do servidor por Níveis (XP) ou por Moedas (Mais Ricos).')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('tipo')
        .setDescription('Qual classificação você deseja ver? (padrão: Níveis)')
        .addChoices(
          { name: '⭐ Níveis e Experiência (XP)', value: 'niveis' },
          { name: '💰 Mais Ricos (Moedas)', value: 'moedas' }
        )
    ),

  async execute(interaction, client) {
    const tipo = interaction.options.getString('tipo') || 'niveis';

    if (tipo === 'moedas') {
      const top = economyRepo.getRichLeaderboard(interaction.guildId, 10);
      if (top.length === 0) {
        return interaction.reply({
          content: '💰 Ainda não há contas registradas na economia do servidor.',
        });
      }

      const lines = top.map((row, idx) => {
        const prefix = MEDALS[idx] || `\`#${idx + 1}\``;
        return `${prefix} <@${row.user_id}> — **${formatarMoedas(row.total)}**\n> 💵 \`${row.wallet.toLocaleString('pt-BR')}\` • 🏦 \`${row.bank.toLocaleString('pt-BR')}\``;
      });

      const embed = criarCartao(client, {
        cor: 'ouro',
        rodapeExtra: 'Observatório do Zelo • Top 10 Cofres Estelares',
      })
        .setAuthor({
          name: `Hall de Moedas • ${interaction.guild.name}`,
          iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
        })
        .setDescription(lines.join('\n\n'));

      return interaction.reply({ embeds: [embed] });
    }

    const topUsers = levelRepo.getLeaderboard(interaction.guildId, 10);
    if (topUsers.length === 0) {
      return interaction.reply({
        content: '📊 Ainda não há membros com experiência registrada neste servidor.',
      });
    }

    const lines = topUsers.map((entry, index) => {
      const prefix = MEDALS[index] || `\`#${index + 1}\``;
      const needed = levelRepo.xpForNextLevel(entry.level);
      return `${prefix} <@${entry.user_id}> — **Nível ${entry.level}** (\`${entry.xp}/${needed} XP\`)`;
    });

    const embed = criarCartao(client, {
      cor: 'ouro',
      rodapeExtra: 'Observatório do Zelo • Converse no chat para brilhar mais alto!',
    })
      .setAuthor({
        name: `Hall das Estrelas (Níveis) • ${interaction.guild.name}`,
        iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
      })
      .setDescription(lines.join('\n'));

    await interaction.reply({ embeds: [embed] });
  },
};
