/* ==========================================================================
   VILA DO ZELO — Motor Contínuo de Scroll-Parallax, Céu Vivo & Mapa da Vila
   ========================================================================== */

let allCommands = [];
let activeCategory = 'todos';
let shopCatalog = [];
let activePlace = 'chale';
let activeStall = 'comida';
let activeAtmo = 'noite';

// Estado contínuo suavizado do scroll (lerp para movimento cinematográfico sem trancos)
const scrollState = {
  targetY: 0,
  smoothY: 0,
  velocity: 0,
  progress: 0,
};

// Estado vivo do Monstrinho jogável no site
const demoPet = {
  color: 'azul',
  hat: 'none',
  outfit: 'lenco',
  eyewear: 'none',
  bg: 'quarto',
  action: 'idle',
  foodId: 'food_maca',
  hunger: 76,
  energy: 82,
  happiness: 94,
  hygiene: 88,
};

const COLOR_SWATCHES = [
  { key: 'azul', label: 'Azul Safira', hex: '#3b82f6' },
  { key: 'rosa', label: 'Rosa Chiclete', hex: '#ec4899' },
  { key: 'verde', label: 'Verde Menta', hex: '#10b981' },
  { key: 'roxo', label: 'Roxo Galáxia', hex: '#8b5cf6' },
  { key: 'laranja', label: 'Laranja Solar', hex: '#f97316' },
  { key: 'dourado', label: 'Dourado Real', hex: '#f59e0b' },
];

const HAT_CHOICES = [
  { key: 'none', label: 'Sem Chapéu' },
  { key: 'coroa', label: '👑 Coroa' },
  { key: 'mago', label: '🧙 Mago' },
  { key: 'sapo', label: '🐸 Sapinho' },
  { key: 'pirata', label: '🏴‍☠️ Pirata' },
];

const OUTFIT_CHOICES = [
  { key: 'lenco', label: '🧣 Lenço' },
  { key: 'capa', label: '🦸 Capa' },
  { key: 'moletom', label: '🧥 Casaco' },
  { key: 'armadura', label: '🛡️ Armadura' },
  { key: 'asas', label: '🦋 Asas' },
];

const BG_CHOICES = [
  { key: 'quarto', label: '🏡 Chalé' },
  { key: 'floresta', label: '🌲 Bosque' },
  { key: 'neve', label: '❄️ Neve' },
  { key: 'gamer', label: '⚙️ Oficina' },
  { key: 'espaco', label: '🔭 Estrelas' },
];

const HERO_SCENES = {
  idle: {
    tag: '🏡 Chalé da Vila',
    line: '"Este é o chalé de madeira de cada morador — a janela muda sozinha com o horário e o clima real!"',
  },
  eat: {
    tag: '🔥 Fogão a Lenha',
    line: '"Na cozinha do chalé você serve maçãs, pizza no forno a lenha, bolo dourado ou poções estreladas."',
  },
  bath: {
    tag: '♨️ Termas da Vila',
    line: '"Se o monstrinho se sujar brincando na lama, um banho quentinho na tina de madeira resolve na hora!"',
  },
  drive_home: {
    tag: '🪵 Charrete da Vila',
    line: '"Ao sair da Feira da Vila, ele volta de charrete pelas ruazinhas iluminadas até o chalé."',
  },
};

const STALL_META = {
  comida: { label: '🍎 Quitanda', action: 'market_comida', cats: ['comida'] },
  roupa: { label: '👑 Alfaiate', action: 'market_roupa', cats: ['chapeu', 'roupa'] },
  quarto: { label: '🪵 Marcenaria', action: 'market_quarto', cats: ['decor', 'brinquedo'] },
  cenario: { label: '🗺️ Cartógrafo', action: 'market_cenario', cats: ['cenario'] },
  estilo: { label: '🧪 Tinturaria', action: 'market_estilo', cats: ['oculos', 'cor'] },
};

