/**
 * Motor Unificado de Gameplay do Monstrinho ("petEngine.js").
 * Usado por Discord (/monstro) e Web (/cabine) para garantir 100% de paridade
 * de economia, inventário, cooldowns persistentes, minijogos, expedições, forja e PvP!
 */

const petRepo = require('../database/repositories/petRepo');
const economyRepo = require('../database/repositories/economyRepo');
const {
  PET_SHOP,
  PET_PERSONALITIES,
  PET_MATERIALS,
  PET_FORGE_RECIPES,
  getAtmosphereBonus,
} = require('./petCatalog');
const {
  getDailyTasks,
  markDailyTask,
  getUnlockedAchievements,
  checkAndUnlockAchievements,
  formatUnlockedBanner,
} = require('./petProgression');
const { getWorldAtmosphere } = require('./petRenderer');

const DUEL_STANCES = {
  veloz: { label: 'Ataque Veloz', emoji: '⚡', beats: 'cosmico' },
  defesa: { label: 'Defesa Estelar', emoji: '🛡️', beats: 'veloz' },
  cosmico: { label: 'Raio Cósmico', emoji: '✨', beats: 'defesa' },
};

// Charadas Cósmicas rápidas e divertidas para o minijogo 🧠 Charada!
const COSMIC_RIDDLES = [
  {
    id: 'r_lua',
    question: 'Mudo de formato toda semana no céu, mas nunca mudo de verdade. Quem sou eu?',
    options: [
      { label: 'A Lua', emoji: '🌙' },
      { label: 'Um Cometa', emoji: '☄️' },
      { label: 'Um Vulcão', emoji: '🌋' },
    ],
    answer: 0,
    funFact: 'As fases da Lua dependem de como o Sol ilumina o lado dela que vemos!',
  },
  {
    id: 'r_sol',
    question: 'Qual estrela fica mais perto do Observatório e ilumina o nosso dia?',
    options: [
      { label: 'Sirius', emoji: '✨' },
      { label: 'O Sol', emoji: '☀️' },
      { label: 'Saturno', emoji: '🪐' },
    ],
    answer: 1,
    funFact: 'O Sol é a estrela mais próxima de nós — a apenas ~8 minutos-luz!',
  },
  {
    id: 'r_saturno',
    question: 'Qual planeta famoso usa enormes anéis brilhantes de gelo e poeira?',
    options: [
      { label: 'Marte', emoji: '🔴' },
      { label: 'Mercúrio', emoji: '🪨' },
      { label: 'Saturno', emoji: '🪐' },
    ],
    answer: 2,
    funFact: 'Os anéis de Saturno são feitos de bilhões de pedacinhos de gelo brilhando!',
  },
  {
    id: 'r_ovo',
    question: 'Em qual nível um Ovo Estelar choca e nasce como Filhote no Zelo?',
    options: [
      { label: 'Nível 2', emoji: '🐣' },
      { label: 'Nível 10', emoji: '⭐' },
      { label: 'Nível 50', emoji: '👑' },
    ],
    answer: 0,
    funFact: 'Logo no Nível 2 a casca racha e libera toda a diversão do Observatório!',
  },
  {
    id: 'r_bussola',
    question: 'Qual planeta vizinho é apelidado de "Planeta Vermelho"?',
    options: [
      { label: 'Netuno', emoji: '🔵' },
      { label: 'Marte', emoji: '🔴' },
      { label: 'Vênus', emoji: '💛' },
    ],
    answer: 1,
    funFact: 'O solo de Marte é rico em óxido de ferro, deixando tudo avermelhado!',
  },
  {
    id: 'r_cometa',
    question: 'Sou uma bola de gelo viajante que ganha uma cauda brilhante perto do Sol. Quem sou?',
    options: [
      { label: 'Asteroide', emoji: '🪨' },
      { label: 'Nebulosa', emoji: '🌌' },
      { label: 'Cometa', emoji: '☄️' },
    ],
    answer: 2,
    funFact: 'O calor solar vaporiza o gelo do cometa e cria sua cauda luminosa!',
  },
  {
    id: 'r_galaxia',
    question: 'Qual é o nome da nossa galáxia cheia de bilhões de estrelas?',
    options: [
      { label: 'Via Láctea', emoji: '🌌' },
      { label: 'Andrômeda', emoji: '🌀' },
      { label: 'Cinturão Solar', emoji: '☀️' },
    ],
    answer: 0,
    funFact: 'Em noites sem nuvens, a Via Láctea parece um rio de estrelas no céu!',
  },
  {
    id: 'r_fonte',
    question: 'Qual material raro cai principalmente nas Expedições da Ilha das Estrelas?',
    options: [
      { label: 'Pó de Cometa', emoji: '✨' },
      { label: 'Cristal Solar', emoji: '☀️' },
      { label: 'Cookie Estelar', emoji: '🍪' },
    ],
    answer: 1,
    funFact: 'O Cristal Solar da Ilha das Estrelas forja os itens mais épicos da Oficina!',
  },
];

// Eventos interativos de ✨ Sonhar (enquanto o monstrinho dorme — acorda revigorado na hora!)
const DREAM_SCENARIOS = [
  {
    id: 'dr_estrelas',
    title: 'Chuva de Estrelas Cadentes',
    prompt: (name) =>
      `✨ **${name}** está sonhando que flutua sobre um mar de nuvens brilhantes sob uma chuva de estrelas! O que ele faz no sonho?`,
    choices: [
      {
        label: 'Pegar Estrela Dourada',
        emoji: '⭐',
        coins: [30, 50],
        xp: 18,
        matChance: 0.45,
        story: (n) => `⭐ **${n}** agarrou uma estrela cadente no sonho e acordou pulando de energia com tesouros brilhando nas patinhas!`,
      },
      {
        label: 'Surfar no Arco-Íris',
        emoji: '🌈',
        coins: [20, 35],
        xp: 24,
        happyBonus: 12,
        story: (n) => `🌈 **${n}** deslizou por um arco-íris cósmico no sonho e acordou super descansado e radiante!`,
      },
    ],
  },
  {
    id: 'dr_doces',
    title: 'Ilha Flutuante de Doces',
    prompt: (name) =>
      `🍰 **${name}** sonhou com uma ilha mágica onde chove confete e os rios são de chocolate quente! Para onde ele corre?`,
    choices: [
      {
        label: 'Castelo de Bolo',
        emoji: '🎂',
        coins: [22, 38],
        xp: 16,
        foodBonus: 'food_morango',
        story: (n) => `🎂 **${n}** invadiu o Castelo de Bolo no sonho e acordou com a barriguinha feliz e um lanchinho na mochila!`,
      },
      {
        label: 'Fonte de Moedas',
        emoji: '🪙',
        coins: [38, 60],
        xp: 16,
        story: (n) => `🪙 **${n}** mergulhou numa fonte de moedas de chocolate que viraram moedas reais ao acordar!`,
      },
    ],
  },
  {
    id: 'dr_tesouro',
    title: 'Navio Pirata nas Nuvens',
    prompt: (name) =>
      `🏴‍☠️ **${name}** virou capitão de um navio voador navegando entre constelações! Qual ordem o capitão dá?`,
    choices: [
      {
        label: 'Abrir Mapa Secreto',
        emoji: '🗺️',
        coins: [28, 45],
        xp: 20,
        matChance: 0.55,
        story: (n) => `🗺️ **${n}** seguiu o mapa estelar no sonho e acordou revigorado trazendo um brilho raro da aventura!`,
      },
      {
        label: 'Disparar Fogos Estelares',
        emoji: '🎆',
        coins: [25, 40],
        xp: 26,
        happyBonus: 14,
        story: (n) => `🎆 **${n}** iluminou todo o céu do sonho com fogos estelares e acordou com energia de sobra!`,
      },
    ],
  },
];

function rollCosmicRiddle() {
  return COSMIC_RIDDLES[Math.floor(Math.random() * COSMIC_RIDDLES.length)];
}

function rollSleepDream() {
  return DREAM_SCENARIOS[Math.floor(Math.random() * DREAM_SCENARIOS.length)];
}

// Minijogos interativos de 1 clique em Brincar (100% divertidos e com escolha real!)
const PLAY_MINIGAMES = {
  futebol: {
    key: 'futebol',
    label: 'Futebol',
    title: 'Arena Estelar • Cobrança de Pênalti',
    emoji: '⚽',
    action: 'play_futebol',
    minEnergy: 12,
    prompt: (name) => `⚽ **${name}** posicionou a bola na marca do pênalti! Para qual canto vai chutar?`,
    choices: [
      { key: 'esq', label: 'Canto Esquerdo', emoji: '⬅️' },
      { key: 'meio', label: 'Bomba no Meio', emoji: '⬆️' },
      { key: 'dir', label: 'Canto Direito', emoji: '➡️' },
    ],
    baseEffects: { happiness: 22, energy: -12, hunger: -7, hygiene: -8, xp: 16 },
    baseCoins: 18,
    winBonusCoins: 16,
    winBonusXp: 8,
    summary: '`+22 Humor` • `+16 XP` • Escolha o canto e marque um golaço!',
  },
  game: {
    key: 'game',
    label: 'Cartas',
    title: 'Sala de Jogos • Duelo de Cartas',
    emoji: '🎲',
    action: 'play_game',
    minEnergy: 8,
    prompt: (name) => `🎲 **${name}** desafiou o Autômato do Observatório! Escolha sua carta (⭐>🛡️>☄️>⭐):`,
    choices: [
      { key: 'estrela', label: 'Estrela', emoji: '⭐' },
      { key: 'escudo', label: 'Escudo', emoji: '🛡️' },
      { key: 'cometa', label: 'Cometa', emoji: '☄️' },
    ],
    baseEffects: { happiness: 20, energy: -8, hunger: -4, hygiene: -1, xp: 15 },
    baseCoins: 20,
    winBonusCoins: 18,
    winBonusXp: 10,
    summary: '`+20 Humor` • `+15 XP` • Duelo tático contra o Autômato!',
  },
  baus: {
    key: 'baus',
    label: '3 Baús',
    title: 'Cofre Estelar • 3 Baús Misteriosos',
    emoji: '🎁',
    action: 'play_baus',
    minEnergy: 8,
    prompt: (name) =>
      `🎁 **${name}** encontrou **3 Baús Misteriosos** brilhando no Cofre Estelar! Um guarda um **JACKPOT** com moedas 3x + material raro — qual você abre?`,
    choices: [
      { key: 'safira', label: 'Baú Safira', emoji: '💎' },
      { key: 'dourado', label: 'Baú Dourado', emoji: '👑' },
      { key: 'cosmico', label: 'Baú Cósmico', emoji: '🌌' },
    ],
    baseEffects: { happiness: 24, energy: -8, hunger: -4, hygiene: -2, xp: 16 },
    baseCoins: 16,
    winBonusCoins: 36,
    winBonusXp: 10,
    summary: '`+24 Humor` • `Chance de JACKPOT 3x & material raro!`',
  },
  charada: {
    key: 'charada',
    label: 'Charada',
    title: 'Salão Astral • Charada Cósmica',
    emoji: '🧠',
    action: 'play_charada',
    minEnergy: 6,
    prompt: (name, _atmo, riddle) =>
      `🧠 **${name}** abriu um pergaminho luminoso! Responda rápido para ganhar bônus:\n> *"${riddle ? riddle.question : 'Qual estrela ilumina o nosso dia?'}"*`,
    choices: [],
    baseEffects: { happiness: 20, energy: -6, hunger: -3, hygiene: 0, xp: 18 },
    baseCoins: 14,
    winBonusCoins: 26,
    winBonusXp: 12,
    summary: '`+20 Humor` • `+30 XP se acertar!` • Desafio rápido do Observatório!',
  },
};

