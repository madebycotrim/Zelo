const { EmbedBuilder, MessageFlags } = require('discord.js');
const infractionRepo = require('../../database/repositories/infractionRepo');
const { checkWarnEscalation, getWarnRules } = require('../../utils/warnEscalation');
const { sendLog } = require('../../utils/logger');
const PERSONA = require('../../utils/persona');

const ACTION_CONFIG = {
  warn: {
    type: 'WARN',
    label: 'Aviso',
    duration: null,
    durationMs: null,
    color: 0xfee75c,
  },
  timeout10m: {
    type: 'TIMEOUT',
    label: 'Silenciamento (10 minutos)',
    duration: '10 minutos',
    durationMs: 10 * 60 * 1000,
    color: 0xe67e22,
  },
  timeout1h: {
    type: 'TIMEOUT',
    label: 'Silenciamento (1 hora)',
    duration: '1 hora',
    durationMs: 60 * 60 * 1000,
    color: 0xe67e22,
  },
  kick: {
    type: 'KICK',
    label: 'Expulsão',
    duration: null,
    durationMs: null,
    color: 0xed4245,
  },
  ban: {
    type: 'BAN',
    label: 'Banimento',
    duration: 'Permanente',
    durationMs: null,
    color: 0x992d22,
  },
};

module.exports = {
  prefix: 'mod_modal:',

  async execute(interaction) {
    const [, action, targetUserId] = interaction.customId.split(':');
    const config = ACTION_CONFIG[action];

    if (!config) {
      return interaction.reply({
        content: '❌ Ação de moderação inválida.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (targetUserId === interaction.user.id) {
      return interaction.reply({
        content: '💙 Ei, calma! Não vou deixar você se punir — eu tô aqui pra cuidar de você, não pra te dar bronca à toa!',
        flags: MessageFlags.Ephemeral,
      });
    }

    const reason = interaction.fields.getTextInputValue('motivo').trim();
    const targetMember = await interaction.guild.members
      .fetch(targetUserId)
      .catch(() => null);
    const targetUser =
      targetMember?.user ||
      (await interaction.client.users.fetch(targetUserId).catch(() => null));

    if (!targetUser) {
      return interaction.reply({
        content: '❌ Não foi possível encontrar o usuário informado.',
        flags: MessageFlags.Ephemeral,
      });
    }

    // Validação de hierarquia de cargos quando o alvo está no servidor
    if (targetMember) {
      if (targetMember.id === interaction.guild.ownerId) {
        return interaction.reply({
          content: '🛡️ Opa! Eu não posso punir o dono do servidor — nem ajeitando os óculos!',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (
        interaction.member.id !== interaction.guild.ownerId &&
        targetMember.roles.highest.position >=
          interaction.member.roles.highest.position
      ) {
        return interaction.reply({
          content: PERSONA.hierarquiaUsuario(),
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    // Tenta avisar o usuário por DM antes de expulsar/banir
    const dmEmbed = new EmbedBuilder()
      .setColor(config.color)
      .setTitle(`🛡️ Notificação de Moderação — ${interaction.guild.name}`)
      .addFields(
        { name: 'Ação', value: config.label, inline: true },
        ...(config.duration
          ? [{ name: 'Duração', value: config.duration, inline: true }]
          : []),
        { name: 'Motivo', value: reason, inline: false }
      )
      .setTimestamp();

    await targetUser.send({ embeds: [dmEmbed] }).catch(() => null);

    // Executa a ação no Discord
    if (action === 'timeout10m' || action === 'timeout1h') {
      if (!targetMember) {
        return interaction.editReply({
          content: '❌ Este usuário não está no servidor para ser silenciado.',
        });
      }
      if (!targetMember.moderatable) {
        return interaction.editReply({
          content: PERSONA.hierarquiaBot('este membro'),
        });
      }
      await targetMember.timeout(config.durationMs, reason);
    } else if (action === 'kick') {
      if (!targetMember) {
        return interaction.editReply({
          content: '🌩️ Esse usuário já saiu do servidor, não há ninguém para expulsar.',
        });
      }
      if (!targetMember.kickable) {
        return interaction.editReply({
          content: PERSONA.hierarquiaBot('este membro'),
        });
      }
      await targetMember.kick(reason);
    } else if (action === 'ban') {
      if (targetMember && !targetMember.bannable) {
        return interaction.editReply({
          content: PERSONA.hierarquiaBot('este membro'),
        });
      }
      await interaction.guild.members.ban(targetUserId, { reason });
    }

    // Salva a infração no SQLite
    const infraction = infractionRepo.createInfraction({
      guildId: interaction.guildId,
      userId: targetUserId,
      moderatorId: interaction.user.id,
      type: config.type,
      reason,
      duration: config.duration,
    });

    // Escalonamento automático configurável pelo Painel Web (fallback: 3 avisos -> 30m)
    let escalationNote = '';
    if (action === 'warn' && targetMember) {
      const customRules = getWarnRules(interaction.guildId);
      if (customRules.length > 0) {
        const res = await checkWarnEscalation(interaction.guild, targetMember);
        if (res && res.applied) {
          escalationNote = `\n⚡ **Escalonamento Automático:** Ao atingir **${res.totalWarns} aviso(s)**, apliquei **${res.actionLabel}** automaticamente!`;
        }
      } else {
        const allInfractions = infractionRepo.getUserInfractions(
          interaction.guildId,
          targetUserId,
          50
        );
        const warnCount = allInfractions.filter((i) => i.type === 'WARN').length;

        if (warnCount === 3 && targetMember?.moderatable) {
          await targetMember
            .timeout(30 * 60 * 1000, 'Escalonamento automático do Zelo: 3º Aviso')
            .catch(() => null);
          infractionRepo.createInfraction({
            guildId: interaction.guildId,
            userId: targetUserId,
            moderatorId: interaction.client.user.id,
            type: 'TIMEOUT',
            reason: 'Escalonamento automático: atingiu 3 avisos no servidor',
            duration: '30 minutos',
          });
          escalationNote =
            '\n⚡ **Escalonamento Automático:** Como este foi o **3º Aviso**, apliquei **Silenciamento de 30 minutos** automaticamente!';
        } else if (warnCount >= 5) {
          escalationNote = `\n🚨 **Atenção:** Este membro já acumula **${warnCount} avisos** — considere expulsão ou banimento.`;
        }
      }
    }

    const logEmbed = new EmbedBuilder()
      .setColor(config.color)
      .setTitle(`🛡️ Ação de Moderação — ${config.label}`)
      .setThumbnail(targetUser.displayAvatarURL({ size: 128 }))
      .addFields(
        { name: 'Usuário', value: `${targetUser} (\`${targetUser.id}\`)`, inline: true },
        { name: 'Moderador', value: `${interaction.user} (\`${interaction.user.id}\`)`, inline: true },
        { name: 'Infração ID', value: `\`#${infraction.id}\``, inline: true },
        ...(config.duration
          ? [{ name: 'Duração', value: config.duration, inline: true }]
          : []),
        { name: 'Motivo', value: reason, inline: false }
      )
      .setTimestamp();

    await sendLog(interaction.guild, logEmbed);

    await interaction.editReply({
      content: `🛡️ Combinado, casa protegida! **${config.label}** aplicado em ${targetUser} (Registro \`#${infraction.id}\`).\n**Motivo:** ${reason}${escalationNote}`,
    });
  },
};
