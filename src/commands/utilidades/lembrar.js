const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const socialRepo = require('../../database/repositories/socialRepo');
const { criarCartao, criarErro } = require('../../utils/ui');

function parseDuration(str) {
  const match = String(str || '').trim().toLowerCase().match(/^(\d+)\s*(s|m|h|d)$/);
  if (!match) return null;
  const val = parseInt(match[1], 10);
  const mult = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return val * mult[match[2]];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lembrar')
    .setDescription('Define um lembrete pessoal e o Zelo te chama na hora certa!')
    .setDMPermission(false)
    .addStringOption((opt) =>
      opt
        .setName('tempo')
        .setDescription('Em quanto tempo avisar? (ex: 10m, 2h, 1d)')
        .setRequired(false)
    )
    .addStringOption((opt) =>
      opt
        .setName('mensagem')
        .setDescription('Do que o Zelo deve te lembrar?')
        .setMaxLength(300)
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const tempoRaw = interaction.options.getString('tempo');
    const mensagem = interaction.options.getString('mensagem')?.trim();

    if (!tempoRaw || !mensagem) {
      const embed = criarCartao(client, { cor: 'principal' })
        .setTitle('⏰ Lembretes do Zelo • /lembrar')
        .setDescription(
          [
            'Nunca mais esqueça de nada! O Zelo te marca exatamente na hora combinada.',
            '',
            '> **Como usar:** `/lembrar tempo:15m mensagem:Tirar a pizza do forno`',
            '> **Formatos aceitos:** `30s`, `15m`, `2h`, `1d`.',
          ].join('\n')
        );
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    const durationMs = parseDuration(tempoRaw);
    if (!durationMs || durationMs < 10_000 || durationMs > 30 * 24 * 60 * 60 * 1000) {
      return interaction.reply({
        embeds: [
          criarErro(
            client,
            'Formato de tempo inválido',
            'Use um intervalo entre **10 segundos** (`10s`) e **30 dias** (`30d`).',
            { dica: 'Exemplos válidos: `10m` (10 minutos), `2h` (2 horas) ou `1d` (1 dia).' }
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }

    const remindAt = Date.now() + durationMs;
    socialRepo.createReminder({
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      userId: interaction.user.id,
      message: mensagem,
      remindAt,
    });

    const ts = Math.floor(remindAt / 1000);
    const embed = criarCartao(client, { cor: 'sucesso' })
      .setTitle('⏰ Lembrete Agendado!')
      .setDescription(
        [
          `Pode deixar comigo, ${interaction.user}!`,
          `> 📝 **Lembrar de:** ${mensagem}`,
          `> 🕒 **Quando:** <t:${ts}:F> (<t:${ts}:R>)`,
        ].join('\n')
      );

    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  },
};
