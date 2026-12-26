/**
 * Catálogo completo do jogo "Meu Zelinho" (cores, gêneros, personalidades,
 * estágios de evolução, comidas, chapéus, roupas, óculos e cenários).
 */

const PET_COLORS = {
  azul: { label: 'Azul Safira', emoji: '💙', body: '#3b82f6', shade: '#1d4ed8', belly: '#93c5fd', horn: '#f59e0b', starter: true, price: 0 },
  rosa: { label: 'Rosa Chiclete', emoji: '🩷', body: '#ec4899', shade: '#be185d', belly: '#fbcfe8', horn: '#fde047', starter: true, price: 0 },
  verde: { label: 'Verde Menta', emoji: '💚', body: '#10b981', shade: '#047857', belly: '#a7f3d0', horn: '#fbbf24', starter: true, price: 0 },
  roxo: { label: 'Roxo Galáxia', emoji: '💜', body: '#8b5cf6', shade: '#5b21b6', belly: '#ddd6fe', horn: '#facc15', starter: true, price: 0 },
  laranja: { label: 'Laranja Solar', emoji: '🧡', body: '#f97316', shade: '#c2410c', belly: '#fed7aa', horn: '#fef08a', starter: true, price: 0 },
  ciano: { label: 'Ciano Cristal', emoji: '🩵', body: '#06b6d4', shade: '#0e7490', belly: '#cffafe', horn: '#fcd34d', starter: true, price: 0 },
  dourado: { label: 'Dourado Real', emoji: '✨', body: '#f59e0b', shade: '#b45309', belly: '#fef3c7', horn: '#ffffff', starter: false, price: 900 },
  sombra: { label: 'Noite Sombria', emoji: '🖤', body: '#334155', shade: '#0f172a', belly: '#94a3b8', horn: '#38bdf8', starter: false, price: 900 },
};

const PET_GENDERS = {
  macho: { label: 'Macho', emoji: '♂️', desc: 'Topetinho rebelde e chifrinhos fortes' },
  femea: { label: 'Fêmea', emoji: '♀️', desc: 'Cílios fofos, bochechas rosadas e lacinho' },
  neutro: { label: 'Neutro', emoji: '✨', desc: 'Visual equilibrado com brilho estelar' },
};

const PET_PERSONALITIES = {
  guardiao: {
    label: 'Guardião',
    emoji: '🛡️',
    bonus: '+10% XP ao cuidar',
    triggerLabel: '🛡️ Traço Guardião: +10% XP!',
    voiceLines: [
      'Estou de olho no horizonte do Observatório protegendo nossa cabine!',
      'Cada cuidado me deixa mais forte para guardar as estrelas com você.',
      'Pronto para qualquer missão que surgir no Observatório do Zelo!',
    ],
  },
  guloso: {
    label: 'Guloso',
    emoji: '🍔',
    bonus: 'Comidas dão +20% humor & +10% fome',
    triggerLabel: '🍔 Traço Guloso: bônus extra de sabor!',
    voiceLines: [
      'Senti cheirinho de bolo saindo da Cozinha Estelar... vamos conferir?',
      'Se tiver um lanchinho na mochila, eu prometo fazer minha melhor dancinha!',
      'A barriga tá bem, mas sempre cabe um pedacinho de pizza estelar!',
    ],
  },
  aventureiro: {
    label: 'Aventureiro',
    emoji: '⚡',
    bonus: '+12% força em duelos & +10% moedas em expedições',
    triggerLabel: '⚡ Traço Aventureiro: espírito destemido!',
    voiceLines: [
      'Que tal uma expedição agora? Sinto que há cristais raros esperando!',
      'Minhas patinhas estão coçando por um duelo ou uma trilha nova!',
      'O mapa estelar está chamando — vamos explorar o desconhecido!',
    ],
  },
  dorminhoco: {
    label: 'Dorminhoco',
    emoji: '😴',
    bonus: '+35% energia ao dormir & acorda de ótimo humor',
    triggerLabel: '😴 Traço Dorminhoco: descanso revigorante!',
    voiceLines: [
      'A caminha da Cabine Estelar está tão quentinha... só mais cinco minutinhos?',
      'Bocejei olhando as nuvens! Nada vence um bom cochilo sob as estrelas.',
      'Recarreguei as baterias — agora posso brincar um pouco antes da próxima soneca!',
    ],
  },
};

