const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const mascotRepo = require('../../database/repositories/mascotRepo');
const { criarCartao, barraProgresso } = require('../../utils/ui');

function buildMascotView(guild, client) {
  const data = mascotRepo.getMascot(guild.id);
  const happyBar = barraProgresso(data.happiness, 100, 10);
  const evoBar = barraProgresso(data.mascot_xp, data.next_level_xp, 10);

  let mood = '😄 Radiante e cheio de energia!';
  let quote = '"Adoro quando a galera passa por aqui! Tá afim de um desafio?"';
  let cor = 'sucesso';

  if (data.happiness < 45) {
    mood = '🥺 Meio carente... precisando de carinho';
    quote = '"Ei, ninguém me deu um petisco hoje ainda..."';
    cor = 'alerta';
  } else if (data.happiness < 75) {
    mood = '😊 De boa, vigiando o chat';
    quote = '"Tudo tranquilo por aqui! Meus óculos estão tinindo."';
    cor = 'principal';
  }

  const bonusText =
    data.stage.dailyBonusPct > 0
      ? `🟢 **+${data.stage.dailyBonusPct}%** no \`/diario\` para todos!`
      : '🟡 Alcance o **Nível 3** para liberar `+10%` no `/diario`!';

  const embed = criarCartao(client, {
    cor,
    rodapeExtra: 'A comunidade inteira evolui o Zelo junta!',
  })
    .setAuthor({
      name: `Cantinho do Zelo • ${guild.name}`,
      iconURL: client.user.displayAvatarURL({ size: 128 }),
    })
    .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
    .setDescription(
      [
        `> *${quote}*`,
        '',
        `**Estágio:** ${data.stage.title} (**Nível ${data.mascot_level}**)`,
        `**Evolução:** ${evoBar} (\`${data.mascot_xp}/${data.next_level_xp} XP\`)`,
        '',
        `**Humor:** ${mood}`,
        `**Felicidade:** ${happyBar}`,
      ].join('\n')
    )
    .addFields(
      { name: '🤗 Carinhos', value: `\`${data.total_pets}\``, inline: true },
      { name: '🍪 Petiscos', value: `\`${data.total_snacks}\``, inline: true },
      { name: '🎁 Bônus Coletivo', value: bonusText, inline: false }
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('zelo_care:pet')
      .setLabel('Fazer Carinho')
      .setEmoji('🤗')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('zelo_care:snack')
      .setLabel('Dar Petisco')
      .setEmoji('🍪')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('zelo_weekly_summary')
      .setLabel('Resumo da Semana')
      .setEmoji('📊')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  buildMascotView,

  data: new SlashCommandBuilder()
    .setName('zelo')
    .setDescription('Visite o cantinho do Zelo para cuidar dele, evoluir o mascote e ver o Resumo da Semana!')
    .setDMPermission(false),

  async execute(interaction, client) {
    const view = buildMascotView(interaction.guild, client);
    await interaction.reply(view);
  },
};
