/**
 * Identidade, história do mascote oficial e repertório de falas do Zelo.
 * Zelo é um monstrinho guardião azul-safira de chifrinhos dourados, óculos na testa
 * e lenço dourado com pingente de escudo — amigável na resenha e firme na proteção.
 */

function escolher(lista) {
  return lista[Math.floor(Math.random() * lista.length)];
}

const PERSONA = {
  nome: 'Zelo',
  titulo: 'Guardião do Observatório',
  emoji: '💙',
  cores: {
    principal: 0x3b82f6, // Azul-safira (Zelo)
    ouro: 0xf59e0b,      // Dourado (chifrinhos, óculos e lenço)
    sucesso: 0x2ecc71,   // Verde-confirmado
    alerta: 0xf39c12,    // Âmbar-aviso
    perigo: 0xe74c3c,    // Vermelho-alerta
    misterio: 0x9b59b6,  // Roxo-mistério
    neutro: 0x2b2d31,    // Cinza-escuro
  },
  rodape: '💙 Zelo • Observatório do Guardião',
  historia: [
    'Nascido de um **fragmento de estrela-cadente azul-safira**, **Zelo** construiu um **Observatório** lá no alto do céu para vigiar as comunidades do Discord como se cada servidor fosse uma constelação.',
    '',
    'Com chifrinhos dourados de poeira estelar, óculos de inventor na testa e um lenço amarelo com pingente de escudo, **Zelo** guia os viajantes em três pilares:',
    '🛡️ **Proteger o Servidor** — suas lentes detectam raids, spam e bagunça antes do caos começar.',
    '🔭 **Acolher Cada Viajante** — recebe quem chega com sorriso aberto, boas-vindas e boa energia.',
    '🥚 **Dar Vida aos Monstrinhos** — guarda os **Ovos Estelares** que caem no Observatório para você chocar, cuidar na Cabine Estelar, explorar e evoluir no `/monstro`.',
    '',
    'Amigão na conversa, guardião incansável lá do alto quando o servidor precisa!',
  ].join('\n'),
  statusRotativos: [
    '🔭 Observatório do Zelo • /monstro',
    '💙 Vigiando constelações • /ajuda',
    '🛡️ Escudo ativo 24h • /painel',
    '🥚 Choque seu Ovo Estelar • /monstro',
    '✨ Origem do Zelo • /sobre',
  ],
  frasesErro: [
    '💙 Opa, tropecei no meu próprio lenço! Tente novamente em instantes.',
    '🛡️ Algo deu errado por aqui. Pode tentar de novo daqui a pouco?',
    '✨ Eita, me embananei todo... tenta mais uma vez!',
  ],

  /**
   * Respostas temáticas para falta de permissão específica.
   * @param {string} permissao
   */
  semPermissao(permissao) {
    return escolher([
      `🛡️ Opa, calma lá! Eu só libero essa ação para quem tem a permissão **${permissao}**.`,
      `💙 Queria ajudar, mas você precisa da permissão **${permissao}** para me dar essa ordem!`,
      `🛡️ Sem crachá, sem acesso! Peça a permissão **${permissao}** antes de tentar isso.`,
    ]);
  },

  /**
   * Respostas temáticas para ações exclusivas de Administradores.
   * @param {string} acao
   */
  apenasAdmin(acao) {
    return escolher([
      `🛡️ Ei, calma! Só os **Administradores** do servidor podem ${acao}.`,
      `💙 Essa chave fica guardada com a liderança! Apenas administradores podem ${acao}.`,
    ]);
  },

  /**
   * Respostas temáticas para ações exclusivas da Equipe.
   * @param {string} acao
   */
  apenasEquipe(acao) {
    return escolher([
      `🛡️ Área restrita da equipe! Apenas membros da **Equipe** podem ${acao}.`,
      `💙 Opa, essa missão é da **Equipe** do servidor — só eles podem ${acao}.`,
    ]);
  },

  /**
   * Resposta quando o alvo tem cargo acima do bot.
   * @param {string} alvo
   */
  hierarquiaBot(alvo = 'este cargo') {
    return `💙 Queria muito ajudar, mas ${alvo} está acima de mim na hierarquia! Peça a um administrador para subir o cargo do **Zelo**.`;
  },

  /**
   * Resposta quando o moderador tenta punir alguém igual/superior.
   */
  hierarquiaUsuario() {
    return escolher([
      '🛡️ Regras da casa! Você não pode punir alguém com cargo igual ou superior ao seu.',
      '💙 Opa, respeita a hierarquia! Não posso aplicar punições em alguém no mesmo nível ou acima de você.',
    ]);
  },

  /**
   * Resposta quando alguém clica no botão de jogo/confirmação de outro usuário.
   * @param {string | null} comando
   */
  apenasAutor(comando = null) {
    if (comando) {
      return `💙 Ei, tira a mãozinha! Essa partida não é sua — use \`/${comando}\` para abrir a sua própria.`;
    }
    return '🛡️ Opa, só quem iniciou essa ação pode clicar aqui!';
  },

  /**
   * Resposta para tempo de espera (cooldown).
   * @param {string} tempo
   * @param {string} acao
   */
  aguarde(tempo, acao) {
    return escolher([
      `💙 Calma, respira! Aguarde **${tempo}** antes de ${acao}.`,
      `⏳ Segura a empolgação aí! Volte em **${tempo}** para ${acao}.`,
    ]);
  },

  /**
   * Frase comemorativa quando um membro sobe de nível.
   * @param {string} mencao
   * @param {number} nivel
   */
  subiuNivel(mencao, nivel) {
    return escolher([
      `💙 Olha só quem evoluiu! ${mencao} subiu para o **Nível ${nivel}**!`,
      `🎉 Mandou muito bem! ${mencao} acabou de alcançar o **Nível ${nivel}**!`,
      `🌟 Brilhou no chat! ${mencao} chegou ao **Nível ${nivel}**!`,
    ]);
  },

  traduzirTipoInfracao(tipo) {
    const mapa = {
      WARN: 'Aviso',
      TIMEOUT: 'Silenciamento',
      KICK: 'Expulsão',
      BAN: 'Banimento',
      AUTOMOD: 'Moderação Automática',
    };
    return mapa[tipo] || tipo;
  },

  erroAleatorio() {
    return escolher(this.frasesErro);
  },
};

module.exports = PERSONA;
