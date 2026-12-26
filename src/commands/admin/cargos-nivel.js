const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const levelRoleRepo = require('../../database/repositories/levelRoleRepo');
const { criarCartao, criarSucesso, criarAviso, criarErro } = require('../../utils/ui');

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
          embeds: [
            criarErro(
              interaction.client,
              'Cargo indisponível',
              `O cargo ${role} é gerenciado pelo Discord ou é \`@everyone\` e não pode ser entregue automaticamente.`,
              { dica: 'Crie ou escolha um cargo comum do servidor.' }
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      const botMember = interaction.guild.members.me;
      if (botMember && role.position >= botMember.roles.highest.position) {
        return interaction.reply({
          embeds: [
            criarErro(
              interaction.client,
              'Ajuste a hierarquia de cargos',
              `O cargo ${role} está acima ou no mesmo nível do cargo do **Zelo**.`,
              { dica: 'Vá em Configurações do Servidor → Cargos e arraste o cargo do Zelo para cima desse cargo.' }
            ),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      levelRoleRepo.setLevelRole(interaction.guildId, level, role.id);
      return interaction.reply({
        embeds: [
          criarSucesso(
            interaction.client,
            'Recompensa de Nível Salva',
            `Ao alcançar o **Nível ${level}**, os membros receberão automaticamente o cargo ${role}!`,
            { dica: 'Use /cargos-nivel listar para conferir toda a trilha de evolução.' }
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const level = interaction.options.getInteger('nivel', true);
      const removed = levelRoleRepo.removeLevelRole(interaction.guildId, level);
      return interaction.reply({
        embeds: [
          removed
            ? criarSucesso(interaction.client, 'Recompensa Removida', `O cargo do **Nível ${level}** foi removido da trilha de níveis.`)
            : criarAviso(interaction.client, 'Nível não encontrado', `Não havia nenhum cargo configurado para o **Nível ${level}**.`),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const list = levelRoleRepo.getLevelRoles(interaction.guildId);
    if (list.length === 0) {
      return interaction.reply({
        embeds: [
          criarAviso(
            interaction.client,
            'Nenhum cargo por nível configurado',
            'Você ainda não definiu recompensas automáticas por XP.',
            { dica: 'Use /cargos-nivel adicionar nivel:5 cargo:@Cargo ou configure no Painel Web!' }
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = criarCartao(interaction.client, {
      cor: 'ouro',
      rodapeExtra: `${list.length} recompensa(s) ativa(s) • Entregues automaticamente ao subir de nível`,
    })
      .setTitle('⭐ Trilha de Cargos por Nível')
      .setDescription(
        [
          'Os membros ganham estes cargos automaticamente conforme conversam e sobem de XP:',
          '',
          ...list.map((r) => `> 🏆 **Nível ${r.level}** → <@&${r.role_id}>`),
        ].join('\n')
      );

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
