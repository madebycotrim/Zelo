require('dotenv').config();

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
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
const giveawayRepo = require('../src/database/repositories/giveawayRepo');
const pollRepo = require('../src/database/repositories/pollRepo');
const warnEscalation = require('../src/utils/warnEscalation');
const socialAlerts = require('../src/utils/socialAlerts');
const { getEnglishMeta } = require('../src/utils/commandI18n');
const { renderPetGif } = require('../src/utils/petRenderer');
const { PET_COLORS, PET_SHOP } = require('../src/utils/petCatalog');
const { SqliteSessionStore } = require('./sqliteSessionStore');
const { registerExtraRoutes } = require('./routes/extras');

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
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Cabeçalhos de segurança HTTP (CSP, clickjacking, MIME sniffing, HSTS em HTTPS)
const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https: https://cdn.discordapp.com",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

app.use((req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP_HEADER);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Rate Limiter leve em memória com limpeza periódica contra flood/DoS
const rateBuckets = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets.entries()) {
    if (now - b.start > 120_000) rateBuckets.delete(k);
  }
}, 60_000).unref();

function createRateLimiter(maxHits, windowMs, scope = 'global') {
  return (req, res, next) => {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${scope}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now - bucket.start > windowMs) {
      rateBuckets.set(key, { start: now, count: 1 });
      return next();
    }
    bucket.count += 1;
    if (bucket.count > maxHits) {
      return res.status(429).json({ erro: 'Muitas requisições em pouco tempo. Aguarde alguns segundos.' });
    }
    return next();
  };
}

// Proteção CSRF (Same-Origin) em todas as requisições de escrita na API
function verifySameOrigin(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const host = req.get('host');
  const origin = req.get('origin');
  const referer = req.get('referer');
  const source = origin || referer;
  if (source) {
    try {
      const parsed = new URL(source);
      if (parsed.host !== host) {
        return res.status(403).json({ erro: 'Requisição bloqueada pela proteção CSRF.' });
      }
    } catch {
      return res.status(403).json({ erro: 'Origem de requisição inválida.' });
    }
  }
  return next();
}

app.use('/api/public/pet-preview.gif', createRateLimiter(35, 60_000, 'pet-gif'));
app.use('/api', createRateLimiter(120, 60_000, 'api'), verifySameOrigin);
app.use('/auth', createRateLimiter(25, 60_000, 'auth'));

app.use(express.json({ limit: '512kb' }));
app.use(
  session({
    name: 'zelo.sid',
    store: new SqliteSessionStore(db),
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: 'auto',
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

function translateDiscordError(rawMsg, status) {
  const lower = String(rawMsg || '').toLowerCase();
  if (lower.includes('only one channel can have a parent_id modified')) {
    return 'Apenas um canal pode mudar de categoria por vez.';
  }
  if (lower.includes('missing permissions')) {
    return 'O Zelo não tem permissão suficiente para fazer isso. Verifique se o cargo do Zelo está acima do cargo ou canal alvo.';
  }
  if (lower.includes('missing access')) {
    return 'O Zelo não tem acesso a este canal ou servidor.';
  }
  if (lower.includes('unknown channel')) return 'Canal não encontrado no Discord.';
  if (lower.includes('unknown role')) return 'Cargo não encontrado no Discord.';
  if (lower.includes('unknown member') || lower.includes('unknown user')) {
    return 'Membro não encontrado no servidor.';
  }
  if (lower.includes('unknown guild')) return 'Servidor não encontrado no Discord.';
  if (lower.includes('unknown message')) return 'Mensagem não encontrada.';
  if (lower.includes('cannot send messages to this user')) {
    return 'Não foi possível enviar mensagem privada para este membro.';
  }
  if (lower.includes('invalid form body')) {
    return 'Algum campo informado não foi aceito pelo Discord. Revise os dados e tente novamente.';
  }
  if (lower.includes('maximum number of')) {
    return 'O servidor atingiu o limite máximo permitido pelo Discord.';
  }
  if (lower.includes('rate limit') || status === 429) {
    return 'Muitas ações em sequência! Aguarde alguns segundos e tente novamente.';
  }
  if (status === 401) return 'Sessão ou credencial do bot expirada.';
  if (status === 403) {
    return 'Permissão negada pelo Discord. Verifique a hierarquia e permissões do cargo do Zelo.';
  }
  if (status === 404) return 'Recurso não encontrado no Discord.';
  return `Não foi possível concluir a ação no Discord (código ${status}). Verifique as permissões do Zelo e tente novamente.`;
}

async function discordBotRequest(endpoint, method = 'GET', body = null) {
  if (!BOT_TOKEN) {
    return { ok: false, status: 400, error: 'Token do bot não configurado no servidor.' };
  }
  const headers = { Authorization: `Bot ${BOT_TOKEN}` };
  const opts = { method, headers };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${DISCORD_API}${endpoint}`, opts);
  if (res.status === 204) {
    return { ok: true, status: 204, data: null };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const rawMsg = data && (data.message || data.erro);
    if (rawMsg) {
      console.warn(`[DISCORD API ${res.status}] ${method} ${endpoint}: ${rawMsg}`);
    }
    const msg = translateDiscordError(rawMsg, res.status);
    return { ok: false, status: res.status, error: msg, data };
  }
  return { ok: true, status: res.status, data };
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

// Cache leve (5 min) para resolver IDs do Discord em username + avatar real no painel
const userProfileCache = new Map();
const USER_CACHE_TTL_MS = 5 * 60 * 1000;

async function resolveUserMap(guildId, userIds = []) {
  const result = {};
  const unique = [...new Set(userIds.filter((id) => /^\d{15,22}$/.test(String(id || ''))))];
  const now = Date.now();
  const missing = [];

  for (const uid of unique) {
    const cached = userProfileCache.get(uid);
    if (cached && now - cached.ts < USER_CACHE_TTL_MS) {
      result[uid] = cached.data;
    } else {
      missing.push(uid);
    }
  }

  if (BOT_TOKEN && missing.length > 0) {
    const batch = missing.slice(0, 20);
    await Promise.all(
      batch.map(async (uid) => {
        const uRes = await discordBotRequest(`/users/${uid}`);
        if (uRes.ok && uRes.data) {
          const info = {
            id: uid,
            username: uRes.data.global_name || uRes.data.username || `ID ${uid}`,
            tag: uRes.data.username || uid,
            avatar: uRes.data.avatar
              ? `https://cdn.discordapp.com/avatars/${uid}/${uRes.data.avatar}.png?size=64`
              : '/assets/zelo-icone-moderno.png',
          };
          userProfileCache.set(uid, { ts: Date.now(), data: info });
          result[uid] = info;
        }
      })
    );
    if (userProfileCache.size > 600) {
      const oldest = userProfileCache.keys().next().value;
      userProfileCache.delete(oldest);
    }
  }

  return result;
}

function recordWebAudit(guildId, user, action, details = '') {
  try {
    db.prepare(
      `INSERT INTO web_audit_logs (guild_id, user_id, username, action, details)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      guildId,
      String(user?.id || '0'),
      String(user?.username || 'Admin').slice(0, 64),
      String(action || 'AÇÃO').slice(0, 64),
      String(details || '').slice(0, 240)
    );
  } catch {
    // tabela pode não estar inicializada antes do registro
  }
}

// --- Rotas de Autenticação (Discord OAuth2) ---

app.get('/auth/discord', (req, res) => {
  if (!OAUTH_CONFIGURED) {
    return res.redirect('/?erro=oauth_config');
  }

  // Nonce criptográfico OAuth2 `state` contra Login CSRF + destino seguro
  const state = crypto.randomBytes(24).toString('hex');
  const nextRaw = String(req.query.next || '/painel');
  const safeNext = ['/painel', '/cabine'].includes(nextRaw) ? nextRaw : '/painel';
  req.session.oauthState = state;
  req.session.oauthReturnTo = safeNext;

  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${WEB_URL}/auth/callback`,
    response_type: 'code',
    scope: 'identify guilds',
    state,
  });

  return req.session.save(() => {
    res.redirect(`https://discord.com/oauth2/authorize?${params.toString()}`);
  });
});

