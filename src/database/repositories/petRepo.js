const db = require('../db');
const economyRepo = require('./economyRepo');
const {
  getStageForLevel,
  xpForNextPetLevel,
  PET_SHOP,
} = require('../../utils/petCatalog');

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function rollAbsenceDiary(row, elapsedMin) {
  if (row.level < 2 || elapsedMin < 45) return null;
  const events = [
    { text: `🦋 Enquanto você esteve fora, **${row.name}** perseguiu uma borboleta pelo jardim da **Vila do Zelo**!`, coins: 0 },
    { text: `🪙 Enquanto você esteve fora, **${row.name}** passeou pela praça da **Vila do Zelo** e achou **+12 moedas**!`, coins: 12 },
    { text: `🎵 Enquanto você esteve fora, **${row.name}** ficou cantarolando na varanda do chalé esperando você voltar!`, coins: 0 },
    { text: `🏡 Enquanto você esteve fora, **${row.name}** acenou para os vizinhos da **Vila do Zelo** pela janela!`, coins: 0 },
    { text: `✨ Enquanto você esteve fora, **${row.name}** contou as luzinhas das casas da **Vila do Zelo**!`, coins: 0 },
  ];
  const pick = events[Math.floor(Math.random() * events.length)];
  if (pick.coins > 0) {
    economyRepo.addWallet(row.last_guild_id || 'global', row.user_id, pick.coins);
  }
  return pick.text;
}

/**
 * Calcula decaimento natural de status desde a última interação (tempo real).
 * Se atingir níveis críticos, o monstrinho hiberna automaticamente para sobreviver (nunca morre!).
 * @param {object} row
 */
function applyDecay(row) {
  const now = Date.now();
  const last = row.last_updated_at || now;
  const elapsedMs = Math.max(0, now - last);

  // Já está hibernando: status ficam 100% congelados para proteção até o dono despertar!
  if (row.is_hibernating) {
    return enrichPet(row);
  }

  // Atualiza em tempo real a cada 8+ segundos
  if (elapsedMs < 8_000) {
    return enrichPet(row);
  }

  const elapsedMin = elapsedMs / 60_000;
  let { hunger, energy, happiness, hygiene, is_sleeping: sleeping } = row;
  let isHibernating = 0;
  let hibernatedAt = row.hibernated_at || 0;
  const sleepRatePerMin = row.personality === 'dorminhoco' ? 15 : 12; // +2% a +3% a cada 10s!

  if (sleeping) {
    energy = clamp(energy + elapsedMin * sleepRatePerMin);
    hunger = clamp(hunger - elapsedMin * 0.4);
    hygiene = clamp(hygiene - elapsedMin * 0.2);
    if (energy >= 100) sleeping = 0;
  } else {
    hunger = clamp(hunger - elapsedMin * 1.2);
    energy = clamp(energy - elapsedMin * 0.9);
    hygiene = clamp(hygiene - elapsedMin * 0.7);
    const moodDrop = hunger < 25 || hygiene < 25 ? 1.5 : 0.6;
    happiness = clamp(happiness - elapsedMin * moodDrop);
  }

  // Instinto de sobrevivência (🐻❄️): se 2+ status chegarem a ≤ 10% (ou fome ≤ 10% e energia ≤ 15%), hiberna!
  if (row.level >= 2) {
    const criticalCount = [hunger, energy, happiness, hygiene].filter((v) => v <= 10).length;
    if (criticalCount >= 2 || (hunger <= 10 && energy <= 15)) {
      isHibernating = 1;
      sleeping = 0;
      hibernatedAt = now;
    }
  }

  const absenceNote = !isHibernating ? rollAbsenceDiary(row, elapsedMin) : null;

  // Só avança o relógio se algum inteiro mudou (evita perder frações em ticks curtos)
  const changed =
    hunger !== row.hunger ||
    energy !== row.energy ||
    happiness !== row.happiness ||
    hygiene !== row.hygiene ||
    sleeping !== row.is_sleeping ||
    isHibernating !== (row.is_hibernating || 0);

  if (!changed) {
    return enrichPet(row, absenceNote);
  }

  db.prepare(
    `UPDATE user_pets
     SET hunger = ?, energy = ?, happiness = ?, hygiene = ?, is_sleeping = ?,
         is_hibernating = ?, hibernated_at = ?, last_updated_at = ?
     WHERE user_id = ?`
  ).run(hunger, energy, happiness, hygiene, sleeping, isHibernating, hibernatedAt, now, row.user_id);

  return enrichPet(
    {
      ...row,
      hunger,
      energy,
      happiness,
      hygiene,
      is_sleeping: sleeping,
      is_hibernating: isHibernating,
      hibernated_at: hibernatedAt,
      last_updated_at: now,
    },
    absenceNote
  );
}

