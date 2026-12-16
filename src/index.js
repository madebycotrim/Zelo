require('dotenv').config();

const {
  Client,
  Collection,
  GatewayIntentBits,
  Partials,
} = require('discord.js');

// Inicializa o banco de dados SQLite (WAL mode e tabelas)
require('./database/db');

const { loadCommands } = require('./handlers/commandHandler');
const { loadEvents } = require('./handlers/eventHandler');
const { loadComponents } = require('./handlers/componentHandler');

if (!process.env.DISCORD_TOKEN) {
  console.error(
    '[ERRO CRÍTICO] A variável DISCORD_TOKEN não foi definida no arquivo .env.'
  );
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessageReactions,
  ],
  partials: [
    Partials.Message,
    Partials.Channel,
    Partials.GuildMember,
    Partials.User,
    Partials.Reaction,
  ],
});

client.commands = new Collection();
client.components = {
  buttons: [],
  modals: [],
  selects: [],
};

// Carregamento automático dos módulos
loadCommands(client);
loadComponents(client);
loadEvents(client);

// Tratamento global de erros para impedir que o bot caia inesperadamente
process.on('unhandledRejection', (reason) => {
  console.error('[ERRO GLOBAL] Promise rejeitada não tratada:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[ERRO GLOBAL] Exceção não capturada:', error);
});

client.on('error', (error) => {
  console.error('[DISCORD CLIENT] Erro interno do cliente:', error);
});

client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error('[LOGIN] Falha ao conectar ao Discord:', error.message);
  process.exit(1);
});