app.get('/auth/callback', async (req, res) => {
  const code = req.query.code;
  const incomingState = String(req.query.state || '');
  const expectedState = String(req.session.oauthState || '');
  const returnTo = ['/painel', '/cabine'].includes(req.session.oauthReturnTo)
    ? req.session.oauthReturnTo
    : '/painel';
  delete req.session.oauthState;
  delete req.session.oauthReturnTo;

  const stateValid =
    incomingState.length > 0 &&
    incomingState.length === expectedState.length &&
    crypto.timingSafeEqual(Buffer.from(incomingState), Buffer.from(expectedState));

  if (!code || !OAUTH_CONFIGURED || !stateValid) {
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

    const sessionUser = {
      id: user.id,
      username: user.global_name || user.username,
      avatar: user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
        : '/assets/zelo-icone-moderno.png',
    };

    // Regenera o ID da sessão no login (proteção contra Session Fixation)
    return req.session.regenerate((err) => {
      if (err) return res.redirect('/?erro=interno');
      req.session.user = sessionUser;
      req.session.adminGuilds = adminGuilds;
      return req.session.save(() => res.redirect(returnTo));
    });
  } catch (error) {
    console.error('[WEB OAUTH] Erro no callback:', error.message);
    return res.redirect('/?erro=interno');
  }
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
          const enMeta = getEnglishMeta(json.name);
          list.push({
            name: json.name,
            description: json.description,
            enName: enMeta?.enName || json.name,
            enDescription: enMeta?.enDescription || json.description,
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
  'play_baus',
  'play_charada',
  'dream',
  'market_comida',
  'market_roupa',
  'market_quarto',
  'market_cenario',
  'market_estilo',
  'explore_menu',
  'explore_floresta',
  'explore_caverna',
  'explore_ilha',
  'egg_hatch',
  'forge',
  'refuse_pet',
  'refuse_play',
  'trick',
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
    const level = Math.max(1, Math.min(99, parseInt(req.query.level || '5', 10) || 5));
    const stageKeyMap = { ovo: 'ovo', filhote: 'filhote', jovem: 'jovem', guardiao: 'guardiao', lendario: 'lendario' };
    const stageKey = stageKeyMap[req.query.stage] || (level < 2 ? 'ovo' : level < 5 ? 'filhote' : level < 10 ? 'jovem' : level < 18 ? 'guardiao' : 'lendario');
    const hourBucket = new Date().getHours();
    const cacheKey = `${color}|${action}|${hat}|${outfit}|${eyewear}|${bg}|${decor}|${toy}|${foodId}|${level}|${stageKey}|${hourBucket}`;

    let gifBuf = petPreviewCache.get(cacheKey);
    if (!gifBuf) {
      const demoPet = {
        name: 'Zelinho',
        gender: 'macho',
        color,
        level,
        stage: { key: stageKey, title: stageKey, scale: 0.96 },
        mood: action === 'sleep' ? 'dormindo' : 'feliz',
        hunger: 85,
        energy: 90,
        happiness: 98,
        hygiene: 92,
        is_sleeping: action === 'sleep' ? 1 : 0,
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

function buildPublicSnapshot() {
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

  return {
    stats: {
      guilds: guildsCount,
      commands: loadPublicCommands().length,
      rankedUsers: usersCount,
      totalCoins,
      petsCount,
    },
    topPets,
  };
}

app.get('/api/public/info', (req, res) => {
  const snap = buildPublicSnapshot();
  const inviteUrl = CLIENT_ID
    ? `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`
    : '#configurar-client-id';

  res.json({
    oauthConfigured: OAUTH_CONFIGURED,
    inviteUrl,
    ...snap,
  });
});

// Stream SSE leve para telemetria ao vivo da página inicial (1 consulta compartilhada a cada 8s, só envia se mudar)
const liveSseClients = new Set();
let liveSseTimer = null;
let lastLiveJson = '';

function ensureLiveBroadcastLoop() {
  if (liveSseTimer || liveSseClients.size === 0) return;
  liveSseTimer = setInterval(() => {
    if (liveSseClients.size === 0) {
      clearInterval(liveSseTimer);
      liveSseTimer = null;
      return;
    }
    try {
      const json = JSON.stringify(buildPublicSnapshot());
      if (json !== lastLiveJson) {
        lastLiveJson = json;
        const chunk = `data: ${json}\n\n`;
        for (const clientRes of liveSseClients) {
          clientRes.write(chunk);
        }
      }
    } catch {
      // ignora falha transitória
    }
  }, 8_000);
  liveSseTimer.unref();
}

app.get('/api/public/live', (req, res) => {
  if (liveSseClients.size >= 200) {
    return res.status(503).end();
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const initialJson = JSON.stringify(buildPublicSnapshot());
  lastLiveJson = initialJson;
  res.write(`data: ${initialJson}\n\n`);

  liveSseClients.add(res);
  ensureLiveBroadcastLoop();

  const keepAlive = setInterval(() => {
    res.write(': ping\n\n');
  }, 30_000);
  keepAlive.unref();

  req.on('close', () => {
    clearInterval(keepAlive);
    liveSseClients.delete(res);
    if (liveSseClients.size === 0 && liveSseTimer) {
      clearInterval(liveSseTimer);
      liveSseTimer = null;
    }
  });
});

// --- API Autenticada do Dashboard ---

function getUserDiscordStatus(userId) {
  if (!userId) return null;
  const row = db
    .prepare('SELECT status FROM user_presences WHERE user_id = ?')
    .get(String(userId));
  return row ? row.status : null;
}

app.get('/api/me', requireAuth, (req, res) => {
  const inviteBase = CLIENT_ID
    ? `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`
    : '#';

  res.json({
    user: {
      ...req.session.user,
      status: getUserDiscordStatus(req.session.user?.id),
    },
    guilds: req.session.adminGuilds || [],
    inviteBase,
  });
});

app.get('/api/me/status', requireAuth, (req, res) => {
  res.json({ status: getUserDiscordStatus(req.session.user?.id) });
});

// Atualiza em tempo real quais servidores já possuem o Zelo (sem precisar relogar)
app.post('/api/me/refresh-guilds', requireAuth, async (req, res) => {
  if (!BOT_TOKEN) {
    return res.json({ ok: true, guilds: req.session.adminGuilds || [] });
  }
  const botGuilds = (await discordApiFetch('/users/@me/guilds', BOT_TOKEN, true)) || [];
  const botGuildIds = new Set(botGuilds.map((g) => g.id));

  req.session.adminGuilds = (req.session.adminGuilds || [])
    .map((g) => ({ ...g, botPresent: botGuildIds.has(g.id) }))
    .sort((a, b) => Number(b.botPresent) - Number(a.botPresent));

  return req.session.save(() => {
    res.json({ ok: true, guilds: req.session.adminGuilds });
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

  // Busca canais, cargos e contagem real de membros do servidor via API REST do Discord
  let channels = [];
  let roles = [];
  let memberCount = null;
  if (BOT_TOKEN) {
    const [rawChannels, rawRoles, rawGuild] = await Promise.all([
      discordApiFetch(`/guilds/${guildId}/channels`, BOT_TOKEN, true),
      discordApiFetch(`/guilds/${guildId}/roles`, BOT_TOKEN, true),
      discordApiFetch(`/guilds/${guildId}?with_counts=true`, BOT_TOKEN, true),
    ]);

    channels = (rawChannels || [])
      .filter((c) => [0, 2, 4, 5].includes(c.type))
      .map((c) => ({ id: c.id, name: c.name, type: c.type }))
      .sort((a, b) => a.name.localeCompare(b.name));

    roles = (rawRoles || [])
      .filter((r) => r.id !== guildId && !r.managed)
      .map((r) => ({ id: r.id, name: r.name, color: r.color, position: r.position }))
      .sort((a, b) => b.position - a.position);

    if (rawGuild && typeof rawGuild.approximate_member_count === 'number') {
      memberCount = rawGuild.approximate_member_count;
    }
  }

  res.json({
    settings,
    mascot,
    weekly,
    metrics: {
      openTickets,
      totalInfractions,
      totalCoins,
      memberCount,
    },
    channels,
    roles,
  });
});

app.patch('/api/guilds/:id/settings', requireAuth, requireGuildAccess, (req, res) => {
  const updated = guildRepo.updateSettings(req.params.id, req.body || {});
  const keys = Object.keys(req.body || {}).slice(0, 6).join(', ');
  if (keys) recordWebAudit(req.params.id, req.session.user, 'CONFIGURAÇÕES SALVAS', keys);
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
  const asEmbed = Boolean(req.body?.asEmbed);
  if (!trigger || !response) {
    return res.status(400).json({ erro: 'Preencha o gatilho e a resposta.' });
  }
  autoResponseRepo.setResponse(req.params.id, trigger, response, asEmbed ? 1 : 0);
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

// Infrações e Ranking (com nomes e avatares reais do Discord)
app.get('/api/guilds/:id/infractions', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const rows = infractionRepo.getGuildInfractions(guildId, 30);
  const ids = rows.flatMap((r) => [r.user_id, r.moderator_id].filter(Boolean));
  const users = await resolveUserMap(guildId, ids);
  const infractions = rows.map((r) => ({
    ...r,
    userName: users[r.user_id]?.username || null,
    userAvatar: users[r.user_id]?.avatar || null,
    moderatorName: users[r.moderator_id]?.username || null,
  }));
  res.json({ infractions });
});

app.get('/api/guilds/:id/ranking', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const rawLevels = levelRepo.getLeaderboard(guildId, 15);
  const rawRich = economyRepo.getRichLeaderboard(guildId, 15);
  const users = await resolveUserMap(guildId, [
    ...rawLevels.map((r) => r.user_id),
    ...rawRich.map((r) => r.user_id),
  ]);
  res.json({
    levels: rawLevels.map((r) => ({
      ...r,
      username: users[r.user_id]?.username || null,
      avatar: users[r.user_id]?.avatar || null,
    })),
    rich: rawRich.map((r) => ({
      ...r,
      username: users[r.user_id]?.username || null,
      avatar: users[r.user_id]?.avatar || null,
    })),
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
    regras_avisos: warnEscalation.getWarnRules(guildId),
    alertas_sociais: socialAlerts.getGuildAlerts(guildId),
  };

  res.setHeader(
    'Content-Disposition',
    `attachment; filename="backup-zelo-${guildId}.json"`
  );
  res.json(payload);
});

// Restaurar Backup JSON completo do servidor
app.post('/api/guilds/:id/backup/restore', requireAuth, requireGuildAccess, (req, res) => {
  const guildId = req.params.id;
  const data = req.body;
  if (!data || typeof data !== 'object') {
    return res.status(400).json({ erro: 'Arquivo de backup inválido.' });
  }

  let restored = 0;
  if (data.configuracoes && typeof data.configuracoes === 'object') {
    guildRepo.updateSettings(guildId, data.configuracoes);
    restored += 1;
  }
  if (Array.isArray(data.palavras_proibidas)) {
    for (const w of data.palavras_proibidas.slice(0, 200)) {
      if (typeof w === 'string' && w.trim().length >= 2) wordFilterRepo.addWord(guildId, w.trim());
    }
    restored += 1;
  }
  if (Array.isArray(data.respostas_automaticas)) {
    for (const r of data.respostas_automaticas.slice(0, 100)) {
      if (r?.trigger_text && r?.response_text) {
        autoResponseRepo.setResponse(guildId, String(r.trigger_text), String(r.response_text), r.as_embed ? 1 : 0);
      }
    }
    restored += 1;
  }
  if (Array.isArray(data.cargos_por_nivel)) {
    for (const lr of data.cargos_por_nivel.slice(0, 100)) {
      if (Number.isInteger(Number(lr?.level)) && lr?.role_id) {
        levelRoleRepo.setLevelRole(guildId, Number(lr.level), String(lr.role_id));
      }
    }
    restored += 1;
  }
  if (Array.isArray(data.regras_avisos)) {
    for (const wr of data.regras_avisos.slice(0, 30)) {
      if (Number.isInteger(Number(wr?.warn_count)) && ['TIMEOUT', 'KICK', 'BAN'].includes(String(wr?.action || '').toUpperCase())) {
        warnEscalation.setWarnRule(guildId, Number(wr.warn_count), String(wr.action).toUpperCase(), Number(wr.duration_minutes) || 60);
      }
    }
    restored += 1;
  }
  if (Array.isArray(data.loja_servidor)) {
    const existingNames = new Set(economyRepo.getShopItems(guildId).map((i) => i.name));
    for (const item of data.loja_servidor.slice(0, 50)) {
      if (item?.name && item?.description && Number.isInteger(Number(item?.price)) && Number(item.price) > 0 && !existingNames.has(item.name)) {
        economyRepo.addShopItem(guildId, {
          name: String(item.name),
          description: String(item.description),
          price: Number(item.price),
          roleId: item.role_id ? String(item.role_id) : null,
        });
      }
    }
    restored += 1;
  }
  if (Array.isArray(data.mensagens_agendadas)) {
    const existing = scheduledRepo.getGuildScheduled(guildId);
    const sigs = new Set(existing.map((j) => `${j.channel_id}|${j.content}`));
    for (const job of data.mensagens_agendadas.slice(0, 30)) {
      const sig = `${job?.channel_id}|${job?.content}`;
      if (job?.channel_id && job?.content && Number(job?.interval_minutes) >= 60 && !sigs.has(sig)) {
        scheduledRepo.createScheduled({
          guildId,
          channelId: String(job.channel_id),
          content: String(job.content),
          intervalMinutes: Number(job.interval_minutes),
        });
      }
    }
    restored += 1;
  }
  if (Array.isArray(data.alertas_sociais)) {
    for (const sa of data.alertas_sociais.slice(0, 30)) {
      if (sa?.source_id && sa?.label && sa?.channel_id) {
        socialAlerts.addAlert({
          guildId,
          platform: sa.platform || 'youtube',
          sourceId: String(sa.source_id),
          label: String(sa.label),
          channelId: String(sa.channel_id),
          customMessage: String(sa.custom_message || ''),
        });
      }
    }
    restored += 1;
  }

  recordWebAudit(guildId, req.session.user, 'BACKUP RESTAURADO', `${restored} seção(ões) restaurada(s)`);
  return res.json({ ok: true, restored });
});

// Exclusão completa de dados do servidor (LGPD — Art. 18, VI)
app.delete('/api/guilds/:id/data', requireAuth, requireGuildAccess, (req, res) => {
  const guildId = req.params.id;
  const tables = [
    'banned_words',
    'auto_responses',
    'level_roles',
    'scheduled_messages',
    'warn_rules',
    'social_alerts',
    'shop_items',
    'tickets',
    'giveaways',
    'suggestions',
    'polls',
    'infractions',
    'levels',
    'economy',
    'birthdays',
    'starboard_posts',
    'zelo_mascot',
    'weekly_stats',
    'web_audit_logs',
    'guild_settings',
  ];
  for (const table of tables) {
    try {
      db.prepare(`DELETE FROM ${table} WHERE guild_id = ?`).run(guildId);
    } catch {
      // ignora tabela opcional
    }
  }
  return res.json({ ok: true });
});

// --- Gestão de Membros & Lista de Banidos ---

app.get('/api/guilds/:id/members', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  if (!BOT_TOKEN) {
    return res.json({ members: [] });
  }

  const q = String(req.query.q || '').trim();
  const endpoint = q
    ? `/guilds/${guildId}/members/search?query=${encodeURIComponent(q)}&limit=25`
    : `/guilds/${guildId}/members?limit=25`;

  const r = await discordBotRequest(endpoint);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });

  const members = (r.data || []).map((m) => ({
    id: m.user.id,
    username: m.user.global_name || m.user.username,
    tag: m.user.username,
    bot: Boolean(m.user.bot),
    avatar: m.user.avatar
      ? `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png?size=128`
      : '/assets/zelo-icone-moderno.png',
    roles: m.roles || [],
    joinedAt: m.joined_at,
    timedOutUntil: m.communication_disabled_until || null,
  }));

  return res.json({ members });
});

app.post('/api/guilds/:id/members/:userId/action', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, userId } = req.params;
  const action = String(req.body?.action || '').trim();
  const reason = String(req.body?.reason || `Ação pelo Painel Web por ${req.session.user.username}`).slice(0, 300);

  if (action === 'timeout') {
    const minutes = Math.max(1, Math.min(40320, Number(req.body?.minutes) || 10));
    const until = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    const r = await discordBotRequest(`/guilds/${guildId}/members/${userId}`, 'PATCH', {
      communication_disabled_until: until,
    });
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
    infractionRepo.createInfraction({
      guildId,
      userId,
      moderatorId: req.session.user.id,
      type: 'TIMEOUT',
      reason,
      duration: `${minutes}m`,
    });
    return res.json({ ok: true });
  }

  if (action === 'untimeout') {
    const r = await discordBotRequest(`/guilds/${guildId}/members/${userId}`, 'PATCH', {
      communication_disabled_until: null,
    });
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
    return res.json({ ok: true });
  }

  if (action === 'kick') {
    const r = await discordBotRequest(`/guilds/${guildId}/members/${userId}`, 'DELETE');
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
    infractionRepo.createInfraction({
      guildId,
      userId,
      moderatorId: req.session.user.id,
      type: 'KICK',
      reason,
    });
    return res.json({ ok: true });
  }

  if (action === 'ban') {
    const r = await discordBotRequest(`/guilds/${guildId}/bans/${userId}`, 'PUT', {
      delete_message_seconds: 86400,
    });
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
    infractionRepo.createInfraction({
      guildId,
      userId,
      moderatorId: req.session.user.id,
      type: 'BAN',
      reason,
    });
    return res.json({ ok: true });
  }

  if (action === 'add_role' || action === 'remove_role') {
    const roleId = String(req.body?.roleId || '').trim();
    if (!roleId) return res.status(400).json({ erro: 'Selecione um cargo.' });
    const method = action === 'add_role' ? 'PUT' : 'DELETE';
    const r = await discordBotRequest(`/guilds/${guildId}/members/${userId}/roles/${roleId}`, method);
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
    return res.json({ ok: true });
  }

  return res.status(400).json({ erro: 'Ação inválida.' });
});

app.get('/api/guilds/:id/bans', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  if (!BOT_TOKEN) {
    return res.json({ bans: [] });
  }

  const r = await discordBotRequest(`/guilds/${guildId}/bans?limit=30`);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });

  const bans = (r.data || []).map((b) => ({
    id: b.user.id,
    username: b.user.global_name || b.user.username,
    reason: b.reason || 'Sem motivo informado',
    avatar: b.user.avatar
      ? `https://cdn.discordapp.com/avatars/${b.user.id}/${b.user.avatar}.png?size=128`
      : '/assets/zelo-icone-moderno.png',
  }));

  return res.json({ bans });
});

app.delete('/api/guilds/:id/bans/:userId', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, userId } = req.params;
  const r = await discordBotRequest(`/guilds/${guildId}/bans/${userId}`, 'DELETE');
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true });
});

