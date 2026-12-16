const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
  MessageFlags,
} = require('discord.js');
const giveawayRepo = require('../../database/repositories/giveawayRepo');
const {
  parseDuration,
  buildGiveawayEmbed,
  buildGiveawayRow,
  rerollGiveaway,
} = require('../../utils/giveawayManager');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('sorteio')
    .setDescription('Cria sorteios persistentes ou escolhe um novo ganhador.')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('criar')
        .setDescription('Inicia um novo sorteio interativo no servidor.')
        .addStringOption((opt) =>
          opt
            .setName('premio')
            .setDescription('Prêmio do sorteio (ex: Nitro Mensal, Cargo VIP).')
            .setRequired(true)
            .setMaxLength(150)
        )
        .addStringOption((opt) =>
          opt
            .setName('duracao')
            .setDescription('Duração do sorteio (ex: 30s, 10m, 2h, 1d).')
            .setRequired(true)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('ganhadores')
            .setDescription('Quantidade de ganhadores (padrão: 1).')
            .setMinValue(1)
            .setMaxValue(20)
        )
        .addChannelOption((opt) =>
          opt
            .setName('canal')
            .setDescription('Canal onde o sorteio será enviado (padrão: canal atual).')
            .addChannelTypes(ChannelType.GuildText)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('resortear')
        .setDescription('Escolhe outro ganhador para um sorteio já encerrado.')
        .addStringOption((opt) =>
          opt
            .setName('id_mensagem')
            .setDescription('Identificador da mensagem do sorteio encerrado.')
            .setRequired(true)
        )
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'resortear') {
      const messageId = interaction.options.getString('id_mensagem', true).trim();
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const result = await rerollGiveaway(interaction.client, messageId);
      if (!result.ok) {
        return interaction.editReply({ content: `❌ ${result.error}` });
      }

      const winnersMentions = result.winners.map((id) => `<@${id}>`).join(', ');
      return interaction.editReply({
        content: `🎉 Novo sorteio feito! Ganhador(es): ${winnersMentions}`,
      });
    }

    const prize = interaction.options.getString('premio', true);
    const durationRaw = interaction.options.getString('duracao', true);
    const winnersCount = interaction.options.getInteger('ganhadores') || 1;
    const channel =
      interaction.options.getChannel('canal') || interaction.channel;

    const durationMs = parseDuration(durationRaw);
    if (!durationMs) {
      return interaction.reply({
        content:
          '💙 Opa! Formato de duração inválido. Use exemplos como `30s`, `10m`, `2h` ou `1d`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const endsAt = Date.now() + durationMs;

    const tempGiveaway = {
      id: '...',
      host_id: interaction.user.id,
      prize,
      winners_count: winnersCount,
      ends_at: endsAt,
      ended: 0,
    };

    const sentMessage = await channel.send({
      embeds: [buildGiveawayEmbed(tempGiveaway, 0)],
      components: [buildGiveawayRow(0, false)],
    });

    const saved = giveawayRepo.createGiveaway({
      guildId: interaction.guildId,
      channelId: channel.id,
      messageId: sentMessage.id,
      hostId: interaction.user.id,
      prize,
      winnersCount,
      endsAt,
    });

    await sentMessage.edit({
      embeds: [buildGiveawayEmbed(saved, 0)],
      components: [buildGiveawayRow(0, false)],
    });

    await interaction.reply({
      content: `🎉 Sorteio **${prize}** lançado em ${channel}! (Código da mensagem: \`${sentMessage.id}\`)`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
