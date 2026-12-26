const db = require('../db');
const economyRepo = require('./economyRepo');
const profileRepo = require('./profileRepo');

/**
 * Catálogo exclusivo de itens nativos do Zelo.
 * Tipos: 'color' (cosmético permanente), 'title' (título permanente), 'consumable' (uso único).
 */
const ZELO_CATALOG = [
  {
    key: 'cor_ouro',
    name: 'Cor Dourado Real',
    emoji: '🟡',
    type: 'color',
    value: '#F59E0B',
    price: 600,
    description: 'Deixa a barra do seu /perfil em Dourado Real.',
  },
  {
    key: 'cor_roxo',
    name: 'Cor Nebulosa Roxa',
    emoji: '🟣',
    type: 'color',
    value: '#A855F7',
    price: 600,
    description: 'Deixa a borda do seu /perfil em Roxo Nebulosa do Observatório.',
  },
  {
    key: 'cor_esmeralda',
    name: 'Cor Aurora Esmeralda',
    emoji: '🟢',
    type: 'color',
    value: '#10B981',
    price: 600,
    description: 'Deixa a borda do seu /perfil em Verde Aurora.',
  },
  {
    key: 'cor_rubi',
    name: 'Cor Supernova Rubi',
    emoji: '🔴',
    type: 'color',
    value: '#EF4444',
    price: 800,
    description: 'Deixa a borda do seu /perfil em Rubi Supernova.',
  },
  {
    key: 'titulo_amigo',
    name: 'Título: Viajante do Observatório',
    emoji: '🔭',
    type: 'title',
    value: '🔭 Viajante do Observatório',
    price: 1000,
    description: 'Exibe a insígnia oficial do Observatório no topo do seu /perfil.',
  },
  {
    key: 'titulo_lenda',
    name: 'Título: Guardião das Estrelas',
    emoji: '👑',
    type: 'title',
    value: '👑 Guardião das Estrelas',
    price: 2500,
    description: 'Mostra para todos que você é uma lenda do Observatório do Zelo.',
  },
  {
    key: 'titulo_magnata',
    name: 'Título: Nobre da Constelação',
    emoji: '💎',
    type: 'title',
    value: '💎 Nobre da Constelação',
    price: 4000,
    description: 'Insígnia rara de prestígio estelar no seu /perfil.',
  },
  {
    key: 'petisco_dourado',
    name: 'Biscoito Estelar do Zelo',
    emoji: '🍪',
    type: 'consumable',
    price: 500,
    description: 'Sobe a felicidade do Zelo em +25% na hora com agradecimento no chat!',
  },
  {
    key: 'amuleto_sorte',
    name: 'Amuleto da Estrela-Guia',
    emoji: '🍀',
    type: 'consumable',
    price: 700,
    description: 'Aumenta sua chance de vitória no próximo /apostar para 65%!',
  },
  {
    key: 'xp_dobro',
    name: 'Poção de 2x XP (1 hora)',
    emoji: '🧪',
    type: 'consumable',
    price: 900,
    description: 'Dobra todo o XP que você ganhar conversando no servidor por 60 minutos.',
  },
  {
    key: 'festa_xp',
    name: 'Chuva de Estrelas (2x XP Global 15m)',
    emoji: '🌠',
    type: 'consumable',
    price: 3500,
    description: 'Ilumina o Observatório e ativa 2x XP para o SERVIDOR INTEIRO por 15 minutos!',
  },
];

const CATALOG_MAP = new Map(ZELO_CATALOG.map((item) => [item.key, item]));

function getItem(key) {
  return CATALOG_MAP.get(key) || null;
}

function getUserBag(guildId, userId) {
  return db
    .prepare(
      'SELECT * FROM zelo_inventory WHERE guild_id = ? AND user_id = ? AND quantity > 0'
    )
    .all(guildId, userId);
}

function hasItem(guildId, userId, itemKey) {
  const row = db
    .prepare(
      'SELECT quantity FROM zelo_inventory WHERE guild_id = ? AND user_id = ? AND item_key = ?'
    )
    .get(guildId, userId, itemKey);
  return row ? row.quantity : 0;
}

