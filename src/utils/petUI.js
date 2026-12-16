const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  AttachmentBuilder,
} = require('discord.js');
const { criarCartao, barraProgresso, formatarMoedas } = require('./ui');
const { emoji } = require('./emojis');
const {
  PET_COLORS,
  PET_GENDERS,
  PET_PERSONALITIES,
  PET_SHOP,
} = require('./petCatalog');
const { renderPetGif, renderPetAvatarPng, getWorldAtmosphere } = require('./petRenderer');
const petRepo = require('../database/repositories/petRepo');
const economyRepo = require('../database/repositories/economyRepo');
const { editPetWebhookMessage } = require('./petWebhook');

// Rascunhos em memória durante o assistente de adoção (userId -> { gender, color, personality })
const adoptDrafts = new Map();
// Timers de retorno automático ao quarto após atividade (userId -> Timeout)
const activityTimers = new Map();
// Atualização ao vivo periódica (30s) do painel do monstrinho (userId -> { timer, lastSig })
const liveSyncTimers = new Map();

function stopLiveSync(userId) {
  const entry = liveSyncTimers.get(userId);
  if (entry) {
    clearInterval(entry.timer);
    liveSyncTimers.delete(userId);
  }
}

/**
 * Mantém o painel do monstrinho atualizado em tempo real a cada 10s (por até 14 min),
 * mostrando energia subindo ao vivo (+2%/10s) enquanto dorme e acordando sozinho em 100%!
 */
