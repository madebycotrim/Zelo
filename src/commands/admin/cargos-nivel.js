const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const levelRoleRepo = require('../../database/repositories/levelRoleRepo');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('cargos-nivel')
    .setDescription('Configura cargos automáticos entregues quando membros sobem de nível.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('adicionar')
        .setDescription('Define um cargo como recompensa ao atingir um nível.')
        .addIntegerOption((opt) =>
          opt
            .setName('nivel')
            .setDescription('Nível necessário para ganhar o cargo.')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(500)
        )
        .addRoleOption((opt) =>
          opt
            .setName('cargo')
            .setDescription('Cargo que será entregue automaticamente.')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remover')
        .setDescription('Remove a recompensa de cargo de um nível.')
        .addIntegerOption((opt) =>
          opt
            .setName('nivel')
            .setDescription('Nível da recompensa a remover.')
            .setRequired(true)
            .setMinValue(1)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('listar')
        .setDescription('Lista todos os cargos por nível configurados no servidor.')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'adicionar') {
      const level = interaction.options.getInteger('nivel', true);
      const role = interaction.options.getRole('cargo', true);

      if (role.managed || role.id === interaction.guildId) {
        return interaction.reply({
          content: '❌ Esse cargo não pode ser usado como recompensa de nível.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const botMember = interaction.guild.members.me;
      if (botMember && role.position >= botMember.roles.highest.position) {
        return interaction.reply({
          content: '❌ O cargo escolhido está acima ou na mesma posição do meu cargo mais alto.',
          flags: MessageFlags.Ephemeral,
        });
      }

      levelRoleRepo.setLevelRole(interaction.guildId, level, role.id);
      return interaction.reply({
        content: `✅ Recompensa configurada: ao atingir o **Nível ${level}**, membros ganharão o cargo ${role}!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const level = interaction.options.getInteger('nivel', true);
      const removed = levelRoleRepo.removeLevelRole(interaction.guildId, level);
      return interaction.reply({
        content: removed
          ? `✅ Recompensa do **Nível ${level}** removida.`
          : `❌ Não havia nenhum cargo configurado para o **Nível ${level}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const list = levelRoleRepo.getLevelRoles(interaction.guildId);
    if (list.length === 0) {
      return interaction.reply({
        content: '📋 Nenhum cargo por nível configurado ainda. Use `/cargos-nivel adicionar`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('⭐ Cargos por Nível')
      .setDescription(
        list.map((r) => `• **Nível ${r.level}** → <@&${r.role_id}>`).join('\n')
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
