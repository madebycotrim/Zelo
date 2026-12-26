const { Events, EmbedBuilder } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const economyRepo = require('../database/repositories/economyRepo');
const { sendLog } = require('../utils/logger');

module.exports = {
  name: Events.GuildMemberUpdate,

  async execute(oldMember, newMember) {
    if (!newMember.guild || newMember.user.bot) return;
    const settings = guildRepo.getSettings(newMember.guild.id);

    // 0. Recompensa de Impulso do Servidor (Nitro Boost)
    if (!oldMember.premiumSince && newMember.premiumSince) {
      const reward = Math.max(0, Number(settings.boost_reward_coins) || 0);
      if (reward > 0) {
        economyRepo.addWallet(newMember.guild.id, newMember.id, reward);
      }
      if (settings.boost_channel_id) {
        const ch = await newMember.guild.channels.fetch(settings.boost_channel_id).catch(() => null);
        if (ch && ch.isTextBased()) {
          const customText = (settings.boost_message || '').trim();
          const desc = (
            customText ||
            `🚀 Muito obrigado, {membro}! Você acabou de impulsionar **{servidor}**!${reward > 0 ? `\n\n🎁 Recompensa entregue: **+${reward.toLocaleString('pt-BR')} moedas** na sua carteira!` : ''}`
          )
            .replace(/\{membro\}/gi, `${newMember.user}`)
            .replace(/\{usuario\}/gi, newMember.user.username)
            .replace(/\{servidor\}/gi, newMember.guild.name)
            .replace(/\{moedas\}/gi, reward.toLocaleString('pt-BR'));

          const boostEmbed = new EmbedBuilder()
            .setColor(0xf47fff)
            .setTitle('🚀 Novo Impulso no Servidor!')
            .setThumbnail(newMember.user.displayAvatarURL({ size: 256 }))
            .setDescription(desc)
            .setFooter({ text: `Total de impulsos: ${newMember.guild.premiumSubscriptionCount || 1}` })
            .setTimestamp();

          await ch.send({ embeds: [boostEmbed] }).catch(() => null);
        }
      }
    }

    if (!settings.log_members_enabled) return;

    // 1. Mudança de Apelido
    if (oldMember.nickname !== newMember.nickname) {
      const nickEmbed = new EmbedBuilder()
        .setColor(0x6d8cff)
        .setTitle('🏷️ Apelido Alterado')
        .setThumbnail(newMember.user.displayAvatarURL({ size: 128 }))
        .addFields(
          { name: 'Membro', value: `${newMember.user} (\`${newMember.id}\`)`, inline: false },
          { name: 'Antes', value: oldMember.nickname || '`Sem apelido`', inline: true },
          { name: 'Depois', value: newMember.nickname || '`Sem apelido`', inline: true }
        )
        .setTimestamp();
      await sendLog(newMember.guild, nickEmbed);
    }

    // 2. Cargos Adicionados ou Removidos
    const added = newMember.roles.cache.filter((r) => !oldMember.roles.cache.has(r.id));
    const removed = oldMember.roles.cache.filter((r) => !newMember.roles.cache.has(r.id));

    if (added.size > 0 || removed.size > 0) {
      const fields = [{ name: 'Membro', value: `${newMember.user} (\`${newMember.id}\`)`, inline: false }];
      if (added.size > 0) {
        fields.push({ name: '➕ Cargos Adicionados', value: [...added.values()].join(', '), inline: false });
      }
      if (removed.size > 0) {
        fields.push({ name: '➖ Cargos Removidos', value: [...removed.values()].join(', '), inline: false });
      }

      const roleEmbed = new EmbedBuilder()
        .setColor(0xe8be6b)
        .setTitle('🎭 Cargos do Membro Atualizados')
        .setThumbnail(newMember.user.displayAvatarURL({ size: 128 }))
        .addFields(fields)
        .setTimestamp();
      await sendLog(newMember.guild, roleEmbed);
    }
  },
};
