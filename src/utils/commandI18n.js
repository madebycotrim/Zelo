/**
 * Dicionário central bilíngue (PT-BR / EN) para todos os comandos do Zelo.
 * Gera payloads de Slash Commands aceitos tanto em PT-BR quanto em EN,
 * com opções e subcomandos localizados para en-US, en-GB e pt-BR.
 */

const OPTION_EN_NAMES = {
  canal: 'channel',
  intervalo_horas: 'interval_hours',
  mensagem: 'message',
  id: 'id',
  acao: 'action',
  motivo: 'reason',
  nivel: 'level',
  cargo: 'role',
  palavra: 'word',
  'canal-analise': 'review-channel',
  'cargo-aprovado': 'approved-role',
  titulo: 'title',
  descricao: 'description',
  cargo1: 'role1',
  cargo2: 'role2',
  cargo3: 'role3',
  cargo4: 'role4',
  cargo5: 'role5',
  estilo: 'style',
  novo: 'new',
  resetar: 'reset',
  gatilho: 'trigger',
  resposta: 'response',
  dia: 'day',
  mes: 'month',
  usuario: 'user',
  tipo: 'type',
  premio: 'prize',
  duracao: 'duration',
  ganhadores: 'winners',
  id_mensagem: 'message_id',
  sugestao: 'suggestion',
  pergunta: 'question',
  opcao1: 'option1',
  opcao2: 'option2',
  opcao3: 'option3',
  opcao4: 'option4',
  opcao5: 'option5',
  aposta: 'bet',
  pessoa1: 'person1',
  pessoa2: 'person2',
  oponente: 'opponent',
  quantia: 'amount',
  vagas: 'slots',
  nome: 'name',
  preco: 'price',
  id_usuario: 'user_id',
  quantidade: 'amount',
  filtro: 'filter',
  contem: 'contains',
  incluir_fixadas: 'include_pinned',
  segundos: 'seconds',
  tempo: 'time',
  // Subcomandos
  criar: 'create',
  listar: 'list',
  remover: 'remove',
  adicionar: 'add',
  ativar: 'enable',
  desativar: 'disable',
  definir: 'set',
  proximos: 'upcoming',
  resortear: 'reroll',
  saldo: 'balance',
  depositar: 'deposit',
  sacar: 'withdraw',
  ver: 'view',
  comprar: 'buy',
  abrir: 'open',
  perfil: 'profile',
  privado: 'private',
  ajuda: 'help',
};

