const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('painel-chamados')
    .setDescription(
      'Envia a mensagem fixa com o botão para os membros abrirem chamados de atendimento.'
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addChannelOption((opt) =>
      opt
        .setName('canal')
        .setDescription('Canal onde o painel será enviado (padrão: canal atual).')
        .addChannelTypes(ChannelType.GuildText)
    )
    .addStringOption((opt) =>
      opt
        .setName('titulo')
        .setDescription('Título personalizado do painel de atendimento.')
        .setMaxLength(120)
    )
    .addStringOption((opt) =>
      opt
        .setName('descricao')
        .setDescription('Descrição personalizada do painel de atendimento.')
        .setMaxLength(1000)
    ),

  async execute(interaction) {
    const targetChannel =
      interaction.options.getChannel('canal') || interaction.channel;
    const titulo =
      interaction.options.getString('titulo') || '🎫 Central de Atendimento • Observatório do Zelo';
    const descricao =
      interaction.options.getString('descricao') ||
      [
        'Precisa de ajuda, quer tirar uma dúvida ou falar com os guardiões da equipe em particular?',
        'Clique em **Abrir Chamado** abaixo que eu preparo uma sala privada pra você!',
        '',
        '> 📌 **Dicas para um atendimento mais rápido:**',
        '> • Conte direitinho o que aconteceu.',
        '> • Aguarde alguém da equipe assumir o chamado.',
        '> • Evite abrir chamados sem necessidade.',
      ].join('\n');

    const embed = criarCartao(interaction.client, {
      cor: 'principal',
      rodapeExtra: 'Observatório do Zelo • Atendimento Privado',
    })
      .setAuthor({
        name: `${interaction.guild.name} • Suporte`,
        iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
      })
      .setTitle(titulo)
      .setDescription(descricao);

    const files = anexarTemaZelo(embed, 'atendente');

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('ticket_open')
        .setLabel('Abrir Chamado')
        .setEmoji('📩')
        .setStyle(ButtonStyle.Primary)
    );

    await targetChannel.send({ embeds: [embed], components: [row], files });

    await interaction.reply({
      content: `✅ Painel de chamados enviado em ${targetChannel} com sucesso!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
