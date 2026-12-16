let currentGuildId = null;
let currentSettingsSnapshot = {};
let guildsCache = [];
let channelsCache = [];
let rolesCache = [];
let inviteBaseUrl = '#';

const toastEl = document.getElementById('toast');
const saveBarEl = document.getElementById('save-bar');
let toastTimer = null;

const SETTINGS_SELECT_IDS = [
  'log_channel_id',
  'welcome_channel_id',
  'suggestion_channel_id',
  'starboard_channel_id',
  'ticket_category_id',
  'tempvoice_channel_id',
  'staff_role_id',
  'autorole_id',
];

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3000);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 401) {
    window.location.href = '/auth/discord';
    throw new Error('Não autenticado');
  }
  const data = await res.json();
  if (!res.ok) {
    showToast(`❌ ${data.erro || 'Erro na requisição'}`);
    throw new Error(data.erro || 'Erro');
  }
  return data;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initialsOf(name) {
  return String(name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();
}

function switchTab(tabName) {
  const targetBtn = document.querySelector(`.dc-chan-btn[data-tab="${tabName}"]`);
  document.querySelectorAll('.dc-chan-btn').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
  if (targetBtn) {
    targetBtn.classList.add('active');
    document.getElementById('topbar-name').textContent = targetBtn.dataset.title || tabName;
    document.getElementById('topbar-desc').textContent = targetBtn.dataset.desc || '';
  }
  const panel = document.getElementById(`tab-${tabName}`);
  if (panel) panel.classList.add('active');
}

function checkUnsavedChanges() {
  let dirty = false;
  for (const id of SETTINGS_SELECT_IDS) {
    const val = document.getElementById(id).value || null;
    const orig = currentSettingsSnapshot[id] || null;
    if (val !== orig) {
      dirty = true;
      break;
    }
  }
  const prefixEl = document.getElementById('prefix');
  if (prefixEl) {
    const curPrefix = (prefixEl.value || '!').trim() || '!';
    const origPrefix = currentSettingsSnapshot.prefix || '!';
    if (curPrefix !== origPrefix) dirty = true;
  }
  saveBarEl.classList.toggle('show', dirty);
}

function renderServerRail() {
  const rail = document.getElementById('rail-guilds');
  rail.innerHTML = '';

  for (const g of guildsCache) {
    const wrap = document.createElement('div');
    wrap.className = `guild-pill-wrap${g.id === currentGuildId ? ' active' : ''}`;

    const btn = document.createElement('button');
    btn.className = 'guild-icon-btn';
    btn.title = g.name;
    btn.innerHTML = g.icon
      ? `<img src="${escapeHtml(g.icon)}" alt="${escapeHtml(g.name)}" />`
      : escapeHtml(initialsOf(g.name));

    btn.addEventListener('click', () => {
      if (g.id !== currentGuildId) {
        loadGuild(g.id);
      }
    });

    wrap.appendChild(btn);
    rail.appendChild(wrap);
  }
}

function updateSetupProgress(settings) {
  const total = SETTINGS_SELECT_IDS.length;
  const filled = SETTINGS_SELECT_IDS.filter((id) => Boolean(settings && settings[id])).length;
  const pct = Math.round((filled / total) * 100);
  const label = document.getElementById('setup-prog-label');
  const bar = document.getElementById('setup-prog-fill');
  if (label) {
    label.textContent =
      filled === total
        ? `🎉 Servidor 100% configurado (${filled}/${total})`
        : `Configuração do servidor: ${filled}/${total} canais e cargos (${pct}%)`;
  }
  if (bar) {
    bar.style.width = `${pct}%`;
  }
}

function populateSelects(settings) {
  const textChannels = channelsCache.filter((c) => c.type === 0 || c.type === 5);
  const voiceChannels = channelsCache.filter((c) => c.type === 2);
  const categories = channelsCache.filter((c) => c.type === 4);

  const fill = (el, list, currentValue, prefix = '') => {
    if (!el) return;
    el.innerHTML = '';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '— Não configurado —';
    el.appendChild(emptyOpt);

    for (const item of list) {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = `${prefix}${item.name}`;
      el.appendChild(opt);
    }

    if (currentValue && !list.some((x) => x.id === currentValue)) {
      const custom = document.createElement('option');
      custom.value = currentValue;
      custom.textContent = `ID salvo: ${currentValue}`;
      el.appendChild(custom);
    }

    el.value = currentValue || '';
  };

  fill(document.getElementById('log_channel_id'), textChannels, settings.log_channel_id, '#');
  fill(document.getElementById('welcome_channel_id'), textChannels, settings.welcome_channel_id, '#');
  fill(document.getElementById('suggestion_channel_id'), textChannels, settings.suggestion_channel_id, '#');
  fill(document.getElementById('starboard_channel_id'), textChannels, settings.starboard_channel_id, '#');
  fill(document.getElementById('ticket_category_id'), categories, settings.ticket_category_id, '📁 ');
  fill(document.getElementById('tempvoice_channel_id'), voiceChannels, settings.tempvoice_channel_id, '🔊 ');
  fill(document.getElementById('staff_role_id'), rolesCache, settings.staff_role_id, '@');
  fill(document.getElementById('autorole_id'), rolesCache, settings.autorole_id, '@');

  const prefixEl = document.getElementById('prefix');
  if (prefixEl) prefixEl.value = settings.prefix || '!';

  fill(document.getElementById('lr-role'), rolesCache, '', '@');
  fill(document.getElementById('shop-role'), rolesCache, '', '@');
  fill(document.getElementById('sched-channel'), textChannels, '', '#');
  fill(document.getElementById('ann-channel'), textChannels, '', '#');
}

async function loadGuild(guildId) {
  currentGuildId = guildId;
  saveBarEl.classList.remove('show');
  renderServerRail();

  const guildMeta = guildsCache.find((g) => g.id === guildId);
  document.getElementById('sidebar-guild-name').textContent = guildMeta
    ? guildMeta.name
    : `Servidor ${guildId}`;

  const inviteBtn = document.getElementById('invite-guild-btn');
  if (guildMeta && !guildMeta.botPresent && inviteBaseUrl !== '#') {
    inviteBtn.href = `${inviteBaseUrl}&guild_id=${guildId}`;
    inviteBtn.style.display = 'inline-flex';
  } else {
    inviteBtn.style.display = 'none';
  }

  const [overview, wordsData, respData, shopData, lrData, schedData, infData, rankData] =
    await Promise.all([
      api(`/api/guilds/${guildId}/overview`),
      api(`/api/guilds/${guildId}/words`),
      api(`/api/guilds/${guildId}/responses`),
      api(`/api/guilds/${guildId}/shop`),
      api(`/api/guilds/${guildId}/level-roles`),
      api(`/api/guilds/${guildId}/scheduled`),
      api(`/api/guilds/${guildId}/infractions`),
      api(`/api/guilds/${guildId}/ranking`),
    ]);

  channelsCache = overview.channels || [];
  rolesCache = overview.roles || [];
  currentSettingsSnapshot = { ...overview.settings };

  document.getElementById('m-stage').textContent =
    `${overview.mascot.stage.title} (Nv.${overview.mascot.mascot_level})`;
  document.getElementById('m-happiness').textContent = `${overview.mascot.happiness}%`;
  document.getElementById('m-weekly-msgs').textContent =
    overview.weekly.totalMessages.toLocaleString('pt-BR');
  document.getElementById('m-tickets').textContent = overview.metrics.openTickets;
  document.getElementById('m-infractions').textContent = overview.metrics.totalInfractions;
  document.getElementById('m-coins').textContent =
    overview.metrics.totalCoins.toLocaleString('pt-BR');

  populateSelects(overview.settings);
  updateSetupProgress(overview.settings);

  document.querySelectorAll('input[data-toggle]').forEach((input) => {
    input.checked = Boolean(overview.settings[input.dataset.toggle]);
  });

  renderWords(wordsData.words);
  renderResponses(respData.responses);
  renderShop(shopData.items);
  renderLevelRoles(lrData.roles);
  renderScheduled(schedData.jobs);
  renderInfractions(infData.infractions);
  renderRanking(rankData);
}

function renderWords(words) {
  const el = document.getElementById('words-list');
  if (!words.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhuma palavra bloqueada ainda.</span>';
    return;
  }
  el.innerHTML = words
    .map(
      (w) =>
        `<span class="chip">${escapeHtml(w)} <button data-del-word="${encodeURIComponent(w)}">×</button></span>`
    )
    .join('');

  el.querySelectorAll('button[data-del-word]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const data = await api(
        `/api/guilds/${currentGuildId}/words/${btn.dataset.delWord}`,
        { method: 'DELETE' }
      );
      renderWords(data.words);
      showToast('✅ Palavra removida!');
    });
  });
}

