// Cache leve em memória para identificar por qual convite cada membro entrou
const inviteCache = new Map(); // guildId -> Map<code, { uses: number, inviterTag: string, inviterId: string }>

async function syncGuildInvites(guild) {
  try {
    const invites = await guild.invites.fetch();
    const map = new Map();
    for (const [, inv] of invites) {
      map.set(inv.code, {
        uses: inv.uses || 0,
        inviterTag: inv.inviter ? inv.inviter.tag : 'Desconhecido',
        inviterId: inv.inviter ? inv.inviter.id : null,
      });
    }
    inviteCache.set(guild.id, map);
  } catch {
    // Sem permissão ManageGuild para ler convites — ignora silenciosamente
  }
}

async function initInviteTracker(client) {
  for (const [, guild] of client.guilds.cache) {
    await syncGuildInvites(guild);
  }
}

async function detectUsedInvite(guild) {
  const previous = inviteCache.get(guild.id);
  await syncGuildInvites(guild);
  const current = inviteCache.get(guild.id);
  if (!previous || !current) return null;

  for (const [code, info] of current.entries()) {
    const prevUses = previous.get(code)?.uses || 0;
    if (info.uses > prevUses) {
      return { code, ...info };
    }
  }
  return null;
}

module.exports = {
  initInviteTracker,
  syncGuildInvites,
  detectUsedInvite,
};
