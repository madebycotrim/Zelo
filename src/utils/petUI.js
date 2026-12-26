const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  AttachmentBuilder,
} = require('discord.js');
const { criarCartao, formatarMoedas } = require('./ui');
const { emoji } = require('./emojis');
const {
  PET_COLORS,
  PET_GENDERS,
  PET_PERSONALITIES,
  PET_CLASSES,
  PET_MATERIALS,
  PET_FORGE_RECIPES,
  PET_SHOP,
  getAtmosphereBonus,
} = require('./petCatalog');
const {
  PLAY_MINIGAMES,
  EXPEDITION_DESTINATIONS,
  rollCosmicRiddle,
  evaluatePlayConditions,
  evaluateExpeditionConditions,
} = require('./petEngine');
const {
  getDailyTasks,
  formatDailyLine,
  getUnlockedAchievements,
} = require('./petProgression');
const { renderPetGif, getWorldAtmosphere } = require('./petRenderer');
const petRepo = require('../database/repositories/petRepo');
const economyRepo = require('../database/repositories/economyRepo');
const { editPetWebhookMessage } = require('./petWebhook');

const adoptDrafts = new Map();
const liveSyncTimers = new Map();
const MAX_LIVE_SYNC = 25;

function stopLiveSync(userId) {
  const entry = liveSyncTimers.get(userId);
  if (entry) {
    clearInterval(entry.timer);
    liveSyncTimers.delete(userId);
  }
}

/**
 * Atualização ao vivo leve e segura para escala (a cada 45s, limite de 25 sessões ativas).
 */
function startLiveSync(message, client, ownerUser, ownerId, isDM = false) {
  stopLiveSync(ownerId);
  if (!message || typeof message.edit !== 'function') return;

  // Garante limite de sessões concorrentes para não estourar rate-limit do Discord
  if (liveSyncTimers.size >= MAX_LIVE_SYNC) {
    const oldestKey = liveSyncTimers.keys().next().value;
    if (oldestKey) stopLiveSync(oldestKey);
  }

  const initial = petRepo.getPet(ownerId);
  if (!initial) return;

  const sigOf = (p) =>
    `${p.hunger}|${p.energy}|${p.happiness}|${p.hygiene}|${p.is_sleeping}|${p.mood}|${p.level}|${p.xp}`;

  let lastSig = sigOf(initial);
  let lastSleeping = Boolean(initial.is_sleeping);
  let lastMood = initial.mood;
  const expiresAt = Date.now() + 12 * 60_000;
  const channelId = message.channelId;
  const messageId = message.id;
  const isWebhookMsg = Boolean(message.webhookId);

  const editTarget = async (data) => {
    try {
      if (isWebhookMsg) {
        return await editPetWebhookMessage(client, channelId, messageId, data);
      }
      const ch = client.channels.cache.get(channelId) || (await client.channels.fetch(channelId).catch(() => null));
      if (ch && ch.isTextBased()) {
        const msg = await ch.messages.fetch(messageId).catch(() => null);
        if (msg) {
          await msg.edit(data);
          return true;
        }
      }
      await message.edit(data);
      return true;
    } catch {
      return false;
    }
  };

  const timer = setInterval(async () => {
    if (Date.now() > expiresAt) {
      stopLiveSync(ownerId);
      return;
    }

    try {
      const pet = petRepo.getPet(ownerId);
      if (!pet) {
        stopLiveSync(ownerId);
        return;
      }

      const nextSig = sigOf(pet);
      if (nextSig === lastSig) return;

      const wokeUp = lastSleeping && !pet.is_sleeping;
      const visualChanged = wokeUp || lastMood !== pet.mood;
      lastSig = nextSig;
      lastSleeping = Boolean(pet.is_sleeping);
      lastMood = pet.mood;

      const notice = wokeUp
        ? `☀️ **${pet.name}** atingiu **100% de energia** e acordou sozinho cheio de disposição!`
        : pet.is_sleeping
        ? `💤 **${pet.name}** está descansando... Energia subindo ao vivo (**${pet.energy}%**) ⚡`
        : null;

      const payload = buildPetPayload(client, ownerUser, pet, {
        viewerId: ownerId,
        action: pet.is_sleeping ? 'sleep' : 'idle',
        notice,
        isDM,
      });

      const ok = visualChanged
        ? await editTarget(payload)
        : await editTarget({
            embeds: payload.embeds,
            components: payload.components,
          });

      if (!ok) stopLiveSync(ownerId);
    } catch {
      stopLiveSync(ownerId);
    }
  }, 45_000);

  liveSyncTimers.set(ownerId, { timer });
}

function getDraft(userId) {
  if (!adoptDrafts.has(userId)) {
    adoptDrafts.set(userId, {
      gender: 'neutro',
      color: 'azul',
      personality: 'guardiao',
    });
  }
  return adoptDrafts.get(userId);
}

function resolveEconomyGuildId(guildId, pet) {
  return guildId || pet?.last_guild_id || 'global';
}

function getSmartBubble(pet) {
  if (pet.is_sleeping) {
    const rate = pet.personality === 'dorminhoco' ? '+60%/h' : '+45%/h';
    return `💤 *"Zzz... ${pet.name} está descansando na Cabine Estelar (recuperando ${rate} ⚡ e protegendo a fome!)."*`;
  }
  if (pet.hunger <= 30) return `🍲 *"A barriguinha de ${pet.name} está roncando! Que tal passar na Cozinha Estelar?"*`;
  if (pet.energy <= 25) return `🕯️ *"${pet.name} está bocejando... clique em 🌙 Dormir para descansar na Cabine Estelar!"*`;
  if (pet.hygiene <= 30) return `🫧 *"${pet.name} se sujou explorando! Um banho na 🫧 Fonte Estelar deixa 100% limpo na hora."*`;
  if (pet.happiness <= 35) return `🥺 *"${pet.name} quer jogar um minijogo na 🎪 Cúpula ou ganhar um 💙 Carinho!"*`;
  if (pet.stage.key === 'ovo') {
    const falta = Math.max(0, pet.next_level_xp - pet.xp);
    return `🥚 *"O Ovo Estelar está vibrando no ninho! Faltam **${falta} XP** para a grande eclosão — use 🔥 Aquecer ou 🎵 Cantar!"*`;
  }
  if (pet.level >= 10 && (!pet.guardian_class || pet.guardian_class === 'none')) {
    return `🧭 *"${pet.name} alcançou o estágio **🛡️ Guardião**! Clique em **🧭 Escolher Classe** abaixo para definir sua especialização!"*`;
  }

  // 65% de chance de mostrar fala exclusiva da personalidade (sem repetir o rodapé de clima!)
  const pers = PET_PERSONALITIES[pet.personality];
  if (pers?.voiceLines?.length && Math.random() < 0.65) {
    const line = pers.voiceLines[Math.floor(Math.random() * pers.voiceLines.length)];
    return `${pers.emoji} *"${line}"*`;
  }

  const atmo = getWorldAtmosphere();
  if (atmo.weather === 'meteoros') return `☄️ *"OLHA O CÉU!! Tá caindo Chuva de Meteoros no Observatório — tudo liberado com super bônus!"*`;
  if (atmo.weather === 'tempestade') return `⛈️ *"Uau, que trovão lá fora! Ainda bem que estamos seguros na Cabine."*`;
  if (atmo.weather === 'chuva') return `🌧️ *"O barulhinho de chuva na cúpula dá uma paz... o que vamos aprontar agora?"*`;
  if (atmo.period === 'tarde') return `🌇 *"Olha a cor do céu pela janela! O fim de tarde no Observatório é mágico."*`;
  if (atmo.period === 'noite') return `🌙 *"As estrelas estão piscando lá fora... boa noite no Observatório!"*`;
  if (atmo.period === 'manha') return `🌅 *"Bom dia! Já acordei cheio de vontade de explorar com você!"*`;
  return `☀️ *"Dia lindo no Observatório! ${pet.name} está animado para brincar e explorar!"*`;
}

