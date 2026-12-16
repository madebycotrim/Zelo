/* ==========================================================================
   ZELO BOT — Motor Contínuo de Scroll-Parallax na Vila + Demos das 6 Áreas
   ========================================================================== */

let allCommands = [];
let activeCategory = 'todos';
let activeModule = 'protecao';
let activeAtmo = 'noite';

// Estado suavizado de scroll para parallax contínuo sem cortes
const scrollState = {
  targetY: 0,
  smoothY: 0,
  velocity: 0,
  progress: 0,
};

// Estado leve para a aba demonstrativa de /monstro (1 dos 6 módulos do bot)
const demoPet = {
  color: 'azul',
  hat: 'none',
  outfit: 'lenco',
  bg: 'quarto',
  action: 'idle',
};

const ATMO_LABELS = {
  manha: 'Zelo online • Manhã tranquila na Vila',
  tarde: 'Zelo online • Fim de tarde na Vila',
  noite: 'Zelo online • Substitui 6 bots no seu servidor',
  chuva: 'Zelo online • Protegendo sua comunidade 24h',
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2500);
}

function buildPreviewUrl(overrides = {}) {
  const s = { ...demoPet, ...overrides };
  const params = new URLSearchParams({
    color: s.color,
    hat: s.hat,
    outfit: s.outfit,
    bg: s.bg,
    action: s.action,
    foodId: 'food_pizza',
  });
  return `/api/public/pet-preview.gif?${params.toString()}`;
}

function setViewportGif(imgEl, containerEl, url, useLoadedClass = false) {
  if (!imgEl) return;
  if (containerEl) {
    if (useLoadedClass) containerEl.classList.remove('loaded');
    else containerEl.classList.add('loading');
  }
  const next = new Image();
  next.onload = () => {
    imgEl.src = url;
    if (containerEl) {
      if (useLoadedClass) containerEl.classList.add('loaded');
      else containerEl.classList.remove('loading');
    }
  };
  next.onerror = () => {
    if (containerEl) {
      if (useLoadedClass) containerEl.classList.add('loaded');
      else containerEl.classList.remove('loading');
    }
  };
  next.src = url;
}

/* ==========================================================================
   1. MOTOR CONTÍNUO DE SCROLL-PARALLAX NA VILA (60FPS SEM CORTES)
   ========================================================================== */

