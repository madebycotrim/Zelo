const path = require('node:path');
const fs = require('node:fs');
const guildRepo = require('../../src/database/repositories/guildRepo');
const suggestionRepo = require('../../src/database/repositories/suggestionRepo');
const birthdayRepo = require('../../src/database/repositories/birthdayRepo');
const ticketRepo = require('../../src/database/repositories/ticketRepo');
const levelRepo = require('../../src/database/repositories/levelRepo');
const economyRepo = require('../../src/database/repositories/economyRepo');
const petRepo = require('../../src/database/repositories/petRepo');
const {
  PET_COLORS,
  PET_GENDERS,
  PET_PERSONALITIES,
  PET_CLASSES,
  PET_MATERIALS,
  PET_FORGE_RECIPES,
  PET_SHOP,
  getAtmosphereBonus,
} = require('../../src/utils/petCatalog');
const { getWorldAtmosphere } = require('../../src/utils/petRenderer');
const {
  getDailyTasks,
  getUnlockedAchievements,
  checkAndUnlockAchievements,
} = require('../../src/utils/petProgression');
const {
  COSMIC_RIDDLES,
  PLAY_MINIGAMES,
  EXPEDITION_DESTINATIONS,
  rollSleepDream,
  performEggCare,
  performFeed,
  performBath,
  performSleep,
  performDreamChoice,
  performPetCare,
  evaluatePlayConditions,
  performPlayMinigame,
  evaluateExpeditionConditions,
  rollExpeditionEncounter,
  resolveExpeditionEncounter,
  performForge,
  performShopBuy,
  performChooseClass,
} = require('../../src/utils/petEngine');

const WEB_STARTED_AT = Date.now();

/**
 * Registra as rotas extras e multifuncionais do site e dashboard:
 * - Sugestões (listar + aprovar/recusar atualizando o Discord)
 * - Chamados interativos (ler mensagens + fechar chamado pelo site)
 * - Perfil do Servidor & Emojis (editar servidor + sincronizar 12 emojis Zelo)
 * - Extras da Comunidade (aniversários, Starboard, Contagem Estelar, Web Audit Log)
 * - Portal do Membro ("Minha Cabine Estelar" para qualquer usuário logado)
 * - Ranking Público (/ranking/:guildId) & Status Page (/status) + SEO (robots.txt/sitemap.xml)
 */
