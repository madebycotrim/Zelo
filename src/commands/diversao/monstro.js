const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const petRepo = require('../../database/repositories/petRepo');
const { criarCartao, medalhaPosicao } = require('../../utils/ui');
const {
  buildAdoptPayload,
  buildPetPayload,
  buildPetProfilePayload,
  buildPetHelpPayload,
  startLiveSync,
} = require('../../utils/petUI');
const { sendPetAsWebhook } = require('../../utils/petWebhook');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('monstro')
    .setDescription('Crie, vista e cuide do seu monstrinho animado (servidor e DM)!')
    .addSubcommand((sub) =>
      sub
        .setName('abrir')
        .setDescription('Abre seu monstrinho ou visita o de outro membro')
        .addUserOption((opt) =>
          opt
            .setName('usuario')
            .setDescription('Opcional: visite o monstrinho de outro membro para carinho, co-op ou duelo')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('perfil')
        .setDescription('Veja a ficha completa, conquistas, truques, amigos e classe do monstrinho')
        .addUserOption((opt) =>
          opt
            .setName('usuario')
            .setDescription('Opcional: ver o perfil do monstrinho de outro membro')
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('ranking').setDescription('Ver o Top 10 global de monstrinhos')
    )
    .addSubcommand((sub) =>
      sub.setName('ajuda').setDescription('Ver o guia completo de todas as funções do monstrinho')
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand(false) || 'abrir';
    const isDM = !interaction.guild;

    if (sub === 'ajuda') {
      const help = buildPetHelpPayload(client, interaction.user.id, isDM);
      return interaction.reply({ ...help, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'ranking') {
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

    if (sub === 'perfil') {
      const targetUser = interaction.options.getUser('usuario') || interaction.user;
      const isSelf = targetUser.id === interaction.user.id;
      const pet = petRepo.getPet(targetUser.id);
      if (!pet) {
        return interaction.reply({
          content: isSelf
            ? '🥚 Você ainda não adotou um monstrinho! Use `/monstro abrir` primeiro.'
            : `🥚 **${targetUser.username}** ainda não adotou um monstrinho!`,
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferReply({ flags: isSelf ? MessageFlags.Ephemeral : undefined });
      return interaction.editReply(buildPetProfilePayload(client, targetUser, pet, isSelf));
    }

    // Subcomando 'abrir' (padrão)
    const targetUser = interaction.options.getUser('usuario') || interaction.user;
    const isSelf = targetUser.id === interaction.user.id;
    const pet = petRepo.getPet(targetUser.id);

    if (!pet) {
      await interaction.deferReply();
      if (!isSelf) {
        return interaction.editReply({
          content: `🥚 **${targetUser.username}** ainda não adotou um monstrinho! Avise para usar \`/monstro abrir\`.`,
        });
      }
      const payload = buildAdoptPayload(client, interaction.user);
      return interaction.editReply(payload);
    }

    if (isSelf && interaction.guild) {
      petRepo.updateLastGuild(interaction.user.id, interaction.guild.id);
    }

    const payload = buildPetPayload(client, targetUser, pet, {
      viewerId: interaction.user.id,
      action: isSelf ? (pet.is_sleeping ? 'sleep' : 'idle') : 'visit',
      isDM,
    });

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
        if (isSelf) {
          startLiveSync(webhookMsg, client, targetUser, targetUser.id, false);
        }
        return webhookMsg;
      }

      const fallbackMsg = await interaction.channel.send(payload).catch(() => null);
      if (fallbackMsg) {
        await interaction.deleteReply().catch(() => {});
        if (isSelf) {
          startLiveSync(fallbackMsg, client, targetUser, targetUser.id, false);
        }
        return fallbackMsg;
      }
      return interaction.editReply(payload);
    }

    await interaction.deferReply();
    const sentMsg = await interaction.editReply(payload);
    if (isSelf) {
      startLiveSync(sentMsg, client, targetUser, targetUser.id, isDM);
    }
    return sentMsg;
  },
};
