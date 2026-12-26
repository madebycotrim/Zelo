const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const { sendCommandMenu } = require('../../utils/commandMenus');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('bloqueio-geral')
    .setDescription('Tranca ou destranca todos os canais de texto do servidor (emergência).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('acao')
        .setDescription('Ativar ou desativar o bloqueio geral (deixe vazio para abrir o menu).')
        .setRequired(false)
        .addChoices(
          { name: 'Ativar Bloqueio (Trancar Todos os Canais)', value: 'ativar' },
          { name: 'Desativar Bloqueio (Liberar Canais)', value: 'desativar' }
        )
    )
    .addStringOption((opt) =>
      opt
        .setName('motivo')
        .setDescription('Motivo do bloqueio geral (opcional).')
        .setMaxLength(200)
    ),

  async execute(interaction, client) {
    const action = interaction.options.getString('acao');
    if (!action) {
      return sendCommandMenu(interaction, client, 'bloqueio-geral');
    }
    const reason =
      interaction.options.getString('motivo') || 'Emergência administrativa.';
    const locking = action === 'ativar';

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const everyone = interaction.guild.roles.everyone;
    const textChannels = interaction.guild.channels.cache.filter(
      (c) => c.type === ChannelType.GuildText
    );

    let updated = 0;
    for (const channel of textChannels.values()) {
      const ok = await channel.permissionOverwrites
        .edit(
          everyone,
          { SendMessages: locking ? false : null },
          { reason: `Bloqueio Geral (${action}) por ${interaction.user.tag}: ${reason}` }
        )
        .then(() => true)
        .catch(() => false);
      if (ok) updated += 1;
    }

    const embed = criarCartao(client, {
      cor: locking ? 'perigo' : 'sucesso',
      rodapeExtra: locking
        ? 'Use /bloqueio-geral acao:Desativar quando o perigo passar'
        : 'Canais liberados com sucesso',
    })
      .setTitle(
        locking
          ? '🚨 Bloqueio Geral Ativado • Escudo Máximo'
          : '🔓 Bloqueio Geral Desativado • Tudo Seguro'
      )
      .setDescription(
        locking
          ? 'Tranquei os canais de texto do servidor para conter qualquer invasão ou spam.'
          : 'Liberei novamente o envio de mensagens nos canais de texto do servidor.'
      )
      .addFields(
        { name: '👑 Administrador', value: `${interaction.user}`, inline: true },
        { name: '📺 Canais Afetados', value: `\`${updated}/${textChannels.size}\``, inline: true },
        { name: '📝 Motivo', value: reason, inline: false }
      );

    const files = anexarTemaZelo(embed, 'guardiao');
    await interaction.editReply({ embeds: [embed], files });
    await sendLog(interaction.guild, embed);
  },
};