function registerExtraRoutes(app, deps) {
  const {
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
  } = deps;

  // Garante tabela de Auditoria do Painel Web
  db.exec(`
    CREATE TABLE IF NOT EXISTS web_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guild_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      username TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT DEFAULT '',
      created_at INTEGER DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_web_audit_guild ON web_audit_logs(guild_id, created_at DESC);
  `);

  // =========================================================================
  // 1. GESTÃO DE SUGESTÕES DA COMUNIDADE
  // =========================================================================

  app.get('/api/guilds/:id/suggestions', requireAuth, requireGuildAccess, async (req, res) => {
    const guildId = req.params.id;
    const rows = db
      .prepare(
        `SELECT message_id, guild_id, channel_id, author_id, content, status, decided_by, created_at
         FROM suggestions
         WHERE guild_id = ?
         ORDER BY created_at DESC
         LIMIT 40`
      )
      .all(guildId);

    const userIds = [
      ...new Set(rows.flatMap((r) => [r.author_id, r.decided_by].filter(Boolean))),
    ];
    const users = await resolveUserMap(guildId, userIds);

    const suggestions = rows.map((r) => {
      const counts = suggestionRepo.getVoteCounts(r.message_id);
      return {
        ...r,
        upvotes: counts.up,
        downvotes: counts.down,
        author: users[r.author_id] || { id: r.author_id, username: `ID ${r.author_id}`, avatar: '/assets/zelo-icone-moderno.png' },
        decidedBy: r.decided_by ? users[r.decided_by] || { id: r.decided_by, username: `ID ${r.decided_by}` } : null,
      };
    });

    return res.json({ suggestions });
  });

  app.post('/api/guilds/:id/suggestions/:messageId/decision', requireAuth, requireGuildAccess, async (req, res) => {
    const { id: guildId, messageId } = req.params;
    const status = String(req.body?.status || '').toUpperCase();
    const note = String(req.body?.note || '').trim().slice(0, 400);

    if (!['ACCEPTED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ erro: 'Status inválido. Use ACCEPTED ou REJECTED.' });
    }

    const suggestion = suggestionRepo.getSuggestion(messageId);
    if (!suggestion || suggestion.guild_id !== guildId) {
      return res.status(404).json({ erro: 'Sugestão não encontrada neste servidor.' });
    }

    suggestionRepo.updateStatus(messageId, status, req.session.user.id);
    const counts = suggestionRepo.getVoteCounts(messageId);
    const approved = status === 'ACCEPTED';

    // Atualiza o embed original no Discord (se a mensagem ainda existir)
    if (BOT_TOKEN && suggestion.channel_id) {
      const statusLabel = approved ? '✅ Aprovada pela Equipe' : '❌ Recusada pela Equipe';
      const embed = {
        title: `💡 Sugestão • ${statusLabel}`,
        description: [
          suggestion.content,
          '',
          `👍 **${counts.up}**  •  👎 **${counts.down}**`,
          note ? `\n> 💬 **Nota da Equipe (${req.session.user.username}):** ${note}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        color: approved ? 0x2ecc71 : 0xe74c3c,
        footer: {
          text: `Decisão registrada pelo Painel Web por ${req.session.user.username} • Observatório do Zelo`,
        },
        timestamp: new Date().toISOString(),
      };

      await discordBotRequest(
        `/channels/${suggestion.channel_id}/messages/${messageId}`,
        'PATCH',
        { embeds: [embed], components: [] }
      ).catch(() => null);
    }

    recordWebAudit(
      guildId,
      req.session.user,
      approved ? 'SUGESTÃO APROVADA' : 'SUGESTÃO RECUSADA',
      `#${messageId.slice(-6)}${note ? ` — ${note.slice(0, 80)}` : ''}`
    );

    return res.json({ ok: true, status });
  });

  // =========================================================================
  // 2. CHAMADOS INTERATIVOS (LER CONVERSA + FECHAR PELO SITE)
  // =========================================================================

  app.get('/api/guilds/:id/tickets/:channelId/messages', requireAuth, requireGuildAccess, async (req, res) => {
    const { id: guildId, channelId } = req.params;
    const ticket = ticketRepo.getTicketByChannel(channelId);
    if (!ticket || ticket.guild_id !== guildId) {
      return res.status(404).json({ erro: 'Chamado não encontrado neste servidor.' });
    }

    if (ticket.status !== 'OPEN') {
      return res.json({ ticket, messages: [], closed: true });
    }

    const r = await discordBotRequest(`/channels/${channelId}/messages?limit=30`);
    if (!r.ok) {
      return res.json({ ticket, messages: [], warning: r.error });
    }

    const messages = (r.data || [])
      .reverse()
      .map((m) => ({
        id: m.id,
        author: m.author?.global_name || m.author?.username || 'Usuário',
        bot: Boolean(m.author?.bot),
        avatar: m.author?.avatar
          ? `https://cdn.discordapp.com/avatars/${m.author.id}/${m.author.avatar}.png?size=64`
          : '/assets/zelo-icone-moderno.png',
        content: m.content || (m.embeds?.[0]?.title ? `[Embed] ${m.embeds[0].title}` : '[Anexo]'),
        timestamp: m.timestamp,
      }));

    return res.json({ ticket, messages, closed: false });
  });

  app.post('/api/guilds/:id/tickets/:channelId/close', requireAuth, requireGuildAccess, async (req, res) => {
    const { id: guildId, channelId } = req.params;
    const ticket = ticketRepo.getTicketByChannel(channelId);
    if (!ticket || ticket.guild_id !== guildId) {
      return res.status(404).json({ erro: 'Chamado não encontrado neste servidor.' });
    }

    ticketRepo.closeTicket(channelId);

    if (BOT_TOKEN) {
      await discordBotRequest(`/channels/${channelId}/messages`, 'POST', {
        content: `🔒 Chamado encerrado pelo Painel Web por **${req.session.user.username}**. Este canal será excluído agora.`,
      }).catch(() => null);
      await discordBotRequest(`/channels/${channelId}`, 'DELETE').catch(() => null);
    }

    recordWebAudit(guildId, req.session.user, 'CHAMADO FECHADO', `Ticket #${ticket.id} (${channelId})`);
    return res.json({ ok: true });
  });

  // =========================================================================
  // 3. PERFIL DO SERVIDOR DISCORD & GERENCIADOR DE EMOJIS
  // =========================================================================

  app.get('/api/guilds/:id/profile', requireAuth, requireGuildAccess, async (req, res) => {
    const guildId = req.params.id;
    const r = await discordBotRequest(`/guilds/${guildId}?with_counts=true`);
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
    const g = r.data;
    return res.json({
      profile: {
        id: g.id,
        name: g.name,
        description: g.description || '',
        iconUrl: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=256` : null,
        verification_level: Number(g.verification_level) || 0,
        explicit_content_filter: Number(g.explicit_content_filter) || 0,
        default_message_notifications: Number(g.default_message_notifications) || 0,
        afk_channel_id: g.afk_channel_id || '',
        afk_timeout: Number(g.afk_timeout) || 300,
        preferred_locale: g.preferred_locale || 'pt-BR',
        memberCount: g.approximate_member_count || null,
        presenceCount: g.approximate_presence_count || null,
        features: g.features || [],
      },
    });
  });

  app.patch('/api/guilds/:id/profile', requireAuth, requireGuildAccess, async (req, res) => {
    const guildId = req.params.id;
    const body = {};

    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      body.name = req.body.name.trim().slice(0, 100);
    }
    if (typeof req.body?.description === 'string') {
      body.description = req.body.description.trim().slice(0, 120) || null;
    }
    if (req.body?.verification_level !== undefined) {
      body.verification_level = Math.max(0, Math.min(4, Number(req.body.verification_level) || 0));
    }
    if (req.body?.explicit_content_filter !== undefined) {
      body.explicit_content_filter = Math.max(0, Math.min(2, Number(req.body.explicit_content_filter) || 0));
    }
    if (req.body?.default_message_notifications !== undefined) {
      body.default_message_notifications = Number(req.body.default_message_notifications) ? 1 : 0;
    }
    if (req.body?.afk_channel_id !== undefined) {
      const afk = String(req.body.afk_channel_id || '').trim();
      body.afk_channel_id = /^\d{15,22}$/.test(afk) ? afk : null;
    }
    if (req.body?.afk_timeout !== undefined) {
      const allowedTimeouts = [60, 300, 900, 1800, 3600];
      const t = Number(req.body.afk_timeout);
      if (allowedTimeouts.includes(t)) body.afk_timeout = t;
    }
    if (typeof req.body?.preferred_locale === 'string' && req.body.preferred_locale.trim()) {
      body.preferred_locale = req.body.preferred_locale.trim().slice(0, 10);
    }

    const r = await discordBotRequest(`/guilds/${guildId}`, 'PATCH', body);
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });

    recordWebAudit(guildId, req.session.user, 'PERFIL DO SERVIDOR', Object.keys(body).join(', '));
    return res.json({ ok: true });
  });

  app.get('/api/guilds/:id/emojis', requireAuth, requireGuildAccess, async (req, res) => {
    const guildId = req.params.id;
    const r = await discordBotRequest(`/guilds/${guildId}/emojis`);
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });

    const emojis = (r.data || []).map((e) => ({
      id: e.id,
      name: e.name,
      animated: Boolean(e.animated),
      url: `https://cdn.discordapp.com/emojis/${e.id}.${e.animated ? 'gif' : 'png'}?size=96`,
    }));

    return res.json({ emojis });
  });

  app.post('/api/guilds/:id/emojis/sync-zelo', requireAuth, requireGuildAccess, async (req, res) => {
    const guildId = req.params.id;
    const existingRes = await discordBotRequest(`/guilds/${guildId}/emojis`);
    if (!existingRes.ok) return res.status(existingRes.status || 400).json({ erro: existingRes.error });

    const existingNames = new Set((existingRes.data || []).map((e) => String(e.name || '').toLowerCase()));
    const emojiDir = path.join(process.cwd(), 'assets', 'emojis');
    const files = fs.existsSync(emojiDir)
      ? fs.readdirSync(emojiDir).filter((f) => f.endsWith('.png'))
      : [];

    let uploaded = 0;
    for (const file of files) {
      const name = path.basename(file, '.png');
      if (existingNames.has(name.toLowerCase())) continue;
      const dataUri = `data:image/png;base64,${fs.readFileSync(path.join(emojiDir, file)).toString('base64')}`;
      const r = await discordBotRequest(`/guilds/${guildId}/emojis`, 'POST', { name, image: dataUri });
      if (r.ok) uploaded += 1;
    }

    recordWebAudit(guildId, req.session.user, 'EMOJIS SINCRONIZADOS', `${uploaded} novo(s) emoji(s) do Zelo`);
    return res.json({ ok: true, uploaded, totalOfficial: files.length });
  });

  app.delete('/api/guilds/:id/emojis/:emojiId', requireAuth, requireGuildAccess, async (req, res) => {
    const { id: guildId, emojiId } = req.params;
    const r = await discordBotRequest(`/guilds/${guildId}/emojis/${emojiId}`, 'DELETE');
    if (!r.ok) return res.status(r.status || 400).json({ erro: r.error });
    recordWebAudit(guildId, req.session.user, 'EMOJI REMOVIDO', emojiId);
    return res.json({ ok: true });
  });

  // =========================================================================
  // 4. EXTRAS DA COMUNIDADE (ANIVERSÁRIOS, STARBOARD, CONTAGEM, WEB AUDIT)
  // =========================================================================

  app.get('/api/guilds/:id/community-extras', requireAuth, requireGuildAccess, async (req, res) => {
    const guildId = req.params.id;
    const settings = guildRepo.getSettings(guildId);
    const birthdays = birthdayRepo.getGuildBirthdays(guildId);

    let starboard = [];
    try {
      starboard = db
        .prepare(
          `SELECT source_message_id, starboard_message_id
           FROM starboard_posts
           WHERE guild_id = ?
           ORDER BY rowid DESC
           LIMIT 12`
        )
        .all(guildId);
    } catch {
      starboard = [];
    }

    const auditLogs = db
      .prepare(
        `SELECT id, user_id, username, action, details, created_at
         FROM web_audit_logs
         WHERE guild_id = ?
         ORDER BY id DESC
         LIMIT 25`
      )
      .all(guildId);

    const users = await resolveUserMap(
      guildId,
      birthdays.map((b) => b.user_id)
    );

    return res.json({
      birthdays: birthdays.map((b) => ({
        ...b,
        user: users[b.user_id] || { id: b.user_id, username: `ID ${b.user_id}`, avatar: '/assets/zelo-icone-moderno.png' },
      })),
      starboard,
      counting: {
        channelId: settings.counting_channel_id || null,
        current: Number(settings.counting_current) || 0,
        record: Number(settings.counting_record) || 0,
      },
      auditLogs,
    });
  });

  app.post('/api/guilds/:id/counting/reset', requireAuth, requireGuildAccess, (req, res) => {
    const guildId = req.params.id;
    guildRepo.updateSettings(guildId, {
      counting_current: 0,
      counting_last_user_id: null,
    });
    recordWebAudit(guildId, req.session.user, 'CONTAGEM RESETADA', 'Sequência reiniciada para 0');
    return res.json({ ok: true });
  });

  // =========================================================================
  // 5. PORTAL DO MEMBRO — "MINHA CABINE ESTELAR" (QUALQUER USUÁRIO LOGADO!)
  // =========================================================================

  app.get('/api/me/cabine', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const pet = petRepo.getPet(userId);
    const inventory = pet ? petRepo.getInventory(userId) : [];
    const ownedCosmeticItems = pet ? petRepo.getOwnedCosmetics(userId) : [];
    const ownedCosmetics = ownedCosmeticItems.map((it) => it.id);
    const materials = pet ? petRepo.getMaterials(userId) : {};
    const friends = pet ? petRepo.getPetFriends(userId, 6) : [];
    const atmo = getWorldAtmosphere();

    const econAgg = db
      .prepare(
        `SELECT COALESCE(SUM(wallet), 0) AS wallet,
                COALESCE(SUM(bank), 0) AS bank,
                COUNT(*) AS guilds
         FROM economy WHERE user_id = ?`
      )
      .get(userId) || { wallet: 0, bank: 0, guilds: 0 };

    const lvlAgg = db
      .prepare(
        `SELECT COALESCE(MAX(level), 0) AS maxLevel,
                COALESCE(SUM(xp), 0) AS totalXp,
                COUNT(*) AS guilds
         FROM levels WHERE user_id = ?`
      )
      .get(userId) || { maxLevel: 0, totalXp: 0, guilds: 0 };

    const topPets = petRepo.getTopPets(8).map((p) => ({
      name: p.name,
      level: p.level,
      stage: p.stage.title,
      color: p.color,
      wins: p.wins,
      streak: p.care_streak || 0,
      totalCare: p.total_care,
    }));

    const daily = pet ? getDailyTasks(userId) : null;
    const achievements = pet ? getUnlockedAchievements(userId) : [];
    const playConditions = pet
      ? Object.fromEntries(Object.keys(PLAY_MINIGAMES).map((k) => [k, evaluatePlayConditions(pet, k)]))
      : {};
    const expeditionConditions = pet
      ? Object.fromEntries(Object.keys(EXPEDITION_DESTINATIONS).map((k) => [k, evaluateExpeditionConditions(pet, k)]))
      : {};

    return res.json({
      user: req.session.user,
      pet,
      inventory,
      materials,
      friends,
      ownedCosmetics,
      daily,
      achievements,
      playConditions,
      expeditionConditions,
      atmosphere: { ...atmo, bonus: getAtmosphereBonus(atmo) },
      economy: econAgg,
      levels: lvlAgg,
      topPets,
      catalog: {
        colors: PET_COLORS,
        genders: PET_GENDERS,
        personalities: PET_PERSONALITIES,
        classes: PET_CLASSES,
        materials: PET_MATERIALS,
        forge: Object.values(PET_FORGE_RECIPES),
        riddles: COSMIC_RIDDLES.map(({ id, question, options }) => ({ id, question, options })),
        minigames: PLAY_MINIGAMES,
        destinations: EXPEDITION_DESTINATIONS,
        shop: Object.values(PET_SHOP).filter((it) => !it.craftOnly),
        allCosmetics: Object.values(PET_SHOP).filter((it) => it.category !== 'comida'),
      },
    });
  });

  app.post('/api/me/cabine/adopt', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    if (petRepo.getPet(userId)) {
      return res.status(400).json({ erro: 'Você já possui um Monstrinho Estelar!' });
    }
    const name = String(req.body?.name || 'Zelinho').trim().slice(0, 24) || 'Zelinho';
    const color = PET_COLORS[req.body?.color]?.starter ? String(req.body.color) : 'azul';
    const gender = PET_GENDERS[req.body?.gender] ? req.body.gender : 'macho';
    const personality = PET_PERSONALITIES[req.body?.personality] ? req.body.personality : 'guardiao';

    const pet = petRepo.createPet({ userId, name, color, gender, personality });
    return res.json({ ok: true, pet });
  });

  app.post('/api/me/cabine/care', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const action = String(req.body?.action || '').trim();
    let result;

    if (action === 'warm' || action === 'sing') {
      result = performEggCare(userId, action);
    } else if (action === 'wake') {
      result = performSleep(userId, 'wake');
    } else if (action === 'sleep') {
      result = performSleep(userId, 'sleep');
    } else if (action === 'feed') {
      result = performFeed(userId, String(req.body?.foodId || 'auto'));
    } else if (action === 'bath') {
      result = performBath(userId);
    } else if (action === 'play') {
      result = performPlayMinigame(userId, String(req.body?.game || 'futebol'), req.body?.choice || null);
    } else if (action === 'pet') {
      result = performPetCare(userId);
    } else {
      return res.status(400).json({ erro: 'Ação de cuidado inválida.' });
    }

    if (!result.ok) {
      return res.status(400).json({ erro: result.error });
    }

    return res.json({
      ...result,
      inventory: petRepo.getInventory(userId),
      materials: petRepo.getMaterials(userId),
    });
  });

  app.post('/api/me/cabine/explore/roll', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const pet = petRepo.getPet(userId);
    if (!pet) return res.status(404).json({ erro: 'Adote um Monstrinho primeiro!' });
    if (pet.stage.key === 'ovo') return res.status(400).json({ erro: 'Ovos ainda não exploram! Alcance o Nível 2.' });
    const destKey = String(req.body?.destination || 'floresta');
    const expCond = evaluateExpeditionConditions(pet, destKey);
    if (expCond.refused) {
      petRepo.incrementRefusedCount(userId);
      const unlocked = checkAndUnlockAchievements(userId, pet.last_guild_id || 'global');
      return res.json({
        ok: true,
        refused: true,
        gifAction: 'refuse_play',
        message: expCond.reason,
        pet: petRepo.getPet(userId),
        unlocked,
        achievements: getUnlockedAchievements(userId),
      });
    }
    const cdLeft = petRepo.getCooldownRemainingMs(userId, 'explore');
    if (cdLeft > 0) {
      return res.status(400).json({ erro: `Aguarde ${Math.ceil(cdLeft / 1000)}s para iniciar outra expedição!` });
    }
    const rolled = rollExpeditionEncounter(destKey);
    if (pet.energy < rolled.destination.minEnergy) {
      return res.status(400).json({ erro: `Energia insuficiente (${pet.energy}%) para explorar ${rolled.destination.title}!` });
    }
    return res.json({ ok: true, ...rolled });
  });

  app.post('/api/me/cabine/explore', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const result = resolveExpeditionEncounter(
      userId,
      String(req.body?.destination || 'floresta'),
      req.body?.encounterId || null,
      Number(req.body?.choiceIdx ?? 1)
    );
    if (!result.ok) {
      return res.status(400).json({ erro: result.error });
    }
    return res.json({
      ...result,
      inventory: petRepo.getInventory(userId),
      materials: petRepo.getMaterials(userId),
    });
  });

  app.post('/api/me/cabine/forge', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const result = performForge(userId, String(req.body?.recipeId || ''));
    if (!result.ok) return res.status(400).json({ erro: result.error });
    return res.json({
      ...result,
      ownedCosmetics: petRepo.getOwnedCosmetics(userId).map((it) => it.id),
      inventory: petRepo.getInventory(userId),
    });
  });

  app.post('/api/me/cabine/class', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const result = performChooseClass(userId, String(req.body?.classKey || ''));
    if (!result.ok) return res.status(400).json({ erro: result.error });
    return res.json(result);
  });

  app.post('/api/me/cabine/dream/roll', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const pet = petRepo.getPet(userId);
    if (!pet) return res.status(404).json({ erro: 'Adote um Monstrinho primeiro!' });
    if (!pet.is_sleeping) return res.status(400).json({ erro: `${pet.name} já está acordado!` });
    const cdLeft = petRepo.getCooldownRemainingMs(userId, 'dream');
    if (cdLeft > 0) {
      return res.status(400).json({ erro: `Aguarde ${Math.ceil(cdLeft / 1000)}s para outro sonho ou clique em Acordar!` });
    }
    const dream = rollSleepDream();
    return res.json({
      ok: true,
      dream: {
        id: dream.id,
        title: dream.title,
        prompt: dream.prompt(pet.name),
        choices: dream.choices.map((c) => ({ label: c.label, emoji: c.emoji })),
      },
    });
  });

  app.post('/api/me/cabine/dream', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const result = performDreamChoice(userId, req.body?.dreamId || null, Number(req.body?.choiceIdx ?? 0));
    if (!result.ok) return res.status(400).json({ erro: result.error });
    return res.json({
      ...result,
      inventory: petRepo.getInventory(userId),
      materials: petRepo.getMaterials(userId),
    });
  });

  app.post('/api/me/cabine/buy', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const result = performShopBuy(userId, String(req.body?.itemId || ''));
    if (!result.ok) return res.status(400).json({ erro: result.error });
    return res.json({
      ...result,
      ownedCosmetics: petRepo.getOwnedCosmetics(userId).map((it) => it.id),
      inventory: petRepo.getInventory(userId),
    });
  });

  app.patch('/api/me/cabine/appearance', requireAuth, (req, res) => {
    const userId = req.session.user.id;
    const pet = petRepo.getPet(userId);
    if (!pet) return res.status(404).json({ erro: 'Você ainda não tem um monstrinho.' });

    const ownedItems = petRepo.getOwnedCosmetics(userId);
    const ownedIds = new Set(ownedItems.map((it) => it.id));
    const ownedVisuals = new Set(ownedItems.map((it) => it.visual).filter(Boolean));
    const patch = {};

    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      patch.name = req.body.name.trim().slice(0, 24);
    }
    if (req.body?.gender && PET_GENDERS[req.body.gender]) {
      patch.gender = req.body.gender;
    }
    if (req.body?.color && PET_COLORS[req.body.color] && (PET_COLORS[req.body.color].starter || ownedVisuals.has(req.body.color))) {
      patch.color = req.body.color;
    }
    if (req.body?.equipped_bg && (req.body.equipped_bg === 'quarto' || ownedVisuals.has(req.body.equipped_bg))) {
      patch.equipped_bg = req.body.equipped_bg;
    }
    for (const slot of ['equipped_hat', 'equipped_outfit', 'equipped_eyewear', 'equipped_decor', 'equipped_toy']) {
      if (req.body?.[slot] !== undefined) {
        const val = String(req.body[slot] || 'none');
        if (val === 'none' || val === 'lenco' || ownedVisuals.has(val) || ownedIds.has(val)) {
          patch[slot] = val;
        }
      }
    }

    const updated = petRepo.setAppearance(userId, patch);
    const unlocked = checkAndUnlockAchievements(userId, updated?.last_guild_id || 'global');
    const playConditions = Object.fromEntries(
      Object.keys(PLAY_MINIGAMES).map((k) => [k, evaluatePlayConditions(updated, k)])
    );
    const expeditionConditions = Object.fromEntries(
      Object.keys(EXPEDITION_DESTINATIONS).map((k) => [k, evaluateExpeditionConditions(updated, k)])
    );
    return res.json({
      ok: true,
      pet: updated,
      playConditions,
      expeditionConditions,
      unlocked,
      achievements: getUnlockedAchievements(userId),
    });
  });

  // =========================================================================
  // 6. RANKING PÚBLICO COMPARTILHÁVEL (/ranking/:guildId) & STATUS (/status)
  // =========================================================================

  app.get('/api/public/ranking/:guildId', async (req, res) => {
    const guildId = String(req.params.guildId || '').trim();
    if (!/^\d{15,22}$/.test(guildId)) {
      return res.status(400).json({ erro: 'ID de servidor inválido.' });
    }

    const exists = db.prepare('SELECT guild_id FROM guild_settings WHERE guild_id = ?').get(guildId);
    if (!exists) {
      return res.status(404).json({ erro: 'Servidor não encontrado no Observatório do Zelo.' });
    }

    let guildMeta = { id: guildId, name: 'Servidor do Observatório', iconUrl: '/assets/observatorio-do-zelo-icone.jpg', memberCount: null };
    if (BOT_TOKEN) {
      const gRes = await discordBotRequest(`/guilds/${guildId}?with_counts=true`);
      if (gRes.ok && gRes.data) {
        guildMeta = {
          id: guildId,
          name: gRes.data.name,
          description: gRes.data.description || '',
          iconUrl: gRes.data.icon
            ? `https://cdn.discordapp.com/icons/${guildId}/${gRes.data.icon}.png?size=256`
            : '/assets/observatorio-do-zelo-icone.jpg',
          memberCount: gRes.data.approximate_member_count || null,
        };
      }
    }

    const levels = levelRepo.getLeaderboard(guildId, 20);
    const rich = economyRepo.getRichLeaderboard(guildId, 20);
    const userIds = [...new Set([...levels.map((r) => r.user_id), ...rich.map((r) => r.user_id)])];
    const users = await resolveUserMap(guildId, userIds);

    const pets = db
      .prepare(
        `SELECT user_id, name, level, color, wins, total_care
         FROM user_pets
         WHERE last_guild_id = ?
         ORDER BY level DESC, xp DESC
         LIMIT 10`
      )
      .all(guildId);

    return res.json({
      guild: guildMeta,
      levels: levels.map((r, i) => ({
        rank: i + 1,
        userId: r.user_id,
        level: r.level,
        xp: r.xp,
        user: users[r.user_id] || { id: r.user_id, username: `Viajante #${r.user_id.slice(-4)}`, avatar: '/assets/zelo-icone-moderno.png' },
      })),
      rich: rich.map((r, i) => ({
        rank: i + 1,
        userId: r.user_id,
        wallet: r.wallet,
        bank: r.bank,
        total: r.total,
        user: users[r.user_id] || { id: r.user_id, username: `Viajante #${r.user_id.slice(-4)}`, avatar: '/assets/zelo-icone-moderno.png' },
      })),
      pets,
    });
  });

  app.get('/api/public/status', async (_req, res) => {
    const start = Date.now();
    const walMode = db.pragma('journal_mode', { simple: true });
    const guilds = db.prepare('SELECT COUNT(*) AS c FROM guild_settings').get()?.c || 0;
    const users = db.prepare('SELECT COUNT(DISTINCT user_id) AS c FROM levels').get()?.c || 0;
    const pets = db.prepare('SELECT COUNT(*) AS c FROM user_pets').get()?.c || 0;
    const dbMs = Date.now() - start;

    let discordOk = false;
    let discordMs = null;
    if (BOT_TOKEN) {
      const t0 = Date.now();
      const me = await discordBotRequest('/users/@me');
      discordOk = Boolean(me.ok);
      discordMs = Date.now() - t0;
    }

    const mem = process.memoryUsage();
    return res.json({
      status: discordOk ? 'operational' : 'degraded',
      uptimeSeconds: Math.floor((Date.now() - WEB_STARTED_AT) / 1000),
      nodeVersion: process.version,
      memoryMb: Math.round(mem.rss / 1024 / 1024),
      services: [
        { name: 'Website & Dashboard Express', ok: true, detail: `Online há ${Math.floor((Date.now() - WEB_STARTED_AT) / 60000)} min` },
        { name: 'API Discord (Bot Zelo)', ok: discordOk, detail: discordMs !== null ? `${discordMs}ms` : 'Token ausente' },
        { name: 'Banco de Dados SQLite (WAL)', ok: String(walMode).toLowerCase() === 'wal', detail: `${walMode.toUpperCase()} • ${dbMs}ms` },
        { name: 'Renderizador GIF /monstro', ok: true, detail: 'Resvg + GifEnc pronto' },
      ],
      metrics: {
        guilds,
        users,
        pets,
        commands: loadPublicCommands().length,
        commandsBilingual: loadPublicCommands().reduce((acc, c) => acc + (c.enName && c.enName !== c.name ? 2 : 1), 0),
      },
      inviteUrl: CLIENT_ID
        ? `https://discord.com/oauth2/authorize?client_id=${CLIENT_ID}&permissions=8&scope=bot%20applications.commands`
        : '#',
    });
  });

  // =========================================================================
  // 7. PÁGINAS PÚBLICAS & SEO (CABINE, RANKING, STATUS, ROBOTS, SITEMAP)
  // =========================================================================

  app.get('/cabine', (req, res) => {
    if (!req.session.user) {
      return res.redirect('/auth/discord?next=/cabine');
    }
    return res.sendFile(path.join(__dirname, '..', 'public', 'cabine.html'));
  });

  app.get('/ranking/:guildId', (_req, res) => {
    return res.sendFile(path.join(__dirname, '..', 'public', 'ranking.html'));
  });

  app.get('/status', (_req, res) => {
    return res.sendFile(path.join(__dirname, '..', 'public', 'status.html'));
  });

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /painel',
        'Disallow: /cabine',
        'Disallow: /api/',
        `Sitemap: ${WEB_URL}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const pages = ['/', '/status', '/termos', '/privacidade'];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages
      .map((p) => `  <url><loc>${WEB_URL}${p}</loc></url>`)
      .join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  });
}

module.exports = { registerExtraRoutes };
