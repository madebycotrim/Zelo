const { EmbedBuilder } = require('discord.js');
const db = require('../database/db');

function getGuildAlerts(guildId) {
  return db
    .prepare('SELECT * FROM social_alerts WHERE guild_id = ? ORDER BY id DESC')
    .all(guildId);
}

function addAlert({ guildId, platform = 'youtube', sourceId, label, channelId, customMessage }) {
  const res = db
    .prepare(
      `INSERT INTO social_alerts (guild_id, platform, source_id, label, channel_id, custom_message)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(guildId, platform, sourceId.trim(), label.trim(), channelId, customMessage || null);
  return db.prepare('SELECT * FROM social_alerts WHERE id = ?').get(res.lastInsertRowid);
}

function removeAlert(guildId, id) {
  db.prepare('DELETE FROM social_alerts WHERE guild_id = ? AND id = ?').run(guildId, id);
  return getGuildAlerts(guildId);
}

async function fetchLatestYoutubeVideo(channelId) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  const res = await fetch(url).catch(() => null);
  if (!res || !res.ok) return null;
  const xml = await res.text();
  const entryMatch = xml.match(/<entry>([\s\S]*?)<\/entry>/);
  if (!entryMatch) return null;
  const entry = entryMatch[1];
  const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
  const title = entry.match(/<title>([^<]+)<\/title>/)?.[1] || 'Novo vídeo publicado!';
  const author = entry.match(/<name>([^<]+)<\/name>/)?.[1] || 'YouTube';
  if (!videoId) return null;
  return {
    videoId,
    title: title.replace(/&amp;/g, '&').replace(/&quot;/g, '"'),
    author,
    url: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

async function pollSocialAlerts(client) {
  const alerts = db.prepare('SELECT * FROM social_alerts').all();
  for (const alert of alerts) {
    if (alert.platform !== 'youtube') continue;
    const latest = await fetchLatestYoutubeVideo(alert.source_id);
    if (!latest) continue;

    // Primeira verificação: apenas grava o último vídeo sem fazer spam
    if (!alert.last_item_id) {
      db.prepare('UPDATE social_alerts SET last_item_id = ? WHERE id = ?').run(
        latest.videoId,
        alert.id
      );
      continue;
    }

    if (alert.last_item_id === latest.videoId) continue;

    db.prepare('UPDATE social_alerts SET last_item_id = ? WHERE id = ?').run(
      latest.videoId,
      alert.id
    );

    const guild = client.guilds.cache.get(alert.guild_id);
    if (!guild) continue;
    const ch = await guild.channels.fetch(alert.channel_id).catch(() => null);
    if (!ch || !ch.isTextBased()) continue;

    const msgText =
      alert.custom_message && alert.custom_message.trim()
        ? alert.custom_message
            .replace(/\{canal\}/gi, alert.label || latest.author)
            .replace(/\{titulo\}/gi, latest.title)
            .replace(/\{link\}/gi, latest.url)
        : `🔔 **${alert.label || latest.author}** acabou de postar um vídeo novo no YouTube!\n${latest.url}`;

    const embed = new EmbedBuilder()
      .setColor(0xff0033)
      .setTitle(latest.title.slice(0, 256))
      .setURL(latest.url)
      .setAuthor({ name: `YouTube • ${alert.label || latest.author}` })
      .setImage(`https://i.ytimg.com/vi/${latest.videoId}/hqdefault.jpg`)
      .setTimestamp();

    await ch.send({ content: msgText, embeds: [embed] }).catch(() => null);
  }
}

function startSocialAlertsScheduler(client) {
  setTimeout(() => pollSocialAlerts(client).catch(() => {}), 20_000);
  setInterval(() => pollSocialAlerts(client).catch(() => {}), 5 * 60_000);
}

module.exports = {
  getGuildAlerts,
  addAlert,
  removeAlert,
  startSocialAlertsScheduler,
};