function startLiveSync(message, client, ownerUser, ownerId, isDM = false) {
  stopLiveSync(ownerId);
  if (!message || typeof message.edit !== 'function') return;

  const initial = petRepo.getPet(ownerId);
  if (!initial) return;

  const sigOf = (p) =>
    `${p.hunger}|${p.energy}|${p.happiness}|${p.hygiene}|${p.is_sleeping}|${p.is_hibernating || 0}|${p.mood}|${p.level}|${p.xp}`;

  let lastSig = sigOf(initial);
  let lastSleeping = Boolean(initial.is_sleeping);
  let lastHibernating = Boolean(initial.is_hibernating);
  let lastMood = initial.mood;
  const expiresAt = Date.now() + 20 * 60_000;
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
    if (activityTimers.has(ownerId)) return; // Não interrompe cena de atividade

    try {
      const pet = petRepo.getPet(ownerId);
      if (!pet) {
        stopLiveSync(ownerId);
        return;
      }

      const nextSig = sigOf(pet);
      if (nextSig === lastSig) return;

      const wokeUp = lastSleeping && !pet.is_sleeping;
      const enteredHibernation = !lastHibernating && Boolean(pet.is_hibernating);
      const visualChanged = wokeUp || enteredHibernation || lastMood !== pet.mood;
      lastSig = nextSig;
      lastSleeping = Boolean(pet.is_sleeping);
      lastHibernating = Boolean(pet.is_hibernating);
      lastMood = pet.mood;

      const notice = enteredHibernation
        ? `🐻❄️ **${pet.name}** atingiu níveis críticos e entrou em **Hibernação** na toca para sobreviver!`
        : wokeUp
        ? `☀️ **${pet.name}** atingiu **100% de energia** e acordou sozinho cheio de disposição!`
        : pet.is_sleeping
        ? `💤 **${pet.name}** está descansando... Energia subindo ao vivo (**${pet.energy}%**) ⚡`
        : null;

      const payload = buildPetPayload(client, ownerUser, pet, {
        viewerId: ownerId,
        action: pet.is_hibernating ? 'hibernate' : pet.is_sleeping ? 'sleep' : 'idle',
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
  }, 10_000);

  liveSyncTimers.set(ownerId, { timer });
}

function cancelActivityTimer(userId) {
  const prev = activityTimers.get(userId);
  if (prev) {
    clearTimeout(prev);
    activityTimers.delete(userId);
  }
}

/**
 * Cena cinematográfica limpa durante uma atividade (Banho, Comer, Brincar, Explorar, Carinho).
 * Remove excesso de textos, barras e botões; após alguns segundos volta automaticamente ao quarto.
 */
function buildActivityScenePayload(client, pet, { action, caption, foodId = null }) {
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const gifBuf = renderPetGif(pet, action, { foodId });
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho.gif' });

  const sceneEmbed = new EmbedBuilder()
    .setColor(colorToInt(c.body))
    .setDescription(caption)
    .setImage('attachment://zelinho.gif');

  return {
    embeds: [sceneEmbed],
    components: [],
    files: [file],
    attachments: [],
  };
}

/**
 * Agenda o retorno ao menu da Cozinha após comer (quando a fome ainda está < 100%).
 */
function scheduleReturnToKitchen(interaction, client, ownerUser, ownerId, notice, delayMs = 2800) {
  cancelActivityTimer(ownerId);
  const timer = setTimeout(async () => {
    activityTimers.delete(ownerId);
    try {
      const freshPet = petRepo.getPet(ownerId);
      if (!freshPet) return;
      const kitchenPayload = buildFeedPayload(client, ownerUser, freshPet, { notice });
      await interaction.editReply(kitchenPayload);
    } catch {
      // Mensagem pode ter sido deletada ou expirada
    }
  }, delayMs);
  activityTimers.set(ownerId, timer);
}

/**
 * Agenda o retorno automático do monstrinho ao quarto personalizado após a animação da atividade.
 */
function scheduleReturnToRoom(interaction, client, ownerUser, ownerId, notice, isDM, delayMs = 4500) {
  cancelActivityTimer(ownerId);
  const timer = setTimeout(async () => {
    activityTimers.delete(ownerId);
    try {
      const freshPet = petRepo.getPet(ownerId);
      if (!freshPet) return;
      const roomPayload = buildPetPayload(client, ownerUser, freshPet, {
        viewerId: ownerId,
        action: freshPet.is_sleeping ? 'sleep' : 'idle',
        notice,
        isDM,
      });
      const updatedMsg = await interaction.editReply(roomPayload);
      startLiveSync(updatedMsg, client, ownerUser, ownerId, isDM);
    } catch {
      // Mensagem pode ter sido deletada ou expirada
    }
  }, delayMs);
  activityTimers.set(ownerId, timer);
}

function getDraft(userId) {
  if (!adoptDrafts.has(userId)) {
    adoptDrafts.set(userId, {
      gender: 'macho',
      color: 'azul',
      personality: 'guardiao',
    });
  }
  return adoptDrafts.get(userId);
}

function getMoodText(mood) {
  const map = {
    feliz: '😄 Radiante',
    dormindo: '😴 Dormindo',
    fome: '🍽️ Com Fome',
    sono: '🥱 Com Sono',
    sujo: '🫧 Precisando de Banho',
    triste: '🥺 Querendo Atenção',
  };
  return map[mood] || '😄 Bem';
}

function resolveEconomyGuildId(guildId, pet) {
  return guildId || pet?.last_guild_id || 'global';
}

function statDot(val) {
  if (val >= 70) return '🟢';
  if (val >= 35) return '🟡';
  return '🔴';
}

function getSmartBubble(pet) {
  if (pet.is_hibernating) {
    return `🐻❄️ *"Zzz... ${pet.name} entrou em hibernação na toca para sobreviver até você voltar! Acorde-o com carinho."*`;
  }
  if (pet.is_sleeping) return `💤 *"Zzz... ${pet.name} está sonhando com petiscos dourados."*`;
  if (pet.hunger <= 30) return `🍲 *"A barriguinha de ${pet.name} está roncando! Que tal ir ao fogão a lenha?"*`;
  if (pet.energy <= 25) return `🕯️ *"${pet.name} está bocejando... clique em 🌙 Dormir para descansar no chalé!"*`;
  if (pet.hygiene <= 30) return `🫧 *"${pet.name} se sujou brincando na vila! Um mergulho nas ♨️ Termas resolve na hora."*`;
  if (pet.happiness <= 35) return `🥺 *"${pet.name} quer passear na 🎪 Praça ou ganhar um 💙 Carinho!"*`;
  if (pet.stage.key === 'ovo') return `🥚 *"O ovo está se mexendo no ninho! Cuide dele até o Nível 2 para chocar na Vila!"*`;

  const atmo = getWorldAtmosphere();
  if (atmo.weather === 'tempestade') return `⛈️ *"Tempestade na Vila do Zelo! ${pet.name} está bem seguro dentro do chalé."*`;
  if (atmo.weather === 'chuva') return `🌧️ *"Chovendo lá fora na Vila... ${pet.name} adorou ficar quentinho em casa!"*`;
  if (atmo.weather === 'nublado') return `⛅ *"Dia nublado na Vila do Zelo — perfeito para um lanche ou passeio na praça!"*`;
  if (atmo.period === 'tarde') return `🌇 *"Que pôr do sol lindo sobre a Vila do Zelo! ${pet.name} está curtindo o fim de tarde."*`;
  if (atmo.period === 'noite') return `🌙 *"Boa noite na Vila do Zelo! ${pet.name} está observando as luzinhas das casas pela janela."*`;
  if (atmo.period === 'manha') return `🌅 *"Bom dia, Vila do Zelo! ${pet.name} acordou animado com o nascer do sol!"*`;
  return `☀️ *"Dia lindo na Vila do Zelo! ${pet.name} está cheio de energia!"*`;
}

function colorToInt(hex) {
  return parseInt(String(hex || '#3b82f6').replace('#', ''), 16);
}

/**
 * Tela de Criação/Adoção do Monstrinho (antes de adotar — 100% por usuário).
 * Layout em 2 embeds alinhados na mesma largura:
 *  - Embed 1: Palco Visual Widescreen (GIF animado)
 *  - Embed 2: Ficha da Escolha Atual
 */
function buildAdoptPayload(client, ownerUser) {
  const userId = typeof ownerUser === 'string' ? ownerUser : ownerUser.id;
  const userName = typeof ownerUser === 'string' ? 'Você' : ownerUser.username;
  const userAvatar =
    typeof ownerUser === 'string'
      ? client.user.displayAvatarURL({ size: 128 })
      : ownerUser.displayAvatarURL({ size: 128 });

  const draft = getDraft(userId);
  const c = PET_COLORS[draft.color] || PET_COLORS.azul;
  const g = PET_GENDERS[draft.gender] || PET_GENDERS.macho;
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

  // Embed 1: Palco Visual Widescreen (mesma largura do Embed 2)
  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `🏡 Novo Morador da Vila do Zelo • ${userName}`,
      iconURL: userAvatar,
    })
    .setImage('attachment://zelinho-preview.gif');

  // Embed 2: Ficha de Personalização
  const infoEmbed = criarCartao(client, {
    cor: 'principal',
    rodapeExtra: `Vila do Zelo • Monstrinho pessoal de ${userName}`,
  })
    .setColor(accentColor)
    .setDescription(
      `${emoji('festa')} Personalize **gênero**, **cor** e **personalidade** abaixo ou clique em **🎲 Sortear Visual**.`
    )
    .addFields(
      { name: 'Gênero', value: `${g.emoji} **${g.label}**\n*${g.desc}*`, inline: true },
      { name: 'Cor', value: `${c.emoji} **${c.label}**`, inline: true },
      { name: 'Personalidade', value: `${p.emoji} **${p.label}**\n*${p.bonus}*`, inline: true }
    );

  const genderSelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:draft_gender:${userId}`)
      .setPlaceholder('Escolha o gênero...')
      .addOptions(
        Object.entries(PET_GENDERS).map(([key, info]) => ({
          label: info.label,
          value: key,
          emoji: info.emoji,
          description: info.desc,
          default: draft.gender === key,
        }))
      )
  );

  const colorSelect = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:draft_color:${userId}`)
      .setPlaceholder('Escolha a cor...')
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
          description: info.bonus,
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
    components: [genderSelect, colorSelect, persSelect, confirmRow],
    files: [file],
    attachments: [],
  };
}

