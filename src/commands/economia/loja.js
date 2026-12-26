const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const zeloShopRepo = require('../../database/repositories/zeloShopRepo');
const profileRepo = require('../../database/repositories/profileRepo');
const { criarCartao, formatarMoedas, anexarTemaZelo } = require('../../utils/ui');

/**
 * Monta a interface interativa da Loja do Zelo com 3 abas:
 * - 'zelo': itens exclusivos nativos (cores, títulos, 2x XP, Festa do Zelo, Petisco Dourado, Amuleto)
 * - 'servidor': cargos e prêmios cadastrados pelos administradores
 * - 'mochila': itens comprados prontos para equipar ou ativar com 1 clique
 */
function buildShopView(client, guild, user, activeTab = 'zelo') {
  const acc = economyRepo.getAccount(guild.id, user.id);

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`zelo_shop_tab:zelo:${user.id}`)
      .setLabel('Bazar Estelar')
      .setEmoji('✨')
      .setStyle(activeTab === 'zelo' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`zelo_shop_tab:servidor:${user.id}`)
      .setLabel('Títulos & Cargos')
      .setEmoji('🎭')
      .setStyle(activeTab === 'servidor' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`zelo_shop_tab:mochila:${user.id}`)
      .setLabel('Minha Bolsa')
      .setEmoji('🎒')
      .setStyle(activeTab === 'mochila' ? ButtonStyle.Success : ButtonStyle.Secondary)
  );

  if (activeTab === 'zelo') {
    const cosmetics = zeloShopRepo.ZELO_CATALOG.filter((i) => i.type !== 'consumable');
    const powers = zeloShopRepo.ZELO_CATALOG.filter((i) => i.type === 'consumable');

    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: 'Observatório do Zelo • Escolha um item abaixo para comprar na hora!',
    })
      .setAuthor({
        name: `Bazar Estelar • ${guild.name}`,
        iconURL: client.user.displayAvatarURL({ size: 128 }),
      })
      .setDescription(
        `👝 **Sua bolsa:** \`${formatarMoedas(acc.wallet)}\`\nAdquira cores estelares, títulos de guardião para o seu \`/perfil\` ou poções e chuvas de estrelas que animam a constelação inteira!`
      )
      .addFields(
        {
          name: '🎨 Cores & Títulos Permanentes',
          value: cosmetics
            .map((i) => `> ${i.emoji} **${i.name}** — \`${formatarMoedas(i.price)}\``)
            .join('\n'),
          inline: false,
        },
        {
          name: '🧪 Poções & Eventos Estelares',
          value: powers
            .map(
              (i) =>
                `> ${i.emoji} **${i.name}** — \`${formatarMoedas(i.price)}\`\n> ↳ *${i.description}*`
            )
            .join('\n'),
          inline: false,
        }
      );

    const buyMenu = new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`zelo_shop_buy:${user.id}`)
        .setPlaceholder('✨ Escolher item no Bazar Estelar...')
        .addOptions(
          zeloShopRepo.ZELO_CATALOG.map((item) => ({
            label: `${item.name} (${item.price.toLocaleString('pt-BR')} moedas)`.slice(0, 100),
            value: item.key,
            description: item.description.slice(0, 100),
            emoji: item.emoji,
          }))
        )
    );

    const files = anexarTemaZelo(embed, 'loja');
    return { embeds: [embed], components: [navRow, buyMenu], files };
  }

  if (activeTab === 'servidor') {
    const items = economyRepo.getShopItems(guild.id);
    const lines =
      items.length > 0
        ? items.map((item) => {
            const roleInfo = item.role_id ? ` • 🎭 <@&${item.role_id}>` : '';
            return `> **#${item.id} — ${item.name}** • \`${formatarMoedas(item.price)}\`${roleInfo}\n> ↳ ${item.description}`;
          })
        : [
            '> Nenhum cargo/item do servidor cadastrado ainda.',
            '> Administradores podem criar com `/loja adicionar`!',
          ];

    const embed = criarCartao(client, {
      cor: 'ouro',
      rodapeExtra: 'Use /loja comprar <id> para adquirir itens do servidor',
    })
      .setAuthor({
        name: `Cargos & Prêmios • ${guild.name}`,
        iconURL: guild.iconURL({ size: 128 }) || undefined,
      })
      .setDescription(
        `💵 **Sua carteira:** \`${formatarMoedas(acc.wallet)}\`\n\n${lines.join('\n\n').slice(0, 3800)}`
      );

    const files = anexarTemaZelo(embed, 'loja');
    return { embeds: [embed], components: [navRow], files };
  }

  // Aba: mochila
  const bagRows = zeloShopRepo.getUserBag(guild.id, user.id);
  const profile = profileRepo.getProfile(guild.id, user.id);

  const validItems = bagRows
    .map((row) => ({
      qty: row.quantity,
      item: zeloShopRepo.getItem(row.item_key),
    }))
    .filter((entry) => Boolean(entry.item));

  const bagDesc =
    validItems.length > 0
      ? validItems
          .map(({ qty, item }) => {
            const badge =
              item.type === 'consumable'
                ? `\`x${qty}\` *(Usar)*`
                : '`Desbloqueado` *(Equipar)*';
            return `> ${item.emoji} **${item.name}** — ${badge}`;
          })
          .join('\n')
      : '> Sua mochila está vazia! Compre itens na aba **✨ Loja do Zelo**.';

  const activeBuffs = [];
  if (profile.equipped_title) activeBuffs.push(`🏅 Título: **${profile.equipped_title}**`);
  if (profile.equipped_color) activeBuffs.push(`🎨 Cor: \`${profile.equipped_color}\``);
  if (profile.xp_boost_until > Date.now()) {
    activeBuffs.push(`⚡ 2x XP até <t:${Math.floor(profile.xp_boost_until / 1000)}:R>`);
  }
  if (profile.luck_charges > 0) {
    activeBuffs.push(`🍀 Amuleto da Sorte: \`${profile.luck_charges} carga(s)\``);
  }

  const embed = criarCartao(client, {
    cor: 'sucesso',
    rodapeExtra: 'Selecione um item abaixo para equipar ou ativar!',
  })
    .setAuthor({
      name: `Mochila de ${user.username}`,
      iconURL: user.displayAvatarURL({ size: 128 }),
    })
    .setDescription(bagDesc)
    .addFields({
      name: '✨ Equipados & Poderes Ativos',
      value: activeBuffs.length > 0 ? activeBuffs.join('\n') : '`Nenhum ativo no momento`',
    });

  const components = [navRow];
  if (validItems.length > 0) {
    components.push(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`zelo_bag_use:${user.id}`)
          .setPlaceholder('🎒 Escolher item para equipar ou usar...')
          .addOptions(
            validItems.slice(0, 25).map(({ qty, item }) => ({
              label:
                item.type === 'consumable'
                  ? `Usar: ${item.name} (x${qty})`.slice(0, 100)
                  : `Equipar: ${item.name}`.slice(0, 100),
              value: item.key,
              description: item.description.slice(0, 100),
              emoji: item.emoji,
            }))
          )
      )
    );
  }

  return { embeds: [embed], components, files: [] };
}