const PET_STAGES = [
  { minLevel: 1, key: 'ovo', title: '🥚 Ovo Estelar', scale: 0.78, passive: 'Aqueça e cante para chocar no Nível 2' },
  { minLevel: 2, key: 'filhote', title: '🐣 Filhote', scale: 0.86, passive: 'Libera Cozinha, Fonte, Minijogos, Expedições e Forja' },
  { minLevel: 5, key: 'jovem', title: '⭐ Jovem', scale: 0.96, passive: 'Estrela na testa • Libera Duelos PvP & +10% moedas' },
  { minLevel: 10, key: 'guardiao', title: '🛡️ Guardião', scale: 1.04, passive: 'Cristal orbital • Libera Escolha de Classe (Nv. 10)' },
  { minLevel: 18, key: 'lendario', title: '👑 Lendário', scale: 1.1, passive: 'Aura cósmica + coroa astral • +15% todas as recompensas' },
];

const PET_CLASSES = {
  explorador: {
    key: 'explorador',
    label: 'Explorador Astral',
    emoji: '🔭',
    desc: '+30% chance de materiais raros e +20% moedas em expedições',
    shortBonus: '+30% drops raros • +20% moedas em expedições',
  },
  duelista: {
    key: 'duelista',
    label: 'Duelista Estelar',
    emoji: '⚔️',
    desc: '+18% poder em duelos e chance de Golpe Crítico Cósmico',
    shortBonus: '+18% força • Crítico em Duelos',
  },
  companheiro: {
    key: 'companheiro',
    label: 'Companheiro Fiel',
    emoji: '🌟',
    desc: 'Fome e energia caem 30% mais devagar e +25% bônus de Vínculo & Visitas',
    shortBonus: '-30% decaimento • +25% Vínculo & Visitas',
  },
};

const PET_MATERIALS = {
  mat_po_cometa: {
    id: 'mat_po_cometa',
    name: 'Pó de Cometa',
    emoji: '✨',
    desc: 'Poeira luminosa achada no Bosque e em expedições',
  },
  mat_frag_lunar: {
    id: 'mat_frag_lunar',
    name: 'Fragmento Lunar',
    emoji: '🌙',
    desc: 'Lasca prateada rara encontrada em cavernas e expedições',
  },
  mat_cristal_solar: {
    id: 'mat_cristal_solar',
    name: 'Cristal Solar',
    emoji: '☀️',
    desc: 'Gema dourada raríssima da Ilha das Estrelas',
  },
};

const PET_FORGE_RECIPES = {
  food_elixir_nebula: {
    id: 'food_elixir_nebula',
    name: 'Elixir da Nebulosa',
    emoji: '🌌',
    category: 'comida',
    desc: 'Restaura +80 Fome, +80 Energia, +40 Humor e +75 XP!',
    ingredients: { mat_po_cometa: 2, mat_frag_lunar: 1 },
  },
  hat_diadema_astral: {
    id: 'hat_diadema_astral',
    name: 'Diadema Astral',
    emoji: '🌠',
    category: 'chapeu',
    slot: 'hat',
    visual: 'diadema',
    desc: 'Tiara cósmica exclusiva forjada na Oficina Estelar (não vende no Bazar)',
    ingredients: { mat_frag_lunar: 3, mat_po_cometa: 2 },
  },
  outfit_manto_cometa: {
    id: 'outfit_manto_cometa',
    name: 'Manto de Cometa',
    emoji: '☄️',
    category: 'roupa',
    slot: 'outfit',
    visual: 'manto_cometa',
    desc: 'Manto estelar cintilante exclusivo da Oficina Estelar',
    ingredients: { mat_cristal_solar: 2, mat_frag_lunar: 2 },
  },
  toy_cometa_pet: {
    id: 'toy_cometa_pet',
    name: 'Mini-Cometa Vivo',
    emoji: '💫',
    category: 'brinquedo',
    slot: 'toy',
    visual: 'mini_cometa',
    desc: 'Um mini-cometa alegre que orbita sua Cabine Estelar!',
    ingredients: { mat_po_cometa: 2, mat_cristal_solar: 2 },
  },
};

const BOND_LEVELS = [
  { level: 1, minXp: 0, title: 'Conhecido', emoji: '🤍', coinMult: 1.0 },
  { level: 2, minXp: 40, title: 'Amigo', emoji: '💛', coinMult: 1.05 },
  { level: 3, minXp: 110, title: 'Companheiro', emoji: '🧡', coinMult: 1.1 },
  { level: 4, minXp: 220, title: 'Inseparável', emoji: '❤️', coinMult: 1.15 },
  { level: 5, minXp: 380, title: 'Alma Estelar', emoji: '💖', coinMult: 1.25 },
];

