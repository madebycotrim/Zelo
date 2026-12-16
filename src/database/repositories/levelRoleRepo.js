const db = require('../db');

function setLevelRole(guildId, level, roleId) {
  db.prepare(
    `INSERT INTO level_roles (guild_id, level, role_id)
     VALUES (?, ?, ?)
     ON CONFLICT (guild_id, level)
     DO UPDATE SET role_id = excluded.role_id`
  ).run(guildId, level, roleId);
}

function removeLevelRole(guildId, level) {
  const res = db
    .prepare('DELETE FROM level_roles WHERE guild_id = ? AND level = ?')
    .run(guildId, level);
  return res.changes > 0;
}

function getLevelRoles(guildId) {
  return db
    .prepare('SELECT * FROM level_roles WHERE guild_id = ? ORDER BY level ASC')
    .all(guildId);
}

function getRolesUpToLevel(guildId, level) {
  return db
    .prepare(
      'SELECT * FROM level_roles WHERE guild_id = ? AND level <= ? ORDER BY level ASC'
    )
    .all(guildId, level);
}

module.exports = {
  setLevelRole,
  removeLevelRole,
  getLevelRoles,
  getRolesUpToLevel,
};
