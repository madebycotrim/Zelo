let currentGuildId = null;
let currentSettingsSnapshot = {};
let currentUserName = '';
let currentMemberCount = null;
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

// Modal nativo <dialog> do Observatório (substitui window.confirm / window.prompt)
function openObsDialog({ title = 'Confirmar ação', message = '', promptMode = false, defaultValue = '', confirmLabel = 'Confirmar', danger = false }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('obs-dialog');
    const titleEl = document.getElementById('obs-dialog-title');
    const msgEl = document.getElementById('obs-dialog-message');
    const inputWrap = document.getElementById('obs-dialog-input-wrap');
    const inputEl = document.getElementById('obs-dialog-input');
    const cancelBtn = document.getElementById('obs-dialog-cancel');
    const confirmBtn = document.getElementById('obs-dialog-confirm');

    if (!dlg || typeof dlg.showModal !== 'function') {
      resolve(promptMode ? window.prompt(message, defaultValue) : window.confirm(message));
      return;
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    confirmBtn.textContent = confirmLabel;
    confirmBtn.className = danger ? 'btn btn-danger btn-sm' : 'btn btn-brass btn-sm';

    if (promptMode) {
      inputWrap.style.display = 'block';
      inputEl.value = defaultValue;
      inputEl.required = true;
    } else {
      inputWrap.style.display = 'none';
      inputEl.value = '';
      inputEl.required = false;
    }

    const cleanup = (result) => {
      cancelBtn.removeEventListener('click', onCancel);
      dlg.removeEventListener('close', onClose);
      resolve(result);
    };

    const onCancel = () => {
      dlg.close('cancel');
    };

    const onClose = () => {
      if (dlg.returnValue === 'cancel' || !dlg.returnValue) {
        cleanup(promptMode ? null : false);
      } else {
        cleanup(promptMode ? inputEl.value : true);
      }
    };

    cancelBtn.addEventListener('click', onCancel);
    dlg.addEventListener('close', onClose, { once: true });

    const form = document.getElementById('obs-dialog-form');
    form.onsubmit = (e) => {
      e.preventDefault();
      dlg.close('ok');
    };

    dlg.showModal();
    if (promptMode) inputEl.focus();
  });
}

const obsConfirm = (message, opts = {}) =>
  openObsDialog({ title: opts.title || 'Confirmar ação', message, confirmLabel: opts.confirmLabel || 'Confirmar', danger: Boolean(opts.danger) });

const obsPrompt = (message, defaultValue = '', opts = {}) =>
  openObsDialog({ title: opts.title || 'Informar valor', message, promptMode: true, defaultValue, confirmLabel: opts.confirmLabel || 'Salvar' });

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

function closeGuildPopover() {
  const popover = document.getElementById('guild-popover');
  const trigger = document.getElementById('guild-trigger');
  if (popover) popover.classList.remove('open');
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
}

function toggleGuildPopover() {
  const popover = document.getElementById('guild-popover');
  const trigger = document.getElementById('guild-trigger');
  if (!popover || !trigger) return;
  const isOpen = popover.classList.toggle('open');
  trigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
}

function initNightSky() {
  const canvas = document.getElementById('night-sky');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0;
  let h = 0;

  const stars = Array.from({ length: 65 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.45 + Math.random() * 1.15,
    phase: Math.random() * Math.PI * 2,
    speed: 0.004 + Math.random() * 0.008,
    gold: Math.random() > 0.78,
  }));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawFrame() {
    ctx.clearRect(0, 0, w, h);
    for (const s of stars) {
      if (!prefersReduced) s.phase += s.speed;
      const alpha = 0.12 + 0.42 * (0.5 + 0.5 * Math.sin(s.phase));
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fillStyle = s.gold
        ? `rgba(240, 195, 109, ${alpha.toFixed(3)})`
        : `rgba(216, 224, 240, ${alpha.toFixed(3)})`;
      ctx.fill();
    }
    if (!prefersReduced) requestAnimationFrame(drawFrame);
  }

  resize();
  window.addEventListener('resize', resize);
  drawFrame();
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
  try {
    localStorage.setItem('zelo_selected_tab', tabName);
  } catch {
    // ignora storage bloqueado
  }
  closeGuildPopover();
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
  if (!rail) return;
  rail.innerHTML = '';

  for (const g of guildsCache) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'option';
    btn.className = `guild-option${g.id === currentGuildId ? ' active' : ''}`;
    btn.setAttribute('aria-selected', g.id === currentGuildId ? 'true' : 'false');

    const avatarHtml = g.icon
      ? `<img src="${escapeHtml(g.icon)}" alt="" />`
      : escapeHtml(initialsOf(g.name));

    const statusText = g.botPresent ? 'Zelo ativo' : 'Zelo ainda não adicionado';

    btn.innerHTML = `
      <span class="guild-option-avatar">${avatarHtml}</span>
      <span class="guild-option-meta">
        <strong>${escapeHtml(g.name)}</strong>
        <span>${statusText}</span>
      </span>
    `;

    btn.addEventListener('click', () => {
      closeGuildPopover();
      if (g.id !== currentGuildId) {
        loadGuild(g.id);
      }
    });

    rail.appendChild(btn);
  }
}

function updateStarChecklist(valuesMap) {
  document.querySelectorAll('#star-checklist li[data-star]').forEach((li) => {
    const key = li.dataset.star;
    const isSet = Boolean(valuesMap && valuesMap[key]);
    li.classList.toggle('done', isSet);
    const glyph = li.querySelector('.star-glyph');
    if (glyph) glyph.textContent = isSet ? '★' : '☆';
  });
}

function updateSetupProgress(settings) {
  const total = SETTINGS_SELECT_IDS.length;
  const filled = SETTINGS_SELECT_IDS.filter((id) => Boolean(settings && settings[id])).length;
  const pct = Math.round((filled / total) * 100);
  const label = document.getElementById('setup-prog-label');
  const pctEl = document.getElementById('calibration-pct');
  const arcEl = document.getElementById('calibration-arc');

  if (label) {
    label.textContent =
      filled === total
        ? `Tudo configurado (${filled}/${total})`
        : `${filled}/${total} canais e cargos`;
  }
  if (pctEl) {
    pctEl.textContent = `${pct}%`;
  }
  if (arcEl) {
    const circumference = 138.23;
    arcEl.style.strokeDashoffset = (circumference * (1 - pct / 100)).toFixed(2);
  }
  updateStarChecklist(settings);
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
  fill(document.getElementById('goodbye_channel_id'), textChannels, settings.goodbye_channel_id, '#');
  fill(document.getElementById('rp-channel'), textChannels, '', '#');
  fill(document.getElementById('rp-add-role'), rolesCache, '', '@');
  fill(document.getElementById('vp-channel'), textChannels, '', '#');
  fill(document.getElementById('vp-role'), rolesCache, '', '@');
  fill(document.getElementById('tp-channel'), textChannels, '', '#');
  fill(document.getElementById('gw-channel'), textChannels, '', '#');
  fill(document.getElementById('poll-channel'), textChannels, '', '#');
  fill(document.getElementById('member-quick-role'), rolesCache, '', '@');
  fill(document.getElementById('wl-am-ch'), textChannels, '', '#');
  fill(document.getElementById('wl-am-role'), rolesCache, '', '@');
  fill(document.getElementById('wl-xp-ch'), textChannels, '', '#');
  fill(document.getElementById('sa-channel'), textChannels, '', '#');
  fill(document.getElementById('app-channel'), textChannels, '', '#');
  fill(document.getElementById('app-review-channel'), textChannels, settings.application_review_channel_id, '#');
  fill(document.getElementById('app-role'), rolesCache, settings.application_role_id, '@');
  fill(document.getElementById('boost_channel_id'), textChannels, settings.boost_channel_id, '#');
  fill(document.getElementById('counting_channel_id'), textChannels, settings.counting_channel_id, '#');
  fill(document.getElementById('autothread_channel_id'), textChannels, settings.autothread_channel_id, '#');
}

async function loadGuild(guildId) {
  currentGuildId = guildId;
  showDashboardView();
  const shell = document.getElementById('dashboard-shell');
  if (shell) shell.classList.add('is-loading');
  try {
    localStorage.setItem('zelo_selected_guild', guildId);
    const url = new URL(window.location.href);
    url.searchParams.set('guild', guildId);
    window.history.replaceState(null, '', url.pathname + url.search);
  } catch {
    // ignora storage/history bloqueado
  }
  saveBarEl.classList.remove('show');
  renderServerRail();

  const guildMeta = guildsCache.find((g) => g.id === guildId);
  const guildName = guildMeta ? guildMeta.name : `Servidor ${guildId}`;
  document.getElementById('sidebar-guild-name').textContent = guildName;

  const triggerName = document.getElementById('guild-trigger-name');
  if (triggerName) triggerName.textContent = 'Trocar servidor';

  const iconHtml = guildMeta && guildMeta.icon
    ? `<img src="${escapeHtml(guildMeta.icon)}" alt="${escapeHtml(guildName)}" />`
    : escapeHtml(initialsOf(guildName));

  const triggerIcon = document.getElementById('guild-trigger-icon');
  if (triggerIcon) triggerIcon.innerHTML = iconHtml;

  const domeArch = document.getElementById('dome-guild-arch');
  if (domeArch) domeArch.innerHTML = iconHtml;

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
  currentMemberCount =
    typeof overview.metrics?.memberCount === 'number' ? overview.metrics.memberCount : null;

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

  const antiAltEl = document.getElementById('antialt_days');
  if (antiAltEl) {
    antiAltEl.value = String(overview.settings.antialt_days || 0);
  }
  const boostCoinsEl = document.getElementById('boost_reward_coins');
  if (boostCoinsEl) boostCoinsEl.value = String(overview.settings.boost_reward_coins ?? 500);
  const boostMsgEl = document.getElementById('boost_message');
  if (boostMsgEl) boostMsgEl.value = overview.settings.boost_message || '';
  const countRecEl = document.getElementById('counting-record-label');
  if (countRecEl) countRecEl.textContent = String(overview.settings.counting_record || 0);

  populateWelcomeEditor(overview.settings);
  renderWhitelists(overview.settings);
  renderWords(wordsData.words);
  renderResponses(respData.responses);
  renderShop(shopData.items);
  renderLevelRoles(lrData.roles);
  renderScheduled(schedData.jobs);
  renderInfractions(infData.infractions);
  renderRanking(rankData);

  await Promise.all([
    loadRolesFull(),
    loadChannelsFull(),
    loadTicketsHistory(),
    loadGiveaways(),
    loadMembers(''),
    loadBans(),
    loadWarnRules(),
    loadSocialAlerts(),
  ]);
  window.dispatchEvent(new CustomEvent('zelo:guild-loaded', { detail: { guildId, roles: rolesCache, channels: channelsCache } }));
  if (shell) shell.classList.remove('is-loading');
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
        `<span class="chip">${escapeHtml(w)} <button type="button" aria-label="Remover ${escapeHtml(w)}" data-del-word="${encodeURIComponent(w)}">×</button></span>`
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
        <div class="role-meta">
          ${inf.userAvatar ? `<img src="${escapeHtml(inf.userAvatar)}" alt="" style="width:30px;height:30px;border-radius:50%;object-fit:cover;" />` : ''}
          <div>
            <strong>#${inf.id} • ${typeMap[inf.type] || inf.type}</strong> — ${inf.userName ? `<strong>${escapeHtml(inf.userName)}</strong>` : ''} <code>${escapeHtml(inf.user_id)}</code>
            <div style="color:var(--text-dim);font-size:0.84rem;">Motivo: ${escapeHtml(inf.reason)}${inf.moderatorName ? ` • por ${escapeHtml(inf.moderatorName)}` : ''}</div>
          </div>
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
            `<div class="list-row${i < 3 ? ' podium-row' : ''}"><span class="role-meta"><strong class="rank-num">${String(i + 1).padStart(2, '0')}</strong>${u.avatar ? `<img src="${escapeHtml(u.avatar)}" alt="" style="width:24px;height:24px;border-radius:50%;object-fit:cover;" />` : ''}<span>${escapeHtml(u.username || u.user_id)}</span></span><strong>Nv. ${u.level} (${u.xp} XP)</strong></div>`
        )
        .join('')
    : '<span style="color:var(--text-dim);font-size:0.88rem;">Sem dados de XP ainda.</span>';

  richEl.innerHTML = data.rich.length
    ? data.rich
        .map(
          (u, i) =>
            `<div class="list-row${i < 3 ? ' podium-row' : ''}"><span class="role-meta"><strong class="rank-num">${String(i + 1).padStart(2, '0')}</strong>${u.avatar ? `<img src="${escapeHtml(u.avatar)}" alt="" style="width:24px;height:24px;border-radius:50%;object-fit:cover;" />` : ''}<span>${escapeHtml(u.username || u.user_id)}</span></span><strong style="color:var(--zelo-gold);">${u.total.toLocaleString('pt-BR')} moedas</strong></div>`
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
  document.getElementById(id).addEventListener('change', () => {
    checkUnsavedChanges();
    const liveMap = {};
    for (const key of SETTINGS_SELECT_IDS) {
      liveMap[key] = document.getElementById(key).value || null;
    }
    updateStarChecklist(liveMap);
  });
});