const buyNativeTx = db.transaction((guildId, userId, itemKey) => {
  const item = getItem(itemKey);
  if (!item) return { ok: false, error: 'Item não encontrado na vitrine do Zelo.' };

  // Cosméticos permanentes não precisam ser comprados duas vezes
  if (item.type !== 'consumable' && hasItem(guildId, userId, itemKey) > 0) {
    return {
      ok: false,
      error: `Você já possui **${item.name}** na sua mochila! Vá na aba **🎒 Minha Mochila** para equipar.`,
    };
  }

  const acc = economyRepo.getAccount(guildId, userId);
  if (acc.wallet < item.price) {
    return {
      ok: false,
      error: `Saldo insuficiente na carteira! Você precisa de **${item.price.toLocaleString('pt-BR')} moedas** (você tem **${acc.wallet.toLocaleString('pt-BR')}**).`,
    };
  }

  db.prepare(
    'UPDATE economy SET wallet = wallet - ? WHERE guild_id = ? AND user_id = ?'
  ).run(item.price, guildId, userId);

  db.prepare(
    `INSERT INTO zelo_inventory (guild_id, user_id, item_key, quantity)
     VALUES (?, ?, ?, 1)
     ON CONFLICT (guild_id, user_id, item_key)
     DO UPDATE SET quantity = quantity + 1`
  ).run(guildId, userId, itemKey);

  return { ok: true, item, account: economyRepo.getAccount(guildId, userId) };
});

function buyNativeItem(guildId, userId, itemKey) {
  return buyNativeTx(guildId, userId, itemKey);
}

function consumeItem(guildId, userId, itemKey) {
  const qty = hasItem(guildId, userId, itemKey);
  if (qty <= 0) return false;

  if (qty === 1) {
    db.prepare(
      'DELETE FROM zelo_inventory WHERE guild_id = ? AND user_id = ? AND item_key = ?'
    ).run(guildId, userId, itemKey);
  } else {
    db.prepare(
      'UPDATE zelo_inventory SET quantity = quantity - 1 WHERE guild_id = ? AND user_id = ? AND item_key = ?'
    ).run(guildId, userId, itemKey);
  }
  return true;
}

function equipColor(guildId, userId, hexColor) {
  profileRepo.getProfile(guildId, userId);
  db.prepare(
    'UPDATE user_profiles SET equipped_color = ? WHERE guild_id = ? AND user_id = ?'
  ).run(hexColor, guildId, userId);
}

function equipTitle(guildId, userId, titleText) {
  profileRepo.getProfile(guildId, userId);
  db.prepare(
    'UPDATE user_profiles SET equipped_title = ? WHERE guild_id = ? AND user_id = ?'
  ).run(titleText, guildId, userId);
}

function activatePersonalXpBoost(guildId, userId, durationMs) {
  const prof = profileRepo.getProfile(guildId, userId);
  const base = Math.max(Date.now(), prof.xp_boost_until || 0);
  const until = base + durationMs;
  db.prepare(
    'UPDATE user_profiles SET xp_boost_until = ? WHERE guild_id = ? AND user_id = ?'
  ).run(until, guildId, userId);
  return until;
}

function addLuckCharge(guildId, userId) {
  profileRepo.getProfile(guildId, userId);
  db.prepare(
    'UPDATE user_profiles SET luck_charges = luck_charges + 1 WHERE guild_id = ? AND user_id = ?'
  ).run(guildId, userId);
}

function consumeLuckCharge(guildId, userId) {
  const prof = profileRepo.getProfile(guildId, userId);
  if (!prof.luck_charges || prof.luck_charges <= 0) return false;
  db.prepare(
    'UPDATE user_profiles SET luck_charges = MAX(0, luck_charges - 1) WHERE guild_id = ? AND user_id = ?'
  ).run(guildId, userId);
  return true;
}

module.exports = {
  ZELO_CATALOG,
  getItem,
  getUserBag,
  hasItem,
  buyNativeItem,
  consumeItem,
  equipColor,
  equipTitle,
  activatePersonalXpBoost,
  addLuckCharge,
  consumeLuckCharge,
};