const ATMO_LABELS = {
  manha: 'Manhã dourada na Vila do Zelo • Pássaros acordando',
  tarde: 'Pôr do sol sobre a Vila do Zelo • Brisa calma',
  noite: 'Noite calma na Vila do Zelo • Vagalumes acesos',
  chuva: 'Chuva mansa na Vila do Zelo • Lampiões quentes',
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function buildPreviewUrl(overrides = {}) {
  const s = { ...demoPet, ...overrides };
  const params = new URLSearchParams({
    color: s.color,
    hat: s.hat,
    outfit: s.outfit,
    eyewear: s.eyewear,
    bg: s.bg,
    action: s.action,
    foodId: s.foodId || 'food_maca',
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
   1. MOTOR CONTÍNUO DE SCROLL-PARALLAX + CÉU VIVO (60FPS SEM CORTES!)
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

  // Detecta o horário real do visitante no primeiro carregamento
  const hr = new Date().getHours();
  if (hr >= 6 && hr < 12) setAtmosphere('manha');
  else if (hr >= 12 && hr < 18) setAtmosphere('tarde');
  else setAtmosphere('noite');

  function frame(ts) {
    // Interpolação suave do scroll (movimento orgânico contínuo!)
    const prevY = scrollState.smoothY;
    scrollState.smoothY += (scrollState.targetY - scrollState.smoothY) * 0.095;
    scrollState.velocity = scrollState.smoothY - prevY;

    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const p = Math.max(0, Math.min(1, scrollState.smoothY / maxScroll));
    scrollState.progress = p;
    rootStyle.setProperty('--scroll-p', p.toFixed(4));

    // Parallax contínuo de aproximação para dentro da Vila (câmera caminhando pela rua!)
    if (layerFar) {
      const farScale = 1 + p * 0.07;
      const farY = p * 28;
      const farX = -p * 18;
      layerFar.style.transform = `translate3d(calc(-50% + ${farX.toFixed(1)}px), ${farY.toFixed(1)}px, 0) scale(${farScale.toFixed(4)})`;
    }
    if (layerMid) {
      const midScale = 1 + p * 0.16;
      const midY = p * 56;
      const midX = p * 26;
      layerMid.style.transform = `translate3d(calc(-50% + ${midX.toFixed(1)}px), ${midY.toFixed(1)}px, 0) scale(${midScale.toFixed(4)})`;
    }
    if (layerFront) {
      const frontScale = 1 + p * 0.24;
      const frontY = p * 88;
      const frontX = -p * 34;
      layerFront.style.transform = `translate3d(calc(-50% + ${frontX.toFixed(1)}px), ${frontY.toFixed(1)}px, 0) scale(${frontScale.toFixed(4)})`;
    }

    // Hero desliza com leve profundidade diferencial ao sair do Portão
    if (heroCopy && heroFrame && window.innerWidth > 1024) {
      const heroShift = Math.min(1, scrollState.smoothY / Math.max(420, window.innerHeight * 0.85));
      heroCopy.style.transform = `translate3d(0, ${(heroShift * -24).toFixed(1)}px, 0)`;
      heroFrame.style.transform = `translate3d(0, ${(heroShift * -10).toFixed(1)}px, 0)`;
    }

    // Desenho do céu vivo reagindo ao scroll!
    ctx.clearRect(0, 0, w, h);

    // Lua crescente (ou Sol suave) navegando no céu conforme você caminha na vila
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

    // Estrelas com parallax vertical sutil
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

    // Vagalumes dourados que reagem à velocidade do scroll como se você passasse por eles!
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

    // Chuva mansa quando ativada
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

/* ==========================================================================
   2. REVEAL SUAVE NO SCROLL + TRILHA DE WAYPOINTS LATERAL
   ========================================================================== */

function initScrollChoreography() {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
        }
      }
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );

  document.querySelectorAll('.reveal-block').forEach((el) => revealObserver.observe(el));

  // Waypoints ativos conforme a seção visível
  const sections = Array.from(document.querySelectorAll('[data-section]'));
  const dots = Array.from(document.querySelectorAll('.journey-dot'));

  const waypointObserver = new IntersectionObserver(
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

  sections.forEach((sec) => waypointObserver.observe(sec));
}

/* ==========================================================================
   3. HERO QUICK-PREVIEW INTERATIVO
   ========================================================================== */

function initHeroWindow() {
  const gif = document.getElementById('hero-live-gif');
  const stage = document.getElementById('hero-stage');
  const tag = document.getElementById('hero-scene-tag');
  const line = document.getElementById('hero-zelo-line');

  // Carrega a cena inicial com shimmer suave (nunca exibe ícone quebrado!)
  setViewportGif(gif, stage, buildPreviewUrl({ action: 'idle' }), true);

  document.querySelectorAll('[data-hero-scene]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.heroScene;
      const meta = HERO_SCENES[action] || HERO_SCENES.idle;
      document.querySelectorAll('[data-hero-scene]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (tag) tag.textContent = meta.tag;
      if (line) line.textContent = meta.line;
      setViewportGif(gif, stage, buildPreviewUrl({ action, foodId: 'food_pizza' }), true);
    });
  });
}

/* ==========================================================================
   4. MAPA INTERATIVO DA VILA (5 LUGARES JOGÁVEIS)
   ========================================================================== */

function renderPlace(place) {
  activePlace = place;
  document.querySelectorAll('.landmark-card').forEach((card) => {
    const isAct = card.dataset.place === place;
    card.classList.toggle('active', isAct);
    card.setAttribute('aria-selected', isAct ? 'true' : 'false');
  });

  const titleEl = document.getElementById('place-title');
  const descEl = document.getElementById('place-desc');
  const cmdEl = document.getElementById('place-cmd');
  const actionsEl = document.getElementById('place-actions');
  const controlsEl = document.getElementById('place-controls');
  const noteEl = document.getElementById('place-note');
  const gifEl = document.getElementById('place-gif');
  const vpEl = document.getElementById('place-viewport');

  if (place === 'chale') {
    titleEl.textContent = '🏡 Chalé do Monstrinho';
    descEl.textContent = 'Interaja de verdade: troque cor, chapéu, traje e cenário ou cuide dele ao vivo.';
    cmdEl.textContent = '/monstro';

    actionsEl.innerHTML = `
      <button type="button" class="btn btn-moss" data-pet-act="eat" style="padding:8px 13px;font-size:0.83rem;">🍲 Comer</button>
      <button type="button" class="btn btn-sapphire" data-pet-act="bath" style="padding:8px 13px;font-size:0.83rem;">♨️ Termas</button>
      <button type="button" class="btn btn-timber" data-pet-act="sleep" style="padding:8px 13px;font-size:0.83rem;">🌙 Dormir</button>
      <button type="button" class="btn btn-lantern" data-pet-act="pet" style="padding:8px 13px;font-size:0.83rem;">💙 Carinho</button>
      <button type="button" class="btn btn-timber" data-pet-act="hibernate" style="padding:8px 13px;font-size:0.83rem;">🐻 Hibernar</button>
      <button type="button" class="btn btn-ghost" data-pet-act="idle" style="padding:8px 13px;font-size:0.83rem;">🏡 Chalé</button>
    `;

    controlsEl.innerHTML = `
      <div class="pet-stat-bars">
        <div class="pet-stat">
          <div class="pet-stat-head"><span>🍲 Fome</span><span id="bar-txt-hunger">${demoPet.hunger}%</span></div>
          <div class="pet-bar-track"><div id="bar-fill-hunger" class="pet-bar-fill fome" style="width:${demoPet.hunger}%"></div></div>
        </div>
        <div class="pet-stat">
          <div class="pet-stat-head"><span>⚡ Energia</span><span id="bar-txt-energy">${demoPet.energy}%</span></div>
          <div class="pet-bar-track"><div id="bar-fill-energy" class="pet-bar-fill energia" style="width:${demoPet.energy}%"></div></div>
        </div>
        <div class="pet-stat">
          <div class="pet-stat-head"><span>💖 Humor</span><span id="bar-txt-happiness">${demoPet.happiness}%</span></div>
          <div class="pet-bar-track"><div id="bar-fill-happiness" class="pet-bar-fill humor" style="width:${demoPet.happiness}%"></div></div>
        </div>
        <div class="pet-stat">
          <div class="pet-stat-head"><span>🫧 Higiene</span><span id="bar-txt-hygiene">${demoPet.hygiene}%</span></div>
          <div class="pet-bar-track"><div id="bar-fill-hygiene" class="pet-bar-fill higiene" style="width:${demoPet.hygiene}%"></div></div>
        </div>
      </div>

      <div class="customizer-row">
        <span class="customizer-label">Pelagem</span>
        <div class="swatch-row">
          ${COLOR_SWATCHES.map(
            (c) => `<button type="button" class="swatch-btn ${demoPet.color === c.key ? 'active' : ''}" data-pick-color="${c.key}" style="background:${c.hex}" title="${c.label}"></button>`
          ).join('')}
        </div>
      </div>

      <div class="customizer-row">
        <span class="customizer-label">Chapéu</span>
        <div class="pill-choice-row">
          ${HAT_CHOICES.map(
            (h) => `<button type="button" class="pill-choice ${demoPet.hat === h.key ? 'active' : ''}" data-pick-hat="${h.key}">${h.label}</button>`
          ).join('')}
        </div>
      </div>

      <div class="customizer-row">
        <span class="customizer-label">Traje</span>
        <div class="pill-choice-row">
          ${OUTFIT_CHOICES.map(
            (o) => `<button type="button" class="pill-choice ${demoPet.outfit === o.key ? 'active' : ''}" data-pick-outfit="${o.key}">${o.label}</button>`
          ).join('')}
        </div>
      </div>

      <div class="customizer-row">
        <span class="customizer-label">Lugar do Chalé</span>
        <div class="pill-choice-row">
          ${BG_CHOICES.map(
            (b) => `<button type="button" class="pill-choice ${demoPet.bg === b.key ? 'active' : ''}" data-pick-bg="${b.key}">${b.label}</button>`
          ).join('')}
        </div>
      </div>
    `;

    bindChaleControls(gifEl, vpEl, noteEl);
    setViewportGif(gifEl, vpEl, buildPreviewUrl());
    noteEl.innerHTML = '🏡 Personalize o monstrinho ao lado ou clique nos botões de cuidado abaixo da cena!';
    return;
  }

  if (place === 'feira') {
    titleEl.textContent = '⛺ Feira da Vila';
    descEl.textContent = 'Cada barraca tem seu próprio cenário animado em Pixel-Art e itens permanentes.';
    cmdEl.textContent = '/monstro → ⛺ Feira';

    actionsEl.innerHTML = `
      ${Object.entries(STALL_META)
        .map(
          ([k, s]) =>
            `<button type="button" class="btn ${activeStall === k ? 'btn-lantern' : 'btn-timber'}" data-stall="${k}" style="padding:8px 12px;font-size:0.82rem;">${s.label}</button>`
        )
        .join('')}
      <button type="button" class="btn btn-moss" data-wagon="1" style="padding:8px 12px;font-size:0.82rem;">🪵 Voltar de Charrete</button>
    `;

    renderStallItems(controlsEl, activeStall);
    setViewportGif(gifEl, vpEl, buildPreviewUrl({ action: STALL_META[activeStall].action }));
    noteEl.innerHTML = '⛺ Troque de barraca para ver cada cenário artesanal da Feira ou teste a volta de <strong>🪵 Charrete</strong>!';

    actionsEl.querySelectorAll('[data-stall]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeStall = btn.dataset.stall;
        renderPlace('feira');
      });
    });

    actionsEl.querySelector('[data-wagon]')?.addEventListener('click', () => {
      setViewportGif(gifEl, vpEl, buildPreviewUrl({ action: 'drive_home' }));
      noteEl.innerHTML = '🪵 O monstrinho subiu na <strong>Charrete da Vila</strong> voltando pelas ruazinhas iluminadas até o chalé!';
    });
    return;
  }

  if (place === 'praca') {
    titleEl.textContent = '🎪 Praça & Taverna da Vila';
    descEl.textContent = '4 brincadeiras com cenários exclusivos e bônus diferentes de humor, XP e moedas.';
    cmdEl.textContent = '/monstro → 🎪 Praça';

    const games = [
      { key: 'play_futebol', label: '⚽ Campinho', desc: '+22 Humor • +16 XP • +18 moedas', note: '⚽ Golaço no Campinho da Praça com as casinhas da Vila ao fundo!' },
      { key: 'play_game', label: '🎲 Taverna', desc: '+20 Humor • +14 XP • +24 moedas', note: '🎲 Partida de tabuleiro mágico na Taverna de madeira — quase não suja!' },
      { key: 'play_pintar', label: '🎨 Ateliê', desc: '+16 Humor • +22 XP • Pouca energia', note: '🎨 Obra-prima pintada ao vivo no cavalete do Ateliê da Praça!' },
      { key: 'play_dancar', label: '🎵 Coreto', desc: '+28 Humor • +16 XP • +15 moedas', note: '🎵 Música sob as estrelas no Coreto da Vila com luzinhas festivas!' },
    ];

    actionsEl.innerHTML = games
      .map(
        (g, idx) =>
          `<button type="button" class="btn ${idx === 0 ? 'btn-lantern' : 'btn-timber'}" data-play-scene="${g.key}" style="padding:8px 13px;font-size:0.83rem;">${g.label}</button>`
      )
      .join('');

    controlsEl.innerHTML = `
      <span class="customizer-label">Atividades da Praça</span>
      <div style="display:grid;gap:8px;">
        ${games
          .map(
            (g) => `
          <div class="stall-item" style="cursor:pointer;" data-play-card="${g.key}">
            <strong>${g.label}</strong>
            <span class="stall-price">${g.desc}</span>
          </div>`
          )
          .join('')}
      </div>
    `;

    const pickGame = (key) => {
      const g = games.find((x) => x.key === key) || games[0];
      actionsEl.querySelectorAll('[data-play-scene]').forEach((b) => {
        b.className = `btn ${b.dataset.playScene === key ? 'btn-lantern' : 'btn-timber'}`;
        b.style.cssText = 'padding:8px 13px;font-size:0.83rem;';
      });
      setViewportGif(gifEl, vpEl, buildPreviewUrl({ action: key }));
      noteEl.innerHTML = g.note;
    };

    actionsEl.querySelectorAll('[data-play-scene]').forEach((b) => b.addEventListener('click', () => pickGame(b.dataset.playScene)));
    controlsEl.querySelectorAll('[data-play-card]').forEach((c) => c.addEventListener('click', () => pickGame(c.dataset.playCard)));
    pickGame('play_futebol');
    return;
  }

  if (place === 'porto') {
    titleEl.textContent = '🧭 Porto de Expedições';
    descEl.textContent = 'Parta do píer da Vila para desbravar 3 regiões cheias de moedas e comidas raras.';
    cmdEl.textContent = '/monstro → 🧭 Expedição';

    const dests = [
      { key: 'explore_menu', label: '⚓ Porto da Vila', loot: 'Escolha o destino', note: '⚓ O barco aguarda no píer de madeira da Vila do Zelo!' },
      { key: 'explore_floresta', label: '🌲 Bosque da Vila', loot: '20–45 moedas • 🍎 Comidas', note: '🌲 Vagalumes guiam o monstrinho pelo Bosque — encontrou +38 moedas e 1 Maçã Crocante!' },
      { key: 'explore_caverna', label: '💎 Mina de Cristal', loot: '45–85 moedas • 🧪 Poção', note: '💎 Cristais pulsantes iluminam o baú — encontrou +74 moedas e +28 XP!' },
      { key: 'explore_ilha', label: '🏝️ Enseada do Tesouro', loot: '70–130 moedas • 🎂 Raro', note: '🏝️ Cavou o X na areia da Enseada — encontrou +118 moedas e 1 Bolo Dourado!' },
    ];

    actionsEl.innerHTML = dests
      .map(
        (d, idx) =>
          `<button type="button" class="btn ${idx === 1 ? 'btn-lantern' : 'btn-timber'}" data-exp-scene="${d.key}" style="padding:8px 12px;font-size:0.82rem;">${d.label}</button>`
      )
      .join('');

    controlsEl.innerHTML = `
      <span class="customizer-label">Destinos de Aventura</span>
      <div style="display:grid;gap:8px;">
        ${dests
          .slice(1)
          .map(
            (d) => `
          <div class="stall-item" style="cursor:pointer;" data-exp-card="${d.key}">
            <strong>${d.label}</strong>
            <span class="stall-price">${d.loot}</span>
          </div>`
          )
          .join('')}
      </div>
    `;

    const pickExp = (key) => {
      const d = dests.find((x) => x.key === key) || dests[1];
      actionsEl.querySelectorAll('[data-exp-scene]').forEach((b) => {
        b.className = `btn ${b.dataset.expScene === key ? 'btn-lantern' : 'btn-timber'}`;
        b.style.cssText = 'padding:8px 12px;font-size:0.82rem;';
      });
      setViewportGif(gifEl, vpEl, buildPreviewUrl({ action: key }));
      noteEl.innerHTML = d.note;
    };

    actionsEl.querySelectorAll('[data-exp-scene]').forEach((b) => b.addEventListener('click', () => pickExp(b.dataset.expScene)));
    controlsEl.querySelectorAll('[data-exp-card]').forEach((c) => c.addEventListener('click', () => pickExp(c.dataset.expCard)));
    pickExp('explore_floresta');
    return;
  }

  if (place === 'torre') {
    titleEl.textContent = '🛡️ Torre do Guardião';
    descEl.textContent = 'Proteção real do servidor: Anti-Raid, AutoMod, Chamados, Voz Temporária e Painel Web.';
    cmdEl.textContent = '/painel & /mod';

    actionsEl.innerHTML = `
      <button type="button" class="btn btn-danger" data-shield="raid" style="padding:8px 13px;font-size:0.83rem;">⚔️ Simular Raid</button>
      <button type="button" class="btn btn-sapphire" data-shield="link" style="padding:8px 13px;font-size:0.83rem;">🔗 Bloquear Link</button>
      <button type="button" class="btn btn-timber" data-shield="flood" style="padding:8px 13px;font-size:0.83rem;">💬 Barrar Flood</button>
      <a href="/painel" class="btn btn-lantern" style="padding:8px 13px;font-size:0.83rem;">⚙️ Abrir Painel Real</a>
    `;

    controlsEl.innerHTML = `
      <span class="customizer-label">Registro ao Vivo da Torre</span>
      <div id="tower-log" style="display:flex;flex-direction:column;gap:8px;">
        <div class="stall-item"><strong>🛡️ Escudo Anti-Raid</strong><span class="stall-price" style="color:#8bf0b8;">ATIVO</span></div>
        <div class="stall-item"><strong>🔗 Filtro Anti-Link</strong><span class="stall-price" style="color:#8bf0b8;">ATIVO</span></div>
        <div class="stall-item"><strong>🎫 Chamados + Transcrição</strong><span class="stall-price" style="color:#8bf0b8;">PRONTO</span></div>
        <div class="stall-item"><strong>🎙️ Salas de Voz Temporárias</strong><span class="stall-price" style="color:#8bf0b8;">PRONTO</span></div>
      </div>
    `;

    setViewportGif(gifEl, vpEl, buildPreviewUrl({ action: 'idle', bg: 'castelo', outfit: 'armadura', hat: 'coroa' }));
    noteEl.innerHTML = '🛡️ Clique em um teste acima para ver como o Zelo defende os portões da sua comunidade em milissegundos.';

    const tests = {
      raid: '🚨 <strong>Anti-Raid disparado (11ms):</strong> 7 contas suspeitas entraram juntas — alerta enviado à equipe com botão de tranca geral!',
      link: '🔗 <strong>Convite bloqueado (9ms):</strong> Link externo de <code>@invasor</code> removido silenciosamente e registrado no canal de auditoria.',
      flood: '🔇 <strong>Anti-Flood acionado:</strong> 6 mensagens repetidas bloqueadas — membro silenciado por 5 minutos automaticamente.',
    };

    actionsEl.querySelectorAll('[data-shield]').forEach((b) => {
      b.addEventListener('click', () => {
        noteEl.innerHTML = tests[b.dataset.shield];
        showToast('🛡️ Ação registrada nos logs da Torre!');
      });
    });
  }
}

