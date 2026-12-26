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

const BASE_INTENTS = [
  GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMembers,
  GatewayIntentBits.GuildMessages,
  GatewayIntentBits.MessageContent,
  GatewayIntentBits.GuildModeration,
  GatewayIntentBits.GuildVoiceStates,
  GatewayIntentBits.GuildMessageReactions,
];

function createBotClient(withPresences = true) {
  const intents = withPresences
    ? [...BASE_INTENTS, GatewayIntentBits.GuildPresences]
    : [...BASE_INTENTS];

  const instance = new Client({
    intents,
    partials: [
      Partials.Message,
      Partials.Channel,
      Partials.GuildMember,
      Partials.User,
      Partials.Reaction,
    ],
  });

  instance.commands = new Collection();
  instance.components = {
    buttons: [],
    modals: [],
    selects: [],
  };

  loadCommands(instance);
  loadComponents(instance);
  loadEvents(instance);

  instance.on('error', (error) => {
    console.error('[DISCORD CLIENT] Erro interno do cliente:', error);
  });

  return instance;
}

// Tratamento global de erros para impedir que o bot caia inesperadamente
process.on('unhandledRejection', (reason) => {
  console.error('[ERRO GLOBAL] Promise rejeitada não tratada:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[ERRO GLOBAL] Exceção não capturada:', error);
});

const client = createBotClient(true);
client.login(process.env.DISCORD_TOKEN).catch((error) => {
  if (/disallowed intents/i.test(String(error?.message || ''))) {
    console.warn(
      '[ZELO] ⚠️ Ative "Presence Intent" no Portal de Desenvolvedores do Discord para sincronizar a bolinha de status real. Conectando sem ela por enquanto...'
    );
    const fallbackClient = createBotClient(false);
    fallbackClient.login(process.env.DISCORD_TOKEN).catch((err2) => {
      console.error('[LOGIN] Falha ao conectar ao Discord:', err2.message);
      process.exit(1);
    });
    return;
  }
  console.error('[LOGIN] Falha ao conectar ao Discord:', error.message);
  process.exit(1);
});
