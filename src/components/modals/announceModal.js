const { EmbedBuilder, MessageFlags } = require('discord.js');

module.exports = {
  prefix: 'announce_modal:',

  async execute(interaction) {
    const channelId = interaction.customId.split(':')[1];
    const channel = await interaction.guild.channels
      .fetch(channelId)
      .catch(() => null);

    if (!channel || !channel.isTextBased()) {
      return interaction.reply({
        content: '❌ Canal de destino não encontrado ou inválido.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const title = interaction.fields.getTextInputValue('titulo').trim();
    const description = interaction.fields.getTextInputValue('descricao').trim();
    const colorRaw = interaction.fields.getTextInputValue('cor').trim();
    const imageUrl = interaction.fields.getTextInputValue('imagem').trim();

    let color = 0x5865f2;
    if (/^#?[0-9a-fA-F]{6}$/.test(colorRaw)) {
      color = parseInt(colorRaw.replace('#', ''), 16);
    }

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(title)
      .setDescription(description)
      .setFooter({
        text: `Anúncio enviado por ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL({ size: 64 }),
      })
      .setTimestamp();

    if (imageUrl && /^https?:\/\/.+/.test(imageUrl)) {
      embed.setImage(imageUrl);
    }

    await channel.send({ embeds: [embed] });

    await interaction.reply({
      content: `📢 Anúncio publicado com sucesso em ${channel}!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