const OPTION_EN_DESCS = {
  canal: 'Target text channel.',
  intervalo_horas: 'Interval in hours between messages.',
  mensagem: 'Message content.',
  id: 'Item or entry ID.',
  acao: 'Action to perform.',
  motivo: 'Reason for this action.',
  nivel: 'Target level.',
  cargo: 'Target role.',
  palavra: 'Word or phrase to filter.',
  'canal-analise': 'Private staff channel to review applications.',
  'cargo-aprovado': 'Role granted automatically when approved.',
  titulo: 'Panel title.',
  descricao: 'Panel description.',
  cargo1: 'First role.',
  cargo2: 'Second role (optional).',
  cargo3: 'Third role (optional).',
  cargo4: 'Fourth role (optional).',
  cargo5: 'Fifth role (optional).',
  estilo: 'Display style (buttons or select menu).',
  novo: 'New command prefix (1-5 chars).',
  resetar: 'Reset prefix back to default (!).',
  gatilho: 'Trigger keyword.',
  resposta: 'Automatic reply text.',
  dia: 'Day of the month (1-31).',
  mes: 'Month (1-12).',
  usuario: 'Target user.',
  tipo: 'Leaderboard category.',
  premio: 'Giveaway or chest prize.',
  duracao: 'Duration (e.g. 10m, 2h, 1d).',
  ganhadores: 'Number of winners.',
  id_mensagem: 'Giveaway message ID.',
  sugestao: 'Your suggestion for the community.',
  pergunta: 'Poll question.',
  opcao1: 'Option 1.',
  opcao2: 'Option 2.',
  opcao3: 'Option 3 (optional).',
  opcao4: 'Option 4 (optional).',
  opcao5: 'Option 5 (optional).',
  aposta: 'Optional coin wager.',
  pessoa1: 'First person.',
  pessoa2: 'Second person.',
  oponente: 'Opponent to challenge.',
  quantia: 'Coin amount.',
  vagas: 'Number of claim slots.',
  nome: 'Item name.',
  preco: 'Item price in coins.',
  id_usuario: 'Discord User ID.',
  quantidade: 'Number of messages to delete (1-500).',
  filtro: 'Message filter type.',
  contem: 'Only delete messages containing this text.',
  incluir_fixadas: 'Also delete pinned messages.',
  segundos: 'Slowmode delay in seconds (0 disables).',
  tempo: 'Time until reminder (e.g. 10m, 2h, 1d).',
  // Subcomandos
  criar: 'Create a new entry.',
  listar: 'List all active entries.',
  remover: 'Remove an existing entry.',
  adicionar: 'Add a new entry.',
  ativar: 'Enable this feature.',
  desativar: 'Disable this feature.',
  definir: 'Set your configuration.',
  proximos: 'View upcoming entries.',
  resortear: 'Reroll a giveaway winner.',
  saldo: 'Check your wallet and bank balance.',
  depositar: 'Deposit coins into your bank.',
  sacar: 'Withdraw coins from your bank.',
  ver: 'Browse the shop and your bag.',
  comprar: 'Buy an item from the shop.',
};

/**
 * Mapa completo dos 45 comandos: chave PT-BR -> { enName, enDescription }
 */
