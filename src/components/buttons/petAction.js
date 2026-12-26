const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const petRepo = require('../../database/repositories/petRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, medalhaPosicao } = require('../../utils/ui');
const {
  checkAndUnlockAchievements,
  formatUnlockedBanner,
} = require('../../utils/petProgression');
const {
  DUEL_STANCES,
  rollSleepDream,
  performEggCare,
  performBath,
  performSleep,
  performDreamChoice,
  performPetCare,
  evaluatePlayConditions,
  performPlayMinigame,
  evaluateExpeditionConditions,
  rollExpeditionEncounter,
  resolveExpeditionEncounter,
  performCoopExpedition,
  performChooseClass,
  resolveDuelOutcome,
  createPvpChallenge,
  getPvpChallenge,
  deletePvpChallenge,
} = require('../../utils/petEngine');
const {
  getDraft,
  startLiveSync,
  stopLiveSync,
  buildAdoptPayload,
  buildPetPayload,
  buildPetProfilePayload,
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
} = require('../../utils/petUI');
const { PET_COLORS, PET_GENDERS, PET_PERSONALITIES, PET_SHOP } = require('../../utils/petCatalog');
const PERSONA = require('../../utils/persona');

function buildDuelResultEmbed(client, res) {
  const advantageText = res.p1Adv
    ? `🎯 **Vantagem tática!** ${res.s1.emoji} ${res.s1.label} superou ${res.s2.emoji} ${res.s2.label}!`
    : res.p2Adv
    ? `💥 **Contra-ataque!** ${res.s2.emoji} ${res.s2.label} superou ${res.s1.emoji} ${res.s1.label}!`
    : `⚖️ **Choque equilibrado!** Ambos escolheram **${res.s1.emoji} ${res.s1.label}**!`;

  const p1Tags = res.r1.notes.length ? ` *(${res.r1.notes.join(', ')})*` : '';
  const p2Tags = res.r2.notes.length ? ` *(${res.r2.notes.join(', ')})*` : '';
  const achLine = formatUnlockedBanner(res.unlocked);

  return criarCartao(client, { cor: res.p1Won ? 'sucesso' : 'ouro' })
    .setTitle(res.isRealPvp ? '⚔️ Resultado do Duelo PvP ao Vivo!' : '⚔️ Resultado do Duelo Estelar!')
    .setDescription(
      [
        `**${res.p1.name}** (${res.s1.emoji} \`${res.r1.score} pts\`)${p1Tags}`,
        `🆚 **${res.p2.name}** (${res.s2.emoji} \`${res.r2.score} pts\`)${p2Tags}`,
        advantageText,
        '',
        `🏆 **${res.winnerPet.name}** venceu **${res.loserPet.name}**!`,
        `> 🪙 Vencedor: **+${res.winCoins} moedas** & **+${res.winXp} XP**  •  Participante: **+${res.loseCoins} moedas** & **+12 XP**`,
        ...(achLine ? ['', achLine] : []),
      ].join('\n')
    );
}

module.exports = {
  prefix: 'pet_act:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const action = parts[1];
    const ownerId = parts[2];
    const extra = parts[3] || '';
    const extra2 = parts[4] || '';
    const extra3 = parts[5] || '';
    const isDM = !interaction.guild;

    // 1. Abrir modal de adoção
    if (action === 'open_adopt_modal') {
      if (interaction.user.id !== ownerId) {
        return interaction.reply({ content: PERSONA.apenasAutor('monstro'), flags: MessageFlags.Ephemeral });
      }
      const modal = new ModalBuilder()
        .setCustomId(`pet_mod:create:${ownerId}`)
        .setTitle('🥚 Escolha o Nome do seu Monstrinho');
      const nameInput = new TextInputBuilder()
        .setCustomId('pet_name')
        .setLabel('Nome do monstrinho (máx. 24 caracteres)')
        .setPlaceholder('Ex: Pipoca, Thor, Luna, Zelinho...')
        .setStyle(TextInputStyle.Short)
        .setMinLength(2)
        .setMaxLength(24)
        .setRequired(true);
      modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
      return interaction.showModal(modal);
    }

    // 1.5 Sortear visual aleatório na adoção
    if (action === 'randomize_draft') {
      if (interaction.user.id !== ownerId) {
        return interaction.reply({ content: PERSONA.apenasAutor('monstro'), flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const starterColors = Object.entries(PET_COLORS).filter(([, c]) => c.starter).map(([k]) => k);
      const draft = getDraft(ownerId);
      draft.gender = pick(Object.keys(PET_GENDERS));
      draft.color = pick(starterColors);
      draft.personality = pick(Object.keys(PET_PERSONALITIES));
      return interaction.editReply(buildAdoptPayload(client, interaction.user));
    }

    // 2. Abrir modal de renomear
    if (action === 'open_rename_modal') {
      if (interaction.user.id !== ownerId) {
        return interaction.reply({ content: PERSONA.apenasAutor('monstro'), flags: MessageFlags.Ephemeral });
      }
      const modal = new ModalBuilder()
        .setCustomId(`pet_mod:rename:${ownerId}`)
        .setTitle('✏️ Renomear Monstrinho');
      const nameInput = new TextInputBuilder()
        .setCustomId('pet_name')
        .setLabel('Novo nome (máx. 24 caracteres)')
        .setStyle(TextInputStyle.Short)
        .setMinLength(2)
        .setMaxLength(24)
        .setRequired(true);
      modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
      return interaction.showModal(modal);
    }

    // 2.5 Duelo PvP ao Vivo (Aceite + Escolha secreta simultânea!)
    if (action === 'pvp_accept' || action === 'pvp_decline' || action === 'pvp_stance') {
      const challengeId = ownerId; // para pvp_*, parts[2] é challengeId!
      const ch = getPvpChallenge(challengeId);
      if (!ch) {
        return interaction.reply({ content: '⏳ Este convite de Duelo PvP expirou!', flags: MessageFlags.Ephemeral });
      }

      if (action === 'pvp_decline') {
        if (interaction.user.id !== ch.defenderId && interaction.user.id !== ch.challengerId) {
          return interaction.reply({ content: '❌ Apenas os participantes do duelo podem cancelar.', flags: MessageFlags.Ephemeral });
        }
        deletePvpChallenge(challengeId);
        return interaction.update({ content: `🏳️ **Duelo PvP cancelado** por <@${interaction.user.id}>.`, embeds: [], components: [] });
      }

      if (action === 'pvp_accept') {
        if (interaction.user.id !== ch.defenderId) {
          return interaction.reply({ content: `❌ Apenas <@${ch.defenderId}> pode aceitar este desafio!`, flags: MessageFlags.Ephemeral });
        }
        ch.accepted = true;
        const p1 = petRepo.getPet(ch.challengerId);
        const p2 = petRepo.getPet(ch.defenderId);
        const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'As escolhas são secretas até os dois confirmarem!' })
          .setTitle(`⚔️ Duelo PvP Aceito! ${p1?.name || 'Desafiante'} 🆚 ${p2?.name || 'Desafiado'}`)
          .setDescription(
            [
              `<@${ch.challengerId}> e <@${ch.defenderId}>, escolham sua postura secreta abaixo:`,
              '> ⚡ **Ataque Veloz** > ✨ **Raio Cósmico** > 🛡️ **Defesa Estelar** > ⚡ **Ataque Veloz**',
              '',
              `⏳ Aguardando escolhas: **0/2**`,
            ].join('\n')
          );

        const stanceRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`pet_act:pvp_stance:${challengeId}:veloz`).setLabel('Ataque Veloz').setEmoji('⚡').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId(`pet_act:pvp_stance:${challengeId}:defesa`).setLabel('Defesa Estelar').setEmoji('🛡️').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId(`pet_act:pvp_stance:${challengeId}:cosmico`).setLabel('Raio Cósmico').setEmoji('✨').setStyle(ButtonStyle.Success)
        );
        return interaction.update({ content: null, embeds: [embed], components: [stanceRow] });
      }

      if (action === 'pvp_stance') {
        if (interaction.user.id !== ch.challengerId && interaction.user.id !== ch.defenderId) {
          return interaction.reply({ content: '❌ Você não está participando deste duelo!', flags: MessageFlags.Ephemeral });
        }
        if (!DUEL_STANCES[extra]) return;
        ch.stances[interaction.user.id] = extra;

        const bothPicked = Boolean(ch.stances[ch.challengerId] && ch.stances[ch.defenderId]);
        if (!bothPicked) {
          const pickedCount = Object.keys(ch.stances).length;
          const p1 = petRepo.getPet(ch.challengerId);
          const p2 = petRepo.getPet(ch.defenderId);
          const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Escolhas ocultas até o confronto!' })
            .setTitle(`⚔️ Duelo PvP: ${p1?.name || 'P1'} 🆚 ${p2?.name || 'P2'}`)
            .setDescription(
              [
                `<@${ch.challengerId}>: ${ch.stances[ch.challengerId] ? '✅ Postura travada!' : '⏳ Escolhendo...'}`,
                `<@${ch.defenderId}>: ${ch.stances[ch.defenderId] ? '✅ Postura travada!' : '⏳ Escolhendo...'}`,
                '',
                `⏳ Escolhas confirmadas: **${pickedCount}/2**`,
              ].join('\n')
            );
          await interaction.update({ embeds: [embed] });
          return interaction.followUp({
            content: `🔒 Você travou **${DUEL_STANCES[extra].emoji} ${DUEL_STANCES[extra].label}** em segredo!`,
            flags: MessageFlags.Ephemeral,
          });
        }

        deletePvpChallenge(challengeId);
        petRepo.setCooldown(ch.challengerId, 'duel', 90_000);
        const res = resolveDuelOutcome(
          ch.challengerId,
          ch.defenderId,
          ch.stances[ch.challengerId],
          ch.stances[ch.defenderId],
          ch.guildId,
          true
        );
        if (!res.ok) {
          return interaction.update({ content: `❌ ${res.error}`, embeds: [], components: [] });
        }
        return interaction.update({ embeds: [buildDuelResultEmbed(client, res)], components: [] });
      }
    }

    // 3. Ações de visitante (carinho / presente / expedição em dupla / duelo PvP & rápido)
    if (
      action === 'visit_pet' ||
      action === 'gift_snack' ||
      action === 'coop_explore' ||
      action === 'duel' ||
      action === 'duel_pvp_send' ||
      action === 'duel_pick'
    ) {
      const targetPet = petRepo.getPet(ownerId);
      if (!targetPet) {
        return interaction.reply({ content: '❌ Esse monstrinho não foi encontrado.', flags: MessageFlags.Ephemeral });
      }

      if (action === 'visit_pet') {
        const cdKey = `visit:${ownerId}`;
        const cdLeft = petRepo.getCooldownRemainingMs(interaction.user.id, cdKey);
        if (cdLeft > 0) {
          return interaction.reply({
            content: `💙 Você já fez carinho nesse monstrinho há pouco! Aguarde **${Math.ceil(cdLeft / 1000)}s**.`,
            flags: MessageFlags.Ephemeral,
          });
        }
        petRepo.setCooldown(interaction.user.id, cdKey, 120_000);

        petRepo.addXpAndStats(ownerId, { happiness: 12, xp: 8, careInc: true, bondXp: 6 });
        const friendship = petRepo.addPetFriendship(interaction.user.id, ownerId, 8);
        const visitCoins = targetPet.equipped_bg === 'castelo' ? 18 : 15;
        if (interaction.guild) {
          economyRepo.addWallet(interaction.guild.id, interaction.user.id, visitCoins);
          economyRepo.addWallet(interaction.guild.id, ownerId, visitCoins);
        }
        checkAndUnlockAchievements(interaction.user.id, interaction.guildId);
        checkAndUnlockAchievements(ownerId, interaction.guildId);

        await interaction.deferUpdate();
        const ownerUser = await client.users.fetch(ownerId).catch(() => interaction.user);
        const updated = petRepo.getPet(ownerId);
        const payload = buildPetPayload(client, ownerUser, updated, {
          viewerId: interaction.user.id,
          action: 'visit',
          notice: `💙 **${interaction.user.username}** fez carinho em **${updated.name}**! Ambos ganharam **+${visitCoins} moedas**${targetPet.equipped_bg === 'castelo' ? ' *(🏰 Castelo +15%!)*' : ''}${friendship ? ` · Amizade: ${friendship.emoji} **${friendship.title}**` : ''}!`,
          isDM,
        });
        const updatedMsg = await interaction.editReply(payload);
        startLiveSync(updatedMsg, client, ownerUser, ownerId, isDM);
        return updatedMsg;
      }

      if (action === 'gift_snack') {
        const cdKey = `gift:${ownerId}`;
        const cdLeft = petRepo.getCooldownRemainingMs(interaction.user.id, cdKey);
        if (cdLeft > 0) {
          return interaction.reply({
            content: `🎁 Você já presenteou este monstrinho há pouco! Aguarde **${Math.ceil(cdLeft / 1000)}s**.`,
            flags: MessageFlags.Ephemeral,
          });
        }
        petRepo.setCooldown(interaction.user.id, cdKey, 180_000);

        const inv = petRepo.getInventory(interaction.user.id);
        const foodEntry = inv.find((i) => PET_SHOP[i.item_id]?.category === 'comida');
        let snackLabel = '🍪 Cookie Estelar';
        let deltas = { hunger: 20, happiness: 10, xp: 10, careInc: true, bondXp: 6 };

        if (foodEntry && petRepo.consumeInventoryItem(interaction.user.id, foodEntry.item_id)) {
          const item = PET_SHOP[foodEntry.item_id];
          snackLabel = `${item.emoji} ${item.servingName || item.name}`;
          deltas = { ...item.effects, careInc: true, bondXp: 8 };
        }

        petRepo.addXpAndStats(ownerId, deltas);
        const friendship = petRepo.addPetFriendship(interaction.user.id, ownerId, 12);
        if (interaction.guild) {
          economyRepo.addWallet(interaction.guild.id, interaction.user.id, 20);
        }
        checkAndUnlockAchievements(interaction.user.id, interaction.guildId);

        await interaction.deferUpdate();
        const ownerUser = await client.users.fetch(ownerId).catch(() => interaction.user);
        const updated = petRepo.getPet(ownerId);
        const payload = buildPetPayload(client, ownerUser, updated, {
          viewerId: interaction.user.id,
          action: 'eat',
          notice: `🎁 **${interaction.user.username}** presenteou **${updated.name}** com **${snackLabel}** (+20 moedas)${friendship ? ` • Amizade: ${friendship.emoji} **${friendship.title}**` : ''}!`,
          isDM,
        });
        const updatedMsg = await interaction.editReply(payload);
        startLiveSync(updatedMsg, client, ownerUser, ownerId, isDM);
        return updatedMsg;
      }

      if (action === 'coop_explore') {
        const res = performCoopExpedition(interaction.user.id, ownerId, 'floresta', interaction.guildId);
        if (!res.ok) {
          return interaction.reply({ content: `❌ ${res.error}`, flags: MessageFlags.Ephemeral });
        }
        await interaction.deferUpdate();
        const ownerUser = await client.users.fetch(ownerId).catch(() => interaction.user);
        const updated = petRepo.getPet(ownerId);
        const payload = buildPetPayload(client, ownerUser, updated, {
          viewerId: interaction.user.id,
          action: res.gifAction,
          notice: res.message,
          isDM,
        });
        return interaction.editReply(payload);
      }

      if (action === 'duel') {
        const myPet = petRepo.getPet(interaction.user.id);
        if (!myPet) {
          return interaction.reply({ content: '🥚 Adote seu monstrinho primeiro com `/monstro`!', flags: MessageFlags.Ephemeral });
        }
        if (myPet.level < 5 || targetPet.level < 5) {
          return interaction.reply({
            content: '⚔️ Os dois monstrinhos precisam estar no **Nível 5 (⭐ Jovem)** para duelar!',
            flags: MessageFlags.Ephemeral,
          });
        }
        const cdLeft = petRepo.getCooldownRemainingMs(interaction.user.id, 'duel');
        if (cdLeft > 0) {
          return interaction.reply({
            content: `⚔️ Seu monstrinho está recuperando o fôlego! Aguarde **${Math.ceil(cdLeft / 1000)}s**.`,
            flags: MessageFlags.Ephemeral,
          });
        }

        const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'PvP ao Vivo dá +90 moedas e +35 XP!' })
          .setTitle(`⚔️ Duelo Estelar: ${myPet.name} 🆚 ${targetPet.name}`)
          .setDescription(
            [
              'Escolha como deseja duelar:',
              '> ⚔️ **Desafiar PvP ao Vivo** — Envia convite no canal para o amigo aceitar e ambos escolherem em segredo! (**+90 moedas**)',
              '> ⚡🛡️✨ **Duelo Rápido** — Enfrenta o monstrinho agora escolhendo sua postura abaixo (**+60 moedas**)',
            ].join('\n')
          );

        const rows = [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`pet_act:duel_pick:${ownerId}:veloz`).setLabel('Rápido: Veloz').setEmoji('⚡').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId(`pet_act:duel_pick:${ownerId}:defesa`).setLabel('Rápido: Defesa').setEmoji('🛡️').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`pet_act:duel_pick:${ownerId}:cosmico`).setLabel('Rápido: Cósmico').setEmoji('✨').setStyle(ButtonStyle.Success)
          ),
        ];

        if (!isDM) {
          rows.unshift(
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(`pet_act:duel_pvp_send:${ownerId}`)
                .setLabel('Desafiar para Duelo PvP ao Vivo!')
                .setEmoji('⚔️')
                .setStyle(ButtonStyle.Success)
            )
          );
        }

        return interaction.reply({ embeds: [embed], components: rows, flags: MessageFlags.Ephemeral });
      }

      if (action === 'duel_pvp_send') {
        const myPet = petRepo.getPet(interaction.user.id);
        if (!myPet || myPet.level < 5 || targetPet.level < 5) {
          return interaction.update({ content: '⚔️ Os dois monstrinhos precisam estar no Nível 5+!', embeds: [], components: [] });
        }
        const ch = createPvpChallenge(interaction.user.id, ownerId, interaction.guildId);
        const inviteEmbed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Convite válido por 5 minutos' })
          .setTitle(`⚔️ Convite de Duelo PvP: ${myPet.name} 🆚 ${targetPet.name}`)
          .setDescription(
            `<@${ownerId}>, **${interaction.user.username}** desafiou seu monstrinho **${targetPet.name}** para um **Duelo PvP ao Vivo**!\n> 🏆 Prêmio: **+90 moedas** & **+35 XP** para o vencedor!`
          );
        const inviteRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`pet_act:pvp_accept:${ch.id}`).setLabel('Aceitar Duelo!').setEmoji('⚔️').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`pet_act:pvp_decline:${ch.id}`).setLabel('Recusar').setEmoji('🏳️').setStyle(ButtonStyle.Secondary)
        );
        await interaction.channel.send({
          content: `<@${ownerId}>`,
          embeds: [inviteEmbed],
          components: [inviteRow],
        });
        return interaction.update({
          content: `✅ Convite de Duelo PvP enviado para <@${ownerId}> neste canal!`,
          embeds: [],
          components: [],
        });
      }

      if (action === 'duel_pick') {
        const myPet = petRepo.getPet(interaction.user.id);
        if (!myPet || myPet.level < 5 || targetPet.level < 5) {
          return interaction.reply({ content: '⚔️ Os dois precisam estar no Nível 5+!', flags: MessageFlags.Ephemeral });
        }
        const cdLeft = petRepo.getCooldownRemainingMs(interaction.user.id, 'duel');
        if (cdLeft > 0) {
          return interaction.reply({ content: `⚔️ Aguarde **${Math.ceil(cdLeft / 1000)}s** entre duelos!`, flags: MessageFlags.Ephemeral });
        }
        petRepo.setCooldown(interaction.user.id, 'duel', 90_000);

        const stanceKeys = Object.keys(DUEL_STANCES);
        const myKey = DUEL_STANCES[extra] ? extra : 'veloz';
        const foeKey = stanceKeys[Math.floor(Math.random() * stanceKeys.length)];
        const res = resolveDuelOutcome(interaction.user.id, ownerId, myKey, foeKey, interaction.guildId, false);
        if (!res.ok) {
          return interaction.update({ content: `❌ ${res.error}`, embeds: [], components: [] });
        }
        return interaction.update({ embeds: [buildDuelResultEmbed(client, res)], components: [] });
      }
    }

    // 4. Todas as ações abaixo são exclusivas do dono
    if (interaction.user.id !== ownerId) {
      return interaction.reply({ content: PERSONA.apenasAutor('monstro'), flags: MessageFlags.Ephemeral });
    }

    const pet = petRepo.getPet(ownerId);
    if (!pet) {
      return interaction.reply({ content: '🥚 Use `/monstro` para adotar o seu monstrinho primeiro!', flags: MessageFlags.Ephemeral });
    }

    // Menus sem alteração de estado imediata
    if (action === 'explore') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({ content: '🥚 Ovos ainda não exploram! Alcance o Nível 2.', flags: MessageFlags.Ephemeral });
      }
      const cdLeft = petRepo.getCooldownRemainingMs(ownerId, 'explore');
      if (cdLeft > 0) {
        return interaction.reply({
          content: `🗺️ **${pet.name}** acabou de voltar de uma expedição! Aguarde **${Math.ceil(cdLeft / 1000)}s**.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      return interaction.editReply(buildExploreMenuPayload(client, interaction.user, pet, interaction.guildId));
    }

    if (action === 'explore_enc') {
      if (pet.stage.key === 'ovo') return;
      const destKey = extra || 'floresta';
      const expCond = evaluateExpeditionConditions(pet, destKey);
      if (expCond.refused) {
        await interaction.deferUpdate();
        stopLiveSync(ownerId);
        petRepo.incrementRefusedCount(ownerId);
        const econGuild = interaction.guildId || pet.last_guild_id || 'global';
        const unlocked = checkAndUnlockAchievements(ownerId, econGuild);
        const achText = formatUnlockedBanner(unlocked);
        return interaction.editReply(
          buildExploreMenuPayload(client, interaction.user, petRepo.getPet(ownerId), interaction.guildId, {
            notice: `${expCond.reason}${achText ? `\n${achText}` : ''}`,
            gifAction: 'refuse_play',
          })
        );
      }
      const cdLeft = petRepo.getCooldownRemainingMs(ownerId, 'explore');
      if (cdLeft > 0) {
        return interaction.reply({
          content: `🗺️ Aguarde **${Math.ceil(cdLeft / 1000)}s** para outra expedição!`,
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      const { destination, encounter } = rollExpeditionEncounter(destKey);
      return interaction.editReply(buildExploreEncounterPayload(client, interaction.user, pet, destination, encounter));
    }

    if (action === 'play') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({ content: '🥚 Ovos ainda não brincam! Use **🔥 Aquecer** ou **🎵 Cantar**.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      return interaction.editReply(buildPlayMenuPayload(client, interaction.user, pet));
    }

    if (action === 'play_pick') {
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      const gameKey = extra || 'futebol';
      const cond = evaluatePlayConditions(pet, gameKey);
      if (cond.refused) {
        petRepo.incrementRefusedCount(ownerId);
        const econGuild = interaction.guildId || pet.last_guild_id || 'global';
        const unlocked = checkAndUnlockAchievements(ownerId, econGuild);
        const achText = formatUnlockedBanner(unlocked);
        return interaction.editReply(
          buildPlayMenuPayload(client, interaction.user, petRepo.getPet(ownerId), {
            notice: `${cond.reason}${achText ? `\n${achText}` : ''}`,
            gifAction: 'refuse_play',
          })
        );
      }
      return interaction.editReply(buildPlayChoicePayload(client, interaction.user, pet, gameKey));
    }

    if (action === 'forge') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({ content: '🥚 A Oficina & Forja Estelar desbloqueia no **Nível 2**!', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      return interaction.editReply(buildForgePayload(client, interaction.user, pet));
    }

    if (action === 'dream_open') {
      if (!pet.is_sleeping) {
        return interaction.reply({ content: `☀️ **${pet.name}** já está acordado!`, flags: MessageFlags.Ephemeral });
      }
      const cdLeft = petRepo.getCooldownRemainingMs(ownerId, 'dream');
      if (cdLeft > 0) {
        return interaction.reply({
          content: `✨ **${pet.name}** acabou de ter um sonho épico! Aguarde **${Math.ceil(cdLeft / 1000)}s** ou clique em **☀️ Acordar**.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      const dream = rollSleepDream();
      return interaction.editReply(buildDreamPayload(client, interaction.user, pet, dream));
    }

    if (action === 'class_menu') {
      if (pet.level < 10) {
        return interaction.reply({ content: '🧭 A Escolha de Classe desbloqueia no **Nível 10 (🛡️ Guardião)**!', flags: MessageFlags.Ephemeral });
      }
      return interaction.reply({ ...buildClassSelectPayload(client, interaction.user, pet), flags: MessageFlags.Ephemeral });
    }

    if (action === 'class_pick') {
      const res = performChooseClass(ownerId, extra, interaction.guildId);
      if (!res.ok) {
        return interaction.reply({ content: `❌ ${res.error}`, flags: MessageFlags.Ephemeral });
      }
      return interaction.update({ content: res.message, embeds: [], components: [] });
    }

    if (action === 'feed_menu') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({ content: '🥚 Ovos ainda não comem! Alcance o Nível 2.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      return interaction.editReply(buildFeedPayload(client, interaction.user, pet));
    }

    if (action === 'wardrobe') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({ content: '🥚 A Cabine desbloqueia quando o Ovo chocar no **Nível 2**!', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      return interaction.editReply(buildWardrobePayload(client, interaction.user, pet, extra || 'visual'));
    }

    if (action === 'wardrobe_clear') {
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      const updated = petRepo.setAppearance(ownerId, {
        equipped_hat: 'none',
        equipped_outfit: 'none',
        equipped_eyewear: 'none',
      });
      return interaction.editReply(buildWardrobePayload(client, interaction.user, updated, extra || 'visual'));
    }

    if (action === 'shop') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({ content: '🥚 O Bazar Estelar desbloqueia no **Nível 2**!', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      stopLiveSync(ownerId);
      return interaction.editReply(buildShopPayload(client, interaction.user, pet, interaction.guildId, extra || 'comida'));
    }

    if (action === 'info') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      return interaction.editReply(buildPetProfilePayload(client, interaction.user, pet, true));
    }

    if (action === 'rank') {
      const top = petRepo.getTopPets(10);
      const lines = top.map(
        (p, i) =>
          `${medalhaPosicao(i + 1)} **${p.name}** (${p.stage.title}) — \`Nv.${p.level}\` • 🏆 \`${p.wins}\` • 🔥 \`${p.care_streak || 0}d\` • <@${p.user_id}>`
      );
      const embed = criarCartao(client, { cor: 'ouro' })
        .setTitle('🏆 Ranking Global de Monstrinhos')
        .setDescription(lines.length ? lines.join('\n') : 'Nenhum monstrinho criado ainda.');
      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    // Ações com atualização visual INSTANTÂNEA (sem trava de 3s!)
    await interaction.deferUpdate();

    if (action === 'back') {
      const fresh = petRepo.getPet(ownerId);
      const payload = buildPetPayload(client, interaction.user, fresh, {
        viewerId: ownerId,
        action: fresh.is_sleeping ? 'sleep' : 'idle',
        isDM,
      });
      const updatedMsg = await interaction.editReply(payload);
      startLiveSync(updatedMsg, client, interaction.user, ownerId, isDM);
      return updatedMsg;
    }

    let animAction = 'idle';
    let notice = null;

    if (action === 'warm' || action === 'sing') {
      const res = performEggCare(ownerId, action, interaction.guildId);
      if (res.ok) {
        animAction = res.gifAction;
        notice = res.message;
      }
    } else if (action === 'explore_resolve') {
      const res = resolveExpeditionEncounter(ownerId, extra, extra2, Number(extra3 || 0), interaction.guildId);
      if (!res.ok) {
        notice = `⚠️ ${res.error}`;
      } else if (res.refused) {
        return interaction.editReply(
          buildExploreMenuPayload(client, interaction.user, res.pet, interaction.guildId, {
            notice: res.message,
            gifAction: 'refuse_play',
          })
        );
      } else {
        animAction = res.gifAction;
        notice = res.message;
      }
    } else if (action === 'play_resolve') {
      const choiceKey = extra3 ? `${extra2}:${extra3}` : extra2;
      const res = performPlayMinigame(ownerId, extra, choiceKey, interaction.guildId);
      if (!res.ok) {
        notice = `⚠️ ${res.error}`;
      } else if (res.refused) {
        return interaction.editReply(
          buildPlayMenuPayload(client, interaction.user, res.pet, {
            notice: res.message,
            gifAction: 'refuse_play',
          })
        );
      } else {
        animAction = res.gifAction;
        notice = res.message;
      }
    } else if (action === 'bath') {
      const res = performBath(ownerId, interaction.guildId);
      if (!res.ok) {
        notice = res.error;
      } else {
        animAction = res.gifAction;
        notice = res.message;
      }
    } else if (action === 'sleep') {
      const res = performSleep(ownerId, 'toggle', interaction.guildId);
      if (res.ok) {
        animAction = res.gifAction;
        notice = res.message;
      }
    } else if (action === 'dream_pick') {
      const res = performDreamChoice(ownerId, extra, Number(extra2 || 0), interaction.guildId);
      if (res.ok) {
        animAction = res.gifAction;
        notice = res.message;
      } else {
        notice = `⚠️ ${res.error}`;
      }
    } else if (action === 'pet') {
      const res = performPetCare(ownerId, interaction.guildId);
      if (res.ok) {
        animAction = res.gifAction;
        notice = res.message;
      }
    }

    const updatedPet = petRepo.getPet(ownerId);
    const payload = buildPetPayload(client, interaction.user, updatedPet, {
      viewerId: ownerId,
      action: animAction,
      notice,
      isDM,
    });
    const updatedMsg = await interaction.editReply(payload);
    startLiveSync(updatedMsg, client, interaction.user, ownerId, isDM);
    return updatedMsg;
  },
};