function enrichPet(row, absenceNote = null) {
  if (!row) return null;
  const stage = getStageForLevel(row.level);
  let mood = 'feliz';
  if (row.is_hibernating) mood = 'hibernando';
  else if (row.is_sleeping) mood = 'dormindo';
  else if (row.hunger <= 25) mood = 'fome';
  else if (row.energy <= 20) mood = 'sono';
  else if (row.hygiene <= 25) mood = 'sujo';
  else if (row.happiness <= 30) mood = 'triste';

  return {
    ...row,
    stage,
    mood,
    absenceNote,
    next_level_xp: xpForNextPetLevel(row.level),
  };
}

function getPet(userId) {
  const row = db
    .prepare('SELECT * FROM user_pets WHERE user_id = ?')
    .get(userId);
  if (!row) return null;
  return applyDecay(row);
}

function createPet({ userId, guildId = null, name, gender = 'macho', color = 'azul', personality = 'guardiao' }) {
  const now = Date.now();
  db.prepare(
    `INSERT OR REPLACE INTO user_pets
      (user_id, last_guild_id, name, gender, color, personality, level, xp, hunger, energy, happiness, hygiene, is_sleeping, equipped_hat, equipped_outfit, equipped_eyewear, equipped_bg, wins, total_care, last_updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, 85, 90, 88, 92, 0, 'none', 'none', 'none', 'quarto', 0, 0, ?)`
  ).run(userId, guildId, name.slice(0, 24), gender, color, personality, now);

  // Dá 2 maçãs iniciais de boas-vindas
  addInventoryItem(userId, 'food_maca', 2);
  return getPet(userId);
}

function updateLastGuild(userId, guildId) {
  if (!guildId) return;
  db.prepare('UPDATE user_pets SET last_guild_id = ? WHERE user_id = ?').run(guildId, userId);
}

function addXpAndStats(userId, deltas = {}) {
  const pet = getPet(userId);
  if (!pet) return null;

  let xpGain = deltas.xp || 0;
  if (pet.personality === 'guardiao' && xpGain > 0) {
    xpGain = Math.round(xpGain * 1.1);
  }

  let level = pet.level;
  let xp = pet.xp + xpGain;
  let leveledUp = false;
  const oldStage = pet.stage.key;

  while (xp >= xpForNextPetLevel(level)) {
    xp -= xpForNextPetLevel(level);
    level += 1;
    leveledUp = true;
  }

  const hunger = clamp(pet.hunger + (deltas.hunger || 0));
  const energy = clamp(pet.energy + (deltas.energy || 0));
  const happiness = clamp(pet.happiness + (deltas.happiness || 0));
  const hygiene = clamp(pet.hygiene + (deltas.hygiene || 0));
  const isSleeping =
    deltas.is_sleeping !== undefined ? (deltas.is_sleeping ? 1 : 0) : pet.is_sleeping;
  const careInc = deltas.careInc ? 1 : 0;
  const winInc = deltas.winInc ? 1 : 0;

  db.prepare(
    `UPDATE user_pets
     SET level = ?, xp = ?, hunger = ?, energy = ?, happiness = ?, hygiene = ?,
         is_sleeping = ?, total_care = total_care + ?, wins = wins + ?, last_updated_at = ?
     WHERE user_id = ?`
  ).run(level, xp, hunger, energy, happiness, hygiene, isSleeping, careInc, winInc, Date.now(), userId);

  const updated = getPet(userId);
  return {
    pet: updated,
    leveledUp,
    evolved: updated.stage.key !== oldStage,
  };
}

function setAppearance(userId, patch = {}) {
  const pet = getPet(userId);
  if (!pet) return null;

  const allowed = {
    name: patch.name !== undefined ? String(patch.name).trim().slice(0, 24) : pet.name,
    gender: patch.gender || pet.gender,
    color: patch.color || pet.color,
    equipped_hat: patch.equipped_hat !== undefined ? patch.equipped_hat : pet.equipped_hat,
    equipped_outfit: patch.equipped_outfit !== undefined ? patch.equipped_outfit : pet.equipped_outfit,
    equipped_eyewear: patch.equipped_eyewear !== undefined ? patch.equipped_eyewear : pet.equipped_eyewear,
    equipped_bg: patch.equipped_bg !== undefined ? patch.equipped_bg : pet.equipped_bg,
    equipped_decor: patch.equipped_decor !== undefined ? patch.equipped_decor : (pet.equipped_decor || 'none'),
    equipped_toy: patch.equipped_toy !== undefined ? patch.equipped_toy : (pet.equipped_toy || 'none'),
  };

  db.prepare(
    `UPDATE user_pets
     SET name = ?, gender = ?, color = ?, equipped_hat = ?, equipped_outfit = ?,
         equipped_eyewear = ?, equipped_bg = ?, equipped_decor = ?, equipped_toy = ?
     WHERE user_id = ?`
  ).run(
    allowed.name,
    allowed.gender,
    allowed.color,
    allowed.equipped_hat,
    allowed.equipped_outfit,
    allowed.equipped_eyewear,
    allowed.equipped_bg,
    allowed.equipped_decor,
    allowed.equipped_toy,
    userId
  );

  return getPet(userId);
}

