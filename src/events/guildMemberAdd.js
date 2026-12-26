const {
  Events,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AuditLogEvent,
  ChannelType,
  AttachmentBuilder,
} = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const infractionRepo = require('../database/repositories/infractionRepo');
const { sendLog } = require('../utils/logger');
const { criarCartao, anexarTemaZelo } = require('../utils/ui');
const { reactEmoji } = require('../utils/emojis');
const { syncMemberCounter } = require('../utils/memberCounter');
const { renderWelcomeCard } = require('../utils/welcomeCard');
const { detectUsedInvite } = require('../utils/inviteTracker');

// Monitor de Anti-Raid: detecta 6+ entradas em menos de 15 segundos
const RAID_WINDOW_MS = 15_000;
const RAID_THRESHOLD = 6;
const joinTracker = new Map();
const lastRaidAlert = new Map();

module.exports = {
  name: Events.GuildMemberAdd,

  async execute(member) {
    const settings = guildRepo.getSettings(member.guild.id);

    // -2. Anti-Bot (bloqueia bots adicionados por quem não é o dono do servidor)
    if (settings.antibot_enabled && member.user.bot && member.id !== member.client.user.id) {
      await new Promise((r) => setTimeout(r, 600));
      const logs = await member.guild
        .fetchAuditLogs({ type: AuditLogEvent.BotAdd, limit: 1 })
        .catch(() => null);
      const entry = logs?.entries?.first();
      const adder = entry?.target?.id === member.id ? entry.executor : null;

      if (!adder || adder.id !== member.guild.ownerId) {
        let kicked = false;
        if (member.kickable) {
          await member
            .kick('Escudo Anti-Bot do Zelo: bot adicionado sem autorização do dono')
            .then(() => {
              kicked = true;
            })
            .catch(() => null);
        }

        const botAlert = new EmbedBuilder()
          .setColor(0xed4245)
          .setTitle('🤖 Escudo Anti-Bot — Bot Não Autorizado')
          .setDescription(
            [
              `**Bot:** ${member.user.tag} (\`${member.id}\`)`,
              `**Adicionado por:** ${adder ? `${adder} (\`${adder.id}\`)` : 'Desconhecido'}`,
              `**Status:** ${kicked ? 'Expulso automaticamente pelo Zelo.' : 'Não foi possível expulsar (verifique permissões).'}`,
            ].join('\n')
          )
          .setTimestamp();

        await sendLog(member.guild, botAlert);
        if (kicked) return;
      }
    }

    // -1. Anti-Fake / Idade Mínima da Conta
    const minDays = Number(settings.antialt_days) || 0;
    if (minDays > 0 && !member.user.bot) {
      const accountAgeDays = (Date.now() - member.user.createdTimestamp) / (1000 * 60 * 60 * 24);
      if (accountAgeDays < minDays) {
        await member
          .send(
            `🛡️ Olá! Para proteger **${member.guild.name}** contra contas fakes e raids, exigimos que a conta do Discord tenha pelo menos **${minDays} dias** de criação. Tente novamente quando sua conta atingir essa idade!`
          )
          .catch(() => null);

        let kicked = false;
        if (member.kickable) {
          await member
            .kick(`Anti-Fake: conta criada há menos de ${minDays} dia(s)`)
            .then(() => {
              kicked = true;
            })
            .catch(() => null);
        }

        if (kicked) {
          infractionRepo.createInfraction({
            guildId: member.guild.id,
            userId: member.id,
            moderatorId: member.client.user.id,
            type: 'AUTOMOD',
            reason: `Anti-Fake: conta com apenas ${Math.floor(accountAgeDays)} dia(s) (mínimo: ${minDays}d)`,
          });

          const altEmbed = new EmbedBuilder()
            .setColor(0xfee75c)
            .setTitle('🛡️ Anti-Fake — Conta Recém-Criada Bloqueada')
            .addFields(
              { name: 'Usuário', value: `${member.user.tag} (\`${member.id}\`)`, inline: true },
              { name: 'Idade da Conta', value: `\`${Math.floor(accountAgeDays)} dia(s)\``, inline: true },
              { name: 'Mínimo Exigido', value: `\`${minDays} dia(s)\``, inline: true }
            )
            .setTimestamp();

          await sendLog(member.guild, altEmbed);
          return;
        }
      }
    }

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

        let autoLockedCount = 0;
        if (settings.antiraid_autolock) {
          const textChannels = member.guild.channels.cache.filter(
            (c) => c.type === ChannelType.GuildText && c.manageable
          );
          for (const [, ch] of textChannels) {
            const ok = await ch.permissionOverwrites
              .edit(
                member.guild.roles.everyone,
                { SendMessages: false },
                { reason: 'Auto-Bloqueio Anti-Raid do Zelo' }
              )
              .then(() => true)
              .catch(() => false);
            if (ok) autoLockedCount += 1;
          }
        }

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
                  autoLockedCount > 0
                    ? `🔒 **Auto-Bloqueio ativado:** tranquei **${autoLockedCount} canal(is)** automaticamente! Para liberar depois, use \`/bloqueio-geral\` ou o Painel Web.`
                    : '> Clique no botão abaixo para trancar todos os canais de texto do servidor imediatamente.',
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

    // 2. Mensagem de Boas-vindas (personalizável pelo Painel Web)
    const formatVars = (template) =>
      String(template || '')
        .replace(/\{membro\}/gi, `${member}`)
        .replace(/\{usuario\}/gi, member.user.username)
        .replace(/\{servidor\}/gi, member.guild.name)
        .replace(/\{total\}/gi, String(member.guild.memberCount));

    if (settings.welcome_channel_id) {
      const welcomeChannel = await member.guild.channels
        .fetch(settings.welcome_channel_id)
        .catch(() => null);

      if (welcomeChannel && welcomeChannel.isTextBased()) {
        const customText = settings.welcome_message && settings.welcome_message.trim();
        const desc = customText
          ? formatVars(customText)
          : [
              `Oba, chegou mais uma estrela na constelação! Salve, ${member}! 💙`,
              '',
              'Eu sou o **Zelo**, guardião do **Observatório do Zelo** — fique à vontade e aproveite a casa!',
              `> Use \`/monstro\` para chocar seu Ovo Estelar ou \`/perfil\` para abrir seu cartão do servidor.`,
            ].join('\n');

        const welcomeEmbed = criarCartao(member.client, {
          cor: 'principal',
          rodapeExtra: `Observatório do Zelo • Viajante #${member.guild.memberCount}`,
        })
          .setAuthor({
            name: `🔭 Bem-vindo(a) à ${member.guild.name}!`,
            iconURL: member.guild.iconURL({ size: 128 }) || undefined,
          })
          .setDescription(desc)
          .setThumbnail(member.user.displayAvatarURL({ size: 256 }));

        const welcomeFiles = [];
        if (settings.welcome_color && /^#[0-9a-fA-F]{6}$/.test(settings.welcome_color)) {
          welcomeEmbed.setColor(parseInt(settings.welcome_color.slice(1), 16));
        }
        if (settings.welcome_image && /^https?:\/\/.+/.test(settings.welcome_image)) {
          welcomeEmbed.setImage(settings.welcome_image);
        } else if (settings.welcome_card_enabled !== 0) {
          const cardPng = await renderWelcomeCard({
            username: member.user.globalName || member.user.username,
            guildName: member.guild.name,
            memberCount: member.guild.memberCount,
            avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 256 }),
            accentHex: settings.welcome_color || '#e8be6b',
          }).catch(() => null);
          if (cardPng) {
            welcomeFiles.push(new AttachmentBuilder(cardPng, { name: 'boas-vindas.png' }));
            welcomeEmbed.setImage('attachment://boas-vindas.png');
          }
        }

        const sentWelcome = await welcomeChannel
          .send({ content: `🎉 ${member}`, embeds: [welcomeEmbed], files: welcomeFiles })
          .catch(() => null);

        if (sentWelcome) {
          await sentWelcome.react('👋').catch(() => null);
          await sentWelcome.react(reactEmoji('feliz')).catch(() => null);
        }
      }
    }

    // 2.5 DM de Boas-vindas opcional
    if (settings.welcome_dm_enabled && !member.user.bot) {
      const dmText =
        settings.welcome_dm_message && settings.welcome_dm_message.trim()
          ? formatVars(settings.welcome_dm_message)
          : `Olá, **${member.user.username}**! Bem-vindo(a) ao servidor **${member.guild.name}**! Aproveite a comunidade e confira as regras nos canais principais.`;
      await member.send(dmText).catch(() => null);
    }

    // 3. Log de Entrada (com rastreamento de convite)
    const usedInvite = await detectUsedInvite(member.guild).catch(() => null);
    if (settings.log_members_enabled) {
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
            name: 'Convidado por',
            value: usedInvite
              ? `${usedInvite.inviterTag} (código \`${usedInvite.code}\` • ${usedInvite.uses} usos)`
              : '`Desconhecido`',
            inline: false,
          },
          {
            name: 'Conta Criada',
            value: `<t:${createdTs}:F> (<t:${createdTs}:R>)`,
            inline: false,
          }
        )
        .setTimestamp();

      await sendLog(member.guild, logEmbed);
    }
    await syncMemberCounter(member.guild);
  },
};