const prefixInputEl = document.getElementById('prefix');
if (prefixInputEl) {
  prefixInputEl.addEventListener('input', checkUnsavedChanges);
}

document.getElementById('reset-settings-btn').addEventListener('click', () => {
  populateSelects(currentSettingsSnapshot);
  updateStarChecklist(currentSettingsSnapshot);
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

let zeloReactionTimer = null;
function zeloSay(text, action = 'idle') {
  const speechEl = document.getElementById('zelo-speech');
  const gifEl = document.getElementById('zelo-companion-gif');
  if (speechEl) {
    speechEl.textContent = text;
    speechEl.classList.remove('pop');
    void speechEl.offsetWidth;
    speechEl.classList.add('pop');
    setTimeout(() => speechEl.classList.remove('pop'), 420);
  }
  if (gifEl && action && action !== 'idle') {
    gifEl.src = `/api/public/pet-preview.gif?color=azul&action=${encodeURIComponent(action)}&outfit=lenco&bg=espaco`;
    clearTimeout(zeloReactionTimer);
    zeloReactionTimer = setTimeout(() => {
      gifEl.src = '/api/public/pet-preview.gif?color=azul&action=idle&outfit=lenco&bg=espaco';
    }, 3200);
  }
}

const ZELO_TOGGLE_LINES = {
  antiraid_enabled: {
    on: 'Escudo Anti-Raid ligado! Nenhum invasor passa pela nossa cúpula.',
    off: 'Escudo Anti-Raid em pausa. Pode me chamar se o céu ficar turbulento!',
  },
  antilink_enabled: {
    on: 'Links suspeitos bloqueados! Mantendo os canais limpos como céu de inverno.',
    off: 'Bloqueio de links desligado. Todos podem compartilhar URLs livremente.',
  },
  antispam_enabled: {
    on: 'Modo anti-flood ativo! Vou acalmar qualquer tempestade de spam.',
    off: 'Anti-flood desligado por enquanto.',
  },
  xp_enabled: {
    on: 'Chuva de XP ativada! Cada mensagem vai fazer a galera subir de nível.',
    off: 'Sistema de XP pausado. Os níveis atuais continuam guardados!',
  },
  events_enabled: {
    on: 'Oba! Vou aparecer nos chats com baús surpresa e desafios valendo moedas!',
    off: 'Eventos relâmpago em modo soneca.',
  },
};

document.querySelectorAll('input[data-toggle]').forEach((input) => {
  input.addEventListener('change', async () => {
    const field = input.dataset.toggle;
    const res = await api(`/api/guilds/${currentGuildId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: input.checked ? 1 : 0 }),
    });
    currentSettingsSnapshot = { ...res.settings };
    showToast(input.checked ? '🟢 Módulo ativado!' : '⚪ Módulo desativado!');
    const line = ZELO_TOGGLE_LINES[field];
    if (line) {
      zeloSay(input.checked ? line.on : line.off, input.checked ? 'trick' : 'idle');
    } else {
      zeloSay(
        input.checked ? 'Poder ativado no Observatório!' : 'Configuração atualizada com sucesso!',
        input.checked ? 'eat' : 'idle'
      );
    }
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
  const embedCb = document.getElementById('resp-embed');
  const data = await api(`/api/guilds/${currentGuildId}/responses`, {
    method: 'POST',
    body: JSON.stringify({
      trigger: trigger.value,
      response: text.value,
      asEmbed: Boolean(embedCb?.checked),
    }),
  });
  trigger.value = '';
  text.value = '';
  if (embedCb) embedCb.checked = false;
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
  const color = document.getElementById('ann-color').value || '#e8be6b';
  const imgUrl = document.getElementById('ann-image').value.trim();
  const chanSelect = document.getElementById('ann-channel');
  const chanLabel = document.getElementById('prev-channel-label');

  if (chanLabel && chanSelect) {
    const selectedOpt = chanSelect.options[chanSelect.selectedIndex];
    chanLabel.textContent =
      selectedOpt && selectedOpt.value ? selectedOpt.textContent : '#anuncios';
  }

  document.getElementById('prev-embed').style.borderLeftColor = color;
  document.getElementById('prev-title').textContent = title || 'Título do seu anúncio';
  document.getElementById('prev-desc').textContent =
    desc || 'O texto aparecerá aqui enquanto você escreve.';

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

const annChannelEl = document.getElementById('ann-channel');
if (annChannelEl) {
  annChannelEl.addEventListener('change', updateAnnouncePreview);
}

const guildTriggerBtn = document.getElementById('guild-trigger');
if (guildTriggerBtn) {
  guildTriggerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleGuildPopover();
  });
}

document.addEventListener('click', (e) => {
  const switcher = document.querySelector('.guild-switcher');
  if (switcher && !switcher.contains(e.target)) {
    closeGuildPopover();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeGuildPopover();
});

document.getElementById('announce-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fields = [];
  document.querySelectorAll('#ann-fields-container .ann-field-row').forEach((row) => {
    const name = row.querySelector('[data-af="name"]')?.value?.trim();
    const value = row.querySelector('[data-af="value"]')?.value?.trim();
    const inline = Boolean(row.querySelector('[data-af="inline"]')?.checked);
    if (name && value) fields.push({ name, value, inline });
  });
  await api(`/api/guilds/${currentGuildId}/announce`, {
    method: 'POST',
    body: JSON.stringify({
      channelId: document.getElementById('ann-channel').value,
      title: document.getElementById('ann-title').value,
      description: document.getElementById('ann-desc').value,
      color: document.getElementById('ann-color').value,
      imageUrl: document.getElementById('ann-image').value,
      thumbnailUrl: document.getElementById('ann-thumb')?.value || '',
      authorName: document.getElementById('ann-author')?.value || '',
      mentionRoleId: document.getElementById('ann-mention')?.value || '',
      fields,
    }),
  });
  e.target.reset();
  const fc = document.getElementById('ann-fields-container');
  if (fc) fc.innerHTML = '';
  document.getElementById('ann-color').value = '#e8be6b';
  updateAnnouncePreview();
  showToast('🚀 Anúncio publicado!');
});

function runViewTransition(updateFn) {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReduced && typeof document.startViewTransition === 'function') {
    document.startViewTransition(updateFn);
  } else {
    updateFn();
  }
}

function showLobbyView() {
  closeGuildPopover();
  runViewTransition(() => {
    const lobby = document.getElementById('guild-lobby');
    const shell = document.getElementById('dashboard-shell');
    if (lobby) lobby.classList.remove('is-hidden');
    if (shell) shell.classList.add('is-hidden');
  });
  try {
    window.history.replaceState(null, '', '/painel');
  } catch {
    // ignora
  }
}

function showDashboardView() {
  const lobby = document.getElementById('guild-lobby');
  const shell = document.getElementById('dashboard-shell');
  if (lobby && !lobby.classList.contains('is-hidden')) {
    runViewTransition(() => {
      lobby.classList.add('is-hidden');
      if (shell) shell.classList.remove('is-hidden');
    });
  } else {
    if (lobby) lobby.classList.add('is-hidden');
    if (shell) shell.classList.remove('is-hidden');
  }
}

function renderGuildLobby(filterText = '') {
  const container = document.getElementById('lobby-content');
  const searchWrap = document.getElementById('lobby-search-wrap');
  if (!container) return;

  if (searchWrap) {
    searchWrap.style.display = guildsCache.length >= 4 ? 'block' : 'none';
  }

  const q = filterText.trim().toLowerCase();
  const filtered = q
    ? guildsCache.filter((g) => g.name.toLowerCase().includes(q))
    : guildsCache;

  if (!filtered.length) {
    container.innerHTML = guildsCache.length
      ? '<p style="text-align:center;color:var(--ink-mist);">Nenhum servidor encontrado com esse nome.</p>'
      : `<div style="text-align:center;max-width:460px;margin:20px auto;">
           <p style="color:var(--ink-mist);margin-bottom:20px;">Não encontrei nenhum servidor onde você tenha permissão de Administrador.</p>
           <a href="${escapeHtml(inviteBaseUrl)}" target="_blank" rel="noopener" class="btn btn-brass">Adicionar Zelo ao Discord</a>
         </div>`;
    return;
  }

  const withBot = filtered.filter((g) => g.botPresent);
  const withoutBot = filtered.filter((g) => !g.botPresent);

  const renderCard = (g) => {
    const avatarHtml = g.icon
      ? `<img src="${escapeHtml(g.icon)}" alt="${escapeHtml(g.name)}" />`
      : escapeHtml(initialsOf(g.name));

    const actionHtml = g.botPresent
      ? `<button type="button" class="btn btn-brass lobby-card-action" data-lobby-open="${g.id}">Abrir Painel</button>`
      : `<a href="${escapeHtml(inviteBaseUrl)}&guild_id=${g.id}" target="_blank" rel="noopener" class="btn btn-line lobby-card-action lobby-card-add">+ Adicionar Zelo</a>`;

    const orbitDur = (26 + Math.random() * 22).toFixed(1);
    const orbitDelay = (-Math.random() * 48).toFixed(1);
    const orbitDir = Math.random() > 0.5 ? 'normal' : 'reverse';
    const orbitStyle = g.botPresent
      ? ` style="animation-duration:${orbitDur}s;animation-delay:${orbitDelay}s;animation-direction:${orbitDir};"`
      : '';

    return `
      <article class="lobby-card${g.botPresent ? ' is-active-bot' : ''}">
        <div class="lobby-orbit-wrap" aria-hidden="true">
          <span class="lobby-orbit-ring"${orbitStyle}></span>
          <div class="lobby-avatar">${avatarHtml}</div>
        </div>
        <div class="lobby-card-meta">
          <strong>${escapeHtml(g.name)}</strong>
          <span class="lobby-card-status">
            <span class="lobby-status-dot${g.botPresent ? '' : ' off'}" aria-hidden="true"></span>
            ${g.botPresent ? 'Zelo em plantão' : 'Aguardando o Zelo'}
          </span>
        </div>
        ${actionHtml}
      </article>
    `;
  };

  let html = '';
  if (withBot.length) {
    html += `
      <section class="lobby-section">
        <div class="lobby-section-head">
          <h2 class="lobby-section-title">Servidores com o Zelo ativo</h2>
          <span class="lobby-section-count">${withBot.length} servidor(es)</span>
        </div>
        <div class="lobby-grid">${withBot.map(renderCard).join('')}</div>
      </section>
    `;
  }
  if (withoutBot.length) {
    html += `
      <section class="lobby-section">
        <div class="lobby-section-head">
          <h2 class="lobby-section-title">Adicionar o Zelo a outros servidores</h2>
          <span class="lobby-section-count">${withoutBot.length} disponível(is)</span>
        </div>
        <div class="lobby-grid">${withoutBot.map(renderCard).join('')}</div>
      </section>
    `;
  }

  container.innerHTML = html;

  container.querySelectorAll('button[data-lobby-open]').forEach((btn) => {
    btn.addEventListener('click', () => loadGuild(btn.dataset.lobbyOpen));
  });
}

const lobbySearchEl = document.getElementById('lobby-search');
if (lobbySearchEl) {
  lobbySearchEl.addEventListener('input', () => renderGuildLobby(lobbySearchEl.value));
}

const backToLobbyBtn = document.getElementById('back-to-lobby-btn');
if (backToLobbyBtn) {
  backToLobbyBtn.addEventListener('click', () => {
    renderGuildLobby(lobbySearchEl?.value || '');
    showLobbyView();
  });
}

const refreshGuildsBtn = document.getElementById('refresh-guilds-btn');
if (refreshGuildsBtn) {
  refreshGuildsBtn.addEventListener('click', async () => {
    refreshGuildsBtn.disabled = true;
    try {
      const res = await api('/api/me/refresh-guilds', { method: 'POST' });
      guildsCache = res.guilds || guildsCache;
      renderGuildLobby(lobbySearchEl?.value || '');
      showToast('🔄 Lista de servidores atualizada!');
    } finally {
      refreshGuildsBtn.disabled = false;
    }
  });
}

function applyUserPresenceDot(status) {
  const labels = {
    online: 'Online no Discord',
    idle: 'Ausente no Discord',
    dnd: 'Não Perturbe no Discord',
    offline: 'Invisível / Offline no Discord',
  };
  document.querySelectorAll('.keeper-dot').forEach((dot) => {
    dot.classList.remove('status-online', 'status-idle', 'status-dnd', 'status-offline');
    if (status && labels[status]) {
      dot.classList.add(`status-${status}`);
      dot.title = labels[status];
    } else {
      dot.removeAttribute('title');
    }
  });
}

async function init() {
  initNightSky();
  const me = await api('/api/me');
  document.getElementById('user-name').textContent = me.user.username;
  document.getElementById('user-avatar').src = me.user.avatar;
  const lobbyName = document.getElementById('lobby-user-name');
  const lobbyAvatar = document.getElementById('lobby-user-avatar');
  if (lobbyName) lobbyName.textContent = me.user.username;
  if (lobbyAvatar) lobbyAvatar.src = me.user.avatar;
  applyUserPresenceDot(me.user.status);

  setInterval(async () => {
    if (document.hidden) return;
    try {
      const st = await fetch('/api/me/status', { credentials: 'same-origin' });
      if (st.ok) {
        const data = await st.json();
        applyUserPresenceDot(data.status);
      }
    } catch {
      // ignora falha transitória de rede
    }
  }, 15_000);
  currentUserName = me.user.username || '';
  inviteBaseUrl = me.inviteBase || '#';

  guildsCache = me.guilds || [];
  renderGuildLobby();

  let urlGuild = null;
  let savedTab = null;
  try {
    urlGuild = new URLSearchParams(window.location.search).get('guild');
    savedTab = localStorage.getItem('zelo_selected_tab');
  } catch {
    // ignora storage bloqueado
  }

  if (savedTab && document.querySelector(`.dc-chan-btn[data-tab="${savedTab}"]`)) {
    switchTab(savedTab);
  }

  // Se entrou com ?guild=ID (ex: deu F5 dentro de um servidor), abre direto nele;
  // caso contrário, mostra primeiro a tela de seleção de servidores!
  if (urlGuild && guildsCache.some((g) => g.id === urlGuild)) {
    await loadGuild(urlGuild);
  } else {
    showLobbyView();
  }
}

// ==========================================================================
// ESTÚDIO DE CARGOS (PRESETS, BITMASK, CRIAR, EDITAR, CLONAR, EXCLUIR)
// ==========================================================================

const ROLE_PERM_BITS = {
  SEND_MESSAGES: 0x800n | 0x400n | 0x10000n, // Send + View + History
  EMBED_LINKS: 0x4000n | 0x8000n, // Embed + Attach
  VOICE: 0x100000n | 0x200000n, // Connect + Speak
  MANAGE_MESSAGES: 0x2000n,
  MODERATE_MEMBERS: 0x10000000000n,
  KICK_MEMBERS: 0x2n,
  BAN_MEMBERS: 0x4n,
  MANAGE_CHANNELS: 0x10n,
  MANAGE_ROLES: 0x10000000n,
  ADMINISTRATOR: 0x8n,
};

const ROLE_PRESETS = {
  member: ['SEND_MESSAGES', 'EMBED_LINKS', 'VOICE'],
  vip: ['SEND_MESSAGES', 'EMBED_LINKS', 'VOICE'],
  helper: ['SEND_MESSAGES', 'EMBED_LINKS', 'VOICE', 'MANAGE_MESSAGES', 'MODERATE_MEMBERS'],
  mod: ['SEND_MESSAGES', 'EMBED_LINKS', 'VOICE', 'MANAGE_MESSAGES', 'MODERATE_MEMBERS', 'KICK_MEMBERS', 'BAN_MEMBERS'],
  admin: ['SEND_MESSAGES', 'EMBED_LINKS', 'VOICE', 'MANAGE_MESSAGES', 'MODERATE_MEMBERS', 'KICK_MEMBERS', 'BAN_MEMBERS', 'MANAGE_CHANNELS', 'MANAGE_ROLES', 'ADMINISTRATOR'],
};

let rolesFullCache = [];
let channelsFullCache = { categories: [], channels: [] };

function computeRolePermsFromUI() {
  let bits = 0n;
  document.querySelectorAll('#role-perms-grid input[data-perm]').forEach((cb) => {
    if (cb.checked && ROLE_PERM_BITS[cb.dataset.perm]) {
      bits |= ROLE_PERM_BITS[cb.dataset.perm];
    }
  });
  return bits.toString();
}

function applyPermsToUI(permStr) {
  let bits = 0n;
  try {
    bits = BigInt(permStr || '0');
  } catch {
    bits = 0n;
  }
  document.querySelectorAll('#role-perms-grid input[data-perm]').forEach((cb) => {
    const flag = ROLE_PERM_BITS[cb.dataset.perm];
    if (!flag) return;
    // Para bits compostos (ex: SEND_MESSAGES), basta o primeiro bit ou o conjunto
    cb.checked = (bits & flag) !== 0n;
  });
}

function resetRoleForm() {
  document.getElementById('role-edit-id').value = '';
  document.getElementById('role-name').value = '';
  document.getElementById('role-color').value = '#e8be6b';
  document.getElementById('role-hoist').checked = false;
  document.getElementById('role-mentionable').checked = false;
  document.getElementById('role-form-title').textContent = 'Criar Novo Cargo';
  document.getElementById('role-submit-btn').textContent = 'Criar cargo';
  document.getElementById('role-cancel-btn').style.display = 'none';
  document.querySelectorAll('[data-role-preset]').forEach((b) => b.classList.remove('active'));
  document.querySelectorAll('#role-perms-grid input[data-perm]').forEach((cb) => {
    cb.checked = ROLE_PRESETS.member.includes(cb.dataset.perm);
  });
}

async function loadRolesFull() {
  if (!currentGuildId) return;
  try {
    const data = await api(`/api/guilds/${currentGuildId}/roles-full`);
    rolesFullCache = data.roles || [];
    const audit = data.audit || {};

    const totalEl = document.getElementById('audit-roles-total');
    const adminEl = document.getElementById('audit-roles-admin');
    const modEl = document.getElementById('audit-roles-mod');
    const alertEl = document.getElementById('audit-everyone-alert');

    if (totalEl) totalEl.textContent = audit.totalCount ?? rolesFullCache.length;
    if (adminEl) adminEl.textContent = audit.adminCount ?? 0;
    if (modEl) modEl.textContent = audit.modCount ?? 0;
    if (alertEl) alertEl.style.display = audit.everyoneDangerous ? 'block' : 'none';

    renderRolesManager();
  } catch {
    // erro já exibido pelo api()
  }
}

function renderRolesManager() {
  const el = document.getElementById('roles-manager-list');
  if (!el) return;
  if (!rolesFullCache.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhum cargo carregado (conecte um servidor real com o Zelo).</span>';
    return;
  }

  const movableRoles = rolesFullCache.filter((r) => !r.managed && !r.isEveryone);

  el.innerHTML = rolesFullCache
    .map((r) => {
      const tags = [];
      if (r.isAdmin) tags.push('<span class="mini-tag tag-admin">Admin</span>');
      else if (r.isMod) tags.push('<span class="mini-tag tag-mod">Moderação</span>');
      if (r.managed) tags.push('<span class="mini-tag">Bot</span>');
      if (r.hoist) tags.push('<span class="mini-tag">Separado</span>');
      if (r.isEveryone) tags.push('<span class="mini-tag">Padrão</span>');

      const canEdit = !r.managed && !r.isEveryone;
      const moveIdx = canEdit ? movableRoles.findIndex((x) => x.id === r.id) : -1;
      const canUp = moveIdx > 0;
      const canDown = moveIdx >= 0 && moveIdx < movableRoles.length - 1;

      return `
      <div class="role-row${canEdit ? ' is-movable' : ''}" ${canEdit ? `draggable="true" data-role-drag="${r.id}"` : ''}>
        <div class="role-meta">
          ${
            canEdit
              ? `<span class="drag-grip" title="Arraste para alterar a posição" aria-hidden="true">⋮⋮</span>
                 <span class="reorder-btns">
                   <button type="button" class="reorder-btn" data-move-role="${r.id}" data-dir="-1" title="Subir cargo na hierarquia" aria-label="Subir cargo ${escapeHtml(r.name)}"${canUp ? '' : ' disabled'}>↑</button>
                   <button type="button" class="reorder-btn" data-move-role="${r.id}" data-dir="1" title="Descer cargo na hierarquia" aria-label="Descer cargo ${escapeHtml(r.name)}"${canDown ? '' : ' disabled'}>↓</button>
                 </span>`
              : ''
          }
          <span class="role-swatch" style="background:${escapeHtml(r.colorHex)};"></span>
          <div class="role-name-wrap">
            <strong>${escapeHtml(r.name)}</strong>
            <div class="role-tags">${tags.join('')}</div>
          </div>
        </div>
        <div class="row-actions">
          ${
            canEdit
              ? `<button type="button" class="btn btn-line btn-sm" data-edit-role="${r.id}">Editar</button>
                 <button type="button" class="btn btn-ghost btn-sm" data-clone-role="${r.id}">Clonar</button>
                 <button type="button" class="btn btn-danger" data-del-role="${r.id}">Excluir</button>`
              : ''
          }
        </div>
      </div>`;
    })
    .join('');

  async function saveRoleOrder(newMovableIds) {
    const slots = movableRoles
      .map((r) => Number(r.position) || 1)
      .sort((a, b) => b - a);
    const positions = newMovableIds.map((id, i) => ({
      id,
      position: Math.max(1, slots[i] ?? Math.max(1, newMovableIds.length - i)),
    }));
    await api(`/api/guilds/${currentGuildId}/roles-reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ positions }),
    });
    showToast('↕️ Posição dos cargos atualizada no Discord!');
    await loadRolesFull();
  }

  el.querySelectorAll('button[data-move-role]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.moveRole;
      const dir = Number(btn.dataset.dir);
      const ids = movableRoles.map((r) => r.id);
      const idx = ids.indexOf(id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return;
      [ids[idx], ids[nextIdx]] = [ids[nextIdx], ids[idx]];
      await saveRoleOrder(ids);
    });
  });

  let draggedRoleId = null;
  el.querySelectorAll('.role-row[data-role-drag]').forEach((row) => {
    row.addEventListener('dragstart', (e) => {
      draggedRoleId = row.dataset.roleDrag;
      row.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedRoleId);
      }
    });
    row.addEventListener('dragend', () => {
      draggedRoleId = null;
      row.classList.remove('is-dragging');
      el.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
    });
    row.addEventListener('dragover', (e) => {
      if (!draggedRoleId || draggedRoleId === row.dataset.roleDrag) return;
      e.preventDefault();
      row.classList.add('drop-target');
    });
    row.addEventListener('dragleave', () => {
      row.classList.remove('drop-target');
    });
    row.addEventListener('drop', async (e) => {
      e.preventDefault();
      row.classList.remove('drop-target');
      const targetId = row.dataset.roleDrag;
      if (!draggedRoleId || !targetId || draggedRoleId === targetId) return;
      const ids = movableRoles.map((r) => r.id);
      const from = ids.indexOf(draggedRoleId);
      const to = ids.indexOf(targetId);
      if (from < 0 || to < 0) return;
      const [moved] = ids.splice(from, 1);
      ids.splice(to, 0, moved);
      await saveRoleOrder(ids);
    });
  });

  el.querySelectorAll('button[data-edit-role]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const role = rolesFullCache.find((x) => x.id === btn.dataset.editRole);
      if (!role) return;
      document.getElementById('role-edit-id').value = role.id;
      document.getElementById('role-name').value = role.name;
      document.getElementById('role-color').value = role.colorHex || '#e8be6b';
      document.getElementById('role-hoist').checked = Boolean(role.hoist);
      document.getElementById('role-mentionable').checked = Boolean(role.mentionable);
      applyPermsToUI(role.permissions);
      document.getElementById('role-form-title').textContent = `Editando: ${role.name}`;
      document.getElementById('role-submit-btn').textContent = 'Salvar alterações';
      document.getElementById('role-cancel-btn').style.display = 'inline-flex';
      document.getElementById('role-name').focus();
    });
  });

  el.querySelectorAll('button[data-clone-role]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const role = rolesFullCache.find((x) => x.id === btn.dataset.cloneRole);
      if (!role) return;
      await api(`/api/guilds/${currentGuildId}/roles`, {
        method: 'POST',
        body: JSON.stringify({
          name: `${role.name} (Cópia)`,
          color: role.colorHex,
          hoist: role.hoist,
          mentionable: role.mentionable,
          permissions: role.permissions,
        }),
      });
      showToast(`✅ Cargo "${role.name}" clonado!`);
      await loadRolesFull();
    });
  });

  el.querySelectorAll('button[data-del-role]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const role = rolesFullCache.find((x) => x.id === btn.dataset.delRole);
      if (!role) return;
      if (!(await obsConfirm(`Tem certeza que deseja excluir o cargo "${role.name}"?`, { title: 'Excluir cargo', confirmLabel: 'Excluir', danger: true }))) return;
      await api(`/api/guilds/${currentGuildId}/roles/${role.id}`, { method: 'DELETE' });
      showToast(`🗑️ Cargo "${role.name}" excluído.`);
      if (document.getElementById('role-edit-id').value === role.id) resetRoleForm();
      await loadRolesFull();
    });
  });
}