// Destinos e Encontros Interativos de Expedições!
const EXPEDITION_DESTINATIONS = {
  floresta: {
    key: 'floresta',
    label: 'Bosque',
    title: 'Bosque Luminoso',
    emoji: '🌲',
    action: 'explore_floresta',
    minEnergy: 12,
    effects: { energy: -12, hunger: -7, hygiene: -8, happiness: 14, xp: 22 },
    coinRange: [25, 55],
    foodPool: ['food_maca', 'food_cha', 'food_morango', 'food_pizza'],
    materialPool: ['mat_po_cometa', 'mat_po_cometa', 'mat_frag_lunar'],
    baseDropChance: 0.48,
    summary: '`-12 Energia` • `25–55 moedas` • ✨ Pó de Cometa & Comidas',
  },
  caverna: {
    key: 'caverna',
    label: 'Caverna',
    title: 'Caverna de Cristais',
    emoji: '💎',
    action: 'explore_caverna',
    minEnergy: 18,
    effects: { energy: -18, hunger: -10, hygiene: -10, happiness: 16, xp: 30 },
    coinRange: [50, 95],
    foodPool: ['food_pizza', 'food_bento', 'food_pocao'],
    materialPool: ['mat_frag_lunar', 'mat_frag_lunar', 'mat_po_cometa'],
    baseDropChance: 0.58,
    summary: '`-18 Energia` • `50–95 moedas` • 🌙 Fragmento Lunar',
  },
  ilha: {
    key: 'ilha',
    label: 'Ilha',
    title: 'Ilha das Estrelas',
    emoji: '🏝️',
    action: 'explore_ilha',
    minEnergy: 24,
    effects: { energy: -24, hunger: -13, hygiene: -12, happiness: 20, xp: 38 },
    coinRange: [80, 145],
    foodPool: ['food_bento', 'food_bolo', 'food_pocao'],
    materialPool: ['mat_cristal_solar', 'mat_cristal_solar', 'mat_frag_lunar'],
    baseDropChance: 0.68,
    summary: '`-24 Energia` • `80–145 moedas` • ☀️ Cristal Solar raro',
  },
};

const EXPEDITION_ENCOUNTERS = {
  floresta: [
    {
      id: 'fl_bau',
      title: 'Baú Enrolado em Cipós Brilhantes',
      prompt: 'No meio da clareira, um baú antigo pulsa com luz azulada entre cipós!',
      choices: [
        { label: 'Forçar a Trava', emoji: '🔑', style: 'risk', coinMult: 1.55, dropBonus: 0.25, energyPenalty: -6, failChance: 0.3 },
        { label: 'Inspecionar Runas', emoji: '🔍', style: 'safe', coinMult: 1.0, xpBonus: 12, dropBonus: 0.1 },
        { label: 'Colher Frutas ao Redor', emoji: '🍎', style: 'food', coinMult: 0.85, foodGuaranteed: true },
      ],
    },
    {
      id: 'fl_raposa',
      title: 'Raposa-Estrela Curiosa',
      prompt: 'Uma raposinha luminosa apareceu segurando algo brilhante na boca!',
      choices: [
        { label: 'Apostar Corrida', emoji: '⚡', style: 'risk', coinMult: 1.45, dropBonus: 0.2, energyPenalty: -5, failChance: 0.25 },
        { label: 'Oferecer Carinho', emoji: '💙', style: 'safe', coinMult: 1.05, xpBonus: 10, bondBonus: 6 },
        { label: 'Seguir até a Toca', emoji: '🐾', style: 'food', coinMult: 0.95, foodGuaranteed: true, dropBonus: 0.15 },
      ],
    },
  ],
  caverna: [
    {
      id: 'cv_veio',
      title: 'Veio de Cristais Lunares',
      prompt: 'A parede da caverna reluz com cristais raros, mas o teto parece instável!',
      choices: [
        { label: 'Minerar Fundo', emoji: '⛏️', style: 'risk', coinMult: 1.6, dropBonus: 0.35, energyPenalty: -8, failChance: 0.32 },
        { label: 'Coletar lascas soltas', emoji: '🌙', style: 'safe', coinMult: 1.0, xpBonus: 12, dropBonus: 0.15 },
        { label: 'Seguir Eco Musical', emoji: '🎵', style: 'food', coinMult: 1.1, foodGuaranteed: true },
      ],
    },
    {
      id: 'cv_altar',
      title: 'Altar do Observador Antigo',
      prompt: 'Você encontrou uma luneta de pedra apontando para um cristal suspenso!',
      choices: [
        { label: 'Girar a Lente', emoji: '🔭', style: 'risk', coinMult: 1.5, dropBonus: 0.3, energyPenalty: -6, failChance: 0.28 },
        { label: 'Anotar Constelação', emoji: '📜', style: 'safe', coinMult: 1.05, xpBonus: 16 },
        { label: 'Abrir Gaveta Oculta', emoji: '🎁', style: 'food', coinMult: 0.95, foodGuaranteed: true, dropBonus: 0.1 },
      ],
    },
  ],
  ilha: [
    {
      id: 'il_meteoro',
      title: 'Cratera de Cometa Recente',
      prompt: 'Um meteorito ainda morno brilha na areia dourada da Ilha das Estrelas!',
      choices: [
        { label: 'Extrair Núcleo Solar', emoji: '☀️', style: 'risk', coinMult: 1.65, dropBonus: 0.4, energyPenalty: -8, failChance: 0.33 },
        { label: 'Estudar o Brilho', emoji: '✨', style: 'safe', coinMult: 1.1, xpBonus: 18, dropBonus: 0.18 },
        { label: 'Explorar Coqueiros', emoji: '🥥', style: 'food', coinMult: 0.95, foodGuaranteed: true },
      ],
    },
    {
      id: 'il_farol',
      title: 'Farol Celeste Abandonado',
      prompt: 'No topo da ilha, o velho farol ainda guarda baús e provisões estelares!',
      choices: [
        { label: 'Subir até a Cúpula', emoji: '🗼', style: 'risk', coinMult: 1.55, dropBonus: 0.35, energyPenalty: -7, failChance: 0.28 },
        { label: 'Acender a Lanterna', emoji: '🕯️', style: 'safe', coinMult: 1.15, xpBonus: 14, bondBonus: 8 },
        { label: 'Vasculhar Despensa', emoji: '🎂', style: 'food', coinMult: 0.9, foodGuaranteed: true },
      ],
    },
  ],
};

// Desafios PvP pendentes em memória (expiram em 5 min)
const pendingPvpChallenges = new Map();
// Evita 2 recusas seguidas de carinho para não frustrar quem insiste com afeto
const lastPetWasRefused = new Set();

function checkAndFulfillWish(userId, triggerKey, guildId) {
  const pet = petRepo.getPet(userId);
  if (!pet || pet.stage.key === 'ovo' || !pet.current_wish) return null;
  if (pet.current_wish !== triggerKey) return null;

  const econGuild = resolveGuild(guildId, pet);
  economyRepo.addWallet(econGuild, userId, 60);
  petRepo.addXpAndStats(userId, { xp: 25, happiness: 10, bondXp: 15 });
  const nextWish = petRepo.rollNewWish(userId, triggerKey);
  return `💭✨ **Desejo Atendido!** **${pet.name}** ficou radiante (**+60 moedas**, **+25 XP**, **+15 ❤️**)! *Próximo desejo: ${nextWish.emoji} ${nextWish.label}*`;
}

function rollPetSurpriseGift(userId, guildId) {
  const pet = petRepo.getPet(userId);
  if (!pet || pet.stage.key === 'ovo') return null;
  if ((pet.happiness || 0) < 85 || (pet.bond?.level || 1) < 2) return null;
  if (petRepo.getCooldownRemainingMs(userId, 'surprise_gift') > 0) return null;
  if (Math.random() > 0.22) return null;

  petRepo.setCooldown(userId, 'surprise_gift', 5 * 60_000);
  const econGuild = resolveGuild(guildId, pet);
  const roll = Math.random();
  if (roll < 0.5) {
    economyRepo.addWallet(econGuild, userId, 35);
    return `🎁 **Presentinho Surpresa!** Felizão, **${pet.name}** trouxe **+35 moedas** que encontrou brilhando na Cabine!`;
  }
  if (roll < 0.8) {
    petRepo.addInventoryItem(userId, 'mat_po_cometa', 1);
    return `🎁 **Presentinho Surpresa!** **${pet.name}** te entregou **1x ✨ Pó de Cometa** que guardou pra você!`;
  }
  petRepo.addInventoryItem(userId, 'food_maca', 1);
  return `🎁 **Presentinho Surpresa!** **${pet.name}** trouxe **1x 🍎 Maçã Crocante** de presente para a mochila!`;
}

function prunePvpChallenges() {
  const now = Date.now();
  for (const [id, ch] of pendingPvpChallenges.entries()) {
    if (now > ch.expiresAt) pendingPvpChallenges.delete(id);
  }
}

function resolveGuild(guildId, pet) {
  return guildId || pet?.last_guild_id || 'global';
}

