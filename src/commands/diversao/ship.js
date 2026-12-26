const { SlashCommandBuilder, AttachmentBuilder } = require('discord.js');
const { Resvg } = require('@resvg/resvg-js');
const { criarCartao } = require('../../utils/ui');

function escXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function calcShipPercent(id1, id2) {
  const pair = [id1, id2].sort().join(':');
  let hash = 0;
  for (let i = 0; i < pair.length; i += 1) {
    hash = (hash * 31 + pair.charCodeAt(i)) % 100000;
  }
  return hash % 101;
}

function shipVerdict(pct) {
  if (pct >= 90) return '🌠 Constelação perfeita! Já podem usar /casar sob as estrelas!';
  if (pct >= 70) return '💖 Sintonia estelar fortíssima! Casal aprovado pelo Observatório!';
  if (pct >= 50) return '✨ As estrelas estão se alinhando! Um cafezinho resolve o resto.';
  if (pct >= 25) return '😅 Órbitas meio distantes... mas nunca diga nunca!';
  return '🧊 Melhor ficarem só na resenha da galáxia mesmo!';
}

function renderShipCardPng(name1, name2, pct, coupleName) {
  const barW = Math.round((pct / 100) * 360);
  const accent = pct >= 70 ? '#ec4899' : pct >= 40 ? '#f59e0b' : '#38bdf8';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="460" height="190" viewBox="0 0 460 190">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#1e1b4b"/>
          <stop offset="55%" stop-color="#3b0764"/>
          <stop offset="100%" stop-color="#831843"/>
        </linearGradient>
        <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#f43f5e"/>
          <stop offset="100%" stop-color="#facc15"/>
        </linearGradient>
      </defs>
      <rect width="460" height="190" rx="18" fill="url(#bg)"/>
      <rect x="10" y="10" width="440" height="170" rx="14" fill="#0f172a" fill-opacity="0.52" stroke="${accent}" stroke-opacity="0.45" stroke-width="2"/>

      <text x="112" y="64" text-anchor="middle" fill="#ffffff" font-size="18" font-weight="800" font-family="sans-serif">${escXml(name1.slice(0, 14))}</text>
      <text x="348" y="64" text-anchor="middle" fill="#ffffff" font-size="18" font-weight="800" font-family="sans-serif">${escXml(name2.slice(0, 14))}</text>

      <!-- Coração central com porcentagem -->
      <circle cx="230" cy="64" r="34" fill="${accent}" fill-opacity="0.22" stroke="${accent}" stroke-width="3"/>
      <text x="230" y="72" text-anchor="middle" fill="#ffffff" font-size="24" font-weight="900" font-family="sans-serif">${pct}%</text>

      <text x="230" y="118" text-anchor="middle" fill="#fbcfe8" font-size="13.5" font-weight="700" font-family="sans-serif">Ship: ${escXml(coupleName)}</text>

      <!-- Barra de compatibilidade -->
      <rect x="50" y="134" width="360" height="18" rx="9" fill="#1e293b"/>
      <rect x="50" y="134" width="${Math.max(12, barW)}" height="18" rx="9" fill="url(#bar)"/>
    </svg>
  `;

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 460 } });
  return Buffer.from(resvg.render().asPng());
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ship')
    .setDescription('Calcula a compatibilidade entre duas pessoas com cartão visual exclusivo!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt.setName('pessoa1').setDescription('Primeira pessoa (padrão: você).').setRequired(false)
    )
    .addUserOption((opt) =>
      opt.setName('pessoa2').setDescription('Segunda pessoa (padrão: alguém aleatório).').setRequired(false)
    ),

  async execute(interaction, client) {
    let u1 = interaction.options.getUser('pessoa1') || interaction.user;
    let u2 = interaction.options.getUser('pessoa2');

    if (!u2) {
      if (u1.id !== interaction.user.id) {
        u2 = u1;
        u1 = interaction.user;
      } else {
        const pool = interaction.guild.members.cache
          .filter((m) => !m.user.bot && m.id !== interaction.user.id)
          .map((m) => m.user);
        u2 = pool.length ? pool[Math.floor(Math.random() * pool.length)] : client.user;
      }
    }

    const pct = calcShipPercent(u1.id, u2.id);
    const n1 = u1.username;
    const n2 = u2.username;
    const coupleName =
      n1.slice(0, Math.ceil(n1.length / 2)) + n2.slice(Math.floor(n2.length / 2));

    const png = renderShipCardPng(n1, n2, pct, coupleName);
    const file = new AttachmentBuilder(png, { name: 'ship.png' });

    const embed = criarCartao(client, {
      cor: pct >= 70 ? 'ouro' : 'principal',
      rodapeExtra: `Observatório do Zelo • Ship: ${coupleName}`,
    })
      .setTitle(`💘 Mapa Astral do Ship • ${pct}%`)
      .setDescription(`${u1} + ${u2}\n> ${shipVerdict(pct)}`)
      .setImage('attachment://ship.png');

    return interaction.reply({ embeds: [embed], files: [file] });
  },
};