function renderStallItems(container, stallKey) {
  const meta = STALL_META[stallKey] || STALL_META.comida;
  const filtered = shopCatalog.filter((it) => meta.cats.includes(it.category));
  container.innerHTML = `
    <span class="customizer-label">Itens reais desta barraca (${filtered.length})</span>
    <div class="stall-items-list">
      ${filtered
        .map(
          (it) => `
        <div class="stall-item">
          <strong>${it.emoji} ${escapeHtml(it.name)}</strong>
          <span class="stall-price">${Number(it.price).toLocaleString('pt-BR')} 🪙</span>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function bindChaleControls(gifEl, vpEl, noteEl) {
  const updateBars = () => {
    for (const k of ['hunger', 'energy', 'happiness', 'hygiene']) {
      const txt = document.getElementById(`bar-txt-${k}`);
      const fill = document.getElementById(`bar-fill-${k}`);
      if (txt) txt.textContent = `${demoPet[k]}%`;
      if (fill) fill.style.width = `${demoPet[k]}%`;
    }
  };

  document.querySelectorAll('[data-pick-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      demoPet.color = btn.dataset.pickColor;
      document.querySelectorAll('[data-pick-color]').forEach((b) => b.classList.toggle('active', b === btn));
      setViewportGif(gifEl, vpEl, buildPreviewUrl());
    });
  });

  document.querySelectorAll('[data-pick-hat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      demoPet.hat = btn.dataset.pickHat;
      document.querySelectorAll('[data-pick-hat]').forEach((b) => b.classList.toggle('active', b === btn));
      setViewportGif(gifEl, vpEl, buildPreviewUrl());
    });
  });

  document.querySelectorAll('[data-pick-outfit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      demoPet.outfit = btn.dataset.pickOutfit;
      document.querySelectorAll('[data-pick-outfit]').forEach((b) => b.classList.toggle('active', b === btn));
      setViewportGif(gifEl, vpEl, buildPreviewUrl());
    });
  });

  document.querySelectorAll('[data-pick-bg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      demoPet.bg = btn.dataset.pickBg;
      demoPet.action = 'idle';
      document.querySelectorAll('[data-pick-bg]').forEach((b) => b.classList.toggle('active', b === btn));
      setViewportGif(gifEl, vpEl, buildPreviewUrl());
      noteEl.innerHTML = '🗺️ Cenário do chalé atualizado ao vivo!';
    });
  });

  document.querySelectorAll('[data-pet-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.petAct;
      demoPet.action = act;
      if (act === 'eat') {
        demoPet.foodId = ['food_maca', 'food_pizza', 'food_bolo', 'food_pocao'][Math.floor(Math.random() * 4)];
        demoPet.hunger = clamp(demoPet.hunger + 18);
        demoPet.happiness = clamp(demoPet.happiness + 6);
        noteEl.innerHTML = '🔥 Servindo no <strong>Fogão a Lenha do Chalé</strong>! Fome subiu na hora.';
      } else if (act === 'bath') {
        demoPet.hygiene = 100;
        demoPet.happiness = clamp(demoPet.happiness + 8);
        noteEl.innerHTML = '♨️ Banho quentinho na <strong>Tina de Madeira das Termas</strong>! Higiene em 100%.';
      } else if (act === 'sleep') {
        demoPet.energy = 100;
        noteEl.innerHTML = '🌙 Enroladinho na <strong>colcha de retalhos à luz de velas</strong> recarregando energia!';
      } else if (act === 'pet') {
        demoPet.happiness = 100;
        noteEl.innerHTML = '💙 Carinho recebido! Olha o sorriso e os corações flutuando!';
      } else if (act === 'hibernate') {
        noteEl.innerHTML = '🐻❄️ <strong>Modo Hibernação:</strong> se os status ficarem críticos, ele se abriga na toca de inverno e nunca morre!';
      } else {
        noteEl.innerHTML = '🏡 De volta ao <strong>Chalé da Vila</strong> observando os telhados pela janela.';
      }
      updateBars();
      setViewportGif(gifEl, vpEl, buildPreviewUrl());
    });
  });
}