document.querySelectorAll('[data-role-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.rolePreset;
    const list = ROLE_PRESETS[key] || [];
    document.querySelectorAll('[data-role-preset]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('#role-perms-grid input[data-perm]').forEach((cb) => {
      cb.checked = list.includes(cb.dataset.perm);
    });
  });
});

const roleCancelBtn = document.getElementById('role-cancel-btn');
if (roleCancelBtn) roleCancelBtn.addEventListener('click', resetRoleForm);

const roleForm = document.getElementById('role-form');
if (roleForm) {
  roleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const editId = document.getElementById('role-edit-id').value;
    const body = {
      name: document.getElementById('role-name').value.trim(),
      color: document.getElementById('role-color').value,
      hoist: document.getElementById('role-hoist').checked,
      mentionable: document.getElementById('role-mentionable').checked,
      permissions: computeRolePermsFromUI(),
    };

    if (editId) {
      await api(`/api/guilds/${currentGuildId}/roles/${editId}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      showToast('✅ Cargo atualizado no servidor!');
    } else {
      await api(`/api/guilds/${currentGuildId}/roles`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      showToast('✨ Novo cargo criado no servidor!');
    }
    resetRoleForm();
    await loadRolesFull();
  });
}

// ==========================================================================
// ESTRUTURA DE CANAIS & CONTROLE INSTANTÂNEO DE CHAT
// ==========================================================================

async function loadChannelsFull() {
  if (!currentGuildId) return;
  try {
    const data = await api(`/api/guilds/${currentGuildId}/channels-full`);
    channelsFullCache = {
      categories: data.categories || [],
      channels: data.channels || [],
    };
    populateParentCategorySelect();
    renderChannelTree();
  } catch {
    // erro já exibido pelo api()
  }
}

function populateParentCategorySelect() {
  const sel = document.getElementById('new-ch-parent');
  if (!sel) return;
  sel.innerHTML = '<option value="">— Sem categoria —</option>';
  for (const cat of channelsFullCache.categories) {
    const opt = document.createElement('option');
    opt.value = cat.id;
    opt.textContent = `📁 ${cat.name}`;
    sel.appendChild(opt);
  }
}

function renderChannelRow(ch, idx, totalInGroup) {
  const isText = ch.type === 0 || ch.type === 5;
  const prefix = ch.type === 2 ? '🔊' : ch.type === 5 ? '📣' : '#';
  const slowVal = ch.rate_limit_per_user || 0;
  const parentAttr = ch.parent_id ? ch.parent_id : '';

  return `
  <div class="ch-row is-movable" draggable="true" data-ch-drag="${ch.id}" data-ch-parent="${parentAttr}">
    <div class="ch-info ch-info-flex">
      <span class="drag-grip" title="Arraste para reordenar ou mover de categoria" aria-hidden="true">⋮⋮</span>
      <span class="reorder-btns">
        <button type="button" class="reorder-btn" data-move-ch="${ch.id}" data-ch-parent="${parentAttr}" data-dir="-1" title="Subir canal" aria-label="Subir canal ${escapeHtml(ch.name)}"${idx > 0 ? '' : ' disabled'}>↑</button>
        <button type="button" class="reorder-btn" data-move-ch="${ch.id}" data-ch-parent="${parentAttr}" data-dir="1" title="Descer canal" aria-label="Descer canal ${escapeHtml(ch.name)}"${idx < totalInGroup - 1 ? '' : ' disabled'}>↓</button>
      </span>
      <div class="ch-text-wrap">
        <div class="ch-name">
          <span>${prefix} ${escapeHtml(ch.name)}</span>
          ${ch.locked ? '<span class="mini-tag tag-locked">Trancado</span>' : ''}
          ${slowVal > 0 ? `<span class="mini-tag">${slowVal}s lento</span>` : ''}
        </div>
        ${ch.topic ? `<div class="ch-topic">${escapeHtml(ch.topic)}</div>` : ''}
      </div>
    </div>
    <div class="row-actions">
      ${
        isText
          ? `<button type="button" class="btn btn-line btn-sm" data-lock-ch="${ch.id}" data-locked="${ch.locked ? '1' : '0'}">${ch.locked ? '🔓 Destrancar' : '🔒 Trancar'}</button>
             <select class="slowmode-select" aria-label="Modo lento de ${escapeHtml(ch.name)}" data-slow-ch="${ch.id}">
               <option value="0"${slowVal === 0 ? ' selected' : ''}>Lento: Desligado</option>
               <option value="5"${slowVal === 5 ? ' selected' : ''}>5s</option>
               <option value="15"${slowVal === 15 ? ' selected' : ''}>15s</option>
               <option value="30"${slowVal === 30 ? ' selected' : ''}>30s</option>
               <option value="120"${slowVal === 120 ? ' selected' : ''}>2 min</option>
             </select>
             <button type="button" class="btn btn-ghost btn-sm" data-purge-ch="${ch.id}">🧹 Limpar 15</button>`
          : ''
      }
      <button type="button" class="btn btn-ghost btn-sm" data-rename-ch="${ch.id}" data-cur-name="${escapeHtml(ch.name)}">Renomear</button>
      <button type="button" class="btn btn-danger" data-del-ch="${ch.id}" data-cur-name="${escapeHtml(ch.name)}">Excluir</button>
    </div>
  </div>`;
}

function renderChannelTree() {
  const el = document.getElementById('channel-tree');
  if (!el) return;

  const { categories, channels } = channelsFullCache;
  if (!categories.length && !channels.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhum canal carregado (conecte um servidor real com o Zelo).</span>';
    return;
  }

  const parts = [];
  const uncategorized = channels.filter((c) => !c.parent_id);
  parts.push(`
    <div class="cat-group" data-cat-drop="">
      <div class="cat-head" data-cat-drop="">
        <strong>Sem categoria</strong>
        <span style="font-size:0.74rem;color:var(--ink-dim);">Arraste canais aqui para tirar de uma categoria</span>
      </div>
      ${uncategorized.length ? uncategorized.map((c, i) => renderChannelRow(c, i, uncategorized.length)).join('') : '<div class="ch-row ch-empty-hint"><span style="color:var(--ink-dim);font-size:0.8rem;">Nenhum canal fora de categoria</span></div>'}
    </div>
  `);

  categories.forEach((cat, catIdx) => {
    const children = channels.filter((c) => c.parent_id === cat.id);
    parts.push(`
      <div class="cat-group" data-cat-drop="${cat.id}">
        <div class="cat-head" data-cat-drop="${cat.id}">
          <div style="display:flex;align-items:center;gap:10px;">
            <span class="reorder-btns">
              <button type="button" class="reorder-btn" data-move-cat="${cat.id}" data-dir="-1" title="Subir categoria" aria-label="Subir categoria ${escapeHtml(cat.name)}"${catIdx > 0 ? '' : ' disabled'}>↑</button>
              <button type="button" class="reorder-btn" data-move-cat="${cat.id}" data-dir="1" title="Descer categoria" aria-label="Descer categoria ${escapeHtml(cat.name)}"${catIdx < categories.length - 1 ? '' : ' disabled'}>↓</button>
            </span>
            <strong>📁 ${escapeHtml(cat.name)}</strong>
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-ghost btn-sm" data-rename-ch="${cat.id}" data-cur-name="${escapeHtml(cat.name)}">Renomear</button>
            <button type="button" class="btn btn-danger" data-del-ch="${cat.id}" data-cur-name="${escapeHtml(cat.name)}">Excluir</button>
          </div>
        </div>
        ${children.length ? children.map((c, i) => renderChannelRow(c, i, children.length)).join('') : '<div class="ch-row ch-empty-hint"><span style="color:var(--ink-dim);font-size:0.8rem;">Categoria vazia — arraste um canal para cá</span></div>'}
      </div>
    `);
  });

  el.innerHTML = parts.join('');

  async function saveChannelPositions(positions, toastText = '↕️ Ordem dos canais atualizada no Discord!') {
    await api(`/api/guilds/${currentGuildId}/channels-reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ positions }),
    });
    showToast(toastText);
    await loadChannelsFull();
  }

  // Subir / Descer canal dentro da sua categoria
  el.querySelectorAll('button[data-move-ch]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const chId = btn.dataset.moveCh;
      const parentId = btn.dataset.chParent || null;
      const dir = Number(btn.dataset.dir);
      const group = channels.filter((c) => (c.parent_id || null) === parentId);
      const idx = group.findIndex((c) => c.id === chId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= group.length) return;
      const reordered = [...group];
      [reordered[idx], reordered[nextIdx]] = [reordered[nextIdx], reordered[idx]];
      const positions = reordered.map((c, i) => ({ id: c.id, position: i }));
      await saveChannelPositions(positions);
    });
  });

  // Subir / Descer categoria inteira
  el.querySelectorAll('button[data-move-cat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const catId = btn.dataset.moveCat;
      const dir = Number(btn.dataset.dir);
      const idx = categories.findIndex((c) => c.id === catId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= categories.length) return;
      const reordered = [...categories];
      [reordered[idx], reordered[nextIdx]] = [reordered[nextIdx], reordered[idx]];
      const positions = reordered.map((c, i) => ({ id: c.id, position: i }));
      await saveChannelPositions(positions, '↕️ Ordem das categorias atualizada!');
    });
  });

  // Arrastar e soltar canais (reordenar ou trocar de categoria)
  let draggedChId = null;
  el.querySelectorAll('.ch-row[data-ch-drag]').forEach((row) => {
    row.addEventListener('dragstart', (e) => {
      draggedChId = row.dataset.chDrag;
      row.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedChId);
      }
    });
    row.addEventListener('dragend', () => {
      draggedChId = null;
      row.classList.remove('is-dragging');
      el.querySelectorAll('.drop-target').forEach((n) => n.classList.remove('drop-target'));
    });
    row.addEventListener('dragover', (e) => {
      if (!draggedChId || draggedChId === row.dataset.chDrag) return;
      e.preventDefault();
      e.stopPropagation();
      row.classList.add('drop-target');
    });
    row.addEventListener('dragleave', () => {
      row.classList.remove('drop-target');
    });
    row.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      row.classList.remove('drop-target');
      const targetId = row.dataset.chDrag;
      const targetParent = row.dataset.chParent || null;
      if (!draggedChId || !targetId || draggedChId === targetId) return;

      const draggedObj = channels.find((c) => c.id === draggedChId);
      if (!draggedObj) return;

      const destGroup = channels
        .filter((c) => (c.parent_id || null) === targetParent && c.id !== draggedChId);
      const targetIdx = destGroup.findIndex((c) => c.id === targetId);
      if (targetIdx < 0) return;

      destGroup.splice(targetIdx, 0, draggedObj);
      const changedParent = (draggedObj.parent_id || null) !== targetParent;
      const positions = destGroup.map((c, i) => {
        const entry = { id: c.id, position: i };
        if (changedParent && c.id === draggedChId) {
          entry.parent_id = targetParent;
        }
        return entry;
      });
      await saveChannelPositions(positions);
    });
  });

  el.querySelectorAll('.cat-head[data-cat-drop]').forEach((head) => {
    head.addEventListener('dragover', (e) => {
      if (!draggedChId) return;
      e.preventDefault();
      head.closest('.cat-group')?.classList.add('drop-target');
    });
    head.addEventListener('dragleave', () => {
      head.closest('.cat-group')?.classList.remove('drop-target');
    });
    head.addEventListener('drop', async (e) => {
      e.preventDefault();
      head.closest('.cat-group')?.classList.remove('drop-target');
      if (!draggedChId) return;
      const targetParent = head.dataset.catDrop || null;
      const draggedObj = channels.find((c) => c.id === draggedChId);
      if (!draggedObj) return;

      const destGroup = channels.filter(
        (c) => (c.parent_id || null) === targetParent && c.id !== draggedChId
      );
      destGroup.push(draggedObj);
      const changedParent = (draggedObj.parent_id || null) !== targetParent;
      const positions = destGroup.map((c, i) => {
        const entry = { id: c.id, position: i };
        if (changedParent && c.id === draggedChId) {
          entry.parent_id = targetParent;
        }
        return entry;
      });
      await saveChannelPositions(positions, '📁 Canal movido de categoria!');
    });
  });

  el.querySelectorAll('button[data-lock-ch]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const chId = btn.dataset.lockCh;
      const shouldLock = btn.dataset.locked !== '1';
      await api(`/api/guilds/${currentGuildId}/channels/${chId}/lock`, {
        method: 'POST',
        body: JSON.stringify({ lock: shouldLock }),
      });
      showToast(shouldLock ? '🔒 Chat trancado para @everyone!' : '🔓 Chat destrancado!');
      await loadChannelsFull();
    });
  });

  el.querySelectorAll('select[data-slow-ch]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      const chId = sel.dataset.slowCh;
      const slowmode = Number(sel.value);
      await api(`/api/guilds/${currentGuildId}/channels/${chId}`, {
        method: 'PATCH',
        body: JSON.stringify({ slowmode }),
      });
      showToast(slowmode > 0 ? `⏱️ Modo lento definido para ${slowmode}s.` : '⚡ Modo lento desativado.');
      await loadChannelsFull();
    });
  });

  el.querySelectorAll('button[data-purge-ch]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const chId = btn.dataset.purgeCh;
      if (!(await obsConfirm('Apagar as últimas 15 mensagens deste canal?', { title: 'Limpar mensagens', confirmLabel: 'Apagar 15', danger: true }))) return;
      const res = await api(`/api/guilds/${currentGuildId}/channels/${chId}/purge`, {
        method: 'POST',
        body: JSON.stringify({ amount: 15 }),
      });
      showToast(`🧹 ${res.deleted || 0} mensagem(ns) removida(s)!`);
    });
  });

  el.querySelectorAll('button[data-rename-ch]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const chId = btn.dataset.renameCh;
      const curName = btn.dataset.curName || '';
      const nextName = await obsPrompt('Digite o novo nome:', curName, { title: 'Renomear' });
      if (!nextName || nextName.trim() === curName) return;
      await api(`/api/guilds/${currentGuildId}/channels/${chId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: nextName.trim() }),
      });
      showToast('✏️ Nome atualizado!');
      await loadChannelsFull();
    });
  });

  el.querySelectorAll('button[data-del-ch]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const chId = btn.dataset.delCh;
      const curName = btn.dataset.curName || 'este item';
      if (!(await obsConfirm(`Excluir permanentemente "${curName}" do servidor?`, { title: 'Excluir canal', confirmLabel: 'Excluir', danger: true }))) return;
      await api(`/api/guilds/${currentGuildId}/channels/${chId}`, { method: 'DELETE' });
      showToast(`🗑️ "${curName}" excluído.`);
      await loadChannelsFull();
    });
  });
}

const createChannelForm = document.getElementById('create-channel-form');
if (createChannelForm) {
  createChannelForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/guilds/${currentGuildId}/channels`, {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('new-ch-name').value.trim(),
        type: Number(document.getElementById('new-ch-type').value),
        parentId: document.getElementById('new-ch-parent').value || null,
        slowmode: Number(document.getElementById('new-ch-slowmode').value) || 0,
        topic: document.getElementById('new-ch-topic').value.trim(),
      }),
    });
    e.target.reset();
    showToast('✨ Canal/categoria criado no servidor!');
    await loadChannelsFull();
  });
}

