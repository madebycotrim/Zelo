const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = process.cwd();
const HAS_DEPS = fs.existsSync(path.join(ROOT, 'node_modules', 'discord.js'));

test('Todas as 5 artes temáticas do Zelo existem em assets/temas/', () => {
  const temas = ['guardiao', 'loja', 'festeiro', 'atendente', 'gamer'];
  for (const tema of temas) {
    const file = path.join(ROOT, 'assets', 'temas', `${tema}.jpg`);
    assert.ok(fs.existsSync(file), `Arte ausente: assets/temas/${tema}.jpg`);
    assert.ok(fs.statSync(file).size > 1024, `Arte corrompida: ${tema}.jpg`);
  }
});

test('Personalidade do Zelo (persona.js) gera falas PT-BR válidas', () => {
  const PERSONA = require(path.join(ROOT, 'src', 'utils', 'persona.js'));
  assert.equal(PERSONA.nome, 'Zelo');
  assert.ok(PERSONA.semPermissao('Banir Membros').includes('Banir Membros'));
  assert.ok(PERSONA.apenasAdmin('testar').length > 10);
  assert.ok(PERSONA.apenasEquipe('testar').length > 10);
  assert.ok(PERSONA.aguarde('5 minutos', 'continuar').includes('5 minutos'));
  assert.equal(PERSONA.traduzirTipoInfracao('WARN'), 'Aviso');
  assert.equal(PERSONA.traduzirTipoInfracao('TIMEOUT'), 'Silenciamento');
});

test('Não existem customIds ou prefixos duplicados entre componentes', { skip: !HAS_DEPS }, () => {
  const types = ['buttons', 'modals', 'selects'];
  for (const type of types) {
    const dir = path.join(ROOT, 'src', 'components', type);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js'));
    const seen = new Set();

    for (const file of files) {
      const comp = require(path.join(dir, file));
      const key = comp.customId || comp.prefix;
      assert.ok(key, `Componente sem customId/prefix: ${type}/${file}`);
      assert.equal(typeof comp.execute, 'function', `Sem execute(): ${type}/${file}`);
      assert.ok(!seen.has(key), `Chave duplicada "${key}" em ${type}/${file}`);
      seen.add(key);
    }
  }
});