// Desejos Dinâmicos do Monstrinho (atender dá +60 moedas, +25 XP e +15 ❤️!)
const PET_WISHES = {
  feed: { key: 'feed', emoji: '🍲', label: 'Comer na Cozinha' },
  play_futebol: { key: 'play_futebol', emoji: '⚽', label: 'Bater pênalti (Futebol)' },
  play_game: { key: 'play_game', emoji: '🎲', label: 'Jogar Duelo de Cartas' },
  play_baus: { key: 'play_baus', emoji: '🎁', label: 'Abrir 3 Baús Misteriosos' },
  play_charada: { key: 'play_charada', emoji: '🧠', label: 'Resolver Charada Cósmica' },
  bath: { key: 'bath', emoji: '🫧', label: 'Banho na Fonte' },
  explore: { key: 'explore', emoji: '🧭', label: 'Fazer uma Expedição' },
};

function getBondInfo(bondXp = 0) {
  const xp = Math.max(0, Number(bondXp) || 0);
  let current = BOND_LEVELS[0];
  let next = BOND_LEVELS[1];
  for (let i = 0; i < BOND_LEVELS.length; i += 1) {
    if (xp >= BOND_LEVELS[i].minXp) {
      current = BOND_LEVELS[i];
      next = BOND_LEVELS[i + 1] || null;
    }
  }
  return {
    ...current,
    xp,
    nextMinXp: next ? next.minXp : null,
  };
}

function getAtmosphereBonus(atmo) {
  if (!atmo) {
    return { key: 'padrao', label: '☀️ Céu Favorável (+10% Humor)', dropMult: 1, xpMult: 1, coinMult: 1, bondMult: 1, sleepMult: 1, happyMult: 1.1 };
  }
  if (atmo.weather === 'meteoros') {
    return {
      key: 'meteoros',
      label: '☄️ CHUVA DE METEOROS!  ·  +50% materiais raros, +30% XP & tudo liberado!',
      dropMult: 1.5,
      xpMult: 1.3,
      coinMult: 1.2,
      bondMult: 1.25,
      sleepMult: 1.15,
      happyMult: 1.2,
    };
  }
  if (atmo.weather === 'tempestade') {
    return {
      key: 'tempestade',
      label: '⛈️ Tempestade Cósmica  ·  +35% materiais raros em Expedições',
      dropMult: 1.35,
      xpMult: 1.05,
      coinMult: 1,
      bondMult: 1,
      sleepMult: 1,
      happyMult: 1,
    };
  }
  if (atmo.weather === 'chuva') {
    return {
      key: 'chuva',
      label: '🌧️ Chuva no Observatório  ·  +25% XP e drops no Bosque',
      dropMult: 1.25,
      xpMult: 1.15,
      coinMult: 1,
      bondMult: 1,
      sleepMult: 1.1,
      happyMult: 1,
    };
  }
  if (atmo.period === 'noite') {
    return {
      key: 'noite',
      label: '🌙 Noite Estrelada  ·  +20% XP em Minijogos e descanso',
      dropMult: 1.1,
      xpMult: 1.2,
      coinMult: 1,
      bondMult: 1,
      sleepMult: 1.2,
      happyMult: 1,
    };
  }
  if (atmo.period === 'tarde') {
    return {
      key: 'tarde',
      label: '🌇 Pôr do Sol Dourado  ·  +20% moedas em Expedições',
      dropMult: 1,
      xpMult: 1,
      coinMult: 1.2,
      bondMult: 1,
      sleepMult: 1,
      happyMult: 1,
    };
  }
  if (atmo.period === 'manha') {
    return {
      key: 'manha',
      label: '🌅 Amanhecer Brilhante  ·  +25% Vínculo ao cuidar',
      dropMult: 1,
      xpMult: 1.05,
      coinMult: 1,
      bondMult: 1.25,
      sleepMult: 1,
      happyMult: 1.05,
    };
  }
  return {
    key: 'dia',
    label: '☀️ Dia Ensolarado  ·  +15% Humor nas brincadeiras',
    dropMult: 1,
    xpMult: 1,
    coinMult: 1,
    bondMult: 1,
    sleepMult: 1,
    happyMult: 1.15,
  };
}

