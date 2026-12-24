const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const sharp = require('sharp');
const Usuario = require('../models/Usuario');
const Profesional = require('../models/Profesional');
const Cliente = require('../models/Cliente');
const Servicio = require('../models/Servicio');
const Asignacion = require('../models/Asignacion');
const Cobertura = require('../models/Cobertura');
const AccesoPaciente = require('../models/AccesoPaciente');
const { stubTransaction, query } = require('../test-support/transaction');

test('public photos and administrative permissions over HTTP', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'cuidarte-upload-'));
  process.env.UPLOADS_DIR = directory;
  process.env.JWT_SECRET = 'isolated-upload-test';
  t.mock.method(Usuario, 'findById', async (id) => ({ _id: id, activo: true, rol: id }));

  const app = require('../index');
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    for (const entry of await fs.readdir(directory)) await fs.unlink(path.join(directory, entry));
    await fs.rmdir(directory);
  });
  await new Promise((resolve, reject) => server.once('listening', resolve).once('error', reject));

  const url = `http://127.0.0.1:${server.address().port}`;
  function request(endpoint, { role, ...options } = {}) {
    const headers = new Headers(options.headers);
    if (role) headers.set('Cookie', `token=${jwt.sign({ id: role }, process.env.JWT_SECRET)}`);
    return fetch(`${url}${endpoint}`, { ...options, headers });
  }

  function upload(buffer, { filename = 'foto.png', type = 'image/png', field = 'foto', role } = {}) {
    const form = new FormData();
    form.append(field, new Blob([buffer], { type }), filename);
    return request('/api/upload', { role, method: 'POST', body: form });
  }

  function image(format) {
    return sharp({ create: { width: 8, height: 8, channels: 3, background: '#104a82' } })
      .toFormat(format).toBuffer();
  }

  let uploadedPath;
  for (const [filename, format] of [['test.jpg', 'jpeg'], ['test.JPEG', 'jpeg'], ['test.png', 'png'], ['test.webp', 'webp']]) {
    await t.test(`accepts ${filename} in a single multipart field and serves the decoded image`, async () => {
      const response = await upload(await image(format), { filename, type: `image/${format}`, role: 'admin' });
      const body = await response.json();
      assert.equal(response.status, 200, body.error);
      assert.match(body.url, /^\/uploads\/[0-9a-f-]+\.(jpg|png|webp)$/);
      if (format === 'png') uploadedPath = body.url;

      const photo = await request(body.url);
      assert.equal(photo.status, 200);
      const stored = await sharp(Buffer.from(await photo.arrayBuffer())).metadata();
      assert.equal(stored.format, format);
      assert.equal(stored.width, 8);
    });
  }

  await t.test('requires a permitted session and the correct multipart field', async () => {
    const png = await image('png');
    assert.equal((await upload(png)).status, 401);
    assert.equal((await upload(png, { role: 'profesional' })).status, 403);
    assert.equal((await upload(png, { role: 'admin', field: 'archivo' })).status, 400);
  });

  await t.test('rejects invalid, truncated and oversized images', async () => {
    assert.equal((await upload(Buffer.from('No es una imagen'), { role: 'admin' })).status, 400);
    const truncated = (await image('png')).subarray(0, 20);
    assert.equal((await upload(truncated, { role: 'admin' })).status, 400);
    assert.equal((await upload(Buffer.alloc(5 * 1024 * 1024 + 1), { role: 'admin' })).status, 413);
  });

  await t.test('cleans only unreferenced uploaded images', async (subtest) => {
    assert.ok(uploadedPath);
    const endpoint = uploadedPath.replace('/uploads/', '/api/upload/');
    const reference = subtest.mock.method(Profesional, 'exists', async () => true);
    const send = () => request(endpoint, { method: 'DELETE', role: 'admin' });
    assert.equal((await send()).status, 409);
    assert.equal((await request(uploadedPath)).status, 200);
    reference.mock.mockImplementation(async () => false);
    assert.equal((await send()).status, 200);
    assert.equal((await request(uploadedPath)).status, 404);
  });

  await t.test('creates a professional with a photo and adds, replaces and removes profile photos', async (subtest) => {
    const id = '5089fdb4f1c9a5516a000002';
    let profile = { _id: id };
    let rejectSave = false;
    subtest.mock.method(Profesional, 'exists', async ({ fotoUrl }) => profile.fotoUrl === fotoUrl);
    subtest.mock.method(Profesional, 'create', async (data) => {
      profile = { _id: id, ...data };
      return profile;
    });
    subtest.mock.method(Profesional, 'findById', () => ({ select: () => ({ lean: async () => ({ ...profile }) }) }));
    subtest.mock.method(Profesional, 'findOneAndUpdate', async (filter, { $set }) => {
      if (rejectSave || (Object.hasOwn(filter, 'fotoUrl') && filter.fotoUrl !== (profile.fotoUrl ?? null))) return null;
      profile = { ...profile, ...$set };
      return profile;
    });

    const png = await image('png');
    async function newPhoto() {
      const response = await upload(png, { role: 'admin' });
      assert.equal(response.status, 200);
      return (await response.json()).url;
    }
    function update(fotoUrl) {
      return request(`/api/profesionales/${id}`, {
        role: 'admin', method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fotoUrl }),
      });
    }

    const first = await newPhoto();
    const created = await request('/api/profesionales', {
      role: 'admin', method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nombreApellido: 'Perfil de prueba', fotoUrl: first }),
    });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).fotoUrl, first);

    const replacement = await newPhoto();
    rejectSave = true;
    assert.equal((await update(replacement)).status, 409);
    assert.equal(profile.fotoUrl, first);
    assert.equal((await request(first)).status, 200);

    rejectSave = false;
    assert.equal((await update(replacement)).status, 200);
    assert.equal((await request(first)).status, 404);
    assert.equal((await request(replacement)).status, 200);
    assert.equal((await update('')).status, 200);
    assert.equal((await request(replacement)).status, 404);

    const added = await newPhoto();
    assert.equal((await update(added)).status, 200);
    assert.equal(profile.fotoUrl, added);
  });

  await t.test('returns a clear error when public storage is unavailable', async (subtest) => {
    const log = subtest.mock.method(console, 'error', () => {});
    subtest.mock.method(fs, 'open', async () => { throw Object.assign(new Error(), { code: 'EACCES' }); });
    const response = await upload(await image('png'), { role: 'admin' });
    assert.equal(response.status, 500);
    assert.match((await response.json()).error, /almacenamiento de imágenes/);
    assert.deepEqual(log.mock.calls[0].arguments, ['Error guardando imagen:', 'EACCES']);
  });

  await t.test('denies permanent administrative deletions to a regular administrator', async () => {
    for (const resource of ['clientes', 'profesionales', 'servicios', 'coberturas', 'usuarios']) {
      const response = await request(`/api/${resource}/5089fdb4f1c9a5516a000001/permanent`, {
        method: 'DELETE', role: 'admin',
      });
      assert.equal(response.status, 403, resource);
    }
  });

  await t.test('allows a superadmin to remove an active client without dependencies', async (subtest) => {
    const id = '5089fdb4f1c9a5516a000001';
    stubTransaction(subtest.mock);
    subtest.mock.method(Cliente, 'findById', () => query(() => ({ _id: id, activo: true })));
    for (const model of [Usuario, Servicio, Asignacion, AccesoPaciente, require('../models/Informe')]) subtest.mock.method(model, 'countDocuments', () => query(() => 0));
    const remove = subtest.mock.method(Cliente, 'deleteOne', async () => ({ deletedCount: 1 }));
    const response = await request(`/api/clientes/${id}/permanent`, { method: 'DELETE', role: 'superadmin' });
    assert.equal(response.status, 200);
    assert.equal(remove.mock.callCount(), 1);
  });

  await t.test('restricts legacy assignment lookups to administrative sessions', async () => {
    for (const [scope, role] of [['cliente', 'cliente'], ['profesional', 'profesional']]) {
      const response = await request(`/api/asignaciones/${scope}/5089fdb4f1c9a5516a000001`, { role });
      assert.equal(response.status, 403);
    }
  });

  await t.test('allows an administrator to reactivate a client or a professional', async (subtest) => {
    stubTransaction(subtest.mock);
    const id = '5089fdb4f1c9a5516a000001';
    for (const [resource, model] of [['clientes', Cliente], ['profesionales', Profesional]]) {
      const update = subtest.mock.method(model, 'findByIdAndUpdate', async () => ({ _id: id }));
      const response = await request(`/api/${resource}/${id}/estado`, {
        role: 'admin', method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activo: true }),
      });
      assert.equal(response.status, 200);
      assert.deepEqual(update.mock.calls[0].arguments.slice(0, 2), [id, { activo: true }]);
    }
  });

  await t.test('lists open and partial coverages before fully paid coverages', async (subtest) => {
    const coverages = [
      { _id: 'complete', estado: 'pago' },
      { _id: 'partial', estado: 'parcial' },
      { _id: 'recent-open', estado: 'impago' },
      { _id: 'older-open', estado: 'impago' },
    ];
    const query = { populate: () => query, sort: () => query, lean: async () => coverages };
    subtest.mock.method(Cobertura, 'find', () => query);
    const response = await request('/api/coberturas', { role: 'admin' });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).map(({ _id }) => _id),
      ['recent-open', 'older-open', 'partial', 'complete']);
  });
});
