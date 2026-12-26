/* Experiência Guiada Passo a Passo para Iniciantes no Painel Web:
 * - Assistente de 4 Passos (com auto-detecção de canais e cargos!)
 * - Sub-abas limpas na aba Painéis (sem rolagem infinita)
 * - Inserção de variáveis em 1 clique em Boas-Vindas
 * - Modelos prontos em Anúncios e Loja + Seletor amigável de Membro
 * - Perfis prontos de Proteção (Leve / Equilibrado / Máximo)
 */
(() => {
  const getDash = () => window.zeloDash;

  // =========================================================================
  // 1. ASSISTENTE GUIADO DE 4 PASSOS
  // =========================================================================

  const wizardEl = document.getElementById('setup-wizard');

  function setWizardStep(step) {
    const num = String(step);
    document.querySelectorAll('.wiz-step-pill').forEach((btn) => {
      const on = btn.dataset.wizStep === num;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('.wiz-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.dataset.wizPane === num);
    });
  }

  document.querySelectorAll('.wiz-step-pill').forEach((btn) => {
    btn.addEventListener('click', () => setWizardStep(btn.dataset.wizStep));
  });

  document.querySelectorAll('[data-wiz-goto]').forEach((btn) => {
    btn.addEventListener('click', () => setWizardStep(btn.dataset.wizGoto));
  });

  function toggleWizard(show) {
    if (!wizardEl) return;
    wizardEl.classList.toggle('is-collapsed', !show);
    const gid = getDash()?.getGuildId?.();
    if (gid) {
      try {
        localStorage.setItem(`zelo_wiz_hidden_${gid}`, show ? '0' : '1');
      } catch {
        // ignora
      }
    }
  }

  document.getElementById('wizard-hide-btn')?.addEventListener('click', () => toggleWizard(false));
  document.getElementById('wiz-finish-btn')?.addEventListener('click', () => {
    toggleWizard(false);
    getDash()?.showToast?.('🎉 Assistente concluído! Você pode reabri-lo a qualquer hora no botão do topo.');
  });
  document.getElementById('open-wizard-btn')?.addEventListener('click', () => {
    getDash()?.switchTab?.('overview');
    setWizardStep(1);
    toggleWizard(true);
    wizardEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function populateWizardSelects() {
    const d = getDash();
    if (!d) return;
    const esc = d.escapeHtml;
    const channels = d.getChannels() || [];
    const roles = d.getRoles() || [];
    const textCh = channels.filter((c) => c.type === 0 || c.type === 5);
    const catCh = channels.filter((c) => c.type === 4);

    const fill = (id, list, prefix, currentVal) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      sel.innerHTML =
        '<option value="">— Não configurado —</option>' +
        list.map((x) => `<option value="${esc(x.id)}">${prefix}${esc(x.name)}</option>`).join('');
      if (currentVal) sel.value = currentVal;
    };

    fill('wiz-welcome', textCh, '#', document.getElementById('welcome_channel_id')?.value || '');
    fill('wiz-logs', textCh, '#', document.getElementById('log_channel_id')?.value || '');
    fill('wiz-suggestions', textCh, '#', document.getElementById('suggestion_channel_id')?.value || '');
    fill('wiz-ticket-cat', catCh, '📁 ', document.getElementById('ticket_category_id')?.value || '');
    fill('wiz-staff-role', roles, '@', document.getElementById('staff_role_id')?.value || '');
    fill('wiz-autorole', roles, '@', document.getElementById('autorole_id')?.value || '');
  }

  // Auto-detecção inteligente de canais pelos nomes mais comuns (PT-BR e EN!)
  document.getElementById('wiz-autodetect-ch')?.addEventListener('click', () => {
    const d = getDash();
    const channels = d?.getChannels?.() || [];
    const textCh = channels.filter((c) => c.type === 0 || c.type === 5);
    const catCh = channels.filter((c) => c.type === 4);

    const matchBy = (list, regex) => list.find((c) => regex.test(c.name.toLowerCase()));
    const wel = matchBy(textCh, /boas|vindas|welcome|entrada/);
    const log = matchBy(textCh, /log|auditoria|registro/);
    const sug = matchBy(textCh, /sugest|idea|ideia/);
    const cat = matchBy(catCh, /atendimento|suporte|chamado|ticket|support/);

    let found = 0;
    if (wel) { document.getElementById('wiz-welcome').value = wel.id; found++; }
    if (log) { document.getElementById('wiz-logs').value = log.id; found++; }
    if (sug) { document.getElementById('wiz-suggestions').value = sug.id; found++; }
    if (cat) { document.getElementById('wiz-ticket-cat').value = cat.id; found++; }

    d?.showToast?.(
      found
        ? `✨ ${found} canal(is) detectado(s) automaticamente! Revise e clique em Salvar.`
        : 'Nenhum canal padrão encontrado — escolha manualmente nas listas acima.'
    );
  });

  document.getElementById('wiz-autodetect-role')?.addEventListener('click', () => {
    const d = getDash();
    const roles = d?.getRoles?.() || [];
    const staff = roles.find((r) => /guardi|mod|staff|equipe|admin|suporte/i.test(r.name));
    const member = roles.find((r) => /viajante|membro|member|verificado/i.test(r.name));
    let found = 0;
    if (staff) { document.getElementById('wiz-staff-role').value = staff.id; found++; }
    if (member) { document.getElementById('wiz-autorole').value = member.id; found++; }
    d?.showToast?.(found ? `✨ ${found} cargo(s) detectado(s)!` : 'Escolha os cargos nas listas acima.');
  });

  document.getElementById('wiz-save-1')?.addEventListener('click', async () => {
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    await d.api(`/api/guilds/${gid}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({
        welcome_channel_id: document.getElementById('wiz-welcome').value || null,
        log_channel_id: document.getElementById('wiz-logs').value || null,
        suggestion_channel_id: document.getElementById('wiz-suggestions').value || null,
        ticket_category_id: document.getElementById('wiz-ticket-cat').value || null,
      }),
    });
    d.showToast('✅ Passo 1 salvo! Agora configure os cargos.');
    setWizardStep(2);
  });

  document.getElementById('wiz-save-2')?.addEventListener('click', async () => {
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    await d.api(`/api/guilds/${gid}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({
        staff_role_id: document.getElementById('wiz-staff-role').value || null,
        autorole_id: document.getElementById('wiz-autorole').value || null,
      }),
    });
    d.showToast('✅ Passo 2 salvo! Escolha a proteção automática.');
    setWizardStep(3);
  });

  document.getElementById('wiz-save-3')?.addEventListener('click', async () => {
    const d = getDash();
    const gid = d?.getGuildId?.();
    if (!gid) return;
    const raid = document.getElementById('wiz-p-raid')?.checked ? 1 : 0;
    const spam = document.getElementById('wiz-p-spam')?.checked ? 1 : 0;
    const xp = document.getElementById('wiz-p-xp')?.checked ? 1 : 0;
    await d.api(`/api/guilds/${gid}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({
        antiraid_enabled: raid,
        antinuke_enabled: raid,
        antiraid_autolock: raid,
        antispam_enabled: spam,
        antiscam_enabled: spam,
        antiinvite_enabled: spam,
        antighostping_enabled: spam,
        xp_enabled: xp,
        events_enabled: xp,
      }),
    });
    d.showToast('🛡️ Proteção e módulos salvos com sucesso!');
    setWizardStep(4);
  });

  // =========================================================================
  // 2. SUB-ABAS LIMPAS NA ABA PAINÉIS (ZERO ROLAGEM INFINITA!)
  // =========================================================================

  function initPanelsSubtabs() {
    const panelTab = document.getElementById('tab-panels');
    const bar = document.getElementById('panels-subtabs');
    if (!panelTab || !bar) return;

    const sections = [...panelTab.querySelectorAll(':scope > .workbench-section')];
    const showSection = (idx) => {
      sections.forEach((sec, i) => {
        sec.style.display = i === idx ? 'block' : 'none';
      });
      bar.querySelectorAll('.subtab-pill').forEach((btn) => {
        const on = Number(btn.dataset.panelIdx) === idx;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    };

    bar.querySelectorAll('.subtab-pill').forEach((btn) => {
      btn.addEventListener('click', () => showSection(Number(btn.dataset.panelIdx) || 0));
    });

    showSection(0);
  }
  initPanelsSubtabs();

  // =========================================================================
  // 3. VARIÁVEIS EM 1 CLIQUE E MODELO PRONTO EM BOAS-VINDAS
  // =========================================================================

  document.querySelectorAll('[data-insert-var]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.insertTarget);
      if (!target) return;
      const token = btn.dataset.insertVar;
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? target.value.length;
      target.value = target.value.slice(0, start) + token + target.value.slice(end);
      target.focus();
      target.selectionStart = target.selectionEnd = start + token.length;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  document.getElementById('wel-template-btn')?.addEventListener('click', () => {
    const el = document.getElementById('wel-message');
    if (!el) return;
    el.value =
      '🔭 Bem-vindo(a) ao **{servidor}**, {membro}! Agora somos **{total} viajantes** por aqui. Dê uma olhada nas regras e divirta-se! 💙';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    getDash()?.showToast?.('✨ Modelo acolhedor preenchido! Clique em Salvar para aplicar.');
  });

  // =========================================================================
  // 4. MODELOS PRONTOS EM 1 CLIQUE EM ANÚNCIOS & LOJA
  // =========================================================================

  const ANN_TEMPLATES = {
    news: {
      title: '📢 Novidade no Servidor!',
      author: 'Equipe do Observatório',
      color: '#3b82f6',
      desc: 'Temos novidades chegando por aqui!\n\n✨ **O que mudou:**\n• Conte aqui o primeiro destaque\n• Conte aqui o segundo destaque\n\n💬 Conta pra gente o que achou no chat geral!',
    },
    event: {
      title: '🎉 Evento Especial da Comunidade!',
      author: 'Agenda de Eventos',
      color: '#f59e0b',
      desc: 'Prepare-se! Vai rolar evento especial valendo prêmios e moedas!\n\n📅 **Quando:** Sábado às 20h\n🏆 **Prêmio:** 5.000 moedas + Cargo destaque\n\nReaja com 🎉 abaixo para confirmar sua presença!',
    },
    staff: {
      title: '🛡️ Comunicado Oficial da Equipe',
      author: 'Moderação • Observatório do Zelo',
      color: '#2ecc71',
      desc: 'Passando para alinhar um aviso importante com todos os membros.\n\n📌 Escreva aqui as orientações com clareza.\n\nQualquer dúvida, abra um chamado com a equipe!',
    },
  };

  document.querySelectorAll('[data-ann-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = ANN_TEMPLATES[btn.dataset.annTpl];
      if (!tpl) return;
      document.getElementById('ann-title').value = tpl.title;
      document.getElementById('ann-desc').value = tpl.desc;
      document.getElementById('ann-color').value = tpl.color;
      const auth = document.getElementById('ann-author');
      if (auth) auth.value = tpl.author;
      document.getElementById('ann-title').dispatchEvent(new Event('input', { bubbles: true }));
      getDash()?.showToast?.('✨ Modelo preenchido! Agora edite o texto e clique em Publicar.');
    });
  });

  document.querySelectorAll('[data-shop-tpl]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const isVip = btn.dataset.shopTpl === 'vip';
      document.getElementById('shop-name').value = isVip ? '🌟 Passe VIP do Servidor' : '🎨 Cor Exclusiva no Nome';
      document.getElementById('shop-price').value = isVip ? '10000' : '2500';
      document.getElementById('shop-desc').value = isVip
        ? 'Destaque especial na lista de membros e benefícios exclusivos!'
        : 'Deixe seu nome colorido e em destaque no chat!';
      getDash()?.showToast?.('✨ Modelo da loja preenchido! Escolha um cargo (se quiser) e clique em Adicionar.');
    });
  });

  // =========================================================================
  // 5. PERFIS PRONTOS DE SEGURANÇA (LEVE / EQUILIBRADO / MÁXIMO)
  // =========================================================================

  const SEC_PRESETS = {
    light: {
      label: '🌿 Perfil Leve aplicado!',
      patch: {
        antiraid_enabled: 1,
        antinuke_enabled: 1,
        antiraid_autolock: 0,
        antiscam_enabled: 1,
        antibot_enabled: 0,
        antialt_days: 0,
        antispam_enabled: 1,
        antilink_enabled: 0,
        antiinvite_enabled: 0,
        anticaps_enabled: 0,
        antighostping_enabled: 1,
      },
    },
    balanced: {
      label: '🛡️ Perfil Equilibrado (Recomendado) aplicado!',
      patch: {
        antiraid_enabled: 1,
        antinuke_enabled: 1,
        antiraid_autolock: 1,
        antiscam_enabled: 1,
        antibot_enabled: 1,
        antialt_days: 3,
        antispam_enabled: 1,
        antilink_enabled: 0,
        antiinvite_enabled: 1,
        anticaps_enabled: 0,
        antighostping_enabled: 1,
      },
    },
    max: {
      label: '🏰 Blindagem Máxima aplicada!',
      patch: {
        antiraid_enabled: 1,
        antinuke_enabled: 1,
        antiraid_autolock: 1,
        antiscam_enabled: 1,
        antibot_enabled: 1,
        antialt_days: 7,
        antispam_enabled: 1,
        antilink_enabled: 1,
        antiinvite_enabled: 1,
        anticaps_enabled: 1,
        antighostping_enabled: 1,
      },
    },
  };

  document.querySelectorAll('[data-sec-preset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const d = getDash();
      const gid = d?.getGuildId?.();
      const preset = SEC_PRESETS[btn.dataset.secPreset];
      if (!gid || !preset) return;
      await d.api(`/api/guilds/${gid}/settings`, {
        method: 'PATCH',
        body: JSON.stringify(preset.patch),
      });
      // Atualiza switches visuais imediatamente
      Object.entries(preset.patch).forEach(([k, v]) => {
        document.querySelectorAll(`[data-toggle="${k}"]`).forEach((el) => {
          el.checked = Boolean(v);
        });
      });
      const altEl = document.getElementById('antialt_days');
      if (altEl) altEl.value = String(preset.patch.antialt_days);
      d.showToast(preset.label);
    });
  });

  // =========================================================================
  // 6. SELETOR AMIGÁVEL DE MEMBRO NA ABA LOJA (ZERO NECESSIDADE DE COPIAR ID)
  // =========================================================================

  async function populateEconMemberPicker() {
    const d = getDash();
    const gid = d?.getGuildId?.();
    const sel = document.getElementById('econ-member-picker');
    if (!gid || !sel) return;
    try {
      const data = await d.api(`/api/guilds/${gid}/members`);
      const members = (data.members || []).filter((m) => !m.bot);
      sel.innerHTML =
        '<option value="">— Selecione um membro para preencher o ID automaticamente —</option>' +
        members
          .map((m) => `<option value="${d.escapeHtml(m.id)}">${d.escapeHtml(m.username)} (@${d.escapeHtml(m.tag)})</option>`)
          .join('');
    } catch {
      // ignora silenciosamente
    }
  }

  document.getElementById('econ-member-picker')?.addEventListener('change', (e) => {
    const idInput = document.getElementById('econ-user-id');
    if (idInput && e.target.value) idInput.value = e.target.value;
  });

  // Inicializa ao carregar servidor
  window.addEventListener('zelo:guild-loaded', (ev) => {
    const gid = ev.detail?.guildId;
    populateWizardSelects();
    populateEconMemberPicker();
    if (gid && wizardEl) {
      let hidden = false;
      try {
        hidden = localStorage.getItem(`zelo_wiz_hidden_${gid}`) === '1';
      } catch {
        hidden = false;
      }
      wizardEl.classList.toggle('is-collapsed', hidden);
    }
  });
})();