function appendBanners(res, dailyRes, unlocked, extraNotes = []) {
  // Compacta todas as notas sutis (*...*) em 1 única linha limpa para nunca poluir o card!
  const tags = [];
  const highlights = [];
  for (const raw of extraNotes.filter(Boolean)) {
    const trimmed = String(raw).trim();
    if (trimmed.startsWith('*') && trimmed.endsWith('*') && !trimmed.includes('\n')) {
      tags.push(trimmed.slice(1, -1).split(':')[0].trim());
    } else {
      highlights.push(trimmed);
    }
  }
  if (res?.personalityTriggered && PET_PERSONALITIES[res.personalityTriggered]) {
    const p = PET_PERSONALITIES[res.personalityTriggered];
    tags.push(`${p.emoji} ${p.label}`);
  }
  const uniqueTags = [...new Set(tags)].slice(0, 4);

  const lines = [...highlights];
  if (uniqueTags.length) {
    lines.push(`*✨ Bônus: ${uniqueTags.join(' · ')}*`);
  }
  if (res?.streakAdvanced && res?.pet?.care_streak >= 2) {
    lines.push(`🔥 **Sequência:** \`${res.pet.care_streak} dias seguidos\`!`);
  }
  if (res?.bondLeveledUp && res?.pet?.bond) {
    lines.push(`${res.pet.bond.emoji} **Vínculo subiu!** Agora vocês são **${res.pet.bond.title}**!`);
  }
  if (res?.hatchedNow) {
    lines.push(`🐣🎉 **O OVO ESTELAR CHOCOU!** **${res.pet.name}** nasceu como **${res.pet.stage.title}**!`);
  } else if (res?.evolved) {
    lines.push(`✨ **EVOLUIU PARA ${res.pet.stage.title}!** *${res.pet.stage.passive}*`);
  } else if (res?.leveledUp) {
    lines.push(`🎉 **Subiu para o Nível ${res.pet.level}!**`);
  }
  if (dailyRes?.completedNow) {
    lines.push(dailyRes.rewardText);
  }
  const achText = formatUnlockedBanner(unlocked);
  if (achText) lines.push(achText);
  return lines;
}

function applyCoinItemBonus(pet, coins) {
  if (pet?.equipped_hat === 'coroa' || pet?.equipped_decor === 'trofeu') {
    return Math.round(coins * 1.1);
  }
  return coins;
}

function performEggCare(userId, mode = 'warm', guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key !== 'ovo') return { ok: false, error: 'Seu monstrinho já chocou!' };

  const cfg =
    mode === 'sing'
      ? { happiness: 16, xp: 24, baseMsg: (n) => `🎵 Você cantou uma canção estelar para **${n}**! O ovo brilhou suavemente...` }
      : mode === 'pet'
      ? { happiness: 14, xp: 20, baseMsg: (n) => `💙 Você acariciou a casca quentinha de **${n}**!` }
      : { energy: 15, happiness: 10, xp: 30, baseMsg: (n) => `🔥 Você aqueceu o ninho de **${n}**! O ovo deu uma mexidinha...` };

  const res = petRepo.addXpAndStats(userId, { ...cfg, careInc: true, bondXp: 8 });
  const econGuild = resolveGuild(guildId, res.pet);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const banners = appendBanners(res, null, unlocked);

  return {
    ok: true,
    pet: res.pet,
    hatchedNow: res.hatchedNow,
    leveledUp: res.leveledUp,
    evolved: res.evolved,
    gifAction: res.hatchedNow ? 'egg_hatch' : 'pet',
    message: res.hatchedNow
      ? `🐣✨ **RACHADURA NO OVO... NASCEU!** **${res.pet.name}** saiu da casca como **${res.pet.stage.title}**! Agora Cozinha, Fonte, Minijogos, Expedições, Forja e Cabine estão liberados!${banners.length ? `\n${banners.filter((b) => !b.includes('CHOCOU')).join('\n')}` : ''}`
      : `${cfg.baseMsg(res.pet.name)} \`+${res.xpGain} XP\`${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: getDailyTasks(userId),
    achievements: getUnlockedAchievements(userId),
  };
}

function performFeed(userId, foodId = 'free_snack', guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key === 'ovo') return { ok: false, error: 'Ovos ainda não comem! Aqueça ou cante até o Nível 2.' };

  let deltas = { hunger: 14, happiness: 5, xp: 6, careInc: true, bondXp: 5 };
  let foodName = '🍪 Cookie Estelar';
  let actualFoodId = 'free_snack';
  const extraNotes = [];

  let requestedId = foodId;
  if (requestedId === 'auto') {
    const inv = petRepo.getInventory(userId);
    const firstFood = inv.find((r) => PET_SHOP[r.item_id]?.category === 'comida');
    requestedId = firstFood ? firstFood.item_id : 'free_snack';
  }

  if (!requestedId || requestedId === 'free_snack') {
    // Cookie gratuito é lanche de emergência (enche apenas até 50% de fome!)
    if (pet.hunger >= 50) {
      return {
        ok: false,
        error: '🍪 O **Cookie Estelar gratuito** é um lanche de emergência (enche até **50%**)! Compre comidas no **✨ Bazar** ou ache em **🧭 Expedições** para encher mais.',
      };
    }
    deltas.hunger = Math.min(14, 50 - pet.hunger);
    if (pet.personality === 'guloso') {
      deltas.happiness += 3;
      extraNotes.push(`*${PET_PERSONALITIES.guloso.triggerLabel}*`);
    }
  } else {
    const item = PET_SHOP[requestedId];
    if (!item || item.category !== 'comida' || !petRepo.consumeInventoryItem(userId, requestedId)) {
      return {
        ok: false,
        error: 'Você não tem mais essa comida na mochila! Compre no **✨ Bazar Estelar**.',
      };
    }
    foodName = `${item.emoji} ${item.servingName || item.name}`;
    actualFoodId = item.id;
    deltas = { ...item.effects, careInc: true, bondXp: 8 };
    if (pet.personality === 'guloso') {
      deltas.happiness = Math.round((deltas.happiness || 0) * 1.2);
      deltas.hunger = Math.round((deltas.hunger || 0) * 1.1);
      extraNotes.push(`*${PET_PERSONALITIES.guloso.triggerLabel}*`);
    }
    if (item.id === 'food_bento' && pet.equipped_bg === 'sakura') {
      deltas.happiness = Math.round((deltas.happiness || 0) * 1.25);
      deltas.xp = Math.round((deltas.xp || 0) * 1.2);
      extraNotes.push('*🌸 Bento no Jardim Sakura!*');
    }
  }

  const atmo = getWorldAtmosphere();
  const atmoBonus = getAtmosphereBonus(atmo);
  deltas.bondXp = Math.round((deltas.bondXp || 6) * atmoBonus.bondMult);

  // Passiva de bioma Reino dos Doces + reação de comida quentinha no frio/chuva!
  if (pet.equipped_bg === 'doces') {
    deltas.hunger = Math.round((deltas.hunger || 0) * 1.2);
    deltas.happiness = Math.round((deltas.happiness || 0) * 1.2);
    extraNotes.push('*🍭 Reino dos Doces: +20% Fome e Humor!*');
  }
  const isWarmFood = Boolean(PET_SHOP[actualFoodId]?.isWarm);
  if (isWarmFood && (atmo.weather === 'chuva' || atmo.weather === 'tempestade' || pet.equipped_bg === 'neve')) {
    deltas.happiness = Math.round((deltas.happiness || 0) * 1.2);
    deltas.energy = (deltas.energy || 0) + 6;
    extraNotes.push('*🔥 Comida quentinha com esse tempo deu +20% Humor & +6⚡!*');
  }

  const res = petRepo.addXpAndStats(userId, { ...deltas, is_sleeping: false });
  const econGuild = resolveGuild(guildId, res.pet);
  const wishBanner = checkAndFulfillWish(userId, 'feed', econGuild);
  const giftBanner = rollPetSurpriseGift(userId, econGuild);
  if (wishBanner) extraNotes.push(wishBanner);
  if (giftBanner) extraNotes.push(giftBanner);
  const dailyRes = markDailyTask(userId, 'fed', econGuild);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const banners = appendBanners(res, dailyRes, unlocked, extraNotes);

  const remRow = petRepo.getInventory(userId).find((r) => r.item_id === actualFoodId);
  const remNote =
    actualFoodId !== 'free_snack' && (PET_SHOP[actualFoodId]?.servings || 1) > 1
      ? remRow?.quantity
        ? ` *(restam ${remRow.quantity})*`
        : ' *(última fatia/porção!)*'
      : '';

  return {
    ok: true,
    pet: petRepo.getPet(userId),
    foodId: actualFoodId,
    foodName,
    leveledUp: res.leveledUp,
    evolved: res.evolved,
    gifAction: 'eat',
    message: `🍽️ **${res.pet.name}** saboreou **${foodName}**${remNote}! \`+${res.xpGain} XP\`${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: dailyRes.daily,
    achievements: getUnlockedAchievements(userId),
  };
}

function performBath(userId, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key === 'ovo') return { ok: false, error: 'Ovos não tomam banho!' };
  if (pet.hygiene >= 100) return { ok: false, error: `🫧 **${pet.name}** já está **100% limpinho** e cheiroso!` };

  const atmo = getWorldAtmosphere();
  const isColdBath = pet.equipped_bg === 'neve' || atmo.weather === 'tempestade';
  const res = petRepo.addXpAndStats(userId, {
    hygiene: 100,
    happiness: isColdBath ? 20 : 12,
    energy: -4,
    xp: 18,
    careInc: true,
    bondXp: 7,
    is_sleeping: false,
  });
  const econGuild = resolveGuild(guildId, res.pet);
  const extraNotes = [];
  if (isColdBath) {
    extraNotes.push('*♨️ "Brrr! Ainda bem que a água da Fonte estava quentinha com vapor!" (+8 Humor extra)*');
  }
  // 🫧✨ Surpresa da Bolha Dourada (~42% de chance durante o banho!)
  let goldenBubble = null;
  if (Math.random() < 0.42) {
    if (Math.random() < 0.65) {
      const bonusCoins = 25 + Math.floor(Math.random() * 21);
      economyRepo.addWallet(econGuild, userId, bonusCoins);
      goldenBubble = `🫧✨ **Bolha Dourada estourou!** Você achou **+${bonusCoins} moedas** brilhando na espuma!`;
    } else {
      petRepo.addInventoryItem(userId, 'mat_po_cometa', 1);
      goldenBubble = `🫧✨ **Bolha Dourada estourou!** Você coletou **1x ✨ Pó de Cometa** na Fonte!`;
    }
    extraNotes.push(goldenBubble);
  }
  const wishBanner = checkAndFulfillWish(userId, 'bath', econGuild);
  if (wishBanner) extraNotes.push(wishBanner);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const banners = appendBanners(res, null, unlocked, extraNotes);

  return {
    ok: true,
    pet: petRepo.getPet(userId),
    leveledUp: res.leveledUp,
    evolved: res.evolved,
    gifAction: 'bath',
    message: `🫧 **${res.pet.name}** saiu da Fonte Estelar **100% limpinho** e cheiroso! \`+${res.xpGain} XP\`${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: getDailyTasks(userId),
    achievements: getUnlockedAchievements(userId),
  };
}

function performSleep(userId, mode = 'toggle', guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key === 'ovo') return { ok: false, error: 'Use **🔥 Aquecer** para cuidar do Ovo Estelar!' };

  const nextSleep = mode === 'sleep' ? true : mode === 'wake' ? false : !pet.is_sleeping;
  const atmo = getWorldAtmosphere();
  const atmoBonus = getAtmosphereBonus(atmo);
  const extraNotes = [];
  let energyGain = 0;

  if (nextSleep) {
    let sleepBonusMult = atmoBonus.sleepMult;
    const hasBed = pet.equipped_decor === 'cama';
    const hasWarm = WARM_OUTFITS.has(pet.equipped_outfit || 'none');
    if (pet.equipped_bg === 'quarto') {
      sleepBonusMult *= 1.15;
      extraNotes.push('*🔭 Cabine Estelar: +15% descanso aconchegante!*');
    } else if (pet.equipped_bg === 'neve' && hasWarm) {
      sleepBonusMult *= 1.2;
      extraNotes.push('*❄️ Pico Nevado + Agasalho: +20% sono quentinho!*');
    } else if (hasBed) {
      sleepBonusMult *= 1.2;
      extraNotes.push('*🛏️ Caminha Fofinha: +20% descanso extra!*');
    } else if (pet.equipped_bg === 'vulcao' || (atmo.weather === 'tempestade' && ['praia', 'floresta', 'neve'].includes(pet.equipped_bg))) {
      extraNotes.push('*💭 Dica: dormir com 🛏️ Caminha Fofinha ou na 🔭 Cabine Estelar rende bem mais energia!*');
    }

    energyGain = Math.round((pet.personality === 'dorminhoco' ? 18 : 12) * sleepBonusMult);
    if (pet.personality === 'dorminhoco') extraNotes.push(`*${PET_PERSONALITIES.dorminhoco.triggerLabel}*`);
    if (atmoBonus.key === 'noite') extraNotes.push(`*${atmoBonus.label}*`);
  }

  const res = petRepo.addXpAndStats(userId, {
    is_sleeping: nextSleep,
    energy: energyGain,
    xp: nextSleep ? 6 : 0,
    careInc: nextSleep,
    bondXp: nextSleep ? 4 : 0,
  });
  const econGuild = resolveGuild(guildId, res.pet);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const banners = appendBanners(res, null, unlocked, extraNotes);

  return {
    ok: true,
    pet: res.pet,
    isSleeping: nextSleep,
    gifAction: nextSleep ? 'sleep' : 'idle',
    message: nextSleep
      ? `🌙 **${res.pet.name}** foi descansar na Cabine Estelar! Enquanto dorme, a energia sobe continuamente (**+${pet.personality === 'dorminhoco' ? '60' : '45'}%/h**) — ou clique em **✨ Sonhar** para entrar no sonho dele e acordar revigorado na hora!${banners.length ? `\n${banners.join('\n')}` : ''}`
      : `☀️ **${res.pet.name}** acordou na Cabine Estelar com **${res.pet.energy}% de energia**, pronto para a aventura!`,
    unlocked,
    daily: getDailyTasks(userId),
    achievements: getUnlockedAchievements(userId),
  };
}

/**
 * Evento Interativo ✨ Sonhar (enquanto dorme): escolha o rumo do sonho e acorde
 * imediatamente com +45% energia + recompensas surpresa (cooldown 3 min)!
 */
function performDreamChoice(userId, dreamId = null, choiceIdx = 0, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key === 'ovo') return { ok: false, error: 'Ovos ainda não sonham!' };
  if (!pet.is_sleeping) {
    return { ok: false, error: `☀️ **${pet.name}** já está acordado! Coloque para **🌙 Dormir** primeiro para sonhar.` };
  }

  const cdLeft = petRepo.getCooldownRemainingMs(userId, 'dream');
  if (cdLeft > 0) {
    const secs = Math.ceil(cdLeft / 1000);
    return {
      ok: false,
      error: `✨ **${pet.name}** acabou de ter um sonho épico! Aguarde **${secs}s** ou clique em **☀️ Acordar**.`,
    };
  }
  petRepo.setCooldown(userId, 'dream', 180_000);

  const dream = DREAM_SCENARIOS.find((d) => d.id === dreamId) || DREAM_SCENARIOS[0];
  const choice = dream.choices[Number(choiceIdx)] || dream.choices[0];
  const econGuild = resolveGuild(guildId, pet);

  const [minC, maxC] = choice.coins || [25, 45];
  let coins = minC + Math.floor(Math.random() * (maxC - minC + 1));
  coins = applyCoinItemBonus(pet, coins);
  coins = Math.round(coins * (pet.bond?.coinMult || 1));
  economyRepo.addWallet(econGuild, userId, coins);

  const extraLoot = [`⚡ **+45% Energia**`, `🪙 **+${coins} moedas**`];
  let foundMat = null;
  if (choice.matChance && Math.random() < choice.matChance) {
    const matId = Math.random() < 0.7 ? 'mat_po_cometa' : 'mat_frag_lunar';
    foundMat = PET_MATERIALS[matId];
    if (foundMat) {
      petRepo.addInventoryItem(userId, matId, 1);
      extraLoot.push(`${foundMat.emoji} **1x ${foundMat.name}**`);
    }
  }
  let foundFood = null;
  if (choice.foodBonus && PET_SHOP[choice.foodBonus]) {
    foundFood = PET_SHOP[choice.foodBonus];
    petRepo.addInventoryItem(userId, foundFood.id, 1);
    extraLoot.push(`${foundFood.emoji} **1x ${foundFood.servingName || foundFood.name}**`);
  }

  const res = petRepo.addXpAndStats(userId, {
    is_sleeping: false,
    energy: 45,
    happiness: 14 + (choice.happyBonus || 0),
    xp: choice.xp || 18,
    careInc: true,
    bondXp: 9,
  });
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const banners = appendBanners(res, null, unlocked);

  return {
    ok: true,
    pet: petRepo.getPet(userId),
    coins,
    foundMat,
    foundFood,
    gifAction: 'dream',
    message: `${choice.story(res.pet.name)}\n> ${extraLoot.join('  •  ')}  •  ✨ **+${res.xpGain} XP**${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: getDailyTasks(userId),
    achievements: getUnlockedAchievements(userId),
  };
}