document.querySelectorAll('button[data-apply-template]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const key = btn.dataset.applyTemplate;
    if (!(await obsConfirm('Criar esta categoria completa com todos os canais no seu servidor agora?', { title: 'Criar estrutura pronta', confirmLabel: 'Criar agora' }))) return;
    btn.disabled = true;
    try {
      const res = await api(`/api/guilds/${currentGuildId}/structure-template`, {
        method: 'POST',
        body: JSON.stringify({ template: key }),
      });
      showToast(`✨ Estrutura "${res.category}" criada com ${res.created} canais!`);
      await loadChannelsFull();
    } finally {
      btn.disabled = false;
    }
  });
});

const refreshStructureBtn = document.getElementById('refresh-structure-btn');
if (refreshStructureBtn) {
  refreshStructureBtn.addEventListener('click', async () => {
    await loadChannelsFull();
    showToast('🔄 Lista de canais atualizada!');
  });
}

// Central de Defesa: Anti-Fake (idade mínima da conta) e Botão de Pânico
const antiAltSelect = document.getElementById('antialt_days');
if (antiAltSelect) {
  antiAltSelect.addEventListener('change', async () => {
    const days = Number(antiAltSelect.value) || 0;
    const res = await api(`/api/guilds/${currentGuildId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({ antialt_days: days }),
    });
    currentSettingsSnapshot = { ...res.settings };
    showToast(
      days > 0
        ? `🛡️ Anti-Fake ativado: mínimo de ${days} dias de conta.`
        : '⚪ Anti-Fake desativado.'
    );
  });
}

async function runEmergencyLockdown(lock) {
  if (!currentGuildId) return;
  const confirmMsg = lock
    ? '🚨 ATENÇÃO: Trancar TODOS os canais de texto do servidor agora?'
    : '🔓 Destrancar TODOS os canais de texto do servidor agora?';
  if (!(await obsConfirm(confirmMsg, { title: lock ? 'Bloqueio Geral' : 'Destrancar Servidor', confirmLabel: lock ? 'Trancar tudo' : 'Destrancar', danger: lock }))) return;

  const res = await api(`/api/guilds/${currentGuildId}/lockdown`, {
    method: 'POST',
    body: JSON.stringify({ lock }),
  });
  showToast(
    lock
      ? `🔒 Bloqueio geral ativado (${res.affected}/${res.total} chats trancados).`
      : `🔓 Servidor liberado (${res.affected}/${res.total} chats destrancados).`
  );
  await loadChannelsFull();
}

const panicLockBtn = document.getElementById('panic-lock-btn');
const panicUnlockBtn = document.getElementById('panic-unlock-btn');
if (panicLockBtn) panicLockBtn.addEventListener('click', () => runEmergencyLockdown(true));
if (panicUnlockBtn) panicUnlockBtn.addEventListener('click', () => runEmergencyLockdown(false));

// ==========================================================================
// EDITOR DE BOAS-VINDAS, DESPEDIDA & DM (PRÉVIA AO VIVO)
// ==========================================================================

function populateWelcomeEditor(settings) {
  const msgEl = document.getElementById('wel-message');
  const colEl = document.getElementById('wel-color');
  const imgEl = document.getElementById('wel-image');
  const byeMsgEl = document.getElementById('bye-message');
  const dmEnEl = document.getElementById('wel-dm-enabled');
  const dmMsgEl = document.getElementById('wel-dm-message');
  const cardEl = document.getElementById('wel-card-enabled');

  if (msgEl) msgEl.value = settings.welcome_message || '';
  if (colEl) colEl.value = settings.welcome_color || '#e8be6b';
  if (imgEl) imgEl.value = settings.welcome_image || '';
  if (byeMsgEl) byeMsgEl.value = settings.goodbye_message || '';
  if (dmEnEl) dmEnEl.checked = Boolean(settings.welcome_dm_enabled);
  if (dmMsgEl) dmMsgEl.value = settings.welcome_dm_message || '';
  if (cardEl) cardEl.checked = settings.welcome_card_enabled !== 0;
  updateWelcomePreview();
}

function updateWelcomePreview() {
  const msgEl = document.getElementById('wel-message');
  const colEl = document.getElementById('wel-color');
  const imgEl = document.getElementById('wel-image');
  const embedEl = document.getElementById('wel-prev-embed');
  const descEl = document.getElementById('wel-prev-desc');
  const prevImg = document.getElementById('wel-prev-img');
  const titleEl = document.getElementById('wel-prev-title');
  if (!embedEl || !descEl) return;

  const guildMeta = guildsCache.find((g) => g.id === currentGuildId);
  const gName = guildMeta ? guildMeta.name : 'seu servidor';
  const uName = currentUserName || 'você';
  const totalStr = currentMemberCount !== null ? String(currentMemberCount) : '—';
  if (titleEl) titleEl.textContent = `🔭 Bem-vindo(a) à ${gName}!`;

  const raw = (msgEl?.value || '').trim();
  const formatted = (
    raw ||
    `Oba, chegou mais uma estrela na constelação! Salve, @${uName}!\n\nUse /monstro ou /perfil para começar sua jornada.`
  )
    .replace(/\{membro\}/gi, `@${uName}`)
    .replace(/\{usuario\}/gi, uName)
    .replace(/\{servidor\}/gi, gName)
    .replace(/\{total\}/gi, totalStr);

  const footerEl = document.getElementById('wel-prev-footer');
  if (footerEl) {
    footerEl.textContent =
      currentMemberCount !== null
        ? `Observatório do Zelo • ${currentMemberCount.toLocaleString('pt-BR')} membros`
        : 'Observatório do Zelo';
  }

  embedEl.style.borderLeftColor = colEl?.value || '#e8be6b';
  descEl.textContent = formatted;

  const imgUrl = (imgEl?.value || '').trim();
  if (prevImg) {
    if (imgUrl && /^https?:\/\/.+/.test(imgUrl)) {
      prevImg.src = imgUrl;
      prevImg.style.display = 'block';
    } else {
      prevImg.style.display = 'none';
    }
  }
}

['wel-message', 'wel-color', 'wel-image'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', updateWelcomePreview);
});

const welcomeConfigForm = document.getElementById('welcome-config-form');
if (welcomeConfigForm) {
  welcomeConfigForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await api(`/api/guilds/${currentGuildId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({
        welcome_message: document.getElementById('wel-message').value.trim() || null,
        welcome_color: document.getElementById('wel-color').value || '#e8be6b',
        welcome_image: document.getElementById('wel-image').value.trim() || null,
        goodbye_channel_id: document.getElementById('goodbye_channel_id').value || null,
        goodbye_message: document.getElementById('bye-message').value.trim() || null,
        welcome_dm_enabled: document.getElementById('wel-dm-enabled').checked ? 1 : 0,
        welcome_dm_message: document.getElementById('wel-dm-message').value.trim() || null,
        welcome_card_enabled: document.getElementById('wel-card-enabled')?.checked ? 1 : 0,
      }),
    });
    currentSettingsSnapshot = { ...res.settings };
    showToast('✅ Boas-vindas, despedida e DM salvos!');
  });
}

