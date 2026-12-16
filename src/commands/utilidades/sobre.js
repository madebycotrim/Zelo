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

    const embed = criarCartao(client, { cor: 'principal' })
      .setAuthor({
        name: `${PERSONA.nome} • ${PERSONA.titulo}`,
        iconURL: client.user.displayAvatarURL({ size: 128 }),
      })
      .setThumbnail(client.user.displayAvatarURL({ size: 256 }))
      .setDescription(PERSONA.historia)
      .addFields(
        { name: '🧠 Comandos', value: `\`${client.commands.size}\` em PT-BR`, inline: true },
        { name: '🏰 Servidores', value: `\`${client.guilds.cache.size}\``, inline: true },
        {
          name: '📡 Status',
          value: `🟢 \`${wsPing}ms\` • \`${formatUptime(client.uptime || 0)}\``,
          inline: true,
        },
        {
          name: '🏡 Comece na Vila do Zelo',
          value: '`/monstro` Adotar seu monstrinho  •  `/missoes` Missões diárias  •  `/ajuda` Ver todos os comandos',
          inline: false,
        }
      );

    await interaction.reply({ embeds: [embed] });
  },
};
