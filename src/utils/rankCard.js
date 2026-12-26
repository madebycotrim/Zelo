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
 * Gera um cartão visual PNG 880x280 do perfil/rank do membro no Observatório do Zelo.
 */
async function renderRankCard({
  username,
  title,
  avatarUrl,
  rank,
  level,
  xp,
  neededXp,
  totalCoins,
  reputation,
  messages,
  accentHex = '#e8be6b',
}) {
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : '#e8be6b';
  const avatarData = avatarUrl ? await fetchAvatarDataUri(avatarUrl) : null;
  const safeUser = escXml(String(username || 'Membro').slice(0, 24));
  const safeTitle = escXml(String(title || 'Observador das Estrelas').slice(0, 38));
  const initials = escXml(String(username || 'Z').slice(0, 2).toUpperCase());

  const safeXp = Math.max(0, Number(xp) || 0);
  const safeNeeded = Math.max(1, Number(neededXp) || 100);
  const pct = Math.min(1, safeXp / safeNeeded);
  const barWidth = Math.max(18, Math.round(548 * pct));
  const coinsLabel = (Number(totalCoins) || 0).toLocaleString('pt-BR');
  const repLabel = (Number(reputation) || 0).toLocaleString('pt-BR');
  const msgsLabel = (Number(messages) || 0).toLocaleString('pt-BR');

  const avatarMarkup = avatarData
    ? `<image href="${avatarData}" x="52" y="54" width="172" height="172" clip-path="url(#rankAvatarClip)" preserveAspectRatio="xMidYMid slice"/>`
    : `<circle cx="138" cy="140" r="86" fill="#152038"/>
       <text x="138" y="156" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="52" font-weight="700" fill="${safeAccent}">${initials}</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="280" viewBox="0 0 880 280">
  <defs>
    <linearGradient id="rbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#060913"/>
      <stop offset="55%" stop-color="#0e172e"/>
      <stop offset="100%" stop-color="#090f20"/>
    </linearGradient>
    <radialGradient id="rglow" cx="18%" cy="48%" r="55%">
      <stop offset="0%" stop-color="${safeAccent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${safeAccent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="xpGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${safeAccent}"/>
      <stop offset="100%" stop-color="#f7dfa4"/>
    </linearGradient>
    <clipPath id="rankAvatarClip">
      <circle cx="138" cy="140" r="84"/>
    </clipPath>
  </defs>

  <rect width="880" height="280" rx="26" fill="url(#rbg)"/>
  <rect width="880" height="280" rx="26" fill="url(#rglow)"/>
  <rect x="8" y="8" width="864" height="264" rx="20" fill="none" stroke="${safeAccent}" stroke-opacity="0.34" stroke-width="1.5"/>

  <circle cx="780" cy="245" r="185" fill="none" stroke="${safeAccent}" stroke-opacity="0.14" stroke-width="1.2"/>
  <circle cx="780" cy="245" r="128" fill="none" stroke="#f4efe4" stroke-opacity="0.07" stroke-dasharray="4 7" stroke-width="1"/>
  <circle cx="818" cy="54" r="2.5" fill="${safeAccent}"/>
  <circle cx="690" cy="44" r="1.8" fill="#f4efe4" opacity="0.6"/>

  <!-- Avatar -->
  <circle cx="138" cy="140" r="93" fill="none" stroke="${safeAccent}" stroke-opacity="0.45" stroke-dasharray="5 6" stroke-width="1.6"/>
  <circle cx="138" cy="140" r="86" fill="#0c1222" stroke="${safeAccent}" stroke-width="3"/>
  ${avatarMarkup}

  <!-- Badges de Rank e Nível no topo direito -->
  <rect x="652" y="34" width="90" height="36" rx="18" fill="#131e38" stroke="${safeAccent}" stroke-opacity="0.45"/>
  <text x="697" y="57" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="800" fill="#f7dfa4">#${Number(rank) || 1}</text>

  <rect x="752" y="34" width="94" height="36" rx="18" fill="${safeAccent}" fill-opacity="0.18" stroke="${safeAccent}" stroke-opacity="0.65"/>
  <text x="799" y="57" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="800" fill="${safeAccent}">NV. ${Number(level) || 1}</text>

  <!-- Nome e Título -->
  <text x="268" y="68" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="1.6" fill="${safeAccent}">${safeTitle.toUpperCase()}</text>
  <text x="268" y="114" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="800" fill="#f4efe4">${safeUser}</text>

  <!-- Barra de XP -->
  <text x="268" y="150" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#9aa6bf">PROGRESSO DE EXPERIÊNCIA</text>
  <text x="816" y="150" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="#f4efe4">${safeXp.toLocaleString('pt-BR')} / ${safeNeeded.toLocaleString('pt-BR')} XP</text>

  <rect x="268" y="162" width="548" height="18" rx="9" fill="#121b33" stroke="#f4efe4" stroke-opacity="0.12"/>
  <rect x="268" y="162" width="${barWidth}" height="18" rx="9" fill="url(#xpGrad)"/>

  <!-- 3 Métricas na base -->
  <rect x="268" y="200" width="174" height="48" rx="12" fill="#0d152a" stroke="#f4efe4" stroke-opacity="0.1"/>
  <text x="284" y="219" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="1" fill="#9aa6bf">MOEDAS</text>
  <text x="284" y="239" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="800" fill="#f7dfa4">${coinsLabel}</text>

  <rect x="455" y="200" width="174" height="48" rx="12" fill="#0d152a" stroke="#f4efe4" stroke-opacity="0.1"/>
  <text x="471" y="219" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="1" fill="#9aa6bf">REPUTAÇÃO</text>
  <text x="471" y="239" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="800" fill="#6d8cff">${repLabel} pts</text>

  <rect x="642" y="200" width="174" height="48" rx="12" fill="#0d152a" stroke="#f4efe4" stroke-opacity="0.1"/>
  <text x="658" y="219" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" letter-spacing="1" fill="#9aa6bf">MENSAGENS</text>
  <text x="658" y="239" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="800" fill="#f4efe4">${msgsLabel}</text>
</svg>`;

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 880 } });
  return resvg.render().asPng();
}

module.exports = { renderRankCard };
