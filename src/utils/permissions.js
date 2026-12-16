const { PermissionFlagsBits } = require('discord.js');

/**
 * Verifica se o membro pertence à Staff (Administrador, Gerenciar Servidor, Moderar Membros ou Cargo Staff configurado).
 * @param {import('discord.js').GuildMember} member
 * @param {object} settings
 */
function isStaff(member, settings) {
  if (!member) return false;

  if (
    member.permissions.has(PermissionFlagsBits.Administrator) ||
    member.permissions.has(PermissionFlagsBits.ManageGuild) ||
    member.permissions.has(PermissionFlagsBits.ModerateMembers)
  ) {
    return true;
  }

  if (settings?.staff_role_id && member.roles.cache.has(settings.staff_role_id)) {
    return true;
  }

  return false;
}

/**
 * Verifica se o membro é administrador (ignorado pelo AutoMod).
 * @param {import('discord.js').GuildMember} member
 */
function isAdmin(member) {
  if (!member) return false;
  return member.permissions.has(PermissionFlagsBits.Administrator);
}

module.exports = {
  isStaff,
  isAdmin,
};