async function verifyChannelInGuild(guildId, channelId) {
  const chRes = await discordBotRequest(`/channels/${channelId}`);
  if (!chRes.ok) return { ok: false, status: chRes.status, error: chRes.error };
  if (chRes.data?.guild_id !== guildId) {
    return { ok: false, status: 403, error: 'Este canal não pertence ao servidor selecionado.' };
  }
  return { ok: true, channel: chRes.data };
}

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
  const thumbnailUrl = String(req.body?.thumbnailUrl || '').trim();
  const authorName = String(req.body?.authorName || '').trim().slice(0, 128);
  const mentionRoleId = String(req.body?.mentionRoleId || '').trim();
  const rawFields = Array.isArray(req.body?.fields) ? req.body.fields.slice(0, 10) : [];

  if (!channelId || !title || !description) {
    return res.status(400).json({ erro: 'Escolha um canal e preencha título e mensagem.' });
  }

  const check = await verifyChannelInGuild(req.params.id, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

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

  if (authorName) embed.author = { name: authorName };
  if (imageUrl && /^https?:\/\/.+/.test(imageUrl)) embed.image = { url: imageUrl };
  if (thumbnailUrl && /^https?:\/\/.+/.test(thumbnailUrl)) embed.thumbnail = { url: thumbnailUrl };
  const validFields = rawFields
    .filter((f) => f && String(f.name || '').trim() && String(f.value || '').trim())
    .map((f) => ({
      name: String(f.name).trim().slice(0, 256),
      value: String(f.value).trim().slice(0, 1024),
      inline: Boolean(f.inline),
    }));
  if (validFields.length > 0) embed.fields = validFields;

  const messagePayload = { embeds: [embed] };
  if (mentionRoleId === 'everyone') {
    messagePayload.content = '@everyone';
  } else if (/^\d{15,22}$/.test(mentionRoleId)) {
    messagePayload.content = `<@&${mentionRoleId}>`;
  }

  try {
    const discordRes = await fetch(`${DISCORD_API}/channels/${channelId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${BOT_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messagePayload),
    });

    if (!discordRes.ok) {
      return res.status(400).json({
        erro: 'Não foi possível enviar no canal selecionado. Verifique as permissões do Zelo.',
      });
    }

    recordWebAudit(req.params.id, req.session.user, 'ANÚNCIO ENVIADO', `${title.slice(0, 60)} (#${channelId})`);
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ erro: `Falha ao enviar anúncio: ${error.message}` });
  }
});

