const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const { criarCartao } = require('../../utils/ui');
const { sendCommandMenu } = require('../../utils/commandMenus');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('painel-cargos')
    .setDescription(
      'Cria um painel interativo para membros pegarem ou removerem cargos.'
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('titulo')
        .setDescription('Título do painel de cargos (deixe vazio para abrir o menu).')
        .setRequired(false)
        .setMaxLength(120)
    )
    .addStringOption((opt) =>
      opt
        .setName('descricao')
        .setDescription('Descrição explicando os cargos disponíveis.')
        .setRequired(false)
        .setMaxLength(1000)
    )
    .addRoleOption((opt) =>
      opt
        .setName('cargo1')
        .setDescription('Primeiro cargo do painel.')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('estilo')
        .setDescription('Formato dos controles do painel (padrão: Botões).')
        .addChoices(
          { name: 'Botões', value: 'botoes' },
          { name: 'Menu de Seleção', value: 'menu' }
        )
    )
    .addRoleOption((opt) =>
      opt.setName('cargo2').setDescription('Segundo cargo (opcional).')
    )
    .addRoleOption((opt) =>
      opt.setName('cargo3').setDescription('Terceiro cargo (opcional).')
    )
    .addRoleOption((opt) =>
      opt.setName('cargo4').setDescription('Quarto cargo (opcional).')
    )
    .addRoleOption((opt) =>
      opt.setName('cargo5').setDescription('Quinto cargo (opcional).')
    ),

  async execute(interaction, client) {
    const titulo = interaction.options.getString('titulo');
    const descricao = interaction.options.getString('descricao');
    const firstRole = interaction.options.getRole('cargo1');
    if (!titulo || !descricao || !firstRole) {
      return sendCommandMenu(interaction, client, 'painel-cargos');
    }
    const estilo = interaction.options.getString('estilo') || 'botoes';

    const rawRoles = [
      interaction.options.getRole('cargo1'),
      interaction.options.getRole('cargo2'),
      interaction.options.getRole('cargo3'),
      interaction.options.getRole('cargo4'),
      interaction.options.getRole('cargo5'),
    ].filter(Boolean);

    // Remove cargos duplicados
    const uniqueRoles = [...new Map(rawRoles.map((r) => [r.id, r])).values()];
    const botMember = interaction.guild.members.me;

    for (const role of uniqueRoles) {
      if (role.managed || role.id === interaction.guildId) {
        return interaction.reply({
          content: `❌ O cargo **${role.name}** não pode ser usado em painéis de cargos.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      if (botMember && role.position >= botMember.roles.highest.position) {
        return interaction.reply({
          content: `❌ O cargo **${role.name}** está acima ou no mesmo nível do meu cargo mais alto.`,
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    const rolesList = uniqueRoles.map((role) => `> 🏷️ ${role}`).join('\n');
    const embed = criarCartao(interaction.client, {
      cor: 'principal',
      rodapeExtra: 'Clique de novo no mesmo cargo para remover',
    })
      .setAuthor({
        name: `${interaction.guild.name} • Cargos`,
        iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
      })
      .setTitle(`🎭 ${titulo}`)
      .setDescription(`${descricao}\n\n**Cargos disponíveis:**\n${rolesList}`);

    const row = new ActionRowBuilder();

    if (estilo === 'menu') {
      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('role_menu_select')
        .setPlaceholder('Selecione os cargos que deseja adicionar/remover...')
        .setMinValues(1)
        .setMaxValues(uniqueRoles.length)
        .addOptions(
          uniqueRoles.map((role) => ({
            label: role.name.slice(0, 100),
            value: role.id,
            description: `Alternar cargo ${role.name}`.slice(0, 100),
            emoji: '🏷️',
          }))
        );

      row.addComponents(selectMenu);
    } else {
      for (const role of uniqueRoles) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`role_toggle:${role.id}`)
            .setLabel(role.name.slice(0, 80))
            .setEmoji('🏷️')
            .setStyle(ButtonStyle.Secondary)
        );
      }
    }

    await interaction.channel.send({
      embeds: [embed],
      components: [row],
    });

    await interaction.reply({
      content: '✅ Painel de cargos enviado neste canal com sucesso!',
      flags: MessageFlags.Ephemeral,
    });
  },
};
