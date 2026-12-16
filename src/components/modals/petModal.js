const { MessageFlags } = require('discord.js');
const petRepo = require('../../database/repositories/petRepo');
const { getDraft, adoptDrafts, buildPetPayload, startLiveSync } = require('../../utils/petUI');
const { sendPetAsWebhook } = require('../../utils/petWebhook');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'pet_mod:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const action = parts[1];
    const ownerId = parts[2];

    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('monstro'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const name = interaction.fields.getTextInputValue('pet_name').trim();
    if (name.length < 2) {
      return interaction.reply({
        content: '❌ Informe um nome com pelo menos 2 letras.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const isDM = !interaction.guild;

    if (action === 'create') {
      const draft = getDraft(ownerId);
      const pet = petRepo.createPet({
        userId: ownerId,
        guildId: interaction.guildId || null,
        name,
        gender: draft.gender,
        color: draft.color,
        personality: draft.personality,
      });
      adoptDrafts.delete(ownerId);

      const payload = buildPetPayload(client, interaction.user, pet, {
        viewerId: ownerId,
        action: 'pet',
        notice: `🥚 **${pet.name}** chegou! Você ganhou **2x 🍎 Maçã Crocante** de boas-vindas. Cuide dele para o ovo chocar no Nível 2!`,
        isDM,
      });

      // Ao adotar no servidor: sai o Zelo e entra o próprio monstrinho (nome + foto)!
      if (!isDM && interaction.channel) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const webhookMsg = await sendPetAsWebhook({
          channel: interaction.channel,
          client,
          pet,
          payload,
          interaction,
        });
        if (webhookMsg) {
          await interaction.message?.delete().catch(() => {});
          startLiveSync(webhookMsg, client, interaction.user, ownerId, false);
          return webhookMsg;
        }
        if (interaction.message) {
          const edited = await interaction.message.edit(payload).catch(() => null);
          await interaction.deleteReply().catch(() => {});
          if (edited) startLiveSync(edited, client, interaction.user, ownerId, false);
          return edited;
        }
        return interaction.editReply(payload);
      }

      await interaction.deferUpdate();
      const updatedMsg = await interaction.editReply(payload);
      startLiveSync(updatedMsg, client, interaction.user, ownerId, isDM);
      return updatedMsg;
    }

    if (action === 'rename') {
      const updated = petRepo.setAppearance(ownerId, { name });
      const payload = buildPetPayload(client, interaction.user, updated, {
        viewerId: ownerId,
        action: 'pet',
        notice: `✏️ Seu monstrinho agora se chama **${updated.name}**!`,
        isDM,
      });

      // Se estava em webhook, recria a mensagem com o NOVO nome de perfil no Discord!
      if (!isDM && interaction.channel && interaction.message?.webhookId) {
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const webhookMsg = await sendPetAsWebhook({
          channel: interaction.channel,
          client,
          pet: updated,
          payload,
          interaction,
        });
        if (webhookMsg) {
          await interaction.message?.delete().catch(() => {});
          startLiveSync(webhookMsg, client, interaction.user, ownerId, false);
          return webhookMsg;
        }
      }

      await interaction.deferUpdate();
      const updatedMsg = await interaction.editReply(payload);
      startLiveSync(updatedMsg, client, interaction.user, ownerId, isDM);
      return updatedMsg;
    }
  },
};
