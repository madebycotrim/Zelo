const { Events, EmbedBuilder } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const infractionRepo = require('../database/repositories/infractionRepo');
const levelRepo = require('../database/repositories/levelRepo');
const levelRoleRepo = require('../database/repositories/levelRoleRepo');
const wordFilterRepo = require('../database/repositories/wordFilterRepo');
const missionRepo = require('../database/repositories/missionRepo');
const profileRepo = require('../database/repositories/profileRepo');
const autoResponseRepo = require('../database/repositories/autoResponseRepo');
const weeklyRepo = require('../database/repositories/weeklyRepo');
const mascotRepo = require('../database/repositories/mascotRepo');
const socialRepo = require('../database/repositories/socialRepo');
const { isAdmin } = require('../utils/permissions');
const PERSONA = require('../utils/persona');
const { sendLog } = require('../utils/logger');
const { maybeTriggerFlashEvent } = require('../utils/flashEvents');
const { reactEmoji } = require('../utils/emojis');
const { handlePrefixCommand } = require('../utils/prefixCommands');

// Cooldown de reação orgânica do Zelo quando mencionado no chat (15s por canal)
const mentionReactCooldown = new Map();
const ZELO_GREET_REGEX = /\b(oi|ol[aá]|salve|bom dia|boa tarde|boa noite|valeu|obrigad[oa]|te amo|tmj)\s+zelo\b/i;

// Expressão regular para detectar links e convites do Discord
const LINK_REGEX =
  /(https?:\/\/[^\s]+|www\.[^\s]+|discord\.gg\/[^\s]+|discord\.com\/invite\/[^\s]+)/i;

// Expressão regular exclusiva para convites de outros servidores Discord
const INVITE_REGEX =
  /(discord\.gg\/[a-z0-9-]+|discord(?:app)?\.com\/invite\/[a-z0-9-]+)/i;

// Expressão regular para detectar golpes/phishing clássicos do Discord
const SCAM_REGEX =
  /(dlscord|discorcl|disc0rd|discord-nitro|nitro-free|free-nitro|steancommunity|steamcornmunity|steampowered\.[a-z]{2,}\/gift|@everyone[\s\S]{0,120}https?:\/\/|@here[\s\S]{0,120}https?:\/\/|free\s+nitro[\s\S]{0,80}https?:\/\/|nitro\s+gr[aá]tis[\s\S]{0,80}https?:\/\/)/i;
const SCAM_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutos

// Janela deslizante em memória para detecção de flood (5 mensagens em 5 segundos)
const SPAM_WINDOW_MS = 5_000;
const SPAM_THRESHOLD = 5;
const SPAM_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutos
const spamTracker = new Map();

// Configurações do sistema de XP
const XP_MIN = 15;
const XP_MAX = 25;
const XP_COOLDOWN_MS = 60_000;

// Cooldown anti-spam de respostas automáticas por canal (5 segundos)
const autoRespCooldown = new Map();

