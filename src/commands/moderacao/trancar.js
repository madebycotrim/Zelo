const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('trancar')
    .setDescription('Tranca ou destranca o canal atual para @everyone.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('motivo')
        .setDescription('Motivo opcional para trancar ou destrancar o canal.')
        .setMaxLength(200)
    ),

  async execute(interaction) {
    const reason =
      interaction.options.getString('motivo') || 'Não informado.';
    const everyoneRole = interaction.guild.roles.everyone;
    const overwrite = interaction.channel.permissionOverwrites.cache.get(
      everyoneRole.id
    );

    const isCurrentlyLocked = overwrite?.deny.has(
      PermissionFlagsBits.SendMessages
    );

    if (isCurrentlyLocked) {
      await interaction.channel.permissionOverwrites.edit(everyoneRole, {
        SendMessages: null,
      });

      const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('🔓 Canal Liberado!')
        .setDescription(`Tudo certo, pessoal! ${interaction.user} pediu e eu destranquei este canal — podem voltar a conversar!`)
        .addFields({ name: 'Motivo', value: reason })
        .setFooter({ text: '💙 Zelo • O Mascote Guardião do Servidor' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
      await sendLog(interaction.guild, embed.addFields({ name: 'Canal', value: `${interaction.channel}` }));
    } else {
      await interaction.channel.permissionOverwrites.edit(everyoneRole, {
        SendMessages: false,
      });

      const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('🔒 Canal Trancado')
        .setDescription(`Pausa no papo por aqui! Trancei este canal a pedido de ${interaction.user}.`)
        .addFields({ name: 'Motivo', value: reason })
        .setFooter({ text: '💙 Zelo • O Mascote Guardião do Servidor' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
      await sendLog(interaction.guild, embed.addFields({ name: 'Canal', value: `${interaction.channel}` }));
    }
  },
};
