const {amounts}=require('../utils/saldo');
const Cobertura = require('../models/Cobertura');
const { ObligacionPago, CierreFinanciero } = require('../models/Finanzas');
const { localDate } = require('../utils/finanzas');
const { buildPDF, buildExcel } = require('../utils/documentos');
const { OperationError } = require('../utils/operaciones');
const mongoose = require('mongoose');
const { features, obligationTypeFilter } = require('../utils/features');

const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const normalized = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es-AR');
const column = (key, header, width = 22, format) => ({ key, header, width, format });
const dateFormat = 'dd/mm/yyyy';
const currencyFormat = '#,##0.00';

function dateRange(query) {
  const since = query.desde === undefined ? undefined : localDate(query.desde);
  const until = query.hasta === undefined ? undefined : localDate(query.hasta);
  if (since && until && since > until) throw new OperationError(400, 'Seleccioná un rango de fechas válido.');
  return { since, until };
}

async function coverages(query, cap) {
  const { estado, servicio, q } = query;
  const { since, until } = dateRange(query);
  const filter = {};
  if (['impago', 'parcial', 'pago','anulado','cerrado_anulacion'].includes(estado)) filter.estado = estado;
  if (estado === 'vencidas') { filter.estado = { $in: ['impago', 'parcial'] }; filter.vencimiento = { $lt: localDate(), $type: 'string' }; }
  if (estado === 'por-cobrar') filter.estado = { $in: ['impago', 'parcial'] };
  if (['impago-no-vencido', 'parcial-no-vencido'].includes(estado)) {
    filter.estado = estado.split('-')[0];
    filter.$nor = [{ vencimiento: { $lt: localDate(), $type: 'string' } }];
  }
  if (query.servicioId !== undefined) {
    if (!mongoose.isObjectIdOrHexString(query.servicioId)) throw new OperationError(400, 'Servicio inválido.');
    filter.servicio = query.servicioId;
  }
  if (since || until) filter.vencimiento = { ...filter.vencimiento, ...(since ? { $gte: since } : {}), ...(until ? { $lte: until } : {}) };
  const search = normalized(typeof q === 'string' ? q.trim() : '');
  const queryRows = Cobertura.find(filter).populate({ path: 'servicio', select: 'cliente profesional paciente tipoServicio estado',
    populate: [{ path: 'cliente', select: 'nombreApellido' }, { path: 'profesional', select: 'nombreApellido' }, { path: 'paciente', select: 'nombreApellido' }, { path: 'tipoServicio', select: 'nombre' }],
  }).sort({ updatedAt: -1 }).lean().cursor({ batchSize: 100 });
  const rows = [];
  for await (const item of queryRows) {
    const s = item.servicio;
    const {anulado,saldo}=amounts(item);
    if (['vencidas','por-cobrar','impago-no-vencido','parcial-no-vencido'].includes(estado) && saldo<=0) continue;
    if (['activo', 'pausado', 'finalizado', 'cancelado'].includes(servicio) && s?.estado !== servicio) continue;
    if (![s?.cliente?.nombreApellido, s?.tipoServicio?.nombre, s?.paciente?.nombreApellido, s?.profesional?.nombreApellido, item.estado].some((value) => normalized(value).includes(search))) continue;
    rows.push({ cliente: s?.cliente?.nombreApellido || '—', paciente: s?.paciente?.nombreApellido || '—', servicio: s?.tipoServicio?.nombre || '—',
      estado: item.estado, fecha: item.vencimiento, total: item.totalServicio, cobrado: item.totalPagado, anulado:anulado/100, saldo:saldo/100 });
    if (rows.length > cap) break;
  }
  return { title: 'Coberturas y cuentas por cobrar', rows, columns: [column('cliente', 'Cliente'), column('paciente', 'Paciente'), column('servicio', 'Servicio'),
    column('estado', 'Estado', 14), column('fecha', 'Vencimiento', 15, dateFormat), column('total', 'Total ARS', 15, currencyFormat),
    column('cobrado', 'Cobrado ARS', 15, currencyFormat), column('anulado','Anulado ARS',15,currencyFormat), column('saldo', 'Saldo ARS', 15, currencyFormat)], moneyColumns: ['total', 'cobrado', 'anulado', 'saldo'] };
}

