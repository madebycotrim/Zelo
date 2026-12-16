const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const { sendCommandMenu } = require('../../utils/commandMenus');
const PERSONA = require('../../utils/persona');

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

    const embed = new EmbedBuilder()
      .setColor(locking ? PERSONA.cores.perigo : PERSONA.cores.sucesso)
      .setTitle(
        locking
          ? '🚨 Bloqueio Geral Ativado pelo Zelo'
          : '🔓 Bloqueio Geral Desativado'
      )
      .addFields(
        { name: 'Administrador', value: `${interaction.user}`, inline: true },
        { name: 'Canais Afetados', value: `\`${updated}/${textChannels.size}\``, inline: true },
        { name: 'Motivo', value: reason, inline: false }
      )
      .setFooter({ text: PERSONA.rodape })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
    await sendLog(interaction.guild, embed);
  },
};
