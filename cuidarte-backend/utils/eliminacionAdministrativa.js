const mongoose = require('mongoose');
const { createHash } = require('node:crypto');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const Cliente = require('../models/Cliente');
const Profesional = require('../models/Profesional');
const TipoServicio = require('../models/TipoServicio');
const Asignacion = require('../models/Asignacion');
const Servicio = require('../models/Servicio');
const Cobertura = require('../models/Cobertura');
const Usuario = require('../models/Usuario');
const Paciente = require('../models/Paciente');
const AccesoPaciente = require('../models/AccesoPaciente');
const Informe = require('../models/Informe');
const { ObligacionPago } = require('../models/Finanzas');
const deleteServiceAndCoverage = require('./deleteServiceAndCoverage');
const { OperationError, transact, recordAudit, operationFailure } = require('./operaciones');

const models = { clientes: Cliente, profesionales: Profesional, tiposServicio: TipoServicio,
  asignaciones: Asignacion, servicios: Servicio, coberturas: Cobertura, usuarios: Usuario, pacientes: Paciente };
const serviceFields = { clientes: 'cliente', profesionales: 'profesional', tiposServicio: 'tipoServicio' };
const closed = ['finalizado', 'cancelado'];
const administrativeKey = 'relaciones-administrativas';

function historicalService(field, record, dependencies) {
  const id = record._id;
  dependencies.push({ model: Servicio, filter: { [field]: id, estado: { $nin: closed } },
    codigo: 'serviciosOperativos', mensaje: 'Reasigná o cerrá los servicios que todavía están operativos.' });
  const snapshot = field === 'tipoServicio' ? { id, nombre: record.nombre } : { id };
  dependencies.push({ model: Servicio, filter: { [field]: id, estado: { $in: closed } },
    codigo: 'serviciosHistoricos', mensaje: 'Se conserva el identificador histórico en los servicios cerrados.',
    resolve: async (filter, session) => Servicio.updateMany(filter,
      { $unset: { [field]: 1 }, $set: { [`referenciasHistoricas.${field}`]: snapshot } }, { session }) });
}

async function inspect(entidad, record, actor, session) {
  const id = record._id;
  const queries = [];
  const entries = [];
  const add = (codigo, mensaje, cantidad, resolve) => {
    if (cantidad > 0) entries.push({ codigo, mensaje, cantidad, resolve });
  };
  const serviceField = serviceFields[entidad];
  if (serviceField) historicalService(serviceField, record, queries);
  if (entidad === 'clientes' || entidad === 'profesionales') {
    const reference = `${serviceField}Ref`;
    const retired = `${serviceField}Eliminado`;
    queries.push({ model: Asignacion, filter: { [serviceField]: id, activo: true },
      codigo: 'asignacionesActivas', mensaje: 'Desactivá las asignaciones que siguen operativas.' });
    queries.push({ model: Asignacion, filter: { [serviceField]: id, activo: false, [retired]: { $ne: true } },
      codigo: 'asignacionesHistoricas', mensaje: 'Las asignaciones inactivas se conservan como historial.',
      resolve: (filter, session) => Asignacion.updateMany(filter, { $set: { [retired]: true } }, { session }) });
    queries.push({ model: Usuario, filter: { [reference]: id },
      codigo: 'cuentasVinculadas', mensaje: 'Se desvincula el perfil de las cuentas y se invalidan sus sesiones.',
      resolve: (filter, session) => Usuario.updateMany(filter, { $set: { [reference]: null }, $inc: { tokenVersion: 1 } }, { session }) });
    queries.push({ model: AccesoPaciente, filter: { tipo: entidad === 'clientes' ? 'Cliente' : 'Profesional', perfil: id, activo: true },
      codigo: 'permisosPaciente', mensaje: 'Se revocan los accesos asociados al perfil.',
      resolve: (filter, session) => AccesoPaciente.updateMany(filter, { $set: { activo: false, accesoInformes: false } }, { session }) });
  }
  if (entidad === 'pacientes') {
    queries.push({ model: Servicio, filter: { paciente: id }, codigo: 'prestacionesPaciente',
      mensaje: 'El paciente conserva prestaciones. Archivá su perfil para preservar su historia.' });
    queries.push({ model: AccesoPaciente, filter: { paciente: id }, codigo: 'vinculosPaciente',
      mensaje: 'Se quitan los vínculos de acceso. Los cambios de permisos quedan en auditoría.',
      resolve: (filter, session) => AccesoPaciente.deleteMany(filter, { session }) });
  }
  if (entidad === 'clientes') queries.push({model:Informe,filter:{cliente:id},codigo:'informesCliente',
    mensaje:'El cliente conserva informes. Deshabilitá su perfil para preservar el historial.'});
  if (['pacientes', 'profesionales', 'servicios'].includes(entidad)) {
    const field = { pacientes: 'paciente', profesionales: 'profesional', servicios: 'servicio' }[entidad];
    queries.push({ model: Informe, filter: { [field]: id }, codigo: 'informesAsociados',
      mensaje: 'Existen informes vinculados. La historia clínica se conserva y requiere una política de conservación para cualquier eliminación.' });
    if (entidad !== 'pacientes') queries.push({ model: ObligacionPago, filter: { [field]: id }, codigo: 'obligacionesAsociadas',
      mensaje: 'Existen obligaciones vinculadas. Conservá la referencia financiera archivando el registro.' });
  }
  if (entidad === 'usuarios') {
    if (String(id) === String(actor._id)) add('cuentaActual', 'La cuenta que inició sesión no se puede eliminar.', 1);
    if (record.rol === 'superadmin' && record.activo) {
      const active = await Usuario.countDocuments({ rol: 'superadmin', activo: true }).session(session);
      if (active <= 1) add('ultimoSuperadmin', 'Se debe conservar un superadministrador activo.', 1);
    }
    for (const [model, reference] of [[Cliente, 'clienteRef'], [Profesional, 'profesionalRef']]) {
      const references = [{ usuario: id }];
      if (record[reference]) references.push({ _id: record[reference], usuario: null });
      queries.push({ model, filter: { $or: references }, codigo: reference,
        mensaje: 'El perfil operativo queda disponible sin esa cuenta de acceso.',
        resolve: (_filter, session) => model.updateMany({ usuario: id }, { $unset: { usuario: 1 } }, { session }) });
    }
    queries.push({ model: Cobertura, filter: { $or: [{ 'pagos.admin': id }, { 'pagos.editadoPor': id }, { 'pagos.anuladoPor': id }] },
      codigo: 'autoriaFinanciera', mensaje: 'El identificador del autor se conserva en los cobros y en la auditoría.', resolve: async () => {} });
    queries.push({ model: Servicio, filter: { creadoPor: id }, codigo: 'autoriaServicios',
      mensaje: 'El identificador del autor se conserva en los servicios y en la auditoría.', resolve: async () => {} });
  }
  if (entidad === 'coberturas' && (record.anulacion || record.pagos?.length || record.totalServicio > 0 || record.totalPagado > 0)) {
    add('historialFinanciero', 'La cobertura conserva importes o cobros. Gestioná su anulación desde Finanzas.', 1);
  }
  if (entidad === 'servicios') {
    const coverage = await Cobertura.findOne({ servicio: id }).session(session).lean();
    if (coverage) {
      if (coverage.anulacion || coverage.pagos?.length || coverage.totalServicio > 0 || coverage.totalPagado > 0) {
        add('historialFinanciero', 'El servicio tiene una cobertura con importes o cobros. Conservá el historial financiero.', 1);
      } else {
        add('coberturaVacia', 'Se elimina la cobertura vacía generada para este servicio.', 1,
          (session) => Cobertura.deleteOne({ _id: coverage._id }, { session }));
      }
    }
  }
  for (const { model, filter, codigo, mensaje, resolve } of queries) {
    const count = await model.countDocuments(filter).session(session);
    add(codigo, mensaje, count, resolve && ((session) => resolve(filter, session)));
  }
  return entries;
}