function getInventory(userId) {
  return db
    .prepare('SELECT item_id, quantity FROM pet_inventory WHERE user_id = ? AND quantity > 0')
    .all(userId);
}

function hasItem(userId, itemId) {
  const row = db
    .prepare('SELECT quantity FROM pet_inventory WHERE user_id = ? AND item_id = ?')
    .get(userId, itemId);
  return (row?.quantity || 0) > 0;
}

function addInventoryItem(userId, itemId, qty = 1) {
  db.prepare(
    `INSERT INTO pet_inventory (user_id, item_id, quantity)
     VALUES (?, ?, ?)
     ON CONFLICT (user_id, item_id)
     DO UPDATE SET quantity = quantity + excluded.quantity`
  ).run(userId, itemId, qty);
}

function consumeInventoryItem(userId, itemId) {
  const row = db
    .prepare('SELECT quantity FROM pet_inventory WHERE user_id = ? AND item_id = ?')
    .get(userId, itemId);
  if (!row || row.quantity <= 0) return false;

  if (row.quantity === 1) {
    db.prepare('DELETE FROM pet_inventory WHERE user_id = ? AND item_id = ?').run(userId, itemId);
  } else {
    db.prepare('UPDATE pet_inventory SET quantity = quantity - 1 WHERE user_id = ? AND item_id = ?').run(userId, itemId);
  }
  return true;
}

function getTopPets(limit = 10) {
  return db
    .prepare('SELECT * FROM user_pets ORDER BY level DESC, xp DESC, wins DESC LIMIT ?')
    .all(limit)
    .map(enrichPet);
}

function getOwnedCosmetics(userId) {
  const inv = getInventory(userId);
  return inv
    .map((r) => PET_SHOP[r.item_id])
    .filter((item) => item && item.category !== 'comida');
}

function wakeFromHibernation(userId) {
  const row = db.prepare('SELECT * FROM user_pets WHERE user_id = ?').get(userId);
  if (!row) return null;

  const now = Date.now();
  const hoursHibernated = row.hibernated_at ? Math.max(0, Math.round((now - row.hibernated_at) / 3_600_000)) : 0;
  const hunger = Math.max(row.hunger, 38);
  const energy = Math.max(row.energy, 48);
  const happiness = Math.max(row.happiness, 55);
  const hygiene = Math.max(row.hygiene, 38);

  db.prepare(
    `UPDATE user_pets
     SET is_hibernating = 0, hibernated_at = 0, is_sleeping = 0,
         hunger = ?, energy = ?, happiness = ?, hygiene = ?, last_updated_at = ?
     WHERE user_id = ?`
  ).run(hunger, energy, happiness, hygiene, now, userId);

  const res = addXpAndStats(userId, { xp: 18, careInc: true });
  return { ...res, hoursHibernated };
}

/**
 * Varredura periódica (15 min) para detectar monstrinhos que entraram em hibernação
 * e enviar 1 único aviso carinhoso na DM do dono (sem spam).
 */
async function scanAndNotifyHibernation(client) {
  const rows = db
    .prepare('SELECT * FROM user_pets WHERE level >= 2 AND is_hibernating = 0')
    .all();

  for (const row of rows) {
    const updated = applyDecay(row);
    if (updated?.is_hibernating) {
      try {
        const user = await client.users.fetch(row.user_id).catch(() => null);
        if (user) {
          await user
            .send(
              `🐻❄️ **${updated.name}** entrou em **Hibernação**!\n> Como os status ficaram críticos enquanto você estava fora, ele se enrolou na toca quentinha para se proteger (monstrinhos nunca morrem!). Use \`/monstro\` quando puder acordá-lo com carinho.`
            )
            .catch(() => {});
        }
      } catch {
        // DM fechada — ignora silenciosamente
      }
    }
  }
}

module.exports = {
  getPet,
  createPet,
  updateLastGuild,
  addXpAndStats,
  setAppearance,
  wakeFromHibernation,
  scanAndNotifyHibernation,
  getInventory,
  hasItem,
  addInventoryItem,
  consumeInventoryItem,
  getTopPets,
  getOwnedCosmetics,
};
