const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const petRepo = require('../../database/repositories/petRepo');
const { criarCartao, medalhaPosicao } = require('../../utils/ui');
const {
  buildAdoptPayload,
  buildPetPayload,
  buildPetHelpPayload,
  startLiveSync,
} = require('../../utils/petUI');
const { sendPetAsWebhook } = require('../../utils/petWebhook');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('monstro')
    .setDescription('Crie, vista e cuide do seu monstrinho animado (servidor e DM)!')
    .addStringOption((opt) =>
      opt
        .setName('acao')
        .setDescription('Opcional: ver guia de funções, ranking ou abrir no privado.')
        .addChoices(
          { name: '📖 Ajuda (ver todas as funções)', value: 'ajuda' },
          { name: '🏆 Ranking Global de Monstrinhos', value: 'ranking' },
          { name: '📩 Enviar no Privado (DM)', value: 'privado' }
        )
        .setRequired(false)
    )
    .addUserOption((opt) =>
      opt
        .setName('usuario')
        .setDescription('Visite o monstrinho de outro membro para fazer carinho ou duelar')
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const acao = interaction.options.getString('acao');
    const isDM = !interaction.guild;

    if (acao === 'ajuda') {
      const help = buildPetHelpPayload(client, interaction.user.id, isDM);
      return interaction.reply({ ...help, flags: MessageFlags.Ephemeral });
    }

    if (acao === 'ranking') {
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

    if (acao === 'privado') {
      const myPet = petRepo.getPet(interaction.user.id);
      if (!myPet) {
        return interaction.reply({
          content: '🥚 Você ainda não tem um monstrinho! Use `/monstro` primeiro para adotar o seu.',
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const dmPayload = buildPetPayload(client, interaction.user, myPet, {
          viewerId: interaction.user.id,
          action: myPet.is_sleeping ? 'sleep' : 'idle',
          notice: '📩 Modo Privado ativado! Cuide do seu monstrinho por aqui quando quiser.',
          isDM: true,
        });
        await interaction.user.send(dmPayload);
        return interaction.editReply({
          content: '📩 Enviei o painel interativo do seu monstrinho na sua **DM**!',
        });
      } catch {
        return interaction.editReply({
          content: '❌ Não consegui enviar DM. Ative "Permitir mensagens diretas de membros do servidor" no Discord.',
        });
      }
    }

    const targetUser = interaction.options.getUser('usuario') || interaction.user;
    const isSelf = targetUser.id === interaction.user.id;
    const pet = petRepo.getPet(targetUser.id);

    // Antes de adotar: aparece como Zelo guiando a adoção!
    if (!pet) {
      await interaction.deferReply();
      if (!isSelf) {
        return interaction.editReply({
          content: `🥚 **${targetUser.username}** ainda não adotou um monstrinho! Avise para usar \`/monstro\`.`,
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

    // No servidor: envia com o NOME e FOTO PIXEL-ART do próprio monstro via Webhook!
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

      // Fallback se o servidor não deu permissão "Gerenciar Webhooks" ao Zelo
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

    // Na DM: o Discord não suporta webhooks, então responde normalmente pelo Zelo
    await interaction.deferReply();
    const sentMsg = await interaction.editReply(payload);
    if (isSelf) {
      startLiveSync(sentMsg, client, targetUser, targetUser.id, isDM);
    }
    return sentMsg;
  },
};
