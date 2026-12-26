/* ==========================================================================
   OBSERVATÓRIO DO ZELO — INTERAÇÕES DA LANDING PAGE EDITORIAL NOTURNA
   ========================================================================== */

let allCommands = [];
let activeCategory = 'todos';
let showAllCommands = false;
let availableHats = ['none'];
let availableColors = ['azul', 'rosa', 'verde', 'roxo', 'laranja', 'ciano'];

const petState = {
  color: 'azul',
  action: 'idle',
  hat: 'none',
  outfit: 'lenco',
  bg: 'quarto',
};

const ACTION_LABELS = {
  idle: 'relaxando',
  eat: 'comendo',
  bath: 'fonte estelar',
  play_futebol: 'arena',
  play_game: 'tabuleiro',
  play_baus: '3 baús misteriosos',
  sleep: 'dormindo',
};

const COLOR_HEX_FALLBACK = {
  azul: '#3b82f6',
  rosa: '#ec4899',
  verde: '#10b981',
  roxo: '#8b5cf6',
  laranja: '#f97316',
  ciano: '#06b6d4',
  dourado: '#f59e0b',
  sombra: '#334155',
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 2400);
}

/* ==========================================================================
   1. CÉU NOTURNO SUTIL (ESTRELAS + ESTRELA CADENTE OCASIONAL)
   ========================================================================== */

