const mongoose = require('mongoose');
const { advanced } = require('../utils/features');
const { entryData, stamp } = require('./caja');
const Servicio = require('../models/Servicio');
const Cobertura = require('../models/Cobertura');
const { Movimiento } = require('../models/Finanzas');
const { OperationError, transact, recordAudit, operationFailure } = require('../utils/operaciones');
const { centavos, localDate, financeKey, parseBooking, ensureOpen, ensureAccount, fingerprint, findBooking, bookingData } = require('../utils/finanzas');
const recalcular = require('../utils/recalcularCobertura');

async function setDeadline(req, res) {
  try {
    const { vencimiento } = req.body || {};
    if (vencimiento === undefined) throw new OperationError(400, 'Indicá el vencimiento. El estado se calcula a partir de los cobros.');
    const result = await transact(financeKey, async (session) => {
      requireEditable(await Cobertura.findById(req.params.id).session(session));
      const update = vencimiento === '' ? { $unset: { vencimiento: 1 } } : { $set: { vencimiento: localDate(vencimiento) } };
      const coverage = await Cobertura.findByIdAndUpdate(req.params.id, update, { new: true, session });
      if (!coverage) throw new OperationError(404, 'Cobertura no encontrada');
      await recordAudit(session, req.user, 'cambio_vencimiento', 'coberturas', coverage._id);
      return coverage;
    });
    res.json(result);
  } catch (error) { operationFailure(res, error); }
}

const {verifiedPaid,requireEditable} = require('../utils/saldo');

async function receive(req, res) {
  try {
    const legacy = advanced() && !!req.body?.cuenta;
    const data = legacy ? parseBooking(req.body) : entryData(req.body);
    const note = typeof req.body.nota === 'string' ? req.body.nota.slice(0, 500) : '';
    const result = await transact(financeKey, async (session) => {
      const coverage = await Cobertura.findOne({ servicio: req.params.servicioId }).session(session);
      if (!coverage) throw new OperationError(404, 'Cobertura no encontrada');
      const signature = fingerprint(String(coverage._id), 'cobertura', data.cuenta, data.montoCentavos, req.body.fecha ?? null, data.medio, note, data.referencia, req.user._id);
      if ((await findBooking(data.operacion, signature, session)).length) return coverage;
      const service = await Servicio.findById(coverage.servicio).populate('cliente', 'nombreApellido').populate('tipoServicio','nombre').session(session);
      if (!service) throw new OperationError(409,'El servicio requiere revisión.');
      requireEditable(coverage);
      const paid = verifiedPaid(coverage);
      const due = centavos(coverage.totalServicio,{zero:true}) - paid;
      if (data.montoCentavos > due) throw new OperationError(409,'El pago supera el saldo pendiente.');
      if (legacy) {
        await ensureOpen(data.fecha, session);
        await ensureAccount(data.cuenta, session);
      }
      const box = await stamp(session,req.user,data);
      const prestacion = [service.cliente?.nombreApellido,service.tipoServicio?.nombre].filter(Boolean).join(' · ');
      const [entry] = await Movimiento.create([bookingData(data, req.user, {
        ...box, prestacion, huella: signature, origen: 'cobertura', origenId: coverage._id, sentido: 'ingreso', concepto: 'Cobro de cobertura',
      })], { session });
      coverage.pagos.push({ _id: new mongoose.Types.ObjectId(), monto: data.montoCentavos / 100, nota: note, admin: req.user._id,
        caja:box.caja,numeroCaja:box.numeroCaja,operacion:data.operacion,responsable:req.user.nombre,
        medio:data.medio, referencia:data.referencia, saldoPosteriorCentavos:due-data.montoCentavos, movimiento: entry._id, cuenta: data.cuenta, fechaOperativa: data.fecha });
      recalcular(coverage);
      await coverage.save({ session });
      await recordAudit(session, req.user, 'cobro_registrado', 'coberturas', coverage._id);
      return coverage;
    });
    res.json(result);
  } catch (error) { operationFailure(res, error); }
}

async function editLegacyPayment(req, res) {
  try {
    if (!advanced()) throw new OperationError(403,'Los cobros históricos requieren revisión autorizada.');
    const amount = centavos(req.body?.monto);
    const result = await transact(financeKey, async (session) => {
      const coverage = await Cobertura.findById(req.params.coberturaId).session(session);
      requireEditable(coverage);
      const payment = coverage?.pagos.id(req.params.pagoId);
      if (!payment || payment.anulado) throw new OperationError(404, 'Cobro no editable');
      if (payment.movimiento) throw new OperationError(409, 'Para corregir este cobro, anulalo y registrá un cobro nuevo.');
      payment.set({ monto: amount / 100, nota: req.body.nota, editadoPor: req.user._id, editadoEn: new Date() });
      recalcular(coverage);
      await coverage.save({ session });
      await recordAudit(session, req.user, 'cobro_historico_editado', 'coberturas', coverage._id);
      return coverage;
    });
    res.json(result);
  } catch (error) { operationFailure(res, error); }
}

async function reverse(req, res) {
  try {
    const result = await transact(financeKey, async (session) => {
      const coverage = await Cobertura.findById(req.params.coberturaId).session(session);
      requireEditable(coverage);
      const payment = coverage?.pagos.id(req.params.pagoId);
      if (!payment) throw new OperationError(404, 'Cobro no encontrado');
      if (payment.anulado) return coverage;
      if (!payment.movimiento) throw new OperationError(409,'El cobro histórico requiere revisión financiera.');
      if (payment.movimiento) {
        const original = await Movimiento.findOne({ _id: payment.movimiento, origen: 'cobertura', origenId: coverage._id }).session(session);
        verifiedPaid(coverage);
        if (!original || original.sentido !== 'ingreso' || original.montoCentavos !== centavos(payment.monto)
            || await Movimiento.exists({contrapartida: original._id, origen:'reversion'}).session(session)) {
          throw new OperationError(409, 'El cobro tiene un movimiento pendiente de revisión.');
        }
        const data = parseBooking({ operacion:req.body?.operacion, medio:original.medio, fecha:advanced()?req.body?.fecha:undefined,
          cuenta:original.cuenta?.toString(), monto: original.montoCentavos / 100 }, true);
        if (advanced()) await ensureOpen(data.fecha, session);
        const signature = fingerprint('reversion', String(original._id), req.body?.fecha ?? null);
        const existing = await findBooking(data.operacion, signature, session);
        const [reversal] = existing.length ? existing : await Movimiento.create([bookingData(data, req.user, {
          ...await stamp(session,req.user), prestacion:original.prestacion, origen: 'reversion', origenRevertido: original.origen, huella: signature, origenId: coverage._id,
          contrapartida: original._id, sentido: 'egreso', concepto: 'Anulación de cobro',
        })], { session });
        payment.movimientoReversion = reversal._id;
      }
      payment.set({ anulado: true, anuladoPor: req.user._id, anuladoEn: new Date() });
      recalcular(coverage);
      await coverage.save({ session });
      await recordAudit(session, req.user, 'cobro_anulado', 'coberturas', coverage._id);
      return coverage;
    });
    res.json(result);
  } catch (error) { operationFailure(res, error); }
}

module.exports = { setDeadline, receive, editLegacyPayment, reverse };