const COMMAND_I18N = {
  // Admin
  agendar: {
    enName: 'schedule',
    enDescription: 'Schedule automatic recurring Zelo messages in any channel.',
  },
  'bloqueio-geral': {
    enName: 'lockdown',
    enDescription: 'Lock or unlock all server text channels in an emergency.',
  },
  'cargos-nivel': {
    enName: 'level-roles',
    enDescription: 'Configure automatic role rewards when members level up.',
  },
  contador: {
    enName: 'counter',
    enDescription: 'Create or disable the automatic member counter channel.',
  },
  'filtro-palavras': {
    enName: 'word-filter',
    enDescription: 'Manage blocked words filtered automatically by AutoMod.',
  },
  'painel-candidatura': {
    enName: 'apply-panel',
    enDescription: 'Post an interactive staff application panel with Approve/Deny buttons.',
  },
  'painel-cargos': {
    enName: 'role-panel',
    enDescription: 'Create an interactive self-role panel with buttons or a menu.',
  },
  'painel-chamados': {
    enName: 'ticket-panel',
    enDescription: 'Post the support ticket panel so members can open private tickets.',
  },
  painel: {
    enName: 'panel',
    enDescription: 'Open Zelo interactive server configuration panel.',
  },
  prefixo: {
    enName: 'prefix',
    enDescription: 'View or change Zelo prefix for text commands on this server.',
  },
  respostas: {
    enName: 'auto-responses',
    enDescription: 'Configure automatic keyword replies from Zelo.',
  },
  'verificacao-painel': {
    enName: 'verify-panel',
    enDescription: 'Post a member verification panel with a button to grant access.',
  },

  // Comunidade
  aniversario: {
    enName: 'birthday',
    enDescription: 'Register your birthday or check upcoming server birthdays.',
  },
  casar: {
    enName: 'marry',
    enDescription: 'Propose marriage to someone on the server or view your status.',
  },
  classificacao: {
    enName: 'leaderboard',
    enDescription: 'Show the server Top 10 by XP Level or Richest Coins.',
  },
  perfil: {
    enName: 'profile',
    enDescription: 'View a member profile card with XP progress, coins, rep, and bio.',
  },
  sorteio: {
    enName: 'giveaway',
    enDescription: 'Create persistent giveaways or reroll a winner.',
  },
  sugerir: {
    enName: 'suggest',
    enDescription: 'Submit a suggestion for community voting.',
  },
  zelo: {
    enName: 'zelo',
    enDescription: 'Visit the Observatory dome to care for Zelo and view the weekly report.',
  },

  // Diversão
  enquete: {
    enName: 'poll',
    enDescription: 'Create an interactive poll with live button voting.',
  },
  forca: {
    enName: 'hangman',
    enDescription: 'Play interactive Hangman in chat and win +200 coins.',
  },
  jokenpo: {
    enName: 'rps',
    enDescription: 'Play Rock, Paper, Scissors against Zelo (with optional bet).',
  },
  monstro: {
    enName: 'pet',
    enDescription: 'Adopt, customize, and care for your animated Star Pet.',
    subcommands: {
      abrir: { enName: 'open', enDescription: 'Open your Star Pet panel or visit a friend.' },
      perfil: { enName: 'profile', enDescription: 'View full profile, achievements, tricks, friends, and class.' },
      ranking: { enName: 'ranking', enDescription: 'View the global Top 10 Star Pets.' },
      ajuda: { enName: 'help', enDescription: 'View the complete guide to Star Pets.' },
    },
  },
  perguntas: {
    enName: 'quiz',
    enDescription: 'Start a trivia challenge and earn +150 coins for a right answer.',
  },
  ship: {
    enName: 'ship',
    enDescription: 'Calculate cosmic compatibility between two people with a visual card.',
  },
  velha: {
    enName: 'tictactoe',
    enDescription: 'Play interactive Tic-Tac-Toe against a friend or Zelo.',
  },

  // Economia
  apostar: {
    enName: 'bet',
    enDescription: 'Bet coins from your wallet on the lucky roulette (50% to double).',
  },
  banco: {
    enName: 'bank',
    enDescription: 'Check your balance, deposit into your vault, or withdraw coins.',
  },
  bau: {
    enName: 'chest',
    enDescription: 'Drop a Zelo Coin Chest in chat for the fastest members to claim.',
  },
  diario: {
    enName: 'daily',
    enDescription: 'Claim your daily coin reward with streak bonus.',
  },
  loja: {
    enName: 'shop',
    enDescription: 'Open Zelo Shop, check your bag, or manage server shop roles.',
  },
  missoes: {
    enName: 'missions',
    enDescription: 'View your 3 daily Zelo missions and claim +400 bonus coins.',
  },
  pagar: {
    enName: 'pay',
    enDescription: 'Transfer coins from your wallet to another member.',
  },

  // Moderação
  desbanir: {
    enName: 'unban',
    enDescription: 'Unban a user from the server by their User ID.',
  },
  limpar: {
    enName: 'clear',
    enDescription: 'Smart channel purge (up to 500 messages) with filters and pin protection.',
  },
  moderar: {
    enName: 'moderate',
    enDescription: 'Open an interactive moderation card for a server member.',
  },
  'modo-lento': {
    enName: 'slowmode',
    enDescription: 'Set the slowmode interval between messages in this channel.',
  },
  snipe: {
    enName: 'snipe',
    enDescription: 'Show the most recently deleted message in this channel (staff only).',
  },
  trancar: {
    enName: 'lock',
    enDescription: 'Lock or unlock the current channel for @everyone.',
  },

  // Utilidades
  afk: {
    enName: 'afk',
    enDescription: 'Enable AFK mode so Zelo notifies anyone who mentions you.',
  },
  ajuda: {
    enName: 'help',
    enDescription: 'Open Zelo interactive command hub and smart reactions guide.',
  },
  anunciar: {
    enName: 'announce',
    enDescription: 'Open a form to publish a styled announcement embed.',
  },
  lembrar: {
    enName: 'remind',
    enDescription: 'Set a personal reminder and Zelo will ping you on time.',
  },
  privacidade: {
    enName: 'privacy',
    enDescription: 'View, export, or delete your personal data stored by Zelo (LGPD).',
  },
  sobre: {
    enName: 'about',
    enDescription: 'Learn about Zelo, its lore, mission, and live server stats.',
  },
};

