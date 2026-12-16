require('dotenv').config();

const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const session = require('express-session');

// Conecta ao mesmo banco SQLite (WAL mode) usado pelo bot
const db = require('../src/database/db');
const guildRepo = require('../src/database/repositories/guildRepo');
const infractionRepo = require('../src/database/repositories/infractionRepo');
const levelRepo = require('../src/database/repositories/levelRepo');
const economyRepo = require('../src/database/repositories/economyRepo');
const wordFilterRepo = require('../src/database/repositories/wordFilterRepo');
const autoResponseRepo = require('../src/database/repositories/autoResponseRepo');
const levelRoleRepo = require('../src/database/repositories/levelRoleRepo');
const scheduledRepo = require('../src/database/repositories/scheduledRepo');
const mascotRepo = require('../src/database/repositories/mascotRepo');
const weeklyRepo = require('../src/database/repositories/weeklyRepo');
const petRepo = require('../src/database/repositories/petRepo');
const { renderPetGif } = require('../src/utils/petRenderer');
const { PET_COLORS, PET_SHOP } = require('../src/utils/petCatalog');

const PORT = Number(process.env.WEB_PORT) || 3000;
const WEB_URL = (process.env.WEB_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const CLIENT_ID = process.env.CLIENT_ID || '';
const CLIENT_SECRET = process.env.DISCORD_CLIENT_SECRET || '';
const BOT_TOKEN = process.env.DISCORD_TOKEN || '';
const SESSION_SECRET =
  process.env.SESSION_SECRET || 'zelo-dev-secret-troque-em-producao';

const OAUTH_CONFIGURED = Boolean(CLIENT_ID && CLIENT_SECRET);
const DISCORD_API = 'https://discord.com/api/v10';

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

// Arquivos estáticos do site e artes oficiais do Zelo
app.use('/assets', express.static(path.join(process.cwd(), 'assets')));
app.use(express.static(path.join(__dirname, 'public')));

// --- Helpers da API do Discord ---

async function discordApiFetch(endpoint, token, isBot = false) {
  const res = await fetch(`${DISCORD_API}${endpoint}`, {
    headers: {
      Authorization: `${isBot ? 'Bot' : 'Bearer'} ${token}`,
    },
  });
  if (!res.ok) return null;
  return res.json();
}

function isGuildAdmin(guild) {
  try {
    const perms = BigInt(guild.permissions || 0);
    return (perms & 0x8n) === 0x8n || Boolean(guild.owner);
  } catch {
    return false;
  }
}

function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ erro: 'Faça login com o Discord primeiro.' });
  }
  return next();
}

function requireGuildAccess(req, res, next) {
  const guildId = req.params.id;
  const allowed = (req.session.adminGuilds || []).some((g) => g.id === guildId);
  if (!allowed) {
    return res
      .status(403)
      .json({ erro: 'Você não tem permissão de Administrador neste servidor.' });
  }
  return next();
}

// --- Rotas de Autenticação (Discord OAuth2 + Modo Demonstração Local) ---

app.get('/auth/discord', (req, res) => {
  if (!OAUTH_CONFIGURED) {
    return res.redirect('/auth/demo');
  }

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${WEB_URL}/auth/callback`,
    response_type: 'code',
    scope: 'identify guilds',
  });

  return res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
});

app.get('/auth/callback', async (req, res) => {
  const code = req.query.code;
  if (!code || !OAUTH_CONFIGURED) {
    return res.redirect('/?erro=oauth');
  }

  try {
    const tokenRes = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: `${WEB_URL}/auth/callback`,
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect('/?erro=token');
    }

    const tokenData = await tokenRes.json();
    const user = await discordApiFetch('/users/@me', tokenData.access_token);
    const userGuilds =
      (await discordApiFetch('/users/@me/guilds', tokenData.access_token)) || [];

    // Busca os servidores em que o bot Zelo está para marcar botPresent
    let botGuildIds = new Set();
    if (BOT_TOKEN) {
      const botGuilds = (await discordApiFetch('/users/@me/guilds', BOT_TOKEN, true)) || [];
      botGuildIds = new Set(botGuilds.map((g) => g.id));
    }

    const adminGuilds = userGuilds
      .filter(isGuildAdmin)
      .map((g) => ({
        id: g.id,
        name: g.name,
        icon: g.icon
          ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=128`
          : null,
        botPresent: botGuildIds.has(g.id),
      }))
      .sort((a, b) => Number(b.botPresent) - Number(a.botPresent));

    req.session.user = {
      id: user.id,
      username: user.global_name || user.username,
      avatar: user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
        : '/assets/zelo-redondo.png',
      demo: false,
    };
    req.session.adminGuilds = adminGuilds;

    return res.redirect('/painel');
  } catch (error) {
    console.error('[WEB OAUTH] Erro no callback:', error.message);
    return res.redirect('/?erro=interno');
  }
});