function colorToInt(hex) {
  return parseInt(String(hex || '#3b82f6').replace('#', ''), 16);
}

function buildAdoptPayload(client, ownerUser) {
  const userId = typeof ownerUser === 'string' ? ownerUser : ownerUser.id;
  const userName = typeof ownerUser === 'string' ? 'Você' : ownerUser.username;
  const userAvatar =
    typeof ownerUser === 'string'
      ? client.user.displayAvatarURL({ size: 128 })
      : ownerUser.displayAvatarURL({ size: 128 });

  const draft = getDraft(userId);
  const c = PET_COLORS[draft.color] || PET_COLORS.azul;
  const p = PET_PERSONALITIES[draft.personality] || PET_PERSONALITIES.guardiao;

  const previewPet = {
    name: 'Seu Zelinho',
    gender: draft.gender,
    color: draft.color,
    level: 2,
    stage: { key: 'filhote', title: '🐣 Filhote', scale: 0.94 },
    mood: 'feliz',
    is_sleeping: 0,
    equipped_hat: 'none',
    equipped_outfit: 'lenco',
    equipped_eyewear: 'none',
    equipped_bg: 'quarto',
  };

  const gifBuf = renderPetGif(previewPet, 'idle', { isPreview: true });
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-preview.gif' });
  const accentColor = colorToInt(c.body);

  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `🔭 Novo Ovo Estelar no Observatório · ${userName}`,
      iconURL: userAvatar,
    })
    .setImage('attachment://zelinho-preview.gif');

  const infoEmbed = criarCartao(client, {
    cor: 'principal',
    rodapeExtra: `Observatório do Zelo · Monstrinho pessoal de ${userName}`,
  })
    .setColor(accentColor)
    .setDescription(
      `${emoji('festa')} Escolha a **cor** e a **personalidade** abaixo (ou sorteie!) e dê um nome para começar.`
    )
    .addFields(
      { name: 'Pelagem', value: `${c.emoji} **${c.label}**`, inline: true },
      { name: 'Personalidade', value: `${p.emoji} **${p.label}**\n*${p.bonus}*`, inline: true }
    );

  const colorSelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:draft_color:${userId}`)
      .setPlaceholder('Escolha a pelagem...')
      .addOptions(
        Object.entries(PET_COLORS)
          .filter(([, info]) => info.starter)
          .map(([key, info]) => ({
            label: info.label,
            value: key,
            emoji: info.emoji,
            default: draft.color === key,
          }))
      )
  );

  const persSelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:draft_pers:${userId}`)
      .setPlaceholder('Escolha a personalidade...')
      .addOptions(
        Object.entries(PET_PERSONALITIES).map(([key, info]) => ({
          label: info.label,
          value: key,
          emoji: info.emoji,
          description: info.bonus.slice(0, 100),
          default: draft.personality === key,
        }))
      )
  );

  const confirmRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:open_adopt_modal:${userId}`)
      .setLabel('Dar Nome e Adotar!')
      .setEmoji('🥚')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`pet_act:randomize_draft:${userId}`)
      .setLabel('Sortear Visual')
      .setEmoji('🎲')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [stageEmbed, infoEmbed],
    components: [colorSelect, persSelect, confirmRow],
    files: [file],
    attachments: [],
  };
}

function formatRoomDialogue(text) {
  const lines = String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return '';
  const first = lines[0].startsWith('>') ? lines[0] : `> ${lines[0]}`;
  if (lines.length === 1) return first;
  const rest = lines.slice(1).map((l) => (l.startsWith('>') ? l : `> ${l}`));
  return [first, ...rest].join('\n');
}

/**
 * Tela Principal Ultra-Limpa & Intuitiva (2 embeds harmoniosos + no máximo 2 fileiras de botões!).
 */
function buildPetPayload(client, ownerUser, pet, options = {}) {
  const {
    viewerId = ownerUser.id,
    action = 'idle',
    notice = null,
    isDM = false,
    foodId = null,
  } = options;

  const isOwner = viewerId === ownerUser.id;
  const isEgg = pet.stage.key === 'ovo';
  const canDuel = pet.level >= 5;
  const needsClass = isOwner && pet.level >= 10 && (!pet.guardian_class || pet.guardian_class === 'none');
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const atmo = getWorldAtmosphere();
  const atmoBonus = getAtmosphereBonus(atmo);

  const gifBuf = renderPetGif(pet, action, { foodId, showHudDock: true });
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho.gif' });
  const accentColor = pet.is_sleeping ? 0x6366f1 : colorToInt(c.body);

  const headerParts = [`${pet.stage.title}`, `Nv. ${pet.level}`];
  if (pet.bond) headerParts.push(`${pet.bond.emoji} ${pet.bond.title}`);
  if ((pet.care_streak || 0) >= 2) headerParts.push(`🔥 ${pet.care_streak}d`);
  if (pet.guardianClass) headerParts.push(`${pet.guardianClass.emoji} ${pet.guardianClass.label}`);

  // Embed 1: Palco Visual + HUD Pixel-Art integrado (barras coloridas de Fome/Energia/Humor/Higiene + XP!)
  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({ name: headerParts.join('  ·  ') })
    .setImage('attachment://zelinho.gif');

  // Embed 2: Card ultra-limpo — fala/reação no topo + 2 colunas (Desejo | Progresso)
  const bubbleText = notice || pet.absenceNote || getSmartBubble(pet);
  const isWarningNotice = typeof notice === 'string' && /^(🥺|🥶|⚠️|🥱|❌|😤|😖)/.test(notice);

  const roomEmbed = new EmbedBuilder()
    .setColor(notice ? (isWarningNotice ? 0xf59e0b : 0x22c55e) : accentColor)
    .setDescription(formatRoomDialogue(bubbleText))
    .setFooter({ text: atmoBonus.label });

  const fields = [];
  if (!isEgg && isOwner && pet.wish) {
    fields.push({
      name: '💭 Desejo',
      value: `${pet.wish.emoji} ${pet.wish.label}\n*Prêmio: +60 moedas*`,
      inline: true,
    });
  }

  const xpMissing = Math.max(0, (pet.next_level_xp || 100) - (pet.xp || 0));
  fields.push({
    name: isEgg ? '🥚 Eclosão' : '✨ Progresso',
    value: `**${pet.xp}** / ${pet.next_level_xp} XP\n${isEgg ? '*Aquecer ou cantar*' : `*Faltam ${xpMissing} XP p/ Nv. ${pet.level + 1}*`}`,
    inline: true,
  });

  if (fields.length) roomEmbed.addFields(fields);

  const components = [];

  if (isOwner) {
    if (isEgg) {
      components.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`pet_act:warm:${ownerUser.id}`)
            .setLabel('Aquecer')
            .setEmoji('🔥')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId(`pet_act:sing:${ownerUser.id}`)
            .setLabel('Cantar')
            .setEmoji('🎵')
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`pet_act:pet:${ownerUser.id}`)
            .setLabel('Carinho')
            .setEmoji('💙')
            .setStyle(ButtonStyle.Secondary)
        )
      );
    } else if (pet.is_sleeping) {
      components.push(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`pet_act:dream_open:${ownerUser.id}`)
            .setLabel('Sonhar')
            .setEmoji('✨')
            .setStyle(ButtonStyle.Success),
          new ButtonBuilder()
            .setCustomId(`pet_act:sleep:${ownerUser.id}`)
            .setLabel('Acordar')
            .setEmoji('☀️')
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId(`pet_act:pet:${ownerUser.id}`)
            .setLabel('Carinho')
            .setEmoji('💙')
            .setStyle(ButtonStyle.Secondary)
        )
      );
    } else {
      // Fileira 1: Cuidados contextuais + Carinho + Brincar (só aparece o que faz sentido!)
      const hasPlayEnergy = pet.energy >= 6;
      const careRowButtons = [];

      if (pet.hunger < 85) {
        const urgent = pet.hunger <= 30;
        careRowButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:feed_menu:${ownerUser.id}`)
            .setLabel(urgent ? 'Comer (!)' : 'Comer')
            .setEmoji('🍲')
            .setStyle(urgent ? ButtonStyle.Danger : ButtonStyle.Secondary)
        );
      }

      if (pet.hygiene <= 65) {
        const urgent = pet.hygiene <= 30;
        careRowButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:bath:${ownerUser.id}`)
            .setLabel(urgent ? 'Fonte (!)' : 'Fonte')
            .setEmoji('🫧')
            .setStyle(urgent ? ButtonStyle.Danger : ButtonStyle.Secondary)
        );
      }

      if (pet.energy < 75) {
        const urgent = pet.energy <= 25;
        careRowButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:sleep:${ownerUser.id}`)
            .setLabel(urgent ? 'Dormir (!)' : 'Dormir')
            .setEmoji('🌙')
            .setStyle(urgent ? ButtonStyle.Danger : ButtonStyle.Secondary)
        );
      }

      careRowButtons.push(
        new ButtonBuilder()
          .setCustomId(`pet_act:pet:${ownerUser.id}`)
          .setLabel('Carinho')
          .setEmoji('💙')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`pet_act:play:${ownerUser.id}`)
          .setLabel('Brincar')
          .setEmoji('🎪')
          .setStyle(hasPlayEnergy && pet.energy > 25 ? ButtonStyle.Primary : ButtonStyle.Secondary)
          .setDisabled(!hasPlayEnergy)
      );

      // Fileira 2: Lugares divertidos do Observatório (zero botões chatos!)
      const hasExploreEnergy = pet.energy >= 12;
      const worldRowButtons = [
        new ButtonBuilder()
          .setCustomId(`pet_act:explore:${ownerUser.id}`)
          .setLabel('Expedição')
          .setEmoji('🧭')
          .setStyle(hasExploreEnergy && pet.energy > 25 ? ButtonStyle.Success : ButtonStyle.Secondary)
          .setDisabled(!hasExploreEnergy),
        new ButtonBuilder()
          .setCustomId(`pet_act:wardrobe:${ownerUser.id}`)
          .setLabel('Cabine')
          .setEmoji('🧥')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`pet_act:shop:${ownerUser.id}:comida`)
          .setLabel('Bazar & Forja')
          .setEmoji('✨')
          .setStyle(ButtonStyle.Secondary),
      ];

      if (needsClass && worldRowButtons.length < 5) {
        worldRowButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:class_menu:${ownerUser.id}`)
            .setLabel('Classe!')
            .setEmoji('🧭')
            .setStyle(ButtonStyle.Success)
        );
      }

      components.push(
        new ActionRowBuilder().addComponents(careRowButtons.slice(0, 5)),
        new ActionRowBuilder().addComponents(worldRowButtons.slice(0, 5))
      );
    }
  } else {
    const friendship = petRepo.getFriendship(viewerId, ownerUser.id);
    if (friendship && friendship.points > 0) {
      roomEmbed.setFooter({
        text: `Amizade entre vocês: ${friendship.emoji} ${friendship.title} (${friendship.points} pts) • ${atmoBonus.label}`,
      });
    }

    const visitRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`pet_act:visit_pet:${ownerUser.id}`)
        .setLabel(isEgg ? 'Aquecer (+15 🪙)' : 'Carinho (+15 🪙)')
        .setEmoji(isEgg ? '🔥' : '💙')
        .setStyle(ButtonStyle.Success)
    );

    if (!isEgg) {
      visitRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`pet_act:gift_snack:${ownerUser.id}`)
          .setLabel('Lanche (+20 🪙)')
          .setEmoji('🎁')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`pet_act:coop_explore:${ownerUser.id}`)
          .setLabel('Explorar Juntos')
          .setEmoji('🤝')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId(`pet_act:duel:${ownerUser.id}`)
          .setLabel(canDuel ? 'Duelo PvP!' : 'Duelo (Nv.5)')
          .setEmoji('⚔️')
          .setStyle(ButtonStyle.Danger)
          .setDisabled(!canDuel)
      );
    }
    components.push(visitRow);
  }

  return { embeds: [stageEmbed, roomEmbed], components, files: [file], attachments: [] };
}

/**
 * Menu de Brincadeiras (Minijogos Interativos + Clima & Ambiente ao vivo!).
 */
function buildPlayMenuPayload(client, ownerUser, pet, options = {}) {
  const { notice = null, gifAction = 'play_menu' } = options;
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const atmo = getWorldAtmosphere();
  const isRefusal = gifAction === 'refuse_play';
  const accentColor = isRefusal ? 0xf59e0b : colorToInt(c.body);

  const gifBuf = renderPetGif(pet, gifAction);
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-parque.gif' });

  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `${atmo.label}  ·  ${resolveEquippedLabel('bg', pet.equipped_bg)}  ·  ⚡ ${pet.energy}%`,
    })
    .setImage('attachment://zelinho-parque.gif');

  const gameConds = {};
  const lines = Object.values(PLAY_MINIGAMES).map((g) => {
    const cond = evaluatePlayConditions(pet, g.key);
    gameConds[g.key] = cond;
    if (cond.refused) {
      return `${g.emoji} **${g.label}** — *${cond.tag} (recusa agora)*`;
    }
    if (cond.bonusMult > 1) {
      return `${g.emoji} **${g.label}** — **${cond.tag}** *(+${Math.round((cond.bonusMult - 1) * 100)}% XP & moedas)*`;
    }
    return `${g.emoji} **${g.label}** — *+${g.baseEffects.happiness} humor · +${g.baseEffects.xp} XP*`;
  });

  const menuEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setTitle('🎪 Cúpula de Jogos · Escolha um Minijogo')
    .setDescription(
      [
        ...(notice ? [formatRoomDialogue(notice), ''] : []),
        ...lines,
      ].join('\n')
    )
    .setFooter({ text: 'Clima, cenário e roupas equipadas influenciam quais brincadeiras ele aceita!' });

  const playRow = new ActionRowBuilder().addComponents(
    Object.values(PLAY_MINIGAMES).map((g) => {
      const cond = gameConds[g.key];
      const style = cond.refused
        ? ButtonStyle.Secondary
        : cond.bonusMult > 1
        ? ButtonStyle.Success
        : ButtonStyle.Primary;
      return new ButtonBuilder()
        .setCustomId(`pet_act:play_pick:${ownerUser.id}:${g.key}`)
        .setLabel(cond.refused ? `${g.label} (${cond.tag.split(' ')[0]})` : g.label)
        .setEmoji(g.emoji)
        .setStyle(style)
        .setDisabled(!cond.refused && pet.energy < g.minEnergy);
    })
  );

  const backRow = new ActionRowBuilder().addComponents(
    ...(isRefusal
      ? [
          new ButtonBuilder()
            .setCustomId(`pet_act:wardrobe:${ownerUser.id}:visual`)
            .setLabel('Trocar Roupa / Cenário')
            .setEmoji('🧥')
            .setStyle(ButtonStyle.Primary),
        ]
      : []),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [stageEmbed, menuEmbed],
    components: [playRow, backRow],
    files: [file],
    attachments: [],
  };
}

/**
 * Tela de 1 clique do Minijogo escolhido (Futebol, Cartas, 3 Baús ou Charada Cósmica!).
 */
function buildPlayChoicePayload(client, ownerUser, pet, gameKey) {
  const game = PLAY_MINIGAMES[gameKey] || PLAY_MINIGAMES.futebol;
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const atmo = getWorldAtmosphere();
  const riddle = game.key === 'charada' ? rollCosmicRiddle() : null;
  const gifBuf = renderPetGif(pet, game.action);
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-minigame.gif' });

  const embed = new EmbedBuilder()
    .setColor(colorToInt(c.body))
    .setTitle(`${game.emoji} ${game.title}`)
    .setDescription(game.prompt(pet.name, atmo, riddle))
    .setImage('attachment://zelinho-minigame.gif');

  const choices = riddle
    ? riddle.options.map((opt, idx) => ({
        customId: `pet_act:play_resolve:${ownerUser.id}:charada:${riddle.id}:${idx}`,
        label: opt.label,
        emoji: opt.emoji,
      }))
    : game.choices.map((ch) => ({
        customId: `pet_act:play_resolve:${ownerUser.id}:${game.key}:${ch.key}`,
        label: ch.label,
        emoji: ch.emoji,
      }));

  const choiceRow = new ActionRowBuilder().addComponents(
    choices.map((ch, idx) =>
      new ButtonBuilder()
        .setCustomId(ch.customId)
        .setLabel(ch.label)
        .setEmoji(ch.emoji)
        .setStyle(idx === 0 ? ButtonStyle.Success : idx === 1 ? ButtonStyle.Primary : ButtonStyle.Danger)
    )
  );

  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:play:${ownerUser.id}`)
      .setLabel('Trocar Minijogo')
      .setEmoji('↩️')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [choiceRow, backRow], files: [file], attachments: [] };
}

