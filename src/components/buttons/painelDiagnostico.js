const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const guildRepo = require('../../database/repositories/guildRepo');
const levelRoleRepo = require('../../database/repositories/levelRoleRepo');
const PERSONA = require('../../utils/persona');
const { criarCartao, barraProgresso, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  customId: 'painel_diagnostico',

  async execute(interaction, client) {
    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: PERSONA.apenasAdmin('rodar o diagnóstico do servidor'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const guild = interaction.guild;
    const me = guild.members.me;
    const settings = guildRepo.getSettings(guild.id);
    const checks = [];

    // 1. Permissões essenciais do Zelo
    const requiredPerms = [
      { flag: PermissionFlagsBits.ManageRoles, label: 'Gerenciar Cargos' },
      { flag: PermissionFlagsBits.ManageChannels, label: 'Gerenciar Canais' },
      { flag: PermissionFlagsBits.ModerateMembers, label: 'Moderar Membros' },
      { flag: PermissionFlagsBits.KickMembers, label: 'Expulsar Membros' },
      { flag: PermissionFlagsBits.BanMembers, label: 'Banir Membros' },
      { flag: PermissionFlagsBits.ManageMessages, label: 'Gerenciar Mensagens' },
    ];

    const missingPerms = requiredPerms
      .filter((p) => !me?.permissions.has(p.flag))
      .map((p) => p.label);

    checks.push({
      ok: missingPerms.length === 0,
      text:
        missingPerms.length === 0
          ? '✅ **Permissões do Zelo:** Todas as permissões essenciais estão ativas.'
          : `⚠️ **Permissões faltando:** \`${missingPerms.join(', ')}\``,
    });

    // 2. Canal de Registros
    const logOk = Boolean(
      settings.log_channel_id && guild.channels.cache.has(settings.log_channel_id)
    );
    checks.push({
      ok: logOk,
      text: logOk
        ? `✅ **Canal de Registros:** Conectado em <#${settings.log_channel_id}>.`
        : '⚠️ **Canal de Registros:** Não configurado (use *Auto-Configurar Canais*).',
    });

    // 3. Hierarquia do Cargo Automático
    let autoroleOk = true;
    let autoroleMsg = '✅ **Cargo Automático:** Hierarquia válida.';
    if (settings.autorole_id) {
      const role = guild.roles.cache.get(settings.autorole_id);
      if (!role) {
        autoroleOk = false;
        autoroleMsg = '⚠️ **Cargo Automático:** O cargo salvo foi apagado do servidor.';
      } else if (me && role.position >= me.roles.highest.position) {
        autoroleOk = false;
        autoroleMsg = `⚠️ **Cargo Automático:** O cargo ${role} está acima do cargo do Zelo!`;
      }
    } else {
      autoroleMsg = 'ℹ️ **Cargo Automático:** Opcional (ainda não definido).';
    }
    checks.push({ ok: autoroleOk, text: autoroleMsg });

    // 4. Hierarquia de Cargos por Nível
    const levelRoles = levelRoleRepo.getLevelRoles(guild.id);
    const brokenLevelRoles = levelRoles.filter((lr) => {
      const r = guild.roles.cache.get(lr.role_id);
      return !r || (me && r.position >= me.roles.highest.position);
    });
    checks.push({
      ok: brokenLevelRoles.length === 0,
      text:
        brokenLevelRoles.length === 0
          ? `✅ **Cargos por Nível:** ${levelRoles.length} recompensa(s) válidas.`
          : `⚠️ **Cargos por Nível:** ${brokenLevelRoles.length} cargo(s) estão acima do Zelo ou foram apagados.`,
    });

    // 5. Proteção Anti-Raid e AutoMod
    const shieldOk = Boolean(settings.antiraid_enabled);
    checks.push({
      ok: shieldOk,
      text: shieldOk
        ? '✅ **Escudo Anti-Raid:** Ativo e monitorando entradas em massa.'
        : '⚠️ **Escudo Anti-Raid:** Desligado — recomenda-se manter ligado.',
    });

    const passed = checks.filter((c) => c.ok).length;
    const score = Math.round((passed / checks.length) * 100);
    const cor = score >= 80 ? 'sucesso' : score >= 50 ? 'alerta' : 'perigo';

    const embed = criarCartao(client, {
      cor,
      rodapeExtra: 'Check-up de Segurança do Zelo',
    })
      .setAuthor({
        name: `Diagnóstico de Saúde • ${guild.name}`,
        iconURL: guild.iconURL({ size: 128 }) || undefined,
      })
      .setDescription(
        [
          `🩺 **Saúde da Configuração:** ${barraProgresso(passed, checks.length, 10)}`,
          '',
          checks.map((c) => `> ${c.text}`).join('\n'),
        ].join('\n')
      );

    const files = anexarTemaZelo(embed, 'guardiao');

    await interaction.reply({
      embeds: [embed],
      files,
      flags: MessageFlags.Ephemeral,
    });
  },
};