// Modo Demonstração Local (usado apenas se DISCORD_CLIENT_SECRET ainda não foi preenchido)
app.get('/auth/demo', (req, res) => {
  if (OAUTH_CONFIGURED) {
    return res.redirect('/auth/discord');
  }

  const savedGuilds = guildRepo.getAllSettings();
  const demoGuilds =
    savedGuilds.length > 0
      ? savedGuilds.map((g, i) => ({
          id: g.guild_id,
          name: `Servidor #${i + 1} (${g.guild_id})`,
          icon: null,
          botPresent: true,
        }))
      : [
          {
            id: 'servidor-demonstracao',
            name: 'Servidor de Demonstração do Zelo',
            icon: null,
            botPresent: true,
          },
        ];

  req.session.user = {
    id: 'demo-admin',
    username: 'Administrador (Modo Prévia)',
    avatar: '/assets/zelo-redondo.png',
    demo: true,
  };
  req.session.adminGuilds = demoGuilds;

  return res.redirect('/painel');
});

app.get('/auth/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

// --- API Pública (Landing Page + Catálogo Real de Comandos) ---

let cachedPublicCommands = null;

function loadPublicCommands() {
  if (cachedPublicCommands) return cachedPublicCommands;
  const root = path.join(process.cwd(), 'src', 'commands');
  const list = [];
  if (!fs.existsSync(root)) return list;

  const categories = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  for (const cat of categories) {
    const files = fs
      .readdirSync(path.join(root, cat))
      .filter((f) => f.endsWith('.js'));

    for (const file of files) {
      try {
        const cmd = require(path.join(root, cat, file));
        if (cmd?.data?.toJSON) {
          const json = cmd.data.toJSON();
          list.push({
            name: json.name,
            description: json.description,
            category: cat,
          });
        }
      } catch {
        // Ignora comandos com erro
      }
    }
  }

  cachedPublicCommands = list.sort((a, b) => a.name.localeCompare(b.name));
  return cachedPublicCommands;
}

// Cache leve de GIFs de prévia do monstrinho no site (evita re-renderizar o mesmo estado)
const petPreviewCache = new Map();
const ALLOWED_PREVIEW_ACTIONS = new Set([
  'idle',
  'eat',
  'bath',
  'sleep',
  'pet',
  'wardrobe',
  'play_menu',
  'play_futebol',
  'play_game',
  'play_pintar',
  'play_dancar',
  'market_comida',
  'market_roupa',
  'market_quarto',
  'market_cenario',
  'market_estilo',
  'explore_menu',
  'explore_floresta',
  'explore_caverna',
  'explore_ilha',
  'drive_home',
  'hibernate',
]);

app.get('/api/public/pet-preview.gif', (req, res) => {
  try {
    const color = PET_COLORS[req.query.color] ? String(req.query.color) : 'azul';
    const action = ALLOWED_PREVIEW_ACTIONS.has(req.query.action) ? String(req.query.action) : 'idle';
    const hat = String(req.query.hat || 'none').slice(0, 24);
    const outfit = String(req.query.outfit || 'lenco').slice(0, 24);
    const eyewear = String(req.query.eyewear || 'none').slice(0, 24);
    const bg = String(req.query.bg || 'quarto').slice(0, 24);
    const decor = String(req.query.decor || 'none').slice(0, 24);
    const toy = String(req.query.toy || 'none').slice(0, 24);
    const foodId = String(req.query.foodId || 'food_maca').slice(0, 24);
    const hourBucket = new Date().getHours();
    const cacheKey = `${color}|${action}|${hat}|${outfit}|${eyewear}|${bg}|${decor}|${toy}|${foodId}|${hourBucket}`;

    let gifBuf = petPreviewCache.get(cacheKey);
    if (!gifBuf) {
      const demoPet = {
        name: 'Zelinho',
        gender: 'macho',
        color,
        level: 5,
        stage: { key: 'jovem', title: '⭐ Jovem', scale: 0.96 },
        mood: action === 'hibernate' ? 'hibernando' : action === 'sleep' ? 'dormindo' : 'feliz',
        hunger: 85,
        energy: 90,
        happiness: 98,
        hygiene: 92,
        is_sleeping: action === 'sleep' ? 1 : 0,
        is_hibernating: action === 'hibernate' ? 1 : 0,
        equipped_hat: hat,
        equipped_outfit: outfit,
        equipped_eyewear: eyewear,
        equipped_bg: bg,
        equipped_decor: decor,
        equipped_toy: toy,
      };
      gifBuf = renderPetGif(demoPet, action, { foodId });
      if (petPreviewCache.size > 90) {
        petPreviewCache.delete(petPreviewCache.keys().next().value);
      }
      petPreviewCache.set(cacheKey, gifBuf);
    }

    res.setHeader('Content-Type', 'image/gif');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.send(gifBuf);
  } catch (err) {
    console.error('[WEB PET PREVIEW]', err.message);
    return res.status(500).end();
  }
});

app.get('/api/public/catalog', (_req, res) => {
  res.json({
    colors: PET_COLORS,
    shop: Object.values(PET_SHOP),
  });
});

app.get('/api/public/commands', (req, res) => {
  res.json({ commands: loadPublicCommands() });
});

app.get('/api/public/info', (req, res) => {
  const guildsCount =
    db.prepare('SELECT COUNT(*) AS c FROM guild_settings').get()?.c || 0;
  const usersCount =
    db.prepare('SELECT COUNT(DISTINCT user_id) AS c FROM levels').get()?.c || 0;
  const totalCoins =
    db.prepare('SELECT COALESCE(SUM(wallet + bank), 0) AS s FROM economy').get()?.s || 0;
  const petsCount =
    db.prepare('SELECT COUNT(*) AS c FROM user_pets').get()?.c || 0;
  const topPets = petRepo.getTopPets(5).map((p) => ({
    name: p.name,
    level: p.level,
    stage: p.stage.title,
    color: p.color,
    wins: p.wins,
    totalCare: p.total_care,
    isHibernating: Boolean(p.is_hibernating),
  }));

  const inviteUrl = CLIENT_ID
    ? `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`
    : '#configurar-client-id';

  res.json({
    oauthConfigured: OAUTH_CONFIGURED,
    inviteUrl,
    stats: {
      guilds: Math.max(1, guildsCount),
      commands: loadPublicCommands().length || 42,
      rankedUsers: usersCount,
      totalCoins,
      petsCount,
    },
    topPets,
  });
});

// --- API Autenticada do Dashboard ---

app.get('/api/me', requireAuth, (req, res) => {
  const inviteBase = CLIENT_ID
    ? `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`
    : '#';

  res.json({
    user: req.session.user,
    guilds: req.session.adminGuilds || [],
    inviteBase,
  });
});

app.get('/api/guilds/:id/overview', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const settings = guildRepo.getSettings(guildId);
  const mascot = mascotRepo.getMascot(guildId);
  const weekly = weeklyRepo.getWeeklySummary(guildId);

  const openTickets =
    db
      .prepare("SELECT COUNT(*) AS c FROM tickets WHERE guild_id = ? AND status = 'OPEN'")
      .get(guildId)?.c || 0;
  const totalInfractions =
    db
      .prepare('SELECT COUNT(*) AS c FROM infractions WHERE guild_id = ?')
      .get(guildId)?.c || 0;
  const totalCoins =
    db
      .prepare('SELECT COALESCE(SUM(wallet + bank), 0) AS s FROM economy WHERE guild_id = ?')
      .get(guildId)?.s || 0;

  // Busca canais e cargos reais do servidor via API REST do Discord (se o token do bot existir)
  let channels = [];
  let roles = [];
  if (BOT_TOKEN && guildId !== 'servidor-demonstracao') {
    const rawChannels = (await discordApiFetch(`/guilds/${guildId}/channels`, BOT_TOKEN, true)) || [];
    const rawRoles = (await discordApiFetch(`/guilds/${guildId}/roles`, BOT_TOKEN, true)) || [];

    channels = rawChannels
      .filter((c) => [0, 2, 4, 5].includes(c.type))
      .map((c) => ({ id: c.id, name: c.name, type: c.type }))
      .sort((a, b) => a.name.localeCompare(b.name));

    roles = rawRoles
      .filter((r) => r.id !== guildId && !r.managed)
      .map((r) => ({ id: r.id, name: r.name, color: r.color, position: r.position }))
      .sort((a, b) => b.position - a.position);
  }

  res.json({
    settings,
    mascot,
    weekly,
    metrics: {
      openTickets,
      totalInfractions,
      totalCoins,
    },
    channels,
    roles,
  });
});

