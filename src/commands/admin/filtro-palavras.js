const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const wordFilterRepo = require('../../database/repositories/wordFilterRepo');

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
        content: added
          ? `✅ Palavra \`${word.toLowerCase()}\` adicionada ao filtro do AutoMod.`
          : `⚠️ A palavra \`${word.toLowerCase()}\` já está na lista.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const word = interaction.options.getString('palavra', true);
      const removed = wordFilterRepo.removeWord(interaction.guildId, word);
      return interaction.reply({
        content: removed
          ? `✅ Palavra \`${word.toLowerCase()}\` removida do filtro.`
          : `❌ A palavra \`${word.toLowerCase()}\` não estava cadastrada.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const words = wordFilterRepo.getWords(interaction.guildId);
    const embed = new EmbedBuilder()
      .setColor(0xe67e22)
      .setTitle('🚫 Filtro de Palavras Proibidas')
      .setDescription(
        words.length > 0
          ? words.map((w) => `\`${w}\``).join(', ')
          : 'Nenhuma palavra cadastrada no momento.'
      )
      .setFooter({ text: `Total: ${words.length} termo(s)` })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
