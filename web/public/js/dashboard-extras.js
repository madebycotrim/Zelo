/* Módulos avançados do Painel Web:
 * - Paleta de Comandos Rápidos (Ctrl+K) em <dialog closedby="any">
 * - Visualizador e Encerramento de Chamados (Tickets)
 * - Construtor de Campos Extras (Embed Fields) em Anúncios
 * - Aba Servidor: Perfil Discord, Emojis, Sugestões, Aniversários, Starboard, Contagem e Auditoria Web
 */
(() => {
  const getDash = () => window.zeloDash;

  // Fallback light-dismiss para navegadores sem suporte nativo a <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }

  // =========================================================================
  // 1. PALETA DE COMANDOS RÁPIDOS (CTRL+K / ⌘K)
  // =========================================================================

  const paletteDialog = document.getElementById('cmd-palette');
  const paletteInput = document.getElementById('cmd-palette-input');
  const paletteList = document.getElementById('cmd-palette-list');

  function getPaletteEntries() {
    const d = getDash();
    const gid = d?.getGuildId?.();
    const tabs = [...document.querySelectorAll('.dc-chan-btn[data-tab]')].map((btn) => ({
      label: btn.dataset.title || btn.textContent.trim(),
      hint: 'Aba do Painel',
      keywords: `${btn.dataset.tab} ${btn.dataset.title || ''} ${btn.dataset.desc || ''}`.toLowerCase(),
      run: () => d?.switchTab?.(btn.dataset.tab),
    }));

    const quick = [
      {
        label: '🥚 Abrir Minha Cabine Estelar',
        hint: '/cabine',
        keywords: 'cabine pet monstro mascote portal membro',
        run: () => { window.location.href = '/cabine'; },
      },
      {
        label: '🏆 Abrir Ranking Público do Servidor',
        hint: 'Nova aba',
        keywords: 'ranking leaderboard publico xp moedas',
        run: () => { if (gid) window.open(`/ranking/${gid}`, '_blank', 'noopener'); },
      },
      {
        label: '📡 Abrir Página de Status ao Vivo',
        hint: '/status',
        keywords: 'status saude latencia uptime',
        run: () => { window.open('/status', '_blank', 'noopener'); },
      },
      {
        label: '⬇️ Exportar Backup Completo (.json)',
        hint: 'Download',
        keywords: 'backup exportar json salvar',
        run: () => { if (gid) window.location.href = `/api/guilds/${gid}/backup`; },
      },
      {
        label: '✨ Sincronizar 12 Emojis Oficiais do Zelo',
        hint: 'Ação rápida',
        keywords: 'emoji sincronizar zelo icones',
        run: () => {
          d?.switchTab?.('community');
          document.getElementById('sync-zelo-emojis-btn')?.click();
        },
      },
    ];
    return [...tabs, ...quick];
  }

  function renderPalette(query = '') {
    if (!paletteList) return;
    const d = getDash();
    const esc = d?.escapeHtml || ((s) => String(s));
    const q = query.trim().toLowerCase();
    const matches = getPaletteEntries().filter((e) => !q || e.label.toLowerCase().includes(q) || e.keywords.includes(q));

    if (!matches.length) {
      paletteList.innerHTML = '<div style="padding:14px;color:var(--text-dim);font-size:.86rem;">Nenhum resultado encontrado.</div>';
      return;
    }

    paletteList.innerHTML = matches
      .map(
        (m, idx) => `
      <button type="button" class="cmd-palette-item" data-pal-idx="${idx}" role="option">
        <span>${esc(m.label)}</span>
        <span style="font-size:.76rem;opacity:.65;">${esc(m.hint)}</span>
      </button>`
      )
      .join('');

    paletteList.querySelectorAll('[data-pal-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = matches[Number(btn.dataset.palIdx)];
        paletteDialog?.close();
        item?.run?.();
      });
    });
  }

  function openPalette() {
    if (!paletteDialog) return;
    if (paletteDialog.open) {
      paletteDialog.close();
      return;
    }
    if (paletteInput) paletteInput.value = '';
    renderPalette('');
    paletteDialog.showModal();
    paletteInput?.focus();
  }

  document.getElementById('cmd-palette-btn')?.addEventListener('click', openPalette);
  paletteInput?.addEventListener('input', () => renderPalette(paletteInput.value));

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openPalette();
    }
  });

  // =========================================================================
  // 2. CAMPOS EXTRAS (FIELDS) NO CONSTRUTOR DE ANÚNCIOS
  // =========================================================================

  document.getElementById('ann-add-field-btn')?.addEventListener('click', () => {
    const container = document.getElementById('ann-fields-container');
    if (!container || container.children.length >= 10) return;
    const row = document.createElement('div');
    row.className = 'ann-field-row';
    row.innerHTML = `
      <input type="text" data-af="name" maxlength="256" placeholder="Título do campo" />
      <input type="text" data-af="value" maxlength="1024" placeholder="Valor do campo" />
      <label style="font-size:.76rem;display:flex;align-items:center;gap:4px;white-space:nowrap;">
        <input type="checkbox" data-af="inline" /> Lado a lado
      </label>
      <button type="button" class="btn btn-danger btn-sm">×</button>
    `;
    row.querySelector('button').addEventListener('click', () => row.remove());
    container.appendChild(row);
  });

  function populateAnnounceMentions(roles) {
    const sel = document.getElementById('ann-mention');
    if (!sel) return;
    const d = getDash();
    const esc = d?.escapeHtml || ((s) => String(s));
    sel.innerHTML =
      '<option value="">Sem menção</option><option value="everyone">@everyone</option>' +
      (roles || []).map((r) => `<option value="${esc(r.id)}">@${esc(r.name)}</option>`).join('');
  }

  // =========================================================================
  // 3. CHAMADOS INTERATIVOS (VER CONVERSA + FECHAR)
  // =========================================================================

  const ticketModal = document.getElementById('ticket-modal');
  const ticketModalTitle = document.getElementById('ticket-modal-title');
  const ticketModalBody = document.getElementById('ticket-modal-body');

  function bindTicketActions() {
    const d = getDash();
    if (!d) return;
    document.querySelectorAll('[data-view-ticket]').forEach((btn) => {
      if (btn._bound) return;
      btn._bound = true;
      btn.addEventListener('click', async () => {
        const chId = btn.dataset.viewTicket;
        const tId = btn.dataset.ticketId;
        const gid = d.getGuildId();
        if (!gid) return;
        ticketModalTitle.textContent = `Chamado #${tId} — Conversa ao vivo`;
        ticketModalBody.innerHTML = '<span style="color:var(--text-dim);">Carregando mensagens...</span>';
        ticketModal.showModal();
        try {
          const data = await d.api(`/api/guilds/${gid}/tickets/${chId}/messages`);
          const msgs = data.messages || [];
          if (!msgs.length) {
            ticketModalBody.innerHTML = `<span style="color:var(--text-dim);">${d.escapeHtml(data.warning || 'Nenhuma mensagem encontrada neste chamado.')}</span>`;
            return;
          }
          ticketModalBody.innerHTML = msgs
            .map(
              (m) => `
            <div class="ticket-msg-row">
              <img src="${d.escapeHtml(m.avatar)}" alt="" />
              <div>
                <strong>${d.escapeHtml(m.author)}</strong>
                <span style="font-size:.75rem;opacity:.6;margin-left:6px;">${new Date(m.timestamp).toLocaleString('pt-BR')}</span>
                <div style="margin-top:3px;font-size:.88rem;white-space:pre-wrap;">${d.escapeHtml(m.content)}</div>
              </div>
            </div>`
            )
            .join('');
        } catch (err) {
          ticketModalBody.innerHTML = `<span style="color:#ff7b7b;">${d.escapeHtml(err.message)}</span>`;
        }
      });
    });

    document.querySelectorAll('[data-close-ticket]').forEach((btn) => {
      if (btn._bound) return;
      btn._bound = true;
      btn.addEventListener('click', async () => {
        const chId = btn.dataset.closeTicket;
        const tId = btn.dataset.ticketId;
        const gid = d.getGuildId();
        if (!gid) return;
        const ok = await d.obsConfirm(`Encerrar e excluir o canal do Chamado #${tId}?`, {
          title: 'Fechar Chamado',
          confirmLabel: 'Encerrar Chamado',
          danger: true,
        });
        if (!ok) return;
        await d.api(`/api/guilds/${gid}/tickets/${chId}/close`, { method: 'POST' });
        d.showToast(`🔒 Chamado #${tId} encerrado!`);
        await d.loadTicketsHistory();
      });
    });
  }

  window.addEventListener('zelo:tickets-rendered', bindTicketActions);

  // =========================================================================
  // 4. ABA SERVIDOR: PERFIL DISCORD, SUGESTÕES, EMOJIS & PULSO DA COMUNIDADE
  // =========================================================================

  async function loadGuildProfile() {
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    try {
      const rankLink = document.getElementById('public-ranking-link');
      if (rankLink) rankLink.href = `/ranking/${gid}`;

      const afkSel = document.getElementById('gp-afk');
      if (afkSel) {
        const voiceChans = (d.getChannels() || []).filter((c) => c.type === 2);
        afkSel.innerHTML =
          '<option value="">Nenhum canal AFK</option>' +
          voiceChans.map((c) => `<option value="${d.escapeHtml(c.id)}">🔊 ${d.escapeHtml(c.name)}</option>`).join('');
      }

      const data = await d.api(`/api/guilds/${gid}/profile`);
      const p = data.profile;
      if (!p) return;
      document.getElementById('gp-name').value = p.name || '';
      document.getElementById('gp-desc').value = p.description || '';
      document.getElementById('gp-verify').value = String(p.verification_level ?? 0);
      document.getElementById('gp-filter').value = String(p.explicit_content_filter ?? 0);
      document.getElementById('gp-notif').value = String(p.default_message_notifications ?? 0);
      document.getElementById('gp-locale').value = p.preferred_locale || 'pt-BR';
      if (afkSel) afkSel.value = p.afk_channel_id || '';
    } catch {
      // erro já reportado
    }
  }

  document.getElementById('guild-profile-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    await d.api(`/api/guilds/${gid}/profile`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: document.getElementById('gp-name').value.trim(),
        description: document.getElementById('gp-desc').value.trim(),
        verification_level: Number(document.getElementById('gp-verify').value),
        explicit_content_filter: Number(document.getElementById('gp-filter').value),
        default_message_notifications: Number(document.getElementById('gp-notif').value),
        preferred_locale: document.getElementById('gp-locale').value,
        afk_channel_id: document.getElementById('gp-afk').value || null,
      }),
    });
    d.showToast('✅ Perfil do servidor atualizado no Discord!');
    await loadCommunityExtras();
  });

  async function loadSuggestions() {
    const d = getDash();
    const gid = d?.getGuildId?.();
    const el = document.getElementById('suggestions-manager-list');
    if (!gid || !el) return;
    try {
      const data = await d.api(`/api/guilds/${gid}/suggestions`);
      const list = data.suggestions || [];
      if (!list.length) {
        el.innerHTML = '<span style="color:var(--text-dim);font-size:.86rem;">Nenhuma sugestão enviada ainda via /sugerir.</span>';
        return;
      }
      const badgeMap = {
        PENDING: '<span class="mini-tag tag-mod">Pendente</span>',
        ACCEPTED: '<span class="mini-tag" style="color:#38d9a9;">Aprovada</span>',
        REJECTED: '<span class="mini-tag" style="color:#ff7b7b;">Recusada</span>',
      };
      el.innerHTML = list
        .map(
          (s) => `
        <div class="list-row">
          <div>
            <strong>${d.escapeHtml(s.author.username)}</strong> ${badgeMap[s.status] || ''}
            <span style="font-size:.82rem;margin-left:8px;">👍 ${s.upvotes} • 👎 ${s.downvotes}</span>
            <div style="margin-top:4px;font-size:.88rem;color:var(--ink-mist);">${d.escapeHtml(s.content)}</div>
          </div>
          <div style="display:flex;gap:6px;flex:none;">
            <button type="button" class="btn btn-emerald btn-sm" data-sugg-act="ACCEPTED" data-sugg-id="${d.escapeHtml(s.message_id)}">✅ Aprovar</button>
            <button type="button" class="btn btn-danger btn-sm" data-sugg-act="REJECTED" data-sugg-id="${d.escapeHtml(s.message_id)}">❌ Recusar</button>
          </div>
        </div>`
        )
        .join('');

      el.querySelectorAll('[data-sugg-act]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const status = btn.dataset.suggAct;
          const msgId = btn.dataset.suggId;
          const note = await d.obsPrompt(
            'Deseja adicionar uma nota da equipe (opcional)?',
            '',
            { title: status === 'ACCEPTED' ? 'Aprovar Sugestão' : 'Recusar Sugestão', confirmLabel: 'Confirmar decisão' }
          );
          if (note === null) return;
          await d.api(`/api/guilds/${gid}/suggestions/${msgId}/decision`, {
            method: 'POST',
            body: JSON.stringify({ status, note }),
          });
          d.showToast(status === 'ACCEPTED' ? '✅ Sugestão aprovada no Discord!' : '❌ Sugestão recusada no Discord.');
          await loadSuggestions();
          await loadCommunityExtras();
        });
      });
    } catch {
      // erro já exibido
    }
  }

  async function loadEmojis() {
    const d = getDash();
    const gid = d?.getGuildId?.();
    const el = document.getElementById('emojis-manager-grid');
    if (!gid || !el) return;
    try {
      const data = await d.api(`/api/guilds/${gid}/emojis`);
      const list = data.emojis || [];
      if (!list.length) {
        el.innerHTML = '<span style="color:var(--text-dim);font-size:.86rem;">Nenhum emoji personalizado ainda.</span>';
        return;
      }
      el.innerHTML = list
        .map(
          (em) => `
        <div class="emoji-card">
          <img src="${d.escapeHtml(em.url)}" alt="${d.escapeHtml(em.name)}" />
          <code style="font-size:.76rem;">:${d.escapeHtml(em.name)}:</code>
          <button type="button" class="btn btn-danger btn-sm" data-del-emoji="${d.escapeHtml(em.id)}">Remover</button>
        </div>`
        )
        .join('');

      el.querySelectorAll('[data-del-emoji]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await d.obsConfirm('Remover este emoji do servidor?', { title: 'Remover Emoji', confirmLabel: 'Remover', danger: true });
          if (!ok) return;
          await d.api(`/api/guilds/${gid}/emojis/${btn.dataset.delEmoji}`, { method: 'DELETE' });
          d.showToast('🗑️ Emoji removido.');
          await loadEmojis();
        });
      });
    } catch {
      // erro já exibido
    }
  }

  document.getElementById('sync-zelo-emojis-btn')?.addEventListener('click', async () => {
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    const res = await d.api(`/api/guilds/${gid}/emojis/sync-zelo`, { method: 'POST' });
    d.showToast(`✨ ${res.uploaded} emoji(s) do Zelo sincronizados!`);
    await loadEmojis();
    await loadCommunityExtras();
  });

  async function loadCommunityExtras() {
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    try {
      const data = await d.api(`/api/guilds/${gid}/community-extras`);

      const countEl = document.getElementById('pulse-counting-label');
      if (countEl) {
        countEl.textContent = `Atual: ${data.counting?.current || 0} • Recorde: ${data.counting?.record || 0}`;
      }

      const bdayEl = document.getElementById('pulse-birthdays-list');
      if (bdayEl) {
        bdayEl.innerHTML = data.birthdays?.length
          ? data.birthdays
              .map(
                (b) =>
                  `<div class="list-row"><span>🎂 <strong>${d.escapeHtml(b.user.username)}</strong></span><code>${String(b.day).padStart(2, '0')}/${String(b.month).padStart(2, '0')}</code></div>`
              )
              .join('')
          : '<span style="color:var(--text-dim);font-size:.84rem;">Nenhum aniversário cadastrado (/aniversario).</span>';
      }

      const sbEl = document.getElementById('pulse-starboard-list');
      if (sbEl) {
        sbEl.innerHTML = data.starboard?.length
          ? data.starboard
              .map(
                (s) =>
                  `<div class="list-row"><span>⭐ Mensagem <code>#${d.escapeHtml(String(s.source_message_id || '').slice(-6))}</code></span><strong>Eternizada ⭐</strong></div>`
              )
              .join('')
          : '<span style="color:var(--text-dim);font-size:.84rem;">Nenhuma mensagem no Mural das Estrelas ainda.</span>';
      }

      const auditEl = document.getElementById('pulse-audit-list');
      if (auditEl) {
        auditEl.innerHTML = data.auditLogs?.length
          ? data.auditLogs
              .map(
                (a) =>
                  `<div class="list-row"><div><strong>${d.escapeHtml(a.action)}</strong> — ${d.escapeHtml(a.username)}<div style="font-size:.8rem;color:var(--text-dim);">${d.escapeHtml(a.details || '')}</div></div><span style="font-size:.76rem;opacity:.65;">${new Date((a.created_at || 0) * 1000).toLocaleString('pt-BR')}</span></div>`
              )
              .join('')
          : '<span style="color:var(--text-dim);font-size:.84rem;">Nenhuma ação registrada pelo painel ainda.</span>';
      }
    } catch {
      // erro já exibido
    }
  }

  document.getElementById('reset-counting-btn')?.addEventListener('click', async () => {
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    if (!(await d.obsConfirm('Reiniciar a Contagem Estelar atual para 0 (o recorde será mantido)?', { title: 'Resetar Contagem', confirmLabel: 'Resetar' }))) return;
    await d.api(`/api/guilds/${gid}/counting/reset`, { method: 'POST' });
    d.showToast('🔢 Contagem reiniciada para 0!');
    await loadCommunityExtras();
  });

  window.addEventListener('zelo:guild-loaded', (ev) => {
    populateAnnounceMentions(ev.detail?.roles || []);
    loadGuildProfile();
    loadSuggestions();
    loadEmojis();
    loadCommunityExtras();
  });
})();
