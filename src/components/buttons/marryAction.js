const { MessageFlags } = require('discord.js');
const socialRepo = require('../../database/repositories/socialRepo');
const { criarCartao } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');

module.exports = {
  prefix: 'marry:',

  async execute(interaction, client) {
    const parts = interaction.customId.split(':');
    const action = parts[1];
    const user1Id = parts[2];
    const user2Id = parts[3];

    if (action === 'divorce') {
      if (interaction.user.id !== user1Id) {
        return interaction.reply({
          content: '❌ Apenas o dono da certidão pode clicar aqui.',
          flags: MessageFlags.Ephemeral,
        });
      }
      socialRepo.deleteMarriage(interaction.guildId, user1Id);
      const embed = criarCartao(client, { cor: 'neutro' })
        .setTitle('💔 Divórcio Concluído')
        .setDescription(`${interaction.user} agora está solteiro(a) novamente.`);
      return interaction.update({ embeds: [embed], components: [] });
    }

    if (interaction.user.id !== user2Id) {
      return interaction.reply({
        content: `💍 Ei, apenas <@${user2Id}> pode responder a este pedido!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'decline') {
      const embed = criarCartao(client, { cor: 'perigo' })
        .setTitle('💔 Pedido Recusado')
        .setDescription(`<@${user2Id}> recusou o pedido de <@${user1Id}>... força, guerreiro(a)!`);
      return interaction.update({ embeds: [embed], components: [] });
    }

    if (action === 'accept') {
      if (
        socialRepo.getMarriage(interaction.guildId, user1Id) ||
        socialRepo.getMarriage(interaction.guildId, user2Id)
      ) {
        return interaction.update({
          content: '⚠️ Um dos dois já se casou antes desta resposta!',
          embeds: [],
          components: [],
        });
      }

      socialRepo.createMarriage(interaction.guildId, user1Id, user2Id);
      const embed = criarCartao(client, { cor: 'sucesso', rodapeExtra: 'Observatório do Zelo • União Estelar' })
        .setTitle(`${emoji('festa')} 💍 RECÉM-CASADOS SOB AS ESTRELAS!`)
        .setDescription(
          [
            `💖 Parabéns! <@${user1Id}> e <@${user2Id}> agora estão oficialmente casados no céu do Observatório!`,
            '',
            '> Use `/casar` a qualquer momento para ver a certidão estelar de vocês.',
          ].join('\n')
        );
      return interaction.update({ embeds: [embed], components: [] });
    }
  },
};