const PET_SHOP = {
  // Comidas (consumíveis — com suporte a fatias/porções!)
  food_maca: {
    id: 'food_maca',
    category: 'comida',
    name: 'Maçã Crocante',
    servingName: 'Maçã Crocante',
    servings: 1,
    emoji: '🍎',
    price: 40,
    desc: '+22 Fome · +6 Humor · +10 XP',
    effects: { hunger: 22, happiness: 6, energy: 4, xp: 10 },
  },
  food_cha: {
    id: 'food_cha',
    category: 'comida',
    name: 'Chá Estelar Quentinho',
    servingName: 'Chá Estelar',
    servings: 1,
    isWarm: true,
    emoji: '🍵',
    price: 55,
    desc: '+14 Fome · +22 Energia · +10 Humor · 🔥 Quentinho',
    effects: { hunger: 14, energy: 22, happiness: 10, xp: 12 },
  },
  food_morango: {
    id: 'food_morango',
    category: 'comida',
    name: 'Morangos da Lua (2 porções)',
    servingName: 'Porção de Morangos',
    servings: 2,
    emoji: '🍓',
    price: 75,
    desc: '2 porções · +18 Fome · +16 Humor · +12 XP cada',
    effects: { hunger: 18, happiness: 16, energy: 5, xp: 12 },
  },
  food_pizza: {
    id: 'food_pizza',
    category: 'comida',
    name: 'Pizza no Forno a Lenha (3 fatias)',
    servingName: 'Fatia de Pizza',
    servings: 3,
    isWarm: true,
    emoji: '🍕',
    price: 90,
    desc: '3 fatias · +22 Fome · +8 Humor · +10 XP cada · 🔥 Quentinha',
    effects: { hunger: 22, happiness: 8, energy: 5, xp: 10 },
  },
  food_bento: {
    id: 'food_bento',
    category: 'comida',
    name: 'Bento Estelar (2 porções)',
    servingName: 'Porção de Bento Estelar',
    servings: 2,
    emoji: '🍣',
    price: 130,
    desc: '2 porções · +32 Fome · +12 Energia · +15 XP cada · 🌸 Bônus Sakura',
    effects: { hunger: 32, energy: 12, happiness: 10, xp: 15 },
  },
  food_bolo: {
    id: 'food_bolo',
    category: 'comida',
    name: 'Bolo Dourado (4 fatias)',
    servingName: 'Fatia de Bolo Dourado',
    servings: 4,
    isWarm: true,
    emoji: '🎂',
    price: 180,
    desc: '4 fatias · +28 Fome · +15 Humor · +8 Energia · +15 XP cada',
    effects: { hunger: 28, happiness: 15, energy: 8, xp: 15 },
  },
  food_pocao: {
    id: 'food_pocao',
    category: 'comida',
    name: 'Poção Estelar',
    servingName: 'Poção Estelar',
    servings: 1,
    emoji: '🧪',
    price: 220,
    desc: '+35 Fome · +45 Energia · +20 Humor · +25 Higiene · +40 XP',
    effects: { hunger: 35, energy: 45, happiness: 20, hygiene: 25, xp: 40 },
  },

  // Chapéus (permanentes)
  hat_bone: {
    id: 'hat_bone',
    category: 'chapeu',
    slot: 'hat',
    visual: 'bone',
    name: 'Boina de Explorador',
    emoji: '🧢',
    price: 250,
    desc: 'Chapéu leve dos exploradores do Observatório do Zelo',
  },
  hat_coroa: {
    id: 'hat_coroa',
    category: 'chapeu',
    slot: 'hat',
    visual: 'coroa',
    name: 'Coroa Real',
    emoji: '👑',
    price: 650,
    desc: '🪙 +10% moedas em Minijogos e Expedições!',
  },
  hat_mago: {
    id: 'hat_mago',
    category: 'chapeu',
    slot: 'hat',
    visual: 'mago',
    name: 'Chapéu de Mago',
    emoji: '🧙',
    price: 450,
    desc: '✨ +10% XP em todas as ações de cuidado e brincadeiras!',
  },
  hat_laco: {
    id: 'hat_laco',
    category: 'chapeu',
    slot: 'hat',
    visual: 'laco',
    name: 'Laço Gigante',
    emoji: '🎀',
    price: 220,
    desc: 'Laço rosa fofo no topo da cabeça',
  },
  hat_headset: {
    id: 'hat_headset',
    category: 'chapeu',
    slot: 'hat',
    visual: 'headset',
    name: 'Fones do Inventor',
    emoji: '🎧',
    price: 520,
    desc: '🎧 Abafa trovões e libera Charadas na tempestade (+15% bônus & Combo!)',
  },
  hat_pirata: {
    id: 'hat_pirata',
    category: 'chapeu',
    slot: 'hat',
    visual: 'pirata',
    name: 'Chapéu Pirata',
    emoji: '🏴‍☠️',
    price: 420,
    desc: '🌊 Encara tempestade na Ilha das Estrelas (+25% bônus & Combo na Praia!)',
  },
  hat_aureola: {
    id: 'hat_aureola',
    category: 'chapeu',
    slot: 'hat',
    visual: 'aureola',
    name: 'Auréola Dourada',
    emoji: '😇',
    price: 580,
    desc: 'Auréola brilhante flutuando acima da cabeça',
  },
  hat_sapo: {
    id: 'hat_sapo',
    category: 'chapeu',
    slot: 'hat',
    visual: 'sapo',
    name: 'Touca de Sapinho',
    emoji: '🐸',
    price: 340,
    desc: 'Touquinha verde super fofa com olhinhos',
  },
  hat_astronauta: {
    id: 'hat_astronauta',
    category: 'chapeu',
    slot: 'hat',
    visual: 'astronauta',
    name: 'Elmo Estelar',
    emoji: '🔭',
    price: 620,
    desc: '🌌 Libera Futebol no Espaço/Vulcão, ilumina Bosque e enfrenta tempestades!',
  },

  // Roupas (permanentes)
  outfit_lenco: {
    id: 'outfit_lenco',
    category: 'roupa',
    slot: 'outfit',
    visual: 'lenco',
    name: 'Lenço do Guardião',
    emoji: '🧣',
    price: 200,
    desc: '❄️ Protege do frio no Pico Nevado (libera Futebol & Pirueta na neve)',
  },
  outfit_capa: {
    id: 'outfit_capa',
    category: 'roupa',
    slot: 'outfit',
    visual: 'capa',
    name: 'Capa de Herói',
    emoji: '🦸',
    price: 480,
    desc: '🌧️ Protege na chuva, no frio e enfrenta tempestade rumo à Ilha!',
  },
  outfit_moletom: {
    id: 'outfit_moletom',
    category: 'roupa',
    slot: 'outfit',
    visual: 'moletom',
    name: 'Casaco Estelar',
    emoji: '🧥',
    price: 360,
    desc: '🌧️❄️ Protege na chuva e no Pico Nevado (+Combo Explorador Polar!)',
  },
  outfit_armadura: {
    id: 'outfit_armadura',
    category: 'roupa',
    slot: 'outfit',
    visual: 'armadura',
    name: 'Armadura Estelar',
    emoji: '🛡️',
    price: 780,
    desc: '🌋🌧️ Protege na chuva e na Ilha Vulcânica (+Combo Cavaleiro do Vulcão!)',
  },
  outfit_terno: {
    id: 'outfit_terno',
    category: 'roupa',
    slot: 'outfit',
    visual: 'terno',
    name: 'Traje de Gala Estelar',
    emoji: '🤵',
    price: 460,
    desc: 'Traje elegante para as noites de gala do Observatório',
  },
  outfit_camisa_br: {
    id: 'outfit_camisa_br',
    category: 'roupa',
    slot: 'outfit',
    visual: 'camisa_br',
    name: 'Túnica da Arena Estelar',
    emoji: '⚽',
    price: 380,
    desc: 'Uniforme verde e dourado da Arena do Observatório',
  },
  outfit_kimono: {
    id: 'outfit_kimono',
    category: 'roupa',
    slot: 'outfit',
    visual: 'kimono',
    name: 'Kimono Sakura',
    emoji: '👘',
    price: 540,
    desc: 'Kimono rosa tradicional com faixa dourada',
  },
  outfit_asas: {
    id: 'outfit_asas',
    category: 'roupa',
    slot: 'outfit',
    visual: 'asas',
    name: 'Asas Mágicas',
    emoji: '🦋',
    price: 720,
    desc: '✨ +10% XP em todas as ações + asas que batem na animação!',
  },

  // Óculos (permanentes)
  eye_goggles: {
    id: 'eye_goggles',
    category: 'oculos',
    slot: 'eyewear',
    visual: 'goggles',
    name: 'Óculos do Zelo',
    emoji: '🥽',
    price: 300,
    desc: '🌑 Ilumina o Bosque de madrugada (+20% XP & Combo na Oficina!)',
  },
  eye_juliet: {
    id: 'eye_juliet',
    category: 'oculos',
    slot: 'eyewear',
    visual: 'escuros',
    name: 'Óculos Escuros',
    emoji: '🕶️',
    price: 350,
    desc: 'Estilo puro com reflexo brilhante',
  },

  // Cenários / Biomas Vivos do Observatório (permanentes — cada um com passiva real!)
  bg_floresta: {
    id: 'bg_floresta',
    category: 'cenario',
    slot: 'bg',
    visual: 'floresta',
    name: 'Bosque Luminoso',
    emoji: '🌲',
    price: 400,
    desc: '🌲 Passiva: +15% moedas e XP ao explorar o Bosque Luminoso',
  },
  bg_praia: {
    id: 'bg_praia',
    category: 'cenario',
    slot: 'bg',
    visual: 'praia',
    name: 'Enseada das Estrelas',
    emoji: '🏖️',
    price: 420,
    desc: '🏖️ Passiva: +15% Humor ao cuidar e +20% Futebol em dia limpo',
  },
  bg_espaco: {
    id: 'bg_espaco',
    category: 'cenario',
    slot: 'bg',
    visual: 'espaco',
    name: 'Cúpula do Observatório',
    emoji: '🔭',
    price: 600,
    desc: '🔭 Passiva: +20% XP em Cartas & Charadas (Futebol requer Elmo Estelar)',
  },
  bg_gamer: {
    id: 'bg_gamer',
    category: 'cenario',
    slot: 'bg',
    visual: 'gamer',
    name: 'Oficina do Zelo',
    emoji: '⚙️',
    price: 550,
    desc: '⚒️ Passiva: 25% de chance de economizar material na Forja + 20% Jogos',
  },
  bg_neve: {
    id: 'bg_neve',
    category: 'cenario',
    slot: 'bg',
    visual: 'neve',
    name: 'Pico Nevado Celeste',
    emoji: '❄️',
    price: 450,
    desc: '❄️ Passiva: +20% descanso com agasalho + bônus em comida quente',
  },
  bg_sakura: {
    id: 'bg_sakura',
    category: 'cenario',
    slot: 'bg',
    visual: 'sakura',
    name: 'Jardim Sakura',
    emoji: '🌸',
    price: 500,
    desc: '🌸 Passiva: +25% Vínculo (❤️) em interações + 20% em 3 Baús & Charada',
  },
  bg_doces: {
    id: 'bg_doces',
    category: 'cenario',
    slot: 'bg',
    visual: 'doces',
    name: 'Reino dos Doces',
    emoji: '🍭',
    price: 480,
    desc: '🍭 Passiva: +20% Fome e Humor em todas as comidas!',
  },
  bg_vulcao: {
    id: 'bg_vulcao',
    category: 'cenario',
    slot: 'bg',
    visual: 'vulcao',
    name: 'Ilha Vulcânica',
    emoji: '🌋',
    price: 580,
    desc: '🌋 Passiva: +15% poder em Duelos & +20% chance de ☀️ Cristal Solar',
  },
  bg_castelo: {
    id: 'bg_castelo',
    category: 'cenario',
    slot: 'bg',
    visual: 'castelo',
    name: 'Castelo Real',
    emoji: '🏰',
    price: 680,
    desc: '🏰 Passiva: +15% moedas em Duelos e Visitas + 20% em 3 Baús',
  },
  bg_biblioteca: {
    id: 'bg_biblioteca',
    category: 'cenario',
    slot: 'bg',
    visual: 'biblioteca',
    name: 'Biblioteca Astral',
    emoji: '📚',
    price: 520,
    desc: '📚 Passiva: +20% XP e moedas em Charada Cósmica!',
  },
  bg_planetario: {
    id: 'bg_planetario',
    category: 'cenario',
    slot: 'bg',
    visual: 'planetario',
    name: 'Planetário Dourado',
    emoji: '🪐',
    price: 720,
    desc: '🪐 Passiva: +20% drops raros em Expedições + 20% em 3 Baús',
  },

  // Cores Raras
  color_dourado: {
    id: 'color_dourado',
    category: 'cor',
    slot: 'color',
    visual: 'dourado',
    name: 'Pelagem Dourada Real',
    emoji: '✨',
    price: 900,
    desc: 'Desbloqueia a cor Dourado Real',
  },
  color_sombra: {
    id: 'color_sombra',
    category: 'cor',
    slot: 'color',
    visual: 'sombra',
    name: 'Pelagem Noite Sombria',
    emoji: '🖤',
    price: 900,
    desc: 'Desbloqueia a cor Noite Sombria',
  },

  // Decorações & Móveis do Quarto (permanentes — aparecem no cenário!)
  decor_planta: {
    id: 'decor_planta',
    category: 'decor',
    slot: 'decor',
    visual: 'planta',
    name: 'Planta Mágica',
    emoji: '🪴',
    price: 220,
    desc: '🫧 Mantém a Cabine limpa: higiene cai 20% mais devagar!',
  },
  decor_aquario: {
    id: 'decor_aquario',
    category: 'decor',
    slot: 'decor',
    visual: 'aquario',
    name: 'Aquário Vivo',
    emoji: '🐠',
    price: 450,
    desc: '🫧 Higiene cai 20% mais devagar + peixinho nadando ao vivo!',
  },
  decor_arcade: {
    id: 'decor_arcade',
    category: 'decor',
    slot: 'decor',
    visual: 'arcade',
    name: 'Mesa de Tabuleiro Mágico',
    emoji: '🎲',
    price: 520,
    desc: 'Mesa entalhada com peças brilhantes para jogar na Cabine Estelar',
  },
  decor_cama: {
    id: 'decor_cama',
    category: 'decor',
    slot: 'decor',
    visual: 'cama',
    name: 'Caminha Fofinha',
    emoji: '🛏️',
    price: 340,
    desc: '🛏️ +20% energia ao dormir em qualquer cenário!',
  },
  decor_trofeu: {
    id: 'decor_trofeu',
    category: 'decor',
    slot: 'decor',
    visual: 'trofeu',
    name: 'Pedestal de Troféu',
    emoji: '🏆',
    price: 490,
    desc: '🪙 +10% moedas em Minijogos e Expedições!',
  },
  decor_arvore: {
    id: 'decor_arvore',
    category: 'decor',
    slot: 'decor',
    visual: 'arvore',
    name: 'Árvore Iluminada',
    emoji: '🎄',
    price: 420,
    desc: 'Pinheirinho decorado com luzes piscantes',
  },

  // Brinquedos & Companheiros no Quarto (permanentes — aparecem ao lado do pet!)
  toy_patinho: {
    id: 'toy_patinho',
    category: 'brinquedo',
    slot: 'toy',
    visual: 'patinho',
    name: 'Patinho de Borracha',
    emoji: '🦆',
    price: 180,
    desc: 'Patinho amarelo pulando ao lado do monstrinho',
  },
  toy_bola: {
    id: 'toy_bola',
    category: 'brinquedo',
    slot: 'toy',
    visual: 'bola',
    name: 'Bola de Futebol',
    emoji: '⚽',
    price: 200,
    desc: 'Bola clássica sempre pronta pra brincar',
  },
  toy_pelucia: {
    id: 'toy_pelucia',
    category: 'brinquedo',
    slot: 'toy',
    visual: 'pelucia',
    name: 'Ursinho de Pelúcia',
    emoji: '🧸',
    price: 260,
    desc: '💖 Faz companhia na Cabine: humor cai 20% mais devagar!',
  },
  toy_drone: {
    id: 'toy_drone',
    category: 'brinquedo',
    slot: 'toy',
    visual: 'drone',
    name: 'Estrela-Guia Mecânica',
    emoji: '✨',
    price: 480,
    desc: '🌑 Ilumina o Bosque de madrugada (+20% XP) e flutua na Cabine!',
  },
  toy_gatinho: {
    id: 'toy_gatinho',
    category: 'brinquedo',
    slot: 'toy',
    visual: 'gatinho',
    name: 'Gatinho Companheiro',
    emoji: '🐱',
    price: 620,
    desc: '💖 Humor cai 20% mais devagar + gatinho pixelado na Cabine!',
  },

  // Itens Exclusivos da Oficina / Forja Estelar (craftOnly: true — não vendem no Bazar)
  food_elixir_nebula: {
    id: 'food_elixir_nebula',
    category: 'comida',
    craftOnly: true,
    name: 'Elixir da Nebulosa',
    emoji: '🌌',
    price: 0,
    desc: '+80 Fome • +80 Energia • +40 Humor • +75 XP (Forja)',
    effects: { hunger: 80, energy: 80, happiness: 40, hygiene: 25, xp: 75 },
  },
  hat_diadema_astral: {
    id: 'hat_diadema_astral',
    category: 'chapeu',
    slot: 'hat',
    visual: 'diadema',
    craftOnly: true,
    name: 'Diadema Astral',
    emoji: '🌠',
    price: 0,
    desc: 'Tiara cósmica exclusiva forjada na Oficina Estelar',
  },
  outfit_manto_cometa: {
    id: 'outfit_manto_cometa',
    category: 'roupa',
    slot: 'outfit',
    visual: 'manto_cometa',
    craftOnly: true,
    name: 'Manto de Cometa',
    emoji: '☄️',
    price: 0,
    desc: 'Manto estelar cintilante exclusivo da Oficina Estelar',
  },
  toy_cometa_pet: {
    id: 'toy_cometa_pet',
    category: 'brinquedo',
    slot: 'toy',
    visual: 'mini_cometa',
    craftOnly: true,
    name: 'Mini-Cometa Vivo',
    emoji: '💫',
    price: 0,
    desc: 'Mini-cometa luminoso que orbita sua Cabine Estelar!',
  },
};