// ==========================================================================
// PAINÉIS INTERATIVOS: AUTO-CARGOS, VERIFICAÇÃO, CHAMADOS & HISTÓRICO
// ==========================================================================

let rolePanelButtons = [];

function renderRolePanelButtons() {
  const el = document.getElementById('rp-buttons-list');
  if (!el) return;
  if (!rolePanelButtons.length) {
    el.innerHTML = '<span style="color:var(--text-dim);font-size:0.84rem;">Nenhum botão adicionado ainda. Adicione até 5 cargos acima.</span>';
    return;
  }
  el.innerHTML = rolePanelButtons
    .map(
      (b, idx) =>
        `<span class="chip">${escapeHtml(b.emoji ? `${b.emoji} ` : '')}${escapeHtml(b.label)} <button type="button" aria-label="Remover botão" data-del-rp-btn="${idx}">×</button></span>`
    )
    .join('');

  el.querySelectorAll('button[data-del-rp-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      rolePanelButtons.splice(Number(btn.dataset.delRpBtn), 1);
      renderRolePanelButtons();
    });
  });
}

const rpAddBtn = document.getElementById('rp-add-btn');
if (rpAddBtn) {
  rpAddBtn.addEventListener('click', () => {
    if (rolePanelButtons.length >= 5) {
      showToast('⚠️ Máximo de 5 botões por painel.');
      return;
    }
    const roleSel = document.getElementById('rp-add-role');
    const roleId = roleSel?.value;
    const labelInput = document.getElementById('rp-add-label');
    const emojiInput = document.getElementById('rp-add-emoji');
    const roleObj = rolesCache.find((r) => r.id === roleId);
    const label = (labelInput?.value || '').trim() || (roleObj ? roleObj.name : '');

    if (!roleId || !label) {
      showToast('⚠️ Selecione um cargo para adicionar o botão.');
      return;
    }

    rolePanelButtons.push({
      roleId,
      label,
      emoji: (emojiInput?.value || '').trim(),
    });
    if (labelInput) labelInput.value = '';
    if (emojiInput) emojiInput.value = '';
    renderRolePanelButtons();
  });
}

