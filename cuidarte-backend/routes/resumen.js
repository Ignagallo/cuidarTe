const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const Cobertura = require('../models/Cobertura');
const Servicio = require('../models/Servicio');
const Informe = require('../models/Informe');
const { Movimiento, ObligacionPago } = require('../models/Finanzas');
const { localDate } = require('../utils/finanzas');
const { operationFailure, OperationError } = require('../utils/operaciones');
const { features, obligationTypeFilter } = require('../utils/features');

const router = express.Router();
router.get('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const today = localDate();
    const periodo = req.query.periodo === undefined ? today.slice(0, 7) : req.query.periodo;
    if (typeof periodo !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) throw new OperationError(400, 'Período inválido.');
    const [coverageCounts, servicios, borradores, obligaciones, totales, historical] = await Promise.all([
      Cobertura.aggregate([{ $match: { anulacion:null, $expr: { $gt:['$totalServicio',{$ifNull:['$totalPagado',0]}] } } }, { $group: { _id: { $cond:[{ $gt:['$totalPagado',0] },'parcial','impago'] }, total: { $sum: 1 },
        vencidas: { $sum: { $cond: [{ $and: [{ $eq: [{ $type: '$vencimiento' }, 'string'] }, { $lt: ['$vencimiento', today] }] }, 1, 0] } } } }]),
      Servicio.countDocuments({ estado: 'pausado' }),
      Informe.countDocuments({ estado: { $nin: ['archivado','anulado'] }, borrador: { $exists: true, $ne: null } }),
      ObligacionPago.aggregate([{ $match: { ...obligationTypeFilter(), $expr: { $lt: ['$pagadoCentavos', '$importeCentavos'] } } }, { $group: { _id: '$tipo', total: { $sum: 1 } } }]),
      Movimiento.aggregate([{ $match: { periodo, origen: { $nin: ['transferencia', 'apertura', 'ajuste'] }, origenRevertido: { $nin: ['transferencia', 'apertura', 'ajuste'] } } },
        { $group: { _id: '$sentido', centavos: { $sum: '$montoCentavos' } } }]),
      require('../services/historicos').inspect().then(r=>r.stats.pendientes),
    ]);
    const impagas = coverageCounts.find((item) => item._id === 'impago') || { total: 0, vencidas: 0 };
    const cobradasParcialmente = coverageCounts.find((item) => item._id === 'parcial') || { total: 0, vencidas: 0 };
    const amounts = Object.fromEntries(totales.map(({ _id, centavos }) => [_id, centavos]));
    const honorarios = features().honorarios ? obligaciones.find((item) => item._id === 'honorario')?.total ?? 0 : 0;
    const pagos = obligaciones.reduce((total, item) => total + item.total, 0);
    res.set('Cache-Control', 'private, no-store');
    res.json({ pendientes: impagas.total, parciales: cobradasParcialmente.total, vencidas: impagas.vencidas + cobradasParcialmente.vencidas, servicios, borradores, periodo,
      impagasNoVencidas: impagas.total - impagas.vencidas, parcialesNoVencidas: cobradasParcialmente.total - cobradasParcialmente.vencidas,
      coberturasPorCobrar: impagas.total + cobradasParcialmente.total,
      honorarios, pagos, otrasObligaciones: pagos - honorarios, cobrosHistoricos: historical,
      ingresosCentavos: amounts.ingreso ?? 0, egresosCentavos: amounts.egreso ?? 0 });
  } catch (error) { operationFailure(res, error); }
});

module.exports = router;