/**
 * Tela Principal Animada do Monstrinho (Dono ou Visitante).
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
  const isHibernating = Boolean(pet.is_hibernating);
  const canDress = !isEgg;
  const canDuel = pet.level >= 5;
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const g = PET_GENDERS[pet.gender] || PET_GENDERS.macho;
  const p = PET_PERSONALITIES[pet.personality] || PET_PERSONALITIES.guardiao;

  const effectiveAction = isHibernating ? 'hibernate' : action;
  const gifBuf = renderPetGif(pet, effectiveAction, { foodId });
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho.gif' });
  const accentColor = isHibernating ? 0x38bdf8 : pet.is_sleeping ? 0x6366f1 : colorToInt(c.body);

  // Embed 1: Palco Visual Widescreen limpo (o nome e foto já aparecem no perfil do monstrinho!)
  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setImage('attachment://zelinho.gif');

  // Embed 2: Status & Nível (somente XP + barras 2x2 limpas)
  const statusEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setDescription(
      [
        `${pet.stage.title}  •  **Nível ${pet.level}** ${barraProgresso(pet.xp, pet.next_level_xp, 8, false)} \`${pet.xp}/${pet.next_level_xp} XP\``,
        ...(isHibernating ? ['🐻❄️ **Em Hibernação** • *Status congelados para proteção*'] : []),
      ].join('\n')
    );

  if (isEgg) {
    statusEmbed.addFields(
      {
        name: '🔥 Calor do Ninho',
        value: barraProgresso(pet.energy, 100, 6),
        inline: true,
      },
      {
        name: '✨ Eclosão',
        value: barraProgresso(pet.xp, pet.next_level_xp, 6),
        inline: true,
      }
    );
  } else {
    const lowTag = (val) => (val <= 30 ? ' ⚠️' : '');
    statusEmbed.addFields(
      {
        name: `🍖 Fome${lowTag(pet.hunger)}`,
        value: barraProgresso(pet.hunger, 100, 6),
        inline: true,
      },
      {
        name: `⚡ Energia${lowTag(pet.energy)}`,
        value: barraProgresso(pet.energy, 100, 6),
        inline: true,
      },
      { name: '\u200b', value: '\u200b', inline: true },
      {
        name: `💖 Humor${lowTag(pet.happiness)}`,
        value: barraProgresso(pet.happiness, 100, 6),
        inline: true,
      },
      {
        name: `🫧 Higiene${lowTag(pet.hygiene)}`,
        value: barraProgresso(pet.hygiene, 100, 6),
        inline: true,
      },
      { name: '\u200b', value: '\u200b', inline: true }
    );
  }

  // Embed 3: Painel de Ações / Fala Viva (ou Diário de Ausência quando o dono volta!)
  const bubbleText = notice || (!isHibernating && pet.absenceNote) || getSmartBubble(pet);
  const actionEmbed = new EmbedBuilder()
    .setColor(notice ? 0x22c55e : accentColor)
    .setDescription(`${bubbleText}`);

  const components = [];

  if (isOwner) {
    if (isEgg) {
      // Botões exclusivos de Ovo
      const eggRow = new ActionRowBuilder().addComponents(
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
          .setStyle(ButtonStyle.Success)
      );

      components.push(eggRow);
    } else if (isHibernating) {
      // Hibernando: mostra apenas Despertar da Hibernação e Ficha!
      const hibRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`pet_act:wake_hibernate:${ownerUser.id}`)
          .setLabel('Despertar da Hibernação')
          .setEmoji('🔥')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId(`pet_act:info:${ownerUser.id}`)
          .setLabel('Pergaminho')
          .setEmoji('📜')
          .setStyle(ButtonStyle.Secondary)
      );

      components.push(hibRow);
    } else if (pet.is_sleeping) {
      // Dormindo: oculta tudo que não faz sentido e mostra só Acordar, Carinho e Pergaminho
      const sleepRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`pet_act:sleep:${ownerUser.id}`)
          .setLabel('Acordar')
          .setEmoji('☀️')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`pet_act:pet:${ownerUser.id}`)
          .setLabel('Carinho')
          .setEmoji('💙')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`pet_act:info:${ownerUser.id}`)
          .setLabel('Pergaminho')
          .setEmoji('📜')
          .setStyle(ButtonStyle.Secondary)
      );

      components.push(sleepRow);
    } else {
      // Acordado: 100% temático da Vila do Zelo (mostra apenas cuidados que fazem sentido!)
      const careButtons = [];

      if (pet.hunger < 100) {
        careButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:feed_menu:${ownerUser.id}`)
            .setLabel('Comer')
            .setEmoji('🍲')
            .setStyle(ButtonStyle.Success)
        );
      }

      if (pet.energy >= 15) {
        careButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:play:${ownerUser.id}`)
            .setLabel('Praça')
            .setEmoji('🎪')
            .setStyle(ButtonStyle.Primary)
        );
      }

      if (pet.hygiene < 100) {
        careButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:bath:${ownerUser.id}`)
            .setLabel('Termas')
            .setEmoji('♨️')
            .setStyle(ButtonStyle.Primary)
        );
      }

      if (pet.energy < 95) {
        careButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:sleep:${ownerUser.id}`)
            .setLabel('Dormir')
            .setEmoji('🌙')
            .setStyle(pet.energy < 25 ? ButtonStyle.Success : ButtonStyle.Secondary)
        );
      }

      careButtons.push(
        new ButtonBuilder()
          .setCustomId(`pet_act:pet:${ownerUser.id}`)
          .setLabel('Carinho')
          .setEmoji('💙')
          .setStyle(ButtonStyle.Secondary)
      );

      const careRow = new ActionRowBuilder().addComponents(careButtons.slice(0, 5));

      const extraButtons = [];
      if (pet.energy >= 20) {
        extraButtons.push(
          new ButtonBuilder()
            .setCustomId(`pet_act:explore:${ownerUser.id}`)
            .setLabel('Expedição')
            .setEmoji('🧭')
            .setStyle(ButtonStyle.Success)
        );
      }

      extraButtons.push(
        new ButtonBuilder()
          .setCustomId(`pet_act:wardrobe:${ownerUser.id}`)
          .setLabel('Baú')
          .setEmoji('🧥')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`pet_act:shop:${ownerUser.id}:comida`)
          .setLabel('Feira')
          .setEmoji('⛺')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`pet_act:info:${ownerUser.id}`)
          .setLabel('Pergaminho')
          .setEmoji('📜')
          .setStyle(ButtonStyle.Secondary)
      );

      const extraRow = new ActionRowBuilder().addComponents(extraButtons);
      components.push(careRow, extraRow);
    }
  } else {
    const visitRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`pet_act:visit_pet:${ownerUser.id}`)
        .setLabel(isEgg ? 'Aquecer Ovo (+15 moedas)' : 'Fazer Carinho (+15 moedas)')
        .setEmoji(isEgg ? '🔥' : '💙')
        .setStyle(ButtonStyle.Success)
    );

    if (!isEgg) {
      visitRow.addComponents(
        new ButtonBuilder()
          .setCustomId(`pet_act:duel:${ownerUser.id}`)
          .setLabel(canDuel ? 'Desafiar Duelo!' : 'Duelo (Nv.5)')
          .setEmoji('⚔️')
          .setStyle(ButtonStyle.Danger)
          .setDisabled(!canDuel)
      );
    }
    components.push(visitRow);
  }

  return { embeds: [stageEmbed, statusEmbed, actionEmbed], components, files: [file], attachments: [] };
}

const PLAY_ACTIVITIES = {
  futebol: {
    key: 'futebol',
    label: 'Futebol',
    title: 'Campinho da Vila',
    emoji: '⚽',
    action: 'play_futebol',
    minEnergy: 12,
    effects: { happiness: 22, energy: -12, hunger: -7, hygiene: -8, xp: 16 },
    coins: 18,
    summary: '`+22 Humor` • `+16 XP` • `+18 moedas`',
    caption: (name) => `⚽ **${name}** está fazendo vários golaços no Campinho da Vila...`,
    notice: (name) => `⚽ **${name}** marcou um golaço no Campinho da Vila! \`+16 XP\` • \`+18 moedas\``,
  },
  game: {
    key: 'game',
    label: 'Taverna',
    title: 'Taverna de Jogos',
    emoji: '🎲',
    action: 'play_game',
    minEnergy: 8,
    effects: { happiness: 20, energy: -8, hunger: -4, hygiene: -1, xp: 14 },
    coins: 24,
    summary: '`+20 Humor` • `+14 XP` • `+24 moedas`',
    caption: (name) => `🎲 **${name}** sentou na Taverna da Vila jogando tabuleiro mágico...`,
    notice: (name) => `🎲 **${name}** venceu a partida na Taverna da Vila! \`+14 XP\` • \`+24 moedas\``,
  },
  pintar: {
    key: 'pintar',
    label: 'Pintar',
    title: 'Ateliê da Vila',
    emoji: '🎨',
    action: 'play_pintar',
    minEnergy: 6,
    effects: { happiness: 16, energy: -6, hunger: -3, hygiene: -4, xp: 22 },
    coins: 12,
    summary: '`+16 Humor` • `+22 XP` • `Pouca energia`',
    caption: (name) => `🎨 **${name}** está pintando uma obra-prima no Ateliê da Vila...`,
    notice: (name) => `🎨 **${name}** terminou um quadro lindo no Ateliê da Vila! \`+22 XP\` • \`+12 moedas\``,
  },
  dancar: {
    key: 'dancar',
    label: 'Dançar',
    title: 'Coreto Musical',
    emoji: '🎵',
    action: 'play_dancar',
    minEnergy: 10,
    effects: { happiness: 28, energy: -10, hunger: -5, hygiene: -5, xp: 16 },
    coins: 15,
    summary: '`+28 Humor` • `+16 XP` • `+15 moedas`',
    caption: (name) => `🎵 **${name}** subiu no Coreto Musical da Vila e está mandando ver...`,
    notice: (name) => `🎵 **${name}** arrasou no Coreto Musical da Vila! \`+16 XP\` • \`+15 moedas\``,
  },
};

/**
 * Menu de Brincadeiras — padronizado em 2 embeds com 4 opções interativas e cenários exclusivos!
 */
