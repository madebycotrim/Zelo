const { AttachmentBuilder, PermissionFlagsBits } = require('discord.js');
const { renderPetAvatarPng } = require('./petRenderer');

// Cache de webhooks por canal pai (parentChannelId -> Webhook)
const webhookCache = new Map();

function sanitizeWebhookName(name) {
  let clean = String(name || 'Monstrinho')
    .replace(/discord/gi, 'Zelinho')
    .replace(/clyde/gi, 'Zelinho')
    .trim();
  if (clean.length < 2) clean = `${clean} Pet`;
  return clean.slice(0, 80);
}

/**
 * Busca ou cria um webhook pertencente ao próprio Zelo no canal (ou canal pai, se for Thread).
 * Retorna { webhook, threadId } ou null se não houver permissão / for DM.
 */
async function getOrCreatePetWebhook(channel, client) {
  if (!channel || !channel.guild) return null;

  const isThread = typeof channel.isThread === 'function' && channel.isThread();
  const target = isThread ? channel.parent : channel;
  const threadId = isThread ? channel.id : undefined;

  if (!target || typeof target.fetchWebhooks !== 'function') return null;

  const perms = target.permissionsFor(client.user);
  if (!perms?.has(PermissionFlagsBits.ManageWebhooks)) return null;

  const cached = webhookCache.get(target.id);
  if (cached && cached.token) {
    return { webhook: cached, threadId };
  }

  try {
    const hooks = await target.fetchWebhooks();
    let hook =
      hooks.find((h) => h.owner?.id === client.user.id && h.name === 'Zelo Monstrinho' && h.token) ||
      hooks.find((h) => h.owner?.id === client.user.id && h.token);

    if (!hook) {
      hook = await target.createWebhook({
        name: 'Zelo Monstrinho',
        reason: 'Exibir o monstrinho do usuário com nome e foto de perfil próprios',
      });
    }

    webhookCache.set(target.id, hook);
    return { webhook: hook, threadId };
  } catch {
    return null;
  }
}

/**
 * Envia o painel do monstrinho com o NOME e a FOTO PIXEL-ART do próprio monstro via Webhook.
 * Requer que `interaction` já esteja deferida como Ephemeral para hospedar temporariamente o PNG no CDN.
 * Retorna a Message enviada ou null se não for possível usar webhook (fallback para Zelo).
 */
async function sendPetAsWebhook({ channel, client, pet, payload, interaction }) {
  const ctx = await getOrCreatePetWebhook(channel, client);
  if (!ctx) return null;

  const { webhook, threadId } = ctx;
  let avatarURL;

  try {
    const iconBuf = renderPetAvatarPng(pet, pet.is_sleeping ? 'sleep' : 'idle');
    if (interaction) {
      const ephMsg = await interaction.editReply({
        content: `✨ Chamando **${pet.name}**...`,
        files: [new AttachmentBuilder(iconBuf, { name: 'pet-avatar.png' })],
      });
      avatarURL = ephMsg?.attachments?.first()?.url;
    }

    const sentMsg = await webhook.send({
      ...payload,
      username: sanitizeWebhookName(pet.name),
      avatarURL,
      threadId,
    });

    if (interaction) {
      await interaction.deleteReply().catch(() => {});
    }

    return sentMsg;
  } catch (err) {
    // Se o webhook em cache foi deletado manualmente no servidor, limpa o cache
    if (err?.code === 10015) {
      const parentId = typeof channel.isThread === 'function' && channel.isThread() ? channel.parentId : channel.id;
      webhookCache.delete(parentId);
    }
    return null;
  }
}

/**
 * Edita uma mensagem previamente enviada pelo webhook do monstrinho (usado pelo live-sync).
 */
async function editPetWebhookMessage(client, channelId, messageId, data) {
  try {
    const channel =
      client.channels.cache.get(channelId) || (await client.channels.fetch(channelId).catch(() => null));
    if (!channel) return false;

    const ctx = await getOrCreatePetWebhook(channel, client);
    if (!ctx) return false;

    await ctx.webhook.editMessage(messageId, { ...data, threadId: ctx.threadId });
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  getOrCreatePetWebhook,
  sendPetAsWebhook,
  editPetWebhookMessage,
};
