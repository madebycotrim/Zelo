const SNIPE_TTL_MS = 10 * 60 * 1000; // 10 minutos em memória (não persiste em disco - LGPD)
const snipeMap = new Map();

function saveDeletedMessage(channelId, entry) {
  if (!channelId || !entry) return;
  snipeMap.set(channelId, {
    ...entry,
    deletedAt: Date.now(),
  });
  if (snipeMap.size > 300) {
    const oldestKey = snipeMap.keys().next().value;
    snipeMap.delete(oldestKey);
  }
}

function getLastDeletedMessage(channelId) {
  const entry = snipeMap.get(channelId);
  if (!entry) return null;
  if (Date.now() - entry.deletedAt > SNIPE_TTL_MS) {
    snipeMap.delete(channelId);
    return null;
  }
  return entry;
}

module.exports = {
  saveDeletedMessage,
  getLastDeletedMessage,
};