function initContinuousVillageWorld() {
  const canvas = document.getElementById('village-sky-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const layerFar = document.getElementById('layer-far');
  const layerMid = document.getElementById('layer-mid');
  const layerFront = document.getElementById('layer-front');
  const heroCopy = document.getElementById('hero-copy');
  const heroFrame = document.getElementById('hero-frame');
  const rootStyle = document.documentElement.style;

  let w = 0;
  let h = 0;

  const stars = Array.from({ length: 90 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.65,
    r: 0.65 + Math.random() * 1.45,
    phase: Math.random() * Math.PI * 2,
    depth: 0.3 + Math.random() * 0.7,
  }));

  const fireflies = Array.from({ length: 34 }, () => ({
    x: Math.random(),
    y: 0.18 + Math.random() * 0.78,
    vx: (Math.random() - 0.5) * 0.00026,
    vy: (Math.random() - 0.5) * 0.00018,
    phase: Math.random() * Math.PI * 2,
    r: 1.4 + Math.random() * 2.1,
    depth: 0.4 + Math.random() * 0.8,
  }));

  const drops = Array.from({ length: 75 }, () => ({
    x: Math.random(),
    y: Math.random(),
    speed: 0.008 + Math.random() * 0.01,
    len: 10 + Math.random() * 14,
  }));

  function resize() {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  window.addEventListener(
    'scroll',
    () => {
      scrollState.targetY = window.scrollY || window.pageYOffset || 0;
    },
    { passive: true }
  );

  const hr = new Date().getHours();
  if (hr >= 6 && hr < 12) setAtmosphere('manha');
  else if (hr >= 12 && hr < 18) setAtmosphere('tarde');
  else setAtmosphere('noite');

  function frame(ts) {
    const prevY = scrollState.smoothY;
    scrollState.smoothY += (scrollState.targetY - scrollState.smoothY) * 0.095;
    scrollState.velocity = scrollState.smoothY - prevY;

    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.max(0, Math.min(1, scrollState.smoothY / maxScroll));
    scrollState.progress = p;
    rootStyle.setProperty('--scroll-p', p.toFixed(4));

    if (layerFar) {
      layerFar.style.transform = `translate3d(calc(-50% + ${(-p * 18).toFixed(1)}px), ${(p * 28).toFixed(1)}px, 0) scale(${(1 + p * 0.07).toFixed(4)})`;
    }
    if (layerMid) {
      layerMid.style.transform = `translate3d(calc(-50% + ${(p * 26).toFixed(1)}px), ${(p * 56).toFixed(1)}px, 0) scale(${(1 + p * 0.16).toFixed(4)})`;
    }
    if (layerFront) {
      layerFront.style.transform = `translate3d(calc(-50% + ${(-p * 34).toFixed(1)}px), ${(p * 88).toFixed(1)}px, 0) scale(${(1 + p * 0.24).toFixed(4)})`;
    }

    if (heroCopy && heroFrame && window.innerWidth > 1024) {
      const heroShift = Math.min(1, scrollState.smoothY / Math.max(420, window.innerHeight * 0.85));
      heroCopy.style.transform = `translate3d(0, ${(heroShift * -24).toFixed(1)}px, 0)`;
      heroFrame.style.transform = `translate3d(0, ${(heroShift * -10).toFixed(1)}px, 0)`;
    }

    ctx.clearRect(0, 0, w, h);

    if (activeAtmo !== 'chuva') {
      const moonX = w * (0.82 - p * 0.14);
      const moonY = h * (0.16 + p * 0.08);
      const haloColor =
        activeAtmo === 'noite'
          ? 'rgba(255, 232, 165, 0.22)'
          : activeAtmo === 'tarde'
          ? 'rgba(255, 166, 98, 0.32)'
          : 'rgba(255, 240, 190, 0.34)';
      const halo = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 96);
      halo.addColorStop(0, haloColor);
      halo.addColorStop(1, 'rgba(255, 232, 165, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(moonX, moonY, 96, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = activeAtmo === 'noite' ? '#fff2c2' : '#ffd88a';
      ctx.beginPath();
      ctx.arc(moonX, moonY, activeAtmo === 'noite' ? 20 : 24, 0, Math.PI * 2);
      ctx.fill();

      if (activeAtmo === 'noite') {
        ctx.fillStyle = '#110e21';
        ctx.beginPath();
        ctx.arc(moonX + 8, moonY - 5, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (activeAtmo === 'noite' || activeAtmo === 'tarde') {
      const alphaScale = activeAtmo === 'noite' ? 0.85 : 0.32;
      for (const s of stars) {
        const twinkle = 0.42 + 0.58 * Math.sin(ts * 0.0018 + s.phase);
        const sy = ((s.y * h - scrollState.smoothY * 0.06 * s.depth) % h + h) % h;
        ctx.fillStyle = `rgba(255, 245, 214, ${twinkle * alphaScale})`;
        ctx.beginPath();
        ctx.arc(s.x * w, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (activeAtmo !== 'chuva') {
      const ffAlpha = activeAtmo === 'noite' ? 0.9 : activeAtmo === 'tarde' ? 0.6 : 0.32;
      const scrollImpulse = Math.max(-0.015, Math.min(0.015, -scrollState.velocity * 0.00055));
      for (const f of fireflies) {
        f.x = (f.x + f.vx + 1) % 1;
        f.y = (f.y + f.vy + scrollImpulse * f.depth + 1) % 1;
        const glow = 0.28 + 0.72 * Math.abs(Math.sin(ts * 0.0015 + f.phase));
        const px = f.x * w;
        const py = f.y * h;
        const rad = f.r * (4.2 + p * 1.4);
        const grad = ctx.createRadialGradient(px, py, 0, px, py, rad);
        grad.addColorStop(0, `rgba(255, 226, 132, ${glow * ffAlpha})`);
        grad.addColorStop(1, 'rgba(255, 226, 132, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (activeAtmo === 'chuva') {
      ctx.strokeStyle = 'rgba(173, 212, 245, 0.34)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const d of drops) {
        d.y += d.speed;
        d.x -= 0.0016;
        if (d.y > 1) {
          d.y = -0.05;
          d.x = Math.random();
        }
        if (d.x < 0) d.x = 1;
        ctx.moveTo(d.x * w, d.y * h);
        ctx.lineTo(d.x * w - 4, d.y * h + d.len);
      }
      ctx.stroke();
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

function setAtmosphere(mode) {
  activeAtmo = mode;
  document.body.setAttribute('data-time', mode);
  document.querySelectorAll('.atmo-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.atmo === mode);
  });
  const label = document.getElementById('village-clock-label');
  if (label) label.textContent = ATMO_LABELS[mode] || ATMO_LABELS.noite;
}

function initScrollChoreography() {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) entry.target.classList.add('is-visible');
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );
  document.querySelectorAll('.reveal-block').forEach((el) => revealObserver.observe(el));

  const sections = Array.from(document.querySelectorAll('[data-section]'));
  const dots = Array.from(document.querySelectorAll('.journey-dot'));
  const wpObs = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          const id = entry.target.getAttribute('data-section');
          dots.forEach((d) => d.classList.toggle('active', d.dataset.waypoint === id));
        }
      }
    },
    { threshold: 0.35 }
  );
  sections.forEach((sec) => wpObs.observe(sec));
}

/* ==========================================================================
   2. HERO INTERATIVO — SIMULADOR REAL DO ZELO NO DISCORD
   ========================================================================== */

const HERO_DEMOS = {
  mod: {
    channel: '# registros-seguranca',
    command: 'AutoMod • Escudo Ativo',
    color: 'red',
    title: '🛡️ Invasão e spam barrados automaticamente',
    body: 'O Zelo removeu convites suspeitos de <code>@spammer_99</code> em <strong>11ms</strong> e manteve o chat limpo sem incomodar nenhum membro.',
    fields: [
      ['Ação Aplicada', 'Mensagem removida + Castigo 5m'],
      ['Escudo Anti-Raid', '🟢 Monitorando 24h'],
    ],
    buttons: [
      { label: '🔒 Trancar Canais', cls: 'danger' },
      { label: '📜 Ver Histórico (/mod)', cls: '' },
    ],
    note: '"Proteção ativa o tempo todo: Anti-Raid, Anti-Link, Anti-Flood, filtro de palavras e /limpar até 500 msgs."',
  },
  tickets: {
    channel: '# atendimento-suporte',
    command: '/chamado abrir',
    color: 'primary',
    title: '🎫 Chamado #042 aberto com a Equipe',
    body: 'Canal privado criado automaticamente para <strong>@membro</strong>. Ao encerrar, o Zelo gera e salva a transcrição completa em <code>.txt</code>.',
    fields: [
      ['Atendente', 'Aguardando equipe'],
      ['Voz Temporária', '🎙️ Salas criadas sob demanda'],
    ],
    buttons: [
      { label: '✋ Assumir Chamado', cls: 'primary' },
      { label: '🔒 Fechar & Salvar .txt', cls: 'danger' },
    ],
    note: '"Suporte organizado sem bagunça: tickets com botões, transcrição automática e salas de voz temporárias."',
  },
  econ: {
    channel: '# feira-e-economia',
    command: '/loja • /missoes',
    color: 'gold',
    title: '⛺ Feira Especial da Vila • Sua Bolsa: 2.450 moedas',
    body: 'Membros ganham moedas com <code>/diario</code>, <code>/missoes</code> e <code>/bau</code> para comprar cargos do servidor, títulos de perfil e Festival 2x XP.',
    fields: [
      ['🎭 Cargo VIP', '2.500 moedas (entrega auto)'],
      ['🏮 Festival 2x XP', 'Ativa bônus pro servidor inteiro'],
    ],
    buttons: [
      { label: '⛺ Feira da Vila', cls: 'primary' },
      { label: '🎭 Cargos do Servidor', cls: '' },
      { label: '🎒 Minha Bolsa', cls: 'success' },
    ],
    note: '"Economia real ligada ao servidor: bolsa, cofre, missões diárias, baús relâmpago e loja configurável."',
  },
};

function renderHeroDemo(key) {
  const body = document.getElementById('hero-sim-body');
  if (!body) return;

  document.querySelectorAll('[data-hero-demo]').forEach((b) => {
    b.classList.toggle('active', b.dataset.heroDemo === key);
  });

  if (key === 'pet') {
    body.innerHTML = `
      <div class="hero-art-stage" id="hero-stage">
        <img id="hero-live-gif" alt="" />
        <div class="stage-ribbon">
          <span class="stage-badge">🥚 /monstro • Exclusivo do Zelo</span>
          <span class="stage-badge live">● Pixel-Art ao vivo</span>
        </div>
      </div>
      <div class="hero-dialogue">
        <img class="hero-dialogue-avatar" src="/assets/vila-do-zelo-icone.jpg" alt="Zelo" />
        <div class="hero-dialogue-body">
          <strong>Zelo • Além de moderar, anima o chat</strong>
          <p>"Cada membro pode adotar seu próprio monstrinho com chalé, clima real, termas, feira e hibernação!"</p>
        </div>
      </div>
    `;
    setViewportGif(
      document.getElementById('hero-live-gif'),
      document.getElementById('hero-stage'),
      buildPreviewUrl({ action: 'idle' }),
      true
    );
    return;
  }

  const d = HERO_DEMOS[key] || HERO_DEMOS.mod;
  body.innerHTML = `
    <div class="dc-preview-stage">
      <div>
        <div class="dc-preview-channel">
          <span>${d.channel}</span>
          <code>${d.command}</code>
        </div>
        <div class="sim-msg" style="margin-top:12px;">
          <img class="sim-avatar" src="/assets/vila-do-zelo-icone.jpg" alt="Zelo" />
          <div style="flex:1;min-width:0;">
            <div class="sim-author">
              <strong>Zelo</strong>
              <span class="dc-app-tag">APP</span>
              <span style="font-size:0.72rem;color:var(--parchment-dim);">Agora mesmo</span>
            </div>
            <div class="dc-preview-embed ${d.color}">
              <strong class="e-title">${d.title}</strong>
              <div>${d.body}</div>
              <div class="dc-preview-fields">
                ${d.fields.map(([k, v]) => `<div class="dc-preview-field"><span>${k}</span><strong>${v}</strong></div>`).join('')}
              </div>
            </div>
            <div class="dc-preview-buttons">
              ${d.buttons.map((b) => `<span class="dc-fake-btn ${b.cls}">${b.label}</span>`).join('')}
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="hero-dialogue">
      <img class="hero-dialogue-avatar" src="/assets/vila-do-zelo-icone.jpg" alt="Zelo" />
      <div class="hero-dialogue-body">
        <strong>Zelo • Guardião Completo</strong>
        <p>${d.note}</p>
      </div>
    </div>
  `;
}

/* ==========================================================================
   3. CENTRAL INTERATIVA DOS 6 PILARES DO ZELO (#funcoes)
   ========================================================================== */

function buildDiscordPreviewHtml({ channel, command, color, title, body, fields = [], buttons = [] }) {
  return `
    <div class="dc-preview-stage">
      <div>
        <div class="dc-preview-channel">
          <span>${channel}</span>
          <code>${command}</code>
        </div>
        <div class="sim-msg" style="margin-top:12px;">
          <img class="sim-avatar" src="/assets/vila-do-zelo-icone.jpg" alt="Zelo" />
          <div style="flex:1;min-width:0;">
            <div class="sim-author">
              <strong>Zelo</strong>
              <span class="dc-app-tag">APP</span>
              <span style="font-size:0.72rem;color:var(--parchment-dim);">Prévia interativa</span>
            </div>
            <div class="dc-preview-embed ${color || ''}">
              <strong class="e-title">${title}</strong>
              <div>${body}</div>
              ${
                fields.length
                  ? `<div class="dc-preview-fields">${fields
                      .map(([k, v]) => `<div class="dc-preview-field"><span>${k}</span><strong>${v}</strong></div>`)
                      .join('')}</div>`
                  : ''
              }
            </div>
            ${
              buttons.length
                ? `<div class="dc-preview-buttons">${buttons
                    .map((b) => `<span class="dc-fake-btn ${b.cls || ''}">${b.label}</span>`)
                    .join('')}</div>`
                : ''
            }
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderChecklistHtml(title, items) {
  return `
    <span class="customizer-label">${title}</span>
    <div class="feature-checklist">
      ${items
        .map(
          ([t, d]) => `
        <div class="feature-check-item">
          <div>
            <strong>${t}</strong>
            <span>${d}</span>
          </div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderModule(modKey) {
  activeModule = modKey;
  document.querySelectorAll('.landmark-card').forEach((card) => {
    const isAct = card.dataset.module === modKey;
    card.classList.toggle('active', isAct);
    card.setAttribute('aria-selected', isAct ? 'true' : 'false');
  });

  const titleEl = document.getElementById('mod-title');
  const descEl = document.getElementById('mod-desc');
  const cmdEl = document.getElementById('mod-cmd');
  const visualEl = document.getElementById('mod-visual');
  const actionsEl = document.getElementById('mod-actions');
  const detailsEl = document.getElementById('mod-details');
  const noteEl = document.getElementById('mod-note');

  if (modKey === 'protecao') {
    titleEl.textContent = '🛡️ Proteção & Moderação';
    descEl.textContent = 'Defesa automática contra raids, spam e links + ficha interativa de punições e limpeza avançada.';
    cmdEl.textContent = '/mod • /limpar • /painel';

    const scenarios = {
      raid: {
        channel: '# alertas-staff',
        command: 'Anti-Raid Ativo',
        color: 'red',
        title: '🚨 Alerta Anti-Raid — 7 entradas em 12 segundos',
        body: 'Detectei uma onda suspeita de contas entrando juntas. Clique abaixo para trancar os canais de texto na hora.',
        fields: [['Contas suspeitas', '7 detectadas'], ['Tempo de resposta', '11ms']],
        buttons: [{ label: '🔒 Trancar Servidor', cls: 'danger' }, { label: '🔓 Liberar Canais', cls: 'success' }],
        note: '🛡️ O Anti-Raid protege sem bloquear membros reais à toa — você decide o lockdown com 1 clique.',
      },
      mod: {
        channel: '# moderacao',
        command: '/mod @usuario',
        color: 'gold',
        title: '⚖️ Ficha de Moderação • @usuario',
        body: 'Veja todo o histórico de advertências e aplique castigo, expulsão ou banimento direto por botões.',
        fields: [['Infrações', '2 avisos ativos'], ['Conta criada', 'há 14 dias']],
        buttons: [{ label: '⚠️ Advertir', cls: 'primary' }, { label: '🔇 Castigo 10m', cls: '' }, { label: '🔨 Banir', cls: 'danger' }],
        note: '⚖️ Tudo fica salvo automaticamente no SQLite e no canal de auditoria do servidor.',
      },
      limpar: {
        channel: '# chat-geral',
        command: '/limpar quantidade:150',
        color: 'green',
        title: '🧹 Limpeza Inteligente Concluída',
        body: 'Removi <strong>150 mensagens</strong> preservando mensagens fixadas e salvei o registro <code>.txt</code> nos logs.',
        fields: [['Filtros', 'Só bots / links / usuário'], ['Limite', 'Até 500 mensagens']],
        buttons: [{ label: '🧹 10 msgs', cls: '' }, { label: '🤖 Só bots', cls: 'primary' }, { label: '🔗 Só links', cls: '' }],
        note: '🧹 Digitar só /limpar ou !limpar sem número já abre o menu rápido com botões!',
      },
    };

    const show = (k) => {
      visualEl.innerHTML = buildDiscordPreviewHtml(scenarios[k]);
      noteEl.innerHTML = scenarios[k].note;
    };

    actionsEl.innerHTML = `
      <button type="button" class="btn btn-danger" data-sub="raid" style="padding:8px 13px;font-size:0.82rem;">🚨 Simular Anti-Raid</button>
      <button type="button" class="btn btn-lantern" data-sub="mod" style="padding:8px 13px;font-size:0.82rem;">⚖️ Ver /mod</button>
      <button type="button" class="btn btn-moss" data-sub="limpar" style="padding:8px 13px;font-size:0.82rem;">🧹 Ver /limpar</button>
    `;
    actionsEl.querySelectorAll('[data-sub]').forEach((b) => b.addEventListener('click', () => show(b.dataset.sub)));

    detailsEl.innerHTML = renderChecklistHtml('Incluído no Módulo de Segurança', [
      ['🛡️ Escudo Anti-Raid', 'Detecta entradas em massa e envia botão de tranca geral imediata.'],
      ['🔗 Anti-Link, Anti-Flood e Palavras', 'Bloqueia convites externos, spam e termos proibidos configuráveis.'],
      ['⚖️ Ficha /mod com Histórico', 'Advertir, castigar, expulsar e banir com registro completo em SQLite.'],
      ['🧹 /limpar até 500 mensagens', 'Filtros combináveis, proteção a fixadas e transcrição em .txt.'],
    ]);
    show('raid');
    return;
  }

  if (modKey === 'suporte') {
    titleEl.textContent = '🎫 Chamados & Salas de Voz Temporárias';
    descEl.textContent = 'Atendimento privado para membros e canais de voz que se criam e se limpam sozinhos.';
    cmdEl.textContent = '/chamado • /painel';

    const scenarios = {
      ticket: {
        channel: '# suporte',
        command: 'Painel de Chamados',
        color: 'primary',
        title: '🎫 Central de Atendimento',
        body: 'Precisa falar com a equipe? Clique no botão abaixo para abrir um canal privado só entre você e os moderadores.',
        fields: [['Transcrição', 'Salva tudo em .txt'], ['Cargo Staff', 'Notificado na hora']],
        buttons: [{ label: '🎫 Abrir Chamado', cls: 'primary' }],
        note: '🎫 Ao fechar o ticket, o Zelo envia o arquivo .txt com toda a conversa no canal de registros.',
      },
      voz: {
        channel: '🔊 + Criar Sala',
        command: 'Voz Temporária',
        color: 'green',
        title: '🎙️ Sala de @Mateus criada automaticamente!',
        body: 'Assim que alguém entra no canal gatilho, o Zelo cria uma sala exclusiva com permissões pro criador — e apaga quando ficar vazia.',
        fields: [['Controle', 'Renomear e limitar vagas'], ['Limpeza', 'Automática ao sair']],
        buttons: [{ label: '🔒 Trancar Sala', cls: '' }, { label: '👥 Limite de Vagas', cls: 'primary' }],
        note: '🎙️ Acaba com servidores lotados de 20 canais de voz vazios!',
      },
    };

    const show = (k) => {
      visualEl.innerHTML = buildDiscordPreviewHtml(scenarios[k]);
      noteEl.innerHTML = scenarios[k].note;
    };

    actionsEl.innerHTML = `
      <button type="button" class="btn btn-sapphire" data-sub="ticket" style="padding:8px 13px;font-size:0.82rem;">🎫 Ver Chamados</button>
      <button type="button" class="btn btn-moss" data-sub="voz" style="padding:8px 13px;font-size:0.82rem;">🎙️ Ver Voz Temporária</button>
    `;
    actionsEl.querySelectorAll('[data-sub]').forEach((b) => b.addEventListener('click', () => show(b.dataset.sub)));

    detailsEl.innerHTML = renderChecklistHtml('Incluído em Atendimento & Voz', [
      ['🎫 Tickets com 1 Clique', 'Botão de abrir, assumir atendimento e encerrar sem digitar comando.'],
      ['📄 Transcrição Automática (.txt)', 'Gera arquivo completo do atendimento e arquiva nos logs.'],
      ['🎙️ Salas de Voz Dinâmicas', 'Cria sala ao entrar no canal gatilho e exclui assim que esvazia.'],
      ['⭐ Mural de Estrelas', 'Mensagens com 3+ ⭐ vão direto para o canal de destaques.'],
    ]);
    show('ticket');
    return;
  }

  if (modKey === 'automacao') {
    titleEl.textContent = '⚙️ Automação & Painel Web';
    descEl.textContent = 'Personalize prefixo, respostas automáticas, boas-vindas, anúncios em Embed e agendamentos.';
    cmdEl.textContent = '/painel • /prefixo • /anunciar';

    visualEl.innerHTML = buildDiscordPreviewHtml({
      channel: '# boas-vindas',
      command: 'Automação Ativa',
      color: 'gold',
      title: '🏡 Boas-vindas + Prefixo Próprio + Painel Web',
      body: 'Novos membros recebem cartão personalizado + AutoRole automático. Administradores configuram tudo pelo navegador com backup <code>.json</code>.',
      fields: [['Prefixo', 'Personalizável (ex: !, z!, ?)'], ['Anúncios', 'Editor visual com prévia']],
      buttons: [{ label: '⚙️ Abrir Painel Web', cls: 'primary' }, { label: '⬇️ Backup .json', cls: '' }],
    });

    actionsEl.innerHTML = `
      <a href="/painel" class="btn btn-lantern" style="padding:8px 14px;font-size:0.83rem;">⚙️ Abrir Painel Web agora</a>
    `;

    detailsEl.innerHTML = renderChecklistHtml('Tudo Configurável pelo Site ou Discord', [
      ['✏️ Prefixo por Servidor (/prefixo)', 'Funciona com comandos / e também com prefixo personalizado (!limpar, !ajuda...).'],
      ['🤖 Respostas Automáticas & Agenda', 'Responde gatilhos (ex: ip, regras) e envia avisos recorrentes no horário.'],
      ['📣 Construtor de Anúncios', 'Monte Embeds com cor, imagem e prévia real antes de publicar no canal.'],
      ['🎂 Aniversários & Resumo Semanal', 'Parabeniza membros automaticamente e resume os destaques da semana.'],
    ]);
    noteEl.innerHTML = '⚙️ Tudo que você salva no Painel Web aplica instantaneamente no bot sem reiniciar nada.';
    return;
  }

  if (modKey === 'economia') {
    titleEl.textContent = '🪙 Economia, Loja & Missões';
    descEl.textContent = 'Sistema econômico completo ligado a cargos do servidor, missões diárias e eventos relâmpago.';
    cmdEl.textContent = '/diario • /banco • /loja • /missoes';

    visualEl.innerHTML = buildDiscordPreviewHtml({
      channel: '# economia',
      command: '/missoes',
      color: 'gold',
      title: '📜 Quadro de Missões Diárias • +400 moedas',
      body: '✅ Conversar no chat (10/10)<br/>✅ Movimentar o Tesouro (/diario ou /apostar)<br/>✅ Interagir com a comunidade',
      fields: [['Tesouro (/banco)', 'Bolsa + Cofre seguro'], ['Baús (/bau)', 'Corrida de moedas no chat']],
      buttons: [{ label: '🎁 Resgatar +400 Moedas', cls: 'success' }, { label: '⛺ Abrir /loja', cls: 'primary' }],
    });

    actionsEl.innerHTML = `
      <a href="/painel" class="btn btn-lantern" style="padding:8px 14px;font-size:0.83rem;">⛺ Criar Itens da Loja no Painel</a>
    `;

    detailsEl.innerHTML = renderChecklistHtml('Economia Viva no Servidor', [
      ['☀️ /diario com Sequência', 'Recompensa diária crescente com bônus de evolução coletiva.'],
      ['🏛️ /banco e /pagar', 'Guarde moedas no cofre, transfira para amigos ou aposte em /apostar.'],
      ['⛺ /loja de Cargos & Poderes', 'Admins cadastram cargos compráveis + itens nativos (2x XP, títulos, Festival Global).'],
      ['🎁 /bau e Eventos Relâmpago', 'Baús de moedas aparecem em chats movimentados premiando quem está online.'],
    ]);
    noteEl.innerHTML = '🪙 As mesmas moedas da economia servem tanto na loja de cargos quanto na Feira dos Monstrinhos!';
    return;
  }

  if (modKey === 'comunidade') {
    titleEl.textContent = '🎉 Comunidade, Níveis & Minigames';
    descEl.textContent = 'Mantenha o chat ativo com XP por cargo, sorteios, enquetes, jogos clicáveis e comandos sociais.';
    cmdEl.textContent = '/perfil • /sorteio • /velha • /casar';

    visualEl.innerHTML = buildDiscordPreviewHtml({
      channel: '# diversao',
      command: '/velha • /ship • /sorteio',
      color: 'green',
      title: '🎮 Minigames Clicáveis + Reações Inteligentes',
      body: 'Jogue <strong>Jogo da Velha (3×3 contra amigo ou IA)</strong>, <strong>Jokenpô</strong>, <strong>Trivia (/perguntas)</strong> e <strong>Forca</strong> direto por botões — além de <code>/casar</code>, <code>/ship</code> visual, <code>/afk</code> e <code>/lembrar</code>.',
      fields: [['Níveis & XP', 'Cargos automáticos por nível'], ['Reações', '🔖 Salva na DM • 👏 +5 XP']],
      buttons: [{ label: '❌ Jogo da Velha', cls: 'primary' }, { label: '🎉 Participar do Sorteio', cls: 'success' }],
    });

    actionsEl.innerHTML = `
      <a href="#comandos" class="btn btn-sapphire" style="padding:8px 14px;font-size:0.83rem;">📜 Ver todos os 42 comandos</a>
    `;

    detailsEl.innerHTML = renderChecklistHtml('Tudo para Engajar Membros', [
      ['📈 Níveis, Ranking & /perfil', 'Cartão personalizado com cores, títulos, reputação e cargos por nível.'],
      ['🎁 /sorteio e /enquete', 'Sorteios persistentes (sobrevivem a reinícios) e votações com botões.'],
      ['🎮 Minigames no Chat', '/velha (vs amigo/IA), /jokenpo, /perguntas, /forca, /casar e /ship PNG.'],
      ['✨ Reações Inteligentes', '🔖 envia cópia da mensagem na DM; 👏 dá +5 XP bônus para quem mandou bem.'],
    ]);
    noteEl.innerHTML = '🎉 Todo comando principal também abre um menu interativo se digitado sem argumentos!';
    return;
  }

  // 6. Bônus exclusivo: /monstro (com motor Pixel-Art real!)
  titleEl.textContent = '🥚 Monstrinhos Vivos (/monstro)';
  descEl.textContent = 'Diferencial exclusivo do Zelo: cada membro cria e cuida do seu monstrinho em Pixel-Art com nome e foto próprios.';
  cmdEl.textContent = '/monstro';

  visualEl.innerHTML = `
    <div class="pixel-viewport" id="mod-pet-vp">
      <img id="mod-pet-gif" alt="" />
      <div class="vp-loader">Renderizando Pixel-Art...</div>
    </div>
  `;

  actionsEl.innerHTML = `
    <button type="button" class="btn btn-lantern" data-mact="idle" style="padding:8px 12px;font-size:0.82rem;">🏡 Chalé</button>
    <button type="button" class="btn btn-moss" data-mact="eat" style="padding:8px 12px;font-size:0.82rem;">🍲 Fogão</button>
    <button type="button" class="btn btn-sapphire" data-mact="bath" style="padding:8px 12px;font-size:0.82rem;">♨️ Termas</button>
    <button type="button" class="btn btn-timber" data-mact="sleep" style="padding:8px 12px;font-size:0.82rem;">🌙 Dormir</button>
    <button type="button" class="btn btn-timber" data-mact="drive_home" style="padding:8px 12px;font-size:0.82rem;">🪵 Charrete</button>
  `;

  detailsEl.innerHTML = renderChecklistHtml('Exclusivo no Zelo', [
    ['🎭 Perfil Próprio no Chat', 'Depois de adotar, aparece no servidor com o nome e a foto do próprio monstrinho.'],
    ['🌦️ Clima & Horário Real', 'Amanhecer, dia, tarde, noite e chuva mudam os cenários em tempo real.'],
    ['⛺ Feira, Praça e Expedições', '5 barracas de itens, 4 brincadeiras e 3 expedições com cenários próprios.'],
    ['🐻❄️ Vida Própria & Hibernação', 'Nunca morre: se ficar em estado crítico, hiberna na toca de inverno até acordar.'],
  ]);

  const gif = document.getElementById('mod-pet-gif');
  const vp = document.getElementById('mod-pet-vp');
  setViewportGif(gif, vp, buildPreviewUrl({ action: 'idle' }));
  actionsEl.querySelectorAll('[data-mact]').forEach((b) => {
    b.addEventListener('click', () => {
      setViewportGif(gif, vp, buildPreviewUrl({ action: b.dataset.mact }));
    });
  });
  noteEl.innerHTML = '🥚 Funciona tanto nos canais do servidor quanto no Privado (DM) e sincroniza os status ao vivo!';
}

/* ==========================================================================
   4. DADOS REAIS DA API (/api/public/info & /api/public/commands)
   ========================================================================== */

function renderCommands() {
  const grid = document.getElementById('cmd-grid');
  const query = (document.getElementById('cmd-search')?.value || '').trim().toLowerCase();

  const filtered = allCommands.filter((cmd) => {
    const matchCat = activeCategory === 'todos' || cmd.category === activeCategory;
    const matchText =
      !query ||
      cmd.name.toLowerCase().includes(query) ||
      cmd.description.toLowerCase().includes(query);
    return matchCat && matchText;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="cmd-item"><code>Nenhum resultado</code><p>Nenhum comando encontrado para "${escapeHtml(query)}".</p></div>`;
    return;
  }

  grid.innerHTML = filtered
    .map(
      (cmd) => `
      <button type="button" class="cmd-item" data-copy="/${escapeHtml(cmd.name)}" title="Clique para copiar /${escapeHtml(cmd.name)}">
        <div class="cmd-item-head">
          <code>/${escapeHtml(cmd.name)}</code>
          <span class="cmd-item-cat">${escapeHtml(cmd.category)}</span>
        </div>
        <p>${escapeHtml(cmd.description)}</p>
      </button>`
    )
    .join('');

  grid.querySelectorAll('[data-copy]').forEach((el) => {
    el.addEventListener('click', () => {
      const text = el.dataset.copy;
      navigator.clipboard?.writeText(text).catch(() => {});
      showToast(`📋 Copiado: ${text}`);
    });
  });
}

async function loadPublicData() {
  try {
    const [infoRes, cmdRes] = await Promise.all([
      fetch('/api/public/info'),
      fetch('/api/public/commands'),
    ]);

    if (infoRes.ok) {
      const data = await infoRes.json();
      const setTxt = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.textContent = Number(val || 0).toLocaleString('pt-BR');
      };
      setTxt('stat-guilds', data.stats?.guilds);
      setTxt('stat-commands', data.stats?.commands);
      setTxt('stat-pets', data.stats?.petsCount);

      const invite = data.inviteUrl || '#';
      for (const id of ['invite-btn-nav', 'invite-btn-hero', 'invite-btn-card']) {
        const btn = document.getElementById(id);
        if (btn && invite !== '#configurar-client-id') btn.href = invite;
      }
    }

    if (cmdRes.ok) {
      const cmdData = await cmdRes.json();
      allCommands = cmdData.commands || [];
      renderCommands();
    }
  } catch {
    // Fallback silencioso
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initContinuousVillageWorld();
  initScrollChoreography();
  renderHeroDemo('mod');
  renderModule('protecao');

  document.querySelectorAll('.atmo-btn').forEach((btn) => {
    btn.addEventListener('click', () => setAtmosphere(btn.dataset.atmo));
  });

  document.querySelectorAll('[data-hero-demo]').forEach((btn) => {
    btn.addEventListener('click', () => renderHeroDemo(btn.dataset.heroDemo));
  });

  document.querySelectorAll('.landmark-card').forEach((card) => {
    card.addEventListener('click', () => renderModule(card.dataset.module));
  });

  document.getElementById('cmd-search')?.addEventListener('input', renderCommands);
  document.querySelectorAll('.cmd-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.cmd-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      activeCategory = pill.dataset.cat;
      renderCommands();
    });
  });

  loadPublicData();
});
