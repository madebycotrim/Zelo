const { MessageFlags } = require('discord.js');
const economyRepo = require('../../database/repositories/economyRepo');
const { buildBankView } = require('../../commands/economia/banco');
const PERSONA = require('../../utils/persona');

module.exports = {
  prefix: 'bank_quick:',

  async execute(interaction, client) {
    const [, action, ownerId] = interaction.customId.split(':');

    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: PERSONA.apenasAutor('banco'),
        flags: MessageFlags.Ephemeral,
      });
    }

    const acc = economyRepo.getAccount(interaction.guildId, interaction.user.id);

    if (action === 'deposit' && acc.wallet > 0) {
      economyRepo.deposit(interaction.guildId, interaction.user.id, acc.wallet);
    } else if (action === 'withdraw' && acc.bank > 0) {
      economyRepo.withdraw(interaction.guildId, interaction.user.id, acc.bank);
    }

    const updatedView = buildBankView(
      client,
      interaction.guildId,
      interaction.user,
      true
    );

    await interaction.update(updatedView);
  },
};