/**
 * Menu de Expedições (com clima/horário ao vivo, recusas realistas e materiais raros!).
 */
function buildExploreMenuPayload(client, ownerUser, pet, guildId, options = {}) {
  const { notice = null, gifAction = 'explore_menu' } = options;
  const econGuildId = resolveEconomyGuildId(guildId, pet);
  const acc = economyRepo.getAccount(econGuildId, ownerUser.id);
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const atmo = getWorldAtmosphere();
  const atmoBonus = getAtmosphereBonus(atmo);
  const isRefusal = gifAction === 'refuse_play';
  const accentColor = isRefusal ? 0xf59e0b : colorToInt(c.body);

  const gifBuf = renderPetGif(pet, gifAction);
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-expedicao.gif' });

  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `${atmo.label}  ·  ⚡ ${pet.energy}%  ·  💰 ${formatarMoedas(acc.wallet)}`,
    })
    .setImage('attachment://zelinho-expedicao.gif');

  const destConds = {};
  const lines = Object.values(EXPEDITION_DESTINATIONS).map((d) => {
    const cond = evaluateExpeditionConditions(pet, d.key);
    destConds[d.key] = cond;
    if (cond.refused) {
      return `${d.emoji} **${d.title}** — *${cond.tag} (recusa agora)*`;
    }
    if (cond.tag) {
      return `${d.emoji} **${d.title}** — **${cond.tag}** · ${d.summary}`;
    }
    return `${d.emoji} **${d.title}** — ${d.summary}`;
  });

  const menuEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setTitle('🗺️ Mapa Estelar · Escolha sua Expedição')
    .setDescription(
      [
        ...(notice ? [formatRoomDialogue(notice), ''] : []),
        ...lines,
      ].join('\n')
    )
    .setFooter({ text: atmoBonus.label });

  const destRow = new ActionRowBuilder().addComponents(
    Object.values(EXPEDITION_DESTINATIONS).map((d) => {
      const cond = destConds[d.key];
      const style = cond.refused
        ? ButtonStyle.Secondary
        : cond.tag
        ? ButtonStyle.Success
        : d.key === 'ilha'
        ? ButtonStyle.Danger
        : ButtonStyle.Primary;
      return new ButtonBuilder()
        .setCustomId(`pet_act:explore_enc:${ownerUser.id}:${d.key}`)
        .setLabel(cond.refused ? `${d.label} (${cond.tag.split(' ')[0]})` : d.label)
        .setEmoji(d.emoji)
        .setStyle(style)
        .setDisabled(!cond.refused && pet.energy < d.minEnergy);
    })
  );

  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:forge:${ownerUser.id}`)
      .setLabel('Oficina & Forja')
      .setEmoji('⚒️')
      .setStyle(ButtonStyle.Secondary),
    ...(isRefusal
      ? [
          new ButtonBuilder()
            .setCustomId(`pet_act:wardrobe:${ownerUser.id}:visual`)
            .setLabel('Equipar Item')
            .setEmoji('🧥')
            .setStyle(ButtonStyle.Primary),
        ]
      : []),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [stageEmbed, menuEmbed],
    components: [destRow, backRow],
    files: [file],
    attachments: [],
  };
}

/**
 * Encontro Interativo de Expedição (escolha com Risco / Seguro / Comida).
 */
function buildExploreEncounterPayload(client, ownerUser, pet, dest, encounter) {
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const gifBuf = renderPetGif(pet, dest.action);
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-encontro.gif' });

  const embed = new EmbedBuilder()
    .setColor(colorToInt(c.body))
    .setTitle(`${dest.emoji} ${dest.title} • ${encounter.title}`)
    .setDescription(
      [
        encounter.prompt,
        '',
        'Escolha a ação do seu monstrinho:',
        ...encounter.choices.map((ch) => {
          const hint =
            ch.style === 'risk'
              ? '*Alta recompensa & chance de material raro (risco de cansaço)*'
              : ch.style === 'safe'
              ? '*Seguro + bônus de XP / Vínculo*'
              : '*Garante comida para a mochila!*';
          return `> ${ch.emoji} **${ch.label}** — ${hint}`;
        }),
      ].join('\n')
    )
    .setImage('attachment://zelinho-encontro.gif');

  const row = new ActionRowBuilder().addComponents(
    encounter.choices.map((ch, idx) =>
      new ButtonBuilder()
        .setCustomId(`pet_act:explore_resolve:${ownerUser.id}:${dest.key}:${encounter.id}:${idx}`)
        .setLabel(ch.label)
        .setEmoji(ch.emoji)
        .setStyle(ch.style === 'risk' ? ButtonStyle.Danger : ch.style === 'safe' ? ButtonStyle.Primary : ButtonStyle.Success)
    )
  );

  return { embeds: [embed], components: [row], files: [file], attachments: [] };
}

/**
 * Oficina / Forja Estelar (crafta itens exclusivos com materiais de expedições!).
 */
function buildForgePayload(client, ownerUser, pet, notice = null) {
  const mats = petRepo.getMaterials(ownerUser.id);
  const ownedIds = new Set(petRepo.getInventory(ownerUser.id).map((r) => r.item_id));
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const gifBuf = renderPetGif(pet, 'forge');
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-forja.gif' });

  const matStrip = Object.values(PET_MATERIALS)
    .map((m) => `${m.emoji} **${m.name}:** \`${mats[m.id] || 0}\``)
    .join('  •  ');

  const recipes = Object.values(PET_FORGE_RECIPES);
  const recipeLines = recipes.map((r) => {
    const ownedTag = r.category !== 'comida' && ownedIds.has(r.id) ? ' ✅ *Já forjado*' : '';
    const cost = Object.entries(r.ingredients)
      .map(([id, qty]) => {
        const have = mats[id] || 0;
        const m = PET_MATERIALS[id];
        return `${m?.emoji || ''}\`${have}/${qty}\``;
      })
      .join(' + ');
    return `${r.emoji} **${r.name}**${ownedTag}\n> ${cost} — *${r.desc}*`;
  });

  const embed = new EmbedBuilder()
    .setColor(0xf59e0b)
    .setTitle('⚒️ Oficina & Forja Estelar')
    .setDescription(
      [
        ...(notice ? [notice, ''] : []),
        `🎒 **Seus Materiais:** ${matStrip}`,
        '',
        ...recipeLines,
      ].join('\n')
    )
    .setFooter({ text: 'Materiais raros são encontrados nas 🧭 Expedições Estelares!' })
    .setImage('attachment://zelinho-forja.gif');

  const selectRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:forge:${ownerUser.id}`)
      .setPlaceholder('Escolha um item exclusivo para forjar...')
      .addOptions(
        recipes.map((r) => ({
          label: `${r.name}${r.category !== 'comida' && ownedIds.has(r.id) ? ' (Já possui)' : ''}`,
          value: r.id,
          emoji: r.emoji,
          description: r.desc.slice(0, 100),
        }))
      )
  );

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:comida`)
      .setLabel('Ir ao Bazar')
      .setEmoji('✨')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`pet_act:explore:${ownerUser.id}`)
      .setLabel('Buscar Materiais')
      .setEmoji('🧭')
      .setStyle(ButtonStyle.Success)
      .setDisabled(pet.energy < 12),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [selectRow, navRow], files: [file], attachments: [] };
}

