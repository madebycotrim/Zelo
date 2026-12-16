const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const { criarCartao } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');
const PERSONA = require('../../utils/persona');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('prefixo')
    .setDescription('Mostra ou altera o prefixo de comandos do Zelo neste servidor.')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('novo')
        .setDescription('Novo prefixo do servidor (1 a 5 caracteres, sem espaços — ex: z!, ?, ., $).')
        .setMinLength(1)
        .setMaxLength(5)
    )
    .addBooleanOption((opt) =>
      opt
        .setName('resetar')
        .setDescription('Voltar o prefixo deste servidor para o padrão (!).')
    ),

  async execute(interaction, client) {
    const novoRaw = interaction.options.getString('novo');
    const resetar = interaction.options.getBoolean('resetar') || false;
    const settings = guildRepo.getSettings(interaction.guild.id);
    const currentPrefix = settings.prefix || '!';

    // Apenas visualizar o prefixo atual (qualquer membro pode usar)
    if (!novoRaw && !resetar) {
      const embed = criarCartao(client, {
        cor: 'principal',
        rodapeExtra: `Servidor: ${interaction.guild.name}`,
      })
        .setTitle(`${emoji('feliz')} Prefixo do Zelo neste servidor`)
        .setDescription(
          [
            `O prefixo atual aqui é: **\`${currentPrefix}\`**`,
            '',
            `> Exemplos: \`${currentPrefix}ajuda\`, \`${currentPrefix}monstro\`, \`${currentPrefix}limpar 15\`, \`${currentPrefix}zelo\`, \`${currentPrefix}diario\`, \`${currentPrefix}saldo\`, \`${currentPrefix}rank\`, \`${currentPrefix}ping\`.`,
            `> Administradores podem trocar usando \`/prefixo novo:z!\` ou \`${currentPrefix}prefixo z!\`.`,
          ].join('\n')
        );

      return interaction.reply({ embeds: [embed] });
    }

    // Alterar ou resetar exige Gerenciar Servidor ou Administrador
    if (
      !interaction.member.permissions.has(PermissionFlagsBits.ManageGuild) &&
      !interaction.member.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      return interaction.reply({
        content: PERSONA.semPermissao('Gerenciar Servidor'),
        flags: MessageFlags.Ephemeral,
      });
    }

    if (resetar) {
      guildRepo.updateSettings(interaction.guild.id, { prefix: '!' });
      const embed = criarCartao(client, { cor: 'sucesso' })
        .setTitle(`${emoji('escudo')} Prefixo Restaurado!`)
        .setDescription(
          `O prefixo deste servidor voltou para o padrão: **\`!\`**\nExemplo: \`!ajuda\` ou \`!monstro\`.`
        );
      return interaction.reply({ embeds: [embed] });
    }

    const cleaned = novoRaw.trim().replace(/\s+/g, '');
    if (!cleaned || cleaned.length > 5) {
      return interaction.reply({
        content: '❌ Escolha um prefixo entre **1 e 5 caracteres** sem espaços (ex: `!`, `z!`, `?`, `.`, `$`).',
        flags: MessageFlags.Ephemeral,
      });
    }

    guildRepo.updateSettings(interaction.guild.id, { prefix: cleaned });

    const embed = criarCartao(client, { cor: 'sucesso' })
      .setTitle(`${emoji('festa')} Prefixo Atualizado!`)
      .setDescription(
        [
          `Prefixo de **${interaction.guild.name}** alterado de \`${currentPrefix}\` para **\`${cleaned}\`**!`,
          '',
          `> Teste agora: \`${cleaned}ajuda\`, \`${cleaned}monstro\`, \`${cleaned}limpar 10\`, \`${cleaned}ping\`.`,
        ].join('\n')
      );

    return interaction.reply({ embeds: [embed] });
  },
};
