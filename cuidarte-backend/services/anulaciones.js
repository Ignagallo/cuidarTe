const Servicio = require('../models/Servicio');
const Cobertura = require('../models/Cobertura');
const Auditoria = require('../models/Auditoria');
const {financeKey, fingerprint} = require('../utils/finanzas');
const {OperationError, transact} = require('../utils/operaciones');
const {administrativeKey} = require('../utils/eliminacionAdministrativa');
const {amounts, verifiedPaid, requireEditable} = require('../utils/saldo');
const {schedule} = require('./cicloServicios');

function reason(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 160) {
    throw new OperationError(400,'Ingresá un motivo de hasta 160 caracteres.');
  }
  return value.trim();
}

// Both actions take the administrative lock first, then the same financial lock as payments.
async function resolveBalance(id, body, actor, cancel = false) {
  const {operacion, confirmar, saldoEsperado, decision, motivoCancelacion, motivoAnulacion} = body || {};
  if (confirmar !== true || typeof operacion !== 'string' ||
      !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(operacion) || !Number.isSafeInteger(saldoEsperado)) {
    throw new OperationError(400,'Revisá el saldo y confirmá la operación.');
  }
  if (['monto','importe','anuladoCentavos'].some(key=>Object.hasOwn(body,key))) {
    throw new OperationError(400,'Solo se permite anular el saldo exigible completo.');
  }
  const waive = !cancel || decision === 'anular';
  const cancellation = cancel ? reason(motivoCancelacion) : null;
  const motive = waive ? reason(motivoAnulacion) : null;
  const huella = fingerprint(String(actor._id),id,cancel,decision,saldoEsperado,cancellation,motive);
  return transact([administrativeKey,financeKey],async session => {
    const previous = await Auditoria.findOne({operacion}).select('+huella').session(session);
    if (previous) {
      if (previous.huella !== huella) throw new OperationError(409,'Ese identificador ya se utilizó en otra operación.');
      return {ok:true,operacion};
    }
    const coverage = await Cobertura.findOne(cancel ? {servicio:id} : {_id:id}).session(session).lean();
    if (!cancel && !coverage) throw new OperationError(404,'Cobertura no encontrada.');
    const service = await Servicio.findById(cancel ? id : coverage.servicio)
      .populate('cliente','nombreApellido').populate('tipoServicio','nombre').session(session);
    if (!service) throw new OperationError(404,'Servicio no encontrado.');
    const {total, abonado, saldo} = coverage ? amounts(coverage) : {saldo:0};
    if (saldo !== saldoEsperado) throw new OperationError(409,'El saldo cambió. Cerrá y revisá los importes actualizados.');
    if (cancel && saldo > 0 && !['mantener','anular'].includes(decision)) {
      throw new OperationError(400,'Elegí qué hacer con la deuda pendiente.');
    }
    if (waive) {
      if (!coverage || saldo <= 0) throw new OperationError(409,'No hay saldo exigible para anular.');
      requireEditable(coverage);
      verifiedPaid(coverage);
    }
    const fecha = new Date();
    const entry = {operacion,huella,fecha,actor:actor._id,rol:actor.rol,servicio:service._id,
      cobertura:coverage?._id,resultado:'confirmado',saldoAnterior:saldo,saldoPosterior:waive?0:saldo,
      anuladoCentavos:waive?saldo:0};
    if (cancel) {
      if (service.estado === 'cancelado') throw new OperationError(409,'El servicio ya estaba cancelado.');
      const data = {estado:'cancelado'};
      schedule(data,service);
      await Servicio.updateOne({_id:service._id},data,{session});
      await Auditoria.create([{...entry,accion:'cancelacion',entidad:'servicios',entidadId:service._id,
        anterior:service.estado,posterior:data.estado,motivo:cancellation}],{session});
    }
    if (waive) {
      const posterior = abonado ? 'cerrado_anulacion' : 'anulado';
      const anulacion = {operacion,centavos:saldo,fecha,motivo:motive,usuario:actor._id,responsable:actor.nombre,
        anterior:coverage.estado,posterior,cliente:service.cliente?.nombreApellido,
        prestacion:service.tipoServicio?.nombre || service.referenciasHistoricas?.tipoServicio?.nombre,
        contratado:total,abonado};
      const result = await Cobertura.updateOne({_id:coverage._id,anulacion:null},
        {$set:{anulacion,estado:posterior}}, {session,runValidators:true});
      if (result.modifiedCount !== 1) throw new OperationError(409,'La cobertura cambió. Revisá su estado.');
      await Auditoria.create([{...entry,accion:'anulacion_saldo',entidad:'coberturas',entidadId:coverage._id,
        anterior:coverage.estado,posterior,motivo:motive}],{session});
    }
    return {ok:true,operacion};
  });
}
module.exports = {resolveBalance};