/**
 * Tela Interativa ✨ Sonhar (enquanto dorme: 2 escolhas que acordam com +45% energia & prêmios!).
 */
function buildDreamPayload(client, ownerUser, pet, dream) {
  const gifBuf = renderPetGif(pet, 'sleep_pet');
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-sonho.gif' });

  const embed = new EmbedBuilder()
    .setColor(0x6366f1)
    .setTitle(`✨ Sonho Estelar · ${dream.title}`)
    .setDescription(dream.prompt(pet.name))
    .setFooter({ text: 'Escolha o rumo do sonho para acordar na hora com +45% de energia e tesouros!' })
    .setImage('attachment://zelinho-sonho.gif');

  const choiceRow = new ActionRowBuilder().addComponents(
    dream.choices.map((ch, idx) =>
      new ButtonBuilder()
        .setCustomId(`pet_act:dream_pick:${ownerUser.id}:${dream.id}:${idx}`)
        .setLabel(ch.label)
        .setEmoji(ch.emoji)
        .setStyle(idx === 0 ? ButtonStyle.Success : ButtonStyle.Primary)
    )
  );

  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [choiceRow, backRow], files: [file], attachments: [] };
}

/**
 * Tela de Especialização / Classe de Guardião (Nv. 10+).
 */
function buildClassSelectPayload(client, ownerUser, pet) {
  const current = pet.guardianClass;
  const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Você pode trocar sua classe quando quiser!' })
    .setTitle(`🧭 Especialização de Guardião • ${pet.name}`)
    .setDescription(
      [
        current
          ? `Classe atual: ${current.emoji} **${current.label}** (*${current.desc}*)`
          : `**${pet.name}** atingiu o **Nível 10+**! Escolha o caminho permanente do seu Guardião:`,
        '',
        ...Object.values(PET_CLASSES).map((cl) => `> ${cl.emoji} **${cl.label}** — ${cl.desc}`),
      ].join('\n')
    );

  const row = new ActionRowBuilder().addComponents(
    Object.values(PET_CLASSES).map((cl) =>
      new ButtonBuilder()
        .setCustomId(`pet_act:class_pick:${ownerUser.id}:${cl.key}`)
        .setLabel(cl.label)
        .setEmoji(cl.emoji)
        .setStyle(pet.guardian_class === cl.key ? ButtonStyle.Success : ButtonStyle.Primary)
    )
  );

  return { embeds: [embed], components: [row] };
}

