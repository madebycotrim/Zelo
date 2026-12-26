const {
  SlashCommandBuilder,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const db = require('../../database/db');
const { criarCartao } = require('../../utils/ui');

function collectUserData(guildId, userId) {
  const level = db
    .prepare('SELECT xp, level FROM levels WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
  const economy = db
    .prepare('SELECT wallet, bank FROM economy WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
  const profile = db
    .prepare('SELECT bio, reputation, equipped_title FROM user_profiles WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
  const birthday = db
    .prepare('SELECT day, month FROM birthdays WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
  const pet = db
    .prepare('SELECT name, color, level, xp, wins FROM user_pets WHERE user_id = ?')
    .get(userId);
  const afk = db
    .prepare('SELECT reason, since FROM afk_users WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
  const infractionsCount =
    db
      .prepare('SELECT COUNT(*) AS c FROM infractions WHERE guild_id = ? AND user_id = ?')
      .get(guildId, userId)?.c || 0;

  return {
    exportado_em: new Date().toISOString(),
    servidor_id: guildId,
    usuario_id: userId,
    progresso: level || null,
    economia_ficticia: economy || null,
    perfil: profile || null,
    aniversario: birthday || null,
    monstrinho: pet || null,
    afk: afk || null,
    total_infracoes_servidor: infractionsCount,
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('privacidade')
    .setDescription('Consulte, exporte ou exclua seus dados no Zelo (LGPD — Art. 18).')
    .addStringOption((opt) =>
      opt
        .setName('acao')
        .setDescription('O que deseja fazer com seus dados')
        .addChoices(
          { name: 'Ver resumo dos meus dados', value: 'ver' },
          { name: 'Exportar meus dados (.json)', value: 'exportar' },
          { name: 'Excluir meus dados pessoais', value: 'excluir' }
        )
    ),

  async execute(interaction) {
    const acao = interaction.options.getString('acao') || 'ver';
    const guildId = interaction.guildId;
    const userId = interaction.user.id;
    const webUrl = (process.env.WEB_URL || 'http://localhost:3000').replace(/\/$/, '');

    if (acao === 'exportar') {
      const payload = collectUserData(guildId, userId);
      const buf = Buffer.from(JSON.stringify(payload, null, 2), 'utf-8');
      const file = new AttachmentBuilder(buf, {
        name: `dados-zelo-${userId}.json`,
      });

      return interaction.reply({
        content:
          '📦 Aqui está a exportação completa dos seus dados armazenados pelo **Observatório do Zelo** (Art. 18, V da LGPD).',
        files: [file],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (acao === 'excluir') {
      db.prepare('DELETE FROM user_profiles WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
      db.prepare('DELETE FROM birthdays WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
      db.prepare('DELETE FROM economy WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
      db.prepare('DELETE FROM levels WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
      db.prepare('DELETE FROM afk_users WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
      db.prepare('DELETE FROM user_pets WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM marriages WHERE guild_id = ? AND (user1_id = ? OR user2_id = ?)').run(
        guildId,
        userId,
        userId
      );

      const delEmbed = criarCartao(interaction.client, {
        cor: 'sucesso',
        rodapeExtra: 'Conformidade LGPD & ECA Digital',
      })
        .setTitle('🧹 Dados Pessoais Excluídos (LGPD)')
        .setDescription(
          [
            'Seus dados opcionais e de progresso neste servidor (**perfil, biografia, aniversário, moedas fictícias, XP, AFK, casamento simbólico e monstrinho**) foram removidos do banco de dados.',
            '',
            '> *Nota legal (Art. 7º, IX da LGPD):* eventuais registros de moderação/infrações do servidor permanecem sob responsabilidade dos administradores para segurança da comunidade.',
          ].join('\n')
        );

      return interaction.reply({
        embeds: [delEmbed],
        flags: MessageFlags.Ephemeral,
      });
    }

    // Padrão: ver resumo
    const data = collectUserData(guildId, userId);
    const embed = criarCartao(interaction.client, {
      cor: 'ouro',
      rodapeExtra: 'LGPD (Lei 13.709/18) • Marco Civil • ECA Digital',
    })
      .setTitle('🔐 Seus Dados e Privacidade (LGPD)')
      .setDescription(
        'O **Observatório do Zelo** armazena apenas o mínimo necessário para operar os recursos do servidor — **sem senhas, e-mails, dados sensíveis ou anúncios**.'
      )
      .addFields(
        {
          name: '⭐ Nível & XP',
          value: data.progresso ? `Nv. ${data.progresso.level} (${data.progresso.xp} XP)` : 'Sem registro',
          inline: true,
        },
        {
          name: '🪙 Moedas Fictícias',
          value: data.economia_ficticia
            ? `${(data.economia_ficticia.wallet + data.economia_ficticia.bank).toLocaleString('pt-BR')}`
            : 'Sem registro',
          inline: true,
        },
        {
          name: '🎂 Aniversário',
          value: data.aniversario ? `${data.aniversario.day}/${data.aniversario.month}` : 'Não cadastrado',
          inline: true,
        },
        {
          name: '🥚 Monstrinho',
          value: data.monstrinho ? `${data.monstrinho.name} (Nv. ${data.monstrinho.level})` : 'Nenhum',
          inline: true,
        },
        {
          name: '🛡️ Registros de Moderação',
          value: `${data.total_infracoes_servidor}`,
          inline: true,
        },
        {
          name: '📜 Seus Direitos (Art. 18)',
          value: '> 📦 `/privacidade acao:Exportar` — baixar tudo em `.json`\n> 🧹 `/privacidade acao:Excluir` — apagar seus dados pessoais',
          inline: false,
        }
      );

    const linksRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setLabel('Política de Privacidade')
        .setEmoji('🔐')
        .setStyle(ButtonStyle.Link)
        .setURL(`${webUrl}/privacidade`),
      new ButtonBuilder()
        .setLabel('Termos de Serviço')
        .setEmoji('📜')
        .setStyle(ButtonStyle.Link)
        .setURL(`${webUrl}/termos`)
    );

    return interaction.reply({
      embeds: [embed],
      components: [linksRow],
      flags: MessageFlags.Ephemeral,
    });
  },
};
