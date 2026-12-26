const { Resvg } = require('@resvg/resvg-js');

function escXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function fetchAvatarDataUri(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const mime = res.headers.get('content-type') || 'image/png';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

/**
 * Gera um cartão PNG 880x280 estilizado do Observatório do Zelo para boas-vindas.
 */
async function renderWelcomeCard({ username, guildName, memberCount, avatarUrl, accentHex = '#e8be6b' }) {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : '#e8be6b';
  const avatarData = avatarUrl ? await fetchAvatarDataUri(avatarUrl) : null;
  const safeUser = escXml(String(username || 'Novo Membro').slice(0, 26));
  const safeGuild = escXml(String(guildName || 'Observatório do Zelo').slice(0, 34));
  const initials = escXml(String(username || 'Z').slice(0, 2).toUpperCase());

  const avatarMarkup = avatarData
    ? `<image href="${avatarData}" x="56" y="54" width="172" height="172" clip-path="url(#avatarClip)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="142" cy="140" r="86" fill="#152038"/>
       <text x="142" y="156" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="52" font-weight="700" fill="${safeAccent}">${initials}</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="280" viewBox="0 0 880 280">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#060913"/>
      <stop offset="55%" stop-color="#0d152a"/>
      <stop offset="100%" stop-color="#090f1f"/>
    </linearGradient>
    <radialGradient id="glow" cx="20%" cy="50%" r="55%">
      <stop offset="0%" stop-color="${safeAccent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${safeAccent}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="avatarClip">
      <circle cx="142" cy="140" r="84"/>
    </clipPath>
  </defs>

  <rect width="880" height="280" rx="26" fill="url(#bg)"/>
  <rect width="880" height="280" rx="26" fill="url(#glow)"/>
  <rect x="8" y="8" width="864" height="264" rx="20" fill="none" stroke="${safeAccent}" stroke-opacity="0.32" stroke-width="1.5"/>

  <!-- Arcos de astrolábio sutis -->
  <circle cx="760" cy="240" r="190" fill="none" stroke="${safeAccent}" stroke-opacity="0.16" stroke-width="1.2"/>
  <circle cx="760" cy="240" r="135" fill="none" stroke="#f4efe4" stroke-opacity="0.08" stroke-dasharray="4 7" stroke-width="1"/>
  <circle cx="804" cy="56" r="2.5" fill="${safeAccent}"/>
  <circle cx="660" cy="48" r="1.8" fill="#f4efe4" opacity="0.6"/>
  <circle cx="725" cy="96" r="2" fill="#6d8cff" opacity="0.8"/>

  <!-- Medalhão do Avatar -->
  <circle cx="142" cy="140" r="93" fill="none" stroke="${safeAccent}" stroke-opacity="0.45" stroke-dasharray="5 6" stroke-width="1.6"/>
  <circle cx="142" cy="140" r="86" fill="#0c1222" stroke="${safeAccent}" stroke-width="3"/>
  ${avatarMarkup}

  <!-- Textos -->
  <text x="272" y="92" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="700" letter-spacing="2.2" fill="${safeAccent}">BEM-VINDO(A) AO SERVIDOR</text>
  <text x="272" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="800" fill="#f4efe4">${safeUser}</text>
  <text x="272" y="188" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="500" fill="#9aa6bf">${safeGuild}</text>

  <rect x="272" y="208" width="196" height="34" rx="17" fill="${safeAccent}" fill-opacity="0.15" stroke="${safeAccent}" stroke-opacity="0.45"/>
  <text x="370" y="230" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="700" fill="#f7dfa4">Membro #${Number(memberCount) || 1}</text>
</svg>`;

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 880 } });
  return resvg.render().asPng();
}

module.exports = { renderWelcomeCard };
