const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType,
} = require('discord.js');
const { criarCartao, barraProgresso } = require('./ui');

/**
 * Monta o cartão visual e os controles interativos do /painel do Zelo.
 */
function buildControlPanel(guild, settings, activeTab = 'canais') {
  const formatChannel = (id) => (id ? `<#${id}>` : '`Não definido`');
  const formatRole = (id) => (id ? `<@&${id}>` : '`Não definido`');
  const formatToggle = (enabled) => (enabled ? '🟢 Ligado' : '🔴 Desligado');

  // Calcula quantos dos 8 itens principais de configuração já estão preenchidos
  const configurados = [
    settings.log_channel_id,
    settings.welcome_channel_id,
    settings.suggestion_channel_id,
    settings.ticket_category_id,
    settings.staff_role_id,
    settings.autorole_id,
    settings.tempvoice_channel_id,
    settings.starboard_channel_id,
  ].filter(Boolean).length;

  const webUrl = `${(process.env.WEB_URL || 'http://localhost:3000').replace(/\/$/, '')}/painel`;

  const dicasAba = {
    canais: '📺 **Passo 1 • Canais:** escolha abaixo onde o Zelo envia registros, boas-vindas, sugestões e chamados.',
    cargos: '🎭 **Passo 2 • Cargos:** defina o cargo da Equipe e o cargo automático de entrada.',
    sistemas: '🛡️ **Passo 3 • Proteção e XP:** clique nos botões para ligar/desligar ou use ✨ Auto-Configurar.',
    extras: '✨ **Passo 4 • Voz e Mural:** ative Salas de Voz Temporárias e o Mural de Estrelas ⭐.',
  };

  const embed = criarCartao(guild.client, {
    cor: 'principal',
    rodapeExtra: 'Observatório do Zelo • Alterações salvas na hora',
  })
    .setAuthor({
      name: `Painel do Observatório • ${guild.name}`,
      iconURL: guild.iconURL({ size: 128 }) || undefined,
    })
    .setDescription(
      [
        `🔭 Controle total da sua constelação sem precisar copiar nenhum ID.`,
        '',
        `📊 **Progresso:** ${barraProgresso(configurados, 8, 8)} (\`${configurados}/8\`)  •  ⌨️ **Prefixo:** \`${settings.prefix || '!'}\``,
        dicasAba[activeTab] || dicasAba.canais,
      ].join('\n')
    )
    .addFields(
      {
        name: '📺 Canais Principais',
        value: [
          `> **Registros:** ${formatChannel(settings.log_channel_id)}`,
          `> **Boas-vindas:** ${formatChannel(settings.welcome_channel_id)}`,
          `> **Sugestões:** ${formatChannel(settings.suggestion_channel_id)}`,
          `> **Chamados:** ${formatChannel(settings.ticket_category_id)}`,
        ].join('\n'),
        inline: true,
      },
      {
        name: '🎭 Cargos & Extras',
        value: [
          `> **Equipe:** ${formatRole(settings.staff_role_id)}`,
          `> **Automático:** ${formatRole(settings.autorole_id)}`,
          `> **Voz Temp.:** ${formatChannel(settings.tempvoice_channel_id)}`,
          `> **Estrelas ⭐:** ${formatChannel(settings.starboard_channel_id)}`,
        ].join('\n'),
        inline: true,
      },
      {
        name: '🛡️ Proteção e Experiência',
        value: [
          `**Links:** ${formatToggle(settings.antilink_enabled)}  •  **Flood:** ${formatToggle(settings.antispam_enabled)}  •  **Anti-Raid:** ${formatToggle(settings.antiraid_enabled)}`,
          `**XP:** ${formatToggle(settings.xp_enabled)}  •  **Eventos Relâmpago:** ${formatToggle(settings.events_enabled)}`,
        ].join('\n'),
        inline: false,
      }
    );

  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('painel_tab:canais')
      .setLabel('Canais')
      .setEmoji('📺')
      .setStyle(activeTab === 'canais' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('painel_tab:cargos')
      .setLabel('Cargos')
      .setEmoji('🎭')
      .setStyle(activeTab === 'cargos' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('painel_tab:sistemas')
      .setLabel('Proteção e XP')
      .setEmoji('🛡️')
      .setStyle(activeTab === 'sistemas' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('painel_tab:extras')
      .setLabel('Voz e Mural')
      .setEmoji('✨')
      .setStyle(activeTab === 'extras' ? ButtonStyle.Primary : ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`painel_refresh:${activeTab}`)
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary)
  );

  const components = [navRow];

  if (activeTab === 'canais') {
    components.push(
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId('painel_select:log_channel_id:canais')
          .setPlaceholder('Selecionar Canal de Registros (Auditoria)...')
          .setChannelTypes(ChannelType.GuildText)
      ),
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId('painel_select:welcome_channel_id:canais')
          .setPlaceholder('Selecionar Canal de Boas-vindas...')
          .setChannelTypes(ChannelType.GuildText)
      ),
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId('painel_select:suggestion_channel_id:canais')
          .setPlaceholder('Selecionar Canal de Sugestões...')
          .setChannelTypes(ChannelType.GuildText)
      ),
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId('painel_select:ticket_category_id:canais')
          .setPlaceholder('Selecionar Categoria de Chamados...')
          .setChannelTypes(ChannelType.GuildCategory)
      )
    );
  } else if (activeTab === 'cargos') {
    components.push(
      new ActionRowBuilder().addComponents(
        new RoleSelectMenuBuilder()
          .setCustomId('painel_select:staff_role_id:cargos')
          .setPlaceholder('Selecionar Cargo da Equipe...')
      ),
      new ActionRowBuilder().addComponents(
        new RoleSelectMenuBuilder()
          .setCustomId('painel_select:autorole_id:cargos')
          .setPlaceholder('Selecionar Cargo Automático de Novos Membros...')
      )
    );
  } else if (activeTab === 'sistemas') {
    components.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('painel_toggle:antilink_enabled')
          .setLabel(
            `Bloqueio de Links: ${settings.antilink_enabled ? 'LIGADO' : 'DESLIGADO'}`
          )
          .setEmoji('🔗')
          .setStyle(
            settings.antilink_enabled ? ButtonStyle.Success : ButtonStyle.Danger
          ),
        new ButtonBuilder()
          .setCustomId('painel_toggle:antispam_enabled')
          .setLabel(
            `Bloqueio de Flood: ${settings.antispam_enabled ? 'LIGADO' : 'DESLIGADO'}`
          )
          .setEmoji('🚫')
          .setStyle(
            settings.antispam_enabled ? ButtonStyle.Success : ButtonStyle.Danger
          ),
        new ButtonBuilder()
          .setCustomId('painel_toggle:antiraid_enabled')
          .setLabel(
            `Anti-Raid: ${settings.antiraid_enabled ? 'LIGADO' : 'DESLIGADO'}`
          )
          .setEmoji('🚨')
          .setStyle(
            settings.antiraid_enabled ? ButtonStyle.Success : ButtonStyle.Danger
          ),
        new ButtonBuilder()
          .setCustomId('painel_toggle:xp_enabled')
          .setLabel(
            `XP: ${settings.xp_enabled ? 'LIGADO' : 'DESLIGADO'}`
          )
          .setEmoji('⭐')
          .setStyle(
            settings.xp_enabled ? ButtonStyle.Success : ButtonStyle.Danger
          ),
        new ButtonBuilder()
          .setCustomId('painel_toggle:events_enabled')
          .setLabel(
            `Eventos: ${settings.events_enabled ? 'LIGADO' : 'DESLIGADO'}`
          )
          .setEmoji('⚡')
          .setStyle(
            settings.events_enabled ? ButtonStyle.Success : ButtonStyle.Danger
          )
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('painel_autosetup')
          .setLabel('Auto-Configurar Canais')
          .setEmoji('✨')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('painel_diagnostico')
          .setLabel('Diagnóstico de Saúde')
          .setEmoji('🩺')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('painel_backup')
          .setLabel('Exportar Backup')
          .setEmoji('💾')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setLabel('Painel Web')
          .setEmoji('🌐')
          .setStyle(ButtonStyle.Link)
          .setURL(webUrl)
      )
    );
  } else if (activeTab === 'extras') {
    components.push(
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId('painel_select:tempvoice_channel_id:extras')
          .setPlaceholder('Selecionar Canal de Voz Temporária (Criar Sala)...')
          .setChannelTypes(ChannelType.GuildVoice)
      ),
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId('painel_select:starboard_channel_id:extras')
          .setPlaceholder('Selecionar Canal do Mural de Estrelas ⭐...')
          .setChannelTypes(ChannelType.GuildText)
      )
    );
  }

  return { embeds: [embed], components };
}

module.exports = {
  buildControlPanel,
};
