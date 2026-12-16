const fs = require('node:fs');
const path = require('node:path');

/**
 * Carrega automaticamente todos os eventos em src/events/*.js
 * @param {import('discord.js').Client} client
 */
function loadEvents(client) {
  const eventsPath = path.join(__dirname, '..', 'events');
  if (!fs.existsSync(eventsPath)) return;

  const files = fs
    .readdirSync(eventsPath)
    .filter((file) => file.endsWith('.js'));

  let loadedCount = 0;

  for (const file of files) {
    const filePath = path.join(eventsPath, file);
    const event = require(filePath);

    if (!event?.name || typeof event.execute !== 'function') {
      console.warn(
        `[EVENTOS] Ignorando ${file}: propriedade "name" ou "execute" ausente.`
      );
      continue;
    }

    if (event.once) {
      client.once(event.name, (...args) => event.execute(...args, client));
    } else {
      client.on(event.name, (...args) => event.execute(...args, client));
    }

    loadedCount += 1;
  }

  console.log(`[EVENTOS] ${loadedCount} evento(s) carregado(s) com sucesso.`);
}

module.exports = { loadEvents };