const rolePanelForm = document.getElementById('role-panel-form');
if (rolePanelForm) {
  rolePanelForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!rolePanelButtons.length) {
      showToast('⚠️ Adicione pelo menos 1 botão de cargo antes de publicar.');
      return;
    }
    await api(`/api/guilds/${currentGuildId}/role-panel`, {
      method: 'POST',
      body: JSON.stringify({
        channelId: document.getElementById('rp-channel').value,
        title: document.getElementById('rp-title').value.trim(),
        description: document.getElementById('rp-desc').value.trim(),
        color: document.getElementById('rp-color').value,
        roles: rolePanelButtons,
      }),
    });
    e.target.reset();
    document.getElementById('rp-color').value = '#e8be6b';
    rolePanelButtons = [];
    renderRolePanelButtons();
    showToast('✨ Painel de Auto-Cargos publicado no canal!');
  });
}

const verifyPanelForm = document.getElementById('verify-panel-form');
if (verifyPanelForm) {
  verifyPanelForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/guilds/${currentGuildId}/verify-panel`, {
      method: 'POST',
      body: JSON.stringify({
        channelId: document.getElementById('vp-channel').value,
        roleId: document.getElementById('vp-role').value,
        title: document.getElementById('vp-title').value.trim(),
        description: document.getElementById('vp-desc').value.trim(),
      }),
    });
    showToast('✅ Painel de Verificação publicado!');
  });
}

const ticketPanelForm = document.getElementById('ticket-panel-form');
if (ticketPanelForm) {
  ticketPanelForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/guilds/${currentGuildId}/ticket-panel`, {
      method: 'POST',
      body: JSON.stringify({
        channelId: document.getElementById('tp-channel').value,
        title: document.getElementById('tp-title').value.trim(),
        description: document.getElementById('tp-desc').value.trim(),
      }),
    });
    showToast('📩 Painel de Chamados publicado!');
  });
}

