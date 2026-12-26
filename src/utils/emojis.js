/**
 * Carregador automático de Emojis de Aplicativo do Discord (Application Emojis).
 * Se os emojis oficiais do Zelo (zelo_feliz, zelo_escudo, zelo_moeda, zelo_festa,
 * zelo_suporte, zelo_gamer) estiverem enviados no Discord Developer Portal,
 * eles passam a ser usados automaticamente nos embeds, botões, menus e reações.
 * Caso contrário, usa fallback Unicode limpo sem gerar erros.
 */

const fs = require('node:fs');
const path = require('node:path');

const FALLBACKS = {
  feliz: '💙',
  escudo: '🛡️',
  moeda: '🪙',
  festa: '🎉',
  suporte: '🎫',
  gamer: '🎮',
  alerta: '🚨',
  fantasma: '👻',
  coroa: '👑',
  martelo: '🔨',
  telescopio: '🔭',
  enquete: '📣',
};

const NAME_MAP = {
  feliz: 'zelo_feliz',
  escudo: 'zelo_escudo',
  moeda: 'zelo_moeda',
  festa: 'zelo_festa',
  suporte: 'zelo_suporte',
  gamer: 'zelo_gamer',
  alerta: 'zelo_alerta',
  fantasma: 'zelo_fantasma',
  coroa: 'zelo_coroa',
  martelo: 'zelo_martelo',
  telescopio: 'zelo_telescopio',
  enquete: 'zelo_enquete',
};

// Map<key, { id: string, name: string, animated: boolean }>
const loaded = new Map();

/**
 * Busca todos os Application Emojis do bot ao ficar online.
 * @param {import('discord.js').Client} client
 */
async function syncAppEmojis(client) {
  try {
    if (!client?.application?.emojis?.fetch) return;
    const emojis = await client.application.emojis.fetch();
    loaded.clear();

    const totalExpected = Object.keys(NAME_MAP).length;
    const emojiDir = path.join(process.cwd(), 'assets', 'emojis');

    for (const [key, expectedName] of Object.entries(NAME_MAP)) {
      let found = emojis.find(
        (em) => em.name && em.name.toLowerCase() === expectedName
      );

      // Envia automaticamente para os Application Emojis do Discord se o PNG existir localmente
      if (!found && client.application.emojis.create) {
        const localFile = path.join(emojiDir, `${expectedName}.png`);
        if (fs.existsSync(localFile)) {
          found = await client.application.emojis
            .create({ attachment: localFile, name: expectedName })
            .catch(() => null);
        }
      }

      if (found) {
        loaded.set(key, {
          id: found.id,
          name: found.name,
          animated: Boolean(found.animated),
        });
      }
    }

    if (loaded.size > 0) {
      console.log(
        `[ZELO EMOJIS] ✨ ${loaded.size}/${totalExpected} emoji(s) exclusivos do Zelo carregados do Discord!`
      );
    }
  } catch (error) {
    console.warn('[ZELO EMOJIS] Usando emojis padrão (fallback):', error.message);
  }
}

/**
 * Retorna string formatada para usar em textos e embeds (`<:nome:id>` ou Unicode).
 * @param {'feliz' | 'escudo' | 'moeda' | 'festa' | 'suporte' | 'gamer'} key
 */
function emoji(key) {
  const custom = loaded.get(key);
  if (custom) {
    return custom.animated
      ? `<a:${custom.name}:${custom.id}>`
      : `<:${custom.name}:${custom.id}>`;
  }
  return FALLBACKS[key] || '✨';
}

/**
 * Retorna identificador aceito por `message.react(...)` (`id` ou Unicode).
 * @param {'feliz' | 'escudo' | 'moeda' | 'festa' | 'suporte' | 'gamer'} key
 */
function reactEmoji(key) {
  const custom = loaded.get(key);
  if (custom) return custom.id;
  return FALLBACKS[key] || '✨';
}

/**
 * Retorna objeto ou string aceito por `.setEmoji(...)` em botões e menus.
 * @param {'feliz' | 'escudo' | 'moeda' | 'festa' | 'suporte' | 'gamer'} key
 */
function componentEmoji(key) {
  const custom = loaded.get(key);
  if (custom) {
    return { id: custom.id, name: custom.name, animated: custom.animated };
  }
  return FALLBACKS[key] || '✨';
}

/**
 * Verifica se o emoji de uma reação corresponde a um emoji oficial do Zelo.
 * @param {import('discord.js').ReactionEmoji | import('discord.js').GuildEmoji} reactionEmoji
 * @param {'feliz' | 'escudo' | 'moeda' | 'festa' | 'suporte' | 'gamer'} key
 */
function matchesZeloEmoji(reactionEmoji, key) {
  if (!reactionEmoji) return false;
  const expectedName = NAME_MAP[key];
  if (reactionEmoji.name && reactionEmoji.name.toLowerCase() === expectedName) {
    return true;
  }
  return reactionEmoji.name === FALLBACKS[key];
}

module.exports = {
  syncAppEmojis,
  emoji,
  reactEmoji,
  componentEmoji,
  matchesZeloEmoji,
};
