const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveDevRoot, validateEnvironment, requireScriptTarget } = require('../utils/environment');
const resetEmailConfig = require('../utils/resetEmail');

const development = { APP_ENV: 'development', DB_NAME: 'cuidarte_dev', MONGO_URI: 'mongodb://cuidarte_dev_app:fixture@127.0.0.1:27183/cuidarte_dev?replicaSet=cuidarteDev&authSource=cuidarte_dev', JWT_SECRET: 'a'.repeat(32) };
test('development only accepts the isolated database and dedicated credentials', () => {
  assert.equal(validateEnvironment(development).localDev, true);
  for (const change of [{ APP_ENV: '' }, { DB_NAME: 'cuidarte' }, { MONGO_URI: development.MONGO_URI.replace('27183', '27017') }, { MONGO_URI: development.MONGO_URI.replace('cuidarte_dev_app', 'root') }, { MONGO_URI: 'mongodb+srv://cuidarte_dev_app:fixture@example.test/cuidarte_dev' }, { MONGO_URI: development.MONGO_URI.replace('/cuidarte_dev?', '/otra?') }]) {
    assert.throws(() => validateEnvironment({ ...development, ...change }, { developmentOnly: true }));
  }
  assert.throws(() => validateEnvironment({ APP_ENV: 'production' }, { developmentOnly: true }));
});

test('test database names and replica sets are explicit and never use Atlas', () => {
  const database = `cuidarte_test_${'a'.repeat(32)}`;
  const env = { APP_ENV: 'test', DB_NAME: database, MONGO_URI: `mongodb://127.0.0.1:27091/${database}?replicaSet=cuidarteTest`, JWT_SECRET: 'test' };
  assert.equal(validateEnvironment(env).mode, 'test');
  assert.throws(() => validateEnvironment({ ...env, MONGO_URI: env.MONGO_URI.replace('127.0.0.1', 'example.test') }));
  assert.throws(() => validateEnvironment({ ...env, MONGO_URI: env.MONGO_URI.replace('cuidarteTest', 'cuidarteDev') }));
  assert.throws(() => requireScriptTarget({ mode: 'test' }));
});

test('production scripts require explicit target and write confirmation; mail test mode cannot send', () => {
  const config = { mode: 'production', database: 'other' };
  assert.throws(() => requireScriptTarget(config, true, ['--produccion']));
  assert.throws(() => requireScriptTarget(config, false, []));
  assert.doesNotThrow(() => requireScriptTarget(config, true, ['--produccion', '--confirmar-base=other']));
  const mail = resetEmailConfig({ APP_ENV: 'test', PASSWORD_RESET_EMAIL_ENDPOINT: 'https://example.test', PASSWORD_RESET_EMAIL_TOKEN: 'test', PASSWORD_RESET_FRONTEND_URL: 'https://example.test' }, () => { throw new Error('unexpected network request'); });
  assert.equal(mail.emailConfigured, false);
});

test('la raíz privada se resuelve sin export y respeta entornos explícitos', t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const base = fs.mkdtempSync(path.join(fs.realpathSync(require('node:os').tmpdir()), 'cuidarte-root-'));
  const file = path.join(base, 'dev-root.local.json');
  const root = path.join(base, 'data');
  const env = { LOCALAPPDATA: base };
  const config = path.join(root, '.env.development.local');
  t.after(() => {
    for (const name of [file, config]) if (fs.existsSync(name)) fs.unlinkSync(name);
    if (fs.existsSync(root)) fs.rmdirSync(root);
    fs.rmdirSync(base);
  });
  assert.equal(resolveDevRoot(env, file), undefined);
  fs.writeFileSync(file, JSON.stringify({ localAppData: 'data' }));
  assert.throws(() => resolveDevRoot(env, file), /configuración privada/);
  fs.mkdirSync(root);
  fs.writeFileSync(config, '');
  assert.equal(resolveDevRoot(env, file), root);
  assert.equal(resolveDevRoot({ ...env, CUIDARTE_DEV_DATA_ROOT: 'practica' }, file), 'practica');
  for (const APP_ENV of ['production', 'test']) assert.equal(resolveDevRoot({ ...env, APP_ENV }, file), undefined);
  fs.writeFileSync(file, JSON.stringify({ localAppData: '../otra' }));
  assert.throws(() => resolveDevRoot(env, file), /configuración privada/);
});