function performPetCare(userId, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key === 'ovo') return performEggCare(userId, 'pet', guildId);

  const wasSleeping = Boolean(pet.is_sleeping);
  const econGuild = resolveGuild(guildId, pet);

  // Recusa de Carinho baseada no Humor & Estado (quando acordado!)
  if (!wasSleeping) {
    let refuseChance = 0;
    let refuseReason = '';

    if (pet.hunger <= 25) {
      refuseChance = 0.68;
      refuseReason = `😤 **${pet.name}** desviou do seu carinho com a barriguinha roncando! *"Primeiro comida na 🍲 Cozinha Estelar, depois carinho!"*`;
    } else if (pet.hygiene <= 25) {
      refuseChance = 0.62;
      refuseReason = `😖 **${pet.name}** correu pro canto todo sujinho! *"Não encosta em mim assim — preciso de um banho na 🫧 Fonte Estelar!"*`;
    } else if (pet.energy <= 20) {
      refuseChance = 0.58;
      refuseReason = `🥱 **${pet.name}** afastou sua mão bocejando... *"Tô sem energia nenhuma, me deixa 🌙 dormir um pouquinho..."*`;
    } else if (pet.happiness <= 30) {
      refuseChance = 0.55;
      refuseReason = `🥺 **${pet.name}** virou de ladinho fazendo biquinho e recusou o carinho... *"Tô meio chateado! Tenta brincar comigo, dar um lanche ou insistir com jeitinho!"*`;
    }

    if (refuseChance > 0) {
      if ((pet.bond?.level || 1) >= 4) refuseChance -= 0.18;
      const alreadyRefusedJustNow = lastPetWasRefused.has(userId);

      if (!alreadyRefusedJustNow && Math.random() < Math.max(0.15, refuseChance)) {
        lastPetWasRefused.add(userId);
        petRepo.incrementRefusedCount(userId);
        const unlocked = checkAndUnlockAchievements(userId, econGuild);
        const achText = formatUnlockedBanner(unlocked);
        return {
          ok: true,
          refused: true,
          pet: petRepo.getPet(userId),
          gifAction: 'refuse_pet',
          message: `${refuseReason}${achText ? `\n${achText}` : ''}`,
          unlocked,
          daily: getDailyTasks(userId),
          achievements: getUnlockedAchievements(userId),
        };
      }
    }
    lastPetWasRefused.delete(userId);
  }

  const cdLeft = petRepo.getCooldownRemainingMs(userId, 'pet_xp');
  const canGainXp = cdLeft <= 0;
  if (canGainXp) petRepo.setCooldown(userId, 'pet_xp', 15_000);

  const atmoBonus = getAtmosphereBonus(getWorldAtmosphere());
  const xpGain = canGainXp ? 10 : 0;
  const bondGain = canGainXp ? Math.round(7 * atmoBonus.bondMult) : 0;
  const praiaMult = pet.equipped_bg === 'praia' ? 1.15 : 1;
  const res = petRepo.addXpAndStats(userId, {
    happiness: canGainXp ? Math.round(14 * atmoBonus.happyMult * praiaMult) : 4,
    energy: wasSleeping && canGainXp ? 8 : 0,
    xp: xpGain,
    careInc: canGainXp,
    bondXp: bondGain,
  });

  const extraNotes = [];
  if (canGainXp && pet.equipped_bg === 'sakura') extraNotes.push('*🌸 Jardim Sakura: +25% Vínculo!*');
  if (canGainXp && pet.equipped_bg === 'praia') extraNotes.push('*🏖️ Enseada das Estrelas: +15% Humor!*');
  let spontaneousTrick = false;
  if (canGainXp && !wasSleeping && (pet.happiness || 0) >= 80 && Math.random() < 0.3) {
    spontaneousTrick = true;
    economyRepo.addWallet(econGuild, userId, 12);
    extraNotes.push(`🌟 **Pirueta Espontânea!** Empolgado de alegria, **${res.pet.name}** deu uma cambalhota e achou **+12 moedas**!`);
  }
  if (canGainXp && !wasSleeping) {
    const giftBanner = rollPetSurpriseGift(userId, econGuild);
    if (giftBanner) extraNotes.push(giftBanner);
  }
  const unlocked = canGainXp ? checkAndUnlockAchievements(userId, econGuild) : [];
  const banners = appendBanners(res, null, unlocked, extraNotes);

  return {
    ok: true,
    refused: false,
    pet: petRepo.getPet(userId),
    wasSleeping,
    leveledUp: res.leveledUp,
    evolved: res.evolved,
    gifAction: wasSleeping ? 'sleep_pet' : spontaneousTrick ? 'trick' : 'pet',
    message: wasSleeping
      ? `💤💙 **Soninho Bom!** **${res.pet.name}** sorriu dormindo${xpGain ? ` (+8% energia • \`+${res.xpGain} XP\`)` : ''}!${banners.length ? `\n${banners.join('\n')}` : ''}`
      : `💙 **${res.pet.name}** adorou o carinho!${xpGain ? ` \`+${res.xpGain} XP\` • \`+${bondGain} ❤️\`` : ' *(aguarde 15s para mais XP)*'}${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: getDailyTasks(userId),
    achievements: getUnlockedAchievements(userId),
  };
}

