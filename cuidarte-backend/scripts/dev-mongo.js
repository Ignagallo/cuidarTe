const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { setTimeout: pause } = require('node:timers/promises');
const { MongoClient } = require('mongoose').mongo;
const dotenv = require('dotenv');
const { devRoot, devFile, devDatabase, devUser, devPort, devSet, isolatedDirectory, validateEnvironment } = require('../utils/environment');

const host = `127.0.0.1:${devPort}`;
const direct = `mongodb://${host}/?directConnection=true`;
const secret = () => randomBytes(32).toString('hex');

function createOnce(filename, value) {
  if (!fs.existsSync(filename)) fs.writeFileSync(filename, value, { flag: 'wx', mode: 0o600 });
  if (fs.lstatSync(filename).isSymbolicLink()) throw new Error('No se permiten enlaces en la configuración de desarrollo.');
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(devPort, '127.0.0.1', resolve));
  await new Promise((resolve) => server.close(resolve));
}

async function useClient(uri, work) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 1200 });
  try { await client.connect(); return await work(client); }
  finally { await client.close(); }
}

async function retry(work, child) {
  const until = Date.now() + 35000;
  let failure;
  while (Date.now() < until && child.exitCode === null) {
    try { return await work(); } catch (error) { failure = error; await pause(800); }
  }
  throw new Error(`MongoDB local no quedó disponible (${failure?.code || failure?.name || 'proceso detenido'}). Revisá el registro local.`);
}

async function main() {
  try {
    await freePort();
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    // No inicializar ni crear usuarios cuando ya hay un proceso escuchando.
    const ready = await useClient(direct, async client => {
      const hello = await client.db('admin').command({ hello: 1 });
      return hello.setName === devSet && hello.isWritablePrimary &&
        hello.hosts?.length === 1 && hello.hosts[0] === host;
    }).catch(() => false);
    if (!ready) throw new Error('El puerto ' + devPort + ' está ocupado. No se pudo verificar el replica set local.');
    const env = dotenv.parse(fs.readFileSync(devFile));
    if (!validateEnvironment(env, { developmentOnly: true }).localDev) throw new Error('Revisá la configuración de MongoDB local.');
    const credentials = new URL(env.MONGO_URI);
    await useClient('mongodb://' + credentials.username + ':' + credentials.password + '@' + host +
      '/' + devDatabase + '?directConnection=true&authSource=' + devDatabase,
      client => client.db(devDatabase).command({ ping: 1 })).catch(() => {
      throw new Error('MongoDB está en marcha, pero las credenciales de desarrollo no coinciden. Revisá CUIDARTE_DEV_DATA_ROOT.');
    });
    console.log('MongoDB local ya está activo en ' + host + ' (' + devDatabase + '). Podés ejecutar npm run dev.');
    return;
  }
  const dbpath = isolatedDirectory('mongo');
  const bootstrapPath = path.join(devRoot, 'bootstrap.json');
  createOnce(bootstrapPath, JSON.stringify({ password: secret(), appPassword: secret() }));
  const credentials = JSON.parse(fs.readFileSync(bootstrapPath, 'utf8'));
  const appUri = `mongodb://${devUser}:${credentials.appPassword}@${host}/${devDatabase}?replicaSet=${devSet}&authSource=${devDatabase}`;
  createOnce(devFile, `APP_ENV=development\nMONGO_URI=${appUri}\nDB_NAME=${devDatabase}\nJWT_SECRET=${secret()}\nDEV_SEED_PASSWORD=${secret()}\nFEATURE_HONORARIOS=false\n`);
  const env = dotenv.parse(fs.readFileSync(devFile));
  if (!validateEnvironment(env, { developmentOnly: true }).localDev || env.MONGO_URI !== appUri) throw new Error('La configuración no pertenece a esta instancia local.');
  const keyFile = path.join(devRoot, 'mongo.key');
  createOnce(keyFile, randomBytes(96).toString('base64'));
  const installed = path.join(process.env.LOCALAPPDATA || '', 'CuidarteDev', 'bin', 'mongod.exe');
  const executable = process.env.CUIDARTE_DEV_MONGOD || (fs.existsSync(installed) ? installed : 'mongod');
  const child = spawn(executable, ['--dbpath', dbpath, '--bind_ip', '127.0.0.1', '--port', String(devPort), '--replSet', devSet,
    '--keyFile', keyFile, '--logpath', path.join(devRoot, 'mongo.log'), '--logappend', '--setParameter', 'diagnosticDataCollectionEnabled=false'], { windowsHide: true, stdio: 'ignore' });
  child.on('error', () => { console.error('No se encontró mongod. Configurá CUIDARTE_DEV_MONGOD con el ejecutable local.'); process.exitCode = 1; });
  const close = () => { if (child.exitCode === null) child.kill(); };
  process.on('SIGINT', close); process.on('SIGTERM', close);
  child.on('exit', (code) => { if (code && !process.exitCode) process.exitCode = code; });
  const adminUri = `mongodb://cuidarte_dev_bootstrap:${credentials.password}@${host}/admin?directConnection=true&authSource=admin`;
  try {
    await retry(async () => {
      try { await useClient(adminUri, (client) => client.db('admin').command({ ping: 1 })); return; }
      catch { /* First boot uses the MongoDB localhost exception. */ }
      await useClient(direct, async (client) => {
        const admin = client.db('admin');
        try { await admin.command({ replSetInitiate: { _id: devSet, members: [{ _id: 0, host }] } }); }
        catch (error) { if (error.codeName !== 'AlreadyInitialized') throw error; }
      });
      await useClient(direct, (client) => client.db('admin').command({ createUser: 'cuidarte_dev_bootstrap', pwd: credentials.password, roles: ['root'] }));
    }, child);
    await retry(() => useClient(adminUri, async (client) => {
      const database = client.db(devDatabase);
      const info = await database.command({ usersInfo: devUser });
      if (!info.users.length) await database.command({ createUser: devUser, pwd: credentials.appPassword, roles: [{ role: 'readWrite', db: devDatabase }] });
    }), child);
    await useClient(appUri, (client) => client.db(devDatabase).command({ ping: 1 }));
    console.log(`MongoDB de desarrollo listo en ${host} (${devDatabase}, replica set ${devSet}). Los datos persisten. Ctrl+C para detenerlo.`);
  } catch (error) { close(); throw error; }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
