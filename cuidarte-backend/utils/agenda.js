const { localDate } = require('./finanzas');
const { OperationError } = require('./operaciones');

function civilDate(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function parseRange(start, end) {
  if (typeof start !== 'string' || typeof end !== 'string') throw new OperationError(400, 'Rango inválido');
  localDate(start);
  localDate(end);
  const from = new Date(start);
  const last = new Date(end);
  if (last < from || (last - from) / 86400000 > 62) throw new OperationError(400, 'Rango inválido');
  const until = new Date(last);
  until.setUTCDate(until.getUTCDate() + 1);
  return { start, end, from, until };
}

function occurrences(service, range, today = localDate()) {
  const start = civilDate(service.fechaInicio);
  const end = service.fechaFin ? civilDate(service.fechaFin) : range.end;
  const days = [];
  for (const day = new Date(start > range.start ? start : range.start); civilDate(day) <= range.end && civilDate(day) <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    const date = civilDate(day);
    if (service.cierreOperativo && date >= service.cierreOperativo) continue;
    if (service.estado !== 'activo' && date >= today) continue;
    if (service.pausas?.some(p=>date >= p.desde && (!p.hasta || date < p.hasta))) continue;
    if (service.diasSemana?.includes(day.getUTCDay())) days.push(civilDate(day));
  }
  return days;
}

function serviceType(service) {
  const historicalType = service.referenciasHistoricas?.tipoServicio;
  return service.tipoServicio || { _id: historicalType?.id || 'sin-tipo', nombre: historicalType?.nombre || 'Tipo no disponible', color: '#64748b' };
}

function buildPeriod(services, coverages, assignments, range) {
  const coverageByService = new Map(coverages.map((c) => [String(c.servicio), c]));
  const assignmentByPair = new Map(assignments.map((a) => [`${a.cliente}/${a.profesional}`, a]));
  const dias = {};
  const servicios = [];
  const minutes = (time) => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(time || '');
    return match ? Number(match[1]) * 60 + Number(match[2]) : 24 * 60;
  };
  for (const service of [...services].sort((a, b) => minutes(a.horaInicio) - minutes(b.horaInicio) || String(a._id).localeCompare(String(b._id)))) {
    const dates = occurrences(service, range);
    if (!dates.length) continue;
    const id = String(service._id);
    const coverage = coverageByService.get(id);
    const assignment = assignmentByPair.get(`${service.cliente?._id}/${service.profesional?._id}`);
    const tipoServicio = serviceType(service);
    servicios.push({ _id: id, tipoServicio, cliente: service.cliente, profesional: service.profesional, paciente: service.paciente,
      fechaInicio: civilDate(service.fechaInicio), fechaFin: service.fechaFin ? civilDate(service.fechaFin) : null,
      horaInicio: service.horaInicio, horaFin: service.horaFin, estado: service.estado,
      cobertura: coverage ? { _id: coverage._id, estado: coverage.estado, anulado:coverage.anulacion?.centavos || 0 } : null,
      asignacion: assignment ? { activo: assignment.activo } : null });
    for (const date of dates) (dias[date] ||= []).push(id);
  }
  return { servicios, dias };
}

module.exports = { parseRange, occurrences, buildPeriod, serviceType };
