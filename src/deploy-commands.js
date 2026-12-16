require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { REST, Routes } = require('discord.js');

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.CLIENT_ID;
const guildId = process.env.GUILD_ID;

if (!token || !clientId) {
  console.error(
    '[DEPLOY] Defina DISCORD_TOKEN e CLIENT_ID no arquivo .env antes de registrar os comandos.'
  );
  process.exit(1);
}

const commands = [];
const commandsRoot = path.join(__dirname, 'commands');

const categories = fs
  .readdirSync(commandsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

for (const category of categories) {
  const categoryPath = path.join(commandsRoot, category);
  const files = fs
    .readdirSync(categoryPath)
    .filter((file) => file.endsWith('.js'));

  for (const file of files) {
    const command = require(path.join(categoryPath, file));
    if (command?.data?.toJSON) {
      commands.push(command.data.toJSON());
    }
  }
}

const rest = new REST({ version: '10' }).setToken(token);

(async () => {
  try {
    console.log(
      `[DEPLOY] Iniciando o registro de ${commands.length} comando(s) slash...`
    );

    if (guildId) {
      const data = await rest.put(
        Routes.applicationGuildCommands(clientId, guildId),
        { body: commands }
      );
      console.log(
        `[DEPLOY] Sucesso! ${data.length} comando(s) registrado(s) instantaneamente no servidor ${guildId}.`
      );
    } else {
      const data = await rest.put(Routes.applicationCommands(clientId), {
        body: commands,
      });
      console.log(
        `[DEPLOY] Sucesso! ${data.length} comando(s) registrado(s) globalmente.`
      );
    }
  } catch (error) {
    console.error('[DEPLOY] Erro ao registrar os comandos:', error);
    process.exit(1);
  }
})();