// --- Gestão Completa de Cargos (Estúdio de Cargos + Raio-X de Segurança) ---

const PERM_FLAGS = {
  ADMINISTRATOR: 0x8n,
  MANAGE_GUILD: 0x20n,
  MANAGE_ROLES: 0x10000000n,
  MANAGE_CHANNELS: 0x10n,
  KICK_MEMBERS: 0x2n,
  BAN_MEMBERS: 0x4n,
  MODERATE_MEMBERS: 0x10000000000n,
  MANAGE_MESSAGES: 0x2000n,
  SEND_MESSAGES: 0x800n,
  EMBED_LINKS: 0x4000n,
  ATTACH_FILES: 0x8000n,
  MENTION_EVERYONE: 0x20000n,
  CONNECT: 0x100000n,
  SPEAK: 0x200000n,
};

function hasPermFlag(permStr, flag) {
  try {
    const p = BigInt(permStr || '0');
    return (p & flag) === flag;
  } catch {
    return false;
  }
}

function colorIntToHex(colorInt) {
  const n = Number(colorInt) || 0;
  if (!n) return '#9aa6bf';
  return `#${n.toString(16).padStart(6, '0')}`;
}

function hexToColorInt(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 0;
  return parseInt(clean, 16);
}

app.get('/api/guilds/:id/roles-full', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  if (!BOT_TOKEN) {
    return res.json({ roles: [], audit: { adminCount: 0, modCount: 0, everyoneDangerous: false } });
  }

  const r = await discordBotRequest(`/guilds/${guildId}/roles`);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });

  const all = (r.data || [])
    .map((role) => {
      const isEveryone = role.id === guildId;
      const isAdmin = hasPermFlag(role.permissions, PERM_FLAGS.ADMINISTRATOR);
      const isMod =
        !isAdmin &&
        (hasPermFlag(role.permissions, PERM_FLAGS.BAN_MEMBERS) ||
          hasPermFlag(role.permissions, PERM_FLAGS.KICK_MEMBERS) ||
          hasPermFlag(role.permissions, PERM_FLAGS.MODERATE_MEMBERS) ||
          hasPermFlag(role.permissions, PERM_FLAGS.MANAGE_MESSAGES));
      return {
        id: role.id,
        name: role.name,
        color: role.color,
        colorHex: colorIntToHex(role.color),
        hoist: Boolean(role.hoist),
        mentionable: Boolean(role.mentionable),
        position: role.position,
        managed: Boolean(role.managed),
        permissions: String(role.permissions || '0'),
        isEveryone,
        isAdmin,
        isMod,
      };
    })
    .sort((a, b) => b.position - a.position);

  const everyoneRole = all.find((x) => x.isEveryone);
  const everyoneDangerous = Boolean(
    everyoneRole &&
      (hasPermFlag(everyoneRole.permissions, PERM_FLAGS.ADMINISTRATOR) ||
        hasPermFlag(everyoneRole.permissions, PERM_FLAGS.MANAGE_CHANNELS) ||
        hasPermFlag(everyoneRole.permissions, PERM_FLAGS.MANAGE_ROLES) ||
        hasPermFlag(everyoneRole.permissions, PERM_FLAGS.MENTION_EVERYONE))
  );

  return res.json({
    roles: all,
    audit: {
      adminCount: all.filter((x) => x.isAdmin && !x.managed).length,
      modCount: all.filter((x) => x.isMod && !x.managed).length,
      totalCount: all.length,
      everyoneDangerous,
    },
  });
});

