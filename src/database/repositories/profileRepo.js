const db = require('../db');

function getProfile(guildId, userId) {
  db.prepare(
    'INSERT OR IGNORE INTO user_profiles (guild_id, user_id) VALUES (?, ?)'
  ).run(guildId, userId);

  return db
    .prepare('SELECT * FROM user_profiles WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
}

function setBio(guildId, userId, bio) {
  getProfile(guildId, userId);
  db.prepare(
    'UPDATE user_profiles SET bio = ? WHERE guild_id = ? AND user_id = ?'
  ).run(bio, guildId, userId);
  return getProfile(guildId, userId);
}

function giveRep(guildId, fromUserId, toUserId, nowMs = Date.now()) {
  const COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 horas
  const giver = getProfile(guildId, fromUserId);

  if (giver.last_rep_at > 0 && nowMs - giver.last_rep_at < COOLDOWN_MS) {
    return {
      ok: false,
      remainingMs: COOLDOWN_MS - (nowMs - giver.last_rep_at),
    };
  }

  getProfile(guildId, toUserId);

  db.prepare(
    'UPDATE user_profiles SET last_rep_at = ? WHERE guild_id = ? AND user_id = ?'
  ).run(nowMs, guildId, fromUserId);

  db.prepare(
    'UPDATE user_profiles SET reputation = reputation + 1 WHERE guild_id = ? AND user_id = ?'
  ).run(guildId, toUserId);

  return {
    ok: true,
    targetProfile: getProfile(guildId, toUserId),
  };
}

module.exports = {
  getProfile,
  setBio,
  giveRep,
};