function buildFeedPayload(client, ownerUser, pet, options = {}) {
  const { notice = null, action = 'kitchen_wait', foodId = null } = options;
  const inv = petRepo.getInventory(ownerUser.id);
  const foods = inv
    .map((r) => ({ item: PET_SHOP[r.item_id], qty: r.quantity }))
    .filter((x) => x.item && x.item.category === 'comida');

  const optionsList = [];
  if (pet.hunger < 50 || foods.length === 0) {
    optionsList.push({
      label: 'Cookie Estelar (Emergência até 50%)',
      value: 'free_snack',
      emoji: '🍪',
      description: 'Grátis quando a fome está abaixo de 50% (+14 Fome · +6 XP)',
    });
  }
  for (const { item, qty } of foods) {
    optionsList.push({
      label: `${item.servingName || item.name} (x${qty})`,
      value: item.id,
      emoji: item.emoji,
      description: item.desc.slice(0, 100),
    });
  }

  const gifBuf = renderPetGif(pet, action, { foodId });
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-cozinha.gif' });
  const totalFoodQty = foods.reduce((sum, f) => sum + f.qty, 0);

  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setAuthor({
      name: `🍖 Fome ${pet.hunger}%  ·  ⚡ Energia ${pet.energy}%  ·  🎒 ${totalFoodQty} comida(s)`,
    })
    .setDescription(
      notice ||
        (foods.length
          ? `🍽️ **${pet.name}** sentou à mesa esperando! Escolha no menu abaixo o que servir.`
          : `🍽️ Sua mochila está sem comidas! Use o **🍪 Cookie de emergência** (até 50%) ou passe na **✨ Quitanda do Bazar**.`)
    )
    .setImage('attachment://zelinho-cozinha.gif');

  const row1 = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:eat:${ownerUser.id}`)
      .setPlaceholder('Escolha o que servir no prato...')
      .addOptions(optionsList.slice(0, 25))
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:comida`)
      .setLabel('Ir ao Bazar')
      .setEmoji('✨')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
  );

  return { embeds: [embed], components: [row1, row2], files: [file], attachments: [] };
}