// Passivas reais dos 12 Biomas / Cenários do Observatório
const PET_BIOMES = {
  quarto: { key: 'quarto', emoji: '🔭', name: 'Cabine Estelar', passive: 'Abrigo completo · +15% energia ao dormir' },
  floresta: { key: 'floresta', emoji: '🌲', name: 'Bosque Luminoso', passive: '+15% moedas e XP em Expedições no Bosque' },
  praia: { key: 'praia', emoji: '🏖️', name: 'Enseada das Estrelas', passive: '+15% Humor ao cuidar · +20% Futebol no sol' },
  espaco: { key: 'espaco', emoji: '🔭', name: 'Cúpula do Observatório', passive: '+20% XP em Duelo de Cartas & Charadas' },
  gamer: { key: 'gamer', emoji: '⚙️', name: 'Oficina do Zelo', passive: '25% chance de economizar material na Forja · +20% Cartas' },
  neve: { key: 'neve', emoji: '❄️', name: 'Pico Nevado Celeste', passive: '+20% descanso com agasalho · bônus em comida quente' },
  sakura: { key: 'sakura', emoji: '🌸', name: 'Jardim Sakura', passive: '+25% Vínculo (❤️) · +20% Baús e Charadas' },
  doces: { key: 'doces', emoji: '🍭', name: 'Reino dos Doces', passive: '+20% Fome e Humor em todas as comidas' },
  vulcao: { key: 'vulcao', emoji: '🌋', name: 'Ilha Vulcânica', passive: '+15% poder em Duelos · +20% chance de Cristal Solar' },
  castelo: { key: 'castelo', emoji: '🏰', name: 'Castelo Real', passive: '+15% moedas em Duelos & Visitas · +20% nos 3 Baús' },
  biblioteca: { key: 'biblioteca', emoji: '📚', name: 'Biblioteca Astral', passive: '+25% XP e moedas nas Charadas Cósmicas!' },
  planetario: { key: 'planetario', emoji: '🪐', name: 'Planetário Dourado', passive: '+20% drops raros em Expedições · +20% nos 3 Baús' },
};

