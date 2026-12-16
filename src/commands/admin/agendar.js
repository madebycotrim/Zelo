const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const scheduledRepo = require('../../database/repositories/scheduledRepo');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('agendar')
    .setDescription('Agenda mensagens recorrentes automáticas do Zelo em qualquer canal.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('criar')
        .setDescription('Cria uma nova mensagem automática periódica.')
        .addChannelOption((opt) =>
          opt
            .setName('canal')
            .setDescription('Canal onde a mensagem será enviada.')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('intervalo_horas')
            .setDescription('Intervalo em horas entre envios (1 a 168 horas).')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(168)
        )
        .addStringOption((opt) =>
          opt
            .setName('mensagem')
            .setDescription('Texto da mensagem recorrente.')
            .setRequired(true)
            .setMaxLength(1500)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('listar')
        .setDescription('Lista todas as mensagens agendadas do servidor.')
    )
    .addSubcommand((sub) =>
      sub
        .setName('remover')
        .setDescription('Cancela uma mensagem agendada pelo ID.')
        .addIntegerOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID do agendamento (veja em /agendar listar).')
            .setRequired(true)
            .setMinValue(1)
        )
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'criar') {
      const channel = interaction.options.getChannel('canal', true);
      const hours = interaction.options.getInteger('intervalo_horas', true);
      const content = interaction.options.getString('mensagem', true).trim();

      const saved = scheduledRepo.createScheduled({
        guildId: interaction.guildId,
        channelId: channel.id,
        content,
        intervalMinutes: hours * 60,
      });

      return interaction.reply({
        content: `📅 Agendamento **#${saved.id}** salvo! Vou enviar essa mensagem em ${channel} a cada **${hours} hora(s)** (primeiro envio <t:${Math.floor(saved.next_run_at / 1000)}:R>).`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const id = interaction.options.getInteger('id', true);
      const removed = scheduledRepo.removeScheduled(interaction.guildId, id);
      return interaction.reply({
        content: removed
          ? `✅ Agendamento **#${id}** cancelado com sucesso.`
          : `💙 Nenhum agendamento encontrado com o ID **#${id}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const list = scheduledRepo.getGuildScheduled(interaction.guildId);
    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: `${list.length} agendamento(s) ativo(s)`,
    })
      .setAuthor({
        name: `Mensagens Agendadas • ${interaction.guild.name}`,
        iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
      })
      .setDescription(
        list.length > 0
          ? list
              .map(
                (s) =>
                  `> **#${s.id}** • <#${s.channel_id}> a cada \`${Math.round(s.interval_minutes / 60)}h\` (próximo <t:${Math.floor(s.next_run_at / 1000)}:R>)\n> ↳ ${s.content.slice(0, 100)}`
              )
              .join('\n\n')
          : '> Nenhuma mensagem recorrente agendada ainda. Use `/agendar criar`!'
      );

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
