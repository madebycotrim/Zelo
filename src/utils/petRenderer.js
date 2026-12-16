const { Resvg } = require('@resvg/resvg-js');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const { PET_COLORS, PET_GENDERS } = require('./petCatalog');

// Motor Pixel-Art estilo GBA / Tamagotchi moderno (grid 120x65 escalado 4x = 480x260)
const GW = 120;
const GH = 65;
const SCALE = 4;
const OUT_W = GW * SCALE;
const OUT_H = GH * SCALE;

/**
 * Calcula período do dia (horário real) e clima dinâmico (muda a cada 2 horas).
 * @returns {{ period: 'manha'|'dia'|'tarde'|'noite', weather: 'limpo'|'nublado'|'chuva'|'tempestade', skyTop: string, skyBot: string, label: string }}
 */
function getWorldAtmosphere(now = new Date()) {
  const hour = now.getHours();
  let period = 'noite';
  let skyTop = '#0b1224';
  let skyBot = '#1e293b';

  if (hour >= 5 && hour <= 7) {
    period = 'manha';
    skyTop = '#f97316';
    skyBot = '#fde68a';
  } else if (hour >= 8 && hour <= 15) {
    period = 'dia';
    skyTop = '#0284c7';
    skyBot = '#7dd3fc';
  } else if (hour >= 16 && hour <= 18) {
    period = 'tarde';
    skyTop = '#7c3aed';
    skyBot = '#fb923c';
  }

  // Clima muda suavemente a cada bloco de 2 horas
  const slot = Math.floor(now.getTime() / (2 * 3600_000));
  const hash = (slot * 2654435761) >>> 0;
  const roll = hash % 100;
  let weather = 'limpo';
  if (roll < 15) weather = 'tempestade';
  else if (roll < 38) weather = 'chuva';
  else if (roll < 62) weather = 'nublado';

  if (weather === 'nublado') {
    skyTop = period === 'noite' ? '#0f172a' : '#64748b';
    skyBot = period === 'noite' ? '#1e293b' : '#94a3b8';
  } else if (weather === 'chuva' || weather === 'tempestade') {
    skyTop = period === 'noite' ? '#020617' : '#334155';
    skyBot = period === 'noite' ? '#0f172a' : '#475569';
  }

  const labelMap = {
    limpo: period === 'noite' ? '🌙 Noite estrelada' : period === 'tarde' ? '🌇 Fim de tarde' : period === 'manha' ? '🌅 Amanhecer' : '☀️ Dia ensolarado',
    nublado: period === 'noite' ? '☁️ Noite nublada' : '⛅ Céu nublado',
    chuva: '🌧️ Chovendo lá fora',
    tempestade: '⛈️ Tempestade com raios',
  };

  return { period, weather, skyTop, skyBot, label: labelMap[weather] };
}

function renderWeatherOverlay(atmo, f, isIndoor) {
  const t = f;
  if (atmo.weather === 'chuva' || atmo.weather === 'tempestade') {
    const flash = atmo.weather === 'tempestade' && f === 3 ? px(0, 0, GW, GH, '#ffffff', 0.28) : '';
    if (isIndoor) {
      // Chuva caindo só dentro da janela do quarto (x=88..111, y=12..31)
      const r1 = 13 + (t * 4) % 16;
      const r2 = 13 + ((t * 4 + 8) % 16);
      return [
        px(91, r1, 1, 3, '#7dd3fc'),
        px(97, r2, 1, 3, '#bae6fd'),
        px(104, r1, 1, 3, '#7dd3fc'),
        px(108, r2, 1, 3, '#bae6fd'),
        flash,
      ].join('');
    }
    // Chuva cobrindo cenários externos (praia, parque, floresta, sakura)
    const drops = [];
    for (let i = 0; i < 10; i += 1) {
      const dx = (i * 12 + t * 3) % 118;
      const dy = (i * 7 + t * 8) % 48;
      drops.push(px(dx, dy, 1, 4, '#bae6fd', 0.85));
    }
    return drops.join('') + flash;
  }

  if (atmo.weather === 'nublado' && !isIndoor) {
    const shift = (f % 3) * 2;
    return [
      px(10 + shift, 5, 22, 5, '#cbd5e1', 0.78),
      px(14 + shift, 3, 14, 3, '#e2e8f0', 0.78),
      px(68 - shift, 7, 26, 6, '#94a3b8', 0.75),
      px(73 - shift, 5, 16, 3, '#cbd5e1', 0.75),
    ].join('');
  }

  return '';
}

function escXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function px(x, y, w, h, fill, op = 1) {
  const o = op < 1 ? ` opacity="${op}"` : '';
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${o}/>`;
}

/**
 * Desenha uma matriz ASCII de pixels (cada caractere mapeia para uma cor).
 */
function drawSprite(grid, ox, oy, cmap) {
  let out = '';
  for (let r = 0; r < grid.length; r += 1) {
    const row = grid[r];
    for (let c = 0; c < row.length; c += 1) {
      const ch = row[c];
      if (ch === '.' || ch === ' ') continue;
      const color = cmap[ch];
      if (!color) continue;
      out += `<rect x="${ox + c}" y="${oy + r}" width="1" height="1" fill="${color}"/>`;
    }
  }
  return out;
}

function renderPixelBg(bgKey, f) {
  const t = f % 2;

  if (bgKey === 'neve') {
    const f1 = (f * 7) % 44;
    const f2 = (f * 7 + 16) % 44;
    const f3 = (f * 7 + 30) % 44;
    return [
      px(0, 0, 120, 20, '#0f172a'),
      px(0, 20, 120, 25, '#1e3a8a'),
      // Montanhas nevadas
      px(6, 26, 28, 20, '#334155'),
      px(12, 20, 16, 8, '#cbd5e1'),
      px(16, 16, 8, 5, '#f8fafc'),
      px(82, 24, 34, 22, '#334155'),
      px(90, 17, 18, 9, '#cbd5e1'),
      px(95, 13, 8, 5, '#f8fafc'),
      // Boneco de neve fofo à esquerda
      px(16, 39, 8, 7, '#f8fafc'),
      px(17, 34, 6, 5, '#ffffff'),
      px(18, 35, 1, 1, '#0f172a'),
      px(21, 35, 1, 1, '#0f172a'),
      px(20, 36, 3, 1, '#f97316'),
      px(16, 38, 8, 2, '#ef4444'),
      // Pinheiro com neve à direita
      px(96, 28, 12, 18, '#065f46'),
      px(98, 22, 8, 6, '#047857'),
      px(99, 22, 6, 2, '#ffffff'),
      px(97, 28, 10, 2, '#e2e8f0'),
      // Chão de neve
      px(0, 45, 120, 20, '#e2e8f0'),
      px(0, 45, 120, 2, '#ffffff'),
      px(0, 50, 120, 15, '#cbd5e1'),
      // Flocos de neve caindo em tempo real
      px(26, 4 + f1, 2, 2, '#ffffff'),
      px(52, 2 + f2, 2, 2, '#e0f2fe'),
      px(78, 5 + f3, 2, 2, '#ffffff'),
      px(108, 3 + f2, 2, 2, '#ffffff'),
      px(10, 6 + f3, 2, 2, '#e0f2fe'),
    ].join('');
  }

  if (bgKey === 'sakura') {
    const p1 = (f * 6) % 42;
    const p2 = (f * 6 + 18) % 42;
    const p3 = (f * 6 + 32) % 42;
    return [
      px(0, 0, 120, 16, '#fbcfe8'),
      px(0, 16, 120, 16, '#fce7f3'),
      px(0, 32, 120, 14, '#fef3c7'),
      // Sol suave ao fundo
      px(50, 12, 20, 20, '#fef08a', 0.65),
      // Portal Torii japonês à esquerda
      px(10, 16, 26, 3, '#dc2626'),
      px(8, 14, 30, 2, '#991b1b'),
      px(12, 22, 22, 2, '#dc2626'),
      px(14, 19, 3, 27, '#b91c1c'),
      px(29, 19, 3, 27, '#b91c1c'),
      // Árvore Sakura à direita
      px(98, 22, 6, 24, '#78350f'),
      px(84, 8, 30, 14, '#f472b6'),
      px(88, 4, 22, 6, '#f9a8d4'),
      px(90, 12, 18, 6, '#ec4899'),
      // Grama + caminho de pedras
      px(0, 45, 120, 20, '#86efac'),
      px(0, 45, 120, 2, '#4ade80'),
      px(38, 49, 44, 6, '#d6d3d1'),
      // Pétalas caindo
      px(28 + t * 2, 6 + p1, 2, 2, '#f472b6'),
      px(68 - t * 2, 4 + p2, 2, 2, '#fbcfe8'),
      px(88 + t, 8 + p3, 2, 2, '#f472b6'),
      px(48 - t, 10 + p1, 2, 2, '#f9a8d4'),
    ].join('');
  }

  if (bgKey === 'doces') {
    const c1 = t ? '#f472b6' : '#facc15';
    const c2 = t ? '#38bdf8' : '#a855f7';
    return [
      px(0, 0, 120, 20, '#f9a8d4'),
      px(0, 20, 120, 25, '#fbcfe8'),
      // Nuvens de algodão-doce
      px(18 + t, 8, 18, 5, '#ffffff'),
      px(22 + t, 6, 10, 3, '#ffffff'),
      px(84 - t, 10, 18, 5, '#ffffff'),
      // Pirulito gigante esquerdo
      px(16, 26, 2, 20, '#ffffff'),
      px(11, 16, 12, 12, '#ec4899'),
      px(13, 18, 8, 8, '#fde047'),
      px(15, 20, 4, 4, '#38bdf8'),
      // Pirulito gigante direito
      px(100, 24, 2, 22, '#ffffff'),
      px(95, 14, 12, 12, '#38bdf8'),
      px(97, 16, 8, 8, '#ffffff'),
      px(99, 18, 4, 4, '#f472b6'),
      // Chão de glacê + granulados
      px(0, 45, 120, 20, '#fde68a'),
      px(0, 45, 120, 4, '#f472b6'),
      px(12, 46, 4, 2, c1),
      px(36, 47, 4, 2, c2),
      px(72, 46, 4, 2, c1),
      px(96, 47, 4, 2, c2),
    ].join('');
  }

  if (bgKey === 'vulcao') {
    const spark1 = 36 - (f * 5) % 28;
    const spark2 = 40 - ((f * 5 + 14) % 28);
    return [
      px(0, 0, 120, 20, '#1c1917'),
      px(0, 20, 120, 25, '#450a0a'),
      // Vulcão ao fundo
      px(68, 16, 42, 30, '#292524'),
      px(76, 8, 26, 10, '#292524'),
      px(82, 8, 14, 4, '#f97316'),
      px(85, 9, 8, 2, '#fde047'),
      // Fluxo de lava escorrendo
      px(86, 12, 5, 34, '#ef4444'),
      px(87, 12, 2, 34, t ? '#facc15' : '#f97316'),
      // Rocha vulcânica esquerda
      px(4, 28, 22, 18, '#292524'),
      px(8, 22, 14, 6, '#44403c'),
      // Chão de obsidiana + rio de lava
      px(0, 45, 120, 20, '#1c1917'),
      px(0, 45, 120, 2, '#7c2d12'),
      px(0, 52, 120, 4, t ? '#ef4444' : '#f97316'),
      // Faíscas subindo
      px(24, spark1, 2, 2, '#fde047'),
      px(84, spark2, 2, 2, '#f97316'),
      px(102, spark1 + 4, 2, 2, '#fde047'),
    ].join('');
  }

  if (bgKey === 'castelo') {
    const flame = t ? '#fde047' : '#f97316';
    return [
      px(0, 0, 120, 45, '#1e293b'),
      // Pedras da parede
      px(0, 12, 120, 1, '#0f172a'),
      px(0, 24, 120, 1, '#0f172a'),
      px(0, 36, 120, 1, '#0f172a'),
      // Vitral central colorido
      px(50, 8, 20, 24, '#312e81'),
      px(52, 10, 7, 9, '#3b82f6'),
      px(61, 10, 7, 9, '#ec4899'),
      px(52, 21, 7, 9, '#facc15'),
      px(61, 21, 7, 9, '#22c55e'),
      px(50, 7, 20, 2, '#facc15'),
      // Tochas animadas nas paredes
      px(18, 22, 3, 10, '#78350f'),
      px(17, 16, 5, 6, '#ef4444'),
      px(18, 17, 3, 4, flame),
      px(99, 22, 3, 10, '#78350f'),
      px(98, 16, 5, 6, '#ef4444'),
      px(99, 17, 3, 4, flame),
      // Piso de mármore + tapete vermelho real
      px(0, 45, 120, 20, '#334155'),
      px(0, 45, 120, 2, '#64748b'),
      px(30, 45, 60, 20, '#991b1b'),
      px(32, 45, 2, 20, '#facc15'),
      px(86, 45, 2, 20, '#facc15'),
    ].join('');
  }

  if (bgKey === 'praia') {
    return [
      px(0, 0, 120, 14, '#0284c7'),
      px(0, 14, 120, 14, '#0ea5e9'),
      px(0, 28, 120, 10, '#7dd3fc'),
      // Sol pixelado
      px(98, 6, 10, 10, '#fde047'),
      px(96, 8, 14, 6, '#fde047'),
      px(100, 4, 6, 14, '#fde047'),
      px(100, 8, 6, 6, '#fef9c3'),
      // Nuvem pixelada
      px(16 + t, 10, 14, 4, '#ffffff'),
      px(19 + t, 8, 8, 2, '#ffffff'),
      // Mar com ondas animadas
      px(0, 36, 120, 12, '#0369a1'),
      px(4 + t * 4, 38, 12, 2, '#38bdf8'),
      px(36 - t * 4, 41, 14, 2, '#38bdf8'),
      px(76 + t * 4, 39, 12, 2, '#38bdf8'),
      // Areia
      px(0, 46, 120, 19, '#fcd34d'),
      px(0, 46, 120, 2, '#fde68a'),
      // Coqueiro à esquerda
      px(10, 26, 4, 24, '#92400e'),
      px(11, 20, 4, 8, '#78350f'),
      px(3, 18, 10, 3, '#15803d'),
      px(13, 16, 11, 3, '#16a34a'),
      px(5, 14, 9, 3, '#22c55e'),
      px(14, 20, 8, 2, '#15803d'),
    ].join('');
  }

  if (bgKey === 'floresta') {
    return [
      px(0, 0, 120, 22, '#022c22'),
      px(0, 22, 120, 24, '#064e3b'),
      // Lua cheia pixel
      px(96, 7, 10, 10, '#fef9c3'),
      px(98, 5, 6, 14, '#fef9c3'),
      px(94, 9, 14, 6, '#fef9c3'),
      // Pinheiros pixelados
      px(10, 24, 14, 24, '#065f46'),
      px(13, 18, 8, 6, '#065f46'),
      px(15, 14, 4, 4, '#047857'),
      px(96, 22, 16, 26, '#065f46'),
      px(100, 16, 8, 6, '#047857'),
      px(102, 12, 4, 4, '#047857'),
      // Grama
      px(0, 45, 120, 20, '#14532d'),
      px(0, 45, 120, 2, '#22c55e'),
      // Vagalumes animados
      px(28, 24 + t * 2, 2, 2, '#bef264'),
      px(86, 30 - t * 2, 2, 2, '#fde047'),
      px(42, 16 - t, 2, 2, '#86efac'),
    ].join('');
  }

  if (bgKey === 'espaco') {
    // 🔭 Observatório Estelar da Vila do Zelo (cúpula aberta + luneta de latão + cosmos!)
    return [
      px(0, 0, 120, 45, '#090d1f'),
      px(0, 14, 120, 20, '#1e1b4b', 0.65),
      // Planeta com anel e estrelas lá fora
      px(18, 10, 12, 12, '#a855f7'),
      px(20, 12, 6, 4, '#c084fc'),
      px(12, 15, 24, 2, '#facc15'),
      px(50, 7, 2, 2, t ? '#ffffff' : '#93c5fd'),
      px(78, 11, 2, 2, t ? '#fde047' : '#ffffff'),
      px(98, 16, 2, 2, '#38bdf8'),
      px(38, 24, 2, 2, '#f472b6'),
      // Pilares de pedra do Observatório + Luneta dourada à direita
      px(0, 0, 8, 45, '#334155'),
      px(112, 0, 8, 45, '#334155'),
      px(94, 34, 4, 11, '#78350f'),
      px(86, 25, 16, 5, '#f59e0b'),
      px(84, 24, 3, 7, '#fde047'),
      // Piso de madeira do observatório
      px(0, 45, 120, 20, '#3b1d0a'),
      px(0, 45, 120, 2, '#92400e'),
      px(24, 49, 72, 8, '#312e81'),
      px(26, 50, 68, 6, '#4f46e5', 0.5),
    ].join('');
  }

  if (bgKey === 'gamer') {
    // ⚙️ Oficina do Inventor da Vila (madeira, engrenagens de latão, pergaminhos e cristais!)
    const crystal = t ? '#38bdf8' : '#facc15';
    return [
      px(0, 0, 120, 45, '#2b1b12'),
      px(0, 0, 120, 4, '#451a03'),
      // Vigas de madeira + lâmpada de cristal pendurada
      px(0, 0, 6, 45, '#451a03'),
      px(114, 0, 6, 45, '#451a03'),
      px(59, 4, 2, 5, '#b45309'),
      px(56, 9, 8, 5, crystal),
      px(52, 7, 16, 10, crystal, 0.14),
      // Quadro de projetos (pergaminho) + engrenagens à esquerda
      px(10, 14, 24, 18, '#fef3c7'),
      px(10, 14, 24, 2, '#92400e'),
      px(10, 30, 24, 2, '#92400e'),
      px(13, 18, 12, 2, '#2563eb'),
      px(13, 22, 16, 2, '#2563eb'),
      px(13, 26, 8, 2, '#b45309'),
      // Prateleira de engrenagens e frascos brilhantes à direita
      px(84, 20, 26, 3, '#78350f'),
      px(86, 13, 7, 7, '#f59e0b'), px(88, 15, 3, 3, '#451a03'),
      px(96, 14, 5, 6, '#38bdf8'),
      px(103, 15, 5, 5, t ? '#facc15' : '#ec4899'),
      // Bancada de madeira da oficina
      px(84, 32, 26, 13, '#78350f'),
      px(84, 30, 26, 3, '#b45309'),
      // Piso de tábuas da oficina
      px(0, 45, 120, 20, '#451a03'),
      px(0, 45, 120, 2, '#92400e'),
      px(26, 49, 68, 8, '#1e3a8a'),
      px(28, 50, 64, 6, '#f59e0b', 0.25),
    ].join('');
  }

  // Padrão: 🏡 Chalé de Madeira da Vila do Zelo adaptado ao horário real + clima na janela!
  const atmo = getWorldAtmosphere();
  const isNight = atmo.period === 'noite';
  const wallBase = isNight ? '#261b29' : atmo.period === 'tarde' ? '#3b2422' : '#3a2820';
  const wallStripe = isNight ? '#2e2133' : atmo.period === 'tarde' ? '#472c28' : '#463126';
  const star1 = t ? '#fde047' : '#ffffff';
  const star2 = t ? '#fbbf24' : '#fde047';

  let windowSky = [
    px(88, 12, 24, 10, atmo.skyTop),
    px(88, 22, 24, 10, atmo.skyBot),
  ];
  if (isNight && atmo.weather === 'limpo') {
    windowSky.push(
      px(103, 14, 5, 5, '#fef08a'),
      px(105, 14, 3, 3, atmo.skyTop),
      px(92, 15, 2, 2, star1),
      px(94, 23, 1, 1, '#93c5fd')
    );
  } else if (!isNight && atmo.weather === 'limpo') {
    windowSky.push(
      px(103, 14, 5, 5, '#fde047'),
      px(90, 17, 8, 3, '#ffffff', 0.85)
    );
  } else if (atmo.weather === 'nublado') {
    windowSky.push(
      px(90, 16, 10, 4, '#cbd5e1'),
      px(98, 20, 11, 4, '#94a3b8')
    );
  }

  return [
    px(0, 0, 120, 45, wallBase),
    // Tábuas verticais aconchegantes do chalé de madeira
    px(0, 0, 10, 45, wallStripe),
    px(20, 0, 10, 45, wallStripe),
    px(40, 0, 10, 45, wallStripe),
    px(60, 0, 10, 45, wallStripe),
    px(80, 0, 10, 45, wallStripe),
    px(100, 0, 10, 45, wallStripe),
    // Vigas de madeira no teto e laterais
    px(0, 0, 120, 4, '#5c2d16'),
    px(0, 0, 4, 45, '#5c2d16'),
    px(116, 0, 4, 45, '#5c2d16'),
    // Cordão de luzinhas quentes da Vila no teto
    px(4, 5, 112, 1, '#78350f'),
    ...(isNight || atmo.weather !== 'limpo'
      ? [
          px(14, 6, 2, 2, star1),
          px(36, 6, 2, 2, star2),
          px(60, 6, 2, 2, star1),
          px(84, 6, 2, 2, star2),
          px(106, 6, 2, 2, star1),
        ]
      : []),
    // Janela de madeira com céu real + telhadinhos iluminados da Vila do Zelo lá fora!
    ...windowSky,
    px(90, 26, 7, 5, isNight ? '#3b1d0a' : '#92400e'),
    px(89, 24, 9, 2, '#b45309'),
    px(92, 27, 2, 2, '#fde047'),
    px(102, 27, 8, 4, isNight ? '#451a03' : '#78350f'),
    px(101, 25, 10, 2, '#b45309'),
    px(105, 28, 2, 2, '#fef08a'),
    px(87, 11, 26, 2, '#78350f'),
    px(87, 31, 26, 2, '#78350f'),
    px(87, 11, 2, 22, '#78350f'),
    px(111, 11, 2, 22, '#78350f'),
    px(99, 12, 2, 20, '#78350f'),
    px(88, 21, 24, 2, '#78350f'),
    // Estante rústica de madeira + livros mágicos + lampião de latão!
    px(8, 24, 18, 21, '#78350f'),
    px(10, 26, 14, 4, '#451a03'),
    px(11, 27, 3, 3, '#ef4444'),
    px(15, 27, 3, 3, '#3b82f6'),
    px(19, 27, 4, 3, '#f59e0b'),
    px(10, 33, 14, 4, '#451a03'),
    px(12, 34, 4, 3, '#10b981'),
    px(18, 34, 4, 3, '#a855f7'),
    // Lampião da Vila em cima da estante
    px(14, 15, 6, 7, isNight || atmo.weather !== 'limpo' ? '#fde047' : '#d97706'),
    px(13, 14, 8, 2, '#92400e'),
    px(13, 22, 8, 2, '#92400e'),
    ...(isNight || atmo.weather !== 'limpo' ? [px(9, 12, 16, 12, '#fde047', 0.18)] : []),
    // Piso de tábuas de carvalho + tapete tecido da Vila
    px(0, 45, 120, 20, '#4a2511'),
    px(0, 45, 120, 2, '#78350f'),
    px(0, 52, 120, 1, '#3b1d0a', 0.5),
    px(0, 59, 120, 1, '#3b1d0a', 0.5),
    px(28, 49, 64, 9, '#1d4ed8'),
    px(30, 50, 60, 7, '#2563eb', 0.6),
    px(28, 49, 64, 1, '#f59e0b', 0.8),
    px(28, 57, 64, 1, '#f59e0b', 0.8),
    renderWeatherOverlay(atmo, f, true),
  ].join('');
}

function renderPixelMonster(pet, action, f) {
  const palette = PET_COLORS[pet.color] || PET_COLORS.azul;
  const isSleeping =
    action === 'sleep' ||
    action === 'sleep_pet' ||
    action === 'hibernate' ||
    Boolean(pet.is_sleeping) ||
    Boolean(pet.is_hibernating);
  const sleepPet = action === 'sleep_pet';
  const hop =
    action === 'play'
      ? [0, -3, -5, -3, 0, -2][f]
      : isSleeping
      ? 0
      : (pet.energy ?? 100) <= 35
      ? [0, 0, 0, -1, 0, 0][f]
      : (pet.happiness ?? 80) >= 90
      ? [0, -1, -3, -1, 0, -2][f]
      : [0, 0, -1, -2, -1, 0][f];

  const ox = 50;
  const oy = 25 + hop;

  // Sombra no chão
  const shadowW = hop < -2 ? 14 : 18;
  const shadow = px(60 - Math.floor(shadowW / 2), 50, shadowW, 3, '#090d1a', 0.48);

  // Estágio 1: Ovo Mágico Pixelado
  if (pet.stage.key === 'ovo') {
    const tiltX = [0, 1, 0, -1, 0, 1][f];
    const eggGrid = [
      '.....OOOOOO.....',
      '...OOBBBBBBBO...',
      '..OBBHHBBBBBB0..',
      '.OBBHHBBBLBBBBO.',
      '.OBBBBBBLLLBBBO.',
      'OBBBLBBBBBBBBSSO',
      'OBBLLLBBBBBBBSSO',
      'OBBBLBBBBBBBSSSO',
      'OBBBBBBBBBBBSSSO',
      '.OBBBBBLLBBSSSO.',
      '.OBBBBLLLLBSSSO.',
      '..OSSSSSSSSSSO..',
      '....OOOOOOOO....',
    ];
    const cmap = {
      O: '#0f172a',
      '0': '#0f172a',
      B: palette.body,
      S: palette.shade,
      L: palette.belly,
      H: palette.horn,
    };
    return shadow + drawSprite(eggGrid, ox + 2 + tiltX, oy + 11, cmap);
  }

  // Motor de Emoções Dinâmicas (combina humor + clima + horário + cenário + personalidade + itens!)
  const atmo = getWorldAtmosphere();
  const blink = f === 4;
  const excited = action.startsWith('play') || action.startsWith('explore');
  const loving = action === 'pet' || action === 'visit';
  const eating = action === 'eat';
  const bathing = action === 'bath';
  const yawning = pet.mood === 'sono' && (f === 2 || f === 3);

  // Calcula emoção contextual no idle para nunca ficar sempre com a mesma cara
  let idleEmotion = 'curioso';
  if (atmo.weather === 'tempestade') {
    idleEmotion = 'assustado';
  } else if (pet.equipped_bg === 'neve' && pet.equipped_outfit !== 'moletom' && pet.equipped_outfit !== 'lenco') {
    idleEmotion = 'frio';
  } else if (atmo.weather === 'chuva') {
    idleEmotion = 'aconchegado';
  } else if (pet.equipped_eyewear === 'escuros' || pet.equipped_hat === 'coroa' || pet.equipped_bg === 'gamer' || pet.equipped_bg === 'praia') {
    idleEmotion = 'confiante';
  } else if ((pet.happiness ?? 85) >= 85 || (pet.equipped_toy && pet.equipped_toy !== 'none')) {
    idleEmotion = 'encantado';
  } else if ((atmo.period === 'noite' && new Date().getHours() >= 23) || (pet.personality === 'dorminhoco' && pet.energy < 75)) {
    idleEmotion = 'sonolento_noite';
  } else if (pet.personality === 'guloso' && pet.hunger < 75) {
    idleEmotion = 'pensando_comida';
  }

  let browRow = '.OBBBBBBBBBBBBBBSSO.';
  let eyeRow1 = '.OBBBWOOBBBBWOOBBBO.';
  let eyeRow2 = '.OBBBOOOBBBBOOOBBBO.';
  let cheekRow = '.OBBPPBBBBBBBBPPSSO.';
  let mouthRow = '..OBBBLLRRRRLLBBBO..';
  let extraFaceSvg = '';
  let showSmileCorners = true;

  if (sleepPet) {
    // 💤🥰 Dormindo e recebendo carinho (sorrisinho doce de olhos fechados + bochechas super coradas!)
    eyeRow1 = '.OBBBBOOBBBBOOBBBBO.';
    eyeRow2 = '.OBBBOBBOBBOBBOBBBO.';
    cheekRow = '.OBPPPBBBBBBBBPPPSO.';
    mouthRow = '..OBBBLLRRRRLLBBBO..';
  } else if (isSleeping) {
    // 😴 Dormindo tranquilo (boquinha respirando)
    showSmileCorners = false;
    eyeRow1 = '.OBBBBBBBBBBBBBBBBO.';
    eyeRow2 = '.OBBBOOOOBBOOOOBBBO.';
    mouthRow = f % 2 === 0 ? '..OBBBLLLOOLLLBBBO..' : '..OBBBLLLLLLLLBBBO..';
  } else if (loving) {
    // 🥰 Carinho / Apaixonado (olhos ^ ^ + bochechas super coradas + sorrisão)
    eyeRow1 = '.OBBBBOOBBBBOOBBBBO.';
    eyeRow2 = '.OBBBOBBOBBOBBOBBBO.';
    cheekRow = '.OBPPPBBBBBBBBPPPSO.';
    mouthRow = '..OBBBLLRRRRLLBBBO..';
  } else if (excited) {
    // 🤩 Empolgado / Brincando / Explorando (olhos com brilho dourado + bocão feliz)
    browRow = '.OBBBOOBBBBBBOOBSSO.';
    eyeRow1 = '.OBBBOOYBBBOOYBBBBO.';
    eyeRow2 = '.OBBBOWOBBBOWOBBBBO.';
    cheekRow = '.OBPPPBBBBBBBBPPPSO.';
    mouthRow = f % 2 === 0 ? '..OBBBLRRRRRRLBBBO..' : '..OBBBLLRRRRLLBBBO..';
  } else if (eating) {
    // 😋 Comendo (olhos fechadinhos de gosto + mastigando animado!)
    eyeRow1 = '.OBBBBOOBBBBOOBBBBO.';
    eyeRow2 = '.OBBBOBBOBBOBBOBBBO.';
    mouthRow = f % 2 === 0 ? '..OBBBLRRRRRRLBBBO..' : '..OBBBLLLOOLLLBBBO..';
  } else if (bathing) {
    // 😆 Banho com espuma (olhos > < apertadinhos + boquinha o)
    showSmileCorners = false;
    eyeRow1 = '.OBBBOOBBBBBBOOBBBO.';
    eyeRow2 = '.OBBBBOBBBBBOBBBBBO.';
    mouthRow = '..OBBBLLLOOLLLBBBO..';
  } else if (pet.mood === 'triste') {
    // 🥺 Triste (sobrancelhas caídas + lágrima brilhante + biquinho)
    showSmileCorners = false;
    browRow = '.OBBBOBBBBBBBBOBSSO.';
    eyeRow1 = '.OBBBOOWBBBOOWBBBBO.';
    eyeRow2 = '.OBBBOCOBBBOCOBBBBO.';
    mouthRow = '..OBBBLLLOOLLLBBBO..';
    extraFaceSvg += px(ox + 5, oy + 14 + (f % 2), 1, 2, '#38bdf8');
    extraFaceSvg += px(ox + 14, oy + 14 + ((f + 1) % 2), 1, 2, '#38bdf8');
  } else if (pet.mood === 'fome') {
    // 🍽️ Com fome (olhos pidões + gotinha de suor/baba)
    showSmileCorners = false;
    browRow = '.OBBBOBBBBBBBBOBSSO.';
    eyeRow1 = '.OBBBOOWBBBOOWBBBBO.';
    eyeRow2 = '.OBBBOOBBBBOOBBBBBO.';
    mouthRow = f % 2 === 0 ? '..OBBBLLLOOLLLBBBO..' : '..OBBBLLLRRLLLBBBO..';
    extraFaceSvg += px(ox + 11, oy + 16 + (f % 2), 1, 2, '#7dd3fc');
  } else if (pet.mood === 'sono') {
    // 🥱 Com sono (pálpebras pesadas + bocejo animado)
    showSmileCorners = false;
    eyeRow1 = '.OBBBOOOOBBOOOOBBBO.';
    eyeRow2 = '.OBBBOOBBBBOOBBBBBO.';
    mouthRow = yawning ? '..OBBBLORRRROLBBBO..' : '..OBBBLLLOOLLLBBBO..';
  } else if (pet.mood === 'sujo') {
    // 😖 Sujinho (olhos > < + manchinhas de lama)
    showSmileCorners = false;
    eyeRow1 = '.OBBBOOBBBBBBOOBBBO.';
    eyeRow2 = '.OBBBBOBBBBBOBBBBBO.';
    mouthRow = '..OBBBLLLOOLLLBBBO..';
    extraFaceSvg += px(ox + 4, oy + 18, 2, 2, '#78350f', 0.75);
    extraFaceSvg += px(ox + 13, oy + 19, 2, 1, '#78350f', 0.75);
  } else if (idleEmotion === 'assustado') {
    // ⛈️ Assustado com a tempestade (olhos arregalados + gotinha de suor)
    showSmileCorners = false;
    browRow = '.OBBBOOBBBBBBOOBSSO.';
    eyeRow1 = '.OBBBWOWBBBWOWBBBBO.';
    eyeRow2 = '.OBBBOWOBBBOWOBBBBO.';
    mouthRow = '..OBBBLLLOOLLLBBBO..';
    extraFaceSvg += px(ox + 15, oy + 10 + (f % 2), 1, 2, '#7dd3fc');
  } else if (idleEmotion === 'frio') {
    // 🥶 Com frio na neve sem agasalho (tremendo!)
    showSmileCorners = false;
    eyeRow1 = '.OBBBOOWBBBOOWBBBBO.';
    eyeRow2 = '.OBBBOOBBBBOOBBBBBO.';
    cheekRow = '.OBBCCBBBBBBBBCCSSO.';
    mouthRow = f % 2 === 0 ? '..OBBBLOLOLOLOBBBO..' : '..OBBBLLLOOLLLBBBO..';
  } else if (idleEmotion === 'aconchegado') {
    // 🌧️ Aconchegado ouvindo a chuva (sorriso sereno + olhinhos suaves)
    eyeRow1 = f === 2 || f === 3 ? '.OBBBBOOBBBBOOBBBBO.' : '.OBBBWOOBBBBWOOBBBO.';
    eyeRow2 = f === 2 || f === 3 ? '.OBBBOBBOBBOBBOBBBO.' : '.OBBBOOOBBBBOOOBBBO.';
    cheekRow = '.OBPPPBBBBBBBBPPPSO.';
    mouthRow = '..OBBBLLRRRRLLBBBO..';
  } else if (idleEmotion === 'confiante') {
    // 😎 Estiloso / Confiante (piscadinha marota ;) nos frames 2-3!)
    if (f === 2 || f === 3) {
      eyeRow1 = '.OBBBWOOBBBBBBBBBBO.';
      eyeRow2 = '.OBBBOOOBBBBOOOBBBO.';
    }
    cheekRow = '.OBPPPBBBBBBBBPPPSO.';
    mouthRow = '..OBBBLLRRRRLLBBBO..';
  } else if (idleEmotion === 'encantado') {
    // 😄 Radiante / Muito Feliz (olhos ^ ^ sorrindo + bochechas coradas + brilho!)
    cheekRow = '.OBPPPBBBBBBBBPPPSO.';
    mouthRow = f % 2 === 0 ? '..OBBBLRRRRRRLBBBO..' : '..OBBBLLRRRRLLBBBO..';
    if (f === 0 || f === 2 || f === 3) {
      eyeRow1 = '.OBBBBOOBBBBOOBBBBO.';
      eyeRow2 = '.OBBBOBBOBBOBBOBBBO.';
    } else if (blink) {
      eyeRow1 = '.OBBBBBBBBBBBBBBBBO.';
      eyeRow2 = '.OBBBOOOOBBOOOOBBBO.';
    } else {
      eyeRow1 = '.OBBBYOOBBBBYOOBBBO.';
      eyeRow2 = '.OBBBOOOBBBBOOOBBBO.';
    }
  } else if (idleEmotion === 'sonolento_noite') {
    // 🥱 Noite tarde / Dorminhoco (bocejo suave nos frames 2-3)
    if (f === 2 || f === 3) {
      showSmileCorners = false;
      eyeRow1 = '.OBBBOOOOBBOOOOBBBO.';
      mouthRow = '..OBBBLORRRROLBBBO..';
    } else if (blink) {
      eyeRow1 = '.OBBBBBBBBBBBBBBBBO.';
      eyeRow2 = '.OBBBOOOOBBOOOOBBBO.';
    }
  } else if (idleEmotion === 'pensando_comida') {
    // 😋 Guloso pensando em lanche (lambendo os lábios!)
    mouthRow = f % 2 === 0 ? '..OBBBLLRRRRLLBBBO..' : '..OBBBLLLRRPLLBBBO..';
  } else {
    // 😊 Contente & Vivo (sorriso claro + olhinhos brilhantes + pisca no 4)
    if (blink) {
      eyeRow1 = '.OBBBBBBBBBBBBBBBBO.';
      eyeRow2 = '.OBBBOOOOBBOOOOBBBO.';
    }
  }

  // Cantinhos do sorriso voltados para cima (◡) quando o monstrinho está feliz/contente!
  if (showSmileCorners) {
    extraFaceSvg += px(ox + 7, oy + 14, 1, 1, '#be123c');
    extraFaceSvg += px(ox + 12, oy + 14, 1, 1, '#be123c');
  }

  const baseGrid = [
    '...OOH........HOO...',
    '..OHHHO..OO..OHHHO..',
    '...OOBBBBBBBBBBOO...',
    '..OBBGGBBBBBBBBBSO..',
    '.OBBBBBBBBBBBBBBSSO.',
    browRow,
    eyeRow1,
    eyeRow2,
    cheekRow,
    mouthRow,
    'OOBBBBLLLLLLLLBBBSOO',
    'OBBBBBLLLLLLLLBBBSSO',
    'OOBBBBLLLLLLLLBBBSOO',
    '..OBBBLLLLLLLLBBSSO.',
    '...OBBBBBBBBBBBSSO..',
    '....OSSSSSSSSSSOO...',
    '....OSSO....OSSO....',
    '....OOOO....OOOO....',
  ];

  const cmap = {
    O: '#0f172a',
    B: palette.body,
    S: palette.shade,
    L: palette.belly,
    H: palette.horn,
    G: '#ffffff',
    W: '#ffffff',
    Y: '#fde047',
    C: '#38bdf8',
    P: pet.gender === 'femea' ? '#fb7185' : '#f43f5e',
    R: '#f43f5e',
  };

  let out = shadow;

  // Rabinho animado atrás do corpo!
  const tailY = oy + 17 + (f % 2 === 0 ? -1 : 1);
  out += px(ox + 18, tailY, 4, 3, palette.shade);
  out += px(ox + 21, tailY - 1, 2, 2, palette.horn);

  // Aura dourada e estrelas orbitando se for Guardião ou Lendário
  if (pet.stage.key === 'lendario') {
    const sx = ox + 10 + Math.round(Math.cos((f / 6) * Math.PI * 2) * 14);
    const sy = oy + 12 + Math.round(Math.sin((f / 6) * Math.PI * 2) * 8);
    out += px(ox - 2, oy + 2, 24, 20, '#facc15', 0.18);
    out += px(sx, sy, 2, 2, '#fef08a');
  } else if (pet.stage.key === 'guardiao') {
    out += px(ox - 1, oy + 4, 22, 18, '#38bdf8', 0.12);
  }

  // Capa ou Asas Mágicas atrás do corpo
  if (pet.equipped_outfit === 'capa') {
    out += px(ox - 1, oy + 12, 22, 9, '#dc2626');
    out += px(ox - 2, oy + 15, 24, 6, '#991b1b');
  } else if (pet.equipped_outfit === 'asas') {
    const flap = f % 2 === 0 ? 0 : -2;
    out += px(ox - 6, oy + 9 + flap, 7, 7, '#a855f7');
    out += px(ox - 4, oy + 11 + flap, 4, 4, '#38bdf8');
    out += px(ox + 19, oy + 9 + flap, 7, 7, '#a855f7');
    out += px(ox + 20, oy + 11 + flap, 4, 4, '#38bdf8');
  }

  // Corpo principal do monstrinho + detalhes de expressão (lágrimas/baba/sujeira)
  out += drawSprite(baseGrid, ox, oy + 6, cmap);
  out += extraFaceSvg;

  // --- Efeitos Visuais Reativos aos 4 Status em Tempo Real ---
  if (!isSleeping && action !== 'bath') {
    const hyg = pet.hygiene ?? 90;
    const hap = pet.happiness ?? 85;
    const hun = pet.hunger ?? 85;

    // 🫧 Higiene baixa: manchas de lama (<= 35%) + ondas de fedor e mosquinhas (<= 20%)!
    if (hyg <= 35) {
      out += px(ox + 4, oy + 17, 2, 2, '#78350f', 0.8);
      out += px(ox + 13, oy + 19, 3, 2, '#78350f', 0.8);
      out += px(ox + 8, oy + 20, 2, 1, '#92400e', 0.75);
    }
    if (hyg <= 20) {
      // Ondas verdes de cheirinho + mosquinhas orbitando!
      const stinkY = oy + 2 - (f % 3);
      out += px(ox + 2, stinkY, 1, 3, '#84cc16', 0.85);
      out += px(ox + 17, stinkY - 1, 1, 3, '#a3e635', 0.85);
      const fly1x = ox - 4 + (f % 3) * 2;
      const fly1y = oy + 7 + (f % 2) * 2;
      const fly2x = ox + 22 - (f % 3) * 2;
      const fly2y = oy + 9 - (f % 2) * 2;
      out += px(fly1x, fly1y, 2, 1, '#0f172a');
      out += px(fly2x, fly2y, 2, 1, '#0f172a');
    } else if (hyg >= 95 && action === 'idle') {
      // Brilhinho de limpinho!
      if (f % 2 === 0) {
        out += px(ox + 2, oy + 9, 1, 1, '#e0f2fe');
        out += px(ox + 16, oy + 15, 1, 1, '#ffffff');
      }
    }

    // 💖 Humor 100% / radiante -> mini coraçãozinho pulando ao lado!
    if (hap >= 95 && action === 'idle' && (f === 1 || f === 2 || f === 3)) {
      out += renderPixelHeart(ox + 21, oy + 6 - f, '#f472b6');
    } else if (hap <= 40 && action === 'idle') {
      // Nuvenzinha cinza de tristeza acima da cabeça
      out += px(ox + 5, oy - 3, 10, 3, '#64748b');
      out += px(ox + 7, oy - 5, 6, 2, '#94a3b8');
      out += px(ox + 8, oy + 1 + (f % 2), 1, 2, '#38bdf8');
    }

    // 🍖 Fome baixa -> balãozinho de pensamento pedindo comida!
    if (hun <= 45 && action === 'idle') {
      out += px(ox - 10, oy + 2, 9, 7, '#ffffff');
      out += px(ox - 1, oy + 8, 2, 2, '#ffffff');
      // Mini maçã dentro do balão de pensamento
      out += px(ox - 7, oy + 4, 4, 4, '#ef4444');
      out += px(ox - 6, oy + 3, 2, 1, '#22c55e');
    }
  }

  // Detalhes de Gênero
  if (pet.gender === 'macho') {
    out += px(ox + 9, oy + 5, 2, 3, palette.body);
    out += px(ox + 10, oy + 4, 2, 2, '#0f172a');
  } else if (pet.gender === 'femea') {
    // Cílios e lacinho lateral fofo
    out += px(ox + 3, oy + 12, 1, 1, '#0f172a');
    out += px(ox + 16, oy + 12, 1, 1, '#0f172a');
    if (pet.equipped_hat === 'none') {
      out += px(ox + 13, oy + 6, 4, 3, '#f472b6');
      out += px(ox + 14, oy + 7, 2, 1, '#be185d');
    }
  } else {
    // Neutro: estrelinha flutuando acima da cabeça
    out += px(ox + 9, oy + 3, 2, 2, '#fde047');
  }

  // Roupas (frente)
  if (pet.equipped_outfit === 'lenco') {
    out += px(ox + 3, oy + 16, 14, 3, '#f59e0b');
    out += px(ox + 8, oy + 18, 4, 3, '#fbbf24');
    out += px(ox + 9, oy + 19, 2, 1, '#fef08a');
  } else if (pet.equipped_outfit === 'moletom') {
    out += px(ox + 3, oy + 16, 14, 6, '#6366f1');
    out += px(ox + 6, oy + 18, 8, 3, '#4338ca');
  } else if (pet.equipped_outfit === 'armadura') {
    out += px(ox + 3, oy + 16, 14, 6, '#cbd5e1');
    out += px(ox + 8, oy + 17, 4, 4, '#38bdf8');
  } else if (pet.equipped_outfit === 'capa') {
    out += px(ox + 4, oy + 16, 12, 2, '#b91c1c');
    out += px(ox + 9, oy + 16, 2, 2, '#facc15');
  } else if (pet.equipped_outfit === 'terno') {
    out += px(ox + 3, oy + 16, 14, 6, '#0f172a');
    out += px(ox + 8, oy + 16, 4, 4, '#ffffff');
    out += px(ox + 9, oy + 17, 2, 3, '#ef4444');
  } else if (pet.equipped_outfit === 'camisa_br') {
    out += px(ox + 3, oy + 16, 14, 6, '#facc15');
    out += px(ox + 3, oy + 16, 14, 1, '#16a34a');
    out += px(ox + 9, oy + 18, 2, 3, '#16a34a');
  } else if (pet.equipped_outfit === 'kimono') {
    out += px(ox + 3, oy + 16, 14, 6, '#f472b6');
    out += px(ox + 3, oy + 19, 14, 2, '#facc15');
    out += px(ox + 8, oy + 16, 4, 3, '#fce7f3');
  }

  // Óculos
  if (pet.equipped_eyewear === 'goggles') {
    out += px(ox + 2, oy + 9, 16, 2, '#78350f');
    out += px(ox + 4, oy + 8, 5, 4, '#fbbf24');
    out += px(ox + 11, oy + 8, 5, 4, '#fbbf24');
    out += px(ox + 5, oy + 9, 2, 1, '#fef9c3');
    out += px(ox + 12, oy + 9, 2, 1, '#fef9c3');
  } else if (pet.equipped_eyewear === 'escuros') {
    out += px(ox + 3, oy + 12, 6, 3, '#0f172a');
    out += px(ox + 11, oy + 12, 6, 3, '#0f172a');
    out += px(ox + 9, oy + 13, 2, 1, '#38bdf8');
    out += px(ox + 4, oy + 12, 2, 1, '#ffffff');
    out += px(ox + 12, oy + 12, 2, 1, '#ffffff');
  }

  // Chapéus
  if (pet.equipped_hat === 'coroa') {
    out += px(ox + 5, oy + 3, 10, 4, '#facc15');
    out += px(ox + 5, oy + 1, 2, 2, '#facc15');
    out += px(ox + 9, oy + 0, 2, 3, '#facc15');
    out += px(ox + 13, oy + 1, 2, 2, '#facc15');
    out += px(ox + 9, oy + 4, 2, 2, '#ef4444');
  } else if (pet.equipped_hat === 'bone') {
    out += px(ox + 4, oy + 4, 12, 4, '#ef4444');
    out += px(ox + 9, oy + 6, 10, 2, '#0f172a');
  } else if (pet.equipped_hat === 'mago') {
    out += px(ox + 2, oy + 6, 16, 2, '#4c1d95');
    out += px(ox + 5, oy + 2, 10, 4, '#5b21b6');
    out += px(ox + 8, oy - 1, 5, 3, '#6d28d9');
    out += px(ox + 9, oy + 3, 2, 2, '#fde047');
  } else if (pet.equipped_hat === 'laco') {
    out += px(ox + 4, oy + 3, 5, 4, '#f472b6');
    out += px(ox + 11, oy + 3, 5, 4, '#f472b6');
    out += px(ox + 9, oy + 4, 2, 2, '#be185d');
  } else if (pet.equipped_hat === 'headset') {
    out += px(ox + 3, oy + 5, 14, 2, '#0f172a');
    out += px(ox + 1, oy + 10, 3, 7, '#22d3ee');
    out += px(ox + 16, oy + 10, 3, 7, '#ec4899');
  } else if (pet.equipped_hat === 'pirata') {
    out += px(ox + 1, oy + 5, 18, 2, '#0f172a');
    out += px(ox + 4, oy + 1, 12, 4, '#1e293b');
    out += px(ox + 9, oy + 2, 2, 2, '#ffffff');
  } else if (pet.equipped_hat === 'aureola') {
    const hy = oy + 1 + (f % 2 === 0 ? 0 : -1);
    out += px(ox + 4, hy, 12, 2, '#fde047');
    out += px(ox + 6, hy + 1, 8, 1, '#f59e0b');
  } else if (pet.equipped_hat === 'sapo') {
    out += px(ox + 3, oy + 4, 14, 4, '#22c55e');
    out += px(ox + 4, oy + 2, 4, 3, '#22c55e');
    out += px(ox + 12, oy + 2, 4, 3, '#22c55e');
    out += px(ox + 5, oy + 3, 2, 1, '#0f172a');
    out += px(ox + 13, oy + 3, 2, 1, '#0f172a');
  } else if (pet.equipped_hat === 'astronauta') {
    out += px(ox + 1, oy + 4, 18, 2, '#e2e8f0');
    out += px(ox + 1, oy + 4, 2, 13, '#e2e8f0');
    out += px(ox + 17, oy + 4, 2, 13, '#e2e8f0');
    out += px(ox + 3, oy + 6, 14, 10, '#38bdf8', 0.25);
  }

  return out;
}

function renderRoomDecor(decor, f) {
  if (!decor || decor === 'none') return '';
  const t = f % 2;

  if (decor === 'planta') {
    return [
      px(28, 41, 8, 6, '#b45309'),
      px(27, 40, 10, 2, '#d97706'),
      px(30, 34, 4, 6, '#16a34a'),
      px(27, 36, 4, 3, '#22c55e'),
      px(33, 35, 4, 3, '#22c55e'),
      px(31, 32, 2, 2, t ? '#f472b6' : '#fde047'),
    ].join('');
  }
  if (decor === 'aquario') {
    const fishX = 27 + (f % 4) * 2;
    return [
      px(24, 35, 16, 11, '#0f172a'),
      px(25, 36, 14, 9, '#0284c7'),
      px(25, 36, 14, 2, '#38bdf8'),
      px(fishX, 40, 3, 2, '#f97316'),
      px(fishX - 1, 40, 1, 2, '#fde047'),
      px(27, 38 - t, 1, 1, '#e0f2fe'),
      px(35, 39 + t, 1, 1, '#e0f2fe'),
    ].join('');
  }
  if (decor === 'arcade') {
    // 🎲 Mesa de Tabuleiro Mágico da Vila (madeira entalhada + cristal brilhante!)
    const scr = t ? '#38bdf8' : '#facc15';
    return [
      px(24, 36, 16, 4, '#92400e'),
      px(26, 40, 3, 7, '#78350f'),
      px(35, 40, 3, 7, '#78350f'),
      px(26, 35, 12, 2, '#fef3c7'),
      px(28, 33, 3, 2, '#ef4444'),
      px(33, 33, 3, 2, scr),
    ].join('');
  }
  if (decor === 'cama') {
    return [
      px(22, 42, 20, 6, '#7c3aed'),
      px(22, 40, 20, 3, '#a78bfa'),
      px(24, 38, 7, 3, '#ffffff'),
    ].join('');
  }
  if (decor === 'trofeu') {
    return [
      px(28, 42, 8, 5, '#475569'),
      px(30, 39, 4, 3, '#f59e0b'),
      px(28, 34, 8, 5, '#facc15'),
      px(29, 35, 2, 2, t ? '#ffffff' : '#fef08a'),
    ].join('');
  }
  if (decor === 'arvore') {
    return [
      px(30, 42, 4, 5, '#78350f'),
      px(25, 36, 14, 6, '#15803d'),
      px(27, 31, 10, 5, '#16a34a'),
      px(29, 27, 6, 4, '#22c55e'),
      px(31, 25, 2, 2, '#fde047'),
      px(28, 38, 2, 2, t ? '#ef4444' : '#38bdf8'),
      px(34, 34, 2, 2, t ? '#fde047' : '#ec4899'),
      px(31, 39, 2, 2, t ? '#38bdf8' : '#fde047'),
    ].join('');
  }
  return '';
}

function renderRoomToy(toy, f) {
  if (!toy || toy === 'none') return '';
  const hop = f % 2 === 0 ? 0 : -1;

  if (toy === 'patinho') {
    return [
      px(82, 44 + hop, 7, 4, '#facc15'),
      px(83, 41 + hop, 5, 4, '#fde047'),
      px(81, 42 + hop, 2, 2, '#f97316'),
      px(84, 42 + hop, 1, 1, '#0f172a'),
    ].join('');
  }
  if (toy === 'bola') {
    return [
      px(82, 43 + hop, 6, 6, '#ffffff'),
      px(84, 44 + hop, 2, 2, '#0f172a'),
      px(82, 47 + hop, 2, 2, '#0f172a'),
      px(86, 46 + hop, 2, 2, '#0f172a'),
    ].join('');
  }
  if (toy === 'pelucia') {
    return [
      px(82, 43, 7, 6, '#b45309'),
      px(83, 39, 5, 4, '#d97706'),
      px(82, 38, 2, 2, '#b45309'),
      px(87, 38, 2, 2, '#b45309'),
      px(84, 40, 1, 1, '#0f172a'),
      px(86, 40, 1, 1, '#0f172a'),
      px(84, 44, 3, 3, '#fde68a'),
    ].join('');
  }
  if (toy === 'drone') {
    // ✨ Vagalume Mecânico da Oficina do Inventor!
    const dy = 26 + (f % 3 === 0 ? -1 : f % 3 === 1 ? 0 : 1);
    const wing = f % 2 === 0 ? -2 : 0;
    return [
      px(81, dy + wing, 3, 2, '#e0f2fe', 0.8),
      px(86, dy + wing, 3, 2, '#e0f2fe', 0.8),
      px(83, dy, 4, 4, '#b45309'),
      px(84, dy + 1, 2, 2, f % 2 === 0 ? '#fde047' : '#f59e0b'),
    ].join('');
  }
  if (toy === 'gatinho') {
    const tail = f % 2 === 0 ? 0 : -1;
    return [
      px(81, 43, 8, 6, '#f97316'),
      px(82, 39, 6, 5, '#fb923c'),
      px(82, 37, 2, 2, '#f97316'),
      px(86, 37, 2, 2, '#f97316'),
      px(83, 41, 1, 1, '#0f172a'),
      px(86, 41, 1, 1, '#0f172a'),
      px(84, 42, 2, 1, '#fecaca'),
      px(89, 43 + tail, 2, 3, '#ea580c'),
    ].join('');
  }
  return '';
}

function renderPixelHeart(ox, oy, color) {
  return drawSprite(
    [
      '.H.H.',
      'HHHHH',
      'HHHHH',
      '.HHH.',
      '..H..',
    ],
    ox,
    oy,
    { H: color }
  );
}

function renderPixelStar(ox, oy, color) {
  return drawSprite(
    [
      '..S..',
      '.SSS.',
      'SSSSS',
      '.SSS.',
      '..S..',
    ],
    ox,
    oy,
    { S: color }
  );
}

function renderPixelFood(foodId, ox, oy, f) {
  const bob = f % 2 === 0 ? 0 : -2;
  const y = oy + bob;

  if (foodId === 'food_pizza') {
    const steam = f % 2 === 0 ? 0 : -1;
    return (
      px(ox + 3, y - 3 + steam, 1, 2, '#ffffff', 0.65) +
      px(ox + 6, y - 4 - steam, 1, 2, '#ffffff', 0.55) +
      drawSprite(
        [
          '.OOOOOOOO.',
          'OCCCCCCCCO',
          '.OYYPYYYO.',
          '..OYPYYO..',
          '..OYYYPO..',
          '...OYYO...',
          '...OYYO...',
          '....OO....',
        ],
        ox,
        y,
        { O: '#0f172a', C: '#d97706', Y: '#facc15', P: '#dc2626' }
      )
    );
  }

  if (foodId === 'food_bolo') {
    const flame = f % 2 === 0 ? '#fde047' : '#f97316';
    return drawSprite(
      [
        '....F.....',
        '....C.....',
        '..OOOOOO..',
        '.OWWWWWWO.',
        '.OWPWWPWO.',
        'OOGGGGGGOO',
        'OGGGGGGGGO',
        'OOGGGGGGOO',
        '.OOOOOOOO.',
      ],
      ox,
      y - 1,
      { O: '#0f172a', F: flame, C: '#ec4899', W: '#ffffff', P: '#f43f5e', G: '#f59e0b' }
    );
  }

  if (foodId === 'food_pocao') {
    const glow = f % 2 === 0 ? '#38bdf8' : '#a855f7';
    return drawSprite(
      [
        '...OOOO...',
        '...OKKO...',
        '...OLLO...',
        '..OLLLLO..',
        '.OLLLLLLO.',
        '.OLLAALLO.',
        '.OLLLLLLO.',
        '..OOOOOO..',
      ],
      ox,
      y,
      { O: '#0f172a', K: '#b45309', L: glow, A: '#fef9c3' }
    );
  }

  if (foodId === 'free_snack') {
    return drawSprite(
      [
        '..OOOOO...',
        '.OCBCCC0..',
        'OCCCCBCCO.',
        'OCBCCCCCO.',
        'OCCCCCBCO.',
        '.OCCBCCO..',
        '..OOOOO...',
      ],
      ox,
      y + 1,
      { O: '#0f172a', '0': '#0f172a', C: '#d97706', B: '#451a03' }
    );
  }

  // Padrão: food_maca (Maçã Crocante detalhada com brilho, cabinho e folha)
  return drawSprite(
    [
      '....OGG...',
      '...OBGO...',
      '.OO.OO.OO.',
      'ORWWRRRRRO',
      'ORWRRRRRSO',
      'ORRRRRRRSO',
      '.ORRRRRSO.',
      '..OSSSSO..',
      '...OOOO...',
    ],
    ox,
    y,
    { O: '#0f172a', G: '#22c55e', B: '#78350f', R: '#ef4444', S: '#b91c1c', W: '#fecaca' }
  );
}

function renderPixelEffects(action, f, opts = {}) {
  const t = f;
  if (action === 'sleep_pet') {
    return [
      px(0, 0, GW, GH, '#020617', 0.24),
      renderPixelHeart(40, 26 - t * 2, '#f472b6'),
      renderPixelHeart(74, 24 - ((t + 3) % 6) * 2, '#60a5fa'),
      `<text x="78" y="${18 - t * 2}" fill="#93c5fd" font-size="5.5" font-weight="900" font-family="monospace">Z</text>`,
      // Balãozinho de sonho doce acima da cabeça!
      px(36, 8, 12, 8, '#ffffff', 0.9),
      px(45, 16, 2, 2, '#ffffff', 0.85),
      renderPixelStar(40, 10, '#facc15'),
    ].join('');
  }
  if (action === 'hibernate') {
    return [
      px(0, 0, GW, GH, '#082f49', 0.25),
      `<text x="74" y="${25 - t * 2}" fill="#7dd3fc" font-size="6" font-weight="900" font-family="monospace">Z</text>`,
      `<text x="80" y="${19 - ((t + 3) % 6) * 2}" fill="#e0f2fe" font-size="5" font-weight="900" font-family="monospace">z</text>`,
      // Flocos de neve suaves na toca
      px(18, 10 + (t * 4) % 30, 2, 2, '#e0f2fe', 0.85),
      px(98, 16 + ((t + 2) * 4) % 28, 2, 2, '#bae6fd', 0.8),
      px(36, 8 + ((t + 4) * 3) % 24, 1, 1, '#ffffff', 0.9),
    ].join('');
  }
  if (action === 'sleep') {
    return [
      px(0, 0, GW, GH, '#020617', 0.3),
      `<text x="74" y="${26 - t * 2}" fill="#93c5fd" font-size="6" font-weight="900" font-family="monospace">Z</text>`,
      `<text x="80" y="${20 - ((t + 3) % 6) * 2}" fill="#bfdbfe" font-size="5" font-weight="900" font-family="monospace">z</text>`,
    ].join('');
  }
  if (action === 'bath') {
    return [
      px(42, 42 - t * 4, 4, 4, '#e0f2fe', 0.8),
      px(74, 46 - ((t + 2) % 6) * 4, 5, 5, '#bae6fd', 0.75),
      px(52, 36 - ((t + 4) % 6) * 3, 3, 3, '#ffffff', 0.85),
    ].join('');
  }
  if (action === 'eat') {
    const foodX = 73 - (t % 2);
    return [
      renderPixelFood(opts.foodId || 'food_maca', foodX, 34, t),
      renderPixelHeart(38, 25 - t * 2, '#f43f5e'),
      renderPixelStar(77, 21 - t * 2, '#fde047'),
      // Migalhas sutis pulando ao comer
      px(68 - (t % 3), 39 + (t % 2), 1, 1, '#fef08a'),
      px(71, 42 - (t % 2), 1, 1, '#fed7aa'),
    ].join('');
  }
  if (action === 'play' || action === 'play_futebol') {
    const ballX = 72 + (t % 3) * 4;
    const ballY = 44 - Math.abs(3 - t) * 4;
    return [
      // Bola de futebol pixelada (branca com gomos pretos)
      px(ballX, ballY, 6, 6, '#f8fafc'),
      px(ballX + 1, ballY + 1, 2, 2, '#0f172a'),
      px(ballX + 4, ballY + 3, 2, 2, '#0f172a'),
      renderPixelStar(37, 24 - t * 2, '#fde047'),
      renderPixelStar(79, 20 - ((t + 3) % 6) * 2, '#38bdf8'),
    ].join('');
  }
  if (action === 'play_game') {
    return [
      // Tabuleiro mágico + dadinhos quicando na taverna!
      px(46, 45, 28, 4, '#92400e'),
      px(49, 44, 22, 2, '#fef3c7'),
      px(52, 40 - (t % 2) * 2, 4, 4, '#ffffff'),
      px(53, 41 - (t % 2) * 2, 1, 1, '#0f172a'),
      px(64, 41 - ((t + 1) % 2) * 2, 4, 4, '#fde047'),
      renderPixelStar(36, 22 - t * 2, '#facc15'),
      renderPixelStar(80, 24 - ((t + 2) % 6) * 2, '#38bdf8'),
    ].join('');
  }
  if (action === 'play_pintar') {
    return [
      // Paleta de tinta + gotinhas coloridas no ar
      px(36, 40 + (t % 2), 9, 6, '#b45309'),
      px(37, 41 + (t % 2), 2, 2, '#ef4444'),
      px(40, 41 + (t % 2), 2, 2, '#3b82f6'),
      px(42, 43 + (t % 2), 2, 2, '#facc15'),
      px(76, 26 - t * 2, 2, 2, '#ec4899'),
      px(72, 30 - ((t + 3) % 6) * 2, 2, 2, '#38bdf8'),
      renderPixelStar(38, 22 - t * 2, '#fde047'),
    ].join('');
  }
  if (action === 'play_dancar') {
    return [
      `<text x="36" y="${26 - t * 2}" fill="#f472b6" font-size="7" font-weight="900" font-family="monospace">♪</text>`,
      `<text x="78" y="${24 - ((t + 3) % 6) * 2}" fill="#fde047" font-size="7" font-weight="900" font-family="monospace">♫</text>`,
      `<text x="68" y="${18 - ((t + 1) % 6) * 2}" fill="#38bdf8" font-size="6" font-weight="900" font-family="monospace">♪</text>`,
      renderPixelStar(42, 18 - ((t + 2) % 6) * 2, '#a855f7'),
    ].join('');
  }
  if (action === 'explore' || action === 'explore_floresta' || action === 'explore_caverna' || action === 'explore_ilha') {
    const chestColor = action === 'explore_caverna' ? '#38bdf8' : '#facc15';
    return [
      // Baú de tesouro pixelado + brilho animado
      px(74, 41, 10, 7, '#92400e'),
      px(74, 43, 10, 2, chestColor),
      px(78, 43, 2, 3, '#fef08a'),
      renderPixelStar(75, 32 - t * 2, chestColor),
      renderPixelStar(38, 26 - t * 2, '#fde047'),
    ].join('');
  }
  if (action === 'pet' || action === 'visit') {
    return [
      renderPixelHeart(40, 28 - t * 3, '#f472b6'),
      renderPixelHeart(74, 26 - ((t + 3) % 6) * 3, '#60a5fa'),
    ].join('');
  }
  return [
    px(38, 28 + (t % 2), 2, 2, '#fde047', 0.85),
    px(80, 32 - (t % 2), 2, 2, '#93c5fd', 0.85),
  ].join('');
}

function renderPixelHud(pet, opts = {}) {
  const palette = PET_COLORS[pet.color] || PET_COLORS.azul;
  const badge = opts.isPreview ? 'PREVIA' : `NV.${pet.level}`;

  // Apenas o selo limpo de nível no canto superior direito (as barras rotuladas ficam no Embed 2)
  return [
    px(95, 3, 22, 7, '#0f172a', 0.8),
    px(96, 4, 20, 5, palette.body),
    `<text x="106" y="8.2" text-anchor="middle" fill="#ffffff" font-size="4.4" font-weight="900" font-family="monospace">${escXml(badge)}</text>`,
  ].join('');
}

function renderActionRoomBack(action, f) {
  const t = f % 2;

  // 🚗 Voltando de carro do Mercado para casa (estrada animada + horário/clima real!)
  if (action === 'drive_home') {
    const atmo = getWorldAtmosphere();
    const isNight = atmo.period === 'noite';
    const scroll = (f * 14) % 120;
    const tree1 = (120 - scroll) % 120;
    const tree2 = (180 - scroll) % 120;
    const line1 = (110 - (f * 20) % 40);
    return [
      px(0, 0, 120, 20, atmo.skyTop),
      px(0, 20, 120, 20, atmo.skyBot),
      // Lua ou sol
      ...(atmo.weather === 'limpo'
        ? isNight
          ? [px(96, 6, 8, 8, '#fef08a'), px(98, 6, 6, 6, atmo.skyTop), px(28, 8, 2, 2, '#fff')]
          : [px(96, 6, 10, 10, '#fde047')]
        : []),
      // Casinhas acolhedoras da Vila do Zelo + árvores e postes passando rápido!
      px(tree1, 25, 16, 15, '#d97706'),
      px(tree1 - 2, 22, 20, 4, '#78350f'),
      px(tree1 + 1, 20, 14, 2, '#92400e'),
      px(tree1 + 3, 28, 4, 4, '#fef08a'),
      px(tree1 + 9, 28, 4, 4, '#fde047'),
      px(tree1 + 6, 34, 4, 6, '#451a03'),
      // Segunda casinha + árvore da vila
      px(tree2, 27, 14, 13, '#b45309'),
      px(tree2 - 1, 24, 16, 4, '#7c2d12'),
      px(tree2 + 3, 30, 3, 3, '#fde047'),
      px(tree2 + 8, 30, 3, 3, '#fef08a'),
      px((tree2 + 22) % 120, 30, 3, 10, '#78350f'),
      px((tree2 + 19) % 120, 22, 9, 9, isNight ? '#15803d' : '#22c55e'),
      // Calçada verde + Estrada de paralelepípedos da Vila do Zelo rolando!
      px(0, 39, 120, 5, isNight ? '#14532d' : '#22c55e'),
      px(0, 44, 120, 21, '#78716c'),
      px(0, 44, 120, 2, '#a8a29e'),
      px(line1 - 80, 48, 12, 3, '#57534e'),
      px(line1 - 40, 54, 14, 3, '#57534e'),
      px(line1, 49, 12, 3, '#57534e'),
      px((line1 + 20) % 120, 56, 10, 3, '#a8a29e', 0.6),
      // Parte de trás da Charrete de madeira da Vila!
      px(38, 36, 44, 12, '#78350f'),
      px(40, 38, 40, 8, '#92400e'),
      renderWeatherOverlay(atmo, f, false),
    ].join('');
  }

  // 🏪 MERCADO — 5 seções visuais exclusivas em Pixel-Art!
  if (action === 'market_comida') {
    return [
      px(0, 0, 120, 45, '#fef3c7'),
      // Toldo listrado vermelho e branco de quitanda/padaria no topo
      px(0, 0, 12, 8, '#ef4444'), px(12, 0, 12, 8, '#ffffff'),
      px(24, 0, 12, 8, '#ef4444'), px(36, 0, 12, 8, '#ffffff'),
      px(48, 0, 12, 8, '#ef4444'), px(60, 0, 12, 8, '#ffffff'),
      px(72, 0, 12, 8, '#ef4444'), px(84, 0, 12, 8, '#ffffff'),
      px(96, 0, 12, 8, '#ef4444'), px(108, 0, 12, 8, '#ffffff'),
      px(0, 8, 120, 2, '#b91c1c'),
      // Prateleira esquerda (frutas e bolos)
      px(6, 18, 32, 3, '#92400e'),
      px(6, 30, 32, 3, '#92400e'),
      px(9, 14, 5, 4, '#ef4444'), px(16, 14, 5, 4, '#f97316'), px(24, 13, 6, 5, '#facc15'),
      px(10, 25, 7, 5, '#f472b6'), px(21, 25, 6, 5, '#38bdf8'), px(30, 26, 5, 4, '#22c55e'),
      // Prateleira direita (pizzas e poções brilhando)
      px(82, 18, 32, 3, '#92400e'),
      px(82, 30, 32, 3, '#92400e'),
      px(85, 14, 7, 4, '#facc15'), px(95, 14, 6, 4, '#ef4444'), px(105, 13, 5, 5, t ? '#38bdf8' : '#a855f7'),
      px(86, 25, 6, 5, '#f59e0b'), px(96, 25, 6, 5, '#ec4899'), px(105, 25, 5, 5, '#22c55e'),
      // Piso de mercado
      px(0, 45, 120, 20, '#d97706'),
      px(0, 45, 120, 2, '#f59e0b'),
      px(14, 49, 14, 6, '#b45309'), px(52, 49, 14, 6, '#b45309'), px(90, 49, 14, 6, '#b45309'),
    ].join('');
  }

  if (action === 'market_roupa') {
    return [
      px(0, 0, 120, 45, '#2e1065'),
      // Luzes douradas de boutique no teto
      px(0, 4, 120, 1, '#a855f7'),
      px(24, 5, 4, 3, t ? '#fde047' : '#f59e0b'),
      px(60, 5, 4, 3, t ? '#f59e0b' : '#fde047'),
      px(96, 5, 4, 3, t ? '#fde047' : '#f59e0b'),
      // Arara de roupas à esquerda
      px(8, 16, 30, 2, '#cbd5e1'),
      px(8, 16, 2, 29, '#94a3b8'),
      px(36, 16, 2, 29, '#94a3b8'),
      px(12, 18, 6, 12, '#ef4444'),
      px(20, 18, 6, 12, '#3b82f6'),
      px(28, 18, 6, 12, '#facc15'),
      // Espelho iluminado à direita
      px(84, 12, 24, 30, '#e0f2fe'),
      px(83, 11, 26, 2, '#f59e0b'),
      px(83, 42, 26, 2, '#f59e0b'),
      px(83, 11, 2, 33, '#f59e0b'),
      px(107, 11, 2, 33, '#f59e0b'),
      px(88, 16, 5, 3, '#ffffff'),
      // Tapete de veludo da boutique
      px(0, 45, 120, 20, '#4c1d95'),
      px(0, 45, 120, 2, '#a855f7'),
      px(24, 49, 72, 9, '#be185d'),
      px(26, 50, 68, 7, '#ec4899', 0.55),
    ].join('');
  }

  if (action === 'market_quarto') {
    // 🛋️ Marcenaria da Vila (madeira artesanal, aquário, plantinha e baú)
    return [
      px(0, 0, 120, 45, '#2b1b12'),
      px(0, 0, 120, 6, '#451a03'),
      px(44, 1, 32, 4, '#f59e0b', 0.85),
      // Bancada esquerda (aquário vivo + planta mágica)
      px(8, 30, 30, 15, '#78350f'),
      px(8, 29, 30, 2, '#b45309'),
      px(11, 19, 14, 10, '#0284c7'),
      px(14 + t * 2, 23, 3, 2, '#f97316'),
      px(28, 23, 7, 6, '#b45309'),
      px(29, 18, 5, 5, '#22c55e'),
      // Bancada direita (mesa mágica + ursinho + lampião)
      px(82, 30, 30, 15, '#78350f'),
      px(82, 29, 30, 2, '#b45309'),
      px(86, 21, 10, 8, '#92400e'),
      px(88, 19, 6, 2, t ? '#fde047' : '#38bdf8'),
      px(101, 21, 8, 8, '#d97706'),
      // Piso de madeira da marcenaria
      px(0, 45, 120, 20, '#451a03'),
      px(0, 45, 120, 2, '#92400e'),
    ].join('');
  }

  if (action === 'market_cenario') {
    return [
      px(0, 0, 120, 45, '#0f172a'),
      // Galeria com 4 quadros de paisagens (Praia, Neve, Espaço, Sakura!)
      px(8, 10, 22, 16, '#0284c7'), px(8, 22, 22, 4, '#fcd34d'), px(24, 12, 4, 4, '#fde047'),
      px(34, 10, 22, 16, '#1e3a8a'), px(34, 22, 22, 4, '#f8fafc'), px(42, 14 + t, 2, 2, '#ffffff'),
      px(64, 10, 22, 16, '#312e81'), px(72, 15, 6, 6, '#a855f7'), px(68, 17, 14, 2, '#facc15'),
      px(90, 10, 22, 16, '#fbcfe8'), px(94, 14, 14, 3, '#dc2626'), px(90, 22, 22, 4, '#86efac'),
      // Molduras douradas
      px(7, 9, 24, 1, '#f59e0b'), px(33, 9, 24, 1, '#f59e0b'),
      px(63, 9, 24, 1, '#f59e0b'), px(89, 9, 24, 1, '#f59e0b'),
      // Piso galeria
      px(0, 45, 120, 20, '#1e293b'),
      px(0, 45, 120, 2, '#38bdf8'),
    ].join('');
  }

  if (action === 'market_estilo') {
    // 🕶️ Tinturaria & Ótica da Vila (frascos alquímicos de cores + óculos artesanais!)
    const lantern = t ? '#fde047' : '#f59e0b';
    return [
      px(0, 0, 120, 45, '#2b1e36'),
      px(0, 0, 120, 4, '#5c2d16'),
      px(24, 4, 4, 4, lantern), px(92, 4, 4, 4, lantern),
      // Prateleira de madeira com frascos de tintura mágica à esquerda
      px(8, 23, 30, 3, '#78350f'),
      px(10, 16, 4, 7, '#3b82f6'), px(16, 16, 4, 7, '#ec4899'),
      px(22, 16, 4, 7, '#f59e0b'), px(28, 16, 4, 7, '#10b981'),
      px(34, 16, 4, 7, '#a855f7'),
      // Mostruário de madeira com óculos dourados da Vila à direita
      px(82, 16, 30, 18, '#451a03'),
      px(82, 16, 30, 2, '#f59e0b'),
      px(86, 20, 9, 4, '#fbbf24'), px(98, 20, 9, 4, '#fbbf24'),
      px(86, 27, 9, 4, '#38bdf8'), px(98, 27, 9, 4, '#38bdf8'),
      // Piso de madeira + tapete roxo real
      px(0, 45, 120, 20, '#451a03'),
      px(0, 45, 120, 2, '#92400e'),
      px(26, 49, 68, 8, '#581c87'),
    ].join('');
  }

  // 🪞 Guarda-Roupa / Camarim aconchegante com closet aberto + espelho iluminado!
  if (action === 'wardrobe') {
    const bulb = t ? '#fef08a' : '#f59e0b';
    const bulbAlt = t ? '#f59e0b' : '#fef08a';
    return [
      // Parede aconchegante do camarim com listras suaves
      px(0, 0, 120, 45, '#2b1e36'),
      px(10, 0, 8, 45, '#352544', 0.55),
      px(30, 0, 8, 45, '#352544', 0.55),
      px(50, 0, 8, 45, '#352544', 0.55),
      px(70, 0, 8, 45, '#352544', 0.55),
      px(90, 0, 8, 45, '#352544', 0.55),
      px(110, 0, 8, 45, '#352544', 0.55),
      // Luz quente de teto no centro (holofote do camarim)
      px(46, 0, 28, 3, '#78350f'),
      px(50, 3, 20, 2, '#fde047'),
      px(42, 5, 36, 40, '#fef08a', 0.08),
      // Guarda-roupa de madeira aberto à esquerda
      px(6, 7, 32, 38, '#78350f'),
      px(8, 9, 28, 25, '#3b1d0a'),
      // Prateleira superior com roupas dobradas e chapéu
      px(8, 15, 28, 2, '#92400e'),
      px(10, 11, 7, 4, '#ec4899'),
      px(18, 12, 7, 3, '#38bdf8'),
      px(27, 11, 6, 4, '#facc15'),
      // Cabideiro com 4 roupinhas penduradas
      px(9, 19, 26, 1, '#cbd5e1'),
      px(11, 20, 4, 10, '#3b82f6'),
      px(17, 20, 4, 11, '#ef4444'),
      px(23, 20, 4, 9, '#10b981'),
      px(29, 20, 4, 10, '#a855f7'),
      // Gavetas inferiores com puxadores dourados
      px(8, 35, 28, 4, '#92400e'),
      px(20, 36, 4, 1, '#facc15'),
      px(8, 40, 28, 4, '#b45309'),
      px(20, 41, 4, 1, '#facc15'),
      // Espelho de camarim iluminado à direita
      px(84, 8, 28, 36, '#92400e'),
      px(86, 10, 24, 32, '#dbeafe'),
      px(89, 13, 6, 3, '#ffffff', 0.85),
      px(92, 18, 4, 2, '#ffffff', 0.6),
      px(101, 28, 6, 3, '#ffffff', 0.5),
      // Lâmpadas de camarim piscando suavemente na moldura
      px(85, 9, 2, 2, bulb), px(97, 9, 2, 2, bulbAlt), px(109, 9, 2, 2, bulb),
      px(85, 22, 2, 2, bulbAlt), px(109, 22, 2, 2, bulbAlt),
      px(85, 36, 2, 2, bulb), px(109, 36, 2, 2, bulb),
      // Piso de madeira polida + tapete aconchegante de provador
      px(0, 45, 120, 20, '#5c2d16'),
      px(0, 45, 120, 2, '#92400e'),
      px(0, 52, 120, 1, '#451a03', 0.5),
      px(0, 59, 120, 1, '#451a03', 0.5),
      px(26, 49, 68, 10, '#be185d'),
      px(29, 51, 62, 6, '#f472b6', 0.45),
      px(26, 49, 68, 1, '#fde047', 0.7),
      px(26, 58, 68, 1, '#fde047', 0.7),
    ].join('');
  }

  // ♨️ Termas & Tina de Madeira da Vila (banho quentinho com bica de bambu e lampião!)
  if (action === 'bath') {
    const dropY = 14 + (f * 4) % 16;
    return [
      // Parede rústica de pedra e madeira das Termas da Vila
      px(0, 0, 120, 45, '#334155'),
      px(0, 0, 120, 5, '#5c2d16'),
      px(0, 16, 120, 1, '#1e293b'),
      px(0, 30, 120, 1, '#1e293b'),
      px(24, 5, 1, 40, '#1e293b'),
      px(96, 5, 1, 40, '#1e293b'),
      // Lampião quentinho à esquerda + vapor subindo
      px(12, 12, 8, 9, t ? '#fde047' : '#f59e0b'),
      px(11, 10, 10, 2, '#78350f'),
      px(11, 21, 10, 2, '#78350f'),
      px(8, 8, 16, 16, '#fde047', 0.16),
      // Toalha de linho pendurada em suporte de madeira à direita
      px(92, 16, 14, 2, '#78350f'),
      px(94, 18, 10, 16, '#fef3c7'),
      px(94, 30, 10, 2, '#f59e0b'),
      // Bica de bambu no topo derramando água morna!
      px(56, 4, 8, 4, '#65a30d'),
      px(52, 8, 16, 3, '#84cc16'),
      px(55, dropY, 1, 3, '#38bdf8'),
      px(60, dropY + 3, 1, 3, '#7dd3fc'),
      px(65, dropY + 1, 1, 3, '#38bdf8'),
      // Piso de pedra lisa das termas
      px(0, 45, 120, 20, '#475569'),
      px(0, 45, 120, 2, '#94a3b8'),
      // Parte traseira da tina de madeira artesanal
      px(36, 38, 48, 16, '#78350f'),
      px(38, 40, 44, 12, '#38bdf8'),
    ].join('');
  }

  // 🔥 Cozinha de Fogão a Lenha do Chalé (forno de tijolos, caldeirão e potes de mel!)
  if (action === 'eat' || action === 'kitchen_wait') {
    const ember = t ? '#f97316' : '#facc15';
    return [
      px(0, 0, 120, 45, '#3b2419'),
      px(0, 0, 120, 5, '#5c2d16'),
      // Prateleiras de madeira com potes de mel, geleia e ervas à esquerda
      px(8, 14, 32, 3, '#78350f'),
      px(11, 9, 5, 5, '#facc15'), px(19, 9, 5, 5, '#ef4444'), px(27, 9, 5, 5, '#22c55e'),
      // Forno a lenha de tijolos + brasa acesa à direita!
      px(84, 10, 28, 35, '#9a3412'),
      px(86, 12, 24, 33, '#b45309'),
      px(90, 20, 16, 12, '#1c1917'),
      px(92, 27, 12, 5, '#ef4444'),
      px(94, 25, 8, 4, ember),
      px(94, 4, 8, 8, '#7c2d12'),
      // Balcão de madeira + caldeirão fumegando à esquerda
      px(6, 32, 34, 13, '#78350f'),
      px(5, 30, 36, 3, '#b45309'),
      px(14, 24, 12, 6, '#334155'),
      px(16, 25, 8, 2, '#f59e0b'),
      px(17, 20 - t, 1, 3, '#ffffff', 0.7),
      px(22, 19 + t, 1, 3, '#ffffff', 0.7),
      // Piso de madeira do chalé
      px(0, 45, 120, 20, '#4a2511'),
      px(0, 45, 120, 2, '#78350f'),
      px(12, 48, 16, 8, '#5c2d16'),
      px(44, 48, 16, 8, '#5c2d16'),
      px(76, 48, 16, 8, '#5c2d16'),
    ].join('');
  }

  // 🌙 Chalé Noturno da Vila com cama de madeira, vela/lampião e telhadinhos lá fora!
  if (action === 'sleep' || action === 'sleep_pet') {
    const flame = t ? '#fde047' : '#f59e0b';
    return [
      // Paredes de tábuas de madeira escuras + vigas do chalé
      px(0, 0, 120, 45, '#1e141b'),
      px(0, 0, 10, 45, '#261922'),
      px(20, 0, 10, 45, '#261922'),
      px(40, 0, 10, 45, '#261922'),
      px(60, 0, 10, 45, '#261922'),
      px(80, 0, 10, 45, '#261922'),
      px(100, 0, 10, 45, '#261922'),
      px(0, 0, 120, 4, '#451a03'),
      px(0, 0, 4, 45, '#451a03'),
      px(116, 0, 4, 45, '#451a03'),
      // Cordão suave de luzinhas quentes no teto do chalé
      px(4, 5, 112, 1, '#5c2d16'),
      px(18, 6, 2, 2, '#fde047', 0.55),
      px(48, 6, 2, 2, '#f59e0b', 0.5),
      px(78, 6, 2, 2, '#fde047', 0.55),
      // Janela de madeira com lua, estrelas e telhadinhos iluminados da Vila do Zelo!
      px(84, 8, 24, 20, '#090d1f'),
      px(98, 10, 6, 6, '#fef08a'),
      px(100, 10, 4, 4, '#090d1f'),
      px(88, 12, 2, 2, t ? '#ffffff' : '#fde047'),
      px(86, 22, 8, 5, '#3b1d0a'),
      px(85, 20, 10, 2, '#92400e'),
      px(89, 23, 2, 2, '#fde047'),
      px(97, 23, 9, 4, '#451a03'),
      px(96, 21, 11, 2, '#78350f'),
      px(100, 24, 2, 2, '#fef08a'),
      px(83, 7, 26, 2, '#78350f'),
      px(83, 27, 26, 2, '#78350f'),
      px(83, 7, 2, 22, '#78350f'),
      px(107, 7, 2, 22, '#78350f'),
      px(95, 8, 2, 20, '#78350f'),
      px(84, 17, 24, 2, '#78350f'),
      // Mesinha de madeira rústica + vela/lampião aceso à esquerda!
      px(10, 32, 16, 13, '#5c2d16'),
      px(10, 31, 16, 2, '#92400e'),
      px(16, 36, 4, 1, '#f59e0b'),
      px(16, 26, 4, 5, '#fef3c7'),
      px(17, 23, 2, 3, flame),
      px(10, 19, 16, 14, '#fde047', 0.14),
      // Piso de tábuas de carvalho do chalé
      px(0, 45, 120, 20, '#3b1d0a'),
      px(0, 45, 120, 2, '#78350f'),
      px(0, 53, 120, 1, '#261206', 0.6),
      // Cabeceira entalhada da cama de madeira + travesseiro quentinho atrás do monstrinho
      px(35, 24, 4, 26, '#5c2d16'),
      px(81, 24, 4, 26, '#5c2d16'),
      px(36, 26, 48, 24, '#78350f'),
      px(38, 28, 44, 18, '#92400e'),
      px(42, 30, 36, 10, '#fef3c7'),
      px(44, 32, 32, 6, '#fde68a'),
    ].join('');
  }

  // 🎾 Parquinho / Futebol adaptado ao horário real + clima!
  if (action === 'play' || action === 'play_menu' || action === 'play_futebol') {
    const atmo = getWorldAtmosphere();
    const isNight = atmo.period === 'noite';
    return [
      px(0, 0, 120, 22, atmo.skyTop),
      px(0, 22, 120, 21, atmo.skyBot),
      // Sol ou Lua conforme o horário real
      ...(atmo.weather === 'limpo'
        ? isNight
          ? [px(96, 6, 9, 9, '#fef08a'), px(99, 6, 6, 6, atmo.skyTop), px(34, 8, 2, 2, '#ffffff'), px(64, 12, 2, 2, '#fde047')]
          : [px(96, 6, 10, 10, '#fde047'), px(98, 4, 6, 14, '#fde047'), px(94, 8, 14, 6, '#fde047')]
        : []),
      // Nuvem passando
      px(14 + t * 2, 10, 16, 5, isNight ? '#334155' : '#ffffff'),
      px(18 + t * 2, 7, 8, 3, isNight ? '#475569' : '#ffffff'),
      // Casinhas da Vila do Zelo ao fundo da praça + postes de luz quente
      px(4, 24, 16, 12, isNight ? '#451a03' : '#b45309'),
      px(2, 21, 20, 4, '#78350f'),
      px(8, 27, 3, 3, '#fde047'), px(14, 27, 3, 3, '#fef08a'),
      px(100, 25, 16, 11, isNight ? '#3b1d0a' : '#92400e'),
      px(98, 22, 20, 4, '#78350f'),
      px(104, 28, 3, 3, '#fef08a'), px(110, 28, 3, 3, '#fde047'),
      // Trave de futebol à direita no modo futebol ou cerquinha no parque
      ...(action === 'play_futebol'
        ? [
            px(86, 23, 28, 2, '#f8fafc'),
            px(86, 23, 2, 22, '#f8fafc'),
            px(112, 23, 2, 22, '#f8fafc'),
            px(88, 25, 24, 18, '#e2e8f0', 0.25),
            px(94, 25, 1, 18, '#cbd5e1', 0.5),
            px(100, 25, 1, 18, '#cbd5e1', 0.5),
            px(106, 25, 1, 18, '#cbd5e1', 0.5),
            px(88, 31, 24, 1, '#cbd5e1', 0.5),
            px(88, 37, 24, 1, '#cbd5e1', 0.5),
          ]
        : [
            px(0, 34, 120, 2, isNight ? '#94a3b8' : '#f8fafc'),
            px(8, 31, 3, 14, isNight ? '#94a3b8' : '#f8fafc'),
            px(24, 31, 3, 14, isNight ? '#94a3b8' : '#f8fafc'),
            px(40, 31, 3, 14, isNight ? '#94a3b8' : '#f8fafc'),
            px(76, 31, 3, 14, isNight ? '#94a3b8' : '#f8fafc'),
            px(92, 31, 3, 14, isNight ? '#94a3b8' : '#f8fafc'),
            px(108, 31, 3, 14, isNight ? '#94a3b8' : '#f8fafc'),
          ]),
      // Gramado
      px(0, 43, 120, 22, isNight ? '#14532d' : '#22c55e'),
      px(0, 43, 120, 2, isNight ? '#166534' : '#4ade80'),
      ...(action === 'play_futebol'
        ? [px(0, 52, 120, 1, '#ffffff', 0.75), px(58, 43, 2, 22, '#ffffff', 0.5)]
        : [px(16, 49, 2, 2, '#fde047'), px(94, 52, 2, 2, '#f472b6')]),
      renderWeatherOverlay(atmo, f, false),
    ].join('');
  }

  // 🎲 Taverna de Jogos da Vila (salão de madeira acolhedor com estandartes, lampiões e tabuleiro!)
  if (action === 'play_game') {
    const glow = t ? '#fde047' : '#f59e0b';
    return [
      px(0, 0, 120, 45, '#2b1b12'),
      px(0, 0, 120, 5, '#451a03'),
      // Estandartes festivos da Vila do Zelo nas paredes
      px(12, 8, 12, 20, '#1d4ed8'), px(16, 13, 4, 6, '#facc15'),
      px(96, 8, 12, 20, '#b91c1c'), px(100, 13, 4, 6, '#facc15'),
      // Lampiões pendurados iluminando o salão
      px(36, 5, 2, 5, '#78350f'), px(34, 10, 6, 6, glow), px(31, 8, 12, 10, glow, 0.16),
      px(82, 5, 2, 5, '#78350f'), px(80, 10, 6, 6, glow), px(77, 8, 12, 10, glow, 0.16),
      // Janela redonda com céu noturno no centro
      px(50, 10, 20, 16, '#1e293b'),
      px(49, 9, 22, 2, '#78350f'), px(49, 26, 22, 2, '#78350f'),
      px(56, 14, 2, 2, '#fef08a'), px(64, 18, 2, 2, '#ffffff'),
      // Piso de tábuas da taverna
      px(0, 45, 120, 20, '#4a2511'),
      px(0, 45, 120, 2, '#92400e'),
      px(24, 49, 72, 9, '#7c2d12'),
    ].join('');
  }

  // 🎨 Ateliê de Pintura com cavalete colorido!
  if (action === 'play_pintar') {
    return [
      px(0, 0, 120, 45, '#fef3c7'),
      px(0, 0, 120, 4, '#fde68a'),
      // Prateleira com potes de tinta à esquerda
      px(8, 24, 28, 3, '#92400e'),
      px(10, 18, 5, 6, '#ef4444'),
      px(17, 18, 5, 6, '#3b82f6'),
      px(24, 18, 5, 6, '#facc15'),
      px(31, 18, 4, 6, '#10b981'),
      // Cavalete de madeira com tela pintada à direita
      px(84, 42, 4, 5, '#78350f'),
      px(106, 42, 4, 5, '#78350f'),
      px(82, 12, 30, 30, '#92400e'),
      px(85, 15, 24, 24, '#ffffff'),
      // Pintura colorida ganhando vida na tela!
      px(87, 17, 20, 9, '#38bdf8'),
      px(100, 18, 5, 5, '#facc15'),
      px(87, 26, 20, 11, '#22c55e'),
      ...(f >= 2 ? [px(91, 23, 6, 8, '#ec4899')] : []),
      ...(f >= 4 ? [px(99, 25, 5, 6, '#a855f7')] : []),
      // Piso de madeira do ateliê
      px(0, 45, 120, 20, '#78350f'),
      px(0, 45, 120, 2, '#b45309'),
    ].join('');
  }

  // 🎵 Coreto Musical da Vila sob as estrelas com cordão de luzinhas quentes!
  if (action === 'play_dancar') {
    const l1 = t ? '#fde047' : '#f59e0b';
    const l2 = t ? '#f59e0b' : '#fde047';
    return [
      px(0, 0, 120, 45, '#17153b'),
      px(0, 0, 120, 18, '#0f0c29'),
      // Lua e estrelas da noite na Vila
      px(98, 5, 7, 7, '#fef08a'), px(100, 5, 5, 5, '#0f0c29'),
      px(22, 6, 2, 2, '#ffffff'), px(68, 8, 2, 2, '#fde047'),
      // Telhado + pilares de madeira do Coreto da Praça!
      px(18, 10, 84, 4, '#78350f'),
      px(24, 6, 72, 4, '#92400e'),
      px(22, 14, 5, 31, '#78350f'),
      px(93, 14, 5, 31, '#78350f'),
      // Cordão de luzinhas festivas no coreto
      px(28, 15, 3, 3, l1), px(42, 16, 3, 3, l2), px(58, 16, 3, 3, l1),
      px(74, 16, 3, 3, l2), px(88, 15, 3, 3, l1),
      px(26, 14, 68, 28, '#fde047', 0.1),
      // Casinhas iluminadas da vila ao fundo
      px(2, 28, 14, 17, '#451a03'), px(5, 32, 3, 3, '#fde047'),
      px(104, 28, 14, 17, '#451a03'), px(108, 32, 3, 3, '#fef08a'),
      // Tablado de madeira iluminado do coreto
      px(0, 45, 120, 20, '#3b1d0a'),
      px(0, 45, 120, 2, '#b45309'),
      px(18, 45, 84, 14, '#78350f'),
      px(20, 47, 80, 10, '#92400e'),
    ].join('');
  }

  // 🗺️ Porto / Mirante de Expedições (menu de escolha de destino)
  if (action === 'explore_menu') {
    const atmo = getWorldAtmosphere();
    const isNight = atmo.period === 'noite';
    return [
      px(0, 0, 120, 20, atmo.skyTop),
      px(0, 20, 120, 14, atmo.skyBot),
      ...(atmo.weather === 'limpo'
        ? isNight
          ? [px(96, 5, 8, 8, '#fef08a'), px(99, 5, 5, 5, atmo.skyTop), px(22, 8, 2, 2, '#ffffff'), px(54, 10, 2, 2, '#fde047')]
          : [px(96, 5, 9, 9, '#fde047')]
        : []),
      // Mar no horizonte com barquinho balançando
      px(0, 34, 120, 12, isNight ? '#0c4a6e' : '#0284c7'),
      px(8 + t * 2, 38, 12, 1, '#7dd3fc', 0.6),
      px(82 - t * 2, 40, 14, 1, '#7dd3fc', 0.6),
      // Barquinho à direita
      px(88, 30 + t, 14, 4, '#92400e'),
      px(94, 21 + t, 2, 9, '#78350f'),
      px(96, 22 + t, 8, 6, '#f8fafc'),
      // Placa de direção à esquerda
      px(16, 28, 3, 17, '#78350f'),
      px(10, 30, 14, 4, '#d97706'),
      px(12, 35, 13, 4, '#b45309'),
      // Píer de madeira
      px(0, 45, 120, 20, '#78350f'),
      px(0, 45, 120, 2, '#b45309'),
      px(18, 45, 1, 20, '#451a03'),
      px(40, 45, 1, 20, '#451a03'),
      px(62, 45, 1, 20, '#451a03'),
      px(84, 45, 1, 20, '#451a03'),
      px(106, 45, 1, 20, '#451a03'),
      renderWeatherOverlay(atmo, f, false),
    ].join('');
  }

  // 🌲 Floresta Mística com vagalumes brilhando e cogumelos!
  if (action === 'explore_floresta') {
    return [
      px(0, 0, 120, 45, '#064e3b'),
      px(0, 0, 120, 16, '#022c22'),
      // Troncos e copas de árvores ao fundo
      px(10, 16, 8, 29, '#78350f'), px(2, 6, 24, 16, '#059669'), px(6, 10, 16, 8, '#10b981'),
      px(94, 14, 9, 31, '#78350f'), px(84, 4, 28, 18, '#047857'), px(90, 8, 16, 10, '#10b981'),
      px(44, 22, 6, 23, '#451a03', 0.7), px(36, 12, 22, 14, '#065f46'),
      // Vagalumes mágicos flutuando
      px(26 + t * 2, 24 - t, 2, 2, '#fde047'),
      px(78 - t * 2, 18 + t, 2, 2, '#a3e635'),
      px(52, 16 + t * 2, 2, 2, '#fef08a'),
      // Cogumelos fofos no chão
      px(18, 41, 4, 4, '#fef3c7'), px(16, 39, 8, 3, '#ef4444'), px(18, 40, 1, 1, '#ffffff'),
      px(100, 42, 3, 3, '#fef3c7'), px(98, 40, 7, 3, '#ec4899'),
      // Trilha de terra na floresta
      px(0, 45, 120, 20, '#14532d'),
      px(0, 45, 120, 2, '#22c55e'),
      px(24, 48, 72, 10, '#78350f', 0.75),
    ].join('');
  }

  // 💎 Caverna de Cristal com cristais neon pulsando e estalactites!
  if (action === 'explore_caverna') {
    const glow = t ? '#22d3ee' : '#a855f7';
    const glow2 = t ? '#ec4899' : '#38bdf8';
    return [
      px(0, 0, 120, 45, '#1e1b4b'),
      px(0, 0, 120, 10, '#0f172a'),
      // Estalactites no teto
      px(14, 6, 6, 10, '#312e81'), px(16, 16, 2, 4, '#312e81'),
      px(46, 6, 5, 8, '#312e81'), px(48, 14, 2, 3, '#312e81'),
      px(86, 6, 7, 11, '#312e81'), px(89, 17, 2, 4, '#312e81'),
      // Aglomerado de cristais brilhantes à esquerda
      px(8, 30, 6, 15, glow), px(15, 24, 5, 21, '#38bdf8'), px(21, 34, 5, 11, glow2),
      px(16, 26, 2, 4, '#ffffff', 0.7),
      // Aglomerado de cristais brilhantes à direita
      px(94, 28, 6, 17, glow2), px(101, 22, 6, 23, glow), px(108, 33, 5, 12, '#a855f7'),
      px(103, 24, 2, 4, '#ffffff', 0.7),
      // Brilhos flutuando na caverna
      px(36, 20 + t * 2, 2, 2, glow),
      px(76, 16 - t, 2, 2, glow2),
      // Piso rochoso da caverna
      px(0, 45, 120, 20, '#0f172a'),
      px(0, 45, 120, 2, '#4338ca'),
      px(26, 51, 14, 3, '#1e293b'),
      px(78, 53, 18, 3, '#1e293b'),
    ].join('');
  }

  // 🏝️ Ilha do Tesouro com palmeira, mar turquesa e X pirata na areia!
  if (action === 'explore_ilha') {
    return [
      px(0, 0, 120, 20, '#38bdf8'),
      px(0, 20, 120, 13, '#7dd3fc'),
      // Sol brilhante
      px(94, 5, 10, 10, '#fde047'),
      // Mar turquesa + navio pirata ao longe
      px(0, 33, 120, 12, '#0284c7'),
      px(86, 27 + t, 14, 6, '#451a03'),
      px(92, 19 + t, 2, 8, '#78350f'),
      px(94, 20 + t, 7, 5, '#0f172a'),
      px(96, 22 + t, 2, 2, '#f8fafc'),
      // Palmeira à esquerda
      px(14, 20, 5, 25, '#92400e'),
      px(4, 16, 14, 5, '#16a34a'),
      px(16, 14, 14, 5, '#22c55e'),
      px(10, 12, 12, 4, '#4ade80'),
      px(13, 21, 3, 3, '#78350f'), px(17, 21, 3, 3, '#78350f'),
      // Areia dourada com X vermelho do tesouro!
      px(0, 45, 120, 20, '#fbbf24'),
      px(0, 45, 120, 2, '#fde68a'),
      px(30, 52, 2, 2, '#dc2626'), px(34, 52, 2, 2, '#dc2626'),
      px(32, 54, 2, 2, '#dc2626'),
      px(30, 56, 2, 2, '#dc2626'), px(34, 56, 2, 2, '#dc2626'),
    ].join('');
  }

  // 🐻❄️ Toca de Hibernação (Inverno aconchegante para sobreviver!)
  if (action === 'hibernate') {
    return [
      // Céu gelado lá fora visto pela entrada da toca
      px(0, 0, 120, 45, '#0f172a'),
      px(26, 6, 68, 36, '#1e3a5f'),
      // Pinheiros com neve lá fora
      px(34, 24, 10, 16, '#0f766e'), px(36, 20, 6, 5, '#e0f2fe'),
      px(76, 22, 12, 18, '#0f766e'), px(78, 18, 8, 5, '#e0f2fe'),
      // Flocos caindo lá fora
      px(48, 10 + (f * 3) % 22, 2, 2, '#ffffff'),
      px(68, 14 + ((f + 3) * 3) % 22, 2, 2, '#bae6fd'),
      // Arco rochoso da toca quentinha + neve acumulada nas bordas
      px(0, 0, 28, 45, '#1e293b'),
      px(92, 0, 28, 45, '#1e293b'),
      px(24, 0, 72, 9, '#1e293b'),
      px(24, 8, 12, 3, '#cbd5e1'),
      px(84, 8, 12, 3, '#cbd5e1'),
      // Piso da toca + ninho quentinho atrás do monstrinho
      px(0, 45, 120, 20, '#334155'),
      px(0, 45, 120, 2, '#64748b'),
      px(32, 32, 56, 20, '#78350f'),
      px(36, 34, 48, 14, '#fef3c7'),
    ].join('');
  }

  return null;
}

function renderActionRoomFront(action, f) {
  const t = f % 2;

  // 🪵 Charrete / Carroça artesanal da Vila do Zelo (rodas de madeira com aros + lampião aceso!)
  if (action === 'drive_home') {
    const bump = f % 2 === 0 ? 0 : -1;
    const atmo = getWorldAtmosphere();
    const lanternGlow = atmo.period === 'noite' || atmo.weather !== 'limpo'
      ? px(88, 38 + bump, 22, 8, '#fef08a', 0.28)
      : '';
    return [
      lanternGlow,
      // Laterais de madeira da charrete com faixas de ferro e detalhe dourado
      px(35, 40 + bump, 52, 11, '#92400e'),
      px(35, 40 + bump, 52, 2, '#b45309'),
      px(35, 45 + bump, 52, 1, '#78350f'),
      px(48, 40 + bump, 2, 11, '#451a03'),
      px(72, 40 + bump, 2, 11, '#451a03'),
      // Lampião dourado na frente da charrete!
      px(85, 36 + bump, 4, 5, '#fde047'),
      px(84, 35 + bump, 6, 1, '#78350f'),
      px(84, 41 + bump, 6, 1, '#78350f'),
      // Rodas de madeira com raios girando
      px(41, 47, 10, 10, '#451a03'),
      px(43, 49, 6, 6, '#92400e'),
      px(45 + (f % 2), 51, 2, 2, '#f59e0b'),
      px(69, 47, 10, 10, '#451a03'),
      px(71, 49, 6, 6, '#92400e'),
      px(73 + (f % 2), 51, 2, 2, '#f59e0b'),
      // Poeirinha mágica atrás das rodas
      px(29 - (f % 3) * 3, 52 - (f % 2), 3, 2, '#d6d3d1', 0.7),
      px(23 - (f % 3) * 2, 50 - (f % 2), 2, 2, '#fef08a', 0.65),
    ].join('');
  }

  // 🐻❄️ Cobertor quentinho de pelúcia cobrindo o monstrinho em hibernação!
  if (action === 'hibernate') {
    const breath = f % 2 === 0 ? 0 : 1;
    return [
      px(36, 40 + breath, 48, 12, '#0284c7'),
      px(36, 40 + breath, 48, 3, '#e0f2fe'),
      px(42, 46 + breath, 6, 2, '#bae6fd', 0.6),
      px(72, 45 + breath, 6, 2, '#bae6fd', 0.6),
      px(32, 51, 56, 4, '#78350f'),
    ].join('');
  }

  // ♨️ Borda frontal da Tina de Madeira das Termas + espuma fofa!
  if (action === 'bath') {
    return [
      // Espuma quentinha na superfície da água
      px(38, 41 + t, 8, 4, '#ffffff'),
      px(46, 40, 10, 5, '#f0f9ff'),
      px(56, 41 - t, 10, 4, '#ffffff'),
      px(66, 40, 10, 5, '#f0f9ff'),
      px(74, 41 + t, 8, 4, '#ffffff'),
      // Tina artesanal de madeira com aros de ferro!
      px(34, 43, 52, 3, '#b45309'),
      px(36, 46, 48, 12, '#92400e'),
      px(36, 49, 48, 2, '#475569'),
      px(36, 55, 48, 2, '#475569'),
      px(46, 46, 1, 12, '#78350f'),
      px(59, 46, 1, 12, '#78350f'),
      px(72, 46, 1, 12, '#78350f'),
    ].join('');
  }

  // 🍖 Mesa de jantar de madeira + pratinho na frente do monstrinho!
  if (action === 'eat' || action === 'kitchen_wait') {
    return [
      px(30, 47, 60, 4, '#b45309'),
      px(30, 47, 60, 1, '#d97706'),
      px(34, 51, 4, 12, '#78350f'),
      px(82, 51, 4, 12, '#78350f'),
      // Pratinho branco na mesa
      px(68, 45, 16, 2, '#ffffff'),
      px(70, 46, 12, 1, '#cbd5e1'),
    ].join('');
  }

  // 🌙 Colcha de retalhos quentinha da Vila cobrindo o monstrinho na cama de madeira!
  if (action === 'sleep' || action === 'sleep_pet') {
    const breath = t ? 0 : -1;
    return [
      // Borda dobrada creme da colcha
      px(36, 42 + breath, 48, 3, '#fef3c7'),
      // Colcha artesanal de retalhos da Vila (bordô, azul-safira e costura dourada!)
      px(36, 45 + breath, 16, 11, '#991b1b'),
      px(52, 45 + breath, 16, 11, '#1e3a8a'),
      px(68, 45 + breath, 16, 11, '#991b1b'),
      px(36, 50 + breath, 48, 1, '#f59e0b', 0.75),
      px(52, 45 + breath, 1, 11, '#f59e0b', 0.75),
      px(68, 45 + breath, 1, 11, '#f59e0b', 0.75),
      // Peseira de madeira entalhada da cama
      px(34, 55, 52, 4, '#5c2d16'),
      px(34, 55, 52, 1, '#92400e'),
    ].join('');
  }

  return '';
}

function renderFrameSvg(pet, action, f, opts = {}) {
  const isHibernating = action === 'hibernate' || Boolean(pet.is_hibernating);
  const isSleeping =
    action === 'sleep' ||
    action === 'sleep_pet' ||
    isHibernating ||
    Boolean(pet.is_sleeping);
  const effAction = isHibernating
    ? 'hibernate'
    : action === 'sleep_pet'
    ? 'sleep_pet'
    : isSleeping
    ? 'sleep'
    : action;
  const actionBg = pet.stage?.key !== 'ovo' ? renderActionRoomBack(effAction, f) : null;
  const actionFront = pet.stage?.key !== 'ovo' ? renderActionRoomFront(effAction, f) : '';

  const isOutdoorCustom = ['praia', 'floresta', 'sakura', 'doces', 'neve'].includes(pet.equipped_bg);
  const outdoorWeather = !actionBg && isOutdoorCustom ? renderWeatherOverlay(getWorldAtmosphere(), f, false) : '';

  const bgLayer = actionBg
    ? actionBg
    : `${renderPixelBg(pet.equipped_bg, f)}${renderRoomDecor(pet.equipped_decor, f)}${renderRoomToy(pet.equipped_toy, f)}${outdoorWeather}`;

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${OUT_W}" height="${OUT_H}" viewBox="0 0 ${GW} ${GH}" shape-rendering="crispEdges">
      ${bgLayer}
      ${renderPixelMonster(pet, effAction, f)}
      ${actionFront}
      ${renderPixelEffects(effAction, f, opts)}
      ${renderPixelHud(pet, opts)}
    </svg>
  `;
}