app.post('/api/guilds/:id/roles', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const name = String(req.body?.name || '').trim().slice(0, 100);
  if (!name) return res.status(400).json({ erro: 'Informe o nome do cargo.' });

  const payload = {
    name,
    color: hexToColorInt(req.body?.color),
    hoist: Boolean(req.body?.hoist),
    mentionable: Boolean(req.body?.mentionable),
  };
  if (req.body?.permissions !== undefined && req.body?.permissions !== null) {
    payload.permissions = String(req.body.permissions);
  }

  const r = await discordBotRequest(`/guilds/${guildId}/roles`, 'POST', payload);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true, role: r.data });
});

app.patch('/api/guilds/:id/roles/:roleId', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, roleId } = req.params;
  const payload = {};
  if (req.body?.name !== undefined) {
    const n = String(req.body.name).trim().slice(0, 100);
    if (n) payload.name = n;
  }
  if (req.body?.color !== undefined) payload.color = hexToColorInt(req.body.color);
  if (req.body?.hoist !== undefined) payload.hoist = Boolean(req.body.hoist);
  if (req.body?.mentionable !== undefined) payload.mentionable = Boolean(req.body.mentionable);
  if (req.body?.permissions !== undefined) payload.permissions = String(req.body.permissions);

  const r = await discordBotRequest(`/guilds/${guildId}/roles/${roleId}`, 'PATCH', payload);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true, role: r.data });
});

app.patch('/api/guilds/:id/roles-reorder', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  if (!BOT_TOKEN) return res.status(400).json({ erro: 'Bot não conectado.' });

  const raw = Array.isArray(req.body?.positions) ? req.body.positions : [];
  const payload = raw
    .filter((item) => item && /^\d{17,22}$/.test(String(item.id || '')) && String(item.id) !== guildId)
    .slice(0, 250)
    .map((item) => ({
      id: String(item.id),
      position: Math.max(1, Math.floor(Number(item.position) || 1)),
    }));

  if (!payload.length) {
    return res.status(400).json({ erro: 'Nenhuma posição de cargo válida informada.' });
  }

  const r = await discordBotRequest(`/guilds/${guildId}/roles`, 'PATCH', payload);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true });
});

app.delete('/api/guilds/:id/roles/:roleId', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, roleId } = req.params;
  if (roleId === guildId) {
    return res.status(400).json({ erro: 'Não é possível excluir o cargo @everyone.' });
  }
  const r = await discordBotRequest(`/guilds/${guildId}/roles/${roleId}`, 'DELETE');
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true });
});

app.patch('/api/guilds/:id/channels-reorder', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  if (!BOT_TOKEN) return res.status(400).json({ erro: 'Bot não conectado.' });

  const raw = Array.isArray(req.body?.positions) ? req.body.positions : [];
  const payload = raw
    .filter((item) => item && /^\d{17,22}$/.test(String(item.id || '')))
    .slice(0, 250)
    .map((item) => {
      const entry = {
        id: String(item.id),
        position: Math.max(0, Math.floor(Number(item.position) || 0)),
      };
      if (item.parent_id !== undefined) {
        entry.parent_id =
          item.parent_id === null || item.parent_id === ''
            ? null
            : /^\d{17,22}$/.test(String(item.parent_id))
            ? String(item.parent_id)
            : null;
      }
      return entry;
    });

  if (!payload.length) {
    return res.status(400).json({ erro: 'Nenhuma posição de canal válida informada.' });
  }

  const r = await discordBotRequest(`/guilds/${guildId}/channels`, 'PATCH', payload);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true });
});

// --- Estrutura Completa de Canais & Controle Rápido de Chat ---

app.get('/api/guilds/:id/channels-full', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  if (!BOT_TOKEN) {
    return res.json({ categories: [], channels: [], uncategorized: [] });
  }

  const r = await discordBotRequest(`/guilds/${guildId}/channels`);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });

  const raw = (r.data || []).filter((c) => [0, 2, 4, 5].includes(c.type));

  const isLocked = (ch) => {
    const ow = (ch.permission_overwrites || []).find((o) => o.id === guildId);
    if (!ow) return false;
    return hasPermFlag(ow.deny, PERM_FLAGS.SEND_MESSAGES);
  };

  const categories = raw
    .filter((c) => c.type === 4)
    .sort((a, b) => a.position - b.position)
    .map((c) => ({ id: c.id, name: c.name, position: c.position }));

  const channels = raw
    .filter((c) => c.type !== 4)
    .sort((a, b) => a.position - b.position)
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      parent_id: c.parent_id || null,
      topic: c.topic || '',
      rate_limit_per_user: Number(c.rate_limit_per_user) || 0,
      nsfw: Boolean(c.nsfw),
      position: c.position,
      locked: isLocked(c),
    }));

  return res.json({ categories, channels });
});

app.post('/api/guilds/:id/channels', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const type = Number(req.body?.type);
  if (!name || ![0, 2, 4].includes(type)) {
    return res.status(400).json({ erro: 'Informe um nome e tipo válido (texto, voz ou categoria).' });
  }

  const payload = { name, type };
  if (type !== 4 && req.body?.parentId) payload.parent_id = String(req.body.parentId);
  if (type === 0 && req.body?.topic) payload.topic = String(req.body.topic).slice(0, 1024);
  if (type === 0 && Number.isInteger(Number(req.body?.slowmode))) {
    payload.rate_limit_per_user = Math.max(0, Math.min(21600, Number(req.body.slowmode)));
  }

  const r = await discordBotRequest(`/guilds/${guildId}/channels`, 'POST', payload);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true, channel: r.data });
});

app.patch('/api/guilds/:id/channels/:channelId', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, channelId } = req.params;
  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const payload = {};
  if (req.body?.name !== undefined) {
    const n = String(req.body.name).trim().slice(0, 100);
    if (n) payload.name = n;
  }
  if (req.body?.topic !== undefined) payload.topic = String(req.body.topic).slice(0, 1024);
  if (req.body?.slowmode !== undefined) {
    payload.rate_limit_per_user = Math.max(0, Math.min(21600, Number(req.body.slowmode) || 0));
  }
  if (req.body?.parentId !== undefined) payload.parent_id = req.body.parentId || null;

  const r = await discordBotRequest(`/channels/${channelId}`, 'PATCH', payload);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true, channel: r.data });
});

app.post('/api/guilds/:id/channels/:channelId/lock', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, channelId } = req.params;
  const lock = Boolean(req.body?.lock);

  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const existing = (check.channel.permission_overwrites || []).find((o) => o.id === guildId);
  let allow = BigInt(existing?.allow || '0');
  let deny = BigInt(existing?.deny || '0');

  if (lock) {
    deny |= PERM_FLAGS.SEND_MESSAGES;
    allow &= ~PERM_FLAGS.SEND_MESSAGES;
  } else {
    deny &= ~PERM_FLAGS.SEND_MESSAGES;
  }

  const r = await discordBotRequest(`/channels/${channelId}/permissions/${guildId}`, 'PUT', {
    type: 0,
    allow: allow.toString(),
    deny: deny.toString(),
  });
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true, locked: lock });
});

app.post('/api/guilds/:id/channels/:channelId/purge', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, channelId } = req.params;
  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const amount = Math.max(1, Math.min(50, Number(req.body?.amount) || 10));

  const msgsRes = await discordBotRequest(`/channels/${channelId}/messages?limit=${amount}`);
  if (!msgsRes.ok) return res.status(msgsRes.status || 400).json({ erro: msgsRes.error });

  const includePinned = Boolean(req.body?.includePinned);
  const twoWeeksAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const recentIds = (msgsRes.data || [])
    .filter((m) => (includePinned || !m.pinned) && new Date(m.timestamp).getTime() > twoWeeksAgo)
    .map((m) => m.id);

  if (recentIds.length === 0) {
    return res.json({ ok: true, deleted: 0 });
  }

  if (recentIds.length === 1) {
    const del = await discordBotRequest(`/channels/${channelId}/messages/${recentIds[0]}`, 'DELETE');
    if (!del.ok) return res.status(del.status || 400).json({ erro: del.error });
    return res.json({ ok: true, deleted: 1 });
  }

  const bulk = await discordBotRequest(`/channels/${channelId}/messages/bulk-delete`, 'POST', {
    messages: recentIds,
  });
  if (!bulk.ok) return res.status(bulk.status || 400).json({ erro: bulk.error });
  return res.json({ ok: true, deleted: recentIds.length });
});