app.patch('/api/guilds/:id/settings', requireAuth, requireGuildAccess, (req, res) => {
  const updated = guildRepo.updateSettings(req.params.id, req.body || {});
  res.json({ ok: true, settings: updated });
});

// Palavras Proibidas
app.get('/api/guilds/:id/words', requireAuth, requireGuildAccess, (req, res) => {
  res.json({ words: wordFilterRepo.getWords(req.params.id) });
});

app.post('/api/guilds/:id/words', requireAuth, requireGuildAccess, (req, res) => {
  const word = String(req.body?.word || '').trim();
  if (word.length < 2) {
    return res.status(400).json({ erro: 'Informe uma palavra com pelo menos 2 letras.' });
  }
  wordFilterRepo.addWord(req.params.id, word);
  return res.json({ ok: true, words: wordFilterRepo.getWords(req.params.id) });
});

app.delete('/api/guilds/:id/words/:word', requireAuth, requireGuildAccess, (req, res) => {
  wordFilterRepo.removeWord(req.params.id, decodeURIComponent(req.params.word));
  res.json({ ok: true, words: wordFilterRepo.getWords(req.params.id) });
});

// Respostas Automáticas
app.get('/api/guilds/:id/responses', requireAuth, requireGuildAccess, (req, res) => {
  res.json({ responses: autoResponseRepo.getResponses(req.params.id) });
});