function renderResponses(list) {
  const el = document.getElementById('responses-list');
  if (!list.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhuma resposta automática cadastrada.</span>';
    return;
  }
  el.innerHTML = list
    .map(
      (r) => `
      <div class="list-row">
        <div>
          <strong>${escapeHtml(r.trigger_text)}</strong>
          <div style="color:var(--text-dim);font-size:0.84rem;">${escapeHtml(r.response_text)}</div>
        </div>
        <button class="btn btn-danger" data-del-resp="${encodeURIComponent(r.trigger_text)}">Remover</button>
      </div>`
    )
    .join('');

  el.querySelectorAll('button[data-del-resp]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const data = await api(
        `/api/guilds/${currentGuildId}/responses/${btn.dataset.delResp}`,
        { method: 'DELETE' }
      );
      renderResponses(data.responses);
      showToast('✅ Resposta removida!');
    });
  });
}

function renderShop(items) {
  const el = document.getElementById('shop-list');
  if (!items.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhum item do servidor na loja ainda.</span>';
    return;
  }
  el.innerHTML = items
    .map(
      (item) => `
      <div class="list-row">
        <div>
          <strong>#${item.id} • ${escapeHtml(item.name)}</strong> — <span style="color:var(--zelo-gold);">${item.price.toLocaleString('pt-BR')} moedas</span>
          <div style="color:var(--text-dim);font-size:0.84rem;">${escapeHtml(item.description)}</div>
        </div>
        <button class="btn btn-danger" data-del-shop="${item.id}">Remover</button>
      </div>`
    )
    .join('');

  el.querySelectorAll('button[data-del-shop]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const data = await api(
        `/api/guilds/${currentGuildId}/shop/${btn.dataset.delShop}`,
        { method: 'DELETE' }
      );
      renderShop(data.items);
      showToast('✅ Item removido da loja!');
    });
  });
}