function buildPlayMenuPayload(client, ownerUser, pet) {
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const accentColor = colorToInt(c.body);

  const gifBuf = renderPetGif(pet, 'play_menu');
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-parque.gif' });

  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `⚡ Energia ${pet.energy}%  •  💖 Humor ${pet.happiness}%  •  ⭐ Nv.${pet.level}`,
    })
    .setImage('attachment://zelinho-parque.gif');

  const leftCol = [
    `${PLAY_ACTIVITIES.futebol.emoji} **${PLAY_ACTIVITIES.futebol.title}**\n${PLAY_ACTIVITIES.futebol.summary}`,
    `${PLAY_ACTIVITIES.pintar.emoji} **${PLAY_ACTIVITIES.pintar.title}**\n${PLAY_ACTIVITIES.pintar.summary}`,
  ];
  const rightCol = [
    `> ${PLAY_ACTIVITIES.game.emoji} **${PLAY_ACTIVITIES.game.title}**\n> ${PLAY_ACTIVITIES.game.summary}`,
    `> ${PLAY_ACTIVITIES.dancar.emoji} **${PLAY_ACTIVITIES.dancar.title}**\n> ${PLAY_ACTIVITIES.dancar.summary}`,
  ];

  const menuEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setTitle('🎪 Praça da Vila • Escolha uma Brincadeira')
    .addFields(
      { name: '\u200b', value: leftCol.join('\n\n'), inline: true },
      { name: '\u200b', value: rightCol.join('\n\n'), inline: true }
    );

  const playRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:play_go:${ownerUser.id}:futebol`)
      .setLabel('Futebol')
      .setEmoji('⚽')
      .setStyle(ButtonStyle.Success)
      .setDisabled(pet.energy < PLAY_ACTIVITIES.futebol.minEnergy),
    new ButtonBuilder()
      .setCustomId(`pet_act:play_go:${ownerUser.id}:game`)
      .setLabel('Taverna')
      .setEmoji('🎲')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(pet.energy < PLAY_ACTIVITIES.game.minEnergy),
    new ButtonBuilder()
      .setCustomId(`pet_act:play_go:${ownerUser.id}:pintar`)
      .setLabel('Pintar')
      .setEmoji('🎨')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(pet.energy < PLAY_ACTIVITIES.pintar.minEnergy),
    new ButtonBuilder()
      .setCustomId(`pet_act:play_go:${ownerUser.id}:dancar`)
      .setLabel('Dançar')
      .setEmoji('🎵')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(pet.energy < PLAY_ACTIVITIES.dancar.minEnergy)
  );

  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar ao Chalé')
      .setEmoji('🏡')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [stageEmbed, menuEmbed],
    components: [playRow, backRow],
    files: [file],
    attachments: [],
  };
}

const EXPLORE_DESTINATIONS = {
  floresta: {
    key: 'floresta',
    label: 'Bosque',
    title: 'Bosque da Vila',
    emoji: '🌲',
    action: 'explore_floresta',
    minEnergy: 12,
    effects: { energy: -12, hunger: -7, hygiene: -8, happiness: 14, xp: 20 },
    coinRange: [20, 45],
    foodChance: 0.45,
    foodPool: ['food_maca', 'food_pizza'],
    summary: '`-12 Energia` • `20–45 moedas` • `+20 XP` • 🍎 Acha comidas',
    caption: (name) => `🌲 **${name}** entrou no Bosque da Vila seguindo os vagalumes...`,
  },
  caverna: {
    key: 'caverna',
    label: 'Mina',
    title: 'Mina de Cristal',
    emoji: '💎',
    action: 'explore_caverna',
    minEnergy: 18,
    effects: { energy: -18, hunger: -10, hygiene: -10, happiness: 16, xp: 28 },
    coinRange: [45, 85],
    foodChance: 0.25,
    foodPool: ['food_pizza', 'food_pocao'],
    summary: '`-18 Energia` • `45–85 moedas` • `+28 XP` • 💎 Baú de cristais',
    caption: (name) => `💎 **${name}** está explorando a Mina de Cristal nos arredores da Vila...`,
  },
  ilha: {
    key: 'ilha',
    label: 'Enseada',
    title: 'Enseada do Tesouro',
    emoji: '🏝️',
    action: 'explore_ilha',
    minEnergy: 24,
    effects: { energy: -24, hunger: -13, hygiene: -12, happiness: 20, xp: 36 },
    coinRange: [70, 130],
    foodChance: 0.35,
    foodPool: ['food_bolo', 'food_pocao'],
    summary: '`-24 Energia` • `70–130 moedas` • `+36 XP` • 🎂 Itens raros',
    caption: (name) => `🏝️ **${name}** navegou do Porto da Vila até a Enseada do Tesouro...`,
  },
};

/**
 * Menu de Expedições — padronizado em 2 embeds com 3 destinos e cenários exclusivos!
 */
function buildExploreMenuPayload(client, ownerUser, pet, guildId) {
  const econGuildId = resolveEconomyGuildId(guildId, pet);
  const acc = economyRepo.getAccount(econGuildId, ownerUser.id);
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const accentColor = colorToInt(c.body);

  const gifBuf = renderPetGif(pet, 'explore_menu');
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-expedicao.gif' });

  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `⚡ Energia ${pet.energy}%  •  💰 ${formatarMoedas(acc.wallet)}  •  ⭐ Nv.${pet.level}`,
    })
    .setImage('attachment://zelinho-expedicao.gif');

  const menuEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setTitle('🗺️ Porto da Vila • Escolha sua Expedição')
    .addFields(
      {
        name: '\u200b',
        value: [
          `${EXPLORE_DESTINATIONS.floresta.emoji} **${EXPLORE_DESTINATIONS.floresta.title}**\n${EXPLORE_DESTINATIONS.floresta.summary}`,
          `${EXPLORE_DESTINATIONS.ilha.emoji} **${EXPLORE_DESTINATIONS.ilha.title}**\n${EXPLORE_DESTINATIONS.ilha.summary}`,
        ].join('\n\n'),
        inline: true,
      },
      {
        name: '\u200b',
        value: `> ${EXPLORE_DESTINATIONS.caverna.emoji} **${EXPLORE_DESTINATIONS.caverna.title}**\n> ${EXPLORE_DESTINATIONS.caverna.summary}`,
        inline: true,
      }
    );

  const destRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:explore_go:${ownerUser.id}:floresta`)
      .setLabel('Bosque')
      .setEmoji('🌲')
      .setStyle(ButtonStyle.Success)
      .setDisabled(pet.energy < EXPLORE_DESTINATIONS.floresta.minEnergy),
    new ButtonBuilder()
      .setCustomId(`pet_act:explore_go:${ownerUser.id}:caverna`)
      .setLabel('Mina')
      .setEmoji('💎')
      .setStyle(ButtonStyle.Primary)
      .setDisabled(pet.energy < EXPLORE_DESTINATIONS.caverna.minEnergy),
    new ButtonBuilder()
      .setCustomId(`pet_act:explore_go:${ownerUser.id}:ilha`)
      .setLabel('Enseada')
      .setEmoji('🏝️')
      .setStyle(ButtonStyle.Danger)
      .setDisabled(pet.energy < EXPLORE_DESTINATIONS.ilha.minEnergy)
  );

  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar ao Chalé')
      .setEmoji('🏡')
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
 * Menu de Alimentação (comidas da mochila + petisco gratuito).
 */