// Índice reverso: nome em inglês -> nome canônico PT-BR
const EN_TO_PT = new Map();
for (const [ptName, meta] of Object.entries(COMMAND_I18N)) {
  if (meta.enName && meta.enName !== ptName) {
    EN_TO_PT.set(meta.enName, ptName);
  }
}

function getEnglishMeta(ptName) {
  return COMMAND_I18N[ptName] || null;
}

function getEnglishAlias(ptName) {
  const meta = COMMAND_I18N[ptName];
  if (!meta || meta.enName === ptName) return null;
  return meta.enName;
}

function resolveCanonicalCommand(name) {
  const key = String(name || '').toLowerCase();
  return EN_TO_PT.get(key) || key;
}

function localizeOptionTree(options, includePtBrLocale = false) {
  if (!Array.isArray(options)) return undefined;

  return options.map((opt) => {
    const cloned = { ...opt };
    const enName = OPTION_EN_NAMES[opt.name];
    const enDesc = OPTION_EN_DESCS[opt.name];

    if (enName && enName !== opt.name) {
      cloned.name_localizations = {
        ...(opt.name_localizations || {}),
        'en-US': enName,
        'en-GB': enName,
        ...(includePtBrLocale ? { 'pt-BR': opt.name } : {}),
      };
    }

    if (enDesc) {
      cloned.description_localizations = {
        ...(opt.description_localizations || {}),
        'en-US': enDesc.slice(0, 100),
        'en-GB': enDesc.slice(0, 100),
        ...(includePtBrLocale ? { 'pt-BR': String(opt.description || '').slice(0, 100) } : {}),
      };
    }

    if (Array.isArray(opt.options)) {
      cloned.options = localizeOptionTree(opt.options, includePtBrLocale);
    }

    return cloned;
  });
}

/**
 * Recebe a lista de JSONs dos comandos canônicos PT-BR e retorna a lista completa
 * pronta para deploy no Discord: todos os comandos em PT-BR + aliases em EN (sem colisões).
 * @param {object[]} rawJsons
 */
function buildBilingualSlashPayloads(rawJsons) {
  const payloads = [];

  for (const raw of rawJsons) {
    const meta = COMMAND_I18N[raw.name];

    // 1. Comando canônico PT-BR (com opções e descrição localizadas para EN)
    const ptPayload = {
      ...raw,
      ...(meta?.enDescription
        ? {
            description_localizations: {
              ...(raw.description_localizations || {}),
              'en-US': meta.enDescription.slice(0, 100),
              'en-GB': meta.enDescription.slice(0, 100),
            },
          }
        : {}),
      ...(raw.options ? { options: localizeOptionTree(raw.options, false) } : {}),
    };
    payloads.push(ptPayload);

    // 2. Comando alias em Inglês (quando o nome EN difere do PT-BR)
    if (meta?.enName && meta.enName !== raw.name) {
      const enPayload = {
        ...raw,
        name: meta.enName,
        description: (meta.enDescription || raw.description).slice(0, 100),
        description_localizations: {
          'pt-BR': String(raw.description || '').slice(0, 100),
          'en-US': (meta.enDescription || raw.description).slice(0, 100),
          'en-GB': (meta.enDescription || raw.description).slice(0, 100),
        },
        ...(raw.options ? { options: localizeOptionTree(raw.options, true) } : {}),
      };
      payloads.push(enPayload);
    }
  }

  return payloads;
}

module.exports = {
  COMMAND_I18N,
  EN_TO_PT,
  getEnglishMeta,
  getEnglishAlias,
  resolveCanonicalCommand,
  buildBilingualSlashPayloads,
};