function resolveEquippedLabel(slot, visual) {
  if (!visual || visual === 'none') return 'Nenhum';
  if (slot === 'color') {
    const c = PET_COLORS[visual];
    return c ? `${c.emoji} ${c.label}` : visual;
  }
  if (slot === 'bg' && visual === 'quarto') return '🔭 Cabine Estelar';
  const match = Object.values(PET_SHOP).find((it) => it.slot === slot && it.visual === visual);
  return match ? `${match.emoji} ${match.name}` : visual;
}

function buildWardrobePayload(client, ownerUser, pet, tab = 'visual') {
  const owned = petRepo.getOwnedCosmetics(ownerUser.id);
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const accentColor = colorToInt(c.body);

  const sceneAction = tab === 'quarto' ? 'idle' : 'wardrobe';
  const gifBuf = renderPetGif(pet, sceneAction);
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-closet.gif' });

  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `🧥 ${owned.length} no baú  •  ⭐ Nv.${pet.level}  •  ${pet.stage.title}`,
    })
    .setImage('attachment://zelinho-closet.gif');

  const infoEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setTitle(tab === 'quarto' ? '🔭 Personalizar Cabine & Bioma' : '🪞 Guarda-Roupa da Cabine')
    .setDescription(
      [
        `🎨 **Pelagem:** ${resolveEquippedLabel('color', pet.color)}  ·  👑 **Chapéu:** ${resolveEquippedLabel('hat', pet.equipped_hat)}`,
        `🧥 **Traje:** ${resolveEquippedLabel('outfit', pet.equipped_outfit)}  ·  🥽 **Óculos:** ${resolveEquippedLabel('eyewear', pet.equipped_eyewear)}`,
        `🗺️ **Bioma:** ${resolveEquippedLabel('bg', pet.equipped_bg)}  ·  🪵 **Móvel:** ${resolveEquippedLabel('decor', pet.equipped_decor)}  ·  🧸 **Companheiro:** ${resolveEquippedLabel('toy', pet.equipped_toy)}`,
        ...(pet.biome ? ['', `> ${pet.biome.emoji} **Passiva do Bioma:** *${pet.biome.passive}*`] : []),
        ...(pet.combo ? [`> ${pet.combo.emoji} **Combo Ativo (${pet.combo.name}):** *${pet.combo.bonus}* ✨`] : []),
      ].join('\n')
    );

  const options = [];
  if (tab === 'quarto') {
    options.push({
      label: `Cabine Estelar${pet.equipped_bg === 'quarto' ? ' ✅' : ''}`,
      value: 'bg:quarto',
      emoji: '🔭',
      description: 'Cabine aconchegante no Observatório do Zelo',
    });
    if (pet.equipped_decor && pet.equipped_decor !== 'none') {
      options.push({ label: 'Remover Móvel', value: 'decor:none', emoji: '❌', description: 'Tirar móvel atual da Cabine' });
    }
    if (pet.equipped_toy && pet.equipped_toy !== 'none') {
      options.push({ label: 'Remover Companheiro', value: 'toy:none', emoji: '❌', description: 'Tirar companheiro atual da Cabine' });
    }
    for (const item of owned.filter((it) => ['bg', 'decor', 'toy'].includes(it.slot))) {
      const equipped =
        (item.slot === 'bg' && pet.equipped_bg === item.visual) ||
        (item.slot === 'decor' && pet.equipped_decor === item.visual) ||
        (item.slot === 'toy' && pet.equipped_toy === item.visual);
      options.push({
        label: `${item.name}${equipped ? ' ✅' : ''}`,
        value: `${item.slot}:${item.visual}`,
        emoji: item.emoji,
        description: item.desc.slice(0, 100),
      });
    }
  } else {
    if (pet.equipped_hat && pet.equipped_hat !== 'none') {
      options.push({ label: 'Remover Chapéu', value: 'hat:none', emoji: '❌', description: 'Tirar chapéu atual' });
    }
    if (pet.equipped_outfit && pet.equipped_outfit !== 'none') {
      options.push({ label: 'Remover Traje', value: 'outfit:none', emoji: '❌', description: 'Tirar traje atual' });
    }
    if (pet.equipped_eyewear && pet.equipped_eyewear !== 'none') {
      options.push({ label: 'Remover Óculos', value: 'eyewear:none', emoji: '❌', description: 'Tirar óculos atual' });
    }
    for (const item of owned.filter((it) => ['hat', 'outfit', 'eyewear', 'color'].includes(it.slot))) {
      const equipped =
        (item.slot === 'hat' && pet.equipped_hat === item.visual) ||
        (item.slot === 'outfit' && pet.equipped_outfit === item.visual) ||
        (item.slot === 'eyewear' && pet.equipped_eyewear === item.visual) ||
        (item.slot === 'color' && pet.color === item.visual);
      options.push({
        label: `${item.name}${equipped ? ' ✅' : ''}`,
        value: `${item.slot}:${item.visual}`,
        emoji: item.emoji,
        description: item.desc.slice(0, 100),
      });
    }
    for (const [key, col] of Object.entries(PET_COLORS).filter(([, v]) => v.starter)) {
      options.push({
        label: `Pelagem: ${col.label}${pet.color === key ? ' ✅' : ''}`,
        value: `color:${key}`,
        emoji: col.emoji,
        description: 'Pelagem gratuita da Cabine',
      });
    }
  }

  const row1 = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:equip:${ownerUser.id}:${tab}`)
      .setPlaceholder(
        tab === 'quarto'
          ? 'Escolha cenário, móvel ou companheiro...'
          : 'Experimente roupas, chapéus, óculos ou cores...'
      )
      .addOptions(options.slice(0, 25))
  );

  const hasAnyCosmetic =
    (pet.equipped_hat && pet.equipped_hat !== 'none') ||
    (pet.equipped_outfit && pet.equipped_outfit !== 'none') ||
    (pet.equipped_eyewear && pet.equipped_eyewear !== 'none');

  const tabRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:wardrobe:${ownerUser.id}:visual`)
      .setLabel('Trajes & Pelagem')
      .setEmoji('🧥')
      .setStyle(tab === 'visual' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:wardrobe:${ownerUser.id}:quarto`)
      .setLabel('Cabine & Cenários')
      .setEmoji('🔭')
      .setStyle(tab === 'quarto' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:open_rename_modal:${ownerUser.id}`)
      .setLabel('Renomear')
      .setEmoji('🪶')
      .setStyle(ButtonStyle.Secondary)
  );

  if (tab === 'visual' && hasAnyCosmetic) {
    tabRow.addComponents(
      new ButtonBuilder()
        .setCustomId(`pet_act:wardrobe_clear:${ownerUser.id}:visual`)
        .setLabel('Tirar Tudo')
        .setEmoji('🧹')
        .setStyle(ButtonStyle.Danger)
    );
  }

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:${tab === 'quarto' ? 'quarto' : 'roupa'}`)
      .setLabel('Ir ao Bazar')
      .setEmoji('✨')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [stageEmbed, infoEmbed],
    components: [row1, tabRow, navRow],
    files: [file],
    attachments: [],
  };
}

function buildShopPayload(client, ownerUser, pet, guildId, category = 'comida') {
  const econGuildId = resolveEconomyGuildId(guildId, pet);
  const acc = economyRepo.getAccount(econGuildId, ownerUser.id);
  const inv = petRepo.getInventory(ownerUser.id);
  const ownedIds = new Set(inv.map((r) => r.item_id));

  const sectionMeta = {
    comida: { label: 'Cozinha & Quitanda Estelar', emoji: '🍎', action: 'market_comida', cats: ['comida'], color: 0xf59e0b },
    roupa: { label: 'Ateliê, Óculos & Pelagens', emoji: '👑', action: 'market_roupa', cats: ['chapeu', 'roupa', 'oculos', 'cor'], color: 0xa855f7 },
    quarto: { label: 'Móveis & Companheiros', emoji: '🪵', action: 'market_quarto', cats: ['decor', 'brinquedo'], color: 0x22c55e },
    cenario: { label: 'Planetário & Biomas', emoji: '🗺️', action: 'market_cenario', cats: ['cenario'], color: 0x38bdf8 },
  };
  const sec = sectionMeta[category] || sectionMeta.comida;
  const items = Object.values(PET_SHOP).filter((it) => !it.craftOnly && sec.cats.includes(it.category));

  const totalFoodQty = inv
    .filter((r) => PET_SHOP[r.item_id]?.category === 'comida')
    .reduce((sum, r) => sum + r.quantity, 0);
  const ownedInSec = items.filter((it) => ownedIds.has(it.id)).length;
  const headerInfo =
    category === 'comida'
      ? `💰 ${formatarMoedas(acc.wallet)}  •  🍖 Fome ${pet.hunger}%  •  🎒 ${totalFoodQty} na mochila`
      : `💰 ${formatarMoedas(acc.wallet)}  •  ✅ ${ownedInSec}/${items.length} da seção  •  ⭐ Nv.${pet.level}`;

  const gifBuf = renderPetGif(pet, sec.action);
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-mercado.gif' });

  const stageEmbed = new EmbedBuilder()
    .setColor(sec.color)
    .setAuthor({ name: headerInfo })
    .setImage('attachment://zelinho-mercado.gif');

  const fmtItem = (it) => {
    const ownedTag = it.category !== 'comida' && ownedIds.has(it.id) ? ' ✅' : '';
    return `${it.emoji} **${it.name}** — \`${it.price.toLocaleString('pt-BR')}\`${ownedTag}`;
  };

  const shelfEmbed = new EmbedBuilder()
    .setColor(sec.color)
    .setTitle(`⛺ ${sec.label}`)
    .setDescription(items.map(fmtItem).join('\n') || 'Nenhum item nesta seção.');

  const buySelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:buy:${ownerUser.id}:${category}`)
      .setPlaceholder(`Comprar item em ${sec.label}...`)
      .addOptions(
        items.slice(0, 25).map((it) => ({
          label: `${it.name} — ${it.price} moedas`,
          value: it.id,
          emoji: it.emoji,
          description: it.desc.slice(0, 100),
        }))
      )
  );

  const tabRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:comida`)
      .setLabel('Cozinha')
      .setEmoji('🍎')
      .setStyle(category === 'comida' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:roupa`)
      .setLabel('Ateliê')
      .setEmoji('👑')
      .setStyle(category === 'roupa' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:quarto`)
      .setLabel('Móveis')
      .setEmoji('🪵')
      .setStyle(category === 'quarto' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:cenario`)
      .setLabel('Biomas')
      .setEmoji('🗺️')
      .setStyle(category === 'cenario' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  // Volta instantaneamente à Cabine ou alterna direto para a Oficina/Forja!
  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:forge:${ownerUser.id}`)
      .setLabel('Oficina & Forja')
      .setEmoji('⚒️')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar')
      .setEmoji('⬅️')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [stageEmbed, shelfEmbed],
    components: [buySelect, tabRow, backRow],
    files: [file],
    attachments: [],
  };
}

