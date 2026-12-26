const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const wordFilterRepo = require('../../database/repositories/wordFilterRepo');
const { criarCartao, criarSucesso, criarAviso } = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('filtro-palavras')
    .setDescription('Gerencia a lista de palavras proibidas pelo AutoMod.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('adicionar')
        .setDescription('Adiciona uma palavra ou termo à lista negra do servidor.')
        .addStringOption((opt) =>
          opt
            .setName('palavra')
            .setDescription('Palavra/expressão que será bloqueada.')
            .setRequired(true)
            .setMinLength(2)
            .setMaxLength(50)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remover')
        .setDescription('Remove uma palavra da lista negra.')
        .addStringOption((opt) =>
          opt
            .setName('palavra')
            .setDescription('Palavra para liberar.')
            .setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('listar')
        .setDescription('Mostra todas as palavras proibidas cadastradas.')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'adicionar') {
      const word = interaction.options.getString('palavra', true);
      const added = wordFilterRepo.addWord(interaction.guildId, word);
      return interaction.reply({
        embeds: [
          added
            ? criarSucesso(
                interaction.client,
                'Termo Bloqueado no AutoMod',
                `A palavra \`${word.toLowerCase()}\` agora é apagada automaticamente se aparecer no chat.`,
                { dica: 'Use /filtro-palavras listar para ver todos os termos ativos.' }
              )
            : criarAviso(interaction.client, 'Já está na lista', `O termo \`${word.toLowerCase()}\` já estava bloqueado.`),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const word = interaction.options.getString('palavra', true);
      const removed = wordFilterRepo.removeWord(interaction.guildId, word);
      return interaction.reply({
        embeds: [
          removed
            ? criarSucesso(interaction.client, 'Termo Liberado', `A palavra \`${word.toLowerCase()}\` foi removida do filtro.`)
            : criarAviso(interaction.client, 'Termo não encontrado', `A palavra \`${word.toLowerCase()}\` não estava cadastrada no filtro.`),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const words = wordFilterRepo.getWords(interaction.guildId);
    const embed = criarCartao(interaction.client, {
      cor: 'alerta',
      rodapeExtra: `Total: ${words.length} termo(s) bloqueado(s) • Também gerenciável no Painel Web`,
    })
      .setTitle('🚫 Filtro de Palavras do AutoMod')
      .setDescription(
        words.length > 0
          ? `Mensagens contendo qualquer termo abaixo são apagadas automaticamente:\n\n${words.map((w) => `\`${w}\``).join(' • ')}`
          : 'Nenhuma palavra cadastrada no momento.\n\n> 💡 Use `/filtro-palavras adicionar palavra:termo` para proteger o chat.'
      );

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
