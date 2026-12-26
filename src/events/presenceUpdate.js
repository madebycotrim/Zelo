const { Events } = require('discord.js');
const db = require('../database/db');

const VALID_STATUSES = new Set(['online', 'idle', 'dnd', 'offline', 'invisible']);

module.exports = {
  name: Events.PresenceUpdate,

  async execute(_oldPresence, newPresence) {
    if (!newPresence || !newPresence.userId) return;
    if (newPresence.user?.bot) return;

    const raw = String(newPresence.status || 'offline').toLowerCase();
    const status = raw === 'invisible' ? 'offline' : VALID_STATUSES.has(raw) ? raw : 'offline';

    db.prepare(
      `INSERT INTO user_presences (user_id, status, updated_at)
       VALUES (?, ?, unixepoch())
       ON CONFLICT(user_id) DO UPDATE SET status = excluded.status, updated_at = unixepoch()`
    ).run(newPresence.userId, status);
  },
};
