const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const profileRepo = require('../../database/repositories/profileRepo');
const levelRepo = require('../../database/repositories/levelRepo');
const economyRepo = require('../../database/repositories/economyRepo');
const infractionRepo = require('../../database/repositories/infractionRepo');
const { renderRankCard } = require('../../utils/rankCard');
const {
  criarCartao,
  barraProgresso,
  formatarMoedas,
  medalhaPosicao,
} = require('../../utils/ui');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('perfil')
    .setDescription('Exibe o cartão completo do membro com progresso de XP, saldo, reputação e bio.')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt
        .setName('usuario')
        .setDescription('Membro para ver o perfil (padrão: você).')
    ),

  async execute(interaction, client) {
    const user = interaction.options.getUser('usuario') || interaction.user;
    const member = await interaction.guild.members
      .fetch(user.id)
      .catch(() => null);

    const profile = profileRepo.getProfile(interaction.guildId, user.id);
    const levelData = levelRepo.getUserLevel(interaction.guildId, user.id);
    const rankPos = levelRepo.getUserRank(interaction.guildId, user.id);
    const neededXp = levelRepo.xpForNextLevel(levelData.level);
    const econ = economyRepo.getAccount(interaction.guildId, user.id);
    const infractions = infractionRepo.countUserInfractions(
      interaction.guildId,
      user.id
    );

    const totalCoins = econ.wallet + econ.bank;
    const xpBar = barraProgresso(levelData.xp, neededXp, 10);

    const headerLines = [];
    if (profile.equipped_title) {
      headerLines.push(`**${profile.equipped_title}**`);
    }
    headerLines.push(`> *${profile.bio}*`);

    const activeTags = [];
    if (profile.xp_boost_until > Date.now()) {
      activeTags.push(`⚡ 2x XP até <t:${Math.floor(profile.xp_boost_until / 1000)}:R>`);
    }
    if (profile.luck_charges > 0) {
      activeTags.push(`🍀 Amuleto (${profile.luck_charges}x)`);
    }
    if (activeTags.length > 0) {
      headerLines.push(`\n${activeTags.join('  •  ')}`);
    }

    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: `Observatório do Zelo • ${interaction.guild.name}`,
    })
      .setAuthor({
        name: `Cartão Estelar • ${member?.displayName || user.username}`,
        iconURL: user.displayAvatarURL({ size: 128 }),
      })
      .setThumbnail(user.displayAvatarURL({ size: 256 }))
      .setDescription(headerLines.join('\n'))
      .addFields(
        {
          name: `⭐ Nível ${levelData.level} • ${medalhaPosicao(rankPos)}`,
          value: `${xpBar}\n\`${levelData.xp} / ${neededXp} XP\`  •  💬 \`${levelData.total_messages}\` mensagens`,
          inline: false,
        },
        {
          name: '💰 Economia',
          value: [
            `> **Total:** \`${formatarMoedas(totalCoins)}\``,
            `> 💵 \`${econ.wallet.toLocaleString('pt-BR')}\`  •  🏦 \`${econ.bank.toLocaleString('pt-BR')}\``,
          ].join('\n'),
          inline: true,
        },
        {
          name: '💙 Reputação & Conduta',
          value: [
            `> **Reputação:** \`${profile.reputation}\` ponto(s)`,
            `> **Infrações:** \`${infractions}\``,
          ].join('\n'),
          inline: true,
        }
      );

    if (profile.equipped_color) {
      embed.setColor(parseInt(profile.equipped_color.replace('#', ''), 16));
    } else if (member?.displayColor) {
      embed.setColor(member.displayColor);
    }

    const row = new ActionRowBuilder();
    if (user.id === interaction.user.id) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`profile_bio:${interaction.user.id}`)
          .setLabel('Editar Biografia')
          .setEmoji('✏️')
          .setStyle(ButtonStyle.Primary)
      );
    } else if (!user.bot) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`profile_rep:${user.id}`)
          .setLabel('Dar Reputação (+1)')
          .setEmoji('💙')
          .setStyle(ButtonStyle.Success)
      );
    }

    const files = [];
    try {
      const accentHex =
        profile.equipped_color ||
        (member?.displayHexColor && member.displayHexColor !== '#000000'
          ? member.displayHexColor
          : '#e8be6b');
      const pngBuffer = await renderRankCard({
        username: member?.displayName || user.username,
        title: profile.equipped_title || 'Observador das Estrelas',
        avatarUrl: user.displayAvatarURL({ extension: 'png', size: 256 }),
        rank: rankPos,
        level: levelData.level,
        xp: levelData.xp,
        neededXp,
        totalCoins,
        reputation: profile.reputation,
        messages: levelData.total_messages,
        accentHex,
      });
      files.push(new AttachmentBuilder(pngBuffer, { name: 'cartao-perfil.png' }));
      embed.setImage('attachment://cartao-perfil.png');
    } catch {
      // se o renderizador falhar, mantém o cartão em texto normalmente
    }

    await interaction.reply({
      embeds: [embed],
      files,
      components: row.components.length > 0 ? [row] : [],
    });
  },
};
