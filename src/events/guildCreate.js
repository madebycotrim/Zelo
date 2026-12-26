const fs = require('node:fs');
const path = require('node:path');
const {
  Events,
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const guildRepo = require('../database/repositories/guildRepo');
const { criarCartao } = require('../utils/ui');
const { emoji } = require('../utils/emojis');

module.exports = {
  name: Events.GuildCreate,

  async execute(guild, client) {
    try {
      const settings = guildRepo.getSettings(guild.id);
      const prefix = settings.prefix || '!';
      const botMember = guild.members.me;

      // Escolhe o canal do sistema ou o primeiro canal de texto onde o Zelo pode enviar mensagens
      const canSend = (ch) =>
        ch &&
        ch.type === ChannelType.GuildText &&
        ch
          .permissionsFor(botMember)
          ?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]);

      const targetChannel = canSend(guild.systemChannel)
        ? guild.systemChannel
        : guild.channels.cache.find(canSend);

      if (!targetChannel) return;

      const embed = criarCartao(client, {
        cor: 'principal',
        rodapeExtra: `Prefixo atual: ${prefix} • Tudo configurável sem copiar IDs`,
      })
        .setAuthor({
          name: `🔭 O Zelo chegou em ${guild.name}!`,
          iconURL: client.user.displayAvatarURL({ size: 128 }),
        })
        .setDescription(
          [
            `${emoji('feliz')} Olá, viajantes! Eu sou o **Zelo**, guardião do **Observatório do Zelo**.`,
            'Desci lá das estrelas com meu escudo e óculos de inventor para proteger, organizar e animar a sua constelação!',
          ].join('\n')
        )
        .addFields(
          {
            name: '1️⃣ Configure em segundos',
            value: 'Use `/painel` (ou clique abaixo) para ligar proteção, registros, boas-vindas e chamados.',
            inline: false,
          },
          {
            name: '2️⃣ Personalize do seu jeito',
            value: `Troque o prefixo com \`/prefixo\` (atual: \`${prefix}\`) ou configure tudo pelo **Painel Web**.`,
            inline: false,
          },
          {
            name: '3️⃣ Comece no Observatório do Zelo',
            value: `Use \`/monstro\` para chocar seu Ovo Estelar na Cabine Estelar e \`/ajuda\` para explorar os ${client.commands.size} comandos!`,
            inline: false,
          }
        );

      const files = [];
      const bannerPath = path.join(process.cwd(), 'assets', 'zelo-banner-perfil.png');
      if (fs.existsSync(bannerPath)) {
        files.push(new AttachmentBuilder(bannerPath, { name: 'zelo-chegou.png' }));
        embed.setImage('attachment://zelo-chegou.png');
      }

      const webUrl = `${(process.env.WEB_URL || 'http://localhost:3000').replace(/\/$/, '')}/painel`;

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('onboard:painel')
          .setLabel('Configurar Servidor')
          .setEmoji('⚙️')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('onboard:ajuda')
          .setLabel('Ver Comandos')
          .setEmoji('📖')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setLabel('Painel Web')
          .setEmoji('🌐')
          .setStyle(ButtonStyle.Link)
          .setURL(webUrl)
      );

      const sent = await targetChannel
        .send({ embeds: [embed], components: [row], files })
        .catch(() => null);

      if (sent) {
        await sent.react('👋').catch(() => null);
      }
    } catch (error) {
      console.error(`[ONBOARD] Falha ao enviar boas-vindas em ${guild.id}:`, error.message);
    }
  },
};