function initNightSky() {
  const canvas = document.getElementById('night-sky');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0;
  let h = 0;

  const stars = Array.from({ length: 90 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.5 + Math.random() * 1.25,
    phase: Math.random() * Math.PI * 2,
    speed: 0.005 + Math.random() * 0.01,
    gold: Math.random() > 0.78,
  }));

  let meteor = null;
  let meteorCooldown = 200;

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
      const alpha = 0.16 + 0.52 * (0.5 + 0.5 * Math.sin(s.phase));
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fillStyle = s.gold
        ? `rgba(232, 190, 107, ${alpha.toFixed(3)})`
        : `rgba(216, 224, 240, ${alpha.toFixed(3)})`;
      ctx.fill();
    }

    if (!prefersReduced) {
      if (!meteor) {
        meteorCooldown -= 1;
        if (meteorCooldown <= 0) {
          meteor = {
            x: w * (0.2 + Math.random() * 0.6),
            y: h * (0.06 + Math.random() * 0.24),
            vx: 6,
            vy: 2.8,
            life: 0,
            maxLife: 32,
          };
          meteorCooldown = 280 + Math.floor(Math.random() * 240);
        }
      } else {
        meteor.x += meteor.vx;
        meteor.y += meteor.vy;
        meteor.life += 1;
        const p = 1 - meteor.life / meteor.maxLife;
        const grad = ctx.createLinearGradient(
          meteor.x,
          meteor.y,
          meteor.x - meteor.vx * 8,
          meteor.y - meteor.vy * 8
        );
        grad.addColorStop(0, `rgba(245, 242, 235, ${(p * 0.8).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(240, 195, 109, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(meteor.x - meteor.vx * 8, meteor.y - meteor.vy * 8);
        ctx.stroke();

        if (meteor.life >= meteor.maxLife) meteor = null;
      }

      requestAnimationFrame(drawFrame);
    }
  }

  resize();
  window.addEventListener('resize', resize, { passive: true });
  drawFrame();
}

function initObservatoryClock() {
  const el = document.getElementById('night-clock-label');
  if (!el) return;
  const update = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    el.textContent = `Observatório ativo 24h · ${hh}:${mm} · Português do Brasil`;
  };
  update();
  setInterval(update, 30_000);
}

/* ==========================================================================
   2. PALCO INTERATIVO DO DISCORD (5 ESTAÇÕES)
   ========================================================================== */

const WATCH_STATIONS = {
  mod: {
    img: '/assets/temas/guardiao.jpg',
    title: 'Torre do Escudo e AutoMod',
    desc: 'Detecta entradas em massa em segundos, bloqueia links e spam, filtra palavras proibidas e entrega ficha completa de moderação em um clique.',
    cmds: ['/mod', '/limpar', '/bloqueio-geral', '/filtro-palavras'],
    trigger: '/bloqueio-geral',
    channel: '#radar-anti-raid',
    border: '#f87171',
    embedTitle: 'Alerta do Observatório • Anti-Raid',
    embedDesc: 'Ao detectar 6 ou mais entradas em menos de 15 segundos, o Zelo dispara o alerta e oferece bloqueio preventivo imediato.',
    fields: [
      { label: 'Proteção', value: 'Escudo e AutoMod ativos' },
      { label: 'Auditoria', value: 'Registro salvo em #logs' },
    ],
    buttons: [
      { label: 'Trancar Canais', cls: 'dc-btn-red', feedback: 'Bloqueio geral aplicado nos canais de texto configurados pelo Zelo.' },
      { label: 'Ver Histórico', cls: 'dc-btn-gray', feedback: 'Registros de entrada e auditoria enviados ao canal de logs do servidor.' },
    ],
    defaultFeedback: 'Clique nos botões acima para testar como o comando responde no Discord.',
  },
  tickets: {
    img: '/assets/temas/atendente.jpg',
    title: 'Central de Chamados e Voz',
    desc: 'Tickets por botão com exportação automática em .txt e salas de voz temporárias criadas no instante em que o membro entra no canal gatilho.',
    cmds: ['/painel-chamados', 'Transcrição .txt', 'Voz Temporária'],
    trigger: '/painel-chamados',
    channel: '#central-chamados',
    border: '#6e8bff',
    embedTitle: 'Central de Atendimento do Servidor',
    embedDesc: 'Precisa de suporte, parceria ou denúncia? Abra um canal privado com a equipe em um clique.',
    fields: [
      { label: 'Transcrição', value: 'Arquivo .txt automático' },
      { label: 'Voz Temporária', value: 'Salas sob demanda' },
    ],
    buttons: [
      { label: 'Abrir Chamado', cls: 'dc-btn-blurple', feedback: 'Canal privado de atendimento criado e equipe notificada no servidor.' },
      { label: 'Exportar .txt', cls: 'dc-btn-green', feedback: 'Transcrição completa em .txt enviada automaticamente para o canal de logs.' },
    ],
    defaultFeedback: 'Atendimento organizado com histórico salvo automaticamente.',
  },
  econ: {
    img: '/assets/temas/loja.jpg',
    title: 'Cofre, Missões e Bazar Estelar',
    desc: 'Carteira, banco com rendimento, missões diárias, baús relâmpago no chat e loja personalizada com entrega automática de cargos.',
    cmds: ['/banco', '/loja', '/missoes', '/bau'],
    trigger: '/bau',
    channel: '#economia-e-loja',
    border: '#f0c36d',
    embedTitle: 'Baú Estelar no Chat',
    embedDesc: 'Um baú relâmpago cai em canais movimentados. O primeiro membro a abrir garante moedas extras e XP.',
    fields: [
      { label: 'Recompensa', value: 'Moedas + XP aleatórios' },
      { label: 'Missões', value: 'Metas diárias em /missoes' },
    ],
    buttons: [
      { label: 'Abrir Baú', cls: 'dc-btn-green', feedback: 'Recompensa creditada na carteira do membro que abriu primeiro.' },
      { label: 'Abrir Bazar', cls: 'dc-btn-blurple', feedback: 'Bazar aberto: cargos configurados pelo servidor e itens da Cabine.' },
    ],
    defaultFeedback: 'Economia conectada à loja de cargos e às missões diárias.',
  },
  comunidade: {
    img: '/assets/temas/festeiro.jpg',
    title: 'Praça das Constelações',
    desc: 'XP por mensagem com cargos automáticos, sorteios com resortear, mural de estrelas, aniversários, forca, enquetes e automações.',
    cmds: ['/perfil', '/sorteio', '/cargos-nivel', '/forca'],
    trigger: '/sorteio',
    channel: '#praca-comunidade',
    border: '#818cf8',
    embedTitle: 'Sorteio Noturno do Observatório',
    embedDesc: 'Um novo sorteio está aberto! Clique para participar — o Zelo anuncia o vencedor automaticamente.',
    fields: [
      { label: 'Prêmio', value: 'Definido pelo administrador' },
      { label: 'Participantes', value: 'Contagem atualizada ao vivo' },
    ],
    buttons: [
      { label: 'Participar', cls: 'dc-btn-blurple', feedback: 'Participação registrada no sorteio do servidor.' },
      { label: 'Ver Ranking', cls: 'dc-btn-gray', feedback: 'Ranking de XP e moedas atualizado com os dados reais do servidor.' },
    ],
    defaultFeedback: 'Engajamento orgânico com níveis, sorteios e minigames.',
  },
  automacao: {
    img: '/assets/temas/gamer.jpg',
    title: 'Automação, Recrutamento e Alertas',
    desc: 'Formulários de candidatura à equipe com aprovação em 1 clique, alertas de vídeos novos do YouTube, recompensa automática de impulsos, contagem infinita e fios automáticos.',
    cmds: ['/painel-candidatura', '/respostas', '/agendar', 'Fios Automáticos'],
    trigger: '/painel-candidatura',
    channel: '#analise-equipe',
    border: '#34d399',
    embedTitle: 'Nova Candidatura para a Equipe',
    embedDesc: 'Um membro enviou a ficha de candidatura pelo botão interativo. A equipe pode aprovar (entregando o cargo na hora) ou recusar com aviso automático na mensagem privada.',
    fields: [
      { label: 'Recrutamento', value: 'Formulário nativo do Discord' },
      { label: 'Automações', value: 'YouTube, Impulsos e Contagem' },
    ],
    buttons: [
      { label: 'Aprovar e Entregar Cargo', cls: 'dc-btn-green', feedback: 'Candidato aprovado! Cargo entregue automaticamente e aviso enviado na mensagem privada.' },
      { label: 'Recusar com Aviso', cls: 'dc-btn-gray', feedback: 'Ficha marcada como recusada e retorno respeitoso enviado na mensagem privada.' },
    ],
    defaultFeedback: 'Tudo configurável em segundos pelo Painel Web sem precisar decorar comandos.',
  },
};

function renderWatchStation(key) {
  const st = WATCH_STATIONS[key] || WATCH_STATIONS.mod;

  document.querySelectorAll('.station-tab').forEach((btn) => {
    const active = btn.dataset.station === key;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const imgEl = document.getElementById('deck-img');
  const titleEl = document.getElementById('deck-title');
  const descEl = document.getElementById('deck-desc');
  const cmdsEl = document.getElementById('deck-cmds');
  const chEl = document.getElementById('sim-channel');
  const body = document.getElementById('sim-body');

  if (imgEl) {
    imgEl.src = st.img;
    imgEl.alt = st.title;
  }
  if (titleEl) titleEl.textContent = st.title;
  if (descEl) descEl.textContent = st.desc;
  if (chEl) chEl.textContent = st.channel;

  if (cmdsEl) {
    cmdsEl.innerHTML = st.cmds
      .map((c) => {
        const isSlash = c.startsWith('/');
        return `<button type="button" class="cmd-chip" ${isSlash ? `data-copy-cmd="${escapeHtml(c)}"` : ''}>${escapeHtml(c)}</button>`;
      })
      .join('');
    cmdsEl.querySelectorAll('[data-copy-cmd]').forEach((chip) => {
      chip.addEventListener('click', async () => {
        const cmdText = chip.dataset.copyCmd;
        try {
          await navigator.clipboard.writeText(cmdText);
          showToast(`Comando ${cmdText} copiado.`);
        } catch {
          showToast(`Comando: ${cmdText}`);
        }
      });
    });
  }

  if (!body) return;

  const fieldsHtml = st.fields
    ? `<div class="dc-fields">${st.fields
        .map(
          (f) =>
            `<div class="dc-field"><span>${escapeHtml(f.label)}</span><strong>${escapeHtml(f.value)}</strong></div>`
        )
        .join('')}</div>`
    : '';

  const gifHtml = st.gif
    ? `<img id="sim-pet-gif" class="dc-gif" src="${st.gif}" alt="Monstrinho animado" />`
    : '';

  const buttonsHtml = st.buttons
    .map(
      (b, idx) =>
        `<button type="button" class="dc-btn ${b.cls}" data-sim-btn="${idx}">${escapeHtml(b.label)}</button>`
    )
    .join('');

  body.innerHTML = `
    <div class="dc-trigger">Você acionou <code>${escapeHtml(st.trigger)}</code></div>
    <div class="dc-msg">
      <img src="/assets/zelo-icone-moderno.png" alt="Zelo" class="dc-avatar" />
      <div class="dc-content">
        <div class="dc-author">
          <strong>Zelo</strong>
          <span class="dc-app-tag">BOT</span>
          <span class="dc-time">Hoje • agora</span>
        </div>
        <div class="dc-embed" style="border-left-color:${st.border};">
          <div class="dc-embed-title">${escapeHtml(st.embedTitle)}</div>
          <div class="dc-embed-desc">${escapeHtml(st.embedDesc)}</div>
          ${fieldsHtml}
          ${gifHtml}
        </div>
        <div class="dc-btns">${buttonsHtml}</div>
      </div>
    </div>
    <div id="sim-feedback" class="dc-feedback" role="status" aria-live="polite">${escapeHtml(st.defaultFeedback)}</div>
  `;

  body.querySelectorAll('[data-sim-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cfg = st.buttons[Number(btn.dataset.simBtn)];
      if (!cfg) return;
      body.querySelectorAll('[data-sim-btn]').forEach((b) => b.classList.remove('clicked'));
      btn.classList.add('clicked');
      const fb = document.getElementById('sim-feedback');
      if (fb) fb.textContent = cfg.feedback;
      if (cfg.action) {
        const gifEl = document.getElementById('sim-pet-gif');
        if (gifEl) {
          gifEl.src = `/api/public/pet-preview.gif?color=azul&action=${encodeURIComponent(cfg.action)}&outfit=lenco&bg=quarto&foodId=food_pizza`;
        }
      }
    });
  });
}

/* ==========================================================================
   3. LABORATÓRIO /monstro + HALL TIPOGRÁFICO
   ========================================================================== */

function updatePetStudio() {
  const viewport = document.getElementById('pet-viewport');
  const img = document.getElementById('pet-preview-img');
  const badge = document.getElementById('pet-status-badge');
  if (!img) return;

  const params = new URLSearchParams({
    color: petState.color,
    action: petState.action,
    hat: petState.hat,
    outfit: petState.outfit,
    bg: petState.bg,
    foodId: 'food_pizza',
  });
  const url = `/api/public/pet-preview.gif?${params.toString()}`;

  if (badge) {
    badge.textContent = `Zelinho · ${petState.color} · ${ACTION_LABELS[petState.action] || petState.action}`;
  }
  if (viewport) viewport.classList.add('loading');

  const loader = new Image();
  loader.onload = () => {
    img.src = url;
    if (viewport) viewport.classList.remove('loading');
  };
  loader.onerror = () => {
    if (viewport) viewport.classList.remove('loading');
  };
  loader.src = url;
}

function renderColorSwatches(colorsObj) {
  const wrap = document.getElementById('pet-colors');
  if (!wrap) return;
  const entries = Object.entries(colorsObj || {});
  const list = entries.length
    ? entries
    : Object.entries(COLOR_HEX_FALLBACK).map(([key, hex]) => [key, { name: key, hex }]);

  availableColors = list.map(([key]) => key);

  wrap.innerHTML = list
    .map(([key, meta]) => {
      const hex = meta?.hex || meta?.body || meta?.primary || COLOR_HEX_FALLBACK[key] || '#3b82f6';
      const title = meta?.label || meta?.name || key;
      const active = key === petState.color ? ' active' : '';
      return `<button type="button" class="color-swatch${active}" data-pet-color="${escapeHtml(key)}" aria-label="Cor ${escapeHtml(title)}" title="${escapeHtml(title)}" style="background:${escapeHtml(hex)};"></button>`;
    })
    .join('');

  wrap.querySelectorAll('[data-pet-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      petState.color = btn.dataset.petColor;
      wrap.querySelectorAll('.color-swatch').forEach((s) => s.classList.remove('active'));
      btn.classList.add('active');
      updatePetStudio();
    });
  });
}

function renderHatOptions(shopList) {
  const wrap = document.getElementById('pet-hats');
  if (!wrap) return;
  const hats = (Array.isArray(shopList) ? shopList : [])
    .filter((item) => item && item.slot === 'hat' && (item.value || item.visual))
    .slice(0, 6);

  const buttons = [
    { value: 'none', label: 'Sem chapéu' },
    ...hats.map((h) => ({ value: h.value || h.visual, label: h.name })),
  ];

  availableHats = buttons.map((b) => b.value);

  wrap.innerHTML = buttons
    .map(
      (b) =>
        `<button type="button" class="lab-pill${b.value === petState.hat ? ' active' : ''}" data-pet-hat="${escapeHtml(b.value)}">${escapeHtml(b.label)}</button>`
    )
    .join('');

  wrap.querySelectorAll('[data-pet-hat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      petState.hat = btn.dataset.petHat;
      wrap.querySelectorAll('[data-pet-hat]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updatePetStudio();
    });
  });
}

function bindPetStudioControls() {
  document.querySelectorAll('[data-pet-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      petState.action = btn.dataset.petAction;
      document.querySelectorAll('[data-pet-action]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updatePetStudio();
    });
  });

  document.querySelectorAll('[data-pet-bg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      petState.bg = btn.dataset.petBg;
      document.querySelectorAll('[data-pet-bg]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      updatePetStudio();
    });
  });

  const randomBtn = document.getElementById('pet-random-btn');
  if (randomBtn) {
    randomBtn.addEventListener('click', () => {
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      petState.color = pick(availableColors);
      petState.action = pick(Object.keys(ACTION_LABELS));
      petState.hat = pick(availableHats);
      petState.bg = pick(['quarto', 'espaco', 'floresta', 'praia']);

      document.querySelectorAll('[data-pet-color]').forEach((el) =>
        el.classList.toggle('active', el.dataset.petColor === petState.color)
      );
      document.querySelectorAll('[data-pet-action]').forEach((el) =>
        el.classList.toggle('active', el.dataset.petAction === petState.action)
      );
      document.querySelectorAll('[data-pet-hat]').forEach((el) =>
        el.classList.toggle('active', el.dataset.petHat === petState.hat)
      );
      document.querySelectorAll('[data-pet-bg]').forEach((el) =>
        el.classList.toggle('active', el.dataset.petBg === petState.bg)
      );

      updatePetStudio();
    });
  }
}

function renderTopPets(pets) {
  const list = document.getElementById('top-pets-list');
  if (!list) return;
  if (!pets || !pets.length) {
    list.innerHTML = `
      <div class="hall-item">
        <span class="hall-num">01</span>
        <div class="hall-meta">
          <strong>Nenhum monstrinho ainda</strong>
          <span>Use /monstro no Discord para inaugurar o Hall</span>
        </div>
      </div>`;
    return;
  }

  list.innerHTML = pets
    .slice(0, 3)
    .map(
      (p, i) => `
      <div class="hall-item">
        <span class="hall-num">0${i + 1}</span>
        <div class="hall-meta">
          <strong>${escapeHtml(p.name)}</strong>
          <span>Nv. ${p.level} • ${escapeHtml(p.stage)} • ${p.totalCare || 0} cuidados</span>
        </div>
      </div>`
    )
    .join('');
}

/* ==========================================================================
   4. DIRETÓRIO DE COMANDOS BILÍNGUE (PT-BR & EN) + SELETOR DE IDIOMA
   ========================================================================== */

let currentLang = (() => {
  try {
    return localStorage.getItem('zelo_lang') === 'en' ? 'en' : 'pt';
  } catch {
    return 'pt';
  }
})();

const LANDING_STRINGS = {
  pt: {
    nav_stations: 'Estações',
    nav_pets: 'Monstrinhos',
    nav_cmds: 'Comandos',
    nav_cabine: 'Minha Cabine',
    nav_status: 'Status',
    nav_panel: 'Painel Web',
    nav_invite: 'Adicionar ao Discord',
    hero_title: 'O guardião noturno completo do seu Discord.',
    hero_lead:
      'Escudo Anti-Nuke, Anti-Raid com auto-bloqueio, Anti-Golpe, chamados com transcrição, painel web completo de cargos e canais, comandos em PT-BR & EN e monstrinhos pixel-art vivos — sob um único teto.',
    hero_add: 'Adicionar Zelo ao Discord',
    hero_panel: 'Abrir Painel Web',
    hero_cabine: 'Minha Cabine',
    qs_title: 'Comece em 3 passos simples',
    qs_sub: 'Não precisa saber programar nem configurar comandos difíceis — tudo funciona por botões no navegador.',
    qs_s1_t: 'Adicione o Zelo ao Discord',
    qs_s1_d: 'Clique em Adicionar ao Discord, escolha seu servidor e confirme. Leva menos de 10 segundos.',
    qs_s2_t: 'Siga o Assistente Guiado',
    qs_s2_d: 'Abra o Painel Web: o assistente passo a passo detecta seus canais automaticamente e ativa a proteção recomendada em 1 clique.',
    qs_s3_t: 'Aproveite com a comunidade',
    qs_s3_d: 'Boas-vindas, verificação, chamados, loja, ranking público e os monstrinhos /monstro já rodam sozinhos 24h por dia.',
    copy: 'Copiar',
    copied: 'Copiado ✓',
    toggle_label: '🇧🇷 PT-BR',
  },
  en: {
    nav_stations: 'Stations',
    nav_pets: 'Star Pets',
    nav_cmds: 'Commands',
    nav_cabine: 'My Cabin',
    nav_status: 'Status',
    nav_panel: 'Dashboard',
    nav_invite: 'Add to Discord',
    hero_title: 'The complete midnight guardian for your Discord.',
    hero_lead:
      'Anti-Nuke shield, Auto-Lock Anti-Raid, Anti-Scam, tickets with transcripts, full web role & channel studio, bilingual PT-BR & EN commands, and living pixel-art pets — all under one roof.',
    hero_add: 'Add Zelo to Discord',
    hero_panel: 'Open Dashboard',
    hero_cabine: 'My Cabin',
    qs_title: 'Get started in 3 simple steps',
    qs_sub: 'No coding or complex commands needed — everything is controlled with visual buttons in your browser.',
    qs_s1_t: 'Add Zelo to Discord',
    qs_s1_d: 'Click Add to Discord, pick your server, and confirm. Takes less than 10 seconds.',
    qs_s2_t: 'Follow the Guided Wizard',
    qs_s2_d: 'Open the Dashboard: our step-by-step wizard auto-detects your channels and enables recommended protection in 1 click.',
    qs_s3_t: 'Enjoy with your community',
    qs_s3_d: 'Welcomes, verification, tickets, shop, public leaderboard, and /pet star monsters run 24/7 automatically.',
    copy: 'Copy',
    copied: 'Copied ✓',
    toggle_label: '🇺🇸 EN',
  },
};

function applyLandingLanguage() {
  const dict = LANDING_STRINGS[currentLang] || LANDING_STRINGS.pt;
  document.documentElement.lang = currentLang === 'en' ? 'en' : 'pt-BR';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.textContent = dict[key];
  });
  const btn = document.getElementById('lang-toggle-btn');
  if (btn) btn.textContent = dict.toggle_label;
  renderCommands();
}

function renderCommands() {
  const grid = document.getElementById('cmd-grid');
  const searchEl = document.getElementById('cmd-search');
  const countEl = document.getElementById('cmd-count');
  const toggleBtn = document.getElementById('cmd-toggle-all');
  if (!grid) return;

  const dict = LANDING_STRINGS[currentLang] || LANDING_STRINGS.pt;
  const query = (searchEl?.value || '').trim().toLowerCase();
  const filtered = allCommands.filter((cmd) => {
    const matchCat = activeCategory === 'todos' || cmd.category === activeCategory;
    const matchQuery =
      !query ||
      cmd.name.toLowerCase().includes(query) ||
      (cmd.enName || '').toLowerCase().includes(query) ||
      (cmd.description || '').toLowerCase().includes(query) ||
      (cmd.enDescription || '').toLowerCase().includes(query);
    return matchCat && matchQuery;
  });

  if (countEl) {
    countEl.textContent =
      currentLang === 'en'
        ? `${filtered.length} command(s) available in PT-BR & EN`
        : `${filtered.length} comando(s) disponíveis em PT-BR & EN`;
  }

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="dir-row" style="grid-column:1 / -1;">
        <div>
          <code>—</code>
          <span>${currentLang === 'en' ? 'No commands found for this search.' : 'Nenhum comando encontrado para essa busca.'}</span>
        </div>
      </div>`;
    if (toggleBtn) toggleBtn.style.display = 'none';
    return;
  }

  const limit = showAllCommands || query ? filtered.length : 12;
  const visible = filtered.slice(0, limit);

  grid.innerHTML = visible
    .map((cmd) => {
      const hasAlias = cmd.enName && cmd.enName !== cmd.name;
      const primary = currentLang === 'en' ? cmd.enName || cmd.name : cmd.name;
      const secondary = hasAlias ? (currentLang === 'en' ? cmd.name : cmd.enName) : null;
      const desc = currentLang === 'en' ? cmd.enDescription || cmd.description : cmd.description;
      const codeHtml = secondary
        ? `<code>/${escapeHtml(primary)}</code> <code style="opacity:.68;">/${escapeHtml(secondary)}</code>`
        : `<code>/${escapeHtml(primary)}</code>`;
      return `
      <button type="button" class="dir-row" data-copy-cmd="/${escapeHtml(primary)}">
        <div>
          ${codeHtml}
          <span>${escapeHtml(desc)}</span>
        </div>
        <span class="dir-copy">${dict.copy}</span>
      </button>`;
    })
    .join('');

  if (toggleBtn) {
    if (!query && filtered.length > 12) {
      toggleBtn.style.display = 'inline-flex';
      toggleBtn.textContent = showAllCommands
        ? currentLang === 'en'
          ? 'Show less'
          : 'Mostrar menos'
        : currentLang === 'en'
        ? `Show all ${filtered.length} commands`
        : `Ver todos os ${filtered.length} comandos`;
    } else {
      toggleBtn.style.display = 'none';
    }
  }

  grid.querySelectorAll('[data-copy-cmd]').forEach((row) => {
    row.addEventListener('click', async () => {
      const cmdText = row.dataset.copyCmd;
      const hint = row.querySelector('.dir-copy');
      try {
        await navigator.clipboard.writeText(cmdText);
        if (hint) {
          hint.textContent = dict.copied;
          setTimeout(() => {
            hint.textContent = dict.copy;
          }, 1500);
        }
        showToast(currentLang === 'en' ? `Copied ${cmdText}.` : `Comando ${cmdText} copiado.`);
      } catch {
        showToast(`Comando: ${cmdText}`);
      }
    });
  });
}

let lastTopPetsSig = '';
const statValues = new Map();

function animateCount(el, fromVal, toVal, duration = 850) {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced || fromVal === toVal) {
    el.textContent = Number(toVal).toLocaleString('pt-BR');
    return;
  }
  if (el._countRaf) cancelAnimationFrame(el._countRaf);
  const start = performance.now();
  const diff = toVal - fromVal;

  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    // Ease-out exponencial suave
    const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    const current = Math.round(fromVal + diff * eased);
    el.textContent = current.toLocaleString('pt-BR');
    if (t < 1) {
      el._countRaf = requestAnimationFrame(step);
    } else {
      el._countRaf = null;
    }
  };
  el._countRaf = requestAnimationFrame(step);
}

