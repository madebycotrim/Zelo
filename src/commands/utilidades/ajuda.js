const fs = require('node:fs');
const path = require('node:path');
const {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  AttachmentBuilder,
} = require('discord.js');
const { criarCartao, anexarTemaZelo, barraProgresso } = require('../../utils/ui');
const { emoji, componentEmoji } = require('../../utils/emojis');
const { getEnglishAlias } = require('../../utils/commandI18n');
const mascotRepo = require('../../database/repositories/mascotRepo');
const guildRepo = require('../../database/repositories/guildRepo');

const CATEGORY_ORDER = [
  'admin',
  'moderacao',
  'comunidade',
  'economia',
  'diversao',
  'utilidades',
];

const CATEGORY_META = {
  admin: {
    label: 'Administração',
    emojiKey: 'suporte',
    tema: 'guardiao',
    cor: 'principal',
    desc: 'Painel, segurança, chamados e cargos',
    dica: 'Use `/painel` para configurar tudo com botões ou acesse o Painel Web.',
  },
  moderacao: {
    label: 'Moderação',
    emojiKey: 'escudo',
    tema: 'guardiao',
    cor: 'perigo',
    desc: 'Ficha interativa, limpeza e controle',
    dica: 'Use `/mod @membro` para abrir a ficha completa com histórico e ações rápidas.',
  },
  comunidade: {
    label: 'Comunidade',
    emojiKey: 'feliz',
    tema: 'festeiro',
    cor: 'principal',
    desc: 'Viajantes, perfil, sorteios e casamentos',
    dica: 'Cuide do guardião em `/zelo` e monte seu cartão estelar em `/perfil`.',
  },
  economia: {
    label: 'Economia Estelar',
    emojiKey: 'moeda',
    tema: 'loja',
    cor: 'ouro',
    desc: 'Cofre Estelar, Bazar, missões e baús',
    dica: 'Complete `/missoes` todo dia no Observatório para ganhar até +400 moedas extras.',
  },
  diversao: {
    label: 'Observatório & Jogos',
    emojiKey: 'gamer',
    tema: 'gamer',
    cor: 'misterio',
    desc: 'Monstrinhos Estelares, jogos e desafios',
    dica: 'Use `/monstro` para cuidar do seu monstrinho na Cabine Estelar, Fonte, Jogos e Expedições!',
  },
  utilidades: {
    label: 'Utilidades',
    emojiKey: 'festa',
    tema: 'atendente',
    cor: 'sucesso',
    desc: 'Guia, origem do Zelo e lembretes',
    dica: 'Reaja com 🔖 em qualquer mensagem do chat para salvá-la na sua DM!',
  },
};

function groupCommands(client) {
  const grouped = new Map();
  for (const cmd of client.commands.values()) {
    const cat = cmd.category || 'utilidades';
    if (!grouped.has(cat)) grouped.set(cat, []);
    grouped.get(cat).push(cmd);
  }
  return grouped;
}

function buildComponents(client, activeView) {
  const grouped = groupCommands(client);
  const options = [];

  for (const key of CATEGORY_ORDER) {
    const meta = CATEGORY_META[key];
    const list = grouped.get(key) || [];
    if (list.length === 0) continue;
    options.push({
      label: `${meta.label} (${list.length})`,
      value: key,
      description: meta.desc.slice(0, 100),
      emoji: componentEmoji(meta.emojiKey),
      default: activeView === key,
    });
  }

  const selectRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('help_category_select')
      .setPlaceholder('Navegar por categoria de comandos...')
      .addOptions(options)
  );

  const webUrl = `${(process.env.WEB_URL || 'http://localhost:3000').replace(/\/$/, '')}/painel`;

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('help_nav:home')
      .setLabel('Início')
      .setEmoji('🏠')
      .setStyle(activeView === 'home' ? ButtonStyle.Primary : ButtonStyle.Secondary)
      .setDisabled(activeView === 'home'),
    new ButtonBuilder()
      .setCustomId(`help_nav:prev:${activeView}`)
      .setEmoji('◀️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`help_nav:next:${activeView}`)
      .setEmoji('▶️')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('help_nav:reactions')
      .setLabel('Reações')
      .setEmoji('✨')
      .setStyle(activeView === 'reactions' ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setLabel('Painel Web')
      .setEmoji('🌐')
      .setStyle(ButtonStyle.Link)
      .setURL(webUrl)
  );

  return [selectRow, navRow];
}

