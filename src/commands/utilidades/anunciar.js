const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('anunciar')
    .setDescription('Abre um formulário para enviar um anúncio formatado em Embed.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setDMPermission(false)
    .addChannelOption((opt) =>
      opt
        .setName('canal')
        .setDescription('Canal onde o anúncio será enviado (padrão: canal atual).')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    ),

  async execute(interaction) {
    const channel =
      interaction.options.getChannel('canal') || interaction.channel;

    const modal = new ModalBuilder()
      .setCustomId(`announce_modal:${channel.id}`)
      .setTitle('📢 Criar Anúncio em Embed');

    const titleInput = new TextInputBuilder()
      .setCustomId('titulo')
      .setLabel('Título do anúncio')
      .setPlaceholder('Ex: Novidades no Servidor!')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(200);

    const descInput = new TextInputBuilder()
      .setCustomId('descricao')
      .setLabel('Conteúdo do anúncio')
      .setPlaceholder('Escreva a mensagem completa do anúncio (suporta Markdown)...')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(4000);

    const colorInput = new TextInputBuilder()
      .setCustomId('cor')
      .setLabel('Cor em HEX (opcional, ex: #5865F2)')
      .setPlaceholder('#5865F2')
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setMaxLength(7);

    const imageInput = new TextInputBuilder()
      .setCustomId('imagem')
      .setLabel('URL da imagem/banner (opcional)')
      .setPlaceholder('https://...')
      .setStyle(TextInputStyle.Short)
      .setRequired(false)
      .setMaxLength(300);

    modal.addComponents(
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(colorInput),
      new ActionRowBuilder().addComponents(imageInput)
    );

    await interaction.showModal(modal);
  },
};