function renderLevelRoles(roles) {
  const el = document.getElementById('level-roles-list');
  if (!roles.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhum cargo por nível configurado.</span>';
    return;
  }
  el.innerHTML = roles
    .map((lr) => {
      const roleObj = rolesCache.find((r) => r.id === lr.role_id);
      const roleName = roleObj ? `@${roleObj.name}` : `Cargo ${lr.role_id}`;
      return `
      <div class="list-row">
        <div><strong>Nível ${lr.level}</strong> → ${escapeHtml(roleName)}</div>
        <button class="btn btn-danger" data-del-lr="${lr.level}">Remover</button>
      </div>`;
    })
    .join('');

  el.querySelectorAll('button[data-del-lr]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const data = await api(
        `/api/guilds/${currentGuildId}/level-roles/${btn.dataset.delLr}`,
        { method: 'DELETE' }
      );
      renderLevelRoles(data.roles);
      showToast('✅ Recompensa removida!');
    });
  });
}

function renderScheduled(jobs) {
  const el = document.getElementById('scheduled-list');
  if (!jobs.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhuma mensagem agendada.</span>';
    return;
  }
  el.innerHTML = jobs
    .map(
      (j) => `
      <div class="list-row">
        <div>
          <strong>#${j.id} • A cada ${Math.round(j.interval_minutes / 60)}h</strong>
          <div style="color:var(--text-dim);font-size:0.84rem;">${escapeHtml(j.content)}</div>
        </div>
        <button class="btn btn-danger" data-del-sched="${j.id}">Remover</button>
      </div>`
    )
    .join('');

  el.querySelectorAll('button[data-del-sched]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const data = await api(
        `/api/guilds/${currentGuildId}/scheduled/${btn.dataset.delSched}`,
        { method: 'DELETE' }
      );
      renderScheduled(data.jobs);
      showToast('✅ Agendamento removido!');
    });
  });
}

