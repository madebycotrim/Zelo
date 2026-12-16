const { MessageFlags } = require('discord.js');
const petRepo = require('../../database/repositories/petRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const { PET_SHOP } = require('../../utils/petCatalog');
const { formatarMoedas } = require('../../utils/ui');
const {
  getDraft,
  cancelActivityTimer,
  resolveEconomyGuildId,
  buildAdoptPayload,
  buildPetPayload,
  buildActivityScenePayload,
  scheduleReturnToRoom,
  scheduleReturnToKitchen,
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

    // 1. Assistente de Adoção (prévia em tempo real)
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

    // 2. Alimentar
    if (action === 'eat') {
      await interaction.deferUpdate();
      let deltas = { hunger: 12, happiness: 4, xp: 5, careInc: true };
      let foodName = 'Petisco Básico';

      if (value !== 'free_snack') {
        const item = PET_SHOP[value];
        if (!item || !petRepo.consumeInventoryItem(ownerId, value)) {
          return interaction.editReply(
            buildPetPayload(client, interaction.user, pet, {
              viewerId: ownerId,
              notice: '❌ Você não tem mais essa comida na mochila! Compre na Loja.',
              isDM,
            })
          );
        }
        foodName = `${item.emoji} ${item.name}`;
        deltas = { ...item.effects, careInc: true };
        if (pet.personality === 'guloso') {
          deltas.happiness = Math.round((deltas.happiness || 0) * 1.15);
        }
      }

      const res = petRepo.addXpAndStats(ownerId, { ...deltas, is_sleeping: false });
      const levelNote = res.evolved
        ? `\n✨ **EVOLUIU PARA ${res.pet.stage.title}!**`
        : res.leveledUp
        ? `\n🎉 **Subiu para o Nível ${res.pet.level}!**`
        : '';

      cancelActivityTimer(ownerId);
      const scenePayload = buildActivityScenePayload(client, res.pet, {
        action: 'eat',
        foodId: value,
        caption: `🔥 **${res.pet.name}** está saboreando **${foodName}** na cozinha do chalé...`,
      });
      await interaction.editReply(scenePayload);

      // Se a fome ainda está < 100%, continua na cozinha para servir mais sem precisar voltar ao chalé!
      if (res.pet.hunger < 100) {
        const kitchenNotice = `😋 **${res.pet.name}** comeu **${foodName}**! Ainda cabe mais um pouquinho — escolha abaixo ou clique em **Voltar ao Chalé**.${levelNote}`;
        scheduleReturnToKitchen(interaction, client, interaction.user, ownerId, kitchenNotice, 2800);
      } else {
        const fullNotice = `🍖 **${res.pet.name}** terminou de comer **${foodName}** no fogão a lenha e ficou de barriguinha cheia (**100%**)!${levelNote}`;
        scheduleReturnToRoom(interaction, client, interaction.user, ownerId, fullNotice, isDM, 3500);
      }
      return;
    }

    // 3. Equipar cosmético / cor / cenário no Guarda-Roupa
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
      return interaction.editReply(
        buildWardrobePayload(client, interaction.user, updated, extra || 'visual')
      );
    }

    // 4. Comprar item na Loja
    if (action === 'buy') {
      const item = PET_SHOP[value];
      if (!item) return;

      if (item.category !== 'comida' && petRepo.hasItem(ownerId, item.id)) {
        return interaction.reply({
          content: `✅ Você já possui **${item.name}**! Equipe no **👕 Guarda-Roupa**.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      const econGuild = resolveEconomyGuildId(interaction.guildId, pet);
      const paid = economyRepo.spendWallet(econGuild, ownerId, item.price);
      if (!paid) {
        return interaction.reply({
          content: `💸 Saldo insuficiente! Você precisa de **${formatarMoedas(item.price)}** na carteira (use \`/diario\`, \`/trabalhar\` ou \`/missoes\`).`,
          flags: MessageFlags.Ephemeral,
        });
      }

      petRepo.addInventoryItem(ownerId, item.id, 1);

      // Se for cosmético, já equipa automaticamente para gratificação instantânea!
      if (item.category !== 'comida' && item.slot && item.visual) {
        const patch = {};
        if (item.slot === 'hat') patch.equipped_hat = item.visual;
        if (item.slot === 'outfit') patch.equipped_outfit = item.visual;
        if (item.slot === 'eyewear') patch.equipped_eyewear = item.visual;
        if (item.slot === 'bg') patch.equipped_bg = item.visual;
        if (item.slot === 'color') patch.color = item.visual;
        if (item.slot === 'decor') patch.equipped_decor = item.visual;
        if (item.slot === 'toy') patch.equipped_toy = item.visual;
        petRepo.setAppearance(ownerId, patch);
      }

      await interaction.deferUpdate();
      await interaction.editReply(
        buildShopPayload(client, interaction.user, petRepo.getPet(ownerId), interaction.guildId, extra || 'comida')
      );

      return interaction.followUp({
        content:
          item.category === 'comida'
            ? `⛺ Você comprou **${item.emoji} ${item.name}** na Feira da Vila! Vá em **🍲 Comer** para servir no fogão a lenha.`
            : `⛺ Você comprou e equipou **${item.emoji} ${item.name}** na Feira da Vila! Veja o visual ao vivo ou clique em **🪵 Voltar ao Chalé**!`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
