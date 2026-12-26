const { MessageFlags } = require('discord.js');
const petRepo = require('../../database/repositories/petRepo');
const { formatUnlockedBanner, checkAndUnlockAchievements } = require('../../utils/petProgression');
const { performFeed, performForge, performShopBuy } = require('../../utils/petEngine');
const {
  getDraft,
  startLiveSync,
  buildAdoptPayload,
  buildPetPayload,
  buildFeedPayload,
  buildForgePayload,
  buildWardrobePayload,
  buildShopPayload,
} = require('../../utils/petUI');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'pet_sel:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const action = parts[1];
    const ownerId = parts[2];
    const extra = parts[3] || '';
    const value = interaction.values[0];
    const isDM = !interaction.guild;

    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('monstro'),
        flags: MessageFlags.Ephemeral,
      });
    }

    // 1. Assistente de Adoção
    if (action === 'draft_gender' || action === 'draft_color' || action === 'draft_pers') {
      await interaction.deferUpdate();
      const draft = getDraft(ownerId);
      if (action === 'draft_gender') draft.gender = value;
      if (action === 'draft_color') draft.color = value;
      if (action === 'draft_pers') draft.personality = value;
      return interaction.editReply(buildAdoptPayload(client, interaction.user));
    }

    const pet = petRepo.getPet(ownerId);
    if (!pet) {
      return interaction.reply({
        content: '🥚 Adote seu monstrinho primeiro usando `/monstro`!',
        flags: MessageFlags.Ephemeral,
      });
    }

    // 2. Alimentar (instantâneo, sem espera travada!)
    if (action === 'eat') {
      await interaction.deferUpdate();
      const res = performFeed(ownerId, value, interaction.guildId);
      if (!res.ok) {
        return interaction.editReply(
          buildFeedPayload(client, interaction.user, pet, {
            notice: `❌ ${res.error}`,
          })
        );
      }

      if (res.pet.hunger < 95) {
        return interaction.editReply(
          buildFeedPayload(client, interaction.user, res.pet, {
            notice: res.message,
            action: 'eat',
            foodId: res.foodId,
          })
        );
      }

      const payload = buildPetPayload(client, interaction.user, res.pet, {
        viewerId: ownerId,
        action: 'eat',
        foodId: res.foodId,
        notice: `${res.message} · 🎉 Barriguinha cheia!`,
        isDM,
      });
      const updatedMsg = await interaction.editReply(payload);
      startLiveSync(updatedMsg, client, interaction.user, ownerId, isDM);
      return updatedMsg;
    }

    // 3. Forjar item exclusivo na Oficina Estelar
    if (action === 'forge') {
      await interaction.deferUpdate();
      const res = performForge(ownerId, value, interaction.guildId);
      const updated = petRepo.getPet(ownerId);
      return interaction.editReply(
        buildForgePayload(client, interaction.user, updated, res.ok ? res.message : `❌ ${res.error}`)
      );
    }

    // 4. Equipar cosmético / cor / cenário
    if (action === 'equip') {
      await interaction.deferUpdate();
      const [slot, visual] = value.split(':');
      const patch = {};
      if (slot === 'hat') patch.equipped_hat = visual;
      if (slot === 'outfit') patch.equipped_outfit = visual;
      if (slot === 'eyewear') patch.equipped_eyewear = visual;
      if (slot === 'bg') patch.equipped_bg = visual;
      if (slot === 'color') patch.color = visual;
      if (slot === 'decor') patch.equipped_decor = visual;
      if (slot === 'toy') patch.equipped_toy = visual;

      const updated = petRepo.setAppearance(ownerId, patch);
      const econGuild = interaction.guildId || updated?.last_guild_id || 'global';
      const unlocked = checkAndUnlockAchievements(ownerId, econGuild);
      await interaction.editReply(buildWardrobePayload(client, interaction.user, updated, extra || 'visual'));
      if (unlocked.length) {
        await interaction.followUp({ content: formatUnlockedBanner(unlocked), flags: MessageFlags.Ephemeral });
      }
      return;
    }

    // 5. Comprar item no Bazar (motor unificado!)
    if (action === 'buy') {
      const res = performShopBuy(ownerId, value, interaction.guildId);
      if (!res.ok) {
        return interaction.reply({ content: res.error, flags: MessageFlags.Ephemeral });
      }

      const achBanner = formatUnlockedBanner(res.unlocked);
      await interaction.deferUpdate();
      await interaction.editReply(
        buildShopPayload(client, interaction.user, res.pet, interaction.guildId, extra || 'comida')
      );

      return interaction.followUp({
        content: res.message + (achBanner ? `\n${achBanner}` : ''),
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