// Combos Temáticos (Cenário + Traje perfeito = +15% XP e moedas extras!)
const PET_COMBOS = [
  {
    id: 'explorador_polar',
    emoji: '❄️',
    name: 'Explorador Polar',
    bonus: '+15% XP e moedas',
    check: (p) => p.equipped_bg === 'neve' && ['moletom', 'lenco', 'kimono', 'manto_cometa'].includes(p.equipped_outfit),
  },
  {
    id: 'dj_biblioteca',
    emoji: '🎧',
    name: 'DJ da Biblioteca',
    bonus: '+15% XP e moedas',
    check: (p) => p.equipped_bg === 'biblioteca' && p.equipped_hat === 'headset',
  },
  {
    id: 'astronomo_real',
    emoji: '🌌',
    name: 'Astrônomo Real',
    bonus: '+15% XP e moedas',
    check: (p) => (p.equipped_bg === 'espaco' || p.equipped_bg === 'planetario') && p.equipped_hat === 'astronauta',
  },
  {
    id: 'cavaleiro_vulcao',
    emoji: '🔥',
    name: 'Cavaleiro do Vulcão',
    bonus: '+15% XP e moedas',
    check: (p) => p.equipped_bg === 'vulcao' && (p.equipped_outfit === 'armadura' || p.equipped_outfit === 'manto_cometa'),
  },
  {
    id: 'capitao_praia',
    emoji: '🏴‍☠️',
    name: 'Capitão da Enseada',
    bonus: '+15% XP e moedas',
    check: (p) => p.equipped_bg === 'praia' && p.equipped_hat === 'pirata',
  },
  {
    id: 'mestre_oficina',
    emoji: '⚙️',
    name: 'Mestre da Oficina',
    bonus: '+15% XP e moedas',
    check: (p) => p.equipped_bg === 'gamer' && p.equipped_eyewear === 'goggles',
  },
];

function getBiomeInfo(bgKey) {
  return PET_BIOMES[bgKey] || PET_BIOMES.quarto;
}

function getActiveCombo(pet) {
  if (!pet) return null;
  for (const combo of PET_COMBOS) {
    if (combo.check(pet)) return combo;
  }
  return null;
}

function getStageForLevel(level) {
  let stage = PET_STAGES[0];
  for (const s of PET_STAGES) {
    if (level >= s.minLevel) stage = s;
  }
  return stage;
}

function xpForNextPetLevel(level) {
  return 60 + level * 45;
}

module.exports = {
  PET_COLORS,
  PET_GENDERS,
  PET_PERSONALITIES,
  PET_STAGES,
  PET_CLASSES,
  PET_MATERIALS,
  PET_FORGE_RECIPES,
  PET_WISHES,
  PET_BIOMES,
  PET_COMBOS,
  BOND_LEVELS,
  PET_SHOP,
  getStageForLevel,
  xpForNextPetLevel,
  getBondInfo,
  getBiomeInfo,
  getActiveCombo,
  getAtmosphereBonus,
};
