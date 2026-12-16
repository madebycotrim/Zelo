let allCommands = [];
let activeCategory = 'todos';
let simHappiness = 86;

const SIM_SCENARIOS = {
  carinho: () => {
    simHappiness = Math.min(100, simHappiness + 4);
    return {
      command: '/zelo carinho',
      style: 'green',
      title: '💙 Carinho recebido!',
      text: `Você fez carinho no Zelo! Felicidade subiu para <strong>${simHappiness}%</strong> e você ganhou <strong>+25 moedas</strong> pela boa ação.`,
    };
  },
  petisco: () => {
    simHappiness = Math.min(100, simHappiness + 6);
    return {
      command: '/zelo alimentar',
      style: 'gold',
      title: '🍪 Petisco devorado com sucesso!',
      text: `Nhac! O Zelo ganhou <strong>+40 XP coletivo</strong> (Felicidade: <strong>${simHappiness}%</strong>). A comunidade inteira está mais perto do próximo estágio!`,
    };
  },
  automod: () => ({
    command: 'AutoMod • Escudo Ativo',
    style: '',
    title: '🛡️ Convite suspeito bloqueado',
    text: 'Mensagem de <code>@spammer_99</code> removida em 12ms. O incidente foi salvo no canal de registros sem incomodar ninguém no chat.',
  }),
  loja: () => ({
    command: '/loja',
    style: 'gold',
    title: '🛒 Loja do Servidor • 3 itens disponíveis',
    text: '• <strong>Cargo VIP Dourado</strong> — 2.500 moedas<br/>• <strong>Cor Personalizada</strong> — 1.200 moedas<br/>• <strong>Título "Lenda do Chat"</strong> — 800 moedas',
  }),
};

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function appendSimMessage(key) {
  const fn = SIM_SCENARIOS[key];
  if (!fn) return;
  const data = fn();
  const chat = document.getElementById('dc-sim-chat');

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');

  const msg = document.createElement('div');
  msg.className = 'sim-msg';
  msg.innerHTML = `
    <img class="sim-avatar" src="/assets/zelo-icone-ambiente.jpg" alt="Zelo" />
    <div style="flex:1;">
      <div class="sim-author">
        <strong>Zelo</strong>
        <span class="dc-app-tag">APP</span>
        <span style="font-size:0.72rem;color:var(--text-dim);">${escapeHtml(data.command)} • ${hh}:${mm}</span>
      </div>
      <div class="sim-embed ${data.style}">
        <div class="sim-embed-title">${data.title}</div>
        <div class="sim-embed-text">${data.text}</div>
      </div>
    </div>
  `;

  chat.appendChild(msg);

  // Mantém no máximo 2 mensagens visíveis para não esticar o card
  while (chat.children.length > 2) {
    chat.removeChild(chat.firstChild);
  }
}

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

  if (!filtered.length) {
    grid.innerHTML = `
      <div class="cmd-item">
        <code>Nenhum resultado</code>
        <p>Tente outro termo ou troque a categoria acima.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map(
      (cmd) => `
      <div class="cmd-item">
        <code>/${escapeHtml(cmd.name)}</code>
        <p>${escapeHtml(cmd.description)}</p>
      </div>
    `
    )
    .join('');
}

async function loadPublicInfo() {
  try {
    const res = await fetch('/api/public/info');
    if (!res.ok) return;
    const data = await res.json();

    ['invite-btn-nav', 'invite-btn-hero', 'invite-btn-cta'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && data.inviteUrl) el.href = data.inviteUrl;
    });

    const stats = data.stats || {};
    const guildsEl = document.getElementById('stat-guilds');
    const cmdsEl = document.getElementById('stat-commands');
    const usersEl = document.getElementById('stat-users');

    if (guildsEl) guildsEl.textContent = (stats.guilds || 1).toLocaleString('pt-BR');
    if (cmdsEl) cmdsEl.textContent = (stats.commands || 34).toLocaleString('pt-BR');
    if (usersEl) usersEl.textContent = (stats.rankedUsers || 0).toLocaleString('pt-BR');
  } catch {
    // Mantém valores padrão
  }
}

async function loadPublicCommands() {
  try {
    const res = await fetch('/api/public/commands');
    if (!res.ok) return;
    const data = await res.json();
    allCommands = data.commands || [];
    renderCommands();
  } catch {
    const grid = document.getElementById('cmd-grid');
    if (grid) {
      grid.innerHTML = `
        <div class="cmd-item">
          <code>/ajuda</code>
          <p>Use /ajuda no Discord para ver todos os comandos disponíveis.</p>
        </div>
      `;
    }
  }
}

document.querySelectorAll('.sim-btn').forEach((btn) => {
  btn.addEventListener('click', () => appendSimMessage(btn.dataset.sim));
});

document.querySelectorAll('.cmd-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.cmd-pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    activeCategory = pill.dataset.cat || 'todos';
    renderCommands();
  });
});

const searchInput = document.getElementById('cmd-search');
if (searchInput) {
  searchInput.addEventListener('input', renderCommands);
}

loadPublicInfo();
loadPublicCommands();
