const { MessageFlags } = require('discord.js');
const zeloShopRepo = require('../../database/repositories/zeloShopRepo');
const guildRepo = require('../../database/repositories/guildRepo');
const mascotRepo = require('../../database/repositories/mascotRepo');
const missionRepo = require('../../database/repositories/missionRepo');
const { buildShopView } = require('../../commands/economia/loja');
const PERSONA = require('../../utils/persona');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  prefix: 'zelo_bag_use:',

  async execute(interaction, client) {
    const ownerId = interaction.customId.split(':')[1];
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('loja'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const itemKey = interaction.values[0];
    const item = zeloShopRepo.getItem(itemKey);

    if (!item || zeloShopRepo.hasItem(interaction.guildId, interaction.user.id, itemKey) <= 0) {
      return interaction.reply({
        content: '💙 Você não tem esse item na mochila no momento.',
        flags: MessageFlags.Ephemeral,
      });
    }

    let feedback = '';

    if (item.type === 'color') {
      zeloShopRepo.equipColor(interaction.guildId, interaction.user.id, item.value);
      feedback = `🎨 Prontinho! Equipei a cor **${item.name}** no seu \`/perfil\`!`;
    } else if (item.type === 'title') {
      zeloShopRepo.equipTitle(interaction.guildId, interaction.user.id, item.value);
      feedback = `🏅 Show! Agora o título **${item.value}** aparece no topo do seu \`/perfil\`!`;
    } else if (item.key === 'xp_dobro') {
      zeloShopRepo.consumeItem(interaction.guildId, interaction.user.id, itemKey);
      const until = zeloShopRepo.activatePersonalXpBoost(
        interaction.guildId,
        interaction.user.id,
        60 * 60 * 1000
      );
      feedback = `⚡ **Poção 2x XP ativada!** Você vai ganhar o DOBRO de XP no chat até <t:${Math.floor(until / 1000)}:R>!`;
    } else if (item.key === 'amuleto_sorte') {
      zeloShopRepo.consumeItem(interaction.guildId, interaction.user.id, itemKey);
      zeloShopRepo.addLuckCharge(interaction.guildId, interaction.user.id);
      feedback = '🍀 **Amuleto da Estrela-Guia equipado!** Sua chance de vitória no próximo `/apostar` subiu para **65%**!';
    } else if (item.key === 'petisco_dourado') {
      zeloShopRepo.consumeItem(interaction.guildId, interaction.user.id, itemKey);
      // Aplica 3x ganho de petisco para subir +24% de felicidade!
      mascotRepo.interactMascot(interaction.guildId, 'snack');
      mascotRepo.interactMascot(interaction.guildId, 'snack');
      const mascot = mascotRepo.interactMascot(interaction.guildId, 'snack');
      missionRepo.markCareDone(interaction.guildId, interaction.user.id);

      const publicEmbed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Observatório do Zelo' })
        .setAuthor({
          name: 'Nhac! Biscoito Estelar Recebido!',
          iconURL: client.user.displayAvatarURL({ size: 128 }),
        })
        .setDescription(
          `🍪 ${interaction.user} trouxe um **Biscoito Estelar** para o Zelo no Observatório!\nMinha felicidade disparou para **${mascot.happiness}%** — obrigado demais!! 💙`
        );

      await interaction.channel.send({ embeds: [publicEmbed] }).catch(() => null);
      feedback = '🍪 Biscoito Estelar entregue! O Zelo agradeceu no chat!';
    } else if (item.key === 'festa_xp') {
      zeloShopRepo.consumeItem(interaction.guildId, interaction.user.id, itemKey);
      const settings = guildRepo.getSettings(interaction.guildId);
      const base = Math.max(Date.now(), settings.server_xp_boost_until || 0);
      const until = base + 15 * 60 * 1000;
      guildRepo.updateSettings(interaction.guildId, {
        server_xp_boost_until: until,
      });

      const festaEmbed = criarCartao(client, {
        cor: 'ouro',
        rodapeExtra: 'Observatório do Zelo • Aproveitem o chat!',
      })
        .setAuthor({
          name: '🌠 CHUVA DE ESTRELAS ATIVADA!',
          iconURL: client.user.displayAvatarURL({ size: 128 }),
        })
        .setThumbnail(interaction.user.displayAvatarURL({ size: 256 }))
        .setDescription(
          [
            `🌠 **${interaction.user} iluminou o Observatório com uma Chuva de Estrelas!**`,
            '',
            `⚡ **TODO O SERVIDOR** está ganhando **2x XP** em todas as mensagens até <t:${Math.floor(until / 1000)}:R>!`,
            'Bora movimentar a constelação e agradecer quem patrocinou o evento! 💙',
          ].join('\n')
        );

      const festaFiles = anexarTemaZelo(festaEmbed, 'festeiro');
      await interaction.channel
        .send({ embeds: [festaEmbed], files: festaFiles })
        .catch(() => null);
      feedback = '🌠 **Chuva de Estrelas ativada!** Todo o servidor está com **2x XP** por 15 minutos!';
    }

    const updatedView = buildShopView(
      client,
      interaction.guild,
      interaction.user,
      'mochila'
    );
    await interaction.message.edit(updatedView).catch(() => null);

    await interaction.reply({
      content: feedback,
      flags: MessageFlags.Ephemeral,
    });
  },
};
