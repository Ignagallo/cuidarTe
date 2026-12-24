const Servicio = require('../models/Servicio');
const { localDate } = require('../utils/finanzas');
const { transact, recordAudit, OperationError } = require('../utils/operaciones');
const { administrativeKey } = require('../utils/eliminacionAdministrativa');

const automatic = { _id:'000000000000000000000000', rol:'sistema' };
const operational = ['activo','pausado'];
const civil = value => value instanceof Date ? value.toISOString().slice(0,10) : value;
const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
function schedule(data, old, confirmed, today = localDate()) {
  const field = key => data[key] === undefined ? old?.[key] : data[key];
  const state = field('estado') ?? 'activo';
  const start = civil(field('fechaInicio'));
  const end = civil(field('fechaFin'));
  if (!old || ['fechaInicio','fechaFin','horaInicio','horaFin','diasSemana'].some(k=>k in data)) {
    if (!start || localDate(start) && end != null && localDate(end) < start) throw new OperationError(400,'Revisá las fechas de inicio y finalización.');
    const days = field('diasSemana');
    if (!Array.isArray(days) || !days.length || days.some(day=>!Number.isInteger(day)|| day<0 || day>6) || days.length!==new Set(days).size) {
      throw new OperationError(400,'Seleccioná días de atención válidos.');
    }
    const from = field('horaInicio'), to = field('horaFin');
    if (![from,to].every(time=>typeof time==='string' && clock.test(time)) || from>=to) throw new OperationError(400,'La salida debe ser posterior a la entrada.');
  }
  if (!old && (!data.cliente || !data.profesional || !data.tipoServicio || data.importe === undefined)) throw new OperationError(400,'Completá las personas, tipo e importe.');
  if (old?.estado === 'cancelado' && state !== old.estado) throw new OperationError(409,'La cancelación es definitiva.');
  if (end && end < today && (!old || operational.includes(state))) {
    if (confirmed !== true) throw new OperationError(409,'Confirmá el registro histórico. Se guardará finalizado.');
    data.estado='finalizado';
  }
  const next=data.estado || state;
  if (old?.estado !== next && next === 'pausado') data.pausas=[...(old?.pausas || []),{desde:today}];
  if (old?.estado === 'pausado' && next !== 'pausado') data.pausas=(old.pausas || []).map(p=>({desde:p.desde,hasta:p.hasta || today}));
  if (old?.estado !== next && ['finalizado','cancelado'].includes(next)) data.cierreOperativo=today;
  if (old?.estado === 'finalizado' && operational.includes(next)) data.cierreOperativo=null;
}

function expiredFilter(today = localDate()) {
  return { estado: { $in: operational }, fechaFin: { $type: 'date', $lt: new Date(localDate(today)) } };
}

async function finalizeExpired(today = localDate()) {
  const filter = expiredFilter(today);
  if (!await Servicio.exists(filter)) return 0;
  return transact(administrativeKey, async session => {
    const rows = await Servicio.find(filter).select('_id estado').session(session).lean();
    if (rows.length) {
      await Servicio.updateMany(filter, { $set: { estado:'finalizado' } }, { session });
      for (const row of rows) await recordAudit(session, automatic, 'finalizacion_automatica', 'servicios', row._id,
        [{codigo:row.estado,cantidad:1}]);
    }
    return rows.length;
  });
}
async function startCycle() {
  await finalizeExpired();
  setInterval(()=>finalizeExpired().catch(()=>console.error('No se pudo actualizar el estado de servicios.')),60000).unref();
}
module.exports = { schedule, expiredFilter, finalizeExpired, startCycle };