app.post('/api/guilds/:id/responses', requireAuth, requireGuildAccess, (req, res) => {
  const trigger = String(req.body?.trigger || '').trim();
  const response = String(req.body?.response || '').trim();
  if (!trigger || !response) {
    return res.status(400).json({ erro: 'Preencha o gatilho e a resposta.' });
  }
  autoResponseRepo.setResponse(req.params.id, trigger, response);
  return res.json({ ok: true, responses: autoResponseRepo.getResponses(req.params.id) });
});

app.delete('/api/guilds/:id/responses/:trigger', requireAuth, requireGuildAccess, (req, res) => {
  autoResponseRepo.removeResponse(req.params.id, decodeURIComponent(req.params.trigger));
  res.json({ ok: true, responses: autoResponseRepo.getResponses(req.params.id) });
});

// Loja do Servidor
app.get('/api/guilds/:id/shop', requireAuth, requireGuildAccess, (req, res) => {
  res.json({ items: economyRepo.getShopItems(req.params.id) });
});

app.post('/api/guilds/:id/shop', requireAuth, requireGuildAccess, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  const price = Number(req.body?.price);
  const roleId = req.body?.roleId ? String(req.body.roleId).trim() : null;

  if (!name || !description || !Number.isInteger(price) || price <= 0) {
    return res.status(400).json({ erro: 'Informe nome, descrição e preço inteiro positivo.' });
  }

  economyRepo.addShopItem(req.params.id, { name, description, price, roleId });
  return res.json({ ok: true, items: economyRepo.getShopItems(req.params.id) });
});

