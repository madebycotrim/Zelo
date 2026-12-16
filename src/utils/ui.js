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

module.exports = {
  barraProgresso,
  criarCartao,
  formatarMoedas,
  medalhaPosicao,
  anexarTemaZelo,
};
