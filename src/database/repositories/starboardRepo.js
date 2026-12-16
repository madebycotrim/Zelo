const db = require('../db');

function getPost(sourceMessageId) {
  return db
    .prepare('SELECT * FROM starboard_posts WHERE source_message_id = ?')
    .get(sourceMessageId);
}

function savePost(guildId, sourceMessageId, starboardMessageId) {
  db.prepare(
    `INSERT OR REPLACE INTO starboard_posts (guild_id, source_message_id, starboard_message_id)
     VALUES (?, ?, ?)`
  ).run(guildId, sourceMessageId, starboardMessageId);
}

module.exports = {
  getPost,
  savePost,
};