app.delete('/api/guilds/:id/channels/:channelId', requireAuth, requireGuildAccess, async (req, res) => {
  const { id: guildId, channelId } = req.params;
  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const r = await discordBotRequest(`/channels/${channelId}`, 'DELETE');
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
  return res.json({ ok: true });
});

// Bloqueio Geral de Emergência (Pânico): tranca ou destranca TODOS os chats de texto do servidor
app.post('/api/guilds/:id/lockdown', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const lock = Boolean(req.body?.lock);

  const r = await discordBotRequest(`/guilds/${guildId}/channels`);
  if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });

  const textChannels = (r.data || []).filter((c) => c.type === 0);
  let affected = 0;

  for (const ch of textChannels) {
    const existing = (ch.permission_overwrites || []).find((o) => o.id === guildId);
    let allow = BigInt(existing?.allow || '0');
    let deny = BigInt(existing?.deny || '0');

    if (lock) {
      deny |= PERM_FLAGS.SEND_MESSAGES;
      allow &= ~PERM_FLAGS.SEND_MESSAGES;
    } else {
      deny &= ~PERM_FLAGS.SEND_MESSAGES;
    }

    const upd = await discordBotRequest(`/channels/${ch.id}/permissions/${guildId}`, 'PUT', {
      type: 0,
      allow: allow.toString(),
      deny: deny.toString(),
    });
    if (upd.ok) affected += 1;
  }

  return res.json({ ok: true, locked: lock, affected, total: textChannels.length });
});

// Modelos prontos de estrutura de servidor em 1 clique
const STRUCTURE_TEMPLATES = {
  comunidade: {
    category: '✨ COMUNIDADE',
    channels: [
      { name: 'boas-vindas', type: 0, topic: 'Recepção de novos membros do servidor' },
      { name: 'avisos', type: 0, topic: 'Comunicados oficiais da equipe' },
      { name: 'chat-geral', type: 0, topic: 'Conversa livre respeitando as regras' },
      { name: 'midia-e-clips', type: 0, topic: 'Compartilhe prints, artes e clipes' },
      { name: 'sugestoes', type: 0, topic: 'Envie ideias para melhorar o servidor' },
      { name: 'Sala Geral', type: 2 },
    ],
  },
  gaming: {
    category: '🎮 SALA DE JOGOS',
    channels: [
      { name: 'procurar-grupo', type: 0, topic: 'Monte seu time e chame a galera' },
      { name: 'comandos-e-bots', type: 0, topic: 'Use /perfil, /loja, /monstro e outros comandos' },
      { name: 'Squad 01', type: 2 },
      { name: 'Squad 02', type: 2 },
      { name: 'Música / Chill', type: 2 },
    ],
  },
  staff: {
    category: '🛡️ EQUIPE & AUDITORIA',
    channels: [
      { name: 'chat-equipe', type: 0, topic: 'Alinhamento interno da moderação' },
      { name: 'logs-auditoria', type: 0, topic: 'Registros automáticos do Zelo' },
      { name: 'Reunião Equipe', type: 2 },
    ],
  },
};

app.post('/api/guilds/:id/structure-template', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const key = String(req.body?.template || '').trim();
  const tpl = STRUCTURE_TEMPLATES[key];
  if (!tpl) return res.status(400).json({ erro: 'Modelo de estrutura inválido.' });

  const catRes = await discordBotRequest(`/guilds/${guildId}/channels`, 'POST', {
    name: tpl.category,
    type: 4,
  });
  if (!catRes.ok) return res.status(catRes.status || 400).json({ erro: catRes.error });

  const parentId = catRes.data.id;
  let created = 0;
  for (const ch of tpl.channels) {
    const cRes = await discordBotRequest(`/guilds/${guildId}/channels`, 'POST', {
      name: ch.name,
      type: ch.type,
      parent_id: parentId,
      topic: ch.topic || undefined,
    });
    if (cRes.ok) created += 1;
  }

  return res.json({ ok: true, category: tpl.category, created });
});

// --- Painéis Interativos (Auto-Cargos por Botão, Verificação, Chamados & Histórico) ---

app.post('/api/guilds/:id/role-panel', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const channelId = String(req.body?.channelId || '').trim();
  const title = String(req.body?.title || '').trim().slice(0, 256);
  const description = String(req.body?.description || '').trim().slice(0, 4000);
  const colorInt = hexToColorInt(req.body?.color) || 0xe8be6b;
  const items = Array.isArray(req.body?.roles) ? req.body.roles.slice(0, 5) : [];

  if (!channelId || !title || !description || items.length === 0) {
    return res.status(400).json({ erro: 'Escolha um canal, preencha título/descrição e adicione pelo menos 1 cargo.' });
  }

  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const buttons = items
    .filter((it) => it && it.roleId && it.label)
    .map((it) => {
      const btn = {
        type: 2,
        style: 2,
        custom_id: `role_toggle:${String(it.roleId).trim()}`,
        label: String(it.label).trim().slice(0, 80),
      };
      const emoji = String(it.emoji || '').trim();
      if (emoji && emoji.length <= 8) {
        btn.emoji = { name: emoji };
      }
      return btn;
    });

  if (buttons.length === 0) {
    return res.status(400).json({ erro: 'Adicione pelo menos 1 botão de cargo válido.' });
  }

  const embed = {
    title,
    description,
    color: colorInt,
    footer: { text: 'Clique nos botões abaixo para pegar ou remover cada cargo.' },
    timestamp: new Date().toISOString(),
  };

  const sent = await discordBotRequest(`/channels/${channelId}/messages`, 'POST', {
    embeds: [embed],
    components: [{ type: 1, components: buttons }],
  });
  if (!sent.ok) return res.status(sent.status || 400).json({ erro: sent.error });
  return res.json({ ok: true });
});

app.post('/api/guilds/:id/verify-panel', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const channelId = String(req.body?.channelId || '').trim();
  const roleId = String(req.body?.roleId || '').trim();
  const title = String(req.body?.title || 'Verificação do Servidor').trim().slice(0, 256);
  const description = String(
    req.body?.description || 'Clique no botão abaixo para confirmar que você leu as regras e liberar acesso aos canais.'
  ).trim().slice(0, 4000);

  if (!channelId || !roleId) {
    return res.status(400).json({ erro: 'Escolha o canal de destino e o cargo de Membro Verificado.' });
  }

  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const embed = {
    title,
    description,
    color: 0x38d9a9,
    footer: { text: 'Portaria de Verificação • Observatório do Zelo' },
    timestamp: new Date().toISOString(),
  };

  const sent = await discordBotRequest(`/channels/${channelId}/messages`, 'POST', {
    embeds: [embed],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 3,
            custom_id: `verify_member:${roleId}`,
            label: 'Verificar minha conta',
            emoji: { name: '✅' },
          },
        ],
      },
    ],
  });
  if (!sent.ok) return res.status(sent.status || 400).json({ erro: sent.error });
  return res.json({ ok: true });
});

app.post('/api/guilds/:id/application-panel', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const channelId = String(req.body?.channelId || '').trim();
  const reviewChannelId = String(req.body?.reviewChannelId || '').trim();
  const roleId = String(req.body?.roleId || '').trim() || null;
  const title = String(req.body?.title || '📋 Candidatura para a Equipe').trim().slice(0, 256);
  const description = String(
    req.body?.description ||
      'Quer ajudar a cuidar da nossa comunidade?\n\nClique no botão abaixo para preencher sua ficha de candidatura. A equipe analisará suas respostas e enviará o retorno na sua mensagem privada!'
  )
    .trim()
    .slice(0, 4000);

  if (!channelId || !reviewChannelId) {
    return res.status(400).json({ erro: 'Escolha o canal do painel e o canal de análise da equipe.' });
  }

  const checkPub = await verifyChannelInGuild(guildId, channelId);
  if (!checkPub.ok) return res.status(checkPub.status || 403).json({ erro: checkPub.error });
  const checkRev = await verifyChannelInGuild(guildId, reviewChannelId);
  if (!checkRev.ok) return res.status(checkRev.status || 403).json({ erro: checkRev.error });

  guildRepo.updateSettings(guildId, {
    application_review_channel_id: reviewChannelId,
    application_role_id: roleId,
  });

  const sent = await discordBotRequest(`/channels/${channelId}/messages`, 'POST', {
    embeds: [
      {
        title,
        description,
        color: 0xe8be6b,
        footer: { text: 'Recrutamento do Servidor • Observatório do Zelo' },
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 1,
            custom_id: `apply_open:${guildId}`,
            label: 'Candidatar-se agora',
            emoji: { name: '📝' },
          },
        ],
      },
    ],
  });
  if (!sent.ok) return res.status(sent.status || 400).json({ erro: sent.error });
  return res.json({ ok: true });
});

