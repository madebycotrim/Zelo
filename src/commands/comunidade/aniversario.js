const {
  SlashCommandBuilder,
  MessageFlags,
} = require('discord.js');
const birthdayRepo = require('../../database/repositories/birthdayRepo');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');

const MONTHS = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('aniversario')
    .setDescription('Cadastre seu aniversário para o Zelo dar parabéns no dia ou veja os próximos!')
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('definir')
        .setDescription('Salva o dia e mês do seu aniversário.')
        .addIntegerOption((opt) =>
          opt
            .setName('dia')
            .setDescription('Dia do nascimento (1 a 31).')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(31)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('mes')
            .setDescription('Mês do nascimento (1 a 12).')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(12)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('proximos')
        .setDescription('Lista os aniversariantes cadastrados no servidor.')
    )
    .addSubcommand((sub) =>
      sub
        .setName('remover')
        .setDescription('Remove seu aniversário da lista do servidor.')
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'definir') {
      const day = interaction.options.getInteger('dia', true);
      const month = interaction.options.getInteger('mes', true);

      // Validação simples de dias por mês
      const maxDays = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
      if (day > maxDays) {
        return interaction.reply({
          content: `💙 Opa! O mês ${month} não tem ${day} dias — confere a data aí!`,
          flags: MessageFlags.Ephemeral,
        });
      }

      birthdayRepo.setBirthday(interaction.guildId, interaction.user.id, day, month);
      const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;

      return interaction.reply({
        content: `🎂 Anotei no mapa estelar do Observatório! Vou comemorar seu aniversário no dia **${formatted}**!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const removed = birthdayRepo.removeBirthday(
        interaction.guildId,
        interaction.user.id
      );
      return interaction.reply({
        content: removed
          ? '💙 Tudo certo! Apaguei seu aniversário da minha agenda.'
          : '💙 Você ainda não tinha nenhum aniversário cadastrado por aqui.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const list = birthdayRepo.getGuildBirthdays(interaction.guildId);
    if (list.length === 0) {
      return interaction.reply({
        content: '🎂 Ninguém cadastrou o aniversário ainda! Seja o primeiro com `/aniversario definir`.',
      });
    }

    const lines = list.slice(0, 20).map((b) => {
      const d = String(b.day).padStart(2, '0');
      return `> 🎂 **${d} de ${MONTHS[b.month - 1]}** — <@${b.user_id}>`;
    });

    const embed = criarCartao(interaction.client, {
      cor: 'ouro',
      rodapeExtra: 'Observatório do Zelo • Cadastre o seu com /aniversario definir',
    })
      .setAuthor({
        name: `Calendário Estelar de Aniversários • ${interaction.guild.name}`,
        iconURL: interaction.guild.iconURL({ size: 128 }) || undefined,
      })
      .setDescription(lines.join('\n'));

    const files = anexarTemaZelo(embed, 'festeiro');
    await interaction.reply({ embeds: [embed], files });
  },
};
