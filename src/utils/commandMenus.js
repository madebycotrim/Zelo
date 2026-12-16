const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  UserSelectMenuBuilder,
  RoleSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');
const { criarCartao, formatarMoedas, anexarTemaZelo } = require('./ui');
const { emoji } = require('./emojis');
const economyRepo = require('../database/repositories/economyRepo');

/**
 * Helper que responde tanto a Interaction (ephemeral) quanto a Message (comando por prefixo).
 */
function replyMenu(target, payload) {
  const isInteraction = typeof target.isChatInputCommand === 'function';
  if (isInteraction) {
    return target.reply({ ...payload, flags: MessageFlags.Ephemeral });
  }
  return target.reply(payload);
}

/**
 * Menus interativos exibidos quando o usuário executa um comando sem preencher opções
 * (funciona tanto em /comando quanto em <prefixo>comando).
 */
async function sendCommandMenu(target, client, type) {
  const guildId = target.guildId || target.guild?.id;
  const user = target.user || target.author;
  const channel = target.channel;
  if (type === 'limpar') {
    const embed = criarCartao(client, {
      cor: 'principal',
      rodapeExtra: 'Dica: você também pode usar /limpar quantidade:20 filtro:bots',
    })
      .setTitle(`${emoji('escudo')} Menu de Limpeza • /limpar`)
      .setDescription(
        [
          'Apague até **500 mensagens** do canal com proteção automática de **mensagens fixadas** e transcrição nos logs.',
          '',
          '> Clique em um botão abaixo para fazer a faxina agora ou personalize:',
        ].join('\n')
      );

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('cmenu_btn:limpar:10').setLabel('10 msgs').setEmoji('🧹').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:limpar:25').setLabel('25 msgs').setEmoji('🧹').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:limpar:50').setLabel('50 msgs').setEmoji('🧹').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:limpar:100').setLabel('100 msgs').setEmoji('🧹').setStyle(ButtonStyle.Danger)
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('cmenu_btn:limpar:bots').setLabel('Só Bots (50)').setEmoji('🤖').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('cmenu_btn:limpar:links').setLabel('Só Links (50)').setEmoji('🔗').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('cmenu_btn:limpar:custom').setLabel('Personalizado').setEmoji('📝').setStyle(ButtonStyle.Success)
    );

    const files = anexarTemaZelo(embed, 'guardiao');
    return replyMenu(target, { embeds: [embed], components: [row1, row2], files });
  }

  if (type === 'moderar') {
    const embed = criarCartao(client, { cor: 'perigo', rodapeExtra: 'Dica: /moderar usuario:@membro abre direto' })
      .setTitle(`${emoji('escudo')} Central de Moderação • /moderar`)
      .setDescription(
        'Escolha um membro no menu abaixo para abrir a **ficha completa** (histórico de infrações, aviso, silenciar, expulsar ou banir).'
      );

    const row = new ActionRowBuilder().addComponents(
      new UserSelectMenuBuilder()
        .setCustomId('cmenu_sel:moderar')
        .setPlaceholder('Selecione o membro que deseja moderar...')
    );

    const files = anexarTemaZelo(embed, 'guardiao');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'modo-lento') {
    const current = channel.rateLimitPerUser || 0;
    const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Dica: /modo-lento segundos:10 aplica direto' })
      .setTitle('🐢 Modo Lento do Canal • /modo-lento')
      .setDescription(
        [
          `Intervalo atual em ${channel}: **${current === 0 ? 'Desativado' : `${current}s`}**`,
          '',
          '> Escolha o tempo entre mensagens clicando abaixo:',
        ].join('\n')
      );

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('cmenu_btn:slowmode:0').setLabel('Desativar').setEmoji('🟢').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('cmenu_btn:slowmode:5').setLabel('5s').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('cmenu_btn:slowmode:10').setLabel('10s').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('cmenu_btn:slowmode:30').setLabel('30s').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:slowmode:60').setLabel('1 min').setStyle(ButtonStyle.Primary)
    );

    const files = anexarTemaZelo(embed, 'guardiao');
    return replyMenu(target, { embeds: [embed], components: [row1], files });
  }

  if (type === 'desbanir') {
    const embed = criarCartao(client, { cor: 'sucesso' })
      .setTitle('🔓 Desbanir Usuário • /desbanir')
      .setDescription(
        'Remove o banimento de um usuário pelo **ID numérico** e registra nos logs de auditoria.\n\n> Clique abaixo para informar o ID e o motivo:'
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('cmenu_btn:desbanir_modal')
        .setLabel('Informar ID para Desbanir')
        .setEmoji('🔓')
        .setStyle(ButtonStyle.Success)
    );

    const files = anexarTemaZelo(embed, 'guardiao');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'bloqueio-geral') {
    const embed = criarCartao(client, { cor: 'perigo' })
      .setTitle('🚨 Bloqueio Geral de Emergência • /bloqueio-geral')
      .setDescription(
        'Tranca ou libera **todos os canais de texto** do servidor de uma só vez em caso de ataque/raid.'
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('cmenu_btn:lockdown:ativar')
        .setLabel('Trancar Todo o Servidor')
        .setEmoji('🔒')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId('cmenu_btn:lockdown:desativar')
        .setLabel('Destrancar Servidor')
        .setEmoji('🔓')
        .setStyle(ButtonStyle.Success)
    );

    const files = anexarTemaZelo(embed, 'guardiao');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'verificacao-painel') {
    const embed = criarCartao(client, { cor: 'sucesso' })
      .setTitle('✅ Painel de Verificação • /verificacao-painel')
      .setDescription(
        'Escolha abaixo o **cargo de Verificado** para publicar o painel de portaria do Zelo neste canal imediatamente.'
      );

    const row = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId('cmenu_sel:verificacao_role')
        .setPlaceholder('Escolha o cargo que será entregue ao verificar...')
    );

    const files = anexarTemaZelo(embed, 'guardiao');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'painel-cargos') {
    const embed = criarCartao(client, { cor: 'principal' })
      .setTitle('🎭 Criar Painel de Cargos • /painel-cargos')
      .setDescription(
        'Selecione de **1 a 5 cargos** no menu abaixo para publicar um painel com botões de clique instantâneo neste canal!'
      );

    const row = new ActionRowBuilder().addComponents(
      new RoleSelectMenuBuilder()
        .setCustomId('cmenu_sel:painel_cargos_roles')
        .setPlaceholder('Selecione até 5 cargos para o painel...')
        .setMinValues(1)
        .setMaxValues(5)
    );

    const files = anexarTemaZelo(embed, 'festeiro');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'sugerir') {
    const embed = criarCartao(client, { cor: 'principal' })
      .setTitle('💡 Enviar Sugestão • /sugerir')
      .setDescription(
        'Envie sua ideia para o canal de sugestões do servidor com botões de votação (**Aprovar** / **Reprovar**) para a comunidade!'
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('cmenu_btn:sugerir_modal')
        .setLabel('Escrever Minha Sugestão')
        .setEmoji('💡')
        .setStyle(ButtonStyle.Primary)
    );

    const files = anexarTemaZelo(embed, 'festeiro');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'enquete') {
    const embed = criarCartao(client, { cor: 'principal' })
      .setTitle('📊 Criar Enquete ao Vivo • /enquete')
      .setDescription(
        'Monte uma enquete interativa com barras de porcentagem em tempo real.\n\n> Clique abaixo para preencher a pergunta e as opções:'
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('cmenu_btn:enquete_modal')
        .setLabel('Criar Nova Enquete')
        .setEmoji('📊')
        .setStyle(ButtonStyle.Primary)
    );

    const files = anexarTemaZelo(embed, 'festeiro');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'apostar') {
    const acc = economyRepo.getAccount(guildId, user.id);
    const embed = criarCartao(client, { cor: 'ouro' })
      .setTitle(`${emoji('moeda')} Roleta da Sorte • /apostar`)
      .setDescription(
        [
          `Sua carteira atual: **${formatarMoedas(acc.wallet)}**`,
          'Aposte moedas para tentar dobrar o valor na hora!',
          '',
          '> Escolha o valor da aposta abaixo:',
        ].join('\n')
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('cmenu_btn:apostar:50').setLabel('50').setEmoji('🪙').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('cmenu_btn:apostar:100').setLabel('100').setEmoji('🪙').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:apostar:250').setLabel('250').setEmoji('🪙').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:apostar:half').setLabel('Metade').setEmoji('🎲').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('cmenu_btn:apostar:all').setLabel('Tudo!').setEmoji('🔥').setStyle(ButtonStyle.Danger)
    );

    const files = anexarTemaZelo(embed, 'loja');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'bau') {
    const acc = economyRepo.getAccount(guildId, user.id);
    const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Os primeiros 3 que clicarem ganham!' })
      .setTitle('🎁 Soltar Baú de Moedas • /bau')
      .setDescription(
        [
          `Sua carteira atual: **${formatarMoedas(acc.wallet)}** *(Admins soltam sem desconto)*`,
          'Escolha o prêmio por pessoa (**3 vagas**) para soltar um Baú no chat agora:',
        ].join('\n')
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('cmenu_btn:bau:100').setLabel('100 / pessoa').setEmoji('🎁').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('cmenu_btn:bau:250').setLabel('250 / pessoa').setEmoji('🎁').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:bau:500').setLabel('500 / pessoa').setEmoji('💰').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('cmenu_btn:bau:1000').setLabel('1.000 / pessoa').setEmoji('👑').setStyle(ButtonStyle.Danger)
    );

    const files = anexarTemaZelo(embed, 'loja');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }

  if (type === 'pagar') {
    const acc = economyRepo.getAccount(guildId, user.id);
    const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Dica: /pagar usuario:@amigo quantia:100' })
      .setTitle('💸 Transferir Moedas • /pagar')
      .setDescription(
        `Sua carteira atual: **${formatarMoedas(acc.wallet)}**\n\n> Selecione abaixo quem vai receber as moedas:`
      );

    const row = new ActionRowBuilder().addComponents(
      new UserSelectMenuBuilder()
        .setCustomId('cmenu_sel:pagar_user')
        .setPlaceholder('Escolha o membro para enviar moedas...')
    );

    const files = anexarTemaZelo(embed, 'loja');
    return replyMenu(target, { embeds: [embed], components: [row], files });
  }
}

module.exports = {
  sendCommandMenu,
};