module.exports = {
  buildShopView,

  data: new SlashCommandBuilder()
    .setName('loja')
    .setDescription('Abra a Loja exclusiva do Zelo, sua Mochila ou gerencie cargos à venda.')
    .setDMPermission(false)
    .addSubcommand((sub) =>
      sub
        .setName('ver')
        .setDescription('Abre a vitrine interativa (Itens do Zelo, Cargos do Servidor e Mochila).')
    )
    .addSubcommand((sub) =>
      sub
        .setName('comprar')
        .setDescription('Compra um cargo/item cadastrado pelo servidor usando o ID.')
        .addIntegerOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID do item (veja na aba Cargos do Servidor).')
            .setRequired(true)
            .setMinValue(1)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('adicionar')
        .setDescription('[Admin] Adiciona um novo cargo ou prêmio à loja do servidor.')
        .addStringOption((opt) =>
          opt
            .setName('nome')
            .setDescription('Nome do item.')
            .setRequired(true)
            .setMaxLength(80)
        )
        .addIntegerOption((opt) =>
          opt
            .setName('preco')
            .setDescription('Preço em moedas.')
            .setRequired(true)
            .setMinValue(1)
        )
        .addStringOption((opt) =>
          opt
            .setName('descricao')
            .setDescription('Descrição do item.')
            .setRequired(true)
            .setMaxLength(200)
        )
        .addRoleOption((opt) =>
          opt
            .setName('cargo')
            .setDescription('Cargo entregue automaticamente ao comprar (opcional).')
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('remover')
        .setDescription('[Admin] Remove um item da loja do servidor pelo ID.')
        .addIntegerOption((opt) =>
          opt
            .setName('id')
            .setDescription('ID do item para remover.')
            .setRequired(true)
            .setMinValue(1)
        )
    ),

  async execute(interaction, client) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'ver') {
      const view = buildShopView(client, interaction.guild, interaction.user, 'zelo');
      return interaction.reply(view);
    }

    if (sub === 'comprar') {
      const itemId = interaction.options.getInteger('id', true);
      const res = economyRepo.buyShopItem(
        interaction.guildId,
        interaction.user.id,
        itemId
      );

      if (!res.ok) {
        return interaction.reply({
          content: `💙 ${res.error}`,
          flags: MessageFlags.Ephemeral,
        });
      }

      let roleNote = '';
      if (res.item.role_id) {
        const role = interaction.guild.roles.cache.get(res.item.role_id);
        if (role && !role.managed) {
          const added = await interaction.member.roles
            .add(role, `Compra na loja: ${res.item.name}`)
            .then(() => true)
            .catch(() => false);
          roleNote = added
            ? `\n🎭 Cargo ${role} entregue ao seu perfil!`
            : '\n⚠️ Não consegui entregar o cargo automaticamente (verifique a hierarquia).';
        }
      }

      return interaction.reply({
        content: `🎉 Boa compra! Você garantiu **${res.item.name}** por **${formatarMoedas(res.item.price)}**!${roleNote}\n💵 Saldo restante na carteira: \`${formatarMoedas(res.account.wallet)}\``,
      });
    }

    if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
      return interaction.reply({
        content: '🛡️ Apenas administradores podem adicionar ou remover itens do servidor.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'adicionar') {
      const name = interaction.options.getString('nome', true);
      const price = interaction.options.getInteger('preco', true);
      const description = interaction.options.getString('descricao', true);
      const role = interaction.options.getRole('cargo');

      if (role && (role.managed || role.id === interaction.guildId)) {
        return interaction.reply({
          content: '💙 Esse cargo não pode ser vendido na loja.',
          flags: MessageFlags.Ephemeral,
        });
      }

      const created = economyRepo.addShopItem(interaction.guildId, {
        name,
        description,
        price,
        roleId: role?.id || null,
      });

      return interaction.reply({
        content: `✅ Item **#${created.id} — ${created.name}** colocado na vitrine por **${formatarMoedas(created.price)}**!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'remover') {
      const itemId = interaction.options.getInteger('id', true);
      const removed = economyRepo.removeShopItem(interaction.guildId, itemId);
      return interaction.reply({
        content: removed
          ? `✅ Item **#${itemId}** removido da loja.`
          : `💙 Nenhum item encontrado com o ID **#${itemId}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};
