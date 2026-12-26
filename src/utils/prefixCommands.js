const { PermissionFlagsBits } = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const economyRepo = require('../database/repositories/economyRepo');
const levelRepo = require('../database/repositories/levelRepo');
const petRepo = require('../database/repositories/petRepo');
const { criarCartao, formatarMoedas, barraProgresso } = require('./ui');
const { emoji } = require('./emojis');
const PERSONA = require('./persona');
const { buildHelpPayload } = require('../commands/utilidades/ajuda');
const { buildMascotView } = require('../commands/comunidade/zelo');
const { buildAdoptPayload, buildPetPayload, buildPetProfilePayload, buildPetHelpPayload } = require('./petUI');
const { sendCommandMenu } = require('./commandMenus');
const { resolveCanonicalCommand } = require('./commandI18n');

/**
 * Executa comandos por prefixo personalizado do servidor (ex: !ajuda, z!monstro, ?limpar 20).
 * @param {import('discord.js').Message} message
 * @param {object} settings
 * @returns {Promise<boolean>} true se a mensagem foi tratada como comando de prefixo
 */
async function handlePrefixCommand(message, settings) {
  const client = message.client;
  const prefix = settings.prefix || '!';
  const content = message.content.trim();

  // Se o usuário apenas marcou @Zelo sem texto extra, lembra o prefixo do servidor
  if (content === `<@${client.user.id}>` || content === `<@!${client.user.id}>`) {
    const embed = criarCartao(client, { cor: 'principal' })
      .setDescription(
        `${emoji('feliz')} Oi, ${message.author}! Meu prefixo aqui em **${message.guild.name}** é **\`${prefix}\`**.\n> Use \`${prefix}ajuda\` ou \`/ajuda\` para ver tudo, ou \`/prefixo\` para personalizar!`
      );
    await message.reply({ embeds: [embed] }).catch(() => null);
    return true;
  }

  if (!content.startsWith(prefix)) return false;

  const withoutPrefix = content.slice(prefix.length).trim();
  if (!withoutPrefix) return false;

  const args = withoutPrefix.split(/\s+/);
  const rawCmd = args.shift().toLowerCase();
  const cmd = resolveCanonicalCommand(rawCmd);

  // 1. Prefixo (<prefix>prefixo [novo])
  if (cmd === 'prefixo' || cmd === 'prefix') {
    const novo = args[0];
    if (!novo) {
      await message.reply({
        content: `${emoji('feliz')} O prefixo atual deste servidor é **\`${prefix}\`**. Admins podem trocar com \`${prefix}prefixo z!\` ou \`/prefixo\`.`,
      });
      return true;
    }

    if (
      !message.member?.permissions.has(PermissionFlagsBits.ManageGuild) &&
      !message.member?.permissions.has(PermissionFlagsBits.Administrator)
    ) {
      await message.reply({ content: PERSONA.semPermissao('Gerenciar Servidor') });
      return true;
    }

    const cleaned = novo.trim().replace(/\s+/g, '').slice(0, 5);
    if (!cleaned) return true;

    guildRepo.updateSettings(message.guild.id, { prefix: cleaned });
    await message.reply({
      content: `${emoji('festa')} Prefixo alterado para **\`${cleaned}\`**! Teste com \`${cleaned}ajuda\`.`,
    });
    return true;
  }

  // 2. Ajuda (<prefix>ajuda / help / comandos / commands / menu)
  if (cmd === 'ajuda' || cmd === 'help' || cmd === 'comandos' || cmd === 'commands' || cmd === 'menu') {
    const payload = buildHelpPayload(client, message.guild, 'home');
    await message.reply({
      embeds: payload.embeds,
      components: payload.components,
      files: payload.files,
    });
    return true;
  }

  // 2.5 Painel (<prefix>painel / panel / config / settings)
  if (cmd === 'painel' || cmd === 'panel' || cmd === 'config' || cmd === 'settings') {
    if (!message.member?.permissions.has(PermissionFlagsBits.Administrator)) {
      await message.reply({ content: PERSONA.apenasAdmin('abrir o painel') });
      return true;
    }
    const { buildControlPanel } = require('./panelBuilder');
    const panel = buildControlPanel(message.guild, settings, 'canais');
    await message.reply(panel);
    return true;
  }

  // 3. Ping (<prefix>ping)
  if (cmd === 'ping') {
    const wsPing = Math.round(client.ws.ping);
    await message.reply({
      content: `${emoji('feliz')} **Pong!** Latência do Discord: \`${wsPing}ms\` • Prefixo local: \`${prefix}\``,
    });
    return true;
  }

  // 4. Monstro (<prefix>monstro [perfil | ajuda | @usuario])
  if (cmd === 'monstro' || cmd === 'pet' || cmd === 'zelinho') {
    const firstArg = (args[0] || '').toLowerCase();
    if (['ajuda', 'help'].includes(firstArg)) {
      await message.reply(buildPetHelpPayload(client, message.author.id, false));
      return true;
    }
    const targetUser = message.mentions.users.first() || message.author;
    const isSelf = targetUser.id === message.author.id;
    const pet = petRepo.getPet(targetUser.id);

    if (['perfil', 'profile', 'info', 'ficha'].includes(firstArg)) {
      if (!pet) {
        await message.reply({
          content: isSelf
            ? '🥚 Você ainda não adotou um monstrinho! Use `/monstro abrir` primeiro.'
            : `🥚 **${targetUser.username}** ainda não adotou um monstrinho!`,
        });
        return true;
      }
      await message.reply(buildPetProfilePayload(client, targetUser, pet, isSelf));
      return true;
    }

    if (!pet) {
      if (!isSelf) {
        await message.reply({
          content: `🥚 **${targetUser.username}** ainda não adotou um monstrinho!`,
        });
        return true;
      }
      const payload = buildAdoptPayload(client, message.author);
      await message.reply(payload);
      return true;
    }

    if (isSelf) {
      petRepo.updateLastGuild(message.author.id, message.guild.id);
    }

    const payload = buildPetPayload(client, targetUser, pet, {
      viewerId: message.author.id,
      action: isSelf ? 'idle' : 'visit',
      isDM: false,
    });
    await message.reply(payload);
    return true;
  }

  // 5. Zelo (<prefix>zelo)
  if (cmd === 'zelo') {
    const view = buildMascotView(message.guild, client);
    await message.reply(view);
    return true;
  }

  // 6. Limpar rápido (<prefix>limpar <1-500>)
  if (cmd === 'limpar' || cmd === 'clear' || cmd === 'purge') {
    if (!message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) {
      await message.reply({ content: PERSONA.semPermissao('Gerenciar Mensagens') });
      return true;
    }

    const qty = Math.min(500, Math.max(1, parseInt(args[0], 10) || 0));
    if (!qty) {
      await sendCommandMenu(message, client, 'limpar');
      return true;
    }

    await message.delete().catch(() => null);
    let remaining = qty;
    let totalDeleted = 0;

    while (remaining > 0) {
      const fetchLimit = Math.min(100, remaining);
      const fetched = await message.channel.messages
        .fetch({ limit: fetchLimit })
        .catch(() => null);
      if (!fetched || fetched.size === 0) break;

      const eligible = fetched.filter((m) => !m.pinned);
      if (eligible.size === 0) break;

      const res = await message.channel.bulkDelete(eligible, true).catch(() => null);
      if (!res || res.size === 0) break;
      totalDeleted += res.size;
      remaining -= res.size;
      if (fetched.size < fetchLimit) break;
    }

    const feedback = await message.channel
      .send({
        content: `${emoji('escudo')} Faxina feita por ${message.author}: **${totalDeleted}** mensagem(ns) apagada(s) *(fixadas protegidas)*.`,
      })
      .catch(() => null);
    if (feedback) {
      setTimeout(() => feedback.delete().catch(() => null), 6_000);
    }
    return true;
  }

  // 7. Trancar / Destrancar (<prefix>trancar / lock / unlock)
  if (cmd === 'trancar' || cmd === 'lock' || cmd === 'unlock') {
    if (!message.member?.permissions.has(PermissionFlagsBits.ManageChannels)) {
      await message.reply({ content: PERSONA.semPermissao('Gerenciar Canais') });
      return true;
    }
    const everyone = message.guild.roles.everyone;
    const isLocked =
      message.channel.permissionOverwrites.cache
        .get(everyone.id)
        ?.deny.has(PermissionFlagsBits.SendMessages) || false;

    await message.channel.permissionOverwrites
      .edit(everyone, { SendMessages: isLocked ? null : false })
      .catch(() => null);

    await message.reply({
      content: isLocked
        ? `🔓 Canal **destrancado** por ${message.author}!`
        : `🔒 Canal **trancado** por ${message.author}!`,
    });
    return true;
  }

  // 8. Saldo (<prefix>saldo / carteira / balance / wallet / bank / atm)
  if (cmd === 'saldo' || cmd === 'carteira' || cmd === 'balance' || cmd === 'wallet' || cmd === 'banco' || cmd === 'bank' || cmd === 'atm') {
    const target = message.mentions.users.first() || message.author;
    const acc = economyRepo.getAccount(message.guild.id, target.id);
    const embed = criarCartao(client, { cor: 'ouro' })
      .setAuthor({
        name: `Carteira de ${target.username}`,
        iconURL: target.displayAvatarURL({ size: 128 }),
      })
      .addFields(
        { name: `${emoji('moeda')} Carteira`, value: formatarMoedas(acc.wallet), inline: true },
        { name: '🏦 Banco', value: formatarMoedas(acc.bank), inline: true },
        { name: '💎 Total', value: formatarMoedas(acc.wallet + acc.bank), inline: true }
      );
    await message.reply({ embeds: [embed] });
    return true;
  }

  // 9. Diário (<prefix>diario)
  if (cmd === 'diario' || cmd === 'daily') {
    const acc = economyRepo.getAccount(message.guild.id, message.author.id);
    const cooldown = 24 * 60 * 60 * 1000;
    const remaining = (acc.last_daily || 0) + cooldown - Date.now();
    if (remaining > 0) {
      const hrs = Math.floor(remaining / 3_600_000);
      const mins = Math.ceil((remaining % 3_600_000) / 60_000);
      await message.reply({
        content: PERSONA.aguarde(`${hrs}h ${mins}min`, 'resgatar seu diário novamente'),
      });
      return true;
    }

    const reward = 250;
    economyRepo.claimDaily(message.guild.id, message.author.id, reward, Date.now());
    await message.reply({
      content: `${emoji('moeda')} **${message.author.username}** resgatou **${formatarMoedas(reward)}** no diário!`,
    });
    return true;
  }

  // 10. Rank (<prefix>rank / nivel / level / xp)
  if (cmd === 'rank' || cmd === 'nivel' || cmd === 'level' || cmd === 'xp') {
    const target = message.mentions.users.first() || message.author;
    const data = levelRepo.getUserLevel(message.guild.id, target.id);
    const needed = levelRepo.xpForNextLevel(data.level);
    const pos = levelRepo.getUserRank(message.guild.id, target.id);
    const embed = criarCartao(client, { cor: 'principal' })
      .setAuthor({
        name: `Nível de ${target.username}`,
        iconURL: target.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `**Posição:** \`#${pos || '-'}\`  •  **Nível:** \`${data.level}\``,
          `${barraProgresso(data.xp, needed, 12)} (\`${data.xp}/${needed} XP\`)`,
        ].join('\n')
      );
    await message.reply({ embeds: [embed] });
    return true;
  }

  // 11. Menus interativos completos por prefixo para todas as funções principais (PT-BR & EN)
  const menuRoutes = {
    moderar: { type: 'moderar', perm: PermissionFlagsBits.ModerateMembers, permName: 'Moderar Membros' },
    moderate: { type: 'moderar', perm: PermissionFlagsBits.ModerateMembers, permName: 'Moderar Membros' },
    mod: { type: 'moderar', perm: PermissionFlagsBits.ModerateMembers, permName: 'Moderar Membros' },
    'modo-lento': { type: 'modo-lento', perm: PermissionFlagsBits.ManageChannels, permName: 'Gerenciar Canais' },
    slowmode: { type: 'modo-lento', perm: PermissionFlagsBits.ManageChannels, permName: 'Gerenciar Canais' },
    desbanir: { type: 'desbanir', perm: PermissionFlagsBits.BanMembers, permName: 'Banir Membros' },
    unban: { type: 'desbanir', perm: PermissionFlagsBits.BanMembers, permName: 'Banir Membros' },
    'bloqueio-geral': { type: 'bloqueio-geral', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    lockdown: { type: 'bloqueio-geral', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    'verificacao-painel': { type: 'verificacao-painel', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    'verify-panel': { type: 'verificacao-painel', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    verificar: { type: 'verificacao-painel', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    verify: { type: 'verificacao-painel', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    'painel-cargos': { type: 'painel-cargos', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    'role-panel': { type: 'painel-cargos', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    cargos: { type: 'painel-cargos', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    roles: { type: 'painel-cargos', perm: PermissionFlagsBits.Administrator, permName: 'Administrador' },
    sugerir: { type: 'sugerir', perm: null },
    suggest: { type: 'sugerir', perm: null },
    enquete: { type: 'enquete', perm: null },
    poll: { type: 'enquete', perm: null },
    apostar: { type: 'apostar', perm: null },
    bet: { type: 'apostar', perm: null },
    bau: { type: 'bau', perm: null },
    chest: { type: 'bau', perm: null },
    pagar: { type: 'pagar', perm: null },
    pay: { type: 'pagar', perm: null },
  };

  if (menuRoutes[cmd]) {
    const route = menuRoutes[cmd];
    if (route.perm && !message.member?.permissions.has(route.perm)) {
      await message.reply({ content: PERSONA.semPermissao(route.permName) });
      return true;
    }
    await sendCommandMenu(message, client, route.type);
    return true;
  }

  return false;
}

module.exports = {
  handlePrefixCommand,
};