const WARM_OUTFITS = new Set(['moletom', 'lenco', 'kimono', 'manto_cometa', 'capa']);
const RAIN_GEAR = new Set(['moletom', 'capa', 'armadura', 'manto_cometa']);
const HEAT_GEAR = new Set(['armadura', 'manto_cometa']);
const STORM_SEA_GEAR = new Set(['pirata', 'astronauta', 'capa', 'manto_cometa']);
const LIGHT_GEAR = new Set(['goggles', 'astronauta', 'diadema', 'drone', 'mini_cometa']);

/**
 * Avalia se o monstrinho aceita ou recusa brincar considerando:
 * - Evento Raro ☄️ Chuva de Meteoros (libera tudo + 30% bônus!)
 * - Clima real, Horário, Bioma/Cenário equipado, Trajes e Personalidade!
 */
function evaluatePlayConditions(pet, gameKey = 'futebol', now = new Date()) {
  const atmo = getWorldAtmosphere(now);
  const bg = pet?.equipped_bg || 'quarto';
  const outfit = pet?.equipped_outfit || 'none';
  const hat = pet?.equipped_hat || 'none';
  const pers = pet?.personality || 'guardiao';
  const hour = now.getHours();
  const isLateNight = hour >= 23 || hour <= 4;
  const name = pet?.name || 'Seu monstrinho';

  // ☄️ Evento Raro Chuva de Meteoros: libera TODAS as brincadeiras com super bônus!
  if (atmo.weather === 'meteoros') {
    return {
      allowed: true,
      refused: false,
      tag: '☄️ Meteoros!',
      reason: null,
      hint: null,
      gifAction: PLAY_MINIGAMES[gameKey]?.action || 'play_game',
      bonusMult: 1.3,
      bonusLabel: '☄️ Chuva de Meteoros no céu (+30% XP & moedas!)',
    };
  }

  // 1. ⚽ FUTEBOL (ao ar livre — mais sensível a clima e ambiente!)
  if (gameKey === 'futebol') {
    if (bg === 'espaco') {
      if (hat === 'astronauta') {
        return {
          allowed: true,
          refused: false,
          tag: '🌌 Gravidade Zero',
          reason: null,
          hint: null,
          gifAction: 'play_futebol',
          bonusMult: 1.2,
          bonusLabel: '🔭 Elmo Estelar ativou Futebol Espacial (+20% bônus!)',
        };
      }
      return {
        allowed: false,
        refused: true,
        tag: '🌌 Sem gravidade',
        reason: `🌌 **${name}** olhou a bola flutuando na **Cúpula do Observatório**! *"Sem gravidade ela vai parar em Marte! Equipe o 🔭 **Elmo Estelar** ou vamos jogar **🎲 Cartas / 🎁 3 Baús**!"*`,
        hint: 'Equipe o Elmo Estelar na Cabine ou troque de cenário.',
        gifAction: 'refuse_play',
        bonusMult: 1,
        bonusLabel: null,
      };
    }
    if (atmo.weather === 'tempestade') {
      return {
        allowed: false,
        refused: true,
        tag: '⛈️ Tempestade',
        reason: `⛈️ **${name}** olhou os raios caindo na Arena e correu para dentro! *"Futebol debaixo de tempestade nem pensar — vamos jogar **🎲 Cartas** ou **🎁 3 Baús** no abrigo!"*`,
        hint: 'Aguarde a tempestade passar ou escolha uma brincadeira coberta.',
        gifAction: 'refuse_play',
        bonusMult: 1,
        bonusLabel: null,
      };
    }
    if (atmo.weather === 'chuva') {
      if (RAIN_GEAR.has(outfit) || pers === 'aventureiro') {
        const via = pers === 'aventureiro' ? '⚡ Aventureiro' : '🧥 Traje impermeável';
        return {
          allowed: true,
          refused: false,
          tag: '🌧️ Protegido',
          reason: null,
          hint: null,
          gifAction: 'play_futebol',
          bonusMult: 1.15,
          bonusLabel: `${via} encarou a chuva (+15% bônus!)`,
        };
      }
      return {
        allowed: false,
        refused: true,
        tag: '🌧️ Chovendo',
        reason: `🌧️ **${name}** olhou o gramado encharcado e balançou a cabeça! *"Não quero me enlamear todo nessa chuva! Equipe um 🧥 **Casaco Estelar** ou escolha **🎲 Cartas / 🧠 Charada** lá dentro!"*`,
        hint: 'Equipe Casaco, Capa, Armadura ou Manto na Cabine — ou brinque no abrigo.',
        gifAction: 'refuse_play',
        bonusMult: 1,
        bonusLabel: null,
      };
    }
    if (bg === 'neve' && !WARM_OUTFITS.has(outfit)) {
      return {
        allowed: false,
        refused: true,
        tag: '❄️ Muito frio',
        reason: `🥶 **${name}** tremeu de frio no **Pico Nevado** e recusou correr! *"Tá congelando aqui fora! Coloque um 🧥 **Casaco** ou 🧣 **Lenço** na Cabine ou troque de cenário!"*`,
        hint: 'Equipe um agasalho na Cabine ou troque o cenário do Pico Nevado.',
        gifAction: 'refuse_play',
        bonusMult: 1,
        bonusLabel: null,
      };
    }
    if (bg === 'vulcao' && !HEAT_GEAR.has(outfit) && hat !== 'astronauta') {
      return {
        allowed: false,
        refused: true,
        tag: '🌋 Calor extremo',
        reason: `🌋 **${name}** abanou as patinhas na **Ilha Vulcânica**! *"Tá quente demais para correr no futebol! Equipe uma 🛡️ **Armadura / Elmo Estelar** ou vá jogar **🎲 Cartas** na sombra!"*`,
        hint: 'Equipe Armadura/Elmo Estelar ou mude o cenário.',
        gifAction: 'refuse_play',
        bonusMult: 1,
        bonusLabel: null,
      };
    }
    if (atmo.weather === 'limpo' && (atmo.period === 'dia' || atmo.period === 'tarde' || bg === 'praia' || bg === 'floresta')) {
      return {
        allowed: true,
        refused: false,
        tag: '✨ Clima perfeito',
        reason: null,
        hint: null,
        gifAction: 'play_futebol',
        bonusMult: 1.2,
        bonusLabel: '☀️ Clima ideal para Futebol (+20% moedas e XP!)',
      };
    }
  }

  // 2. 🧠 CHARADA CÓSMICA (Salão Astral — precisa de silêncio na tempestade, salvo com Fones!)
  if (gameKey === 'charada') {
    if (atmo.weather === 'tempestade') {
      if (hat === 'headset' || pers === 'aventureiro') {
        const via = hat === 'headset' ? '🎧 Fones do Inventor' : '⚡ Aventureiro';
        return {
          allowed: true,
          refused: false,
          tag: '🎧 Concentrado',
          reason: null,
          hint: null,
          gifAction: 'play_charada',
          bonusMult: 1.15,
          bonusLabel: `${via} abafou os trovões na Charada (+15% bônus!)`,
        };
      }
      return {
        allowed: false,
        refused: true,
        tag: '⛈️ Barulho',
        reason: `⛈️ **${name}** tapou as orelhinhas com os trovões! *"Não consigo pensar na charada com esse barulhão! Equipe 🎧 **Fones do Inventor** ou abra **🎁 3 Baús**!"*`,
        hint: 'Equipe Fones do Inventor ou escolha 3 Baús / Cartas durante a tempestade.',
        gifAction: 'refuse_play',
        bonusMult: 1,
        bonusLabel: null,
      };
    }
    if (isLateNight && pers === 'dorminhoco') {
      return {
        allowed: false,
        refused: true,
        tag: '😴 Com sono',
        reason: `😴 **${name}** bocejou olhando a charada... *"Já é madrugada e meu cérebro de Dorminhoco desligou! Vamos abrir **🎁 3 Baús** ou **🌙 Dormir**!"*`,
        hint: 'De madrugada, Dorminhocos preferem 3 Baús, Cartas ou Dormir.',
        gifAction: 'refuse_play',
        bonusMult: 1,
        bonusLabel: null,
      };
    }
    if (bg === 'biblioteca' || bg === 'espaco' || bg === 'sakura' || atmo.weather === 'chuva') {
      return {
        allowed: true,
        refused: false,
        tag: '✨ Mente afiada',
        reason: null,
        hint: null,
        gifAction: 'play_charada',
        bonusMult: 1.2,
        bonusLabel: '🧠 Ambiente perfeito para Charada Cósmica (+20% moedas e XP!)',
      };
    }
  }

  // 3. 🎁 3 BAÚS MISTERIOSOS (Cofre Estelar — abrigo divertido e lucrativo!)
  if (gameKey === 'baus') {
    if (bg === 'castelo' || bg === 'planetario' || bg === 'sakura' || atmo.period === 'noite') {
      return {
        allowed: true,
        refused: false,
        tag: '✨ Sorte Alta',
        reason: null,
        hint: null,
        gifAction: 'play_baus',
        bonusMult: 1.2,
        bonusLabel: '🎁 Brilho estelar no Cofre dos Baús (+20% moedas e XP!)',
      };
    }
  }

  // 4. 🎲 CARTAS (Sala de Jogos coberta — sempre disponível como abrigo seguro!)
  if (gameKey === 'game') {
    if (atmo.weather === 'chuva' || atmo.weather === 'tempestade' || bg === 'gamer' || bg === 'quarto' || bg === 'espaco') {
      return {
        allowed: true,
        refused: false,
        tag: '✨ Aconchegante',
        reason: null,
        hint: null,
        gifAction: 'play_game',
        bonusMult: 1.2,
        bonusLabel: '🎲 Clima perfeito para Duelo de Cartas (+20% moedas e XP!)',
      };
    }
  }

  return {
    allowed: true,
    refused: false,
    tag: null,
    reason: null,
    hint: null,
    gifAction: PLAY_MINIGAMES[gameKey]?.action || 'play_game',
    bonusMult: 1,
    bonusLabel: null,
  };
}

/**
 * Resolve 1 clique de Minijogo em Brincar (Futebol, Jogos, Pintar, Dançar).
 * Respeita Clima & Ambiente (pode recusar ou ganhar +20% bônus!).
 * NUNCA incrementa `wins` (vitórias de duelo ficam separadas!).
 */
