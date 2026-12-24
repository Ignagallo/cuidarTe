const mongoose = require('mongoose');
const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { loadEnvironment, connectChecked, ensureIndexes, devRoot } = require('../utils/environment');

const id = (name) => new mongoose.Types.ObjectId(createHash('sha256').update(`cuidarte-dev-seed:${name}`).digest('hex').slice(0, 24));
const uuid = (name) => {
  const hex = createHash('sha256').update(`cuidarte-dev-seed:${name}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
};
const dateAt = (date, offset) => {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
};

async function seed() {
  const config = loadEnvironment({ developmentOnly: true });
  for (const marker of ['replica-installed.json', 'replica-in-progress.json']) {
    if (await fs.stat(path.join(devRoot, marker)).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; })) {
      throw new Error('El seed sintético no se permite sobre una réplica operativa.');
    }
  }
  const password = process.env.DEV_SEED_PASSWORD;
  if (!password || password.length < 12 || Buffer.byteLength(password) > 72) throw new Error('Configurá DEV_SEED_PASSWORD (12 a 72 bytes) para los usuarios ficticios.');
  require('../index'); // register the existing models after loading the development configuration
  const { localDate, fingerprint } = require('../utils/finanzas');
  const recalculate = require('../utils/recalcularCobertura');
  const { stagePDF, discardPDF } = require('../utils/archivosPrivados');
  const { PDFDocument } = require('pdf-lib');
  const sharp = require('sharp');
  const M = mongoose.models;
  await connectChecked(mongoose, config);
  await ensureIndexes(mongoose);
  const today = localDate();
  const first = `${today.slice(0, 7)}-01`;
  const samplePhoto = `${uuid('photo')}.png`;
  const photoPath = path.join(process.env.UPLOADS_DIR, samplePhoto);
  if (!await M.Profesional.exists({ _id: id('professional-1') }) || await M.Profesional.exists({ _id: id('professional-1'), fotoUrl: `/uploads/${samplePhoto}` })) {
    const png = await sharp({ create: { width: 256, height: 256, channels: 3, background: '#087f75' } }).composite([{ input: Buffer.from('<svg width="256" height="256"><circle cx="128" cy="93" r="43" fill="#e2f8f1"/><path d="M40 237c0-52 40-86 88-86s88 34 88 86" fill="#e2f8f1"/></svg>') }]).png().toBuffer();
    await fs.writeFile(photoPath, png, { flag: 'wx' }).catch((error) => { if (error.code !== 'EEXIST') throw error; });
  }
  const staged = [];
  try {
    for (const [name, tipo] of [['sample-report', 'informe'], ['sample-receipt', 'comprobante']]) {
      if (await M.ArchivoPrivado.exists({ _id: id(name) })) continue;
      const pdf = await PDFDocument.create();
      const page = pdf.addPage([595.28, 841.89]);
      page.drawText('DOCUMENTO SINTETICO - CUIDARTE DESARROLLO', { x: 45, y: 780, size: 14 });
      const buffer = Buffer.from(await pdf.save());
      staged.push({ name, file: await stagePDF({ originalname: `${name}.pdf`, mimetype: 'application/pdf', buffer }, tipo, id('admin')) });
    }
    await mongoose.connection.transaction(async (session) => {
      const ensure = async (model, key, data) => {
        const existing = await model.findById(id(key)).session(session);
        if (existing) return existing;
        const [record] = await model.create([{ _id: id(key), ...data }], { session });
        return record;
      };
      const profile = { fechaNacimiento: new Date('1990-01-01'), direccion: 'Domicilio ficticio, Ciudad de prueba', telefono: '0000000000' };
      for (const [i, name, active] of [[1, 'Cliente Ficticio Ana', true], [2, 'Cliente Ficticio Bruno', true], [3, 'Cliente Ficticio Carla', false]]) {
        await ensure(M.Cliente, `client-${i}`, { ...profile, nombreApellido: name, email: `cliente${i}@example.test`, dni: `DEV-C-${i}`, activo: active });
      }
      for (const [i, name, speciality, active] of [[1, 'Profesional Ficticia Elena', 'Enfermería', true], [2, 'Profesional Ficticio Mateo', 'Kinesiología', true], [3, 'Profesional Ficticia Julia', 'Acompañamiento terapéutico', false]]) {
        await ensure(M.Profesional, `professional-${i}`, { ...profile, nombreApellido: name, email: `profesional${i}@example.test`, dni: `DEV-P-${i}`, profesion: speciality, cbuCvu: '0000000000000000000000', activo: active, ...(i === 1 && { fotoUrl: `/uploads/${samplePhoto}` }) });
      }
      for (const [key, role, profileKey] of [['superadmin', 'superadmin'], ['admin', 'admin'], ['cliente1', 'cliente', 'client-1'], ['cliente2', 'cliente', 'client-2'], ['profesional1', 'profesional', 'professional-1'], ['profesional2', 'profesional', 'professional-2']]) {
        const account = await ensure(M.Usuario, key, { nombre: `Usuario de prueba ${key}`, email: `${key}@example.test`, password, rol: role, activo: true, requiereCambioPassword: false,
          ...(role === 'cliente' && { clienteRef: id(profileKey) }), ...(role === 'profesional' && { profesionalRef: id(profileKey) }) });
        if (profileKey) await (role === 'cliente' ? M.Cliente : M.Profesional).updateOne({ _id: id(profileKey), usuario: null }, { $set: { usuario: account._id } }, { session });
      }
      for (const i of [1, 2, 3]) await ensure(M.Paciente, `patient-${i}`, { nombreApellido: `Paciente Ficticio ${i}`, dni: `DEV-PA-${i}` });
      for (const [patient, client, professional] of [[1, 1, 1], [2, 1, 2], [3, 2, 2]]) {
        await ensure(M.AccesoPaciente, `client-access-${patient}`, { paciente: id(`patient-${patient}`), perfil: id(`client-${client}`), tipo: 'Cliente', accesoInformes: true });
        await ensure(M.AccesoPaciente, `professional-access-${patient}`, { paciente: id(`patient-${patient}`), perfil: id(`professional-${professional}`), tipo: 'Profesional', accesoInformes: true });
      }
      await ensure(M.AccesoPaciente, 'extra-responsible', { paciente: id('patient-1'), perfil: id('client-2'), tipo: 'Cliente', accesoInformes: false });
      for (const [client, professional, activo] of [[1, 1, true], [1, 2, true], [2, 2, true], [2, 3, false]]) await ensure(M.Asignacion, `assignment-${client}-${professional}`, { cliente: id(`client-${client}`), profesional: id(`professional-${professional}`), activo });
      for (const [i, nombre, color] of [[1, 'Enfermería de prueba', '#087F75'], [2, 'Kinesiología de prueba', '#2563EB'], [3, 'Acompañamiento de prueba', '#7C3AED']]) await ensure(M.TipoServicio, `type-${i}`, { nombre, color });
      await ensure(M.CuentaFinanciera, 'account', { nombre: 'Caja ficticia', tipo: 'efectivo' });
      await ensure(M.CuentaFinanciera, 'bank', { nombre: 'Banco ficticio', tipo: 'banco' });
      for (const entry of staged) await ensure(M.ArchivoPrivado, entry.name, entry.file);
      const baseService = { horaFin: '12:00', creadoPor: id('admin') };
      const schedule = [
        [1, 1, 1, 1, 1, 'activo', '08:00', 100000, 0, -3], [2, 2, 1, 2, 2, 'activo', '09:00', 120000, 45000, -1],
        [3, 1, 1, 1, 1, 'activo', '10:00', 80000, 80000, 5], [4, 2, 2, 2, 3, 'pausado', '11:00', 90000, 0, 8],
        [5, 3, 2, 2, 3, 'finalizado', '08:30', 50000, 50000, -10], [6, 3, 3, 3, null, 'cancelado', '09:30', 40000, 0, 0],
        [7, 1, 1, 1, 1, 'activo', '09:00', 60000, 10000, 10], [8, 2, 2, 2, 3, 'activo', '10:30', 45000, 0, 15],
      ];
      for (const [i, type, client, professional, patient, estado, horaInicio, importe, paid, due] of schedule) {
        const day = i <= 3 ? dateAt(first, 7) : dateAt(first, (i * 4) % 27);
        const end = i === 5 || i === 6 ? day : dateAt(day, 14);
        await ensure(M.Servicio, `service-${i}`, { ...baseService, estado, horaInicio, importe, tipoServicio: id(`type-${type}`), cliente: id(`client-${client}`), profesional: id(`professional-${professional}`), ...(patient && { paciente: id(`patient-${patient}`) }), fechaInicio: day, fechaFin: end, diasSemana: [new Date(`${day}T00:00:00Z`).getUTCDay()] });
        if (await M.Cobertura.exists({ servicio: id(`service-${i}`) }).session(session)) continue;
        const payments = [];
        if (paid) {
          const movement = await ensure(M.Movimiento, `receipt-${i}`, { cuenta: id('account'), origen: 'cobertura', origenId: id(`coverage-${i}`), sentido: 'ingreso', montoCentavos: paid * 100, operacion: uuid(`receipt-${i}`), huella: fingerprint('seed', i), fecha: today, periodo: today.slice(0, 7), autor: id('admin'), concepto: 'Cobro ficticio', ...(i === 3 && { comprobante: id('sample-receipt') }) });
          payments.push({ monto: paid, admin: id('admin'), fechaOperativa: today, fecha: new Date(today), movimiento: movement._id, cuenta: id('account') });
        }
        const coverage = new M.Cobertura({ _id: id(`coverage-${i}`), servicio: id(`service-${i}`), totalServicio: importe, vencimiento: dateAt(today, due), pagos: payments });
        recalculate(coverage); await coverage.save({ session });
      }
      await ensure(M.ObligacionPago, 'expense', { tipo: 'gasto', concepto: 'Gasto ficticio abonado', importeCentavos: 1650000, pagadoCentavos: 1650000, autor: id('admin'), vencimiento: today });
      await ensure(M.Movimiento, 'expense-movement', { cuenta: id('account'), origen: 'obligacion', origenId: id('expense'), sentido: 'egreso', montoCentavos: 1650000, operacion: uuid('expense'), huella: fingerprint('seed-expense'), fecha: today, periodo: today.slice(0, 7), autor: id('admin'), concepto: 'Gasto ficticio abonado' });
      await ensure(M.ObligacionPago, 'pending-supplier', { tipo: 'proveedor', concepto: 'Proveedor ficticio pendiente', importeCentavos: 2400000, autor: id('admin'), vencimiento: dateAt(today, 4) });
      const content = (titulo, text) => ({ titulo, autor: id('admin'), bloques: [{ tipo: 'parrafo', texto: text }] });
      const base = { paciente: id('patient-1'), profesional: id('professional-1') };
      await ensure(M.Informe, 'draft', { ...base, estado: 'borrador', borrador: content('Borrador de prueba', 'Contenido ficticio.') });
      await ensure(M.Informe, 'published', { ...base, estado: 'publicado', versiones: [{ titulo: 'PDF ficticio publicado', autor: id('admin'), archivo: id('sample-report'), publicadoEn: new Date() }] });
      await ensure(M.Informe, 'rectified', { ...base, estado: 'rectificado', versiones: [{ ...content('Informe inicial ficticio', 'Primera versión.'), publicadoEn: new Date() }, { ...content('Informe rectificado ficticio', 'Versión corregida.'), motivoRectificacion: 'Ejemplo de desarrollo', publicadoEn: new Date() }] });
    });
  } catch (error) { for (const entry of staged) await discardPDF(entry.file.clave); throw error; }
  console.log('Seed de desarrollo completo. Usuarios: superadmin, admin, cliente1, cliente2, profesional1 y profesional2 @example.test. Contraseña: DEV_SEED_PASSWORD (archivo local ignorado).');
}

seed().catch((error) => { console.error('No se completó el seed:', error.code || error.name, error.name === 'Error' ? error.message : 'Revisá la configuración local.'); process.exitCode = 1; }).finally(() => mongoose.disconnect());