function publicDetails(entries) {
  return entries.map(({ codigo, mensaje, cantidad, resolve }) => ({ codigo, mensaje, cantidad, resoluble: Boolean(resolve) }));
}

function confirmation(entidad, id, entries) {
  const changes = entries.map(({ codigo, cantidad }) => [codigo, cantidad]);
  return createHash('sha256').update(JSON.stringify([entidad, String(id), changes])).digest('hex');
}

function registerPermanent(router, entidad, { afterDelete } = {}) {
  const model = models[entidad];
  const validateId = (id) => {
    if (!mongoose.isObjectIdOrHexString(id)) throw new OperationError(400, 'Identificador inválido');
  };
  router.get('/:id/permanent', auth, requireRole('superadmin'), async (req, res) => {
    try {
      validateId(req.params.id);
      const record = await model.findById(req.params.id).lean();
      if (!record) throw new OperationError(404, 'Registro no encontrado');
      const dependencies = await inspect(entidad, record, req.user, null);
      res.set('Cache-Control', 'private, no-store');
      res.json({ dependencias: publicDetails(dependencies), confirmacion: confirmation(entidad, record._id, dependencies) });
    } catch (error) {
      operationFailure(res, error);
    }
  });
  router.delete('/:id/permanent', auth, requireRole('superadmin'), async (req, res) => {
    try {
      validateId(req.params.id);
      const outcome = await transact(administrativeKey, async (session) => {
        const record = await model.findById(req.params.id).session(session).lean();
        if (!record) throw new OperationError(404, 'Registro no encontrado');
        const dependencies = await inspect(entidad, record, req.user, session);
        const token = confirmation(entidad, record._id, dependencies);
        const confirmed = req.body?.resolverDependencias === true && req.body?.confirmacion === token;
        if (dependencies.some((item) => !item.resolve) || (dependencies.length && !confirmed)) {
          await recordAudit(session, req.user, 'eliminacion_definitiva', entidad, record._id, publicDetails(dependencies), 'rechazado');
          return { dependencies: publicDetails(dependencies), token };
        }
        for (const dependency of dependencies) await dependency.resolve(session);
        if (entidad === 'servicios') {
          const result = await deleteServiceAndCoverage({ serviceId: record._id, session, Servicio, Cobertura });
          if (result.status !== 200) throw new OperationError(result.status, result.error);
        } else {
          const result = await model.deleteOne({ _id: record._id }, { session });
          if (result.deletedCount !== 1) throw new OperationError(409, 'El registro cambió. Recargá la lista.');
        }
        await recordAudit(session, req.user, 'eliminacion_definitiva', entidad, record._id, publicDetails(dependencies));
        return { record };
      });
      if (outcome.dependencies) return res.status(409).json({ error: 'Revisá las dependencias antes de eliminar.', dependencias: outcome.dependencies, confirmacion: outcome.token });
      if (afterDelete) await afterDelete(outcome.record);
      res.json({ ok: true });
    } catch (error) {
      operationFailure(res, error);
    }
  });
}

module.exports = { registerPermanent, administrativeKey };
