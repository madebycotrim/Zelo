const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const missionRepo = require('../../database/repositories/missionRepo');
const { criarCartao, barraProgresso, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('missoes')
    .setDescription('Veja suas 3 missões diárias do Zelo e resgate +400 moedas ao completar!')
    .setDMPermission(false),

  async execute(interaction, client) {
    const prog = missionRepo.getMissionProgress(
      interaction.guildId,
      interaction.user.id
    );

    const m1 = prog.messages_count >= 10;
    const m2 = prog.economy_done === 1;
    const m3 = prog.care_done === 1;
    const doneCount = [m1, m2, m3].filter(Boolean).length;
    const allDone = doneCount === 3;

    const embed = criarCartao(client, {
      cor: allDone ? 'sucesso' : 'principal',
      rodapeExtra: 'Observatório do Zelo • Reinicia à meia-noite (Brasília)',
    })
      .setAuthor({
        name: `Missões do Observatório • ${interaction.user.username}`,
        iconURL: interaction.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `🔭 **Progresso de hoje:** ${barraProgresso(doneCount, 3, 9)} (\`${doneCount}/3\`)`,
          '',
          `${m1 ? '✅' : '⏳'} **Conversar na constelação**`,
          `> ${barraProgresso(prog.messages_count, 10, 10, false)} \`${prog.messages_count}/10 mensagens\``,
          '',
          `${m2 ? '✅' : '⏳'} **Movimentar o Cofre Estelar**`,
          `> Use \`/diario\` ou \`/apostar\` — ${m2 ? '`Concluída`' : '`Pendente`'}`,
          '',
          `${m3 ? '✅' : '⏳'} **Cuidar do Zelo e dos viajantes**`,
          `> Interaja no \`/zelo\` ou dê reputação no \`/perfil\` — ${m3 ? '`Concluída`' : '`Pendente`'}`,
        ].join('\n')
      )
      .addFields({
        name: '🎁 Recompensa do Observatório',
        value: prog.claimed
          ? '🎉 **Resgatada hoje!** Volte amanhã para novas missões no Observatório.'
          : 'Complete todas para ganhar **`+400 moedas`** direto na sua bolsa!',
      });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`mission_claim:${interaction.user.id}`)
        .setLabel(
          prog.claimed ? 'Recompensa Já Resgatada' : 'Resgatar +400 Moedas'
        )
        .setEmoji('🎁')
        .setStyle(allDone && !prog.claimed ? ButtonStyle.Success : ButtonStyle.Secondary)
        .setDisabled(!allDone || Boolean(prog.claimed))
    );

    const files = anexarTemaZelo(embed, 'gamer');
    await interaction.reply({ embeds: [embed], components: [row], files });
  },
};