test('Todos os comandos slash carregam e serializam JSON válido', { skip: !HAS_DEPS }, () => {
  const commandsRoot = path.join(ROOT, 'src', 'commands');
  const categories = fs
    .readdirSync(commandsRoot, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  const names = new Set();
  for (const cat of categories) {
    const files = fs
      .readdirSync(path.join(commandsRoot, cat))
      .filter((f) => f.endsWith('.js'));

    for (const file of files) {
      const cmd = require(path.join(commandsRoot, cat, file));
      assert.ok(cmd?.data?.toJSON, `Comando inválido: ${cat}/${file}`);
      assert.equal(typeof cmd.execute, 'function', `Sem execute(): ${cat}/${file}`);
      const json = cmd.data.toJSON();
      assert.ok(/^[a-z0-9-]+$/.test(json.name), `Nome slash inválido: ${json.name}`);
      assert.ok(!names.has(json.name), `Comando duplicado: ${json.name}`);
      names.add(json.name);
    }
  }
  assert.ok(names.size >= 30, `Esperava 30+ comandos, encontrou ${names.size}`);

  // Verifica geração bilíngue (PT-BR + EN) sem duplicatas e dentro do limite de 100 comandos do Discord
  const {
    buildBilingualSlashPayloads,
    resolveCanonicalCommand,
    getEnglishAlias,
  } = require(path.join(ROOT, 'src', 'utils', 'commandI18n.js'));

  const rawJsons = [];
  for (const cat of categories) {
    const files = fs
      .readdirSync(path.join(commandsRoot, cat))
      .filter((f) => f.endsWith('.js'));
    for (const file of files) {
      rawJsons.push(require(path.join(commandsRoot, cat, file)).data.toJSON());
    }
  }

  const bilingual = buildBilingualSlashPayloads(rawJsons);
  assert.ok(bilingual.length <= 100, `Excedeu o limite de 100 slash commands: ${bilingual.length}`);
  const seenBilingual = new Set();
  for (const payload of bilingual) {
    assert.ok(/^[a-z0-9-]+$/.test(payload.name), `Nome bilíngue inválido: ${payload.name}`);
    assert.ok(payload.description.length <= 100, `Descrição >100 chars em ${payload.name}`);
    assert.ok(!seenBilingual.has(payload.name), `Nome bilíngue duplicado: ${payload.name}`);
    seenBilingual.add(payload.name);
  }
  for (const raw of rawJsons) {
    const en = getEnglishAlias(raw.name);
    if (en) {
      assert.equal(resolveCanonicalCommand(en), raw.name, `Alias EN não resolve para ${raw.name}`);
    }
  }
});

test('SQLite inicia em WAL mode e repositórios funcionam', { skip: !HAS_DEPS }, () => {
  const db = require(path.join(ROOT, 'src', 'database', 'db.js'));
  const mode = db.pragma('journal_mode', { simple: true });
  assert.equal(String(mode).toLowerCase(), 'wal');

  const guildRepo = require(path.join(ROOT, 'src', 'database', 'repositories', 'guildRepo.js'));
  const testGuild = '__test_guild_zelo__';
  const settings = guildRepo.getSettings(testGuild);
  assert.equal(settings.guild_id, testGuild);
  assert.equal(settings.antinuke_enabled, 1);
  assert.equal(settings.antiscam_enabled, 1);
  assert.equal(settings.antiinvite_enabled, 1);
  assert.equal(settings.antighostping_enabled, 1);

  const updated = guildRepo.updateSettings(testGuild, {
    antialt_days: 7,
    automod_ignored_channels: ['111', '222', '111'],
    xp_ignored_channels: ['333'],
  });
  assert.equal(updated.antialt_days, 7);
  assert.deepEqual(JSON.parse(updated.automod_ignored_channels), ['111', '222']);
  assert.deepEqual(JSON.parse(updated.xp_ignored_channels), ['333']);

  db.prepare('DELETE FROM guild_settings WHERE guild_id = ?').run(testGuild);
});

test('Todos os 12 emojis exclusivos do Zelo existem em assets/emojis/', () => {
  const names = [
    'zelo_feliz',
    'zelo_escudo',
    'zelo_moeda',
    'zelo_festa',
    'zelo_suporte',
    'zelo_gamer',
    'zelo_alerta',
    'zelo_fantasma',
    'zelo_coroa',
    'zelo_martelo',
    'zelo_telescopio',
    'zelo_enquete',
  ];
  for (const name of names) {
    const file = path.join(ROOT, 'assets', 'emojis', `${name}.png`);
    assert.ok(fs.existsSync(file), `Emoji ausente: ${name}.png`);
    assert.ok(fs.statSync(file).size > 500, `Emoji corrompido: ${name}.png`);
  }
});

test('Escalonamento de avisos e alertas sociais persistem corretamente', { skip: !HAS_DEPS }, () => {
  const db = require(path.join(ROOT, 'src', 'database', 'db.js'));
  const warnEsc = require(path.join(ROOT, 'src', 'utils', 'warnEscalation.js'));
  const socialAlerts = require(path.join(ROOT, 'src', 'utils', 'socialAlerts.js'));
  const gid = '__test_sec_zelo__';

  const rules = warnEsc.setWarnRule(gid, 3, 'TIMEOUT', 60);
  assert.equal(rules.length, 1);
  assert.equal(rules[0].action, 'TIMEOUT');
  warnEsc.removeWarnRule(gid, 3);
  assert.equal(warnEsc.getWarnRules(gid).length, 0);

  const alert = socialAlerts.addAlert({
    guildId: gid,
    sourceId: 'UCtest123',
    label: 'Canal Teste',
    channelId: '999999999999999999',
  });
  assert.equal(alert.label, 'Canal Teste');
  socialAlerts.removeAlert(gid, alert.id);
  assert.equal(socialAlerts.getGuildAlerts(gid).length, 0);

  db.prepare('DELETE FROM warn_rules WHERE guild_id = ?').run(gid);
  db.prepare('DELETE FROM social_alerts WHERE guild_id = ?').run(gid);
});

test('Cartão de Boas-Vindas PNG renderiza imagem válida', { skip: !HAS_DEPS }, async () => {
  const { renderWelcomeCard } = require(path.join(ROOT, 'src', 'utils', 'welcomeCard.js'));
  const png = await renderWelcomeCard({
    username: 'ViajanteEstelar',
    guildName: 'Vila do Zelo',
    memberCount: 42,
    avatarUrl: null,
    accentHex: '#e8be6b',
  });
  assert.ok(Buffer.isBuffer(png));
  assert.ok(png.length > 4000, 'PNG do cartão de boas-vindas muito pequeno');
  // Assinatura mágica PNG
  assert.equal(png[0], 0x89);
  assert.equal(png[1], 0x50);
  assert.equal(png[2], 0x4e);
  assert.equal(png[3], 0x47);
});