app.post('/api/guilds/:id/ticket-panel', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const channelId = String(req.body?.channelId || '').trim();
  const title = String(req.body?.title || 'Central de Atendimento').trim().slice(0, 256);
  const description = String(
    req.body?.description || 'Precisa de ajuda da equipe, quer fazer uma denúncia ou tirar uma dúvida? Clique abaixo para abrir um chamado privado.'
  ).trim().slice(0, 4000);

  if (!channelId) {
    return res.status(400).json({ erro: 'Escolha o canal onde o painel de chamados será enviado.' });
  }

  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const embed = {
    title,
    description,
    color: 0x6d8cff,
    footer: { text: 'Atendimento privado com transcrição automática • Observatório do Zelo' },
    timestamp: new Date().toISOString(),
  };

  const sent = await discordBotRequest(`/channels/${channelId}/messages`, 'POST', {
    embeds: [embed],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 1,
            custom_id: 'ticket_open',
            label: 'Abrir Chamado',
            emoji: { name: '📩' },
          },
        ],
      },
    ],
  });
  if (!sent.ok) return res.status(sent.status || 400).json({ erro: sent.error });
  return res.json({ ok: true });
});

app.get('/api/guilds/:id/tickets', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const rows = db
    .prepare(
      `SELECT id, channel_id, user_id, claimed_by, status, created_at, closed_at
       FROM tickets
       WHERE guild_id = ?
       ORDER BY id DESC
       LIMIT 25`
    )
    .all(guildId);
  const ids = rows.flatMap((t) => [t.user_id, t.claimed_by].filter(Boolean));
  const users = await resolveUserMap(guildId, ids);
  const tickets = rows.map((t) => ({
    ...t,
    userName: users[t.user_id]?.username || null,
    userAvatar: users[t.user_id]?.avatar || null,
    claimedByName: t.claimed_by ? users[t.claimed_by]?.username || null : null,
  }));
  return res.json({ tickets });
});

// --- Gerenciador de Sorteios (Giveaways + Reroll em 1 Clique) ---

app.get('/api/guilds/:id/giveaways', requireAuth, requireGuildAccess, (req, res) => {
  const rows = db
    .prepare(
      `SELECT id, channel_id, message_id, host_id, prize, winners_count, ends_at, ended, winner_ids
       FROM giveaways
       WHERE guild_id = ?
       ORDER BY id DESC
       LIMIT 20`
    )
    .all(req.params.id);

  const giveaways = rows.map((g) => ({
    ...g,
    entriesCount: giveawayRepo.countEntries(g.id),
    winners: g.winner_ids ? JSON.parse(g.winner_ids) : [],
  }));

  return res.json({ giveaways });
});

app.post('/api/guilds/:id/giveaways', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const channelId = String(req.body?.channelId || '').trim();
  const prize = String(req.body?.prize || '').trim().slice(0, 200);
  const minutes = Math.max(1, Math.min(43200, Number(req.body?.minutes) || 60));
  const winnersCount = Math.max(1, Math.min(10, Number(req.body?.winnersCount) || 1));

  if (!channelId || !prize) {
    return res.status(400).json({ erro: 'Escolha um canal e informe o prêmio do sorteio.' });
  }

  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const endsAt = Math.floor(Date.now() / 1000) + minutes * 60;
  const embed = {
    title: `🎉 SORTEIO: ${prize}`,
    description: [
      'Clique no botão abaixo para participar!',
      '',
      `**Prêmio:** ${prize}`,
      `**Ganhadores:** \`${winnersCount}\``,
      `**Encerra:** <t:${endsAt}:R> (<t:${endsAt}:f>)`,
      `**Organizado por:** ${req.session.user.username}`,
    ].join('\n'),
    color: 0xe8be6b,
    footer: { text: 'Sorteio oficial • Observatório do Zelo' },
    timestamp: new Date(endsAt * 1000).toISOString(),
  };

  const sent = await discordBotRequest(`/channels/${channelId}/messages`, 'POST', {
    embeds: [embed],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 1,
            custom_id: 'giveaway_join',
            label: 'Participar do Sorteio',
            emoji: { name: '🎉' },
          },
        ],
      },
    ],
  });
  if (!sent.ok) return res.status(sent.status || 400).json({ erro: sent.error });

  const created = giveawayRepo.createGiveaway({
    guildId,
    channelId,
    messageId: sent.data.id,
    hostId: req.session.user.id,
    prize,
    winnersCount,
    endsAt,
  });

  return res.json({ ok: true, giveaway: created });
});

app.post('/api/guilds/:id/giveaways/:giveawayId/reroll', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const giveaway = giveawayRepo.getGiveawayById(Number(req.params.giveawayId));
  if (!giveaway || giveaway.guild_id !== guildId) {
    return res.status(404).json({ erro: 'Sorteio não encontrado neste servidor.' });
  }

  const entries = giveawayRepo.getEntries(giveaway.id);
  if (entries.length === 0) {
    return res.status(400).json({ erro: 'Não há participantes inscritos neste sorteio.' });
  }

  const winnerId = entries[Math.floor(Math.random() * entries.length)];
  giveawayRepo.markEnded(giveaway.id, [winnerId]);

  await discordBotRequest(`/channels/${giveaway.channel_id}/messages`, 'POST', {
    content: `🎉 **Novo sorteio (Reroll)!** Parabéns <@${winnerId}>, você ganhou **${giveaway.prize}**!`,
  });

  return res.json({ ok: true, winnerId });
});

// --- Criador de Enquetes Rápidas & Ajuste de Moedas ---

app.post('/api/guilds/:id/poll', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const channelId = String(req.body?.channelId || '').trim();
  const question = String(req.body?.question || '').trim().slice(0, 256);
  const options = Array.isArray(req.body?.options)
    ? req.body.options.map((o) => String(o || '').trim()).filter(Boolean).slice(0, 5)
    : [];

  if (!channelId || !question || options.length < 2) {
    return res.status(400).json({ erro: 'Informe o canal, a pergunta e pelo menos 2 opções.' });
  }

  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  const emojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
  const lines = options.map(
    (opt, idx) => `${emojis[idx]} **${opt}**\n> ▱▱▱▱▱▱▱▱▱▱ \`0%\` (0 votos)`
  );

  const embed = {
    title: `📊 ${question}`,
    description: lines.join('\n\n'),
    color: 0x3b82f6,
    footer: { text: `Observatório do Zelo • Enquete de ${req.session.user.username} • 0 voto(s)` },
    timestamp: new Date().toISOString(),
  };

  const buttons = options.map((opt, idx) => ({
    type: 2,
    style: 2,
    custom_id: `poll_vote:${idx}`,
    label: opt.slice(0, 70),
    emoji: { name: emojis[idx] },
  }));

  const sent = await discordBotRequest(`/channels/${channelId}/messages`, 'POST', {
    embeds: [embed],
    components: [{ type: 1, components: buttons }],
  });
  if (!sent.ok) return res.status(sent.status || 400).json({ erro: sent.error });

  pollRepo.createPoll({
    messageId: sent.data.id,
    guildId,
    channelId,
    authorId: req.session.user.id,
    question,
    options,
  });

  recordWebAudit(guildId, req.session.user, 'ENQUETE PUBLICADA', question.slice(0, 70));
  return res.json({ ok: true });
});

