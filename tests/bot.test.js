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
});

test('SQLite inicia em WAL mode e repositórios funcionam', { skip: !HAS_DEPS }, () => {
  const db = require(path.join(ROOT, 'src', 'database', 'db.js'));
  const mode = db.pragma('journal_mode', { simple: true });
  assert.equal(String(mode).toLowerCase(), 'wal');

  const guildRepo = require(path.join(ROOT, 'src', 'database', 'repositories', 'guildRepo.js'));
  const testGuild = '__test_guild_zelo__';
  const settings = guildRepo.getSettings(testGuild);
  assert.equal(settings.guild_id, testGuild);
  db.prepare('DELETE FROM guild_settings WHERE guild_id = ?').run(testGuild);
});