async function loadTicketsHistory() {
  const el = document.getElementById('tickets-history-list');
  if (!el || !currentGuildId) return;
  try {
    const data = await api(`/api/guilds/${currentGuildId}/tickets`);
    const list = data.tickets || [];
    if (!list.length) {
      el.innerHTML = '<span style="color:var(--text-dim);font-size:0.88rem;">Nenhum chamado registrado neste servidor ainda.</span>';
      return;
    }
    el.innerHTML = list
      .map((t) => {
        const isOpen = t.status === 'OPEN';
        const badge = isOpen
          ? '<span class="mini-tag tag-mod">Aberto</span>'
          : '<span class="mini-tag">Fechado</span>';
        const dateStr = t.created_at
          ? new Date(t.created_at * 1000).toLocaleString('pt-BR')
          : '—';
        return `
        <div class="list-row">
          <div>
            <strong>Chamado #${t.id}</strong> ${badge}
            <div style="color:var(--text-dim);font-size:0.82rem;">Autor: <strong>${escapeHtml(t.userName || t.user_id)}</strong>${t.claimedByName ? ` • Assumido por ${escapeHtml(t.claimedByName)}` : ''} • ${escapeHtml(dateStr)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            ${isOpen ? `<button type="button" class="btn btn-ghost btn-sm" data-view-ticket="${escapeHtml(t.channel_id)}" data-ticket-id="${t.id}">👁️ Ver</button><button type="button" class="btn btn-danger btn-sm" data-close-ticket="${escapeHtml(t.channel_id)}" data-ticket-id="${t.id}">🔒 Fechar</button>` : `<code style="font-size:0.78rem;">#${escapeHtml(t.channel_id)}</code>`}
          </div>
        </div>`;
      })
      .join('');
    window.dispatchEvent(new CustomEvent('zelo:tickets-rendered'));
  } catch {
    // erro já exibido pelo api()
  }
}

const giveawayForm = document.getElementById('giveaway-form');
if (giveawayForm) {
  giveawayForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/guilds/${currentGuildId}/giveaways`, {
      method: 'POST',
      body: JSON.stringify({
        channelId: document.getElementById('gw-channel').value,
        prize: document.getElementById('gw-prize').value.trim(),
        minutes: Number(document.getElementById('gw-minutes').value) || 60,
        winnersCount: Number(document.getElementById('gw-winners').value) || 1,
      }),
    });
    e.target.reset();
    showToast('🎉 Sorteio criado e publicado no canal!');
    await loadGiveaways();
  });
}

async function loadGiveaways() {
  const el = document.getElementById('giveaways-list');
  if (!el || !currentGuildId) return;
  try {
    const data = await api(`/api/guilds/${currentGuildId}/giveaways`);
    const list = data.giveaways || [];
    if (!list.length) {
      el.innerHTML = '<span style="color:var(--text-dim);font-size:0.86rem;">Nenhum sorteio criado ainda.</span>';
      return;
    }
    el.innerHTML = list
      .map((g) => {
        const badge = g.ended
          ? '<span class="mini-tag">Encerrado</span>'
          : '<span class="mini-tag tag-mod">Ativo</span>';
        return `
        <div class="list-row">
          <div>
            <strong>#${g.id} • ${escapeHtml(g.prize)}</strong> ${badge}
            <div style="color:var(--text-dim);font-size:0.82rem;">${g.entriesCount} participante(s) • ${g.winners_count} ganhador(es)</div>
          </div>
          <button type="button" class="btn btn-line btn-sm" data-reroll-gw="${g.id}">🎲 Novo sorteio</button>
        </div>`;
      })
      .join('');

    el.querySelectorAll('button[data-reroll-gw]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await obsConfirm('Sortear um novo ganhador entre os participantes?', { title: 'Sortear novamente', confirmLabel: 'Sortear' }))) return;
        const res = await api(`/api/guilds/${currentGuildId}/giveaways/${btn.dataset.rerollGw}/reroll`, {
          method: 'POST',
        });
        showToast(`🎉 Novo ganhador sorteado (<@${res.winnerId}>) e anunciado no canal!`);
        await loadGiveaways();
      });
    });
  } catch {
    // erro já exibido pelo api()
  }
}

// ==========================================================================
// RESTAURAR BACKUP .JSON + GESTÃO DE MEMBROS E BANIDOS
// ==========================================================================

const restoreBackupBtn = document.getElementById('restore-backup-btn');
const restoreBackupInput = document.getElementById('restore-backup-input');
if (restoreBackupBtn && restoreBackupInput) {
  restoreBackupBtn.addEventListener('click', () => restoreBackupInput.click());
  restoreBackupInput.addEventListener('change', async () => {
    const file = restoreBackupInput.files?.[0];
    if (!file || !currentGuildId) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!(await obsConfirm('Restaurar configurações, filtros, respostas e cargos por nível deste backup?', { title: 'Restaurar backup', confirmLabel: 'Restaurar' }))) {
        restoreBackupInput.value = '';
        return;
      }
      await api(`/api/guilds/${currentGuildId}/backup/restore`, {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      showToast('✅ Cópia de segurança restaurada com sucesso!');
      await loadGuild(currentGuildId);
    } catch {
      showToast('❌ Arquivo JSON inválido.');
    } finally {
      restoreBackupInput.value = '';
    }
  });
}

async function loadMembers(query = '') {
  const el = document.getElementById('members-list');
  if (!el || !currentGuildId) return;
  try {
    const url = query
      ? `/api/guilds/${currentGuildId}/members?q=${encodeURIComponent(query)}`
      : `/api/guilds/${currentGuildId}/members`;
    const data = await api(url);
    const list = data.members || [];
    if (!list.length) {
      el.innerHTML = '<span style="color:var(--text-dim);font-size:0.86rem;">Nenhum membro encontrado.</span>';
      return;
    }

    el.innerHTML = list
      .map((m) => {
        const isMuted = m.timedOutUntil && new Date(m.timedOutUntil).getTime() > Date.now();
        return `
        <div class="role-row">
          <div class="role-meta">
            <img src="${escapeHtml(m.avatar)}" alt="" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid var(--line-strong);" />
            <div class="role-name-wrap">
              <strong>${escapeHtml(m.username)} ${m.bot ? '<span class="mini-tag">Bot</span>' : ''} ${isMuted ? '<span class="mini-tag tag-locked">Silenciado</span>' : ''}</strong>
              <div style="color:var(--text-dim);font-size:0.78rem;">@${escapeHtml(m.tag)} • <code>${escapeHtml(m.id)}</code></div>
            </div>
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-line btn-sm" data-mem-act="add_role" data-uid="${m.id}">+ Cargo</button>
            <button type="button" class="btn btn-ghost btn-sm" data-mem-act="remove_role" data-uid="${m.id}">- Cargo</button>
            <button type="button" class="btn btn-line btn-sm" data-mem-act="${isMuted ? 'untimeout' : 'timeout'}" data-uid="${m.id}">${isMuted ? 'Dessilenciar' : 'Silenciar 10m'}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-mem-act="kick" data-uid="${m.id}">Expulsar</button>
            <button type="button" class="btn btn-danger" data-mem-act="ban" data-uid="${m.id}">Banir</button>
          </div>
        </div>`;
      })
      .join('');

    el.querySelectorAll('button[data-mem-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.memAct;
        const uid = btn.dataset.uid;
        const payload = { action: act };

        if (act === 'add_role' || act === 'remove_role') {
          const roleId = document.getElementById('member-quick-role')?.value;
          if (!roleId) {
            showToast('⚠️ Escolha um cargo no seletor ao lado da busca primeiro.');
            return;
          }
          payload.roleId = roleId;
        } else if (act === 'timeout') {
          payload.minutes = 10;
        } else if (act === 'kick' || act === 'ban') {
          const label = act === 'ban' ? 'BANIR' : 'EXPULSAR';
          if (!(await obsConfirm(`Tem certeza que deseja ${label} o usuário ${uid}?`, { title: `${label} membro`, confirmLabel: label, danger: true }))) return;
        }

        await api(`/api/guilds/${currentGuildId}/members/${uid}/action`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('✅ Ação aplicada no servidor!');
        await Promise.all([
          loadMembers(document.getElementById('member-search-input')?.value.trim() || ''),
          loadBans(),
        ]);
      });
    });
  } catch {
    // erro já exibido pelo api()
  }
}

const memberSearchForm = document.getElementById('member-search-form');
if (memberSearchForm) {
  memberSearchForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = document.getElementById('member-search-input')?.value.trim() || '';
    await loadMembers(q);
  });
}

async function loadBans() {
  const el = document.getElementById('bans-list');
  if (!el || !currentGuildId) return;
  try {
    const data = await api(`/api/guilds/${currentGuildId}/bans`);
    const list = data.bans || [];
    if (!list.length) {
      el.innerHTML = '<span style="color:var(--text-dim);font-size:0.86rem;">Nenhum usuário banido neste servidor.</span>';
      return;
    }
    el.innerHTML = list
      .map(
        (b) => `
      <div class="list-row">
        <div class="role-meta">
          <img src="${escapeHtml(b.avatar)}" alt="" style="width:34px;height:34px;border-radius:50%;object-fit:cover;border:1px solid var(--line-strong);" />
          <div>
            <strong>${escapeHtml(b.username)}</strong> • <code>${escapeHtml(b.id)}</code>
            <div style="color:var(--text-dim);font-size:0.8rem;">Motivo: ${escapeHtml(b.reason)}</div>
          </div>
        </div>
        <button type="button" class="btn btn-emerald btn-sm" data-unban-uid="${b.id}">Desbanir</button>
      </div>`
      )
      .join('');

    el.querySelectorAll('button[data-unban-uid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = btn.dataset.unbanUid;
        if (!(await obsConfirm(`Desbanir o usuário ${uid} agora?`, { title: 'Desbanir usuário', confirmLabel: 'Desbanir' }))) return;
        await api(`/api/guilds/${currentGuildId}/bans/${uid}`, { method: 'DELETE' });
        showToast('🔓 Usuário desbanido!');
        await loadBans();
      });
    });
  } catch {
    // erro já exibido pelo api()
  }
}

