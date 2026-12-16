const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const { sendLog } = require('../../utils/logger');
const { criarCartao, formatarMoedas, anexarTemaZelo } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');
const PERSONA = require('../../utils/persona');
const economyRepo = require('../../database/repositories/economyRepo');
const missionRepo = require('../../database/repositories/missionRepo');
const zeloShopRepo = require('../../database/repositories/zeloShopRepo');
const { activeChests } = require('../../commands/economia/bau');

const LINK_REGEX =
  /(https?:\/\/[^\s]+|www\.[^\s]+|discord\.gg\/[^\s]+|discord\.com\/invite\/[^\s]+)/i;

module.exports = {
  prefix: 'cmenu_btn:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const group = parts[1];
    const arg = parts[2];

    // 1. Limpar rápido ou modal personalizado
    if (group === 'limpar') {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageMessages)) {
        return interaction.reply({ content: PERSONA.semPermissao('Gerenciar Mensagens'), flags: MessageFlags.Ephemeral });
      }

      if (arg === 'custom') {
        const modal = new ModalBuilder()
          .setCustomId('cmenu_mod:limpar_custom')
          .setTitle('🧹 Limpeza Personalizada');
        const qtyInput = new TextInputBuilder()
          .setCustomId('qty')
          .setLabel('Quantidade de mensagens (1 a 500)')
          .setPlaceholder('Ex: 40')
          .setStyle(TextInputStyle.Short)
          .setRequired(true);
        const textInput = new TextInputBuilder()
          .setCustomId('contains')
          .setLabel('Filtrar por texto (opcional)')
          .setPlaceholder('Deixe vazio para limpar tudo')
          .setStyle(TextInputStyle.Short)
          .setRequired(false);
        modal.addComponents(
          new ActionRowBuilder().addComponents(qtyInput),
          new ActionRowBuilder().addComponents(textInput)
        );
        return interaction.showModal(modal);
      }

      await interaction.deferUpdate();
      const fetched = await interaction.channel.messages.fetch({ limit: 100 }).catch(() => null);
      if (!fetched) return interaction.editReply({ content: '❌ Não consegui ler as mensagens deste canal.', embeds: [], components: [] });

      let list = [...fetched.values()].filter((m) => !m.pinned);
      if (arg === 'bots') list = list.filter((m) => m.author.bot).slice(0, 50);
      else if (arg === 'links') list = list.filter((m) => LINK_REGEX.test(m.content || '')).slice(0, 50);
      else list = list.slice(0, Math.min(100, parseInt(arg, 10) || 10));

      if (list.length === 0) {
        return interaction.editReply({ content: '⚠️ Nenhuma mensagem elegível encontrada.', embeds: [], components: [] });
      }

      const deleted = await interaction.channel.bulkDelete(list, true).catch(() => null);
      const count = deleted ? deleted.size : 0;
      return interaction.editReply({
        content: `${emoji('escudo')} Faxina feita! Apaguei **${count}** mensagem(ns) *(fixadas protegidas)*.`,
        embeds: [],
        components: [],
      });
    }

    // 2. Modo Lento
    if (group === 'slowmode') {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) {
        return interaction.reply({ content: PERSONA.semPermissao('Gerenciar Canais'), flags: MessageFlags.Ephemeral });
      }
      const secs = parseInt(arg, 10) || 0;
      await interaction.channel.setRateLimitPerUser(secs, `Alterado por ${interaction.user.tag}`).catch(() => null);
      return interaction.update({
        content: secs === 0 ? '🟢 Modo lento **desativado** neste canal!' : `🐢 Modo lento definido para **${secs} segundo(s)**!`,
        embeds: [],
        components: [],
      });
    }

    // 3. Bloqueio Geral
    if (group === 'lockdown') {
      if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: PERSONA.apenasAdmin('usar o bloqueio geral'), flags: MessageFlags.Ephemeral });
      }
      await interaction.deferUpdate();
      const locking = arg === 'ativar';
      const everyone = interaction.guild.roles.everyone;
      const textChannels = interaction.guild.channels.cache.filter((c) => c.type === ChannelType.GuildText);
      let updated = 0;
      for (const ch of textChannels.values()) {
        const ok = await ch.permissionOverwrites.edit(everyone, { SendMessages: locking ? false : null }).then(() => true).catch(() => false);
        if (ok) updated += 1;
      }
      const logEmbed = new EmbedBuilder()
        .setColor(locking ? PERSONA.cores.perigo : PERSONA.cores.sucesso)
        .setTitle(locking ? '🚨 Bloqueio Geral Ativado' : '🔓 Bloqueio Geral Desativado')
        .setDescription(`**${updated}/${textChannels.size}** canais atualizados por ${interaction.user}.`)
        .setTimestamp();
      await sendLog(interaction.guild, logEmbed);
      return interaction.editReply({ embeds: [logEmbed], components: [] });
    }

    // 4. Desbanir Modal
    if (group === 'desbanir_modal') {
      const modal = new ModalBuilder().setCustomId('cmenu_mod:desbanir').setTitle('🔓 Desbanir Usuário');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('user_id').setLabel('ID do usuário banido').setStyle(TextInputStyle.Short).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('reason').setLabel('Motivo (opcional)').setStyle(TextInputStyle.Short).setRequired(false)
        )
      );
      return interaction.showModal(modal);
    }

    // 5. Sugerir Modal
    if (group === 'sugerir_modal') {
      const modal = new ModalBuilder().setCustomId('cmenu_mod:sugerir').setTitle('💡 Enviar Sugestão');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('content')
            .setLabel('Qual é a sua sugestão para o servidor?')
            .setStyle(TextInputStyle.Paragraph)
            .setMinLength(5)
            .setMaxLength(1500)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // 6. Enquete Modal
    if (group === 'enquete_modal') {
      const modal = new ModalBuilder().setCustomId('cmenu_mod:enquete').setTitle('📊 Criar Enquete');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('question').setLabel('Pergunta da enquete').setStyle(TextInputStyle.Short).setMaxLength(200).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('options')
            .setLabel('Opções (uma por linha, de 2 a 5)')
            .setPlaceholder('Opção 1\nOpção 2\nOpção 3')
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // 7. Apostar rápido
    if (group === 'apostar') {
      const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);
      let amount = 0;
      if (arg === 'half') amount = Math.floor(acc.wallet / 2);
      else if (arg === 'all') amount = acc.wallet;
      else amount = parseInt(arg, 10) || 0;

      if (amount < 10 || acc.wallet < amount) {
        return interaction.reply({
          content: `❌ Saldo insuficiente na carteira (você tem **${formatarMoedas(acc.wallet)}**, mínimo 10 moedas).`,
          flags: MessageFlags.Ephemeral,
        });
      }

      missionRepo.markEconomyDone(interaction.guildId, interaction.user.id);
      const usedLuck = zeloShopRepo.consumeLuckCharge(interaction.guildId, interaction.user.id);
      const won = Math.random() < (usedLuck ? 0.65 : 0.48);
      const updated = economyRepo.addWallet(interaction.guildId, interaction.user.id, won ? amount : -amount);

      const embed = criarCartao(client, { cor: won ? 'sucesso' : 'perigo' })
        .setTitle(won ? '🎰 Uhuuu! Você Ganhou!' : '🎰 Eita... Não foi dessa vez!')
        .setDescription(
          `${won ? `Ganhou **+${formatarMoedas(amount)}**!` : `Perdeu **-${formatarMoedas(amount)}**.`}\n💵 Carteira atual: \`${formatarMoedas(updated.wallet)}\``
        );
      return interaction.update({ embeds: [embed] });
    }

    // 8. Baú rápido
    if (group === 'bau') {
      const prizePerUser = parseInt(arg, 10) || 100;
      const maxWinners = 3;
      const totalCost = prizePerUser * maxWinners;
      const isAdmin = interaction.memberPermissions.has(PermissionFlagsBits.Administrator);

      if (!isAdmin) {
        const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);
        if (acc.wallet < totalCost) {
          return interaction.reply({
            content: `❌ Você precisa de **${formatarMoedas(totalCost)}** na carteira para soltar esse baú.`,
            flags: MessageFlags.Ephemeral,
          });
        }
        economyRepo.addWallet(interaction.guildId, interaction.user.id, -totalCost);
      }

      const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Clique rápido antes que acabe!' })
        .setAuthor({ name: 'Um Baú do Zelo apareceu no chat!', iconURL: client.user.displayAvatarURL({ size: 128 }) })
        .setDescription(
          `🎉 ${interaction.user} jogou um baú recheado de moedas!\n\n> 💰 **Prêmio por pessoa:** \`${formatarMoedas(prizePerUser)}\`\n> 🏃 **Vagas:** \`${maxWinners}/${maxWinners}\``
        );
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('chest_claim').setLabel(`Abrir Baú (${maxWinners} vagas)`).setEmoji('🎁').setStyle(ButtonStyle.Success)
      );
      const files = anexarTemaZelo(embed, 'loja');
      const sent = await interaction.channel.send({ embeds: [embed], components: [row], files });
      activeChests.set(sent.id, { prizePerUser, maxWinners, hostId: interaction.user.id, claimedBy: new Set() });

      return interaction.update({ content: '🎉 Baú solto no canal com sucesso!', embeds: [], components: [] });
    }
  },
};