function performPlayMinigame(userId, gameKey = 'futebol', choiceKey = null, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key === 'ovo') return { ok: false, error: 'Ovos ainda não brincam! Alcance o Nível 2.' };

  const game = PLAY_MINIGAMES[gameKey] || PLAY_MINIGAMES.futebol;
  const cond = evaluatePlayConditions(pet, game.key);
  const econGuild = resolveGuild(guildId, pet);

  if (cond.refused) {
    petRepo.incrementRefusedCount(userId);
    const unlocked = checkAndUnlockAchievements(userId, econGuild);
    const achText = formatUnlockedBanner(unlocked);
    return {
      ok: true,
      refused: true,
      condition: cond,
      pet: petRepo.getPet(userId),
      gifAction: 'refuse_play',
      message: `${cond.reason}${achText ? `\n${achText}` : ''}`,
      unlocked,
      daily: getDailyTasks(userId),
      achievements: getUnlockedAchievements(userId),
    };
  }

  if (pet.energy < game.minEnergy) {
    return {
      ok: false,
      error: `🥱 **${pet.name}** está sem energia (${pet.energy}%)! Coloque para **🌙 Dormir** antes de brincar.`,
    };
  }

  const atmo = getWorldAtmosphere();
  const atmoBonus = getAtmosphereBonus(atmo);
  const validChoice = game.choices.find((c) => c.key === choiceKey) || game.choices[0] || { key: choiceKey || '0', label: '' };
  let won = false;
  let story = '';
  let bonusLootLine = '';

  if (game.key === 'futebol') {
    const gk = ['esq', 'meio', 'dir'][Math.floor(Math.random() * 3)];
    won = validChoice.key !== gk;
    const labelMap = { esq: 'esquerda', meio: 'meio', dir: 'direita' };
    story = won
      ? `⚽ **GOLAÇO!** **${pet.name}** mandou no canto (${labelMap[validChoice.key]}) e o goleiro caiu para a ${labelMap[gk]}!`
      : `🧤 **Na trave!** O goleiro adivinhou o canto (${labelMap[gk]}), mas **${pet.name}** se divertiu muito treinando!`;
  } else if (game.key === 'game') {
    const botPick = ['estrela', 'escudo', 'cometa'][Math.floor(Math.random() * 3)];
    const beats = { estrela: 'escudo', escudo: 'cometa', cometa: 'estrela' };
    won = beats[validChoice.key] === botPick;
    const draw = validChoice.key === botPick;
    const emojiMap = { estrela: '⭐ Estrela', escudo: '🛡️ Escudo', cometa: '☄️ Cometa' };
    story = won
      ? `🎲 **Vitória na Mesa!** ${emojiMap[validChoice.key]} venceu ${emojiMap[botPick]} do Autômato!`
      : draw
      ? `🎲 **Empate Cósmico!** Ambos jogaram ${emojiMap[validChoice.key]} — partida super disputada!`
      : `🎲 O Autômato jogou ${emojiMap[botPick]} contra ${emojiMap[validChoice.key]}, mas **${pet.name}** aprendeu novos truques!`;
  } else if (game.key === 'baus') {
    const chestKeys = ['safira', 'dourado', 'cosmico'];
    const jackpotKey = chestKeys[Math.floor(Math.random() * chestKeys.length)];
    const remaining = chestKeys.filter((k) => k !== jackpotKey);
    const mediumKey = remaining[Math.floor(Math.random() * remaining.length)];
    const chestLabels = { safira: '💎 Baú Safira', dourado: '👑 Baú Dourado', cosmico: '🌌 Baú Cósmico' };
    const picked = chestLabels[validChoice.key] || '🎁 Baú';

    if (validChoice.key === jackpotKey) {
      won = true;
      story = `🎁💥 **JACKPOT NO ${picked.toUpperCase()}!** **${pet.name}** abriu o baú dourado e choveu tesouro estelar!`;
      if (Math.random() < 0.5) {
        const matId = Math.random() < 0.7 ? 'mat_po_cometa' : 'mat_frag_lunar';
        const mat = PET_MATERIALS[matId];
        if (mat) {
          petRepo.addInventoryItem(userId, matId, 1);
          bonusLootLine = `  •  ${mat.emoji} **1x ${mat.name}**`;
        }
      }
    } else if (validChoice.key === mediumKey) {
      won = false;
      story = `🎁✨ **Bom achado!** O **${picked}** tinha um saco de moedas *(o Jackpot estava no ${chestLabels[jackpotKey]})*!`;
    } else {
      won = false;
      petRepo.addInventoryItem(userId, 'food_maca', 1);
      bonusLootLine = `  •  🍎 **1x Maçã Crocante**`;
      story = `🎁😄 **Surpresa engraçada!** Dentro do **${picked}** tinha uma maçã brilhante *(o Jackpot estava no ${chestLabels[jackpotKey]})*!`;
    }
  } else {
    // 🧠 Charada Cósmica: choiceKey no formato "riddleId:optIdx"
    const [rid, idxStr] = String(choiceKey || '').split(':');
    const riddle = COSMIC_RIDDLES.find((r) => r.id === rid) || COSMIC_RIDDLES[0];
    const pickedIdx = Number.parseInt(idxStr, 10);
    const correctOpt = riddle.options[riddle.answer];
    won = !Number.isNaN(pickedIdx) && pickedIdx === riddle.answer;
    story = won
      ? `🧠✨ **ACERTOU NA MOSCA!** Resposta: **${correctOpt.emoji} ${correctOpt.label}** — *${riddle.funFact}*`
      : `🧠😅 **Quase!** A resposta certa era **${correctOpt.emoji} ${correctOpt.label}** — *${riddle.funFact}*`;
  }

  let coins = game.baseCoins + (won ? game.winBonusCoins : 0);
  if (pet.stage.key === 'jovem') coins = Math.round(coins * 1.1);
  if (pet.stage.key === 'lendario') coins = Math.round(coins * 1.15);
  if (cond.bonusMult > 1) coins = Math.round(coins * cond.bonusMult);
  if (pet.combo) coins = Math.round(coins * 1.15);
  coins = applyCoinItemBonus(pet, coins);
  coins = Math.round(coins * (pet.bond?.coinMult || 1));

  const xpTotal = Math.round((game.baseEffects.xp + (won ? game.winBonusXp : 0)) * atmoBonus.xpMult * (cond.bonusMult || 1));
  const happyTotal = Math.round(game.baseEffects.happiness * atmoBonus.happyMult);

  economyRepo.addWallet(econGuild, userId, coins);

  const res = petRepo.addXpAndStats(userId, {
    ...game.baseEffects,
    happiness: happyTotal,
    xp: xpTotal,
    careInc: true,
    bondXp: won ? 9 : 6,
    is_sleeping: false,
  });

  const dailyRes = markDailyTask(userId, 'played', econGuild);
  const extraNotes = [];
  if (cond.bonusLabel) extraNotes.push(`*${cond.bonusLabel}*`);
  else if (atmoBonus.key === 'noite' || atmoBonus.key === 'dia') extraNotes.push(`*${atmoBonus.label}*`);
  if (pet.combo) extraNotes.push(`*${pet.combo.emoji} Combo ${pet.combo.name}: +15% XP e moedas!*`);
  const wishBanner = checkAndFulfillWish(userId, `play_${game.key}`, econGuild);
  const giftBanner = rollPetSurpriseGift(userId, econGuild);
  if (wishBanner) extraNotes.push(wishBanner);
  if (giftBanner) extraNotes.push(giftBanner);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const banners = appendBanners(res, dailyRes, unlocked, extraNotes);

  return {
    ok: true,
    pet: petRepo.getPet(userId),
    won,
    coins,
    xpGain: res.xpGain,
    leveledUp: res.leveledUp,
    evolved: res.evolved,
    gifAction: game.action,
    message: `${story}\n> 🪙 **+${coins} moedas** • ✨ **+${res.xpGain} XP** • 💖 **+${happyTotal} Humor**${bonusLootLine}${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: dailyRes.daily,
    achievements: getUnlockedAchievements(userId),
  };
}

/**
 * Avalia clima e horário para Expedições (Ilha na tempestade, Bosque de madrugada; Caverna sempre segura!).
 */
function evaluateExpeditionConditions(pet, destKey = 'floresta', now = new Date()) {
  const atmo = getWorldAtmosphere(now);
  const hat = pet?.equipped_hat || 'none';
  const outfit = pet?.equipped_outfit || 'none';
  const eye = pet?.equipped_eyewear || 'none';
  const toy = pet?.equipped_toy || 'none';
  const pers = pet?.personality || 'guardiao';
  const hour = now.getHours();
  const isLateNight = hour >= 23 || hour <= 4;
  const name = pet?.name || 'Seu monstrinho';

  if (atmo.weather === 'meteoros') {
    return {
      allowed: true,
      refused: false,
      tag: '☄️ Meteoros!',
      reason: null,
      hint: null,
      coinMult: 1.25,
      xpMult: 1.25,
      dropBonus: 0.3,
      bonusLabel: '☄️ Chuva de Meteoros: +50% materiais raros!',
    };
  }

  if (destKey === 'ilha' && atmo.weather === 'tempestade') {
    const hasSeaGear = STORM_SEA_GEAR.has(hat) || STORM_SEA_GEAR.has(outfit) || pers === 'aventureiro';
    if (hasSeaGear) {
      return {
        allowed: true,
        refused: false,
        tag: '🌊 Navegador',
        reason: null,
        hint: null,
        coinMult: 1.25,
        xpMult: 1.15,
        dropBonus: 0.2,
        bonusLabel: '🌊 Equipamento encarou a tempestade rumo à Ilha (+25% moedas & drops!)',
      };
    }
    return {
      allowed: false,
      refused: true,
      tag: '⛈️ Mar agitado',
      reason: `⛈️ **${name}** olhou as ondas gigantes rumo à **Ilha das Estrelas** e recuou! *"O mar está bravo demais! Equipe 🏴‍☠️ **Chapéu Pirata**, 🔭 **Elmo Estelar**, 🦸 **Capa** ou explore a **💎 Caverna**!"*`,
      hint: 'Equipe Chapéu Pirata, Elmo Estelar ou Capa na Cabine — ou vá para a Caverna.',
      coinMult: 1,
      xpMult: 1,
      dropBonus: 0,
      bonusLabel: null,
    };
  }

  if (destKey === 'floresta' && isLateNight) {
    const hasLight =
      LIGHT_GEAR.has(eye) ||
      LIGHT_GEAR.has(hat) ||
      LIGHT_GEAR.has(toy) ||
      pers === 'guardiao' ||
      pers === 'aventureiro';
    if (hasLight) {
      return {
        allowed: true,
        refused: false,
        tag: '🔦 Iluminado',
        reason: null,
        hint: null,
        coinMult: 1.1,
        xpMult: 1.2,
        dropBonus: 0.1,
        bonusLabel: '🔦 Trilha iluminada de madrugada no Bosque (+20% XP!)',
      };
    }
    return {
      allowed: false,
      refused: true,
      tag: '🌑 Muito escuro',
      reason: `🌑 **${name}** espiou o **Bosque Luminoso** no breu da madrugada e recuou! *"Tá escuro demais lá dentro! Equipe 🥽 **Óculos do Zelo**, 🌠 **Diadema**, ✨ **Estrela-Guia** ou explore a **💎 Caverna**!"*`,
      hint: 'Equipe Óculos do Zelo, Elmo, Diadema ou Estrela-Guia — ou vá para a Caverna.',
      coinMult: 1,
      xpMult: 1,
      dropBonus: 0,
      bonusLabel: null,
    };
  }

  if (destKey === 'caverna' && (atmo.weather === 'chuva' || atmo.weather === 'tempestade')) {
    return {
      allowed: true,
      refused: false,
      tag: '✨ Abrigo Rico',
      reason: null,
      hint: null,
      coinMult: 1.1,
      xpMult: 1.1,
      dropBonus: 0.15,
      bonusLabel: '💎 Caverna protegida da chuva (+15% Fragmentos Lunares!)',
    };
  }

  return {
    allowed: true,
    refused: false,
    tag: null,
    reason: null,
    hint: null,
    coinMult: 1,
    xpMult: 1,
    dropBonus: 0,
    bonusLabel: null,
  };
}

function rollExpeditionEncounter(destinationKey = 'floresta') {
  const dest = EXPEDITION_DESTINATIONS[destinationKey] || EXPEDITION_DESTINATIONS.floresta;
  const list = EXPEDITION_ENCOUNTERS[dest.key] || EXPEDITION_ENCOUNTERS.floresta;
  const enc = list[Math.floor(Math.random() * list.length)];
  return { destination: dest, encounter: enc };
}

function resolveExpeditionEncounter(userId, destinationKey = 'floresta', encounterId = null, choiceIdx = 1, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  if (pet.stage.key === 'ovo') return { ok: false, error: 'Ovos ainda não podem explorar! Alcance o Nível 2.' };

  const dest = EXPEDITION_DESTINATIONS[destinationKey] || EXPEDITION_DESTINATIONS.floresta;
  const expCond = evaluateExpeditionConditions(pet, dest.key);
  const econGuild = resolveGuild(guildId, pet);

  if (expCond.refused) {
    petRepo.incrementRefusedCount(userId);
    const unlocked = checkAndUnlockAchievements(userId, econGuild);
    const achText = formatUnlockedBanner(unlocked);
    return {
      ok: true,
      refused: true,
      condition: expCond,
      pet: petRepo.getPet(userId),
      gifAction: 'refuse_play',
      message: `${expCond.reason}${achText ? `\n${achText}` : ''}`,
      unlocked,
      daily: getDailyTasks(userId),
      achievements: getUnlockedAchievements(userId),
    };
  }

  if (pet.energy < dest.minEnergy) {
    return {
      ok: false,
      error: `🥱 Sem energia (${pet.energy}%) para explorar **${dest.title}**! Coloque para **🌙 Dormir** primeiro.`,
    };
  }

  const cdLeft = petRepo.getCooldownRemainingMs(userId, 'explore');
  if (cdLeft > 0) {
    return {
      ok: false,
      error: `🗺️ **${pet.name}** acabou de voltar de uma expedição! Aguarde **${Math.ceil(cdLeft / 1000)}s**.`,
    };
  }
  petRepo.setCooldown(userId, 'explore', 45_000);

  const list = EXPEDITION_ENCOUNTERS[dest.key] || EXPEDITION_ENCOUNTERS.floresta;
  const encounter = list.find((e) => e.id === encounterId) || list[0];
  const choice = encounter.choices[Number(choiceIdx)] || encounter.choices[1] || encounter.choices[0];

  const atmo = getWorldAtmosphere();
  const atmoBonus = getAtmosphereBonus(atmo);
  const extraNotes = [];

  const riskedAndFailed = choice.failChance && Math.random() < choice.failChance;
  const [minC, maxC] = dest.coinRange;
  let coins = minC + Math.floor(Math.random() * (maxC - minC + 1));
  coins = Math.round(coins * (riskedAndFailed ? 0.65 : choice.coinMult || 1));

  if (pet.personality === 'aventureiro') {
    coins = Math.round(coins * 1.1);
    extraNotes.push(`*${PET_PERSONALITIES.aventureiro.triggerLabel}*`);
  }
  if (pet.guardian_class === 'explorador') {
    coins = Math.round(coins * 1.2);
    extraNotes.push('*🔭 Classe Explorador Astral: +20% moedas & +30% drops!*');
  }
  if (atmoBonus.coinMult > 1) {
    coins = Math.round(coins * atmoBonus.coinMult);
    extraNotes.push(`*${atmoBonus.label}*`);
  }
  if (pet.stage.key === 'lendario') coins = Math.round(coins * 1.15);
  if (expCond.coinMult > 1) coins = Math.round(coins * expCond.coinMult);
  if (pet.equipped_bg === 'floresta' && dest.key === 'floresta') {
    coins = Math.round(coins * 1.15);
    extraNotes.push('*🌲 Bioma Bosque Luminoso: +15% moedas e XP!*');
  }
  if (pet.combo) {
    coins = Math.round(coins * 1.15);
    extraNotes.push(`*${pet.combo.emoji} Combo ${pet.combo.name}: +15% XP e moedas!*`);
  }
  if (expCond.bonusLabel) extraNotes.push(`*${expCond.bonusLabel}*`);
  coins = applyCoinItemBonus(pet, coins);
  coins = Math.round(coins * (pet.bond?.coinMult || 1));

  economyRepo.addWallet(econGuild, userId, coins);

  // Drop de Material Raro da Forja!
  let dropChance = dest.baseDropChance + (riskedAndFailed ? -0.15 : choice.dropBonus || 0) + (expCond.dropBonus || 0);
  if (pet.guardian_class === 'explorador') dropChance += 0.3;
  if (pet.equipped_bg === 'planetario') {
    dropChance += 0.2;
    extraNotes.push('*🪐 Planetário Dourado: +20% drops raros!*');
  }
  dropChance *= atmoBonus.dropMult;
  if (atmoBonus.key === 'tempestade' || atmoBonus.key === 'meteoros' || (atmoBonus.key === 'chuva' && dest.key === 'floresta')) {
    extraNotes.push(`*${atmoBonus.label}*`);
  }

  let foundMaterial = null;
  if (Math.random() < Math.min(0.96, Math.max(0.15, dropChance))) {
    const pool = pet.equipped_bg === 'vulcao' ? [...dest.materialPool, 'mat_cristal_solar'] : dest.materialPool;
    const matId = pool[Math.floor(Math.random() * pool.length)];
    foundMaterial = PET_MATERIALS[matId];
    if (foundMaterial) petRepo.addInventoryItem(userId, matId, 1);
  }

  // Drop de Comida!
  let foundFood = null;
  if (choice.foodGuaranteed || Math.random() < 0.32) {
    const foodId = dest.foodPool[Math.floor(Math.random() * dest.foodPool.length)];
    foundFood = PET_SHOP[foodId];
    if (foundFood) petRepo.addInventoryItem(userId, foodId, 1);
  }

  let xpTotal = Math.round((dest.effects.xp + (choice.xpBonus || 0)) * (expCond.xpMult || 1));
  if (pet.equipped_bg === 'floresta' && dest.key === 'floresta') xpTotal = Math.round(xpTotal * 1.15);
  if (atmoBonus.key === 'chuva' && dest.key === 'floresta') xpTotal = Math.round(xpTotal * 1.25);

  const energyDelta = dest.effects.energy + (riskedAndFailed ? choice.energyPenalty || -5 : 0);
  const res = petRepo.addXpAndStats(userId, {
    ...dest.effects,
    energy: energyDelta,
    xp: xpTotal,
    careInc: true,
    bondXp: 8 + (choice.bondBonus || 0),
    is_sleeping: false,
  });

  const dailyRes = markDailyTask(userId, 'explored', econGuild);
  const wishBanner = checkAndFulfillWish(userId, 'explore', econGuild);
  if (wishBanner) extraNotes.push(wishBanner);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const banners = appendBanners(res, dailyRes, unlocked, extraNotes);

  const lootParts = [`🪙 **+${coins} moedas**`, `✨ **+${res.xpGain} XP**`];
  if (foundMaterial) lootParts.push(`${foundMaterial.emoji} **1x ${foundMaterial.name}**`);
  if (foundFood) lootParts.push(`${foundFood.emoji} **1x ${foundFood.name}**`);

  const outcomeHeader = riskedAndFailed
    ? `⚠️ **${choice.emoji} ${choice.label}** deu um susto em **${res.pet.name}** (${energyDelta}⚡), mas ele ainda escapou com tesouros!`
    : `${dest.emoji} **${choice.emoji} ${choice.label}** em **${dest.title}** foi um sucesso!`;

  return {
    ok: true,
    pet: petRepo.getPet(userId),
    coins,
    foundMaterial,
    foundFood,
    riskedAndFailed: Boolean(riskedAndFailed),
    gifAction: dest.action,
    message: `${outcomeHeader}\n> ${lootParts.join('  •  ')}${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: dailyRes.daily,
    achievements: getUnlockedAchievements(userId),
  };
}