/**
 * Gera GIF animado Pixel-Art (6 quadros, 480x260) em tempo real.
 * @param {object} pet
 * @param {'idle' | 'eat' | 'play' | 'bath' | 'sleep' | 'pet' | 'visit'} [action='idle']
 * @param {{ isPreview?: boolean }} [opts]
 * @returns {Buffer}
 */
function renderPetGif(pet, action = 'idle', opts = {}) {
  const gif = GIFEncoder();
  let sharedPalette = null;

  for (let f = 0; f < 6; f += 1) {
    const svg = renderFrameSvg(pet, action, f, opts);
    const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: OUT_W } });
    const rendered = resvg.render();
    const rgba = rendered.pixels;

    if (!sharedPalette) {
      sharedPalette = quantize(rgba, 96);
    }
    const index = applyPalette(rgba, sharedPalette);
    gif.writeFrame(index, rendered.width, rendered.height, {
      palette: sharedPalette,
      delay: 180,
      repeat: 0,
    });
  }

  gif.finish();
  return Buffer.from(gif.bytes());
}

/**
 * Gera uma miniatura PNG (96x96) do rosto/corpo do monstrinho atual para usar como ícone no topo do Embed.
 * @param {object} pet
 * @param {string} [action='idle']
 * @returns {Buffer}
 */
function renderPetAvatarPng(pet, action = 'idle') {
  const palette = PET_COLORS[pet.color] || PET_COLORS.azul;
  const isSleeping = action === 'sleep' || Boolean(pet.is_sleeping);
  const effAction = isSleeping ? 'sleep' : action;

  // Enquadra exatamente a região do monstrinho (ox=50, oy=25 -> viewBox 46..74 x 24..52)
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="46 24 28 28" shape-rendering="crispEdges">
      <rect x="46" y="24" width="28" height="28" fill="#131c33"/>
      <rect x="48" y="26" width="24" height="24" fill="${palette.body}" opacity="0.22"/>
      ${renderPixelMonster(pet, effAction, 0)}
    </svg>
  `;

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 96 } });
  return Buffer.from(resvg.render().asPng());
}

module.exports = {
  renderPetGif,
  renderPetAvatarPng,
  getWorldAtmosphere,
};