/**
 * Ficha/Perfil completo do Monstrinho (exibido em `/monstro perfil`, `/pet profile` e `!monstro perfil`).
 */
function buildPetProfilePayload(client, ownerUser, pet, isSelf = true) {
  const ownerId = ownerUser.id;
  const g = PET_GENDERS[pet.gender] || PET_GENDERS.macho;
  const p = PET_PERSONALITIES[pet.personality] || PET_PERSONALITIES.guardiao;
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const daily = getDailyTasks(ownerId);
  const achievements = getUnlockedAchievements(ownerId);
  const unlockedList = achievements.filter((a) => a.unlocked);
  const mats = petRepo.getMaterials(ownerId);
  const friends = petRepo.getPetFriends(ownerId, 4);
  const webUrl = `${(process.env.WEB_URL || 'http://localhost:3000').replace(/\/$/, '')}/cabine`;

  const matText = Object.values(PET_MATERIALS)
    .map((m) => `${m.emoji} ${m.name}: **${mats[m.id] || 0}**`)
    .join('  ·  ');
  const friendsText = friends.length
    ? friends.map((f) => `${f.emoji} **${f.petName}** · *${f.title}* (${f.points} pts)`).join('\n')
    : 'Visite um amigo com `/monstro abrir usuario:@amigo` para criar laços!';

  const gifBuf = renderPetGif(pet, pet.is_sleeping ? 'sleep' : 'idle', { showHudDock: true });
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-perfil.gif' });

  const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: `Dono: ${ownerUser.username} · Observatório do Zelo` })
    .setColor(colorToInt(c.body))
    .setTitle(`🔭 Perfil Estelar · ${pet.name}`)
    .setThumbnail(ownerUser.displayAvatarURL({ size: 128 }))
    .setImage('attachment://zelinho-perfil.gif')
    .addFields(
      { name: 'Estágio', value: `${pet.stage.title} (**Nv. ${pet.level}**)\n*${pet.stage.passive}*`, inline: true },
      { name: 'Vínculo & Sequência', value: `${pet.bond.emoji} **${pet.bond.title}** (${pet.bond.xp} ❤️)\n🔥 Sequência: **${pet.care_streak}d**`, inline: true },
      {
        name: 'Identidade & Classe',
        value: `${g.emoji} ${g.label} · ${c.emoji} ${c.label} · ${p.emoji} **${p.label}**\n🧭 ${pet.guardianClass ? `**${pet.guardianClass.emoji} ${pet.guardianClass.label}** (*${pet.guardianClass.shortBonus}*)` : pet.level >= 10 ? '*Classe disponível! Escolha no botão abaixo*' : '*Classe libera no Nv. 10*'}`,
        inline: false,
      },
      {
        name: 'Histórico & Progresso',
        value: `✨ **${pet.xp}/${pet.next_level_xp} XP**  ·  💙 **${pet.total_care}** cuidados  ·  🏆 **${pet.wins}** duelos\n${formatDailyLine(daily)}`,
        inline: false,
      },
      { name: '⚒️ Materiais da Forja', value: matText, inline: false },
      { name: '🤝 Amigos do Monstrinho', value: friendsText, inline: false },
      {
        name: `🏅 Conquistas (${unlockedList.length}/${achievements.length})`,
        value: unlockedList.length ? unlockedList.map((a) => `${a.emoji} **${a.name}**`).join(' · ') : 'Nenhuma ainda!',
        inline: false,
      },
      {
        name: '🧥 Trajes, Bioma & Combo',
        value: [
          `👑 ${resolveEquippedLabel('hat', pet.equipped_hat)} · 🧥 ${resolveEquippedLabel('outfit', pet.equipped_outfit)} · 🥽 ${resolveEquippedLabel('eyewear', pet.equipped_eyewear)}`,
          `🗺️ ${resolveEquippedLabel('bg', pet.equipped_bg)} (*${pet.biome?.passive || 'Abrigo'}*)`,
          ...(pet.combo ? [`✨ **Combo Ativo:** ${pet.combo.emoji} **${pet.combo.name}** (*${pet.combo.bonus}*)`] : []),
        ].join('\n'),
        inline: false,
      }
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel('Abrir na Cabine Web').setEmoji('🌐').setStyle(ButtonStyle.Link).setURL(webUrl)
  );
  if (isSelf && pet.level >= 10) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`pet_act:class_menu:${ownerId}`)
        .setLabel(pet.guardianClass ? 'Trocar Classe' : 'Escolher Classe!')
        .setEmoji('🧭')
        .setStyle(ButtonStyle.Success)
    );
  }

  return { embeds: [embed], components: [row], files: [file], attachments: [] };
}

