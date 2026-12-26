const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('painel-candidatura')
    .setDescription('Publica um painel com formulário de candidatura à equipe (com botões Aprovar/Recusar).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addChannelOption((opt) =>
      opt
        .setName('canal-analise')
        .setDescription('Canal privado onde a equipe receberá as fichas para aprovar ou recusar.')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true)
    )
    .addRoleOption((opt) =>
      opt
        .setName('cargo-aprovado')
        .setDescription('Cargo entregue automaticamente quando um candidato for aprovado (opcional).')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('titulo')
        .setDescription('Título do painel de candidatura.')
        .setMaxLength(120)
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const reviewChannel = interaction.options.getChannel('canal-analise');
    const role = interaction.options.getRole('cargo-aprovado');
    const title =
      interaction.options.getString('titulo')?.trim() ||
      '📋 Candidatura para a Equipe';

    guildRepo.updateSettings(interaction.guildId, {
      application_review_channel_id: reviewChannel.id,
      application_role_id: role ? role.id : null,
    });

    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: 'Recrutamento do Servidor • Observatório do Zelo',
    })
      .setTitle(title)
      .setDescription(
        [
          'Quer ajudar a cuidar da nossa comunidade?',
          '',
          'Clique no botão abaixo para preencher sua ficha de candidatura. A equipe analisará suas respostas e você receberá o retorno diretamente na mensagem privada!',
        ].join('\n')
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`apply_open:${interaction.guildId}`)
        .setLabel('Candidatar-se agora')
        .setEmoji('📝')
        .setStyle(ButtonStyle.Primary)
    );

    await interaction.channel.send({ embeds: [embed], components: [row] });
    await interaction.reply({
      content: `✅ Painel de candidatura publicado! As fichas serão enviadas em ${reviewChannel}${role ? ` e aprovados receberão ${role}` : ''}.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
