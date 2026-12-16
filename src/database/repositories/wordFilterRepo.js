const db = require('../db');

function addWord(guildId, word) {
  const normalized = word.trim().toLowerCase();
  if (!normalized) return false;
  const res = db
    .prepare('INSERT OR IGNORE INTO banned_words (guild_id, word) VALUES (?, ?)')
    .run(guildId, normalized);
  return res.changes > 0;
}

function removeWord(guildId, word) {
  const normalized = word.trim().toLowerCase();
  const res = db
    .prepare('DELETE FROM banned_words WHERE guild_id = ? AND word = ?')
    .run(guildId, normalized);
  return res.changes > 0;
}

function getWords(guildId) {
  return db
    .prepare('SELECT word FROM banned_words WHERE guild_id = ? ORDER BY word ASC')
    .all(guildId)
    .map((r) => r.word);
}

module.exports = {
  addWord,
  removeWord,
  getWords,
};
