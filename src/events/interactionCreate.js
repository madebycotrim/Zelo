const { Events, MessageFlags } = require('discord.js');
const { resolveComponent } = require('../handlers/componentHandler');
const { resolveCanonicalCommand } = require('../utils/commandI18n');
const PERSONA = require('../utils/persona');

module.exports = {
  name: Events.InteractionCreate,

  async execute(interaction, client) {
    try {
      // Comandos Slash (/) — aceita tanto o nome em PT-BR quanto o alias em EN
      if (interaction.isChatInputCommand()) {
        const canonicalName =
          client.commandAliases?.get(interaction.commandName) ||
          resolveCanonicalCommand(interaction.commandName);
        const command = client.commands.get(canonicalName);
        if (!command) {
          return interaction.reply({
            content: '❌ Comando não encontrado ou desatualizado.',
            flags: MessageFlags.Ephemeral,
          });
        }

        await command.execute(interaction, client);
        return;
      }

      // Botões
      if (interaction.isButton()) {
        const handler = resolveComponent(
          client.components.buttons,
          interaction.customId
        );
        if (handler) {
          await handler.execute(interaction, client);
        }
        return;
      }

      // Menus de Seleção (String, Canal, Cargo, Usuário)
      if (interaction.isAnySelectMenu()) {
        const handler = resolveComponent(
          client.components.selects,
          interaction.customId
        );
        if (handler) {
          await handler.execute(interaction, client);
        }
        return;
      }

      // Modais
      if (interaction.isModalSubmit()) {
        const handler = resolveComponent(
          client.components.modals,
          interaction.customId
        );
        if (handler) {
          await handler.execute(interaction, client);
        }
      }
    } catch (error) {
      console.error(
        `[INTERAÇÃO] Erro ao processar interação (${interaction.type}):`,
        error
      );

      const errorPayload = {
        content: PERSONA.erroAleatorio(),
        flags: MessageFlags.Ephemeral,
      };

      if (interaction.replied || interaction.deferred) {
        await interaction.followUp(errorPayload).catch(() => null);
      } else {
        await interaction.reply(errorPayload).catch(() => null);
      }
    }
  },
};
