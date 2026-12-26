const {
  SlashCommandBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const { criarCartao } = require('../../utils/ui');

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

      const embed = criarCartao(interaction.client, {
        cor: 'sucesso',
        rodapeExtra: 'Use /trancar ou /lock novamente se precisar pausar o chat',
      })
        .setTitle('🔓 Canal Liberado!')
        .setDescription(
          `Tudo certo, pessoal! ${interaction.user} pediu e eu destranquei este canal — podem voltar a conversar!`
        )
        .addFields({ name: '📝 Motivo', value: reason, inline: false });

      await interaction.reply({ embeds: [embed] });
      const logEmbed = criarCartao(interaction.client, { cor: 'sucesso' })
        .setTitle('🔓 Canal Liberado')
        .addFields(
          { name: '📺 Canal', value: `${interaction.channel}`, inline: true },
          { name: '🛡️ Moderador', value: `${interaction.user}`, inline: true },
          { name: '📝 Motivo', value: reason, inline: false }
        );
      await sendLog(interaction.guild, logEmbed);
    } else {
      await interaction.channel.permissionOverwrites.edit(everyoneRole, {
        SendMessages: false,
      });

      const embed = criarCartao(interaction.client, {
        cor: 'perigo',
        rodapeExtra: 'Use /trancar ou /lock novamente para destrancar',
      })
        .setTitle('🔒 Canal Trancado')
        .setDescription(
          `Pausa no papo por aqui! Trancei este canal a pedido de ${interaction.user}.`
        )
        .addFields({ name: '📝 Motivo', value: reason, inline: false });

      await interaction.reply({ embeds: [embed] });
      const logEmbed = criarCartao(interaction.client, { cor: 'perigo' })
        .setTitle('🔒 Canal Trancado')
        .addFields(
          { name: '📺 Canal', value: `${interaction.channel}`, inline: true },
          { name: '🛡️ Moderador', value: `${interaction.user}`, inline: true },
          { name: '📝 Motivo', value: reason, inline: false }
        );
      await sendLog(interaction.guild, logEmbed);
    }
  },
};
