const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const { sendCommandMenu } = require('../../utils/commandMenus');
const { criarCartao, criarErro } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('desbanir')
    .setDescription('Remove o banimento de um usuário pelo identificador.')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('id_usuario')
        .setDescription('ID do usuário banido (deixe vazio para abrir o menu).')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('motivo')
        .setDescription('Motivo do desbanimento (opcional).')
        .setMaxLength(300)
    ),

  async execute(interaction, client) {
    const rawId = interaction.options.getString('id_usuario');
    if (!rawId) {
      return sendCommandMenu(interaction, client, 'desbanir');
    }
    const userId = rawId.trim();
    const reason =
      interaction.options.getString('motivo') || 'Não informado.';

    const banEntry = await interaction.guild.bans
      .fetch(userId)
      .catch(() => null);

    if (!banEntry) {
      return interaction.reply({
        embeds: [
          criarErro(
            interaction.client,
            'Banimento não encontrado',
            `Nenhum usuário banido foi encontrado com o ID \`${userId}\`.`,
            { dica: 'Confira a lista completa de banidos com foto na aba Membros do Painel Web!' }
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.guild.members.unban(userId, reason);

    const embed = criarCartao(client, {
      cor: 'sucesso',
      rodapeExtra: 'Registro salvo automaticamente nos logs da equipe',
    })
      .setTitle('🔓 Usuário Desbanido')
      .setDescription(`O acesso de **${banEntry.user.tag}** ao servidor foi liberado novamente.`)
      .addFields(
        {
          name: '👤 Usuário',
          value: `${banEntry.user.tag} (\`${banEntry.user.id}\`)`,
          inline: true,
        },
        { name: '🛡️ Moderador', value: `${interaction.user}`, inline: true },
        { name: '📝 Motivo', value: reason, inline: false }
      );

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    await sendLog(interaction.guild, embed);
  },
};
