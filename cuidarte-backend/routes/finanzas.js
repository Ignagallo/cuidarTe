const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const Profesional = require('../models/Profesional');
const Servicio = require('../models/Servicio');
const { CuentaFinanciera, Movimiento, ObligacionPago, CierreFinanciero } = require('../models/Finanzas');
const { OperationError, transact, recordAudit, operationFailure } = require('../utils/operaciones');
const { administrativeKey } = require('../utils/eliminacionAdministrativa');
const ArchivoPrivado = require('../models/ArchivoPrivado');
const { pdfUpload, stagePDF, discardPDF, downloadPDF } = require('../utils/archivosPrivados');
const { buildPDF, buildExcel } = require('../utils/documentos');
const sendOperationalReport = require('../services/reportesOperativos');
const { centavos, localDate, financeKey, parseBooking, ensureOpen, ensureAccount, fingerprint, findBooking, bookingData } = require('../utils/finanzas');
const { requireHonorarios, obligationTypeFilter } = require('../utils/features');

const {advanced} = require('../utils/features');
const caja = require('../services/caja');
const router = express.Router();
router.use(auth, requireRole('admin'), (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

function route(action) {
  return async (req, res) => {
    try { await action(req, res); } catch (error) { operationFailure(res, error); }
  };
}

router.get('/historicos',route(async(req,res)=>res.json(await require('../services/pagos').history())));
router.get('/historicos/:grupo/:ext',route(async(req,res)=>{
  const group=(await require('../services/pagos').history()).find(g=>g.status===req.params.grupo);
  if(!group) throw new OperationError(404,'Registro no encontrado.');
  await require('../services/documentosFinanzas').history(res,req.params.ext,group);
}));
router.get('/pagos',route(async(req,res)=>res.json(await require('../services/pagos').list(req.query))));
router.get('/pagos/:ext',route(async(req,res)=>{
  const {items}=await require('../services/pagos').list(req.query);
  await require('../services/documentosFinanzas').payments(res,req.params.ext,items,req.query.vista);
}));
router.get('/cajas/:id/:ext',route(async(req,res)=>require('../services/documentosFinanzas').ticket(res,req.params.ext,await caja.closed(req.params.id))));
router.get('/caja', route(async (req,res)=>res.json(await caja.current(req.user))));
router.get('/cajas', route(async (_req,res)=>res.json(await require('../models/Finanzas').Caja.find({abierta:false}).sort({cierre:-1}).lean())));
router.get('/cajas/:id', route(async (req,res)=>{
  const box=await caja.closed(req.params.id);
  // Sólo la vista de consulta recibe esta marca. La reimpresión usa el cierre original.
  const linked=await require('../models/Auditoria').find({accion:'regularizacion_historica',
    'historico.clase':'vinculado','historico.caja':box._id}).select('historico.movimiento').lean();
  const ids=new Set(linked.map(entry=>String(entry.historico.movimiento)));
  for(const move of box.movimientos) if(ids.has(String(move._id))) move.regularizado=true;
  res.json(box);
}));
router.post('/cajas/:id/cerrar',route(async (req,res)=>res.json(await caja.close(req.user,req.params.id,req.body))));
router.use((req,res,next)=>{
  if (advanced() || req.method==='GET' || req.method==='HEAD' || /^\/movimientos\/[a-f\d]{24}\/revertir$/i.test(req.path)) return next();
  if (req.method==='POST' && req.path==='/gastos') return route(async (req,res)=>res.status(201).json({_id:await caja.expense(req.user,req.body)}))(req,res);
  return res.status(403).json({error:'Operación financiera deshabilitada.'});
});

router.get('/cuentas', route(async (_req, res) => {
  const balances = await Movimiento.aggregate([{ $group: { _id: '$cuenta', saldoCentavos: { $sum: {
    $cond: [{ $eq: ['$sentido', 'ingreso'] }, '$montoCentavos', { $multiply: [-1, '$montoCentavos'] }],
  } } } }]);
  const balance = new Map(balances.map((item) => [String(item._id), item.saldoCentavos]));
  const accounts = await CuentaFinanciera.find().sort({ activa: -1, nombre: 1 }).lean();
  res.json(accounts.map((account) => ({ ...account, saldoCentavos: balance.get(String(account._id)) ?? 0 })));
}));

router.post('/cuentas', route(async (req, res) => {
  const { nombre, tipo } = req.body || {};
  const item = await transact(financeKey, async (session) => {
    const [account] = await CuentaFinanciera.create([{ nombre, tipo }], { session });
    await recordAudit(session, req.user, 'alta_cuenta', 'finanzas', account._id);
    return account;
  });
  res.status(201).json(item);
}));

router.get('/movimientos', route(async (req, res) => {
  const { desde, hasta, cuenta, antesDe } = req.query;
  const filter = {};
  if (desde !== undefined || hasta !== undefined) filter.fecha = {
    ...(desde !== undefined ? { $gte: localDate(desde) } : {}), ...(hasta !== undefined ? { $lte: localDate(hasta) } : {}),
  };
  if (cuenta !== undefined) {
    if (!mongoose.isObjectIdOrHexString(cuenta)) throw new OperationError(400, 'Cuenta inválida');
    filter.cuenta = new mongoose.Types.ObjectId(cuenta);
  }
  const totals = await Movimiento.aggregate([
    { $match: filter },
    { $group: { _id: { sentido: '$sentido', origen: '$origen', origenRevertido: '$origenRevertido' }, centavos: { $sum: '$montoCentavos' } } },
  ]);
  if (antesDe !== undefined) {
    if (!mongoose.isObjectIdOrHexString(antesDe)) throw new OperationError(400, 'Cursor inválido');
    filter._id = { $lt: antesDe };
  }
  const items = await Movimiento.find(filter).sort({ _id: -1 }).limit(101).lean();
  res.json({ items: items.slice(0, 100), siguiente: items.length > 100 ? items[99]._id : null, totales: totals });
}));

router.get('/reportes/caja/:formato', route(async (req, res) => {
  const { formato } = req.params;
  if (!['pdf', 'xlsx'].includes(formato)) throw new OperationError(400, 'Usá una exportación PDF o Excel.');
  const { desde, hasta, cuenta } = req.query;
  const filter = {};
  if (desde !== undefined || hasta !== undefined) filter.fecha = {
    ...(desde !== undefined ? { $gte: localDate(desde) } : {}), ...(hasta !== undefined ? { $lte: localDate(hasta) } : {}),
  };
  if (filter.fecha?.$gte > filter.fecha?.$lte) throw new OperationError(400, 'El rango de fechas es inválido.');
  if (cuenta !== undefined) {
    if (!mongoose.isObjectIdOrHexString(cuenta)) throw new OperationError(400, 'Cuenta inválida');
    filter.cuenta = cuenta;
  }
  const cap = formato === 'pdf' ? 600 : 10000;
  const records = await Movimiento.find(filter).sort({ fecha: 1, _id: 1 }).limit(cap + 1).populate('cuenta', 'nombre').lean();
  if (records.length > cap) throw new OperationError(413, 'Acotá el rango de fechas para exportar.');
  const fechaVista = (iso) => iso.split('-').reverse().join('/');
  const format = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
  const rows = records.map(({ fecha, cuenta, concepto, origen, sentido, montoCentavos, medio }) => ({ fecha, cuenta: cuenta?.nombre || 'Cuenta archivada',
    concepto, origen, medio, ingreso: sentido === 'ingreso' ? montoCentavos : 0, egreso: sentido === 'egreso' ? montoCentavos : 0 }));
  const sum = rows.reduce((total, item) => ({ ingreso: total.ingreso + item.ingreso, egreso: total.egreso + item.egreso }), { ingreso: 0, egreso: 0 });
  if (formato === 'xlsx') {
    const columnas = [
      { key: 'fecha', header: 'Fecha', width: 14, format: 'dd/mm/yyyy' }, { key: 'cuenta', header: 'Cuenta', width: 25 },
      { key: 'concepto', header: 'Concepto', width: 36 }, { key: 'origen', header: 'Origen', width: 20 }, { key: 'medio', header: 'Medio', width: 20 },
      { key: 'ingreso', header: 'Ingreso ARS', width: 16, format: '#,##0.00' }, { key: 'egreso', header: 'Egreso ARS', width: 16, format: '#,##0.00' },
    ];
    const payload = await buildExcel({ titulo: 'Movimientos de caja', columnas, filas: rows.map((row) => ({ ...row, fecha: new Date(`${row.fecha}T00:00:00Z`), ingreso: row.ingreso / 100, egreso: row.egreso / 100 })),
      totales: { concepto: 'Totales del listado', ingreso: sum.ingreso / 100, egreso: sum.egreso / 100 } });
    return res.attachment('movimientos-cuidarte.xlsx').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(payload);
  }
  const pdf = await buildPDF({ titulo: 'Movimientos de caja', detalles: [desde && `Desde ${fechaVista(desde)}`, hasta && `Hasta ${fechaVista(hasta)}`, 'Documento interno'].filter(Boolean), horizontal: true,
    bloques: [{ tipo: 'tabla', filas: [['Fecha', 'Cuenta', 'Concepto', 'Origen', 'Medio', 'Ingreso', 'Egreso'], ...rows.map((row) =>
      [fechaVista(row.fecha), row.cuenta, row.concepto || '', row.origen, row.medio || '', format.format(row.ingreso / 100), format.format(row.egreso / 100)])] },
    { tipo: 'parrafo', texto: `Totales del listado: ingresos ${format.format(sum.ingreso / 100)} · egresos ${format.format(sum.egreso / 100)}` }] });
  res.attachment('movimientos-cuidarte.pdf').type('application/pdf').send(pdf);
}));

router.get('/reportes/:dataset/:formato', route(sendOperationalReport));

router.post('/movimientos', route(async (req, res) => {
  const data = parseBooking(req.body);
  const { tipo, destino, concepto, sentido } = req.body;
  if (!['ajuste', 'apertura', 'transferencia'].includes(tipo)) throw new OperationError(400, 'Tipo de movimiento inválido.');
  if (typeof concepto !== 'string' || !concepto.trim()) throw new OperationError(400, 'Indicá el motivo del movimiento.');
  if (tipo === 'transferencia' && (!mongoose.isObjectIdOrHexString(destino) || destino === data.cuenta)) {
    throw new OperationError(400, 'Seleccioná una cuenta de destino diferente.');
  }
  if (tipo !== 'transferencia' && !['ingreso', 'egreso'].includes(sentido)) throw new OperationError(400, 'Indicá ingreso o egreso.');
  const signature = fingerprint(tipo, data.cuenta, destino, sentido, concepto, data.montoCentavos, req.body.fecha ?? null, data.medio);
  const result = await transact(financeKey, async (session) => {
    const existing = await findBooking(data.operacion, signature, session);
    if (existing.length) return existing;
    await ensureOpen(data.fecha, session);
    await ensureAccount(data.cuenta, session);
    if (tipo === 'apertura' && await Movimiento.exists({ cuenta: data.cuenta }).session(session)) {
      throw new OperationError(409, 'La cuenta ya tiene movimientos. Usá un ajuste justificado.');
    }
    const movement = { origen: tipo, sentido, concepto, huella: signature };
    const rows = [bookingData(data, req.user, movement)];
    if (tipo === 'transferencia') {
      await ensureAccount(destino, session);
      rows[0].sentido = 'egreso';
      rows.push(bookingData({ ...data, cuenta: destino }, req.user, { ...movement, sentido: 'ingreso' }));
    }
    const records = await Movimiento.create(rows, { session, ordered: true });
    await recordAudit(session, req.user, tipo, 'finanzas', records[0]._id);
    return records;
  });
  res.status(201).json(result.map(({ _id, cuenta, origen, sentido, montoCentavos, fecha }) => ({ _id, cuenta, origen, sentido, montoCentavos, fecha })));
}));

router.get('/obligaciones', route(async (req, res) => {
  const today = localDate();
  const filter = obligationTypeFilter(req.query.tipo);
  if (req.query.estado === 'pendientes') filter.$expr = { $lt: ['$pagadoCentavos', '$importeCentavos'] };
  const offset = Number(req.query.offset || 0);
  if (!Number.isSafeInteger(offset) || offset < 0) throw new OperationError(400, 'Paginación inválida.');
  if (req.query.servicio !== undefined) {
    if (!mongoose.isObjectIdOrHexString(req.query.servicio)) throw new OperationError(400, 'Servicio inválido');
    filter.servicio = req.query.servicio;
  }
  const items = await ObligacionPago.find(filter).sort({ vencimiento: 1, createdAt: -1, _id: -1 }).skip(offset).limit(250).populate('profesional', 'nombreApellido').lean();
  res.json(items.map((item) => {
    const saldoCentavos = item.importeCentavos - item.pagadoCentavos;
    const estado = saldoCentavos <= 0 ? 'pagada' : item.vencimiento && item.vencimiento < today ? 'vencida' : item.pagadoCentavos ? 'parcial' : 'pendiente';
    return { ...item, saldoCentavos, estado };
  }));
}));

router.post('/obligaciones', route(async (req, res) => {
  const { tipo, profesional, servicio, concepto, categoria, vencimiento, importe } = req.body || {};
  requireHonorarios(tipo);
  const item = await transact(administrativeKey, async (session) => {
    if ((tipo === 'honorario' || profesional) && (!mongoose.isObjectIdOrHexString(profesional) || !await Profesional.exists({ _id: profesional }).session(session))) {
      throw new OperationError(400, 'Seleccioná el profesional del honorario.');
    }
    if (servicio) {
      const matches = { _id: servicio };
      if (tipo === 'honorario' && profesional) matches.$or = [{ profesional }, { 'referenciasHistoricas.profesional.id': profesional }];
      if (!mongoose.isObjectIdOrHexString(servicio) || !await Servicio.exists(matches).session(session)) {
        throw new OperationError(400, 'La prestación no está disponible para esta obligación.');
      }
    }
    const [created] = await ObligacionPago.create([{ tipo, profesional: profesional || undefined, servicio: servicio || undefined, concepto, categoria,
      vencimiento: vencimiento ? localDate(vencimiento) : undefined, importeCentavos: centavos(importe), autor: req.user._id }], { session });
    await recordAudit(session, req.user, 'obligacion_registrada', 'finanzas', created._id);
    return created;
  });
  res.status(201).json(item);
}));

router.post('/obligaciones/:id/pagos', route(async (req, res) => {
  const data = parseBooking(req.body);
  const signature = fingerprint('pago', req.params.id, data.cuenta, data.montoCentavos, req.body.fecha ?? null, data.medio);
  const item = await transact(financeKey, async (session) => {
    const obligation = await ObligacionPago.findById(req.params.id).session(session);
    if (!obligation) throw new OperationError(404, 'Obligación no encontrada.');
    if ((await findBooking(data.operacion, signature, session)).length) return obligation;
    requireHonorarios(obligation.tipo);
    if (data.montoCentavos > obligation.importeCentavos - obligation.pagadoCentavos) {
      throw new OperationError(409, 'El pago supera el saldo pendiente.');
    }
    await ensureOpen(data.fecha, session);
    await ensureAccount(data.cuenta, session);
    await Movimiento.create([bookingData(data, req.user, { huella: signature, origen: 'obligacion', origenId: obligation._id,
      sentido: 'egreso', concepto: obligation.concepto })], { session });
    obligation.pagadoCentavos += data.montoCentavos;
    await obligation.save({ session });
    await recordAudit(session, req.user, 'pago_registrado', 'finanzas', obligation._id);
    return obligation;
  });
  res.json(item);
}));

// A paid operating expense uses the existing obligation and ledger transaction together.
router.post('/gastos', route(async (req, res) => {
  const data = parseBooking(req.body);
  if (req.body.tipo !== undefined && req.body.tipo !== 'gasto') throw new OperationError(400, 'El registro directo está destinado a gastos operativos.');
  const concepto = typeof req.body.concepto === 'string' ? req.body.concepto.trim() : '';
  const categoria = typeof req.body.categoria === 'string' ? req.body.categoria.trim() : '';
  if (!concepto || concepto.length > 160 || categoria.length > 100) throw new OperationError(400, 'Ingresá un concepto de gasto válido.');
  const signature = fingerprint('gasto-directo', data.cuenta, data.montoCentavos, req.body.fecha ?? null, data.medio, concepto, categoria);
  const result = await transact(financeKey, async (session) => {
    const existing = await findBooking(data.operacion, signature, session);
    if (existing.length) return existing[0];
    await ensureOpen(data.fecha, session);
    await ensureAccount(data.cuenta, session);
    const [obligation] = await ObligacionPago.create([{ tipo: 'gasto', concepto, categoria: categoria || undefined, importeCentavos: data.montoCentavos,
      pagadoCentavos: data.montoCentavos, autor: req.user._id, vencimiento: data.fecha }], { session });
    const [movement] = await Movimiento.create([bookingData(data, req.user, { huella: signature, origen: 'obligacion', origenId: obligation._id, sentido: 'egreso', concepto })], { session });
    await recordAudit(session, req.user, 'gasto_registrado', 'finanzas', movement._id);
    return movement;
  });
  res.status(201).json({ _id: result._id, origenId: result.origenId, montoCentavos: result.montoCentavos, fecha: result.fecha });
}));

router.put('/movimientos/:id/conciliacion', route(async (req, res) => {
  if (typeof req.body?.conciliado !== 'boolean') throw new OperationError(400, 'Indicá si el movimiento fue conciliado.');
  const result = await transact(financeKey, async (session) => {
    const movement = await Movimiento.findById(req.params.id).session(session);
    if (!movement) throw new OperationError(404, 'Movimiento no encontrado');
    await ensureOpen(movement.fecha, session);
    movement.conciliadoEn = req.body.conciliado ? new Date() : undefined;
    movement.conciliadoPor = req.body.conciliado ? req.user._id : undefined;
    await movement.save({ session });
    await recordAudit(session, req.user, req.body.conciliado ? 'movimiento_conciliado' : 'conciliacion_retirada', 'finanzas', movement._id);
    return movement;
  });
  res.json(result);
}));

router.post('/movimientos/:id/revertir', route(async (req, res) => {
  const { motivo } = req.body || {};
  if (typeof motivo !== 'string' || !motivo.trim() || motivo.length > 160) throw new OperationError(400, 'Ingresá el motivo de la reversión.');
  const items = await transact(financeKey, async (session) => {
    const target = await Movimiento.findById(req.params.id).session(session);
    if (!target) throw new OperationError(404, 'Movimiento no encontrado');
    if (target.origen === 'cobertura') throw new OperationError(409, 'Anulá el cobro desde su cobertura para actualizar el saldo.');
    if (target.origen === 'reversion') throw new OperationError(409, 'Seleccioná el movimiento original.');
    if (!advanced() && (target.origen !== 'gasto' || !target.caja || target.sentido !== 'egreso')) {
      throw new OperationError(403, 'La operación histórica requiere revisión financiera.');
    }
    const related = target.origen === 'transferencia' ? await Movimiento.find({ operacion: target.operacion, origen: 'transferencia' }).session(session) : [target];
    if (target.origen === 'transferencia' && related.length !== 2) throw new OperationError(409, 'La transferencia requiere revisión.');
    const data = parseBooking({ operacion:req.body.operacion, fecha:advanced()?req.body.fecha:undefined, cuenta:target.cuenta?.toString(), medio:target.medio, monto:target.montoCentavos/100 },true);
    const signature = fingerprint('reversion-movimiento', target.operacion, req.body.fecha ?? null, motivo);
    const existing = await findBooking(data.operacion, signature, session);
    if (existing.length) return existing;
    if (await Movimiento.exists({ origen: 'reversion', contrapartida: { $in: related.map(({ _id }) => _id) } }).session(session)) {
      throw new OperationError(409, 'El movimiento ya fue revertido.');
    }
    if (advanced()) await ensureOpen(data.fecha, session);
    if (target.origen === 'obligacion') {
      const obligation = await ObligacionPago.findById(target.origenId).session(session);
      if (!obligation || obligation.pagadoCentavos < target.montoCentavos) throw new OperationError(409, 'El saldo de la obligación requiere revisión.');
      obligation.pagadoCentavos -= target.montoCentavos;
      await obligation.save({ session });
    }
    const box=await caja.stamp(session,req.user);
    const records = await Movimiento.create(related.map((row) => bookingData({ ...data, cuenta: row.cuenta }, req.user, {
      ...box, origen: 'reversion', origenRevertido: row.origen, origenId: row.origenId, huella: signature, contrapartida: row._id,
      sentido: row.sentido === 'ingreso' ? 'egreso' : 'ingreso', concepto: motivo,
    })), { session, ordered: true });
    await recordAudit(session, req.user, 'movimiento_revertido', 'finanzas', target._id, [], 'confirmado', motivo);
    return records;
  });
  res.json(items.map(({ _id, fecha, sentido }) => ({ _id, fecha, sentido })));
}));

router.post('/movimientos/:id/comprobante', pdfUpload, route(async (req, res) => {
  const file = await stagePDF(req.file, 'comprobante', req.user._id);
  try {
    const result = await transact(financeKey, async (session) => {
      const movement = await Movimiento.findById(req.params.id).session(session);
      if (!movement) throw new OperationError(404, 'Movimiento no encontrado');
      await ensureOpen(movement.fecha, session);
      if (movement.comprobante) throw new OperationError(409, 'Este movimiento ya tiene un comprobante.');
      const [record] = await ArchivoPrivado.create([file], { session });
      movement.comprobante = record._id;
      await movement.save({ session });
      await recordAudit(session, req.user, 'comprobante_cargado', 'finanzas', movement._id);
      return movement;
    });
    res.json(result);
  } catch (error) { await discardPDF(file.clave); throw error; }
}));

router.get('/movimientos/:id/comprobante', route(async (req, res) => {
  const movement = await Movimiento.findById(req.params.id).select('comprobante').lean();
  if (!movement?.comprobante) throw new OperationError(404, 'Comprobante no encontrado');
  const file = await ArchivoPrivado.findOne({ _id: movement.comprobante, tipo: 'comprobante' }).select('+clave').lean();
  if (!file) throw new OperationError(404, 'Comprobante no encontrado');
  await recordAudit(undefined, req.user, 'comprobante_consultado', 'finanzas', movement._id);
  await downloadPDF(res, file);
}));

router.get('/cierres', route(async (_req, res) => res.json(await CierreFinanciero.find().sort({ periodo: -1 }).limit(60).lean())));
router.put('/cierres/:periodo', requireRole('superadmin'), route(async (req, res) => {
  const { cerrado, motivo } = req.body || {};
  const { periodo } = req.params;
  localDate(`${periodo}-01`);
  if (typeof cerrado !== 'boolean' || typeof motivo !== 'string' || !motivo.trim()) throw new OperationError(400, 'Indicá el estado y el motivo.');
  const result = await transact(financeKey, async (session) => {
    const item = await CierreFinanciero.findOneAndUpdate({ periodo }, { $set: { cerrado, motivo, autor: req.user._id } },
      { upsert: true, returnDocument: 'after', runValidators: true, session });
    await recordAudit(session, req.user, cerrado ? 'periodo_cerrado' : 'periodo_reabierto', 'finanzas', item._id, [], 'confirmado', motivo);
    return item;
  });
  res.json(result);
}));

module.exports = router;