/**
 * Expedição em Dupla com o monstrinho de um amigo!
 */
function performCoopExpedition(userId, friendId, destinationKey = 'floresta', guildId = null) {
  if (!friendId || userId === friendId) {
    return { ok: false, error: 'Escolha outro jogador para fazer uma Expedição em Dupla!' };
  }
  const myPet = petRepo.getPet(userId);
  const friendPet = petRepo.getPet(friendId);
  if (!myPet || !friendPet) return { ok: false, error: 'Ambos precisam ter um monstrinho adotado!' };
  if (myPet.stage.key === 'ovo' || friendPet.stage.key === 'ovo') {
    return { ok: false, error: 'Os dois monstrinhos precisam já ter chocado (Nível 2+)!' };
  }
  if (myPet.energy < 15) return { ok: false, error: 'Seu monstrinho está sem energia para explorar em dupla!' };

  const cdLeft = petRepo.getCooldownRemainingMs(userId, `coop:${friendId}`);
  if (cdLeft > 0) {
    return { ok: false, error: `🤝 Vocês acabaram de voltar de uma aventura juntos! Aguarde **${Math.ceil(cdLeft / 1000)}s**.` };
  }
  petRepo.setCooldown(userId, `coop:${friendId}`, 180_000);

  const dest = EXPEDITION_DESTINATIONS[destinationKey] || EXPEDITION_DESTINATIONS.floresta;
  const econGuild = resolveGuild(guildId, myPet);
  const coinsEach = 45 + Math.floor(Math.random() * 35);
  const matId = dest.materialPool[Math.floor(Math.random() * dest.materialPool.length)];
  const mat = PET_MATERIALS[matId];

  economyRepo.addWallet(econGuild, userId, coinsEach);
  economyRepo.addWallet(econGuild, friendId, coinsEach);
  if (mat) {
    petRepo.addInventoryItem(userId, matId, 1);
    petRepo.addInventoryItem(friendId, matId, 1);
  }

  const friendship = petRepo.addPetFriendship(userId, friendId, 15);
  const resMe = petRepo.addXpAndStats(userId, { energy: -15, hunger: -8, happiness: 18, xp: 28, careInc: true, bondXp: 10 });
  petRepo.addXpAndStats(friendId, { happiness: 14, xp: 20, bondXp: 8 });

  const dailyRes = markDailyTask(userId, 'explored', econGuild);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  checkAndUnlockAchievements(friendId, econGuild);
  const banners = appendBanners(resMe, dailyRes, unlocked);

  return {
    ok: true,
    pet: resMe.pet,
    friendPet: petRepo.getPet(friendId),
    friendship,
    coinsEach,
    material: mat,
    gifAction: dest.action,
    message: `🤝 **Expedição em Dupla!** **${resMe.pet.name}** e **${friendPet.name}** exploraram **${dest.title}** juntos!\n> Ambos ganharam **+${coinsEach} moedas**${mat ? ` e **1x ${mat.emoji} ${mat.name}**` : ''}! Amizade: ${friendship.emoji} **${friendship.title}** (\`${friendship.points} pts\`)${banners.length ? `\n${banners.join('\n')}` : ''}`,
    unlocked,
    daily: dailyRes.daily,
  };
}