async function obligations(query, cap) {
  const { tipo, estado } = query;
  const { since, until } = dateRange(query);
  const filter = obligationTypeFilter(tipo);
  if (estado === 'pendientes') filter.$expr = { $lt: ['$pagadoCentavos', '$importeCentavos'] };
  if (since || until) filter.vencimiento = { ...(since ? { $gte: since } : {}), ...(until ? { $lte: until } : {}) };
  const today = localDate();
  const rows = [];
  const cursor = ObligacionPago.find(filter).populate('profesional', 'nombreApellido').sort({ vencimiento: 1, _id: -1 }).lean().cursor({ batchSize: 100 });
  for await (const item of cursor) {
    const balance = item.importeCentavos - item.pagadoCentavos;
    const current = balance <= 0 ? 'pagada' : item.vencimiento && item.vencimiento < today ? 'vencida' : item.pagadoCentavos ? 'parcial' : 'pendiente';
    if (['pagada', 'vencida', 'parcial', 'pendiente'].includes(estado) && current !== estado) continue;
    rows.push({ fecha: item.vencimiento, concepto: item.concepto, tipo: item.tipo, profesional: item.profesional?.nombreApellido,
      estado: current, total: item.importeCentavos / 100, pagado: item.pagadoCentavos / 100, saldo: balance / 100 });
    if (rows.length > cap) break;
  }
  return { title: features().honorarios ? 'Honorarios y cuentas por pagar' : 'Cuentas por pagar', rows, columns: [column('concepto', 'Concepto', 30), column('tipo', 'Tipo'), ...(features().honorarios ? [column('profesional', 'Profesional')] : []),
    column('estado', 'Estado', 14), column('fecha', 'Vencimiento', 15, dateFormat), column('total', 'Total ARS', 15, currencyFormat),
    column('pagado', 'Pagado ARS', 15, currencyFormat), column('saldo', 'Saldo ARS', 15, currencyFormat)], moneyColumns: ['total', 'pagado', 'saldo'] };
}

async function closures(query, cap) {
  const { since, until } = dateRange(query);
  const filter = since || until ? { periodo: { ...(since ? { $gte: since.slice(0, 7) } : {}), ...(until ? { $lte: until.slice(0, 7) } : {}) } } : {};
  const rows = (await CierreFinanciero.find(filter).sort({ periodo: -1 }).limit(cap + 1).lean()).map((item) => ({
    periodo: item.periodo, estado: item.cerrado ? 'Cerrado' : 'Reabierto', fecha: item.updatedAt.toISOString().slice(0, 10), motivo: item.motivo,
  }));
  return { title: 'Cierres de períodos', rows, columns: [column('periodo', 'Período', 15), column('estado', 'Estado', 15), column('fecha', 'Fecha', 15, dateFormat), column('motivo', 'Motivo', 50)], moneyColumns: [] };
}

const datasets = { coberturas: coverages, obligaciones: obligations, cierres: closures };

async function sendOperationalReport(req, res) {
  const { dataset, formato } = req.params;
  if (!Object.hasOwn(datasets, dataset) || !['xlsx', 'pdf'].includes(formato)) throw new OperationError(400, 'Exportación no disponible');
  const cap = formato === 'pdf' ? 600 : 10000;
  const { title, rows, columns, moneyColumns } = await datasets[dataset](req.query, cap);
  if (rows.length > cap) throw new OperationError(413, 'Acotá los filtros antes de exportar.');
  const totals = { [columns[0].key]: 'Totales del listado' };
  for (const key of moneyColumns) totals[key] = rows.reduce((sum, row) => sum + Math.round(row[key] * 100), 0) / 100;
  const attachment = `cuidarte-${dataset}.${formato}`;
  if (formato === 'xlsx') {
    const fila = rows.map((record) => ({ ...record, ...(record.fecha ? { fecha: new Date(`${record.fecha}T00:00:00Z`) } : {}) }));
    const file = await buildExcel({ titulo: title, columnas: columns, filas: fila, totales: moneyColumns.length ? totals : null });
    return res.attachment(attachment).type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(file);
  }
  const printRows = [...rows, ...(moneyColumns.length ? [totals] : [])].map((row) => columns.map(({ key, format }) => {
    const value = row[key];
    if (value === null || value === undefined) return '';
    if (format === dateFormat) return value.split('-').reverse().join('/');
    if (format === currencyFormat) return money.format(value);
    return String(value);
  }));
  const file = await buildPDF({ titulo: title, detalles: ['Documento interno'], horizontal: true,
    bloques: [{ tipo: 'tabla', filas: [columns.map(({ header }) => header), ...printRows] }] });
  res.attachment(attachment).type('application/pdf').send(file);
}

module.exports = sendOperationalReport;
