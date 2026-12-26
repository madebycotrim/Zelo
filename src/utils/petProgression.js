const db = require('../database/db');
const economyRepo = require('../database/repositories/economyRepo');
const petRepo = require('../database/repositories/petRepo');

// Inicializa tabelas de Checklist Diário e Conquistas do Monstrinho no mesmo SQLite WAL
db.exec(`
  CREATE TABLE IF NOT EXISTS pet_daily_tasks (
    user_id TEXT NOT NULL,
    day_key TEXT NOT NULL,
    fed INTEGER DEFAULT 0,
    played INTEGER DEFAULT 0,
    explored INTEGER DEFAULT 0,
    rewarded INTEGER DEFAULT 0,
    PRIMARY KEY (user_id, day_key)
  );
  CREATE TABLE IF NOT EXISTS pet_achievements (
    user_id TEXT NOT NULL,
    achievement_id TEXT NOT NULL,
    unlocked_at INTEGER DEFAULT (unixepoch()),
    PRIMARY KEY (user_id, achievement_id)
  );
`);

const DAILY_REWARD_COINS = 250;
const DAILY_REWARD_XP = 40;
const DAILY_REWARD_FOOD = 'food_bolo';

const PET_ACHIEVEMENTS = [
  {
    id: 'hatched',
    emoji: '🐣',
    name: 'Primeiro Nascimento',
    desc: 'Chocou o Ovo Estelar (Nível 2+)',
    coins: 100,
    check: (pet) => pet.level >= 2,
  },
  {
    id: 'care_10',
    emoji: '💙',
    name: 'Cuidador Dedicado',
    desc: 'Realizou 10 cuidados no monstrinho',
    coins: 150,
    check: (pet) => (pet.total_care || 0) >= 10,
  },
  {
    id: 'care_50',
    emoji: '🌟',
    name: 'Mestre do Observatório',
    desc: 'Realizou 50 cuidados no monstrinho',
    coins: 400,
    check: (pet) => (pet.total_care || 0) >= 50,
  },
  {
    id: 'lvl_5',
    emoji: '⭐',
    name: 'Jovem Promissor',
    desc: 'Alcançou o Nível 5 e liberou Duelos',
    coins: 200,
    check: (pet) => pet.level >= 5,
  },
  {
    id: 'lvl_10',
    emoji: '🛡️',
    name: 'Guardião Estelar',
    desc: 'Evoluiu para Guardião (Nível 10)',
    coins: 500,
    check: (pet) => pet.level >= 10,
  },
  {
    id: 'lvl_18',
    emoji: '👑',
    name: 'Lenda Cósmica',
    desc: 'Alcançou o estágio Lendário (Nível 18)',
    coins: 1000,
    check: (pet) => pet.level >= 18,
  },
  {
    id: 'duel_3',
    emoji: '⚔️',
    name: 'Campeão da Arena',
    desc: 'Venceu 3 duelos amigáveis',
    coins: 300,
    check: (pet) => (pet.wins || 0) >= 3,
  },
  {
    id: 'fashion_3',
    emoji: '👗',
    name: 'Estrela Fashion',
    desc: 'Possui 3+ itens exclusivos do Bazar',
    coins: 250,
    check: (_pet, ownedCount) => ownedCount >= 3,
  },
  {
    id: 'streak_3',
    emoji: '🔥',
    name: 'Cuidador Fiel',
    desc: 'Cuidou do monstrinho por 3 dias seguidos',
    coins: 300,
    check: (pet) => (pet.care_streak || 0) >= 3,
  },
  {
    id: 'forge_1',
    emoji: '⚒️',
    name: 'Mestre da Forja',
    desc: 'Forjou um item exclusivo na Oficina Estelar',
    coins: 350,
    check: (_pet, _ownedCount, ctx) => Boolean(ctx?.hasCrafted),
  },
  {
    id: 'friend_1',
    emoji: '🤝',
    name: 'Laço Estelar',
    desc: 'Fez amizade com o monstrinho de outro membro',
    coins: 200,
    check: (_pet, _ownedCount, ctx) => (ctx?.friendsCount || 0) >= 1,
  },
  {
    id: 'class_10',
    emoji: '🧭',
    name: 'Caminho do Guardião',
    desc: 'Escolheu uma Especialização no Nível 10+',
    coins: 400,
    check: (pet) => Boolean(pet.guardian_class && pet.guardian_class !== 'none'),
  },
  {
    id: 'refuse_1',
    emoji: '😤',
    name: 'Ei, Hoje Não!',
    desc: 'Seu monstrinho fez birra e recusou carinho por causa do humor',
    coins: 120,
    check: (pet) => (pet.refused_count || 0) >= 1,
  },
  {
    id: 'weather_refuse_1',
    emoji: '⛈️',
    name: 'Nem com Guarda-Chuva!',
    desc: 'Seu monstrinho recusou brincar por causa do clima ou ambiente',
    coins: 120,
    check: (pet) => (pet.refused_count || 0) >= 2,
  },
  {
    id: 'combo_1',
    emoji: '✨',
    name: 'Estilo & Estratégia',
    desc: 'Ativou um Combo Temático combinando Cenário + Traje perfeito',
    coins: 200,
    check: (pet) => Boolean(pet.combo),
  },
];

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDailyTasks(userId) {
  const dayKey = getTodayKey();
  db.prepare(
    'INSERT OR IGNORE INTO pet_daily_tasks (user_id, day_key) VALUES (?, ?)'
  ).run(userId, dayKey);
  const row = db
    .prepare('SELECT * FROM pet_daily_tasks WHERE user_id = ? AND day_key = ?')
    .get(userId, dayKey);
  const doneCount = Number(Boolean(row.fed)) + Number(Boolean(row.played)) + Number(Boolean(row.explored));
  return {
    dayKey,
    fed: Boolean(row.fed),
    played: Boolean(row.played),
    explored: Boolean(row.explored),
    rewarded: Boolean(row.rewarded),
    doneCount,
    total: 3,
  };
}