app.post('/api/guilds/:id/economy/adjust', requireAuth, requireGuildAccess, (req, res) => {
  const guildId = req.params.id;
  const userId = String(req.body?.userId || '').trim().replace(/[<@!>]/g, '');
  const amount = Math.trunc(Number(req.body?.amount));

  if (!/^\d{15,22}$/.test(userId)) {
    return res.status(400).json({ erro: 'Informe um ID de usuário válido do Discord.' });
  }
  if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 10_000_000) {
    return res.status(400).json({ erro: 'Informe uma quantidade válida de moedas (diferente de zero).' });
  }

  db.prepare(
    'INSERT OR IGNORE INTO economy (guild_id, user_id, wallet, bank) VALUES (?, ?, 0, 0)'
  ).run(guildId, userId);

  db.prepare(
    'UPDATE economy SET wallet = MAX(0, wallet + ?) WHERE guild_id = ? AND user_id = ?'
  ).run(amount, guildId, userId);

  const row = db
    .prepare('SELECT wallet, bank FROM economy WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);

  recordWebAudit(guildId, req.session.user, 'SALDO AJUSTADO', `${amount > 0 ? '+' : ''}${amount} moedas para ${userId}`);
  return res.json({ ok: true, wallet: row?.wallet || 0, bank: row?.bank || 0 });
});

// --- Regras de Escalonamento de Avisos (Warn Thresholds) ---

app.get('/api/guilds/:id/warn-rules', requireAuth, requireGuildAccess, (req, res) => {
  return res.json({ rules: warnEscalation.getWarnRules(req.params.id) });
});

app.post('/api/guilds/:id/warn-rules', requireAuth, requireGuildAccess, (req, res) => {
  const warnCount = Number(req.body?.warnCount);
  const action = String(req.body?.action || '').toUpperCase();
  const durationMinutes = Math.max(1, Math.min(40320, Number(req.body?.durationMinutes) || 60));

  if (!Number.isInteger(warnCount) || warnCount < 1 || warnCount > 50) {
    return res.status(400).json({ erro: 'Informe uma quantidade de avisos válida (1 a 50).' });
  }
  if (!['TIMEOUT', 'KICK', 'BAN'].includes(action)) {
    return res.status(400).json({ erro: 'Ação inválida. Use TIMEOUT, KICK ou BAN.' });
  }

  const rules = warnEscalation.setWarnRule(req.params.id, warnCount, action, durationMinutes);
  return res.json({ ok: true, rules });
});

app.delete('/api/guilds/:id/warn-rules/:count', requireAuth, requireGuildAccess, (req, res) => {
  const rules = warnEscalation.removeWarnRule(req.params.id, Number(req.params.count));
  return res.json({ ok: true, rules });
});

// --- Alertas Sociais Automáticos (YouTube RSS) ---

app.get('/api/guilds/:id/social-alerts', requireAuth, requireGuildAccess, (req, res) => {
  return res.json({ alerts: socialAlerts.getGuildAlerts(req.params.id) });
});

app.post('/api/guilds/:id/social-alerts', requireAuth, requireGuildAccess, async (req, res) => {
  const guildId = req.params.id;
  const sourceId = String(req.body?.sourceId || '').trim();
  const label = String(req.body?.label || '').trim().slice(0, 80);
  const channelId = String(req.body?.channelId || '').trim();
  const customMessage = String(req.body?.customMessage || '').trim().slice(0, 500);

  if (!sourceId || !label || !channelId) {
    return res.status(400).json({ erro: 'Informe o ID do canal do YouTube (UC...), o nome e o canal do Discord.' });
  }

  const check = await verifyChannelInGuild(guildId, channelId);
  if (!check.ok) return res.status(check.status || 403).json({ erro: check.error });

  socialAlerts.addAlert({
    guildId,
    platform: 'youtube',
    sourceId,
    label,
    channelId,
    customMessage,
  });

  return res.json({ ok: true, alerts: socialAlerts.getGuildAlerts(guildId) });
});

app.delete('/api/guilds/:id/social-alerts/:alertId', requireAuth, requireGuildAccess, (req, res) => {
  const alerts = socialAlerts.removeAlert(req.params.id, Number(req.params.alertId));
  return res.json({ ok: true, alerts });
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
    .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
    .replace(/\n\n/g, '</p><p>');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>${title} — Observatório do Zelo</title>
  <link rel="icon" href="/assets/zelo-icone-moderno.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,SOFT,wght@9..144,30..50,600;9..144,30..50,700&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/css/observatory.css" />
</head>
<body>
  <div class="site-shell">
    <header class="topbar">
      <div class="wrap topbar-inner">
        <a href="/" class="brand">
          <img src="/assets/zelo-icone-moderno.png" alt="Zelo" />
          <strong>Observatório do Zelo</strong>
        </a>
        <div class="nav-cta">
          <a href="/painel" class="btn btn-line">Painel Web</a>
          <a href="/" class="btn btn-gold">Voltar ao início</a>
        </div>
      </div>
    </header>
    <main class="wrap legal-stage">
      <article class="legal-sheet"><p>${safeHtml}</p></article>
    </main>
    <footer class="wrap site-footer">
      <div class="brand">
        <img src="/assets/zelo-icone-moderno.png" alt="Zelo" style="width:28px;height:28px;" />
        <span><strong>Observatório do Zelo</strong> — Guardião noturno do seu Discord • LGPD &amp; ECA Digital</span>
      </div>
      <div class="footer-links">
        <a href="/">Início</a>
        <a href="/painel">Painel Web</a>
        <a href="/termos">Termos de Serviço</a>
        <a href="/privacidade">Política de Privacidade</a>
      </div>
    </footer>
  </div>
</body>
</html>`;
}

app.get('/termos', (req, res) => {
  res.send(renderLegalPage('Termos de Serviço', 'TERMOS_DE_SERVICO.md'));
});

app.get('/privacidade', (req, res) => {
  res.send(renderLegalPage('Política de Privacidade', 'POLITICA_DE_PRIVACIDADE.md'));
});

// Rotas multifuncionais extras (Sugestões, Tickets Interativos, Perfil/Emojis, Cabine, Ranking Público, Status & SEO)
registerExtraRoutes(app, {
  db,
  requireAuth,
  requireGuildAccess,
  discordBotRequest,
  verifyChannelInGuild,
  resolveUserMap,
  recordWebAudit,
  WEB_URL,
  BOT_TOKEN,
  CLIENT_ID,
  loadPublicCommands,
});

// Página 404 personalizada do Observatório
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ erro: 'Rota da API não encontrada.' });
  }
  return res.status(404).send(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark" />
  <title>404 — Observatório do Zelo</title>
  <link rel="icon" href="/assets/zelo-icone-moderno.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,SOFT,wght@9..144,30..50,600;9..144,30..50,700&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/css/observatory.css" />
</head>
<body>
  <div class="site-shell">
    <header class="topbar">
      <div class="wrap topbar-inner">
        <a href="/" class="brand">
          <img src="/assets/zelo-icone-moderno.png" alt="Zelo" />
          <strong>Observatório do Zelo</strong>
        </a>
        <div class="nav-cta">
          <a href="/painel" class="btn btn-line">Painel Web</a>
        </div>
      </div>
    </header>
    <main class="notfound-stage">
      <div class="notfound-box">
        <div class="notfound-arch" aria-hidden="true">
          <img src="/assets/zelo-perfil-novo.jpg" alt="" />
        </div>
        <div class="notfound-code">ERRO 404</div>
        <h1>Constelação não encontrada</h1>
        <p>O endereço que você tentou acessar não existe no Observatório. Volte para a página inicial ou abra o Painel Web.</p>
        <div class="closing-actions">
          <a href="/" class="btn btn-gold">Voltar ao início</a>
          <a href="/painel" class="btn btn-line">Abrir Painel Web</a>
        </div>
      </div>
    </main>
  </div>
</body>
</html>`);
});

// Tratamento global de erros do Express para impedir quedas por exceções em rotas
app.use((err, req, res, _next) => {
  console.error('[ZELO WEB ERRO]', err);
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({ erro: 'Erro interno no servidor web. Tente novamente.' });
  }
  return res.status(500).send('Erro interno no servidor.');
});

app.listen(PORT, () => {
  console.log(`[ZELO WEB] 🌐 Site e Dashboard rodando em ${WEB_URL}`);
  if (!OAUTH_CONFIGURED) {
    console.warn(
      '[ZELO WEB] ⚠️ DISCORD_CLIENT_SECRET não definido — configure o OAuth2 no .env para autenticar no painel.'
    );
  }
});
