const fs = require('node:fs');
const path = require('node:path');
const { getEnglishAlias } = require('../utils/commandI18n');

/**
 * Carrega automaticamente todos os comandos slash em src/commands/<categoria>/*.js
 * e registra seus aliases bilíngues (PT-BR / EN) em client.commandAliases.
 * @param {import('discord.js').Client} client
 */
function loadCommands(client) {
  const commandsRoot = path.join(__dirname, '..', 'commands');
  if (!fs.existsSync(commandsRoot)) return;

  if (!client.commandAliases) {
    client.commandAliases = new Map();
  }
  client.commandAliases.clear();

  const categories = fs
    .readdirSync(commandsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  let loadedCount = 0;

  for (const category of categories) {
    const categoryPath = path.join(commandsRoot, category);
    const files = fs
      .readdirSync(categoryPath)
      .filter((file) => file.endsWith('.js'));

    for (const file of files) {
      const filePath = path.join(categoryPath, file);
      const command = require(filePath);

      if (!command?.data || typeof command.execute !== 'function') {
        console.warn(
          `[COMANDOS] Ignorando ${category}/${file}: propriedade "data" ou "execute" ausente.`
        );
        continue;
      }

      command.category = category;
      const enAlias = getEnglishAlias(command.data.name);
      if (enAlias) {
        command.enName = enAlias;
        client.commandAliases.set(enAlias, command.data.name);
      }
      client.commands.set(command.data.name, command);
      loadedCount += 1;
    }
  }

  console.log(
    `[COMANDOS] ${loadedCount} comando(s) carregado(s) com sucesso (+${client.commandAliases.size} aliases EN).`
  );
}

module.exports = { loadCommands };