app.delete('/api/guilds/:id/shop/:itemId', requireAuth, requireGuildAccess, (req, res) => {
  economyRepo.removeShopItem(req.params.id, Number(req.params.itemId));
  res.json({ ok: true, items: economyRepo.getShopItems(req.params.id) });
});

// Cargos por Nível
app.get('/api/guilds/:id/level-roles', requireAuth, requireGuildAccess, (req, res) => {
  res.json({ roles: levelRoleRepo.getLevelRoles(req.params.id) });
});

app.post('/api/guilds/:id/level-roles', requireAuth, requireGuildAccess, (req, res) => {
  const level = Number(req.body?.level);
  const roleId = String(req.body?.roleId || '').trim();
  if (!Number.isInteger(level) || level < 1 || !roleId) {
    return res.status(400).json({ erro: 'Informe um nível válido (>= 1) e um cargo.' });
  }
  levelRoleRepo.setLevelRole(req.params.id, level, roleId);
  return res.json({ ok: true, roles: levelRoleRepo.getLevelRoles(req.params.id) });
});

app.delete('/api/guilds/:id/level-roles/:level', requireAuth, requireGuildAccess, (req, res) => {
  levelRoleRepo.removeLevelRole(req.params.id, Number(req.params.level));
  res.json({ ok: true, roles: levelRoleRepo.getLevelRoles(req.params.id) });
});

// Mensagens Agendadas
app.get('/api/guilds/:id/scheduled', requireAuth, requireGuildAccess, (req, res) => {
  res.json({ jobs: scheduledRepo.getGuildScheduled(req.params.id) });
});

app.post('/api/guilds/:id/scheduled', requireAuth, requireGuildAccess, (req, res) => {
  const channelId = String(req.body?.channelId || '').trim();
  const hours = Number(req.body?.hours);
  const content = String(req.body?.content || '').trim();

  if (!channelId || !Number.isInteger(hours) || hours < 1 || !content) {
    return res.status(400).json({ erro: 'Informe canal, intervalo em horas (>= 1) e mensagem.' });
  }
  scheduledRepo.createScheduled({
    guildId: req.params.id,
    channelId,
    content,
    intervalMinutes: hours * 60,
  });
  return res.json({ ok: true, jobs: scheduledRepo.getGuildScheduled(req.params.id) });
});

app.delete('/api/guilds/:id/scheduled/:jobId', requireAuth, requireGuildAccess, (req, res) => {
  scheduledRepo.removeScheduled(req.params.id, Number(req.params.jobId));
  res.json({ ok: true, jobs: scheduledRepo.getGuildScheduled(req.params.id) });
});

// Infrações e Ranking
app.get('/api/guilds/:id/infractions', requireAuth, requireGuildAccess, (req, res) => {
  res.json({ infractions: infractionRepo.getGuildInfractions(req.params.id, 30) });
});

app.get('/api/guilds/:id/ranking', requireAuth, requireGuildAccess, (req, res) => {
  res.json({
    levels: levelRepo.getLeaderboard(req.params.id, 15),
    rich: economyRepo.getRichLeaderboard(req.params.id, 15),
  });
});

