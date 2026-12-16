const { Events, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const starboardRepo = require('../database/repositories/starboardRepo');
const mascotRepo = require('../database/repositories/mascotRepo');
const levelRepo = require('../database/repositories/levelRepo');
const { criarCartao } = require('../utils/ui');
const { emoji, matchesZeloEmoji } = require('../utils/emojis');

const STAR_THRESHOLD = 3;

// Cooldowns leves em memória para evitar spam de reações
const bookmarkCooldown = new Map();
const mascotLoveCooldown = new Map();
const applauseCooldown = new Map();

module.exports = {
  name: Events.MessageReactionAdd,

  async execute(reaction, user) {
    if (user.bot) return;

    if (reaction.partial) {
      await reaction.fetch().catch(() => null);
    }

    const message = reaction.message.partial
      ? await reaction.message.fetch().catch(() => null)
      : reaction.message;

    if (!message || !message.guild) return;

    const emojiName = reaction.emoji.name;
    const now = Date.now();

    // 1. 🔖 Salvar qualquer mensagem na DM (Bookmark)
    if (emojiName === '🔖') {
      const key = `${user.id}:${message.id}`;
      if (now - (bookmarkCooldown.get(key) || 0) < 10_000) return;
      bookmarkCooldown.set(key, now);

      const bookmarkEmbed = criarCartao(message.client, {
        cor: 'principal',
        rodapeExtra: `Salvo de ${message.guild.name}`,
      })
        .setAuthor({
          name: `🔖 Mensagem salva • ${message.author?.tag || 'Membro'}`,
          iconURL: message.author?.displayAvatarURL?.({ size: 128 }),
        })
        .setDescription(
          message.content
            ? message.content.slice(0, 2000)
            : '*(Mensagem sem texto — confira anexos ou embeds no link abaixo)*'
        )
        .addFields({
          name: '🔗 Origem',
          value: `[Ir para a mensagem em #${message.channel.name}](${message.url})`,
        });

      const firstImg = message.attachments.find((a) =>
        a.contentType?.startsWith('image/')
      );
      if (firstImg) bookmarkEmbed.setImage(firstImg.url);

      await user.send({ embeds: [bookmarkEmbed] }).catch(() => null);
      return;
    }

    // 2. ❌ Apagar mensagem do Zelo rapidamente (Admins / Gerenciar Mensagens)
    if (emojiName === '❌' && message.author?.id === message.client.user.id) {
      const member = await message.guild.members.fetch(user.id).catch(() => null);
      if (
        member &&
        (member.permissions.has(PermissionFlagsBits.ManageMessages) ||
          member.permissions.has(PermissionFlagsBits.Administrator))
      ) {
        await message.delete().catch(() => null);
      }
      return;
    }

    // 3. 💙 / :zelo_feliz: Carinho no Zelo por reação em qualquer mensagem dele
    if (
      message.author?.id === message.client.user.id &&
      (matchesZeloEmoji(reaction.emoji, 'feliz') || emojiName === '❤️')
    ) {
      const key = `${message.guild.id}:${user.id}`;
      if (now - (mascotLoveCooldown.get(key) || 0) >= 60_000) {
        mascotLoveCooldown.set(key, now);
        mascotRepo.addHappiness(message.guild.id, 2, 3);
        await message.react('✨').catch(() => null);
      }
      return;
    }

    // 4. 👏 / 🏆 Aplaudir mensagem de outro membro (+5 XP bônus, anti-auto-farm)
    if (
      (emojiName === '👏' || emojiName === '🏆') &&
      message.author &&
      !message.author.bot &&
      message.author.id !== user.id
    ) {
      const settings = guildRepo.getSettings(message.guild.id);
      if (settings.xp_enabled) {
        const key = `${message.guild.id}:${user.id}`;
        if (now - (applauseCooldown.get(key) || 0) >= 180_000) {
          applauseCooldown.set(key, now);
          levelRepo.addXp(message.guild.id, message.author.id, 5, now, 0);
          await message.react('✨').catch(() => null);
        }
      }
      return;
    }

    // 5. ⭐ Mural de Estrelas (Starboard)
    if (emojiName !== '⭐' || message.author?.bot) return;

    const settings = guildRepo.getSettings(message.guild.id);
    if (!settings.starboard_channel_id) return;

    // Evita loop infinito se reagirem dentro do próprio canal Starboard
    if (message.channelId === settings.starboard_channel_id) return;

    const count = reaction.count || 0;
    if (count < STAR_THRESHOLD) return;

    const starboardChannel = await message.guild.channels
      .fetch(settings.starboard_channel_id)
      .catch(() => null);
    if (!starboardChannel || !starboardChannel.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setAuthor({
        name: message.author.tag,
        iconURL: message.author.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        message.content
          ? message.content.slice(0, 2000)
          : '*(Mensagem sem texto)*'
      )
      .addFields({
        name: '🔗 Mensagem Original',
        value: `[Ir para a mensagem em #${message.channel.name}](${message.url})`,
      })
      .setFooter({ text: `Mural de Estrelas do Zelo • ID: ${message.id}` })
      .setTimestamp(message.createdTimestamp);

    const firstImage = message.attachments.find((a) =>
      a.contentType?.startsWith('image/')
    );
    if (firstImage) {
      embed.setImage(firstImage.url);
    }

    const headerText = `${emoji('festa')} ⭐ **${count}** | ${message.channel}`;
    const existing = starboardRepo.getPost(message.id);

    if (existing) {
      const starMsg = await starboardChannel.messages
        .fetch(existing.starboard_message_id)
        .catch(() => null);
      if (starMsg) {
        await starMsg.edit({ content: headerText, embeds: [embed] }).catch(() => null);
        return;
      }
    }

    const posted = await starboardChannel
      .send({ content: headerText, embeds: [embed] })
      .catch(() => null);

    if (posted) {
      starboardRepo.savePost(message.guild.id, message.id, posted.id);
      await posted.react('⭐').catch(() => null);
    }
  },
};
