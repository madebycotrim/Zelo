const { SlashCommandBuilder } = require('discord.js');
const PERSONA = require('../../utils/persona');
const { criarCartao } = require('../../utils/ui');

function formatUptime(ms) {
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  return `${days}d ${hours}h ${minutes}m`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('sobre')
    .setDescription('Conheça o Zelo, sua história, missão e sinais vitais no servidor.'),

  async execute(interaction, client) {
    const wsPing = Math.round(client.ws.ping);
    const webUrl = (process.env.WEB_URL || 'http://localhost:3000').replace(/\/$/, '');

    const embed = criarCartao(client, { cor: 'principal' })
      .setAuthor({
        name: `${PERSONA.nome} • ${PERSONA.titulo}`,
        iconURL: client.user.displayAvatarURL({ size: 128 }),
      })
      .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
      .setDescription(PERSONA.historia)
      .addFields(
        { name: '🧠 Comandos', value: `\`${client.commands.size}\` (PT-BR & EN)`, inline: true },
        { name: '🏰 Servidores', value: `\`${client.guilds.cache.size}\``, inline: true },
        {
          name: '📡 Status',
          value: `🟢 \`${wsPing}ms\` • \`${formatUptime(client.uptime || 0)}\``,
          inline: true,
        },
        {
          name: '🔭 Comece no Observatório do Zelo',
          value: [
            '> 🥚 `/monstro` · `/pet` — Chocar seu Ovo Estelar',
            '> 📜 `/missoes` · `/missions` — Missões diárias (+400 moedas)',
            '> 🔐 `/privacidade` · `/privacy` — Seus dados (LGPD)',
            '> 📖 `/ajuda` · `/help` — Todos os comandos em PT-BR & EN',
          ].join('\n'),
          inline: false,
        },
        {
          name: '🌐 Site, Cabine & Painel Web',
          value: `[Observatório](${webUrl}) • [Minha Cabine](${webUrl}/cabine) • [Painel Web](${webUrl}/painel) • [Status](${webUrl}/status)`,
          inline: false,
        }
      );

    await interaction.reply({ embeds: [embed] });
  },
};