// Exportar Backup JSON completo do servidor direto pelo Dashboard
app.get('/api/guilds/:id/backup', requireAuth, requireGuildAccess, (req, res) => {
  const guildId = req.params.id;
  const payload = {
    exportado_em: new Date().toISOString(),
    servidor_id: guildId,
    configuracoes: guildRepo.getSettings(guildId),
    palavras_proibidas: wordFilterRepo.getWords(guildId),
    respostas_automaticas: autoResponseRepo.getResponses(guildId),
    cargos_por_nivel: levelRoleRepo.getLevelRoles(guildId),
    mensagens_agendadas: scheduledRepo.getGuildScheduled(guildId),
    loja_servidor: economyRepo.getShopItems(guildId),
  };

  res.setHeader(
    'Content-Disposition',
    `attachment; filename="backup-zelo-${guildId}.json"`
  );
  res.json(payload);
});

// Enviar Anúncio em Embed direto do Dashboard para um canal do Discord
app.post('/api/guilds/:id/announce', requireAuth, requireGuildAccess, async (req, res) => {
  if (!BOT_TOKEN) {
    return res.status(400).json({ erro: 'DISCORD_TOKEN não configurado no servidor.' });
  }

  const channelId = String(req.body?.channelId || '').trim();
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const colorHex = String(req.body?.color || '#3B82F6').replace('#', '');
  const imageUrl = String(req.body?.imageUrl || '').trim();

  if (!channelId || !title || !description) {
    return res.status(400).json({ erro: 'Escolha um canal e preencha título e mensagem.' });
  }

  const colorInt = /^[0-9a-fA-F]{6}$/.test(colorHex)
    ? parseInt(colorHex, 16)
    : 0x3b82f6;

  const embed = {
    title: title.slice(0, 256),
    description: description.slice(0, 4000),
    color: colorInt,
    footer: { text: `Enviado pelo Painel Web do Zelo • por ${req.session.user.username}` },
    timestamp: new Date().toISOString(),
  };

  if (imageUrl && /^https?:\/\/.+/.test(imageUrl)) {
    embed.image = { url: imageUrl };
  }

  try {
    const discordRes = await fetch(`${DISCORD_API}/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${BOT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ embeds: [embed] }),
    });

    if (!discordRes.ok) {
      return res.status(400).json({
        erro: 'Não foi possível enviar no canal selecionado. Verifique as permissões do Zelo.',
      });
    }

    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ erro: `Falha ao enviar anúncio: ${error.message}` });
  }
});

// --- Páginas HTML ---

app.get('/painel', (req, res) => {
  if (!req.session.user) {
    return res.redirect('/auth/discord');
  }
  return res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

function renderLegalPage(title, mdFileName) {
  const filePath = path.join(process.cwd(), 'docs', mdFileName);
  const raw = fs.existsSync(filePath)
    ? fs.readFileSync(filePath, 'utf-8')
    : 'Documento indisponível.';

  const safeHtml = raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/\n\n/g, '</p><p>');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title} • Zelo</title>
  <link rel="icon" href="/assets/zelo-icone-moderno.png" />
  <link rel="stylesheet" href="/css/style.css" />
</head>
<body class="landing-body">
  <header class="navbar">
    <a href="/" class="brand"><img src="/assets/zelo-icone-moderno.png" alt="Zelo" class="brand-modern" /><span>Zelo</span></a>
    <a href="/" class="btn btn-secondary">← Voltar ao início</a>
  </header>
  <main class="legal-container">
    <article class="card legal-card"><p>${safeHtml}</p></article>
  </main>
</body>
</html>`;
}

app.get('/termos', (req, res) => {
  res.send(renderLegalPage('Termos de Serviço', 'TERMOS_DE_SERVICO.md'));
});

app.get('/privacidade', (req, res) => {
  res.send(renderLegalPage('Política de Privacidade', 'POLITICA_DE_PRIVACIDADE.md'));
});

app.listen(PORT, () => {
  console.log(`[ZELO WEB] 🌐 Site e Dashboard rodando em ${WEB_URL}`);
  if (!OAUTH_CONFIGURED) {
    console.log(
      '[ZELO WEB] ℹ️ DISCORD_CLIENT_SECRET não definido — Modo Prévia Local ativo em /auth/demo.'
    );
  }
});