function buildHelpPayload(client, guild, view = 'home') {
  const grouped = groupCommands(client);
  const totalCommands = client.commands.size;
  const components = buildComponents(client, view);

  // 1. Tela Especial: Reações Inteligentes do Zelo
  if (view === 'reactions') {
    const embed = criarCartao(client, {
      cor: 'ouro',
      rodapeExtra: 'Dica: reaja diretamente nas mensagens do chat',
    })
      .setAuthor({
        name: 'Reações Inteligentes do Zelo',
        iconURL: client.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          `${emoji('festa')} **O Zelo reage e responde a emojis no servidor inteiro!**`,
          'Experimente reagir em qualquer mensagem com os emojis abaixo:',
        ].join('\n')
      )
      .addFields(
        {
          name: '🔖 Salvar na DM',
          value: 'Reaja com `🔖` em **qualquer mensagem** para receber uma cópia salva no privado com link direto.',
          inline: false,
        },
        {
          name: `${emoji('feliz')} Carinho por Reação`,
          value: `Reaja com ${emoji('feliz')} ou \`💙\` em uma **mensagem do Zelo** para aumentar a felicidade dele (+2%).`,
          inline: false,
        },
        {
          name: '👏 Aplaudir Membro (+5 XP)',
          value: 'Reaja com `👏` ou `🏆` na mensagem de alguém que mandou bem para dar **+5 XP bônus**.',
          inline: false,
        },
        {
          name: '⭐ Mural de Estrelas',
          value: 'Mensagens com **3+ reações `⭐`** vão direto para o canal de destaques do servidor.',
          inline: false,
        },
        {
          name: '❌ Limpar Mensagem do Zelo',
          value: 'Admins podem reagir com `❌` em avisos ou respostas do Zelo para apagar rapidamente.',
          inline: false,
        }
      );

    const files = anexarTemaZelo(embed, 'festeiro');
    return { embeds: [embed], components, files, attachments: [] };
  }

  // 2. Tela de Categoria Específica
  if (view !== 'home' && CATEGORY_META[view]) {
    const meta = CATEGORY_META[view];
    const commands = (grouped.get(view) || []).sort((a, b) =>
      a.data.name.localeCompare(b.data.name)
    );

    const lines = commands.map((cmd) => {
      const en = getEnglishAlias(cmd.data.name);
      const label = en
        ? `**\`/${cmd.data.name}\`** · \`/${en}\``
        : `**\`/${cmd.data.name}\`**`;
      return `${emoji(meta.emojiKey)} ${label} — ${cmd.data.description}`;
    });

    const idx = CATEGORY_ORDER.indexOf(view) + 1;

    const embed = criarCartao(client, {
      cor: meta.cor,
      rodapeExtra: `Página ${idx}/${CATEGORY_ORDER.length} • ${commands.length} comando(s)`,
    })
      .setAuthor({
        name: `Central do Zelo • ${meta.label}`,
        iconURL: client.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        [
          lines.length > 0
            ? lines.join('\n')
            : 'Nenhum comando encontrado nesta categoria.',
          '',
          `> 💡 **Dica:** ${meta.dica}`,
        ].join('\n')
      );

    const files = anexarTemaZelo(embed, meta.tema);
    return { embeds: [embed], components, files, attachments: [] };
  }

  // 3. Tela Inicial (Home Premium com Status Vivo + Grid 2 Colunas + Banner)
  let pulseLine = `${emoji('feliz')} **Pronto para ajudar!**`;
  if (guild) {
    const mascot = mascotRepo.getMascot(guild.id);
    const settings = guildRepo.getSettings(guild.id);
    const activeModules = [
      settings.antiraid_enabled,
      settings.antilink_enabled,
      settings.antispam_enabled,
      settings.xp_enabled,
      settings.events_enabled,
    ].filter(Boolean).length;

    pulseLine = [
      `${emoji('feliz')} **${mascot.stage.title}** \`Nv.${mascot.mascot_level}\`  •  ${barraProgresso(mascot.happiness, 100, 6)}`,
      `${emoji('escudo')} **${activeModules}/5** módulos ativos  •  **${totalCommands}** comandos (PT-BR & EN)`,
    ].join('\n');
  }

  const embed = criarCartao(client, {
    cor: 'principal',
    rodapeExtra: 'Observatório do Zelo • Use o menu ou os botões ◀️ ▶️ abaixo para explorar',
  })
    .setAuthor({
      name: `Observatório do Zelo • ${guild ? guild.name : 'Central'}`,
      iconURL: client.user.displayAvatarURL({ size: 128 }),
    })
    .setDescription(
      [
        pulseLine,
        '',
        'Escolha uma categoria abaixo ou clique em **✨ Reações** para descobrir os atalhos por emoji!',
      ].join('\n')
    );

  for (const key of CATEGORY_ORDER) {
    const meta = CATEGORY_META[key];
    const count = (grouped.get(key) || []).length;
    if (count === 0) continue;
    embed.addFields({
      name: `${emoji(meta.emojiKey)} ${meta.label} \`${count}\``,
      value: meta.desc,
      inline: true,
    });
  }

  embed.addFields({
    name: `${emoji('festa')} Comece por aqui (comandos mais fáceis!)`,
    value: [
      '> 🥚 **`/monstro`** · `/pet` — Adote e cuide do seu mascote animado',
      '> 🎁 **`/diario`** · `/daily` — Ganhe moedas grátis todo dia',
      '> 🪪 **`/perfil`** · `/profile` — Veja seu nível, XP e conquistas',
      '> ⚙️ **`/painel`** · `/panel` — Configure o servidor inteiro por botões',
      '',
      '🌍 *Todos os comandos funcionam em **Português** e **Inglês**!*',
    ].join('\n'),
    inline: false,
  });

  const files = [];
  const bannerPath = path.join(process.cwd(), 'assets', 'zelo-banner-perfil.png');
  if (fs.existsSync(bannerPath)) {
    files.push(new AttachmentBuilder(bannerPath, { name: 'zelo-banner.png' }));
    embed.setImage('attachment://zelo-banner.png');
  }

  return { embeds: [embed], components, files, attachments: [] };
}

module.exports = {
  CATEGORY_ORDER,
  CATEGORY_META,
  buildHelpPayload,

  data: new SlashCommandBuilder()
    .setName('ajuda')
    .setDescription('Abre a central interativa de comandos e reações do Zelo.'),

  async execute(interaction, client) {
    const payload = buildHelpPayload(client, interaction.guild, 'home');
    await interaction.reply({
      embeds: payload.embeds,
      components: payload.components,
      files: payload.files,
    });
  },
};