function buildPetHelpPayload(client, userId) {
  const embed = criarCartao(client, {
    cor: 'principal',
    rodapeExtra: 'Observatório do Zelo · Use /monstro abrir ou /cabine na web',
  })
    .setTitle('🔭 Guia Completo do Monstrinho (`/monstro`)')
    .setDescription(
      'Choque seu Ovo Estelar, jogue 4 minijogos rápidos (Futebol, Cartas, 3 Baús e Charada), entre nos Sonhos ao dormir, enfrente encontros em expedições, forje itens exclusivos e duele em PvP!'
    )
    .addFields(
      {
        name: '🎮 Subcomandos do Monstrinho',
        value: [
          '• `/monstro abrir` — Abre seu monstrinho (ou visite com `usuario:@amigo`)',
          '• `/monstro perfil` — Veja ficha completa, conquistas, amigos e classe',
          '• `/monstro ranking` — Top 10 global  ·  `/monstro ajuda` — Este guia',
        ].join('\n'),
        inline: false,
      },
      {
        name: '✨ Evolução, Vínculo & Classes',
        value:
          '`Nv.1` 🥚 Ovo → `Nv.2` 🐣 Filhote → `Nv.5` ⭐ Jovem (Duelos) → `Nv.10` 🛡️ Guardião (**Escolha de Classe!**) → `Nv.18` 👑 Lendário\nCuide todo dia para aumentar **❤️ Vínculo** e **🔥 Sequência de Dias**!',
        inline: false,
      },
      {
        name: '🌦️ Biomas, Combos & Chuva de Meteoros',
        value:
          'Cada um dos **12 Biomas** tem passiva própria, combinar **Cenário + Traje** ativa **Combos (+15%)** e o **clima real** libera bônus e recusas divertidas!',
        inline: false,
      }
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:rank:${userId}`)
      .setLabel('Ver Ranking')
      .setEmoji('🏆')
      .setStyle(ButtonStyle.Primary)
  );

  return { embeds: [embed], components: [row] };
}

module.exports = {
  getDraft,
  adoptDrafts,
  startLiveSync,
  stopLiveSync,
  resolveEquippedLabel,
  buildAdoptPayload,
  buildPetPayload,
  buildPetProfilePayload,
  buildPetHelpPayload,
  buildPlayMenuPayload,
  buildPlayChoicePayload,
  buildExploreMenuPayload,
  buildExploreEncounterPayload,
  buildForgePayload,
  buildDreamPayload,
  buildClassSelectPayload,
  buildFeedPayload,
  buildWardrobePayload,
  buildShopPayload,
};
