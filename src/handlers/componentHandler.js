const fs = require('node:fs');
const path = require('node:path');

const COMPONENT_TYPES = ['buttons', 'modals', 'selects'];

/**
 * Carrega automaticamente botões, modais e menus de seleção em src/components/<tipo>/*.js
 * Cada componente pode definir `customId` (correspondência exata) ou `prefix` (correspondência por prefixo).
 *
 * @param {import('discord.js').Client} client
 */
function loadComponents(client) {
  const componentsRoot = path.join(__dirname, '..', 'components');
  let totalLoaded = 0;

  for (const type of COMPONENT_TYPES) {
    const folderPath = path.join(componentsRoot, type);
    if (!fs.existsSync(folderPath)) continue;

    const files = fs
      .readdirSync(folderPath)
      .filter((file) => file.endsWith('.js'));

    for (const file of files) {
      const filePath = path.join(folderPath, file);
      const component = require(filePath);

      if (
        (!component?.customId && !component?.prefix) ||
        typeof component.execute !== 'function'
      ) {
        console.warn(
          `[COMPONENTES] Ignorando ${type}/${file}: defina "customId" ou "prefix" e "execute".`
        );
        continue;
      }

      client.components[type].push(component);
      totalLoaded += 1;
    }
  }

  console.log(
    `[COMPONENTES] ${totalLoaded} componente(s) interativo(s) carregado(s) com sucesso.`
  );
}

/**
 * Encontra o manipulador correspondente ao customId dentro de um tipo de componente.
 * @param {Array<{ customId?: string, prefix?: string, execute: Function }>} list
 * @param {string} customId
 */
function resolveComponent(list, customId) {
  return (
    list.find((item) => item.customId && item.customId === customId) ||
    list.find((item) => item.prefix && customId.startsWith(item.prefix)) ||
    null
  );
}

module.exports = {
  loadComponents,
  resolveComponent,
};
