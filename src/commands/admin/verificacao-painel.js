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
const { sendCommandMenu } = require('../../utils/commandMenus');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('verificacao-painel')
    .setDescription('Envia um painel de verificação com botão para liberar acesso ao servidor.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addRoleOption((opt) =>
      opt
        .setName('cargo')
        .setDescription('Cargo de membro verificado (deixe vazio para escolher no menu).')
        .setRequired(false)
    )
    .addChannelOption((opt) =>
      opt
        .setName('canal')
        .setDescription('Canal onde o painel será enviado (padrão: canal atual).')
        .addChannelTypes(ChannelType.GuildText)
    )
    .addStringOption((opt) =>
      opt
        .setName('descricao')
        .setDescription('Texto personalizado das regras/verificação.')
        .setMaxLength(1000)
    ),

  async execute(interaction, client) {
    const role = interaction.options.getRole('cargo');
    if (!role) {
      return sendCommandMenu(interaction, client, 'verificacao-painel');
    }
    const channel =
      interaction.options.getChannel('canal') || interaction.channel;
    const description =
      interaction.options.getString('descricao') ||
      `Oba! Bem-vindo(a) à constelação **${interaction.guild.name}**!\nEu sou o **Zelo**, guardião do Observatório — clique em **Verificar-se ✅** abaixo para concordar com as regras e liberar seu acesso!`;

    const botMember = interaction.guild.members.me;
    if (
      role.managed ||
      role.id === interaction.guildId ||
      (botMember && role.position >= botMember.roles.highest.position)
    ) {
      return interaction.reply({
        content:
          '❌ Não posso atribuir este cargo. Verifique se ele não é gerenciado e está abaixo do meu cargo mais alto.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = criarCartao(interaction.client, {
      cor: 'sucesso',
      rodapeExtra: 'Observatório do Zelo • Verificação segura',
    })
      .setAuthor({
        name: `${interaction.guild.name} • Portal do Observatório`,
        iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
      })
      .setTitle('✅ Verificação de Membro')
      .setDescription(description);

    const files = anexarTemaZelo(embed, 'guardiao');

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`verify_member:${role.id}`)
        .setLabel('Verificar-se')
        .setEmoji('✅')
        .setStyle(ButtonStyle.Success)
    );

    await channel.send({ embeds: [embed], components: [row], files });

    await interaction.reply({
      content: `✅ Painel de verificação enviado em ${channel} entregando o cargo ${role}!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
