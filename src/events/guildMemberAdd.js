const {
  Events,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const { sendLog } = require('../utils/logger');
const { criarCartao, anexarTemaZelo } = require('../utils/ui');
const { reactEmoji } = require('../utils/emojis');
const { syncMemberCounter } = require('../utils/memberCounter');

// Monitor de Anti-Raid: detecta 6+ entradas em menos de 15 segundos
const RAID_WINDOW_MS = 15_000;
const RAID_THRESHOLD = 6;
const joinTracker = new Map();
const lastRaidAlert = new Map();

module.exports = {
  name: Events.GuildMemberAdd,

  async execute(member) {
    const settings = guildRepo.getSettings(member.guild.id);

    // 0. Escudo Anti-Raid (detecção automática de entrada em massa)
    if (settings.antiraid_enabled) {
      const now = Date.now();
      const recent = (joinTracker.get(member.guild.id) || []).filter(
        (ts) => now - ts < RAID_WINDOW_MS
      );
      recent.push(now);
      joinTracker.set(member.guild.id, recent);

      const lastAlert = lastRaidAlert.get(member.guild.id) || 0;
      if (recent.length >= RAID_THRESHOLD && now - lastAlert > 60_000) {
        lastRaidAlert.set(member.guild.id, now);
        joinTracker.set(member.guild.id, []);

        if (settings.log_channel_id) {
          const logChannel = await member.guild.channels
            .fetch(settings.log_channel_id)
            .catch(() => null);

          if (logChannel && logChannel.isTextBased()) {
            const raidEmbed = criarCartao(member.client, {
              cor: 'perigo',
              rodapeExtra: 'Alerta de Emergência Anti-Raid',
            })
              .setAuthor({
                name: '🚨 POSSÍVEL RAID DETECTADO!',
                iconURL: member.client.user.displayAvatarURL({ size: 128 }),
              })
              .setDescription(
                [
                  `**${RAID_THRESHOLD} ou mais contas** entraram em menos de **15 segundos**!`,
                  '',
                  '> Clique no botão abaixo para trancar todos os canais de texto do servidor imediatamente.',
                ].join('\n')
              );

            const files = anexarTemaZelo(raidEmbed, 'guardiao');
            const row = new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId('raid_lockdown_now')
                .setLabel('Ativar Bloqueio Geral Agora')
                .setEmoji('🚨')
                .setStyle(ButtonStyle.Danger)
            );

            await logChannel
              .send({
                content: settings.staff_role_id
                  ? `🚨 <@&${settings.staff_role_id}> **Atenção imediata!**`
                  : '🚨 **Atenção Administradores!**',
                embeds: [raidEmbed],
                components: [row],
                files,
              })
              .catch(() => null);
          }
        }
      }
    }

    // 1. AutoRole
    if (settings.autorole_id) {
      const role = member.guild.roles.cache.get(settings.autorole_id);
      if (role && !role.managed) {
        await member.roles
          .add(role, 'Cargo automático (AutoRole)')
          .catch((error) => {
            console.error(
              `[AUTOROLE] Não foi possível dar o cargo ${role.id} para ${member.id}:`,
              error.message
            );
          });
      }
    }

    // 2. Mensagem de Boas-vindas
    if (settings.welcome_channel_id) {
      const welcomeChannel = await member.guild.channels
        .fetch(settings.welcome_channel_id)
        .catch(() => null);

      if (welcomeChannel && welcomeChannel.isTextBased()) {
        const welcomeEmbed = criarCartao(member.client, {
          cor: 'principal',
          rodapeExtra: `Vila do Zelo • Morador #${member.guild.memberCount}`,
        })
          .setAuthor({
            name: `🏡 Bem-vindo(a) à ${member.guild.name}!`,
            iconURL: member.guild.iconURL({ size: 128 }) || undefined,
          })
          .setDescription(
            [
              `Oba, chegou um novo morador! Salve, ${member}! 💙`,
              '',
              'Eu sou o **Zelo**, o guardião da **Vila do Zelo** — puxe uma cadeira no chalé e fique à vontade!',
              `> Use \`/monstro\` para adotar seu monstrinho da Vila ou \`/perfil\` para abrir seu pergaminho.`,
            ].join('\n')
          )
          .setThumbnail(member.user.displayAvatarURL({ size: 256 }));

        const sentWelcome = await welcomeChannel
          .send({ content: `🎉 ${member}`, embeds: [welcomeEmbed] })
          .catch(() => null);

        if (sentWelcome) {
          await sentWelcome.react('👋').catch(() => null);
          await sentWelcome.react(reactEmoji('feliz')).catch(() => null);
        }
      }
    }

    // 3. Log de Entrada
    const createdTs = Math.floor(member.user.createdTimestamp / 1000);
    const logEmbed = new EmbedBuilder()
      .setColor(0x57f287)
      .setTitle('📥 Membro Entrou no Servidor')
      .setThumbnail(member.user.displayAvatarURL({ size: 128 }))
      .addFields(
        { name: 'Usuário', value: `${member.user} (\`${member.id}\`)`, inline: true },
        {
          name: 'Total de Membros',
          value: `\`${member.guild.memberCount}\``,
          inline: true,
        },
        {
          name: 'Conta Criada',
          value: `<t:${createdTs}:F> (<t:${createdTs}:R>)`,
          inline: false,
        }
      )
      .setTimestamp();

    await sendLog(member.guild, logEmbed);
    await syncMemberCounter(member.guild);
  },
};
