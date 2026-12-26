const fs = require('node:fs');
const path = require('node:path');
const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const PERSONA = require('./persona');

const TEMAS_DIR = path.join(process.cwd(), 'assets', 'temas');

/**
 * Gera uma barra de progresso limpa e moderna (legível no desktop e mobile).
 * Ex: ▰▰▰▰▰▰▱▱▱▱ 60%
 *
 * @param {number} atual
 * @param {number} total
 * @param {number} [tamanho=10]
 * @param {boolean} [mostrarPorcentagem=true]
 */
function barraProgresso(atual, total, tamanho = 10, mostrarPorcentagem = true) {
  const ratio = Math.max(0, Math.min(1, total > 0 ? atual / total : 0));
  const preenchido = Math.round(ratio * tamanho);
  const vazio = tamanho - preenchido;
  const barra = `${'▰'.repeat(preenchido)}${'▱'.repeat(vazio)}`;
  if (!mostrarPorcentagem) return barra;
  return `${barra} \`${Math.round(ratio * 100)}%\``;
}

/**
 * Cria um cartão (Embed) padronizado com a identidade visual do Zelo.
 *
 * @param {import('discord.js').Client | null} client
 * @param {object} [opts]
 * @param {'principal' | 'ouro' | 'sucesso' | 'alerta' | 'perigo' | 'misterio' | 'neutro'} [opts.cor='principal']
 * @param {string} [opts.rodapeExtra]
 */
function criarCartao(client, { cor = 'principal', rodapeExtra = null } = {}) {
  const iconURL = client?.user?.displayAvatarURL?.({ size: 64 }) || undefined;
  const footerText = rodapeExtra
    ? `${PERSONA.rodape} • ${rodapeExtra}`
    : PERSONA.rodape;

  return new EmbedBuilder()
    .setColor(PERSONA.cores[cor] ?? PERSONA.cores.principal)
    .setFooter({ text: footerText, iconURL })
    .setTimestamp();
}

/**
 * Formata valores de moedas no padrão brasileiro.
 * @param {number} valor
 */
function formatarMoedas(valor) {
  return `${Number(valor || 0).toLocaleString('pt-BR')} moedas`;
}

/**
 * Retorna a medalha de posição no ranking.
 * @param {number | null} pos
 */
function medalhaPosicao(pos) {
  if (!pos) return '`Sem posição`';
  if (pos === 1) return '🥇 `#1`';
  if (pos === 2) return '🥈 `#2`';
  if (pos === 3) return '🥉 `#3`';
  return `🏅 \`#${pos}\``;
}

/**
 * Anexa uma arte temática oficial do Zelo (guardiao, loja, festeiro, atendente, gamer)
 * diretamente como thumbnail local do Embed (sem precisar de hospedagem externa).
 *
 * @param {import('discord.js').EmbedBuilder} embed
 * @param {'guardiao' | 'loja' | 'festeiro' | 'atendente' | 'gamer'} tema
 * @returns {import('discord.js').AttachmentBuilder[]}
 */
function anexarTemaZelo(embed, tema) {
  const filePath = path.join(TEMAS_DIR, `${tema}.jpg`);
  if (!fs.existsSync(filePath)) return [];

  const fileName = `zelo-${tema}.jpg`;
  embed.setThumbnail(`attachment://${fileName}`);
  return [new AttachmentBuilder(filePath, { name: fileName })];
}

/**
 * Formata uma duração em segundos para português natural (ex: 30s, 5 min, 2h).
 * @param {number} segundos
 */
function formatarTempo(segundos) {
  const s = Math.max(0, Math.floor(Number(segundos) || 0));
  if (s === 0) return 'Desativado';
  if (s < 60) return `${s} segundo${s === 1 ? '' : 's'}`;
  if (s < 3600) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return rem ? `${m}min ${rem}s` : `${m} minuto${m === 1 ? '' : 's'}`;
  }
  const h = Math.floor(s / 3600);
  const remM = Math.floor((s % 3600) / 60);
  return remM ? `${h}h ${remM}min` : `${h} hora${h === 1 ? '' : 's'}`;
}

/**
 * Cria um cartão padronizado de feedback (sucesso, aviso ou erro) com dica opcional.
 */
function criarFeedback(client, { cor, emojiPrefixo, titulo, descricao, dica = null, campos = [] }) {
  const linhas = [descricao];
  if (dica) linhas.push('', `> 💡 **Dica:** ${dica}`);

  const embed = criarCartao(client, { cor })
    .setTitle(`${emojiPrefixo} ${titulo}`)
    .setDescription(linhas.join('\n'));

  if (Array.isArray(campos) && campos.length > 0) {
    embed.addFields(campos);
  }
  return embed;
}

function criarSucesso(client, titulo, descricao, opts = {}) {
  return criarFeedback(client, { cor: 'sucesso', emojiPrefixo: '✅', titulo, descricao, ...opts });
}

function criarAviso(client, titulo, descricao, opts = {}) {
  return criarFeedback(client, { cor: 'alerta', emojiPrefixo: '⚠️', titulo, descricao, ...opts });
}

function criarErro(client, titulo, descricao, opts = {}) {
  return criarFeedback(client, { cor: 'perigo', emojiPrefixo: '🛡️', titulo, descricao, ...opts });
}

module.exports = {
  barraProgresso,
  criarCartao,
  criarSucesso,
  criarAviso,
  criarErro,
  formatarMoedas,
  formatarTempo,
  medalhaPosicao,
  anexarTemaZelo,
};
