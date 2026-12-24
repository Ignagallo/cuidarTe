// Local synthetic preview. It never loads or connects to the backend or MongoDB.
const http = require('node:http');
const path = require('node:path');
const next = require('next');
const port = 31847;
const origin = `http://localhost:${port}`;
process.env.NEXT_PUBLIC_API_BASE = origin;
process.env.CUIDARTE_PREVIEW = '1';
const currentMonth = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/La_Rioja', year: 'numeric', month: '2-digit' }).format(new Date());
const later = new Date(`${currentMonth}-01T00:00:00Z`);
later.setUTCMonth(later.getUTCMonth() + 2);
const errorDay = `${later.toISOString().slice(0, 7)}-15`;
let errorSent = false;

const client = { _id: 'client-1', nombreApellido: 'Cliente de prueba', activo: true };
const professional = { _id: 'professional-1', nombreApellido: 'Profesional de prueba', profesion: 'Enfermería', activo: true };
const patient = { _id: 'patient-1', nombreApellido: 'Paciente de prueba', activo: true };
const nursing = { _id: 'nursing', nombre: 'Enfermería', color: '#128476' };
const companion = { _id: 'companion', nombre: 'Acompañamiento', color: '#2867aa' };
const services = [
  { _id: 'service-1', tipoServicio: nursing, paciente: patient, horaInicio: '08:00', horaFin: '10:00', estado: 'activo', cobertura: { _id: 'cov-1', estado: 'parcial' } },
  { _id: 'service-2', tipoServicio: companion, horaInicio: '08:00', horaFin: '11:00', estado: 'pausado', cobertura: { _id: 'cov-2', estado: 'impago' } },
  { _id: 'service-3', tipoServicio: nursing, paciente: patient, horaInicio: '10:30', horaFin: '12:30', estado: 'activo', cobertura: { _id: 'cov-3', estado: 'pago' } },
  { _id: 'service-4', tipoServicio: nursing, paciente: patient, horaInicio: '13:00', horaFin: '14:00', estado: 'finalizado', cobertura: null },
  { _id: 'service-5', tipoServicio: companion, paciente: patient, horaInicio: '15:00', horaFin: '17:00', estado: 'cancelado', cobertura: null },
].map((service) => ({ cliente: client, profesional: professional, asignacion: { activo: true }, fechaInicio: `${currentMonth}-01`, fechaFin: `${currentMonth}-28`, ...service }));
const dates = { [`${currentMonth}-08`]: ['service-1', 'service-2', 'service-3'], [`${currentMonth}-16`]: ['service-4'], [`${currentMonth}-22`]: ['service-2', 'service-5'] };
const coverages = services.filter((service) => service.cobertura).map((service) => ({ ...service.cobertura, servicio: service, totalServicio: 100000, totalPagado: service.cobertura.estado === 'pago' ? 100000 : service.cobertura.estado === 'parcial' ? 50000 : 0, vencimiento: `${currentMonth}-15`, pagos: [] }));
const summary = { ingresosCentavos: 24850000, egresosCentavos: 15200000, coberturasPorCobrar: 2, vencidas: 2, impagasNoVencidas: 0, parcialesNoVencidas: 0, servicios: 1, honorarios: 1, otrasObligaciones: 1, borradores: 1, cobrosHistoricos: 1 };
const json = (res, value, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); };

function fixture(req, res, url) {
  if (req.method !== 'GET') return json(res, { error: 'Vista sintética de solo lectura' }, 405);
  const route = url.pathname;
  if (route === '/api/usuarios/me') return json(res, { _id: 'test-superadmin', rol: 'superadmin', nombre: 'Superadmin sintético' });
  if (route === '/api/resumen') {
    const period = url.searchParams.get('periodo');
    return json(res, { ...summary, periodo: period, ...(period !== currentMonth && { ingresosCentavos: 0, egresosCentavos: 0 }) });
  }
  if (route === '/api/agenda/periodo') {
    const start = url.searchParams.get('start');
    const end = url.searchParams.get('end');
    if (!errorSent && start <= errorDay && end >= errorDay) {
      errorSent = true;
      return json(res, { error: 'Error de conexión simulado.' }, 503);
    }
    const dias = Object.fromEntries(Object.entries(dates).filter(([date]) => date >= start && date <= end));
    const ids = new Set(Object.values(dias).flat());
    return setTimeout(() => json(res, { dias, servicios: services.filter(({ _id }) => ids.has(_id)) }), Object.keys(dias).length ? 80 : 600);
  }
  if (route === '/api/coberturas') return json(res, coverages);
  if (route === '/api/servicios') return json(res, services);
  if (route === '/api/clientes') return json(res, [client]);
  if (route === '/api/profesionales') return json(res, [professional]);
  if (route === '/api/pacientes') return json(res, [patient]);
  if (route === '/api/tipos-servicio') return json(res, [nursing, companion]);
  if (route === '/api/finanzas/movimientos') return json(res, { items: [], totales: [] });
  if (route === '/api/finanzas/obligaciones') return json(res, [{ _id: 'ob-1', tipo: 'honorario', concepto: 'Obligación sintética', saldoCentavos: 10000, estado: 'pendiente' }]);
  if (route === '/api/informes' && url.searchParams.has('borradores')) return json(res, [{ _id: 'report-1', paciente: patient, titulo: 'Informe sintético' }]);
  return json(res, []);
}

const app = next({ dev: true, dir: path.join(__dirname, '..'), hostname: 'localhost', port });
app.prepare().then(() => {
  const handle = app.getRequestHandler();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, origin);
    if (url.pathname.startsWith('/api/')) return fixture(req, res, url);
    return handle(req, res);
  });
  server.listen(port, 'localhost', () => console.log(`Vista sintética disponible en ${origin}/admin`));
  server.on('error', (error) => { console.error(error); process.exit(1); });
  setTimeout(() => server.close(() => process.exit(0)), 15 * 60 * 1000).unref();
});
