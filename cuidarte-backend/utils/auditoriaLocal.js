// Diagnóstico de compatibilidad. No crea índices, restaura archivos ni modifica documentos.
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

function models() {
  for (const name of fs.readdirSync(path.join(__dirname, '../models'))) if (name.endsWith('.js')) require(path.join(__dirname, '../models', name));
  return mongoose.models;
}

function valuesAt(record, dotted) {
  const parts = dotted.split('.');
  function visit(value, offset) {
    if (Array.isArray(value)) return value.flatMap(item => visit(item, offset));
    if (offset === parts.length) return [value];
    if (value == null) return [];
    return visit(value[parts[offset]], offset + 1);
  }
  return visit(record, 0);
}

function schemaPaths(schema, prefix = '') {
  const paths = [];
  schema.eachPath((key, type) => {
    const full = prefix + key;
    paths.push([full, type]);
    if (type.schema) paths.push(...schemaPaths(type.schema, `${full}.`));
  });
  return paths;
}

function assetName(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value, 'http://localhost');
    return /^\/uploads\/[a-z0-9][a-z0-9_-]*\.(jpe?g|png|webp)$/i.test(url.pathname) ? url.pathname.slice(9) : null;
  } catch { return null; }
}

function fileExists(folder, name) {
  if (!name) return false;
  const file = path.join(folder, name);
  try { return fs.lstatSync(file).isFile() && !fs.lstatSync(file).isSymbolicLink(); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function audit(db, assets) {
  const registered = models();
  const names = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map(item => item.name));
  const issues = {};
  const add = key => { issues[key] = (issues[key] || 0) + 1; };
  const references = new Map();
  async function reference(model, value, label) {
    if (value == null || value === '') return;
    const target = registered[model];
    if (!target || !mongoose.isObjectIdOrHexString(value)) { add(`${label}: referencia inválida`); return; }
    const id = String(value);
    const key = `${target.collection.name}/${id}`;
    if (!references.has(key)) references.set(key, !!await db.collection(target.collection.name).findOne({ _id: new mongoose.Types.ObjectId(id) }, { projection: { _id: 1 } }));
    if (!references.get(key)) add(`${label}: referencia ausente`);
  }
  const manualRefs = { AccesoPaciente: {}, Informe: { 'borrador.autor': 'Usuario', 'versiones.autor': 'Usuario' }, ArchivoPrivado: { autor: 'Usuario' },
    Auditoria: { actor: 'Usuario' }, Movimiento: { autor: 'Usuario', conciliadoPor: 'Usuario', contrapartida: 'Movimiento', comprobante: 'ArchivoPrivado' },
    ObligacionPago: { autor: 'Usuario' }, CierreFinanciero: { autor: 'Usuario' } };
  const financial = { coberturas: 0, totalServicioCentavos: 0, totalPagadoCentavos: 0, ingresosCentavos: 0, egresosCentavos: 0, importesNoNumericos: 0 };
  const accounts = {};
  const photos = new Set();
  const privatePDFs = new Set();
  for (const model of Object.values(registered)) {
    const collection = model.collection.name;
    if (!names.has(collection)) continue;
    const paths = schemaPaths(model.schema);
    for await (const record of db.collection(collection).find({})) {
      for (const [field, type] of paths) {
        const values = valuesAt(record, field);
        // Los informes directos tienen cliente y no exigen paciente.
        const directReport=model.modelName==='Informe' && field==='paciente' && record.cliente;
        if (!directReport && type.isRequired && (!values.length || values.some(value => value == null || value === ''))) {
          // Optional parent subdocuments can legitimately be absent.
          const parent = field.includes('.') ? field.slice(0, field.lastIndexOf('.')) : null;
          if (!parent || valuesAt(record, parent).some(value => value != null)) add(`${collection}.${field}: requerido ausente`);
        }
        if (type.enumValues?.length && values.some(value => value != null && !type.enumValues.includes(value))) add(`${collection}.${field}: estado/enum histórico`);
        if (type.instance === 'Date' && values.some(value => value != null && (!(value instanceof Date) || !Number.isFinite(value.valueOf())))) add(`${collection}.${field}: fecha inválida o histórica`);
        if (type.options?.ref) for (const value of values) await reference(type.options.ref, value, `${collection}.${field}`);
      }
      for (const [field, target] of Object.entries(manualRefs[model.modelName] || {})) {
        if(model.modelName==='Auditoria' && field==='actor' && record.rol==='sistema' &&
            String(record.actor)==='000000000000000000000000') continue;
        for (const value of valuesAt(record, field)) await reference(target, value, `${collection}.${field}`);
      }
      try { await model.hydrate(record).validate(); }
      catch (validation) {
        if (validation.name !== 'ValidationError') throw validation;
        for (const field of Object.keys(validation.errors)) add(`${collection}.${field.replace(/\.\d+\./g, '.*.')}: validación actual`);
      }
      if (model.modelName === 'AccesoPaciente') await reference(record.tipo, record.perfil, `${collection}.perfil`);
      if (model.modelName === 'Usuario') {
        const role = ['admin', 'superadmin', 'cliente', 'profesional'].includes(record.rol) ? record.rol : 'otro';
        accounts[role] = (accounts[role] || 0) + 1;
        if (typeof record.password !== 'string' || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(record.password)) add('usuarios.password: hash histórico/inválido');
        if (typeof record.activo !== 'boolean') add('usuarios.activo: estado no explícito');
        if (typeof record.email === 'string' && record.email !== record.email.trim().toLowerCase()) add('usuarios.email: formato histórico');
      }
      if (model.modelName === 'Servicio' && record.fechaFin && record.fechaInicio && record.fechaFin < record.fechaInicio) add('servicios: fechaFin anterior a fechaInicio');
      if (model.modelName === 'Profesional' && record.fotoUrl) {
        const name = assetName(record.fotoUrl);
        if (name) photos.add(name);
        if (!name || !fileExists(assets.uploads, name)) add('profesionales: fotografía no disponible localmente');
        if (/^(https?:)?\/\//i.test(record.fotoUrl)) add('profesionales: URL histórica absoluta');
      }
      if (model.modelName === 'ArchivoPrivado') {
        const name = /^[0-9a-f-]{36}\.pdf$/i.test(record.clave || '') ? record.clave : null;
        if (name) privatePDFs.add(name);
        if (!fileExists(assets.privados, name)) add('archivosprivados: PDF ausente');
        else {
          const buffer = fs.readFileSync(path.join(assets.privados, name));
          if (buffer.length !== record.bytes || createHash('sha256').update(buffer).digest('hex') !== record.sha256) add('archivosprivados: tamaño/huella no coincide');
        }
      }
      if (model.modelName === 'Cobertura') {
        financial.coberturas++;
        const total = record.totalServicio;
        const paid = record.totalPagado;
        const payments = Array.isArray(record.pagos) ? record.pagos.filter(payment => !payment.anulado) : [];
        if ([total, paid, ...payments.map(payment => payment.monto)].some(value => typeof value !== 'number' || !Number.isFinite(value))) { financial.importesNoNumericos++; continue; }
        const cents = payments.reduce((sum, payment) => sum + Math.round(payment.monto * 100), 0);
        financial.totalServicioCentavos += Math.round(total * 100);
        financial.totalPagadoCentavos += Math.round(paid * 100);
        const state = record.anulacion ? (cents ? 'cerrado_anulacion':'anulado') : cents <= 0 ? 'impago' : cents < Math.round(total * 100) ? 'parcial' : 'pago';
        if (Math.round(paid * 100) !== cents) add('coberturas: totalPagado difiere de pagos vigentes');
        if (record.estado !== state) add('coberturas: estado difiere de pagos vigentes');
        if (cents > Math.round(total * 100)) add('coberturas: pagos superiores al importe');
        if (payments.some(payment => !payment.movimiento)) add('coberturas: cobros históricos sin movimiento financiero');
        const service = await db.collection(registered.Servicio.collection.name).findOne({ _id: record.servicio });
        if (service && service.importe !== total) add('coberturas: importe difiere del servicio');
      }
      if (model.modelName === 'Movimiento') {
        if (!Number.isSafeInteger(record.montoCentavos)) financial.importesNoNumericos++;
        else if (record.sentido === 'ingreso') financial.ingresosCentavos += record.montoCentavos;
        else if (record.sentido === 'egreso') financial.egresosCentavos += record.montoCentavos;
        if (record.origen === 'cobertura') await reference('Cobertura', record.origenId, 'movimientos.origenId');
        if (record.origen === 'obligacion') await reference('ObligacionPago', record.origenId, 'movimientos.origenId');
      }
      for (const field of ['vencimiento', 'fechaOperativa', 'fecha', 'pagos.fechaOperativa']) {
        for (const value of valuesAt(record, field)) if (typeof value === 'string') {
          const validFormat = /^\d{4}-\d{2}-\d{2}$/.test(value);
          const time = validFormat ? Date.parse(`${value}T00:00:00Z`) : NaN;
          if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) add(`${collection}.${field}: fecha de formato histórico o inválida`);
        }
      }
    }
  }
  return { issues, accounts, financial, assets: { uploads: [...photos].sort(), privados: [...privatePDFs].sort() }, otherCollections: [...names].filter(name => !name.startsWith('system.') && !Object.values(registered).some(model => model.collection.name === name)).sort() };
}

module.exports = { audit, assetName, models };
