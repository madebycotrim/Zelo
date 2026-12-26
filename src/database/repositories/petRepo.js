const db = require('../db');
const economyRepo = require('./economyRepo');
const {
  getStageForLevel,
  xpForNextPetLevel,
  getBondInfo,
  getBiomeInfo,
  getActiveCombo,
  PET_SHOP,
  PET_CLASSES,
  PET_MATERIALS,
  PET_WISHES,
} = require('../../utils/petCatalog');

function clamp(v, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(v)));
}

function getDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(date = new Date()) {
  const prev = new Date(date.getTime() - 86_400_000);
  return getDayKey(prev);
}

function rollAbsenceDiary(row, elapsedMin) {
  if (row.level < 2 || elapsedMin < 120) return null;
  if (elapsedMin >= 1080) {
    return `🥺 **${row.name}** sentiu muita saudade enquanto você esteve fora! Que tal um abraço e um lanchinho?`;
  }
  const events = [
    { text: `🦋 Enquanto você esteve fora, **${row.name}** perseguiu uma faísca estelar pela cúpula do **Observatório do Zelo**!`, coins: 0 },
    { text: `🪙 Enquanto você esteve fora, **${row.name}** passeou pelo terraço do **Observatório do Zelo** e achou **+18 moedas**!`, coins: 18 },
    { text: `🎵 Enquanto você esteve fora, **${row.name}** ficou cantarolando na janela da Cabine Estelar esperando você voltar!`, coins: 0 },
    { text: `🔭 Enquanto você esteve fora, **${row.name}** observou constelações pela luneta do **Observatório do Zelo**!`, coins: 0 },
    { text: `✨ Enquanto você esteve fora, **${row.name}** guardou um pouquinho de poeira brilhante para quando você voltasse!`, coins: 10 },
  ];
  const pick = events[Math.floor(Math.random() * events.length)];
  if (pick.coins > 0) {
    economyRepo.addWallet(row.last_guild_id || 'global', row.user_id, pick.coins);
  }
  return pick.text;
}

/**
 * Calcula decaimento natural de status em HORAS (ritmo saudável e sem trava de hibernação:
 * ~20–33h até o piso acolhedor de 8%, modo Dormir recuperando energia e protegendo a fome).
 */
function applyDecay(row) {
  const now = Date.now();
  const last = row.last_updated_at || now;
  const elapsedMs = Math.max(0, now - last);

  // Migra suavemente qualquer pet legado que ainda estava marcado como hibernando
  if (row.is_hibernating) {
    db.prepare('UPDATE user_pets SET is_hibernating = 0, hibernated_at = 0 WHERE user_id = ?').run(row.user_id);
    row = { ...row, is_hibernating: 0, hibernated_at: 0 };
  }

  if (elapsedMs < 25_000) {
    return enrichPet(row);
  }

  const elapsedMin = elapsedMs / 60_000;
  const elapsedHours = elapsedMs / 3_600_000;
  let { hunger, energy, happiness, hygiene, is_sleeping: sleeping } = row;

  const decayMult = row.guardian_class === 'companheiro' ? 0.7 : 1.0;
  const hygMult = ['planta', 'aquario'].includes(row.equipped_decor) ? 0.8 : 1.0;
  const moodMult = ['gatinho', 'pelucia'].includes(row.equipped_toy) ? 0.8 : 1.0;

  if (sleeping) {
    const sleepRatePerHour = row.personality === 'dorminhoco' ? 60 : 45;
    energy = clamp(energy + elapsedHours * sleepRatePerHour);
    hunger = clamp(hunger - elapsedHours * 1.2 * decayMult, 10, 100);
    hygiene = clamp(hygiene - elapsedHours * 0.6 * decayMult * hygMult, 10, 100);
    if (energy >= 100) {
      sleeping = 0;
      if (row.personality === 'dorminhoco') {
        happiness = clamp(happiness + 6);
      }
    }
  } else {
    hunger = clamp(hunger - elapsedHours * 5.0 * decayMult, 8, 100);
    energy = clamp(energy - elapsedHours * 4.0 * decayMult, 8, 100);
    hygiene = clamp(hygiene - elapsedHours * 3.0 * decayMult * hygMult, 8, 100);
    const moodDropPerHour = hunger < 25 || hygiene < 25 ? 5.2 : 2.8;
    happiness = clamp(happiness - elapsedHours * moodDropPerHour * decayMult * moodMult, 8, 100);
  }

  const absenceNote = rollAbsenceDiary(row, elapsedMin);

  const changed =
    hunger !== row.hunger ||
    energy !== row.energy ||
    happiness !== row.happiness ||
    hygiene !== row.hygiene ||
    sleeping !== row.is_sleeping;

  if (!changed) {
    return enrichPet(row, absenceNote);
  }

  db.prepare(
    `UPDATE user_pets
     SET hunger = ?, energy = ?, happiness = ?, hygiene = ?, is_sleeping = ?, last_updated_at = ?
     WHERE user_id = ?`
  ).run(hunger, energy, happiness, hygiene, sleeping, now, row.user_id);

  return enrichPet(
    {
      ...row,
      hunger,
      energy,
      happiness,
      hygiene,
      is_sleeping: sleeping,
      last_updated_at: now,
    },
    absenceNote
  );
}

