const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require('discord.js');
const infractionRepo = require('../../database/repositories/infractionRepo');
const { criarCartao, anexarTemaZelo } = require('../../utils/ui');

module.exports = {
  prefix: 'cmenu_sel:',

  async execute(interaction, client) {
    const action = interaction.customId.split(':')[1];

    // 1. /moderar -> abrir ficha completa do membro escolhido
    if (action === 'moderar') {
      const targetId = interaction.values[0];
      const targetUser = await client.users.fetch(targetId).catch(() => null);
      if (!targetUser) return interaction.update({ content: '❌ Usuário não encontrado.', embeds: [], components: [] });

      const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
      const totalInfractions = infractionRepo.countUserInfractions(interaction.guildId, targetId);
      const isMuted = Boolean(targetMember?.isCommunicationDisabled());

      const embed = criarCartao(client, { cor: isMuted ? 'alerta' : 'perigo', rodapeExtra: 'Todas as punições exigem motivo' })
        .setAuthor({ name: `Ficha de Moderação • ${targetUser.tag}`, iconURL: targetUser.displayAvatarURL({ size: 128 }) })
        .setThumbnail(targetUser.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: '👤 Identificação', value: `> ${targetUser}\n> ID: \`${targetUser.id}\``, inline: true },
          { name: '📌 Infrações', value: `> Total: \`${totalInfractions}\`\n> Status: ${isMuted ? '🔇 Silenciado' : '🟢 Normal'}`, inline: true }
        );

      const actionsRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`mod_action:warn:${targetId}`).setLabel('Aviso').setEmoji('⚠️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`mod_action:timeout10m:${targetId}`).setLabel('Silenciar 10m').setEmoji('🔇').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`mod_action:timeout1h:${targetId}`).setLabel('Silenciar 1h').setEmoji('⏳').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`mod_action:kick:${targetId}`).setLabel('Expulsar').setEmoji('👢').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`mod_action:ban:${targetId}`).setLabel('Banir').setEmoji('🔨').setStyle(ButtonStyle.Danger)
      );
      const historyRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`mod_history:${targetId}`).setLabel('Ver Histórico').setEmoji('📜').setStyle(ButtonStyle.Secondary)
      );
      if (isMuted) {
        historyRow.addComponents(
          new ButtonBuilder().setCustomId(`mod_unmute:${targetId}`).setLabel('Remover Silenciamento').setEmoji('🔊').setStyle(ButtonStyle.Success)
        );
      }

      return interaction.update({ embeds: [embed], components: [actionsRow, historyRow] });
    }

    // 2. /pagar -> abrir modal para informar quantia
    if (action === 'pagar_user') {
      const targetId = interaction.values[0];
      if (targetId === interaction.user.id) {
        return interaction.reply({ content: '❌ Você não pode transferir moedas para si mesmo.', flags: MessageFlags.Ephemeral });
      }
      const modal = new ModalBuilder()
        .setCustomId(`cmenu_mod:pagar:${targetId}`)
        .setTitle('💸 Transferir Moedas');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('amount')
            .setLabel('Quantas moedas deseja enviar?')
            .setPlaceholder('Ex: 150')
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        )
      );
      return interaction.showModal(modal);
    }

    // 3. /verificacao-painel -> enviar painel de verificação com cargo escolhido
    if (action === 'verificacao_role') {
      const role = interaction.guild.roles.cache.get(interaction.values[0]);
      const botMember = interaction.guild.members.me;
      if (!role || role.managed || role.id === interaction.guildId || (botMember && role.position >= botMember.roles.highest.position)) {
        return interaction.reply({ content: '❌ Não posso atribuir este cargo. Escolha um cargo abaixo do meu.', flags: MessageFlags.Ephemeral });
      }

      const embed = criarCartao(client, { cor: 'sucesso', rodapeExtra: 'Verificação rápida e segura' })
        .setAuthor({ name: `${interaction.guild.name} • Portaria do Zelo`, iconURL: interaction.guild.iconURL({ size: 128 }) || undefined })
        .setTitle('✅ Verificação de Membro')
        .setDescription(`Oba! Bem-vindo(a) ao **${interaction.guild.name}**!\nClique em **Verificar-se ✅** abaixo para liberar seu acesso!`);
      const files = anexarTemaZelo(embed, 'guardiao');
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`verify_member:${role.id}`).setLabel('Verificar-se').setEmoji('✅').setStyle(ButtonStyle.Success)
      );

      await interaction.channel.send({ embeds: [embed], components: [row], files });
      return interaction.update({ content: `✅ Painel de verificação enviado entregando ${role}!`, embeds: [], components: [] });
    }

    // 4. /painel-cargos -> publicar painel com os cargos selecionados
    if (action === 'painel_cargos_roles') {
      const botMember = interaction.guild.members.me;
      const roles = interaction.values
        .map((id) => interaction.guild.roles.cache.get(id))
        .filter((r) => r && !r.managed && r.id !== interaction.guildId && (!botMember || r.position < botMember.roles.highest.position));

      if (roles.length === 0) {
        return interaction.reply({ content: '❌ Nenhum cargo válido selecionado (verifique a hierarquia do Zelo).', flags: MessageFlags.Ephemeral });
      }

      const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Clique de novo no mesmo cargo para remover' })
        .setTitle('🎭 Escolha seus Cargos')
        .setDescription(`Clique nos botões abaixo para pegar ou remover cargos:\n\n${roles.map((r) => `> 🏷️ ${r}`).join('\n')}`);

      const row = new ActionRowBuilder();
      for (const r of roles.slice(0, 5)) {
        row.addComponents(
          new ButtonBuilder().setCustomId(`role_toggle:${r.id}`).setLabel(r.name.slice(0, 80)).setEmoji('🏷️').setStyle(ButtonStyle.Secondary)
        );
      }

      await interaction.channel.send({ embeds: [embed], components: [row] });
      return interaction.update({ content: '✅ Painel de cargos publicado neste canal!', embeds: [], components: [] });
    }
  },
};
