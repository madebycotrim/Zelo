const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const autoResponseRepo = require('../../database/repositories/autoResponseRepo');
const { criarCartao } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('respostas')
    .setDescription('Cria respostas automáticas do Zelo quando alguém digitar uma palavra-chave (ex: ip, site, regras).')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('adicionar')
        .setDescription('Cria ou atualiza uma resposta automática.')
        .addStringOption((opt) =>
          opt
            .setName('gatilho')
            .setDescription('Palavra ou frase exata que dispara a resposta (ex: !ip ou regras).')
            .setRequired(true)
            .setMaxLength(60)
        )
        .addStringOption((opt) =>
          opt
            .setName('resposta')
            .setDescription('Mensagem que o Zelo vai responder automaticamente.')
            .setRequired(true)
            .setMaxLength(1000)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remover')
        .setDescription('Remove uma resposta automática.')
        .addStringOption((opt) =>
          opt
            .setName('gatilho')
            .setDescription('Palavra-chave para remover.')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('listar')
        .setDescription('Lista todas as respostas automáticas configuradas no servidor.')
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'adicionar') {
      const trigger = interaction.options.getString('gatilho', true);
      const response = interaction.options.getString('resposta', true);
      autoResponseRepo.setResponse(interaction.guildId, trigger, response);

      return interaction.reply({
        content: `💙 Combinado! Sempre que alguém digitar \`${trigger.trim().toLowerCase()}\`, eu vou responder automaticamente:\n> ${response}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const trigger = interaction.options.getString('gatilho', true);
      const removed = autoResponseRepo.removeResponse(interaction.guildId, trigger);
      return interaction.reply({
        content: removed
          ? `✅ Gatilho \`${trigger.trim().toLowerCase()}\` removido com sucesso.`
          : `💙 Não encontrei nenhum gatilho chamado \`${trigger.trim().toLowerCase()}\`.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const list = autoResponseRepo.getResponses(interaction.guildId);
    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: `${list.length} resposta(s) configurada(s)`,
    })
      .setAuthor({
        name: `Respostas Automáticas • ${interaction.guild.name}`,
        iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
      })
      .setDescription(
        list.length > 0
          ? list
              .map(
                (r) =>
                  `> **\`${r.trigger_text}\`** → ${r.response_text.slice(0, 120)}`
              )
              .join('\n')
          : '> Nenhuma resposta automática cadastrada ainda. Use `/respostas adicionar`!'
      );

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
