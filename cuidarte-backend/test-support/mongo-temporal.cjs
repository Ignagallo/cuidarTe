const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const mongoose = require('mongoose');

// Tanto la aplicación como los datos de prueba se crean en una instancia desechable.
module.exports = async function startTestMongo(t) {
  const root = await fs.realpath(os.tmpdir());
  const directory = await fs.mkdtemp(path.join(root, 'cuidarte-mongo-test-'));
  const binding = net.createServer().listen(0, '127.0.0.1');
  await once(binding, 'listening');
  const port = binding.address().port;
  await new Promise((resolve) => binding.close(resolve));
  const db = spawn(process.env.CUIDARTE_TEST_MONGOD, ['--dbpath', directory, '--bind_ip', '127.0.0.1', '--port', String(port),
    '--replSet', 'cuidarteTest', '--logpath', path.join(directory, 'mongod.log'), '--setParameter', 'diagnosticDataCollectionEnabled=false'],
  { windowsHide: true, stdio: 'ignore' });
  let spawnError;
  db.on('error', (error) => { spawnError = error; });
  let server;
  t.after(async () => {
    try {
      if (server) await new Promise((resolve) => server.close(resolve));
      await mongoose.disconnect();
      if (db.pid && db.exitCode === null && db.signalCode === null) {
        const exited = once(db, 'exit');
        db.kill();
        await exited;
      }
    } finally {
      if (path.dirname(directory) === root && path.basename(directory).startsWith('cuidarte-mongo-test-')) {
        await fs.rm(directory, { recursive: true, force: true });
      }
    }
  });
  const host = `127.0.0.1:${port}`;
  const baseUri = `mongodb://${host}`;
  const deadline = Date.now() + 35_000;
  let initiated = false;
  while (!initiated && Date.now() < deadline) {
    if (spawnError) throw spawnError;
    if (db.exitCode !== null) throw new Error(`MongoDB exited (${db.exitCode}) before initialization`);
    const connection = new mongoose.mongo.MongoClient(`${baseUri}/?directConnection=true`, { serverSelectionTimeoutMS: 900 });
    try {
      await connection.connect();
      await connection.db('admin').command({ replSetInitiate: { _id: 'cuidarteTest', members: [{ _id: 0, host }] } });
      initiated = true;
    } catch (error) {
      if (error.codeName === 'AlreadyInitialized') initiated = true;
      else if (!['MongoServerSelectionError', 'MongoNetworkError'].includes(error.name)) throw error;
    } finally { await connection.close(); }
    if (!initiated) await delay(150);
  }
  assert.ok(initiated, 'temporary replica set initialized');
  const database = `cuidarte_test_${randomUUID().replaceAll('-', '')}`;
  const uri = `${baseUri}/${database}?replicaSet=cuidarteTest`;
  const { validateEnvironment } = require('../utils/environment');
  validateEnvironment({ APP_ENV: 'test', MONGO_URI: uri, DB_NAME: database, JWT_SECRET: randomUUID() });
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 12_000 });
  assert.equal(mongoose.connection.name, database);
  assert.equal((await mongoose.connection.db.command({ hello: 1 })).setName, 'cuidarteTest');
  process.env.JWT_SECRET = randomUUID();
  process.env.PRIVATE_FILES_DIR = path.join(directory, 'privados');
  process.env.UPLOADS_DIR = path.join(directory, 'publicos');
  process.env.CUIDARTE_TEST_MAIL = 'memory';
  if (process.env.CUIDARTE_BROWSER_QA === '1') process.env.FRONTEND_ORIGINS = 'http://localhost:31848';
  const app = require('../index');
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const { Usuario, Cliente, Profesional } = mongoose.models;
  const [superadmin, admin, customer, professionalUser] = await Usuario.create([
    { nombre: 'Superadmin de prueba', email: 'owner@example.test', password: 'Contraseña temporal 1', rol: 'superadmin' },
    { nombre: 'Admin de prueba', email: 'admin@example.test', password: 'Contraseña temporal 1', rol: 'admin' },
    { nombre: 'Cliente de prueba', email: 'customer@example.test', password: 'Contraseña temporal 1', rol: 'cliente' },
    { nombre: 'Profesional de prueba', email: 'professional@example.test', password: 'Contraseña temporal 1', rol: 'profesional' },
  ]);
  await Usuario.updateMany({}, { requiereCambioPassword: false });
  const profile = { email: 'profile@example.test', direccion: 'Dirección de prueba', fechaNacimiento: new Date('1990-01-01'), telefono: '0000' };
  const client = await Cliente.create({ ...profile, nombreApellido: 'Perfil cliente', dni: '0001' });
  const professional = await Profesional.create({ ...profile, nombreApellido: 'Perfil profesional', dni: '0002', profesion: 'Enfermería', cbuCvu: '0000' });
  await Usuario.updateOne({ _id: customer._id }, { clienteRef: client._id });
  await Usuario.updateOne({ _id: professionalUser._id }, { profesionalRef: professional._id });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { uri, database, server, admin, superadmin, customer, professionalUser, client, professional, profile };
};