function applyTelemetrySnapshot(snapshot, highlightChanges = false) {
  if (!snapshot) return;
  const stats = snapshot.stats || {};
  const setStat = (id, val) => {
    const el = document.getElementById(id);
    if (!el || val === undefined) return;
    const targetNum = Math.max(0, Math.round(Number(val) || 0));
    const prevNum = statValues.has(id) ? statValues.get(id) : 0;

    if (!statValues.has(id) || prevNum !== targetNum) {
      statValues.set(id, targetNum);
      animateCount(el, prevNum, targetNum, highlightChanges ? 650 : 900);
      if (highlightChanges) {
        el.style.color = 'var(--gold)';
        clearTimeout(el._flashTimer);
        el._flashTimer = setTimeout(() => {
          el.style.color = '';
        }, 1200);
      }
    }
  };

  setStat('stat-guilds', stats.guilds ?? 0);
  setStat('stat-commands', stats.commands ?? 0);
  setStat('stat-coins', stats.totalCoins ?? 0);
  setStat('stat-pets', stats.petsCount ?? 0);

  if (Array.isArray(snapshot.topPets)) {
    const sig = JSON.stringify(snapshot.topPets);
    if (sig !== lastTopPetsSig) {
      lastTopPetsSig = sig;
      renderTopPets(snapshot.topPets);
    }
  }
}