module.exports = {
  name: Events.MessageCreate,

  async execute(message) {
    if (!message.guild || message.author.bot) return;

    const settings = guildRepo.getSettings(message.guild.id);
    const member = message.member;

    const parseIdList = (raw) => {
      try {
        const parsed = JSON.parse(raw || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    };

    const automodIgnoredChannels = parseIdList(settings.automod_ignored_channels);
    const automodIgnoredRoles = parseIdList(settings.automod_ignored_roles);
    const xpIgnoredChannels = parseIdList(settings.xp_ignored_channels);

    const isAutomodExempt =
      !member ||
      isAdmin(member) ||
      automodIgnoredChannels.includes(message.channel.id) ||
      automodIgnoredRoles.some((rid) => member.roles.cache.has(rid));

    // 1. AutoMod (ignora administradores e canais/cargos na Whitelist)
    if (!isAutomodExempt) {
      // Filtro de Palavras Proibidas
      const bannedWords = wordFilterRepo.getWords(message.guild.id);
      if (bannedWords.length > 0) {
        const lowerContent = message.content.toLowerCase();
        const matchedWord = bannedWords.find((w) => lowerContent.includes(w));
        if (matchedWord) {
          await message.delete().catch(() => null);

          const warnMsg = await message.channel
            .send({
              content: `💙 Opa, ${message.author}! Ajeitei meus óculos e vi uma palavra proibida aí — vamos manter o chat leve, beleza?`,
            })
            .catch(() => null);
          if (warnMsg) {
            setTimeout(() => warnMsg.delete().catch(() => null), 5_000);
          }

          const logEmbed = new EmbedBuilder()
            .setColor(PERSONA.cores.alerta)
            .setTitle('🛡️ Vigia do Zelo — Palavra Proibida')
            .addFields(
              { name: 'Usuário', value: `${message.author} (\`${message.author.id}\`)`, inline: true },
              { name: 'Canal', value: `${message.channel}`, inline: true },
              { name: 'Termo Detectado', value: `\`${matchedWord}\``, inline: true }
            )
            .setFooter({ text: PERSONA.rodape })
            .setTimestamp();

          await sendLog(message.guild, logEmbed);
          return;
        }
      }

      // Anti-Menção em Massa (5 ou mais usuários/cargos mencionados na mesma mensagem)
      const totalMentions =
        message.mentions.users.size + message.mentions.roles.size;
      if (settings.antispam_enabled && totalMentions >= 5) {
        await message.delete().catch(() => null);

        const warnMsg = await message.channel
          .send({
            content: `🛡️ Ei, ${message.author}! Calma nas marcações — sem menções em massa por aqui, beleza?`,
          })
          .catch(() => null);
        if (warnMsg) {
          setTimeout(() => warnMsg.delete().catch(() => null), 5_000);
        }

        const logEmbed = new EmbedBuilder()
          .setColor(PERSONA.cores.perigo)
          .setTitle('🛡️ Vigia do Zelo — Menção em Massa')
          .addFields(
            { name: 'Usuário', value: `${message.author} (\`${message.author.id}\`)`, inline: true },
            { name: 'Canal', value: `${message.channel}`, inline: true },
            { name: 'Menções', value: `\`${totalMentions}\``, inline: true }
          )
          .setFooter({ text: PERSONA.rodape })
          .setTimestamp();

        await sendLog(message.guild, logEmbed);
        return;
      }

      // Anti-Golpe / Phishing (domínios falsos de Nitro/Steam ou @everyone com link)
      if (settings.antiscam_enabled && SCAM_REGEX.test(message.content)) {
        await message.delete().catch(() => null);

        let timedOut = false;
        if (member.moderatable) {
          await member
            .timeout(SCAM_TIMEOUT_MS, 'AutoMod: Link suspeito de golpe/phishing')
            .then(() => {
              timedOut = true;
            })
            .catch(() => null);
        }

        infractionRepo.createInfraction({
          guildId: message.guild.id,
          userId: message.author.id,
          moderatorId: message.client.user.id,
          type: 'AUTOMOD',
          reason: 'Tentativa de golpe/phishing bloqueada automaticamente',
          duration: timedOut ? '15 minutos' : null,
        });

        const warnMsg = await message.channel
          .send({
            content: `🚨 Link suspeito de golpe/phishing bloqueado! ${message.author} ${timedOut ? 'foi silenciado(a) por **15 minutos** por segurança.' : 'teve a mensagem removida.'}`,
          })
          .catch(() => null);
        if (warnMsg) {
          setTimeout(() => warnMsg.delete().catch(() => null), 8_000);
        }

        const logEmbed = new EmbedBuilder()
          .setColor(PERSONA.cores.perigo)
          .setTitle('🚨 Escudo Anti-Golpe — Phishing Bloqueado')
          .addFields(
            { name: 'Usuário', value: `${message.author} (\`${message.author.id}\`)`, inline: true },
            { name: 'Canal', value: `${message.channel}`, inline: true },
            { name: 'Ação', value: timedOut ? 'Apagado + Timeout 15m' : 'Mensagem apagada', inline: true },
            { name: 'Conteúdo Suspeito', value: `\`\`\`${message.content.slice(0, 600).replace(/`/g, "'")}\`\`\``, inline: false }
          )
          .setFooter({ text: PERSONA.rodape })
          .setTimestamp();

        await sendLog(message.guild, logEmbed);
        return;
      }

      // Anti-Convite (bloqueia convites de outros servidores mesmo quando links gerais estão liberados)
      if (settings.antiinvite_enabled && INVITE_REGEX.test(message.content)) {
        await message.delete().catch(() => null);

        const warnMsg = await message.channel
          .send({
            content: `🛡️ Ei, ${message.author}! Não é permitido divulgar convites de outros servidores por aqui.`,
          })
          .catch(() => null);
        if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => null), 5_000);

        const logEmbed = new EmbedBuilder()
          .setColor(PERSONA.cores.alerta)
          .setTitle('🛡️ Vigia do Zelo — Convite Bloqueado')
          .addFields(
            { name: 'Usuário', value: `${message.author} (\`${message.author.id}\`)`, inline: true },
            { name: 'Canal', value: `${message.channel}`, inline: true },
            { name: 'Mensagem', value: message.content.slice(0, 800) || '`Sem texto`', inline: false }
          )
          .setFooter({ text: PERSONA.rodape })
          .setTimestamp();

        await sendLog(message.guild, logEmbed);
        return;
      }

      // Anti-CAPS LOCK (mensagens com 12+ letras e >= 75% em maiúsculas)
      if (settings.anticaps_enabled) {
        const letters = message.content.replace(/[^a-zA-ZÀ-ÿ]/g, '');
        if (letters.length >= 12) {
          const upper = letters.replace(/[^A-ZÀ-Ý]/g, '').length;
          if (upper / letters.length >= 0.75) {
            await message.delete().catch(() => null);
            const warnMsg = await message.channel
              .send({
                content: `💙 Opa, ${message.author}! Evite escrever tudo em **CAPS LOCK** no chat, beleza?`,
              })
              .catch(() => null);
            if (warnMsg) setTimeout(() => warnMsg.delete().catch(() => null), 5_000);
            return;
          }
        }
      }

      // Anti-Link
      if (settings.antilink_enabled && LINK_REGEX.test(message.content)) {
        await message.delete().catch(() => null);

        const warnMsg = await message.channel
          .send({
            content: `💙 Ei, ${message.author}! Nada de divulgar links ou convites sem permissão por aqui — estou de olho!`,
          })
          .catch(() => null);

        if (warnMsg) {
          setTimeout(() => warnMsg.delete().catch(() => null), 5_000);
        }

        const logEmbed = new EmbedBuilder()
          .setColor(PERSONA.cores.alerta)
          .setTitle('🛡️ Vigia do Zelo — Bloqueio de Links')
          .addFields(
            {
              name: 'Usuário',
              value: `${message.author} (\`${message.author.id}\`)`,
              inline: true,
            },
            { name: 'Canal', value: `${message.channel}`, inline: true },
            {
              name: 'Mensagem Bloqueada',
              value: message.content.slice(0, 1000) || '`Sem texto`',
              inline: false,
            }
          )
          .setFooter({ text: PERSONA.rodape })
          .setTimestamp();

        await sendLog(message.guild, logEmbed);
        return;
      }

      // Anti-Spam (5 mensagens em 5 segundos -> Timeout 5m)
      if (settings.antispam_enabled) {
        const key = `${message.guild.id}:${message.author.id}`;
        const now = Date.now();
        const timestamps = (spamTracker.get(key) || []).filter(
          (ts) => now - ts < SPAM_WINDOW_MS
        );
        timestamps.push(now);
        spamTracker.set(key, timestamps);

        if (timestamps.length >= SPAM_THRESHOLD) {
          spamTracker.delete(key);

          await message.delete().catch(() => null);

          let timedOut = false;
          if (member.moderatable) {
            await member
              .timeout(SPAM_TIMEOUT_MS, 'AutoMod: Detecção de flood/spam')
              .then(() => {
                timedOut = true;
              })
              .catch(() => null);
          }

          infractionRepo.createInfraction({
            guildId: message.guild.id,
            userId: message.author.id,
            moderatorId: message.client.user.id,
            type: 'AUTOMOD',
            reason: 'Flood/Spam detectado (5 mensagens em 5 segundos)',
            duration: '5 minutos',
          });

          const warnMsg = await message.channel
            .send({
              content: timedOut
                ? `🛡️ Calma lá, ${message.author}! Flood não rola — dei um descanso de **5 minutos** para acalmar os ânimos.`
                : `💙 Ei, ${message.author}! Vai com calma nas mensagens repetidas, beleza?`,
            })
            .catch(() => null);

          if (warnMsg) {
            setTimeout(() => warnMsg.delete().catch(() => null), 7_000);
          }

          const logEmbed = new EmbedBuilder()
            .setColor(PERSONA.cores.perigo)
            .setTitle('🛡️ Vigia do Zelo — Bloqueio de Flood')
            .addFields(
              {
                name: 'Usuário',
                value: `${message.author} (\`${message.author.id}\`)`,
                inline: true,
              },
              { name: 'Canal', value: `${message.channel}`, inline: true },
              {
                name: 'Ação Aplicada',
                value: timedOut
                  ? 'Silenciado por 5 minutos'
                  : 'Aviso (sem permissão para silenciar este membro)',
                inline: false,
              }
            )
            .setFooter({ text: PERSONA.rodape })
            .setTimestamp();

          await sendLog(message.guild, logEmbed);
          return;
        }
      }
    }

    // 1.2 Sistema AFK (remove ao voltar a falar + avisa quando marcam alguém ausente)
    const authorAfk = socialRepo.getAfk(message.guild.id, message.author.id);
    if (authorAfk) {
      socialRepo.clearAfk(message.guild.id, message.author.id);
      const backMsg = await message
        .reply({ content: `👋 Bem-vindo(a) de volta, ${message.author}! Removi seu modo ausente.` })
        .catch(() => null);
      if (backMsg) setTimeout(() => backMsg.delete().catch(() => null), 6_000);
    }

    if (message.mentions.users.size > 0) {
      for (const mentioned of message.mentions.users.values()) {
        if (mentioned.bot || mentioned.id === message.author.id) continue;
        const targetAfk = socialRepo.getAfk(message.guild.id, mentioned.id);
        if (targetAfk) {
          await message
            .reply({
              content: `💤 **${mentioned.username}** está ausente (<t:${targetAfk.since}:R>): *${targetAfk.reason}*`,
            })
            .catch(() => null);
          break;
        }
      }
    }

    // 1.5 Comandos por prefixo personalizado do servidor (ex: !ajuda, z!monstro)
    const handledPrefix = await handlePrefixCommand(message, settings).catch((err) => {
      console.error('[PREFIXO] Erro ao executar comando por prefixo:', err.message);
      return false;
    });
    if (handledPrefix) return;

    // 2. Respostas Automáticas / Comandos Personalizados (suporta variáveis e Embed)
    const matchedResp = autoResponseRepo.findExactMatch(
      message.guild.id,
      message.content
    );
    if (matchedResp) {
      const lastResp = autoRespCooldown.get(message.channelId) || 0;
      if (Date.now() - lastResp >= 5_000) {
        autoRespCooldown.set(message.channelId, Date.now());
        const formattedResp = String(matchedResp.response_text || '')
          .replace(/\{membro\}/gi, `${message.author}`)
          .replace(/\{usuario\}/gi, message.author.username)
          .replace(/\{servidor\}/gi, message.guild.name)
          .replace(/\{total\}/gi, String(message.guild.memberCount));

        if (matchedResp.as_embed) {
          const respEmbed = new EmbedBuilder()
            .setColor(0xe8be6b)
            .setDescription(formattedResp)
            .setFooter({ text: message.guild.name })
            .setTimestamp();
          await message.reply({ embeds: [respEmbed] }).catch(() => null);
        } else {
          await message.reply({ content: formattedResp }).catch(() => null);
        }
      }
    }

    // 2.5 Reação orgânica do Zelo quando mencionado ou elogiado no chat
    if (
      message.mentions.has(message.client.user.id) ||
      ZELO_GREET_REGEX.test(message.content)
    ) {
      const lastReact = mentionReactCooldown.get(message.channelId) || 0;
      if (Date.now() - lastReact >= 15_000) {
        mentionReactCooldown.set(message.channelId, Date.now());
        await message.react(reactEmoji('feliz')).catch(() => null);
      }
    }

    // 3. Progresso de Missão Diária, Resumo Semanal, Evolução do Zelo e Evento Relâmpago
    missionRepo.incrementMessages(message.guild.id, message.author.id);
    weeklyRepo.recordMessage(message.guild.id, message.author.id);
    mascotRepo.addMascotXp(message.guild.id, 1);
    maybeTriggerFlashEvent(message, settings);

    // 3. Sistema de XP e Níveis (ignora canais na Whitelist de XP)
    if (settings.xp_enabled && !xpIgnoredChannels.includes(message.channel.id)) {
      const nowMs = Date.now();
      const baseXp =
        Math.floor(Math.random() * (XP_MAX - XP_MIN + 1)) + XP_MIN;
      const profile = profileRepo.getProfile(message.guild.id, message.author.id);
      const hasDoubleXp =
        (profile.xp_boost_until && profile.xp_boost_until > nowMs) ||
        (settings.server_xp_boost_until && settings.server_xp_boost_until > nowMs);

      const xpGain = hasDoubleXp ? baseXp * 2 : baseXp;
      const result = levelRepo.addXp(
        message.guild.id,
        message.author.id,
        xpGain,
        nowMs,
        XP_COOLDOWN_MS
      );

      if (result.leveledUp) {
        // Verifica se há cargos de recompensa para o novo nível
        const unlockedRoles = [];
        if (member) {
          const rewards = levelRoleRepo.getRolesUpToLevel(
            message.guild.id,
            result.level
          );
          for (const reward of rewards) {
            if (!member.roles.cache.has(reward.role_id)) {
              const role = message.guild.roles.cache.get(reward.role_id);
              if (role && !role.managed) {
                const added = await member.roles
                  .add(role, `Recompensa de Nível ${reward.level}`)
                  .then(() => true)
                  .catch(() => false);
                if (added) unlockedRoles.push(`${role}`);
              }
            }
          }
        }

        const rewardLine =
          unlockedRoles.length > 0
            ? `\n🎁 Cargo(s) desbloqueado(s): ${unlockedRoles.join(', ')}`
            : '';

        const levelUpEmbed = new EmbedBuilder()
          .setColor(PERSONA.cores.sucesso)
          .setDescription(
            `${PERSONA.subiuNivel(`${message.author}`, result.level)}${rewardLine}`
          );

        const sentLevelUp = await message.channel
          .send({ embeds: [levelUpEmbed] })
          .catch(() => null);
        if (sentLevelUp) {
          await sentLevelUp.react(reactEmoji('festa')).catch(() => null);
        }
      }
    }

    // Canal de Contagem (1, 2, 3...)
    if (
      settings.counting_channel_id &&
      message.channel.id === settings.counting_channel_id
    ) {
      const trimmed = message.content.trim();
      if (/^\d+$/.test(trimmed)) {
        const num = Number(trimmed);
        const current = Number(settings.counting_current) || 0;
        const expected = current + 1;
        const record = Number(settings.counting_record) || 0;

        if (num === expected && message.author.id !== settings.counting_last_user_id) {
          const nextRecord = Math.max(record, num);
          guildRepo.updateSettings(message.guild.id, {
            counting_current: num,
            counting_last_user_id: message.author.id,
            counting_record: nextRecord,
          });
          await message.react(num % 25 === 0 ? '🎉' : '✅').catch(() => null);
        } else {
          guildRepo.updateSettings(message.guild.id, {
            counting_current: 0,
            counting_last_user_id: null,
          });
          await message.react('❌').catch(() => null);
          const reason =
            message.author.id === settings.counting_last_user_id
              ? `${message.author}, você não pode contar duas vezes seguidas!`
              : `${message.author} errou o número! O próximo era **${expected}**.`;
          await message.channel
            .send(`❌ ${reason} A contagem voltou para **1** (Recorde do servidor: **${record}**).`)
            .catch(() => null);
        }
      }
    }

    // Fios Automáticos (Auto-Thread)
    if (
      settings.autothread_channel_id &&
      message.channel.id === settings.autothread_channel_id &&
      !message.channel.isThread() &&
      typeof message.startThread === 'function'
    ) {
      const snippet = message.content
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 48);
      const threadName = `💬 ${member?.displayName || message.author.username}${snippet ? ` — ${snippet}` : ''}`.slice(0, 96);
      await message
        .startThread({
          name: threadName,
          autoArchiveDuration: 1440,
        })
        .catch(() => null);
    }
  },
};