function renderInfractions(list) {
  const el = document.getElementById('infractions-list');
  if (!list.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhuma infração registrada neste servidor.</span>';
    return;
  }
  const typeMap = {
    WARN: 'Aviso',
    TIMEOUT: 'Silenciamento',
    KICK: 'Expulsão',
    BAN: 'Banimento',
    AUTOMOD: 'Moderação Automática',
  };
  el.innerHTML = list
    .map(
      (inf) => `
      <div class="list-row">
        <div>
          <strong>#${inf.id} • ${typeMap[inf.type] || inf.type}</strong> — <code>${escapeHtml(inf.user_id)}</code>
          <div style="color:var(--text-dim);font-size:0.84rem;">Motivo: ${escapeHtml(inf.reason)}</div>
        </div>
      </div>`
    )
    .join('');
}

function renderRanking(data) {
  const lvlEl = document.getElementById('ranking-levels');
  const richEl = document.getElementById('ranking-rich');

  lvlEl.innerHTML = data.levels.length
    ? data.levels
        .map(
          (u, i) =>
            `<div class="list-row"><span><strong>#${i + 1}</strong> • <code>${escapeHtml(u.user_id)}</code></span><strong>Nv. ${u.level} (${u.xp} XP)</strong></div>`
        )
        .join('')
    : '<span style="color:var(--text-dim);font-size:0.88rem;">Sem dados de XP ainda.</span>';

  richEl.innerHTML = data.rich.length
    ? data.rich
        .map(
          (u, i) =>
            `<div class="list-row"><span><strong>#${i + 1}</strong> • <code>${escapeHtml(u.user_id)}</code></span><strong style="color:var(--zelo-gold);">${u.total.toLocaleString('pt-BR')} moedas</strong></div>`
        )
        .join('')
    : '<span style="color:var(--text-dim);font-size:0.88rem;">Sem contas de economia ainda.</span>';
}

// --- Eventos ---

document.querySelectorAll('.dc-chan-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

document.querySelectorAll('button[data-jump]').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.jump));
});

SETTINGS_SELECT_IDS.forEach((id) => {
  document.getElementById(id).addEventListener('change', checkUnsavedChanges);
});

const prefixInputEl = document.getElementById('prefix');
if (prefixInputEl) {
  prefixInputEl.addEventListener('input', checkUnsavedChanges);
}

document.getElementById('reset-settings-btn').addEventListener('click', () => {
  populateSelects(currentSettingsSnapshot);
  saveBarEl.classList.remove('show');
});