function enrichPet(row, absenceNote = null) {
  if (!row) return null;
  const stage = getStageForLevel(row.level);
  let mood = 'feliz';
  if (row.is_sleeping) mood = 'dormindo';
  else if (row.hunger <= 25) mood = 'fome';
  else if (row.energy <= 20) mood = 'sono';
  else if (row.hygiene <= 25) mood = 'sujo';
  else if (row.happiness <= 30) mood = 'triste';

  const bond = getBondInfo(row.bond_xp || 0);
  const guardianClass = PET_CLASSES[row.guardian_class] || null;
  const biome = getBiomeInfo(row.equipped_bg);
  const combo = getActiveCombo(row);

  // Resolve Desejo Atual (auto-gera para Nv. 2+ se estiver vazio)
  let wishKey = row.current_wish || '';
  if (row.level >= 2 && !PET_WISHES[wishKey]) {
    const keys = Object.keys(PET_WISHES);
    wishKey = keys[Math.floor(Math.random() * keys.length)];
    db.prepare('UPDATE user_pets SET current_wish = ? WHERE user_id = ?').run(wishKey, row.user_id);
  }
  const wish = row.level >= 2 ? PET_WISHES[wishKey] || null : null;

  return {
    ...row,
    bond_xp: row.bond_xp || 0,
    care_streak: row.care_streak || 0,
    last_care_day: row.last_care_day || '',
    guardian_class: row.guardian_class || 'none',
    current_wish: wishKey,
    wish,
    refused_count: row.refused_count || 0,
    guardianClass,
    biome,
    combo,
    bond,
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
  const today = getDayKey();
  db.prepare(
    `INSERT OR REPLACE INTO user_pets
      (user_id, last_guild_id, name, gender, color, personality, level, xp, hunger, energy, happiness, hygiene, is_sleeping, equipped_hat, equipped_outfit, equipped_eyewear, equipped_bg, wins, total_care, bond_xp, care_streak, last_care_day, guardian_class, last_updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, 85, 90, 88, 92, 0, 'none', 'none', 'none', 'quarto', 0, 0, 10, 1, ?, 'none', ?)`
  ).run(userId, guildId, name.slice(0, 24), gender, color, personality, today, now);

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
  let personalityTriggered = null;
  if (pet.personality === 'guardiao' && xpGain > 0) {
    xpGain = Math.round(xpGain * 1.1);
    personalityTriggered = 'guardiao';
  }
  if (pet.stage.key === 'lendario' && xpGain > 0) {
    xpGain = Math.round(xpGain * 1.15);
  }
  if (pet.combo && xpGain > 0) {
    xpGain = Math.round(xpGain * 1.15);
  }
  if ((pet.equipped_hat === 'mago' || pet.equipped_outfit === 'asas') && xpGain > 0) {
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

  // Vínculo (❤️) & Sequência de Dias (🔥 Streak)
  let bondXp = pet.bond_xp || 0;
  let careStreak = pet.care_streak || 0;
  let lastCareDay = pet.last_care_day || '';
  let streakAdvanced = false;
  let bondLeveledUp = false;
  const oldBondLevel = pet.bond.level;

  if (careInc > 0 || (deltas.bondXp || 0) > 0) {
    const today = getDayKey();
    const yesterday = getYesterdayKey();
    if (lastCareDay !== today) {
      careStreak = lastCareDay === yesterday ? careStreak + 1 : 1;
      lastCareDay = today;
      streakAdvanced = true;
    }
    let bGain = deltas.bondXp !== undefined ? deltas.bondXp : 6;
    if (pet.guardian_class === 'companheiro') bGain = Math.round(bGain * 1.25);
    if (pet.equipped_bg === 'sakura') bGain = Math.round(bGain * 1.25);
    if (streakAdvanced) bGain += Math.min(15, careStreak * 2);
    bondXp += Math.max(0, bGain);
    if (getBondInfo(bondXp).level > oldBondLevel) {
      bondLeveledUp = true;
    }
  }

  db.prepare(
    `UPDATE user_pets
     SET level = ?, xp = ?, hunger = ?, energy = ?, happiness = ?, hygiene = ?,
         is_sleeping = ?, total_care = total_care + ?, wins = wins + ?,
         bond_xp = ?, care_streak = ?, last_care_day = ?, last_updated_at = ?
     WHERE user_id = ?`
  ).run(
    level,
    xp,
    hunger,
    energy,
    happiness,
    hygiene,
    isSleeping,
    careInc,
    winInc,
    bondXp,
    careStreak,
    lastCareDay,
    Date.now(),
    userId
  );

  const updated = getPet(userId);
  return {
    pet: updated,
    xpGain,
    leveledUp,
    evolved: updated.stage.key !== oldStage,
    hatchedNow: oldStage === 'ovo' && updated.stage.key !== 'ovo',
    streakAdvanced,
    bondLeveledUp,
    personalityTriggered,
  };
}

function setGuardianClass(userId, classKey) {
  const pet = getPet(userId);
  if (!pet) return { ok: false, error: 'Monstrinho não encontrado.' };
  if (pet.level < 10) return { ok: false, error: 'A Escolha de Classe desbloqueia no **Nível 10 (🛡️ Guardião)**!' };
  if (!PET_CLASSES[classKey]) return { ok: false, error: 'Classe inválida.' };

  db.prepare('UPDATE user_pets SET guardian_class = ? WHERE user_id = ?').run(classKey, userId);
  return { ok: true, pet: getPet(userId), cls: PET_CLASSES[classKey] };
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

function getMaterials(userId) {
  const inv = getInventory(userId);
  const map = {};
  for (const key of Object.keys(PET_MATERIALS)) map[key] = 0;
  for (const row of inv) {
    if (PET_MATERIALS[row.item_id]) {
      map[row.item_id] = row.quantity;
    }
  }
  return map;
}

const consumeMaterialsTx = db.transaction((userId, ingredients) => {
  for (const [matId, qty] of Object.entries(ingredients)) {
    const row = db
      .prepare('SELECT quantity FROM pet_inventory WHERE user_id = ? AND item_id = ?')
      .get(userId, matId);
    if (!row || row.quantity < qty) return false;
  }
  for (const [matId, qty] of Object.entries(ingredients)) {
    const row = db
      .prepare('SELECT quantity FROM pet_inventory WHERE user_id = ? AND item_id = ?')
      .get(userId, matId);
    if (row.quantity <= qty) {
      db.prepare('DELETE FROM pet_inventory WHERE user_id = ? AND item_id = ?').run(userId, matId);
    } else {
      db.prepare('UPDATE pet_inventory SET quantity = quantity - ? WHERE user_id = ? AND item_id = ?').run(
        qty,
        userId,
        matId
      );
    }
  }
  return true;
});

function consumeMaterials(userId, ingredients) {
  return consumeMaterialsTx(userId, ingredients);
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
    .filter((item) => item && item.category !== 'comida' && !PET_MATERIALS[item.id]);
}

// --- Amizades entre Monstrinhos ---
function canonicalPair(u1, u2) {
  return String(u1) < String(u2) ? [String(u1), String(u2)] : [String(u2), String(u1)];
}

function getFriendshipLabel(points = 0) {
  if (points >= 120) return { level: 4, title: 'Melhores Amigos Cósmicos', emoji: '💖' };
  if (points >= 60) return { level: 3, title: 'Parceiros de Aventura', emoji: '🌟' };
  if (points >= 25) return { level: 2, title: 'Amigos da Cabine', emoji: '🤝' };
  return { level: 1, title: 'Conhecidos', emoji: '👋' };
}

function addPetFriendship(user1, user2, delta = 10) {
  if (!user1 || !user2 || user1 === user2) return null;
  const [a, b] = canonicalPair(user1, user2);
  db.prepare(
    `INSERT INTO pet_friendships (user_a, user_b, points, last_interaction)
     VALUES (?, ?, ?, unixepoch())
     ON CONFLICT (user_a, user_b)
     DO UPDATE SET points = points + excluded.points, last_interaction = unixepoch()`
  ).run(a, b, delta);
  return getFriendship(user1, user2);
}

function getFriendship(user1, user2) {
  if (!user1 || !user2 || user1 === user2) return null;
  const [a, b] = canonicalPair(user1, user2);
  const row = db
    .prepare('SELECT points, last_interaction FROM pet_friendships WHERE user_a = ? AND user_b = ?')
    .get(a, b);
  const points = row?.points || 0;
  return { points, ...getFriendshipLabel(points) };
}

function getPetFriends(userId, limit = 8) {
  const rows = db
    .prepare(
      `SELECT CASE WHEN user_a = ? THEN user_b ELSE user_a END AS friend_id,
              points, last_interaction
       FROM pet_friendships
       WHERE user_a = ? OR user_b = ?
       ORDER BY points DESC
       LIMIT ?`
    )
    .all(userId, userId, userId, limit);

  return rows
    .map((r) => {
      const fPet = getPet(r.friend_id);
      if (!fPet) return null;
      return {
        friendId: r.friend_id,
        petName: fPet.name,
        level: fPet.level,
        stage: fPet.stage.title,
        points: r.points,
        ...getFriendshipLabel(r.points),
      };
    })
    .filter(Boolean);
}

// --- Cooldowns Persistentes em SQLite (compartilhados entre Discord e Web!) ---
let lastPruneAt = 0;

function pruneExpiredCooldowns() {
  const now = Date.now();
  if (now - lastPruneAt < 300_000) return;
  lastPruneAt = now;
  db.prepare('DELETE FROM pet_cooldowns WHERE expires_at <= ?').run(now);
}

function getCooldownRemainingMs(userId, action) {
  pruneExpiredCooldowns();
  const row = db
    .prepare('SELECT expires_at FROM pet_cooldowns WHERE user_id = ? AND action = ?')
    .get(userId, action);
  if (!row) return 0;
  return Math.max(0, row.expires_at - Date.now());
}

function setCooldown(userId, action, durationMs) {
  const expiresAt = Date.now() + durationMs;
  db.prepare(
    `INSERT INTO pet_cooldowns (user_id, action, expires_at)
     VALUES (?, ?, ?)
     ON CONFLICT (user_id, action)
     DO UPDATE SET expires_at = excluded.expires_at`
  ).run(userId, action, expiresAt);
}

// --- Desejos & Recusas ---
function rollNewWish(userId, excludeKey = null) {
  const pet = getPet(userId);
  const candidates = Object.keys(PET_WISHES).filter((k) => {
    if (k === excludeKey) return false;
    if (k === 'bath' && (pet?.hygiene || 0) >= 85) return false;
    if (k === 'feed' && (pet?.hunger || 0) >= 90) return false;
    return true;
  });
  const pool = candidates.length ? candidates : Object.keys(PET_WISHES);
  const nextKey = pool[Math.floor(Math.random() * pool.length)];
  db.prepare('UPDATE user_pets SET current_wish = ? WHERE user_id = ?').run(nextKey, userId);
  return PET_WISHES[nextKey];
}

function incrementRefusedCount(userId) {
  db.prepare('UPDATE user_pets SET refused_count = COALESCE(refused_count, 0) + 1 WHERE user_id = ?').run(userId);
}

module.exports = {
  getPet,
  createPet,
  updateLastGuild,
  addXpAndStats,
  setGuardianClass,
  setAppearance,
  getInventory,
  getMaterials,
  consumeMaterials,
  hasItem,
  addInventoryItem,
  consumeInventoryItem,
  getTopPets,
  getOwnedCosmetics,
  addPetFriendship,
  getFriendship,
  getPetFriends,
  getCooldownRemainingMs,
  setCooldown,
  rollNewWish,
  incrementRefusedCount,
};
