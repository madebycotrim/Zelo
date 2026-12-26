const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
} = require('discord.js');
const socialRepo = require('../../database/repositories/socialRepo');
const { criarCartao } = require('../../utils/ui');
const { emoji } = require('../../utils/emojis');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('casar')
    .setDescription('Peça alguém em casamento no servidor ou veja seu estado civil!')
    .setDMPermission(false)
    .addUserOption((opt) =>
      opt
        .setName('usuario')
        .setDescription('Pessoa que você quer pedir em casamento (deixe vazio para ver seu status).')
        .setRequired(false)
    ),

  async execute(interaction, client) {
    const target = interaction.options.getUser('usuario');
    const myMarriage = socialRepo.getMarriage(interaction.guildId, interaction.user.id);

    // Sem usuário -> mostra estado civil + botão de divórcio se casado
    if (!target) {
      if (!myMarriage) {
        const embed = criarCartao(client, { cor: 'principal' })
          .setTitle('💍 Estado Civil • Solteiro(a)')
          .setDescription(
            `${emoji('feliz')} Você está solteiro(a) neste servidor!\n\n> Use \`/casar usuario:@alguem\` para fazer um pedido de casamento com botões interativos.`
          );
        return interaction.reply({ embeds: [embed] });
      }

      const partnerId =
        myMarriage.user1_id === interaction.user.id
          ? myMarriage.user2_id
          : myMarriage.user1_id;

      const embed = criarCartao(client, { cor: 'ouro', rodapeExtra: 'Registro Estelar • Observatório do Zelo' })
        .setTitle('💍 Certidão de União Estelar')
        .setDescription(
          [
            `💖 ${interaction.user} & <@${partnerId}>`,
            `📅 Casados desde <t:${myMarriage.married_at}:D> (<t:${myMarriage.married_at}:R>)`,
          ].join('\n')
        );

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`marry:divorce:${interaction.user.id}`)
          .setLabel('Divorciar')
          .setEmoji('💔')
          .setStyle(ButtonStyle.Danger)
      );

      return interaction.reply({ embeds: [embed], components: [row] });
    }

    if (target.bot || target.id === interaction.user.id) {
      return interaction.reply({
        content: '💙 Opa! Você não pode casar consigo mesmo ou com um bot.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (myMarriage) {
      return interaction.reply({
        content: '💍 Você já é casado(a) neste servidor! Use `/casar` para ver sua certidão.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const targetMarriage = socialRepo.getMarriage(interaction.guildId, target.id);
    if (targetMarriage) {
      return interaction.reply({
        content: `💔 **${target.username}** já é casado(a) com outra pessoa neste servidor!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const embed = criarCartao(client, {
      cor: 'ouro',
      rodapeExtra: `Observatório do Zelo • Apenas ${target.username} pode responder`,
    })
      .setTitle('💍 Pedido de Casamento sob as Estrelas!')
      .setDescription(
        [
          `${emoji('festa')} ${interaction.user} se ajoelhou sob o céu do Observatório e pediu ${target} em casamento!`,
          '',
          `> **${target.username}**, você aceita unir sua constelação com **${interaction.user.username}**?`,
        ].join('\n')
      )
      .setThumbnail(target.displayAvatarURL({ size: 256 }));

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`marry:accept:${interaction.user.id}:${target.id}`)
        .setLabel('Aceito! 💍')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`marry:decline:${interaction.user.id}:${target.id}`)
        .setLabel('Recusar')
        .setEmoji('💔')
        .setStyle(ButtonStyle.Danger)
    );

    return interaction.reply({
      content: `${target}`,
      embeds: [embed],
      components: [row],
    });
  },
};