document.getElementById('save-settings-btn').addEventListener('click', async () => {
  const patch = {};
  for (const id of SETTINGS_SELECT_IDS) {
    patch[id] = document.getElementById(id).value || null;
  }
  const pEl = document.getElementById('prefix');
  if (pEl) {
    patch.prefix = (pEl.value || '!').trim().replace(/\s+/g, '').slice(0, 5) || '!';
  }
  const res = await api(`/api/guilds/${currentGuildId}/settings`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  currentSettingsSnapshot = { ...res.settings };
  updateSetupProgress(res.settings);
  saveBarEl.classList.remove('show');
  showToast('✅ Alterações salvas no servidor!');
});

document.querySelectorAll('input[data-toggle]').forEach((input) => {
  input.addEventListener('change', async () => {
    const field = input.dataset.toggle;
    const res = await api(`/api/guilds/${currentGuildId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: input.checked ? 1 : 0 }),
    });
    currentSettingsSnapshot = { ...res.settings };
    showToast(input.checked ? '🟢 Módulo ativado!' : '⚪ Módulo desativado!');
  });
});

document.getElementById('word-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('word-input');
  const data = await api(`/api/guilds/${currentGuildId}/words`, {
    method: 'POST',
    body: JSON.stringify({ word: input.value }),
  });
  input.value = '';
  renderWords(data.words);
  showToast('🚫 Palavra adicionada!');
});

document.getElementById('response-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const trigger = document.getElementById('resp-trigger');
  const text = document.getElementById('resp-text');
  const data = await api(`/api/guilds/${currentGuildId}/responses`, {
    method: 'POST',
    body: JSON.stringify({ trigger: trigger.value, response: text.value }),
  });
  trigger.value = '';
  text.value = '';
  renderResponses(data.responses);
  showToast('🤖 Resposta automática salva!');
});

document.getElementById('shop-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = await api(`/api/guilds/${currentGuildId}/shop`, {
    method: 'POST',
    body: JSON.stringify({
      name: document.getElementById('shop-name').value,
      price: Number(document.getElementById('shop-price').value),
      roleId: document.getElementById('shop-role').value || null,
      description: document.getElementById('shop-desc').value,
    }),
  });
  e.target.reset();
  renderShop(data.items);
  showToast('🛒 Item adicionado à loja!');
});

document.getElementById('level-role-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = await api(`/api/guilds/${currentGuildId}/level-roles`, {
    method: 'POST',
    body: JSON.stringify({
      level: Number(document.getElementById('lr-level').value),
      roleId: document.getElementById('lr-role').value,
    }),
  });
  e.target.reset();
  renderLevelRoles(data.roles);
  showToast('⭐ Cargo por nível salvo!');
});

document.getElementById('scheduled-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = await api(`/api/guilds/${currentGuildId}/scheduled`, {
    method: 'POST',
    body: JSON.stringify({
      channelId: document.getElementById('sched-channel').value,
      hours: Number(document.getElementById('sched-hours').value),
      content: document.getElementById('sched-content').value,
    }),
  });
  e.target.reset();
  renderScheduled(data.jobs);
  showToast('📅 Mensagem agendada!');
});

document.getElementById('backup-btn').addEventListener('click', () => {
  if (!currentGuildId) return;
  window.location.href = `/api/guilds/${currentGuildId}/backup`;
  showToast('⬇️ Baixando backup do servidor...');
});

function updateAnnouncePreview() {
  const title = document.getElementById('ann-title').value.trim();
  const desc = document.getElementById('ann-desc').value.trim();
  const color = document.getElementById('ann-color').value || '#3b82f6';
  const imgUrl = document.getElementById('ann-image').value.trim();

  document.getElementById('prev-embed').style.borderLeftColor = color;
  document.getElementById('prev-title').textContent = title || 'Título do seu anúncio';
  document.getElementById('prev-desc').textContent =
    desc || 'A mensagem aparecerá aqui exatamente como no Discord.';

  const prevImg = document.getElementById('prev-img');
  if (imgUrl && /^https?:\/\/.+/.test(imgUrl)) {
    prevImg.src = imgUrl;
    prevImg.style.display = 'block';
  } else {
    prevImg.style.display = 'none';
  }
}

['ann-title', 'ann-desc', 'ann-color', 'ann-image'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', updateAnnouncePreview);
});

document.getElementById('announce-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  await api(`/api/guilds/${currentGuildId}/announce`, {
    method: 'POST',
    body: JSON.stringify({
      channelId: document.getElementById('ann-channel').value,
      title: document.getElementById('ann-title').value,
      description: document.getElementById('ann-desc').value,
      color: document.getElementById('ann-color').value,
      imageUrl: document.getElementById('ann-image').value,
    }),
  });
  e.target.reset();
  document.getElementById('ann-color').value = '#3b82f6';
  updateAnnouncePreview();
  showToast('🚀 Anúncio publicado no Discord!');
});

async function init() {
  const me = await api('/api/me');
  document.getElementById('user-name').textContent = me.user.username;
  document.getElementById('user-avatar').src = me.user.avatar;
  inviteBaseUrl = me.inviteBase || '#';

  if (me.user.demo) {
    document.getElementById('demo-banner').style.display = 'block';
  }

  guildsCache = me.guilds || [];
  if (guildsCache.length === 0) {
    document.getElementById('sidebar-guild-name').textContent = 'Sem servidores';
    return;
  }

  await loadGuild(guildsCache[0].id);
}

init();
