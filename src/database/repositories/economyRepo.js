const db = require('../db');

/**
 * Busca ou cria a conta econômica de um membro no servidor.
 */
function getAccount(guildId, userId) {
  db.prepare(
    'INSERT OR IGNORE INTO economy (guild_id, user_id) VALUES (?, ?)'
  ).run(guildId, userId);

  return db
    .prepare('SELECT * FROM economy WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
}

/**
 * Adiciona (ou remove, se negativo) moedas na carteira.
 */
function addWallet(guildId, userId, amount) {
  getAccount(guildId, userId);
  db.prepare(
    'UPDATE economy SET wallet = MAX(0, wallet + ?) WHERE guild_id = ? AND user_id = ?'
  ).run(amount, guildId, userId);
  return getAccount(guildId, userId);
}

/**
 * Transfere da carteira para o banco.
 */
function deposit(guildId, userId, amount) {
  const acc = getAccount(guildId, userId);
  if (amount <= 0 || amount > acc.wallet) return null;

  db.prepare(
    'UPDATE economy SET wallet = wallet - ?, bank = bank + ? WHERE guild_id = ? AND user_id = ?'
  ).run(amount, amount, guildId, userId);

  return getAccount(guildId, userId);
}

/**
 * Saca do banco para a carteira.
 */
function withdraw(guildId, userId, amount) {
  const acc = getAccount(guildId, userId);
  if (amount <= 0 || amount > acc.bank) return null;

  db.prepare(
    'UPDATE economy SET bank = bank - ?, wallet = wallet + ? WHERE guild_id = ? AND user_id = ?'
  ).run(amount, amount, guildId, userId);

  return getAccount(guildId, userId);
}

/**
 * Transfere moedas entre dois usuários (transação atômica).
 */
const transferTx = db.transaction((guildId, fromId, toId, amount) => {
  const sender = getAccount(guildId, fromId);
  if (amount <= 0 || sender.wallet < amount) return null;
  getAccount(guildId, toId);

  db.prepare(
    'UPDATE economy SET wallet = wallet - ? WHERE guild_id = ? AND user_id = ?'
  ).run(amount, guildId, fromId);

  db.prepare(
    'UPDATE economy SET wallet = wallet + ? WHERE guild_id = ? AND user_id = ?'
  ).run(amount, guildId, toId);

  return {
    sender: getAccount(guildId, fromId),
    receiver: getAccount(guildId, toId),
  };
});

function transfer(guildId, fromId, toId, amount) {
  return transferTx(guildId, fromId, toId, amount);
}

/**
 * Resgata o bônus diário com sistema de sequência (streak).
 */
function claimDaily(guildId, userId, nowMs = Date.now()) {
  const acc = getAccount(guildId, userId);
  const DAY_MS = 24 * 60 * 60 * 1000;
  const elapsed = nowMs - acc.last_daily;

  if (acc.last_daily > 0 && elapsed < DAY_MS) {
    return {
      ok: false,
      remainingMs: DAY_MS - elapsed,
      account: acc,
    };
  }

  // Mantém streak se resgatou em até 48h; caso contrário reinicia para 1
  const nextStreak =
    acc.last_daily > 0 && elapsed <= DAY_MS * 2 ? acc.streak + 1 : 1;
  const bonus = Math.min(nextStreak * 50, 500);
  const reward = 250 + bonus;

  db.prepare(
    `UPDATE economy
     SET wallet = wallet + ?, last_daily = ?, streak = ?
     WHERE guild_id = ? AND user_id = ?`
  ).run(reward, nowMs, nextStreak, guildId, userId);

  return {
    ok: true,
    reward,
    streak: nextStreak,
    account: getAccount(guildId, userId),
  };
}

/**
 * Executa o comando /trabalhar com cooldown de 1 hora.
 */
function claimWork(guildId, userId, reward, nowMs = Date.now()) {
  const acc = getAccount(guildId, userId);
  const COOLDOWN_MS = 60 * 60 * 1000;
  const elapsed = nowMs - acc.last_work;

  if (acc.last_work > 0 && elapsed < COOLDOWN_MS) {
    return {
      ok: false,
      remainingMs: COOLDOWN_MS - elapsed,
      account: acc,
    };
  }

  db.prepare(
    `UPDATE economy
     SET wallet = wallet + ?, last_work = ?
     WHERE guild_id = ? AND user_id = ?`
  ).run(reward, nowMs, guildId, userId);

  return {
    ok: true,
    reward,
    account: getAccount(guildId, userId),
  };
}

/**
 * Top membros mais ricos do servidor (carteira + banco).
 */
function getRichLeaderboard(guildId, limit = 10) {
  return db
    .prepare(
      `SELECT *, (wallet + bank) AS total
       FROM economy
       WHERE guild_id = ?
       ORDER BY total DESC
       LIMIT ?`
    )
    .all(guildId, limit);
}

// --- Loja do Servidor ---

function addShopItem(guildId, { name, description, price, roleId = null }) {
  const res = db
    .prepare(
      `INSERT INTO shop_items (guild_id, name, description, price, role_id)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(guildId, name, description, price, roleId);

  return db
    .prepare('SELECT * FROM shop_items WHERE id = ?')
    .get(res.lastInsertRowid);
}

function removeShopItem(guildId, itemId) {
  const res = db
    .prepare('DELETE FROM shop_items WHERE guild_id = ? AND id = ?')
    .run(guildId, itemId);
  return res.changes > 0;
}

function getShopItems(guildId) {
  return db
    .prepare('SELECT * FROM shop_items WHERE guild_id = ? ORDER BY price ASC')
    .all(guildId);
}

function getShopItem(guildId, itemId) {
  return db
    .prepare('SELECT * FROM shop_items WHERE guild_id = ? AND id = ?')
    .get(guildId, itemId);
}

const buyItemTx = db.transaction((guildId, userId, itemId) => {
  const item = getShopItem(guildId, itemId);
  if (!item) return { ok: false, error: 'Item não encontrado na loja.' };

  const acc = getAccount(guildId, userId);
  if (acc.wallet < item.price) {
    return {
      ok: false,
      error: `Saldo insuficiente na carteira. Você precisa de **${item.price.toLocaleString('pt-BR')} moedas** (você tem **${acc.wallet.toLocaleString('pt-BR')}**).`,
    };
  }

  db.prepare(
    'UPDATE economy SET wallet = wallet - ? WHERE guild_id = ? AND user_id = ?'
  ).run(item.price, guildId, userId);

  db.prepare(
    `INSERT INTO inventory (guild_id, user_id, item_id, quantity)
     VALUES (?, ?, ?, 1)
     ON CONFLICT (guild_id, user_id, item_id)
     DO UPDATE SET quantity = quantity + 1`
  ).run(guildId, userId, itemId);

  return { ok: true, item, account: getAccount(guildId, userId) };
});

function buyShopItem(guildId, userId, itemId) {
  return buyItemTx(guildId, userId, itemId);
}

function setCooldown(guildId, userId, field, nowMs = Date.now()) {
  if (field !== 'last_crime' && field !== 'last_rob') return;
  getAccount(guildId, userId);
  db.prepare(
    `UPDATE economy SET ${field} = ? WHERE guild_id = ? AND user_id = ?`
  ).run(nowMs, guildId, userId);
}

module.exports = {
  getAccount,
  addWallet,
  deposit,
  withdraw,
  transfer,
  claimDaily,
  claimWork,
  getRichLeaderboard,
  addShopItem,
  removeShopItem,
  getShopItems,
  getShopItem,
  buyShopItem,
  setCooldown,
};
