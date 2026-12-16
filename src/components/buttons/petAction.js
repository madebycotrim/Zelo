const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  MessageFlags,
} = require('discord.js');
const petRepo = require('../../database/repositories/petRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const { criarCartao, medalhaPosicao } = require('../../utils/ui');
const {
  getDraft,
  cancelActivityTimer,
  startLiveSync,
  stopLiveSync,
  resolveEconomyGuildId,
  resolveEquippedLabel,
  buildAdoptPayload,
  buildPetPayload,
  PLAY_ACTIVITIES,
  EXPLORE_DESTINATIONS,
  buildActivityScenePayload,
  scheduleReturnToRoom,
  buildPlayMenuPayload,
  buildExploreMenuPayload,
  buildFeedPayload,
  buildWardrobePayload,
  buildShopPayload,
} = require('../../utils/petUI');
const { PET_COLORS, PET_GENDERS, PET_PERSONALITIES, PET_SHOP } = require('../../utils/petCatalog');
const PERSONA = require('../../utils/persona');

const visitCooldown = new Map();
const duelCooldown = new Map();
const exploreCooldown = new Map();

module.exports = {
  prefix: 'pet_act:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const action = parts[1];
    const ownerId = parts[2];
    const extra = parts[3] || '';
    const isDM = !interaction.guild;

    // 1. Abrir modal de adoção (não pode fazer defer antes de showModal)
    if (action === 'open_adopt_modal') {
      if (interaction.user.id !== ownerId) {
        return interaction.reply({
          content: PERSONA.apenasAutor('monstro'),
          flags: MessageFlags.Ephemeral,
        });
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

    // 1.5 Sortear visual aleatório no assistente de adoção
    if (action === 'randomize_draft') {
      if (interaction.user.id !== ownerId) {
        return interaction.reply({
          content: PERSONA.apenasAutor('monstro'),
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
      const starterColors = Object.entries(PET_COLORS)
        .filter(([, c]) => c.starter)
        .map(([k]) => k);
      const draft = getDraft(ownerId);
      draft.gender = pick(Object.keys(PET_GENDERS));
      draft.color = pick(starterColors);
      draft.personality = pick(Object.keys(PET_PERSONALITIES));
      return interaction.editReply(buildAdoptPayload(client, interaction.user));
    }

    // 2. Abrir modal de renomear
    if (action === 'open_rename_modal') {
      if (interaction.user.id !== ownerId) {
        return interaction.reply({
          content: PERSONA.apenasAutor('monstro'),
          flags: MessageFlags.Ephemeral,
        });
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

    // 3. Ações de visitante (carinho / duelo)
    if (action === 'visit_pet' || action === 'duel') {
      const targetPet = petRepo.getPet(ownerId);
      if (!targetPet) {
        return interaction.reply({
          content: '❌ Esse monstrinho não foi encontrado.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (action === 'visit_pet') {
        const key = `${interaction.user.id}:${ownerId}`;
        const now = Date.now();
        if (now - (visitCooldown.get(key) || 0) < 120_000) {
          return interaction.reply({
            content: '💙 Você já fez carinho nesse monstrinho agora há pouco! Aguarde 2 minutos.',
            flags: MessageFlags.Ephemeral,
          });
        }
        visitCooldown.set(key, now);

        petRepo.addXpAndStats(ownerId, { happiness: 10, xp: 8, careInc: true });
        if (interaction.guild) {
          economyRepo.addWallet(interaction.guild.id, interaction.user.id, 15);
          economyRepo.addWallet(interaction.guild.id, ownerId, 15);
        }

        await interaction.deferUpdate();
        const ownerUser = await client.users.fetch(ownerId).catch(() => interaction.user);
        const updated = petRepo.getPet(ownerId);
        const payload = buildPetPayload(client, ownerUser, updated, {
          viewerId: interaction.user.id,
          action: 'visit',
          notice: `💙 **${interaction.user.username}** fez carinho em **${updated.name}**! Ambos ganharam **+15 moedas**!`,
          isDM,
        });
        const updatedMsg = await interaction.editReply(payload);
    startLiveSync(updatedMsg, client, interaction.user, ownerId, isDM);
    return updatedMsg;
      }

      if (action === 'duel') {
        const myPet = petRepo.getPet(interaction.user.id);
        if (!myPet) {
          return interaction.reply({
            content: '🥚 Você ainda não tem um monstrinho! Use `/monstro` para adotar o seu primeiro.',
            flags: MessageFlags.Ephemeral,
          });
        }
        if (myPet.level < 5 || targetPet.level < 5) {
          return interaction.reply({
            content: '⚔️ Os dois monstrinhos precisam estar pelo menos no **Nível 5 (⭐ Jovem)** para duelar!',
            flags: MessageFlags.Ephemeral,
          });
        }
        const now = Date.now();
        if (now - (duelCooldown.get(interaction.user.id) || 0) < 90_000) {
          return interaction.reply({
            content: '⚔️ Seu monstrinho está recuperando o fôlego! Aguarde 90 segundos para outro duelo.',
            flags: MessageFlags.Ephemeral,
          });
        }
        duelCooldown.set(interaction.user.id, now);

        const calcPower = (p) => {
          const base = p.level * 12 + (p.energy + p.happiness) * 0.3 + Math.random() * 45;
          return p.personality === 'aventureiro' ? base * 1.1 : base;
        };

        const myScore = calcPower(myPet);
        const foeScore = calcPower(targetPet);
        const iWon = myScore >= foeScore;
        const winnerId = iWon ? interaction.user.id : ownerId;
        const winnerPet = iWon ? myPet : targetPet;
        const loserPet = iWon ? targetPet : myPet;

        petRepo.addXpAndStats(winnerId, { xp: 25, energy: -12, happiness: 10, winInc: true });
        petRepo.addXpAndStats(iWon ? ownerId : interaction.user.id, { xp: 10, energy: -8 });
        if (interaction.guild) {
          economyRepo.addWallet(interaction.guild.id, winnerId, 50);
        }

        const embed = criarCartao(client, { cor: 'ouro' })
          .setTitle('⚔️ Duelo Amigável de Monstrinhos!')
          .setDescription(
            [
              `**${myPet.name}** (Nv.${myPet.level}) 🆚 **${targetPet.name}** (Nv.${targetPet.level})`,
              '',
              `🏆 **${winnerPet.name}** venceu a disputa amigável contra **${loserPet.name}**!`,
              '> Prêmio do vencedor: **+50 moedas** e **+25 XP** (participante ganha **+10 XP**).',
            ].join('\n')
          );

        return interaction.reply({ embeds: [embed] });
      }
    }

    // 4. Todas as ações abaixo são exclusivas do dono do monstrinho
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('monstro'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const pet = petRepo.getPet(ownerId);
    if (!pet) {
      return interaction.reply({
        content: '🥚 Use `/monstro` para adotar o seu monstrinho primeiro!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'explore') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({
          content: '🥚 Ovos ainda não podem sair para explorar! Cuide dele até chocar no Nível 2.',
          flags: MessageFlags.Ephemeral,
        });
      }
      const now = Date.now();
      const lastExp = exploreCooldown.get(ownerId) || 0;
      if (now - lastExp < 45_000) {
        const secs = Math.ceil((45_000 - (now - lastExp)) / 1000);
        return interaction.reply({
          content: `🗺️ **${pet.name}** acabou de voltar de uma expedição! Aguarde **${secs}s** para explorar de novo.`,
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      cancelActivityTimer(ownerId);
      stopLiveSync(ownerId);
      return interaction.editReply(buildExploreMenuPayload(client, interaction.user, pet, interaction.guildId));
    }

    if (action === 'play') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({
          content: '🥚 Ovos ainda não brincam! Use **🔥 Aquecer** ou **🎵 Cantar** até chocar no Nível 2.',
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      cancelActivityTimer(ownerId);
      stopLiveSync(ownerId);
      return interaction.editReply(buildPlayMenuPayload(client, interaction.user, pet));
    }

    if (action === 'feed_menu') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({
          content: '🥚 Ovos ainda não comem! Use **🔥 Aquecer Ovo** ou **🎵 Cantar** até ele chocar no Nível 2.',
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      cancelActivityTimer(ownerId);
      stopLiveSync(ownerId);
      return interaction.editReply(buildFeedPayload(client, interaction.user, pet));
    }

    if (action === 'wardrobe') {
      if (pet.stage.key === 'ovo') {
        return interaction.reply({
          content: '🥚 O Guarda-Roupa e a Decoração do Quarto desbloqueiam assim que o ovo chocar no **Nível 2**!',
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      cancelActivityTimer(ownerId);
      stopLiveSync(ownerId);
      return interaction.editReply(buildWardrobePayload(client, interaction.user, pet, extra || 'visual'));
    }

    if (action === 'wardrobe_clear') {
      await interaction.deferUpdate();
      cancelActivityTimer(ownerId);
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
        return interaction.reply({
          content: '🥚 A Feira da Vila desbloqueia assim que o ovo chocar no **Nível 2**!',
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferUpdate();
      cancelActivityTimer(ownerId);
      stopLiveSync(ownerId);
      return interaction.editReply(
        buildShopPayload(client, interaction.user, pet, interaction.guildId, extra || 'comida')
      );
    }

    if (action === 'info') {
      const g = PET_GENDERS[pet.gender] || PET_GENDERS.macho;
      const p = PET_PERSONALITIES[pet.personality] || PET_PERSONALITIES.guardiao;
      const c = PET_COLORS[pet.color] || PET_COLORS.azul;
      const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Registro Oficial da Vila do Zelo' })
        .setTitle(`📜 Pergaminho do Morador • ${pet.name}`)
        .addFields(
          { name: 'Estágio', value: `${pet.stage.title} (\`Nv.${pet.level}\`)`, inline: true },
          { name: 'Gênero & Pelagem', value: `${g.emoji} ${g.label} • ${c.emoji} ${c.label}`, inline: true },
          { name: 'Personalidade', value: `${p.emoji} **${p.label}** (*${p.bonus}*)`, inline: false },
          { name: 'Histórico na Vila', value: `✨ XP: \`${pet.xp}/${pet.next_level_xp}\` • 💙 Cuidados: \`${pet.total_care}\` • 🏆 Duelos vencidos: \`${pet.wins}\``, inline: false },
          {
            name: '🏡 Trajes & Chalé Equipados',
            value: [
              `👑 Chapéu: **${resolveEquippedLabel('hat', pet.equipped_hat)}**  •  🧥 Traje: **${resolveEquippedLabel('outfit', pet.equipped_outfit)}**  •  🥽 Óculos: **${resolveEquippedLabel('eyewear', pet.equipped_eyewear)}**`,
              `🗺️ Lugar: **${resolveEquippedLabel('bg', pet.equipped_bg)}**  •  🪵 Móvel: **${resolveEquippedLabel('decor', pet.equipped_decor)}**  •  🧸 Companheiro: **${resolveEquippedLabel('toy', pet.equipped_toy)}**`,
            ].join('\n'),
            inline: false,
          }
        );

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (action === 'rank') {
      const top = petRepo.getTopPets(10);
      const lines = top.map(
        (p, i) =>
          `${medalhaPosicao(i + 1)} **${p.name}** (${p.stage.title}) — \`Nv.${p.level}\` • 🏆 \`${p.wins}\` vitórias • <@${p.user_id}>`
      );
      const embed = criarCartao(client, { cor: 'ouro' })
        .setTitle('🏆 Ranking Global de Monstrinhos')
        .setDescription(lines.length ? lines.join('\n') : 'Nenhum monstrinho criado ainda.');

      return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
    }

    if (action === 'send_dm') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const dmPayload = buildPetPayload(client, interaction.user, pet, {
          viewerId: ownerId,
          action: 'idle',
          notice: '📩 Modo Privado ativado! Cuide do seu monstrinho por aqui quando quiser.',
          isDM: true,
        });
        await interaction.user.send(dmPayload);
        return interaction.editReply({
          content: '📩 Enviei o painel interativo do seu monstrinho na sua **DM**! Confira suas mensagens diretas.',
        });
      } catch {
        return interaction.editReply({
          content: '❌ Não consegui enviar DM para você. Ative "Permitir mensagens diretas de membros do servidor" nas configurações do Discord.',
        });
      }
    }

    // Ações com renderização de GIF animado -> deferUpdate primeiro
    await interaction.deferUpdate();
    cancelActivityTimer(ownerId);

    let animAction = 'idle';
    let notice = null;
    let sceneCaption = null;

    if (action === 'wake_hibernate') {
      const res = petRepo.wakeFromHibernation(ownerId);
      if (res?.pet) {
        const hrsText = res.hoursHibernated > 0 ? ` depois de **${res.hoursHibernated}h** hibernando` : '';
        const wakeNotice = `🔥 **${res.pet.name}** acordou da hibernação${hrsText} morrendo de saudade! Status recuperados parcialmente e \`+18 XP\`. Que tal dar um lanche agora?`;
        const scenePayload = buildActivityScenePayload(client, res.pet, {
          action: 'pet',
          caption: `🔥 **${res.pet.name}** saiu da toca quentinha espreguiçando feliz em te ver...`,
        });
        await interaction.editReply(scenePayload);
        scheduleReturnToRoom(interaction, client, interaction.user, ownerId, wakeNotice, isDM, 3500);
        return;
      }
    }

    if (action === 'drive_home') {
      const updatedPet = petRepo.getPet(ownerId);
      const scenePayload = buildActivityScenePayload(client, updatedPet, {
        action: 'drive_home',
        caption: `🪵 **${updatedPet.name}** subiu na charrete da **Vila do Zelo** voltando da feira para o chalé...`,
      });
      await interaction.editReply(scenePayload);
      scheduleReturnToRoom(
        interaction,
        client,
        interaction.user,
        ownerId,
        `🏡 **${updatedPet.name}** chegou ao chalé trazendo as compras da Feira da Vila!`,
        isDM,
        3500
      );
      return;
    }

    if (action === 'warm') {
      const res = petRepo.addXpAndStats(ownerId, {
        energy: 15,
        happiness: 10,
        xp: 28,
        careInc: true,
      });
      animAction = 'pet';
      notice = res.evolved
        ? `🐣🎉 **O OVO CHOCOU!** **${res.pet.name}** nasceu como **${res.pet.stage.title}**! Agora você já pode alimentar, brincar, dar banho e decorar o quarto!`
        : `🔥 Você aqueceu o ninho de **${res.pet.name}**! O ovo deu uma mexidinha... \`+28 XP\``;
    } else if (action === 'sing') {
      const res = petRepo.addXpAndStats(ownerId, {
        happiness: 16,
        xp: 22,
        careInc: true,
      });
      animAction = 'pet';
      notice = res.evolved
        ? `🐣🎉 **O OVO CHOCOU!** **${res.pet.name}** nasceu ouvindo sua música como **${res.pet.stage.title}**!`
        : `🎵 Você cantou para **${res.pet.name}**! O ovo brilhou suavemente... \`+22 XP\``;
    } else if (action === 'explore_go') {
      const dest = EXPLORE_DESTINATIONS[extra] || EXPLORE_DESTINATIONS.floresta;
      if (pet.energy < dest.minEnergy) {
        notice = `🥱 **Sem energia para ir à ${dest.title}!** Coloque seu monstrinho para **Dormir** antes da expedição.`;
      } else {
        const now = Date.now();
        const lastExp = exploreCooldown.get(ownerId) || 0;
        if (now - lastExp < 45_000) {
          const secs = Math.ceil((45_000 - (now - lastExp)) / 1000);
          notice = `🗺️ **${pet.name}** acabou de voltar de uma expedição! Aguarde **${secs}s** para explorar de novo.`;
        } else {
          exploreCooldown.set(ownerId, now);
          const econGuild = resolveEconomyGuildId(interaction.guildId, pet);
          const [minC, maxC] = dest.coinRange;
          const coins = minC + Math.floor(Math.random() * (maxC - minC + 1));
          economyRepo.addWallet(econGuild, ownerId, coins);

          let rewardLine = `voltou da **${dest.title}** com **+${coins} moedas**!`;
          if (Math.random() < dest.foodChance) {
            const foodId = dest.foodPool[Math.floor(Math.random() * dest.foodPool.length)];
            const foodItem = PET_SHOP[foodId];
            if (foodItem) {
              petRepo.addInventoryItem(ownerId, foodId, 1);
              rewardLine = `achou **1x ${foodItem.emoji} ${foodItem.name}** e **+${coins} moedas** na **${dest.title}**! ✨`;
            }
          }

          const res = petRepo.addXpAndStats(ownerId, {
            ...dest.effects,
            careInc: true,
          });
          animAction = dest.action;
          sceneCaption = dest.caption(res.pet.name);
          notice = `${dest.emoji} **${res.pet.name}** ${rewardLine} \`+${dest.effects.xp} XP\`${res.evolved ? `\n✨ **EVOLUIU PARA ${res.pet.stage.title}!**` : res.leveledUp ? `\n🎉 **Subiu para o Nível ${res.pet.level}!**` : ''}`;
        }
      }
    } else if (action === 'play_go') {
      const game = PLAY_ACTIVITIES[extra] || PLAY_ACTIVITIES.futebol;
      if (pet.energy < game.minEnergy) {
        notice = '🥱 **Sem energia!** Coloque seu monstrinho para **Dormir** ou dê uma Poção antes de brincar.';
      } else {
        const res = petRepo.addXpAndStats(ownerId, {
          ...game.effects,
          careInc: true,
        });
        const econGuild = resolveEconomyGuildId(interaction.guildId, pet);
        if (game.coins > 0) {
          economyRepo.addWallet(econGuild, ownerId, game.coins);
        }
        animAction = game.action;
        sceneCaption = game.caption(res.pet.name);
        notice = `${game.notice(res.pet.name)}${res.evolved ? `\n✨ **EVOLUIU PARA ${res.pet.stage.title}!**` : res.leveledUp ? `\n🎉 **Subiu para o Nível ${res.pet.level}!**` : ''}`;
      }
    } else if (action === 'bath') {
      const res = petRepo.addXpAndStats(ownerId, {
        hygiene: 38,
        happiness: 10,
        energy: -5,
        xp: 14,
        careInc: true,
      });
      animAction = 'bath';
      sceneCaption = `♨️ **${res.pet.name}** está relaxando na tina quentinha das Termas da Vila...`;
      notice = `♨️ **${res.pet.name}** saiu das Termas limpinho e perfumado! \`+14 XP\`${res.evolved ? `\n✨ **EVOLUIU PARA ${res.pet.stage.title}!**` : ''}`;
    } else if (action === 'sleep') {
      const nextSleep = !pet.is_sleeping;
      const res = petRepo.addXpAndStats(ownerId, {
        is_sleeping: nextSleep,
        energy: nextSleep ? 15 : 0,
        xp: nextSleep ? 6 : 0,
      });
      animAction = nextSleep ? 'sleep' : 'idle';
      notice = nextSleep
        ? `🌙 **${res.pet.name}** se enrolou na colcha de retalhos do chalé à luz de velas!`
        : `☀️ **${res.pet.name}** acordou no chalé cheio de disposição!`;
    } else if (action === 'pet') {
      const wasSleeping = Boolean(pet.is_sleeping);
      const xpGain = pet.stage.key === 'ovo' ? 18 : 10;
      const res = petRepo.addXpAndStats(ownerId, {
        happiness: 14,
        energy: wasSleeping ? 8 : 0,
        xp: xpGain,
        careInc: true,
      });

      if (wasSleeping && res.pet.stage.key !== 'ovo') {
        animAction = 'sleep_pet';
        sceneCaption = `💤💙 Você fez carinho em **${res.pet.name}** enquanto ele dormia... ele sorriu no sono!`;
        notice = `💤💙 **Soninho Bom!** **${res.pet.name}** sorriu dormindo e ganhou **+8% de energia extra** + \`+${xpGain} XP\`!`;
      } else {
        animAction = 'pet';
        if (res.pet.stage.key !== 'ovo') {
          sceneCaption = `💙 **${res.pet.name}** está recebendo carinho...`;
        }
        notice = res.evolved
          ? `🐣🎉 **${res.pet.name} EVOLUIU PARA ${res.pet.stage.title}!** Novas ações foram desbloqueadas!`
          : `💙 **${res.pet.name}** adorou o carinho! \`+${xpGain} XP\``;
      }
    }

    const updatedPet = petRepo.getPet(ownerId);

    // Se for uma atividade temporária (banho, brincar, explorar, carinho), exibe cena limpa e depois volta ao quarto!
    if (sceneCaption) {
      const scenePayload = buildActivityScenePayload(client, updatedPet, {
        action: animAction,
        caption: sceneCaption,
      });
      await interaction.editReply(scenePayload);
      scheduleReturnToRoom(interaction, client, interaction.user, ownerId, notice, isDM, 4500);
      return;
    }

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
