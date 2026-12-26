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
      rodapeExtra: 'Atalho: /limpar ou /clear • Mensagens fixadas são sempre protegidas',
    })
      .setTitle(`${emoji('escudo')} Limpeza Rápida do Canal • /limpar · /clear`)
      .setDescription(
        [
          'Escolha abaixo quantas mensagens apagar — **mensagens fixadas ficam protegidas** automaticamente!',
          '',
          '> 🧹 **Limpeza rápida:** escolha um número na primeira linha.',
          '> 🎯 **Por filtro:** apague apenas mensagens de bots, links ou defina um filtro personalizado.',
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
    const embed = criarCartao(client, { cor: 'perigo', rodapeExtra: 'Atalho direto: /moderar @membro ou /moderate @membro' })
      .setTitle(`${emoji('escudo')} Central de Moderação • /moderar · /moderate`)
      .setDescription(
        [
          'Modere qualquer membro sem precisar decorar comandos ou IDs!',
          '',
          '> 👤 **Passo 1:** escolha o membro na lista abaixo.',
          '> 🛡️ **Passo 2:** veja o histórico e aplique **Aviso**, **Silenciar**, **Expulsar** ou **Banir** em 1 clique.',
        ].join('\n')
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
    const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Atalho: /modo-lento ou /slowmode segundos:10' })
      .setTitle('🐢 Modo Lento do Canal • /modo-lento · /slowmode')
      .setDescription(
        [
          `Estado atual em ${channel}: **${current === 0 ? '🟢 Desativado (chat livre)' : `🐢 ${current}s entre mensagens`}**`,
          '',
          '> Clique em um intervalo abaixo para controlar o ritmo do chat:',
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
    const embed = criarCartao(client, { cor: 'sucesso', rodapeExtra: 'Atalho: /desbanir ou /unban • Também disponível no Painel Web' })
      .setTitle('🔓 Desbanir Usuário • /desbanir · /unban')
      .setDescription(
        [
          'Libera o retorno de um usuário banido e registra a ação nos logs da equipe.',
          '',
          '> 💡 **Dica:** se não tiver o ID do usuário, você pode ver a lista de banidos com foto e desbanir em 1 clique pelo **Painel Web**!',
        ].join('\n')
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
    const embed = criarCartao(client, { cor: 'perigo', rodapeExtra: 'Atalho: /bloqueio-geral ou /lockdown' })
      .setTitle('🚨 Bloqueio Geral de Emergência • /bloqueio-geral · /lockdown')
      .setDescription(
        [
          'Em caso de invasão ou raid, use os botões abaixo para **trancar ou liberar todos os canais de texto** em segundos.',
          '',
          '> 🔒 **Trancar:** impede `@everyone` de enviar mensagens em todos os chats.',
          '> 🔓 **Destrancar:** devolve a conversa normal assim que o perigo passar.',
        ].join('\n')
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
    const embed = criarCartao(client, { cor: 'sucesso', rodapeExtra: 'Atalho: /verificacao-painel ou /verify-panel' })
      .setTitle('✅ Portaria de Verificação • /verificacao-painel · /verify-panel')
      .setDescription(
        [
          'Proteja o servidor contra bots e contas falsas com um botão **Verificar-se**!',
          '',
          '> 🎭 Selecione abaixo qual cargo o membro receberá assim que clicar no botão:',
        ].join('\n')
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
    const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Atalho: /painel-cargos ou /role-panel' })
      .setTitle('🎭 Criar Painel de Auto-Cargos • /painel-cargos · /role-panel')
      .setDescription(
        [
          'Deixe os próprios membros escolherem cargos de notificações, cores ou jogos clicando em botões!',
          '',
          '> 🏷️ Selecione de **1 a 5 cargos** no menu abaixo para publicar o painel neste canal:',
        ].join('\n')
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
    const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Atalho: /sugerir ou /suggest' })
      .setTitle('💡 Enviar Sugestão • /sugerir · /suggest')
      .setDescription(
        [
          'Tem uma ideia para deixar o servidor ainda melhor?',
          '',
          '> 🗳️ Clique no botão abaixo, escreva sua ideia e o Zelo publica um cartão com votação ao vivo (**👍 / 👎**) para toda a comunidade!',
        ].join('\n')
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
    const embed = criarCartao(client, { cor: 'principal', rodapeExtra: 'Atalho: /enquete ou /poll • Suporta até 5 opções com botões' })
      .setTitle('📊 Criar Enquete ao Vivo • /enquete · /poll')
      .setDescription(
        [
          'Crie votações interativas com barras de progresso em tempo real!',
          '',
          '> 📝 Clique no botão abaixo para digitar a pergunta e as opções:',
        ].join('\n')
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
    const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Atalho: /apostar ou /bet • Use /diario para ganhar moedas grátis' })
      .setTitle(`${emoji('moeda')} Roleta Estelar • /apostar · /bet`)
      .setDescription(
        [
          `👝 **Sua carteira:** **${formatarMoedas(acc.wallet)}**`,
          'Tente dobrar suas moedas na sorte estelar!',
          '',
          '> 🎲 Escolha o valor da sua aposta nos botões abaixo:',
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
    const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Atalho: /bau ou /chest • Os primeiros 3 que clicarem ganham!' })
      .setTitle('🎁 Soltar Baú de Moedas • /bau · /chest')
      .setDescription(
        [
          `👝 **Sua carteira:** **${formatarMoedas(acc.wallet)}** *(Admins soltam grátis!)*`,
          'Anime o chat soltando um Baú Estelar — os **3 primeiros viajantes** a clicarem levam o prêmio!',
          '',
          '> 💰 Escolha quanto cada ganhador vai receber:',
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
    const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Atalho: /pagar ou /pay usuario:@amigo quantia:100' })
      .setTitle('💸 Transferir Moedas • /pagar · /pay')
      .setDescription(
        [
          `👝 **Sua carteira:** **${formatarMoedas(acc.wallet)}**`,
          '',
          '> 👤 **Passo 1:** selecione abaixo o amigo que vai receber suas moedas.',
          '> 💰 **Passo 2:** digite o valor na janelinha que vai abrir!',
        ].join('\n')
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