/**
 * Marca uma tarefa diária ('fed' | 'played' | 'explored') e entrega a recompensa
 * automaticamente ao completar 3/3 no dia!
 */
function markDailyTask(userId, taskField, guildId = null) {
  if (!['fed', 'played', 'explored'].includes(taskField)) return { completedNow: false, daily: getDailyTasks(userId) };
  const dayKey = getTodayKey();
  getDailyTasks(userId);
  db.prepare(`UPDATE pet_daily_tasks SET ${taskField} = 1 WHERE user_id = ? AND day_key = ?`).run(
    userId,
    dayKey
  );

  const daily = getDailyTasks(userId);
  if (daily.fed && daily.played && daily.explored && !daily.rewarded) {
    db.prepare('UPDATE pet_daily_tasks SET rewarded = 1 WHERE user_id = ? AND day_key = ?').run(
      userId,
      dayKey
    );
    const pet = petRepo.getPet(userId);
    const econGuild = guildId || pet?.last_guild_id || 'global';
    economyRepo.addWallet(econGuild, userId, DAILY_REWARD_COINS);
    petRepo.addInventoryItem(userId, DAILY_REWARD_FOOD, 2);
    petRepo.addXpAndStats(userId, { xp: DAILY_REWARD_XP });
    return {
      completedNow: true,
      rewardText: `🎁 **Checklist Diário 3/3 Concluído!** Você ganhou **+${DAILY_REWARD_COINS} moedas**, **2x 🎂 Fatias de Bolo Dourado** e **+${DAILY_REWARD_XP} XP**!`,
      daily: getDailyTasks(userId),
    };
  }

  return { completedNow: false, daily };
}

function getUnlockedAchievements(userId) {
  const rows = db
    .prepare('SELECT achievement_id, unlocked_at FROM pet_achievements WHERE user_id = ?')
    .all(userId);
  const map = new Map(rows.map((r) => [r.achievement_id, r.unlocked_at]));
  return PET_ACHIEVEMENTS.map((a) => ({
    ...a,
    unlocked: map.has(a.id),
    unlockedAt: map.get(a.id) || null,
  }));
}

/**
 * Verifica e desbloqueia novas conquistas automaticamente, creditando o bônus em moedas.
 */
function checkAndUnlockAchievements(userId, guildId = null) {
  const pet = petRepo.getPet(userId);
  if (!pet) return [];

  const ownedCosmetics = petRepo.getOwnedCosmetics(userId);
  const ownedCount = ownedCosmetics.length;
  const inv = petRepo.getInventory(userId);
  const craftedIds = new Set(['food_elixir_nebula', 'hat_diadema_astral', 'outfit_manto_cometa', 'toy_cometa_pet']);
  const hasCrafted =
    ownedCosmetics.some((it) => craftedIds.has(it.id)) ||
    inv.some((r) => craftedIds.has(r.item_id));
  const friendsCount = petRepo.getPetFriends(userId, 1).length;
  const ctx = { hasCrafted, friendsCount };

  const existing = new Set(
    db
      .prepare('SELECT achievement_id FROM pet_achievements WHERE user_id = ?')
      .all(userId)
      .map((r) => r.achievement_id)
  );

  const newlyUnlocked = [];
  const econGuild = guildId || pet.last_guild_id || 'global';

  for (const ach of PET_ACHIEVEMENTS) {
    if (existing.has(ach.id)) continue;
    if (ach.check(pet, ownedCount, ctx)) {
      db.prepare(
        'INSERT OR IGNORE INTO pet_achievements (user_id, achievement_id) VALUES (?, ?)'
      ).run(userId, ach.id);
      if (ach.coins > 0) {
        economyRepo.addWallet(econGuild, userId, ach.coins);
      }
      newlyUnlocked.push(ach);
    }
  }

  return newlyUnlocked;
}

function formatUnlockedBanner(unlockedList) {
  if (!unlockedList || unlockedList.length === 0) return '';
  return unlockedList
    .map((a) => `🏅 **Nova Conquista:** ${a.emoji} **${a.name}** (*+${a.coins} moedas*)!`)
    .join('\n');
}

function formatDailyLine(daily) {
  if (!daily) return '';
  if (daily.rewarded) return '📋 **Diário:** ✨ Concluído hoje! (`3/3`)';
  return `📋 **Diário (\`${daily.doneCount}/3\`):** 🍲${daily.fed ? '✅' : '⬜'} 🎪${daily.played ? '✅' : '⬜'} 🧭${daily.explored ? '✅' : '⬜'}`;
}

module.exports = {
  PET_ACHIEVEMENTS,
  DAILY_REWARD_COINS,
  getDailyTasks,
  markDailyTask,
  getUnlockedAchievements,
  checkAndUnlockAchievements,
  formatUnlockedBanner,
  formatDailyLine,
};