/**
 * Oficina / Forja Estelar: transforma materiais de expedição em itens exclusivos!
 */
function performForge(userId, recipeId, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  const recipe = PET_FORGE_RECIPES[recipeId];
  if (!recipe) return { ok: false, error: 'Receita não encontrada na Oficina Estelar.' };

  if (recipe.category !== 'comida' && petRepo.hasItem(userId, recipe.id)) {
    return { ok: false, error: `✅ Você já forjou **${recipe.emoji} ${recipe.name}**! Equipe na **🧥 Cabine**.` };
  }

  const consumed = petRepo.consumeMaterials(userId, recipe.ingredients);
  if (!consumed) {
    const need = Object.entries(recipe.ingredients)
      .map(([id, qty]) => `${qty}x ${PET_MATERIALS[id]?.emoji || ''} ${PET_MATERIALS[id]?.name || id}`)
      .join(' + ');
    return { ok: false, error: `⚒️ Materiais insuficientes! Você precisa de **${need}** (encontrados em **🧭 Expedições**).` };
  }

  petRepo.addInventoryItem(userId, recipe.id, 1);
  let savedMatNote = '';
  // Passiva do Bioma ⚙️ Oficina do Zelo: 25% de chance de economizar 1 material na Forja!
  if (pet.equipped_bg === 'gamer' && Math.random() < 0.25) {
    const firstMat = Object.keys(recipe.ingredients)[0];
    if (firstMat && PET_MATERIALS[firstMat]) {
      petRepo.addInventoryItem(userId, firstMat, 1);
      savedMatNote = `\n*⚙️ Oficina do Zelo: você economizou 1x ${PET_MATERIALS[firstMat].emoji} ${PET_MATERIALS[firstMat].name} na Forja!*`;
    }
  }
  if (recipe.category !== 'comida' && recipe.slot && recipe.visual) {
    const slotMap = { hat: 'equipped_hat', outfit: 'equipped_outfit', toy: 'equipped_toy' };
    const col = slotMap[recipe.slot];
    if (col) petRepo.setAppearance(userId, { [col]: recipe.visual });
  }

  const econGuild = resolveGuild(guildId, pet);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const achText = formatUnlockedBanner(unlocked);

  return {
    ok: true,
    pet: petRepo.getPet(userId),
    recipe,
    materials: petRepo.getMaterials(userId),
    ownedCosmetics: petRepo.getOwnedCosmetics(userId),
    unlocked,
    achievements: getUnlockedAchievements(userId),
    message: `⚒️✨ **Forja Concluída!** Você criou **${recipe.emoji} ${recipe.name}** na Oficina Estelar!${recipe.category !== 'comida' ? ' Já foi equipado automaticamente!' : ' Disponível na Cozinha Estelar!'}${savedMatNote}${achText ? `\n${achText}` : ''}`,
  };
}

function performShopBuy(userId, itemId, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return { ok: false, error: 'Adote um monstrinho primeiro!' };
  const item = PET_SHOP[itemId];
  if (!item || item.craftOnly) return { ok: false, error: 'Item não disponível para compra no Bazar Estelar.' };

  if (item.category !== 'comida' && petRepo.hasItem(userId, item.id)) {
    return { ok: false, error: `✅ Você já possui **${item.name}**! Equipe na **🧥 Cabine**.` };
  }

  const econGuild = resolveGuild(guildId, pet);
  const paid = economyRepo.spendWallet(econGuild, userId, item.price);
  if (!paid) {
    return { ok: false, error: `💸 Saldo insuficiente! Você precisa de **${item.price.toLocaleString('pt-BR')} moedas** na carteira.` };
  }

  const grantQty = item.category === 'comida' ? (item.servings || 1) : 1;
  petRepo.addInventoryItem(userId, item.id, grantQty);
  if (item.category !== 'comida' && item.slot && item.visual) {
    const slotMap = {
      hat: 'equipped_hat',
      outfit: 'equipped_outfit',
      eyewear: 'equipped_eyewear',
      bg: 'equipped_bg',
      color: 'color',
      decor: 'equipped_decor',
      toy: 'equipped_toy',
    };
    const field = slotMap[item.slot];
    if (field) petRepo.setAppearance(userId, { [field]: item.visual });
  }

  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const servingsTag = grantQty > 1 ? ` (**${grantQty}x ${item.servingName || 'porções'}** na mochila!)` : '';
  return {
    ok: true,
    item,
    pet: petRepo.getPet(userId),
    ownedCosmetics: petRepo.getOwnedCosmetics(userId),
    unlocked,
    achievements: getUnlockedAchievements(userId),
    message:
      item.category === 'comida'
        ? `✨ Você comprou **${item.emoji} ${item.name}**${servingsTag}! Sirva na **🍲 Cozinha Estelar**.`
        : `✨ Você comprou e equipou **${item.emoji} ${item.name}**!`,
  };
}

function performChooseClass(userId, classKey, guildId = null) {
  const res = petRepo.setGuardianClass(userId, classKey);
  if (!res.ok) return res;
  const econGuild = resolveGuild(guildId, res.pet);
  const unlocked = checkAndUnlockAchievements(userId, econGuild);
  const achText = formatUnlockedBanner(unlocked);
  return {
    ok: true,
    pet: res.pet,
    cls: res.cls,
    unlocked,
    achievements: getUnlockedAchievements(userId),
    message: `${res.cls.emoji} **Especialização Ativada!** **${res.pet.name}** agora segue o caminho **${res.cls.label}** (*${res.cls.desc}*)!${achText ? `\n${achText}` : ''}`,
  };
}

// --- Duelo PvP Real & Duelo Rápido ---
function calcDuelPower(pet, hasAdvantage) {
  let base = pet.level * 12 + (pet.energy + pet.happiness) * 0.3 + Math.random() * 38;
  const notes = [];
  if (pet.personality === 'aventureiro') {
    base *= 1.12;
    notes.push('⚡ Aventureiro');
  }
  if (pet.guardian_class === 'duelista') {
    base *= 1.18;
    notes.push('⚔️ Duelista');
  }
  if (pet.equipped_bg === 'vulcao') {
    base *= 1.15;
    notes.push('🌋 Vulcão');
  }
  if (pet.stage.key === 'lendario') {
    base *= 1.1;
  }
  if (hasAdvantage) {
    base *= 1.25;
  }
  const critChance = pet.guardian_class === 'duelista' ? 0.25 : 0.08;
  const crit = Math.random() < critChance;
  if (crit) {
    base *= 1.2;
    notes.push('💥 CRÍTICO!');
  }
  return { score: Math.round(base), crit, notes };
}

function resolveDuelOutcome(challengerId, defenderId, p1StanceKey, p2StanceKey, guildId = null, isRealPvp = false) {
  const p1 = petRepo.getPet(challengerId);
  const p2 = petRepo.getPet(defenderId);
  if (!p1 || !p2) return { ok: false, error: 'Um dos monstrinhos não foi encontrado.' };

  const s1 = DUEL_STANCES[p1StanceKey] || DUEL_STANCES.veloz;
  const s2 = DUEL_STANCES[p2StanceKey] || DUEL_STANCES.defesa;
  const p1Adv = s1.beats === p2StanceKey;
  const p2Adv = s2.beats === p1StanceKey;

  const r1 = calcDuelPower(p1, p1Adv);
  const r2 = calcDuelPower(p2, p2Adv);
  const p1Won = r1.score >= r2.score;
  const winnerId = p1Won ? challengerId : defenderId;
  const loserId = p1Won ? defenderId : challengerId;
  const winnerPet = p1Won ? p1 : p2;
  const loserPet = p1Won ? p2 : p1;

  let winCoins = isRealPvp ? 90 : 60;
  if (winnerPet.equipped_bg === 'castelo') winCoins = Math.round(winCoins * 1.15);
  const loseCoins = isRealPvp ? 30 : 15;
  const winXp = isRealPvp ? 35 : 25;

  petRepo.addXpAndStats(winnerId, { xp: winXp, energy: -12, happiness: 12, winInc: true, bondXp: 8 });
  petRepo.addXpAndStats(loserId, { xp: 12, energy: -8, bondXp: 4 });
  petRepo.addPetFriendship(challengerId, defenderId, isRealPvp ? 10 : 5);

  const econGuild = guildId || p1.last_guild_id || 'global';
  economyRepo.addWallet(econGuild, winnerId, winCoins);
  economyRepo.addWallet(econGuild, loserId, loseCoins);

  const unlocked = checkAndUnlockAchievements(winnerId, econGuild);
  return {
    ok: true,
    p1,
    p2,
    s1,
    s2,
    r1,
    r2,
    p1Adv,
    p2Adv,
    p1Won,
    winnerId,
    winnerPet,
    loserPet,
    winCoins,
    loseCoins,
    winXp,
    isRealPvp,
    unlocked,
  };
}

function createPvpChallenge(challengerId, defenderId, guildId) {
  prunePvpChallenges();
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ch = {
    id,
    challengerId,
    defenderId,
    guildId,
    accepted: false,
    stances: {},
    expiresAt: Date.now() + 5 * 60_000,
  };
  pendingPvpChallenges.set(id, ch);
  return ch;
}

function getPvpChallenge(id) {
  prunePvpChallenges();
  return pendingPvpChallenges.get(id) || null;
}

function deletePvpChallenge(id) {
  pendingPvpChallenges.delete(id);
}

module.exports = {
  DUEL_STANCES,
  COSMIC_RIDDLES,
  DREAM_SCENARIOS,
  PLAY_MINIGAMES,
  EXPEDITION_DESTINATIONS,
  EXPEDITION_ENCOUNTERS,
  rollCosmicRiddle,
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
  performCoopExpedition,
  performForge,
  performShopBuy,
  performChooseClass,
  resolveDuelOutcome,
  createPvpChallenge,
  getPvpChallenge,
  deletePvpChallenge,
};
