const {
  PermissionFlagsBits,
  AttachmentBuilder,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const wordFilterRepo = require('../../database/repositories/wordFilterRepo');
const levelRoleRepo = require('../../database/repositories/levelRoleRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const PERSONA = require('../../utils/persona');

module.exports = {
  customId: 'painel_backup',

  async execute(interaction) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: PERSONA.apenasAdmin('exportar o backup do servidor'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const guildId = interaction.guildId;
    const payload = {
      exportado_por: interaction.user.tag,
      exportado_em: new Date().toISOString(),
      servidor: {
        id: guildId,
        nome: interaction.guild.name,
      },
      configuracoes: guildRepo.getSettings(guildId),
      palavras_proibidas: wordFilterRepo.getWords(guildId),
      cargos_por_nivel: levelRoleRepo.getLevelRoles(guildId),
      itens_loja_servidor: economyRepo.getShopItems(guildId),
    };

    const buffer = Buffer.from(JSON.stringify(payload, null, 2), 'utf-8');
    const file = new AttachmentBuilder(buffer, {
      name: `backup-zelo-${guildId}.json`,
    });

    await interaction.reply({
      content:
        '💾 **Backup gerado com sucesso!** Guarde este arquivo `.json` em um local seguro — ele contém todas as configurações, palavras filtradas, cargos por nível e loja do servidor.',
      files: [file],
      flags: MessageFlags.Ephemeral,
    });
  },
};