function initLiveTelemetry() {
  if (typeof EventSource === 'undefined') return;
  let source = null;

  const connect = () => {
    if (source || document.hidden) return;
    source = new EventSource('/api/public/live');
    source.onmessage = (event) => {
      try {
        const snap = JSON.parse(event.data);
        applyTelemetrySnapshot(snap, true);
      } catch {
        // ignora payload inválido
      }
    };
    source.onerror = () => {
      if (source) {
        source.close();
        source = null;
      }
      if (!document.hidden) {
        setTimeout(connect, 10_000);
      }
    };
  };

  const disconnect = () => {
    if (source) {
      source.close();
      source = null;
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) disconnect();
    else connect();
  });

  window.addEventListener('pagehide', disconnect);
  connect();
}

/* ==========================================================================
   5. INICIALIZAÇÃO
   ========================================================================== */

function initPrivacyNotice() {
  const bar = document.getElementById('privacy-bar');
  const btn = document.getElementById('privacy-accept-btn');
  if (!bar || !btn) return;
  try {
    if (localStorage.getItem('zelo_privacy_ack') === '1') return;
  } catch {
    // continua exibindo se storage bloqueado
  }
  bar.style.display = 'flex';
  btn.addEventListener('click', () => {
    bar.style.display = 'none';
    try {
      localStorage.setItem('zelo_privacy_ack', '1');
    } catch {
      // ignora
    }
  });
}