const pollForm = document.getElementById('poll-form');
if (pollForm) {
  pollForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const options = [1, 2, 3, 4, 5]
      .map((n) => (document.getElementById(`poll-opt-${n}`)?.value || '').trim())
      .filter(Boolean);
    await api(`/api/guilds/${currentGuildId}/poll`, {
      method: 'POST',
      body: JSON.stringify({
        channelId: document.getElementById('poll-channel').value,
        question: document.getElementById('poll-question').value.trim(),
        options,
      }),
    });
    e.target.reset();
    showToast('📊 Enquete interativa com botões publicada!');
  });
}

const econAdjustForm = document.getElementById('econ-adjust-form');
if (econAdjustForm) {
  econAdjustForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await api(`/api/guilds/${currentGuildId}/economy/adjust`, {
      method: 'POST',
      body: JSON.stringify({
        userId: document.getElementById('econ-user-id').value.trim(),
        amount: Number(document.getElementById('econ-amount').value),
      }),
    });
    e.target.reset();
    showToast(`💰 Saldo atualizado! Carteira atual: ${res.wallet.toLocaleString('pt-BR')} moedas.`);
  });
}

// ==========================================================================
// WHITELIST (AUTOMOD / XP), ESCALONAMENTO DE AVISOS & ALERTAS YOUTUBE
// ==========================================================================

function parseJsonIds(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function renderWhitelists(settings) {
  const configs = [
    { field: 'automod_ignored_channels', listId: 'wl-am-ch-list', kind: 'channel' },
    { field: 'automod_ignored_roles', listId: 'wl-am-role-list', kind: 'role' },
    { field: 'xp_ignored_channels', listId: 'wl-xp-ch-list', kind: 'channel' },
  ];

  for (const cfg of configs) {
    const el = document.getElementById(cfg.listId);
    if (!el) continue;
    const ids = parseJsonIds(settings[cfg.field]);
    if (!ids.length) {
      el.innerHTML = '<span style="color:var(--text-dim);font-size:0.78rem;">Nenhum item ignorado.</span>';
      continue;
    }
    el.innerHTML = ids
      .map((id) => {
        const obj =
          cfg.kind === 'channel'
            ? channelsCache.find((c) => c.id === id)
            : rolesCache.find((r) => r.id === id);
        const label = obj ? `${cfg.kind === 'channel' ? '#' : '@'}${obj.name}` : id;
        return `<span class="chip">${escapeHtml(label)} <button type="button" data-wl-del="${cfg.field}" data-wl-id="${id}">×</button></span>`;
      })
      .join('');

    el.querySelectorAll('button[data-wl-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const field = btn.dataset.wlDel;
        const removeId = btn.dataset.wlId;
        const next = parseJsonIds(currentSettingsSnapshot[field]).filter((x) => x !== removeId);
        const res = await api(`/api/guilds/${currentGuildId}/settings`, {
          method: 'PATCH',
          body: JSON.stringify({ [field]: next }),
        });
        currentSettingsSnapshot = { ...res.settings };
        renderWhitelists(res.settings);
        showToast('✅ Removido da whitelist.');
      });
    });
  }
}

[
  { btnId: 'wl-am-ch-add', selId: 'wl-am-ch', field: 'automod_ignored_channels' },
  { btnId: 'wl-am-role-add', selId: 'wl-am-role', field: 'automod_ignored_roles' },
  { btnId: 'wl-xp-ch-add', selId: 'wl-xp-ch', field: 'xp_ignored_channels' },
].forEach(({ btnId, selId, field }) => {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    const val = document.getElementById(selId)?.value;
    if (!val) return;
    const current = parseJsonIds(currentSettingsSnapshot[field]);
    if (current.includes(val)) return;
    const res = await api(`/api/guilds/${currentGuildId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: [...current, val] }),
    });
    currentSettingsSnapshot = { ...res.settings };
    renderWhitelists(res.settings);
    showToast('✅ Adicionado à whitelist!');
  });
});

async function loadWarnRules() {
  const el = document.getElementById('warn-rules-list');
  if (!el || !currentGuildId) return;
  try {
    const data = await api(`/api/guilds/${currentGuildId}/warn-rules`);
    const list = data.rules || [];
    if (!list.length) {
      el.innerHTML = '<span style="color:var(--text-dim);font-size:0.84rem;">Nenhuma regra personalizada (padrão ativo: 3 avisos = 30 min de timeout).</span>';
      return;
    }
    const labels = { TIMEOUT: 'Silenciar temporariamente', KICK: 'Expulsar', BAN: 'Banir' };
    el.innerHTML = list
      .map(
        (r) => `
      <div class="list-row">
        <div>
          <strong>${r.warn_count} aviso(s)</strong> → ${labels[r.action] || r.action}${r.action === 'TIMEOUT' ? ` (${r.duration_minutes} min)` : ''}
        </div>
        <button type="button" class="btn btn-danger" data-del-wr="${r.warn_count}">Remover</button>
      </div>`
      )
      .join('');

    el.querySelectorAll('button[data-del-wr]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api(`/api/guilds/${currentGuildId}/warn-rules/${btn.dataset.delWr}`, { method: 'DELETE' });
        showToast('✅ Regra removida.');
        await loadWarnRules();
      });
    });
  } catch {
    // erro já exibido
  }
}

const warnRuleForm = document.getElementById('warn-rule-form');
if (warnRuleForm) {
  warnRuleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/guilds/${currentGuildId}/warn-rules`, {
      method: 'POST',
      body: JSON.stringify({
        warnCount: Number(document.getElementById('wr-count').value),
        action: document.getElementById('wr-action').value,
        durationMinutes: Number(document.getElementById('wr-duration').value) || 60,
      }),
    });
    e.target.reset();
    showToast('⚖️ Regra de escalonamento salva!');
    await loadWarnRules();
  });
}

async function loadSocialAlerts() {
  const el = document.getElementById('social-alerts-list');
  if (!el || !currentGuildId) return;
  try {
    const data = await api(`/api/guilds/${currentGuildId}/social-alerts`);
    const list = data.alerts || [];
    if (!list.length) {
      el.innerHTML = '<span style="color:var(--text-dim);font-size:0.84rem;">Nenhum canal do YouTube monitorado ainda.</span>';
      return;
    }
    el.innerHTML = list
      .map(
        (a) => `
      <div class="list-row">
        <div>
          <strong>📺 ${escapeHtml(a.label)}</strong> — <code>${escapeHtml(a.source_id)}</code>
          <div style="color:var(--text-dim);font-size:0.8rem;">Destino: #${escapeHtml(a.channel_id)}</div>
        </div>
        <button type="button" class="btn btn-danger" data-del-sa="${a.id}">Remover</button>
      </div>`
      )
      .join('');

    el.querySelectorAll('button[data-del-sa]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await api(`/api/guilds/${currentGuildId}/social-alerts/${btn.dataset.delSa}`, { method: 'DELETE' });
        showToast('✅ Alerta do YouTube removido.');
        await loadSocialAlerts();
      });
    });
  } catch {
    // erro já exibido
  }
}

const socialAlertForm = document.getElementById('social-alert-form');
if (socialAlertForm) {
  socialAlertForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/guilds/${currentGuildId}/social-alerts`, {
      method: 'POST',
      body: JSON.stringify({
        label: document.getElementById('sa-label').value.trim(),
        sourceId: document.getElementById('sa-source').value.trim(),
        channelId: document.getElementById('sa-channel').value,
        customMessage: document.getElementById('sa-msg').value.trim(),
      }),
    });
    e.target.reset();
    showToast('📺 Alerta do YouTube ativado! O Zelo checa a cada 5 min.');
    await loadSocialAlerts();
  });
}

const lgpdExportBtn = document.getElementById('lgpd-export-btn');
if (lgpdExportBtn) {
  lgpdExportBtn.addEventListener('click', () => {
    if (!currentGuildId) return;
    window.location.href = `/api/guilds/${currentGuildId}/backup`;
    showToast('📦 Exportando dados do servidor (.json)...');
  });
}

const eraseGuildDataBtn = document.getElementById('erase-guild-data-btn');
if (eraseGuildDataBtn) {
  eraseGuildDataBtn.addEventListener('click', async () => {
    if (!currentGuildId) return;
    if (!(await obsConfirm('ATENÇÃO (LGPD): Deseja apagar todas as configurações, filtros, respostas, regras e alertas salvos deste servidor?', { title: 'Apagar dados do servidor', confirmLabel: 'Continuar', danger: true }))) {
      return;
    }
    const typed = await obsPrompt('Para confirmar a exclusão definitiva, digite APAGAR:', '', { title: 'Confirmação final (LGPD)', confirmLabel: 'Apagar tudo' });
    if (typed !== 'APAGAR') {
      showToast('Exclusão cancelada.');
      return;
    }
    await api(`/api/guilds/${currentGuildId}/data`, { method: 'DELETE' });
    showToast('🧹 Todos os dados de configuração do servidor foram excluídos!');
    await loadGuild(currentGuildId);
  });
}

const appPanelForm = document.getElementById('application-panel-form');
if (appPanelForm) {
  appPanelForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await api(`/api/guilds/${currentGuildId}/application-panel`, {
      method: 'POST',
      body: JSON.stringify({
        channelId: document.getElementById('app-channel').value,
        reviewChannelId: document.getElementById('app-review-channel').value,
        roleId: document.getElementById('app-role').value || null,
        title: document.getElementById('app-title').value.trim(),
        description: document.getElementById('app-desc').value.trim(),
      }),
    });
    showToast('📝 Painel de candidatura publicado no servidor!');
  });
}

const communityAutoForm = document.getElementById('community-auto-form');
if (communityAutoForm) {
  communityAutoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await api(`/api/guilds/${currentGuildId}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({
        boost_channel_id: document.getElementById('boost_channel_id').value || null,
        boost_reward_coins: Number(document.getElementById('boost_reward_coins').value) || 0,
        boost_message: document.getElementById('boost_message').value.trim() || null,
        counting_channel_id: document.getElementById('counting_channel_id').value || null,
        autothread_channel_id: document.getElementById('autothread_channel_id').value || null,
      }),
    });
    currentSettingsSnapshot = { ...res.settings };
    showToast('✅ Automações da comunidade salvas!');
  });
}

window.zeloDash = {
  getGuildId: () => currentGuildId,
  getRoles: () => rolesCache,
  getChannels: () => channelsCache,
  switchTab,
  api,
  showToast,
  obsConfirm,
  obsPrompt,
  escapeHtml,
  loadTicketsHistory,
};

renderRolePanelButtons();
init();