function buildFeedPayload(client, ownerUser, pet, options = {}) {
  const { notice = null } = options;
  const inv = petRepo.getInventory(ownerUser.id);
  const foods = inv
    .map((r) => ({ item: PET_SHOP[r.item_id], qty: r.quantity }))
    .filter((x) => x.item && x.item.category === 'comida');

  const optionsList = [
    {
      label: 'Petisco Básico (Grátis)',
      value: 'free_snack',
      emoji: '🍪',
      description: '+12 Fome • +4 Felicidade • +5 XP',
    },
    ...foods.map(({ item, qty }) => ({
      label: `${item.name} (x${qty})`,
      value: item.id,
      emoji: item.emoji,
      description: item.desc,
    })),
  ];

  const gifBuf = renderPetGif(pet, 'kitchen_wait');
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-cozinha.gif' });

  const totalFoodQty = foods.reduce((sum, f) => sum + f.qty, 0);

  const embed = new EmbedBuilder()
    .setColor(0x22c55e)
    .setAuthor({
      name: `🍖 Fome ${pet.hunger}%  •  ⚡ Energia ${pet.energy}%  •  🎒 ${totalFoodQty} comida(s)`,
    })
    .setDescription(
      notice ||
        `🍽️ **${pet.name}** já sentou à mesa esperando! Escolha no menu abaixo o que servir.`
    )
    .setImage('attachment://zelinho-cozinha.gif');

  const row1 = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`pet_sel:eat:${ownerUser.id}`)
      .setPlaceholder('Escolha o que servir no prato...')
      .addOptions(optionsList)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:comida`)
      .setLabel('Ir à Feira')
      .setEmoji('⛺')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar ao Chalé')
      .setEmoji('🏡')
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
  if (slot === 'bg' && visual === 'quarto') return '🏡 Chalé da Vila';
  const match = Object.values(PET_SHOP).find((it) => it.slot === slot && it.visual === visual);
  return match ? `${match.emoji} ${match.name}` : visual;
}

/**
 * Guarda-Roupa & Camarim Visual — padronizado em 2 embeds com cenário animado ao vivo!
 */
function buildWardrobePayload(client, ownerUser, pet, tab = 'visual') {
  const owned = petRepo.getOwnedCosmetics(ownerUser.id);
  const c = PET_COLORS[pet.color] || PET_COLORS.azul;
  const accentColor = colorToInt(c.body);

  // Na aba 'visual', mostra o camarim/guarda-roupa; na aba 'quarto', mostra o quarto real ao vivo!
  const sceneAction = tab === 'quarto' ? 'idle' : 'wardrobe';
  const gifBuf = renderPetGif(pet, sceneAction);
  const file = new AttachmentBuilder(gifBuf, { name: 'zelinho-closet.gif' });

  // Embed 1: Palco Visual com informações importantes no topo (padrão do Mercado)
  const stageEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setAuthor({
      name: `🧥 ${owned.length} no baú  •  ⭐ Nv.${pet.level}  •  ${pet.stage.title}`,
    })
    .setImage('attachment://zelinho-closet.gif');

  // Embed 2: Resumo padronizado em 2 colunas com linha divisória vertical
  const leftLines = [
    `🎨 **Pelagem:** ${resolveEquippedLabel('color', pet.color)}`,
    `👑 **Chapéu:** ${resolveEquippedLabel('hat', pet.equipped_hat)}`,
    `🧥 **Traje:** ${resolveEquippedLabel('outfit', pet.equipped_outfit)}`,
    `🥽 **Óculos:** ${resolveEquippedLabel('eyewear', pet.equipped_eyewear)}`,
  ];
  const rightLines = [
    `> 🗺️ **Lugar:** ${resolveEquippedLabel('bg', pet.equipped_bg)}`,
    `> 🪵 **Móvel:** ${resolveEquippedLabel('decor', pet.equipped_decor)}`,
    `> 🧸 **Companheiro:** ${resolveEquippedLabel('toy', pet.equipped_toy)}`,
    `> 📜 **Nome:** ${pet.name}`,
  ];

  const infoEmbed = new EmbedBuilder()
    .setColor(accentColor)
    .setTitle(tab === 'quarto' ? '🏡 Personalizar Chalé & Lugar' : '🪞 Baú & Alfaiataria do Chalé')
    .addFields(
      { name: '🧥 Traje Atual', value: leftLines.join('\n'), inline: true },
      { name: '🏡 Chalé Atual', value: rightLines.join('\n'), inline: true }
    );

  // Opções do menu filtradas pela aba atual (mostra ✅ no item já equipado!)
  const options = [];
  if (tab === 'quarto') {
    options.push({
      label: `Chalé da Vila${pet.equipped_bg === 'quarto' ? ' ✅' : ''}`,
      value: 'bg:quarto',
      emoji: '🏡',
      description: 'Chalé de madeira aconchegante da Vila do Zelo',
    });
    if (pet.equipped_decor && pet.equipped_decor !== 'none') {
      options.push({ label: 'Remover Móvel/Decor', value: 'decor:none', emoji: '❌', description: 'Tirar decoração atual do quarto' });
    }
    if (pet.equipped_toy && pet.equipped_toy !== 'none') {
      options.push({ label: 'Remover Companheiro', value: 'toy:none', emoji: '❌', description: 'Tirar brinquedo/pet do quarto' });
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
      options.push({ label: 'Remover Roupa', value: 'outfit:none', emoji: '❌', description: 'Tirar roupa atual' });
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
        label: `Cor: ${col.label}${pet.color === key ? ' ✅' : ''}`,
        value: `color:${key}`,
        emoji: col.emoji,
        description: 'Cor gratuita do guarda-roupa',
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
      .setLabel('Chalé & Lugares')
      .setEmoji('🏡')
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
      .setLabel('Ir à Feira')
      .setEmoji('⛺')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`pet_act:back:${ownerUser.id}`)
      .setLabel('Voltar ao Chalé')
      .setEmoji('🏡')
      .setStyle(ButtonStyle.Secondary)
  );

  return {
    embeds: [stageEmbed, infoEmbed],
    components: [row1, tabRow, navRow],
    files: [file],
    attachments: [],
  };
}

/**
 * Mercado Visual do Monstrinho — cada seção tem seu próprio cenário animado em Pixel-Art!
 */
function buildShopPayload(client, ownerUser, pet, guildId, category = 'comida') {
  const econGuildId = resolveEconomyGuildId(guildId, pet);
  const acc = economyRepo.getAccount(econGuildId, ownerUser.id);
  const inv = petRepo.getInventory(ownerUser.id);
  const ownedIds = new Set(inv.map((r) => r.item_id));

  const sectionMeta = {
    comida: { label: 'Quitanda & Padaria da Vila', emoji: '🍎', action: 'market_comida', cats: ['comida'], color: 0xf59e0b },
    roupa: { label: 'Alfaiataria da Vila', emoji: '👑', action: 'market_roupa', cats: ['roupa', 'chapeu'], color: 0xa855f7 },
    quarto: { label: 'Marcenaria & Companheiros', emoji: '🪵', action: 'market_quarto', cats: ['decor', 'brinquedo'], color: 0x22c55e },
    cenario: { label: 'Cartógrafo da Vila', emoji: '🗺️', action: 'market_cenario', cats: ['cenario'], color: 0x38bdf8 },
    estilo: { label: 'Tinturaria & Ótica da Vila', emoji: '🧪', action: 'market_estilo', cats: ['oculos', 'cor'], color: 0xec4899 },
  };
  const sec = sectionMeta[category] || sectionMeta.comida;
  const items = Object.values(PET_SHOP).filter((it) => sec.cats.includes(it.category));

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

  // Embed 1: Cenário animado + informações importantes do monstrinho e saldo
  const stageEmbed = new EmbedBuilder()
    .setColor(sec.color)
    .setAuthor({
      name: headerInfo,
    })
    .setImage('attachment://zelinho-mercado.gif');

  const fmtItem = (it) => {
    const ownedTag = it.category !== 'comida' && ownedIds.has(it.id) ? ' ✅' : '';
    return `${it.emoji} **${it.name}** — \`${it.price.toLocaleString('pt-BR')}\`${ownedTag}`;
  };
  const fmtRight = (it) => `> ${fmtItem(it)}`;

  // Embed 2: Barraca limpa em 2 colunas com linha divisória vertical entre elas
  const shelfEmbed = new EmbedBuilder()
    .setColor(sec.color)
    .setTitle(`⛺ ${sec.label}`);

  if (category === 'roupa') {
    const hats = items.filter((i) => i.category === 'chapeu').map(fmtItem);
    const outfits = items.filter((i) => i.category === 'roupa').map(fmtRight);
    shelfEmbed.addFields(
      { name: '👑 Chapéus', value: hats.join('\n') || '—', inline: true },
      { name: '🧥 Trajes', value: outfits.join('\n') || '—', inline: true }
    );
  } else if (category === 'quarto') {
    const decors = items.filter((i) => i.category === 'decor').map(fmtItem);
    const toys = items.filter((i) => i.category === 'brinquedo').map(fmtRight);
    shelfEmbed.addFields(
      { name: '🪵 Móveis do Chalé', value: decors.join('\n') || '—', inline: true },
      { name: '🧸 Companheiros', value: toys.join('\n') || '—', inline: true }
    );
  } else if (category === 'estilo') {
    const eyes = items.filter((i) => i.category === 'oculos').map(fmtItem);
    const colors = items.filter((i) => i.category === 'cor').map(fmtRight);
    shelfEmbed.addFields(
      { name: '🥽 Óculos', value: eyes.join('\n') || '—', inline: true },
      { name: '✨ Pelagens Raras', value: colors.join('\n') || '—', inline: true }
    );
  } else {
    const half = Math.ceil(items.length / 2);
    const left = items.slice(0, half).map(fmtItem);
    const right = items.slice(half).map(fmtRight);
    shelfEmbed.addFields(
      { name: '\u200b', value: left.join('\n') || '—', inline: true },
      { name: '\u200b', value: right.join('\n') || '—', inline: true }
    );
  }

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
      .setLabel('Quitanda')
      .setEmoji('🍎')
      .setStyle(category === 'comida' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:roupa`)
      .setLabel('Alfaiate')
      .setEmoji('👑')
      .setStyle(category === 'roupa' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:quarto`)
      .setLabel('Marcenaria')
      .setEmoji('🪵')
      .setStyle(category === 'quarto' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:cenario`)
      .setLabel('Cartógrafo')
      .setEmoji('🗺️')
      .setStyle(category === 'cenario' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`pet_act:shop:${ownerUser.id}:estilo`)
      .setLabel('Tinturaria')
      .setEmoji('🧪')
      .setStyle(category === 'estilo' ? ButtonStyle.Primary : ButtonStyle.Secondary)
  );

  const backRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`pet_act:drive_home:${ownerUser.id}`)
      .setLabel('Voltar ao Chalé')
      .setEmoji('🪵')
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
 * Guia completo de todas as funções do /monstro (exibido em /monstro acao:ajuda ou !monstro ajuda).
 */
function buildPetHelpPayload(client, userId, isDM = false) {
  const embed = criarCartao(client, {
    cor: 'principal',
    rodapeExtra: 'Vila do Zelo • Use /monstro a qualquer momento',
  })
    .setTitle('🏡 Guia da Vila do Zelo (`/monstro`)')
    .setDescription(
      'Adote, vista, decore seu chalé e explore a **Vila do Zelo** com seu próprio monstrinho animado em Pixel-Art!'
    )
    .addFields(
      {
        name: '🎮 Comandos do Monstrinho',
        value: [
          '• `/monstro` — Abre seu monstrinho (ou cria um novo)',
          '• `/monstro usuario:@amigo` — Visita para fazer carinho (+15 moedas) ou duelar',
          '• `/monstro acao:ranking` — Ver o Top 10 global de monstrinhos',
          '• `/monstro acao:privado` — Envia o painel interativo na sua DM',
          '• `/monstro acao:ajuda` — Abre este guia',
        ].join('\n'),
        inline: false,
      },
      {
        name: '✨ Estágios de Evolução',
        value:
          '`Nv.1` 🥚 Ovo (Aquecer/Cantar) → `Nv.2` 🐣 Filhote (Cozinha, Banheira, Parque, Roupas & Quarto) → `Nv.5` ⭐ Jovem (Duelos!) → `Nv.10` 🛡️ Guardião → `Nv.18` 👑 Lendário',
        inline: false,
      },
      {
        name: '🌦️ Mundo Vivo em Tempo Real',
        value:
          'O quarto e os cenários mudam sozinhos com o **horário real** (Amanhecer, Dia, Tarde, Noite) e **clima dinâmico** (Sol, Nublado, Chuva, Tempestade).',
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

  if (!isDM) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`pet_act:send_dm:${userId}`)
        .setLabel('Abrir no Privado')
        .setEmoji('📩')
        .setStyle(ButtonStyle.Secondary)
    );
  }

  return { embeds: [embed], components: [row] };
}

module.exports = {
  getDraft,
  adoptDrafts,
  cancelActivityTimer,
  startLiveSync,
  stopLiveSync,
  resolveEconomyGuildId,
  resolveEquippedLabel,
  buildAdoptPayload,
  buildPetPayload,
  buildPetHelpPayload,
  PLAY_ACTIVITIES,
  EXPLORE_DESTINATIONS,
  buildActivityScenePayload,
  scheduleReturnToRoom,
  scheduleReturnToKitchen,
  buildPlayMenuPayload,
  buildExploreMenuPayload,
  buildFeedPayload,
  buildWardrobePayload,
  buildShopPayload,
};