/* ==========================================================================
   5. DADOS REAIS DA API (ESTATÍSTICAS, MORADORES, CATÁLOGO E COMANDOS)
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
    const [infoRes, cmdRes, catRes] = await Promise.all([
      fetch('/api/public/info'),
      fetch('/api/public/commands'),
      fetch('/api/public/catalog'),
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
      setTxt('stat-coins', data.stats?.totalCoins);

      const invite = data.inviteUrl || '#';
      for (const id of ['invite-btn-nav', 'invite-btn-hero']) {
        const btn = document.getElementById(id);
        if (btn && invite !== '#configurar-client-id') btn.href = invite;
      }

      const listEl = document.getElementById('residents-list');
      const pets = data.topPets || [];
      if (listEl) {
        listEl.innerHTML =
          pets.length > 0
            ? pets
                .map(
                  (p, idx) => `
                <div class="resident-row">
                  <div class="resident-left">
                    <span class="resident-rank">${idx + 1}</span>
                    <div class="resident-name">
                      <strong>${escapeHtml(p.name)} ${p.isHibernating ? '🐻❄️' : ''}</strong>
                      <span>${escapeHtml(p.stage)} • 💙 ${p.totalCare} cuidados</span>
                    </div>
                  </div>
                  <span class="resident-lvl">Nv.${p.level}</span>
                </div>`
                )
                .join('')
            : `<div class="resident-row"><span style="color:var(--parchment-muted);">Use <code>/monstro</code> no Discord para ser o primeiro morador da Vila!</span></div>`;
      }
    }

    if (catRes.ok) {
      const catData = await catRes.json();
      shopCatalog = catData.shop || [];
      if (activePlace === 'feira') renderPlace('feira');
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
  initHeroWindow();

  document.querySelectorAll('.atmo-btn').forEach((btn) => {
    btn.addEventListener('click', () => setAtmosphere(btn.dataset.atmo));
  });

  document.querySelectorAll('.landmark-card').forEach((card) => {
    card.addEventListener('click', () => renderPlace(card.dataset.place));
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

  renderPlace('chale');
  loadPublicData();
});