async function initLanding() {
  initNightSky();
  initObservatoryClock();
  initPrivacyNotice();

  document.querySelectorAll('.station-tab').forEach((btn) => {
    btn.addEventListener('click', () => renderWatchStation(btn.dataset.station));
  });
  renderWatchStation('mod');

  bindPetStudioControls();

  const langBtn = document.getElementById('lang-toggle-btn');
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      currentLang = currentLang === 'pt' ? 'en' : 'pt';
      try {
        localStorage.setItem('zelo_lang', currentLang);
      } catch {
        // ignora
      }
      applyLandingLanguage();
    });
  }
  applyLandingLanguage();

  const searchEl = document.getElementById('cmd-search');
  if (searchEl) searchEl.addEventListener('input', renderCommands);

  const toggleBtn = document.getElementById('cmd-toggle-all');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      showAllCommands = !showAllCommands;
      renderCommands();
    });
  }

  document.querySelectorAll('#cmd-pills .cmd-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      activeCategory = pill.dataset.cat;
      document.querySelectorAll('#cmd-pills .cmd-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      renderCommands();
    });
  });

  try {
    const [infoRes, cmdRes, catRes] = await Promise.all([
      fetch('/api/public/info').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/public/commands').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/public/catalog').then((r) => (r.ok ? r.json() : null)),
    ]);

    if (infoRes) {
      ['invite-btn-nav', 'invite-btn-hero', 'invite-btn-studio', 'invite-btn-cta'].forEach((id) => {
        const el = document.getElementById(id);
        if (el && infoRes.inviteUrl) el.href = infoRes.inviteUrl;
      });

      applyTelemetrySnapshot(infoRes, false);
    }

    initLiveTelemetry();

    if (cmdRes && Array.isArray(cmdRes.commands)) {
      allCommands = cmdRes.commands;
      renderCommands();
    }

    renderColorSwatches(catRes?.colors);
    renderHatOptions(catRes?.shop);
  } catch (err) {
    console.error('[ZELO LANDING] Erro ao carregar dados públicos:', err);
    renderColorSwatches(null);
  }
}

initLanding();
