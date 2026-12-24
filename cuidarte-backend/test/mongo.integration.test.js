const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { PDFDocument } = require('pdf-lib');
const { unzipSync, strFromU8 } = require('fflate');

test('integration against a newly started disposable MongoDB replica set', { skip: !process.env.CUIDARTE_TEST_MONGOD, timeout: process.env.CUIDARTE_BROWSER_QA === '1' ? 300_000 : 75_000 }, async (t) => {
  const { uri, database, server, admin, superadmin, customer, professionalUser, client, professional, profile } = await require('../test-support/mongo-temporal.cjs')(t);
  const { Usuario, Profesional, Paciente, AccesoPaciente, TipoServicio, Servicio, Cobertura, CuentaFinanciera, Movimiento, Auditoria } = mongoose.models;
  async function request(actor, url, method = 'GET', body) {
    const response = await raw(actor, url, method, body);
    return { status: response.status, body: await response.json() };
  }
  async function raw(actor, url, method = 'GET', body) {
    const token = jwt.sign({ id: actor._id, tokenVersion: actor.tokenVersion }, process.env.JWT_SECRET);
    return fetch(`http://127.0.0.1:${server.address().port}/api${url}`, {
      method, headers: { Cookie: `token=${token}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
    });
  }

  async function publication(){
    const id = professional._id;
    const url = '/profesionales/' + id;
    const publicList = async () => (await fetch('http://127.0.0.1:'+server.address().port+'/api/profesionales/publicos')).json();
    const change = (actor, publicarPerfil, extra) => request(actor,url,'PUT',{publicarPerfil,...extra});
    const entries = () => Auditoria.find({entidadId:id,accion:{$in:['publicacion_de_perfil','retiro_de_perfil']}}).sort({_id:1}).lean();
    const before = await Profesional.findById(id).lean();
    const visible = {nombreApellido:before.nombreApellido,profesion:before.profesion};
    if (before.fotoUrl) visible.fotoUrl = before.fotoUrl;
    assert.equal(before.publicarPerfil,false);
    assert.deepEqual(await publicList(),[]);
    for (const actor of [customer,professionalUser]) assert.equal((await change(actor,true)).status,403);
    for (const invalid of ['false',1,null,{}]) assert.equal((await change(admin,invalid)).status,400);
    assert.equal((await change(admin,true,{versionPerfil:'desactualizada'})).status,409);
    assert.deepEqual(await entries(),[]);
    assert.equal((await change(admin,true,{versionPerfil:before.updatedAt.toISOString()})).status,200);
    assert.deepEqual(await publicList(),[visible]);
    const after = await Profesional.findById(id).lean();
    assert.deepEqual(after,{...before,publicarPerfil:true,updatedAt:after.updatedAt});
    assert.equal((await request(admin,url,'PUT',{observaciones:'Cambio privado'})).status,200);
    assert.deepEqual(await publicList(),[visible]);
    assert.equal((await request(admin,url+'/estado','PATCH',{activo:false})).status,200);
    assert.deepEqual(await publicList(),[]);
    assert.equal((await change(superadmin,false)).status,200);
    assert.equal((await change(admin,true)).status,409);
    assert.equal((await request(admin,url+'/estado','PATCH',{activo:true})).status,200);
    assert.deepEqual(await publicList(),[]);
    assert.deepEqual((await entries()).map(r=>[r.accion,String(r.actor)]),[
      ['publicacion_de_perfil',String(admin._id)],['retiro_de_perfil',String(superadmin._id)]]);
  }

  if(process.env.CUIDARTE_PUBLICACION_QA==='1'){
    await t.test('CAM-048 · publicación individual, privacidad y auditoría',publication);
    if(process.env.CUIDARTE_BROWSER_QA==='1') {
      await t.test('CAM-048 · edición y portada en navegador',()=>require('../test-support/browser.cjs')(server));
    }
    return;
  }

  if(process.env.CUIDARTE_HISTORICOS_QA==='1'){
    await t.test('CAM-045 · regularización de cobros sin alterar caja ni pagos',()=>{
      return require('../test-support/historicos.cjs')({admin,customer,client,professional,request,raw});
    });
    return;
  }

  await t.test('requires superadmin, preserves closed service history and records the operation atomically', async () => {
    const type = await TipoServicio.create({ nombre: 'Categoría de prueba' });
    const previous = await Servicio.create({ cliente: client._id, profesional: professional._id, tipoServicio: type._id, estado: 'finalizado',
      fechaInicio: new Date('2025-01-01'), horaInicio: '09:00', horaFin: '12:00', diasSemana: [1] });
    const endpoint = `/tipos-servicio/${type._id}/permanent`;
    assert.equal((await request(admin, endpoint, 'DELETE')).status, 403);
    const preview = await request(superadmin, endpoint);
    assert.equal(preview.status, 200);
    assert.equal(preview.body.dependencias[0].codigo, 'serviciosHistoricos');
    assert.equal((await request(superadmin, endpoint, 'DELETE')).status, 409);
    assert.equal((await request(superadmin, endpoint, 'DELETE', { resolverDependencias: true, confirmacion: preview.body.confirmacion })).status, 200);
    const retained = await Servicio.findById(previous._id).lean();
    assert.equal(retained.tipoServicio, undefined);
    assert.equal(String(retained.referenciasHistoricas.tipoServicio.id), String(type._id));
    assert.equal(await Auditoria.countDocuments({ entidadId: type._id, resultado: 'confirmado' }), 1);
  });

  await t.test('links explicit patients without inheriting access to historical clients', async () => {
    const created = await request(admin, '/pacientes', 'POST', { nombreApellido: 'Paciente sintético', cliente: client._id });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(await Paciente.countDocuments(), 1);
    assert.equal(await AccesoPaciente.countDocuments({ paciente: created.body._id, accesoInformes: false }), 1);
    assert.equal((await request(customer, '/agenda/dia?fecha=2025-02-01')).status, 403);
    assert.equal((await request(professionalUser, '/servicios/agenda?start=2025-01-01&end=2025-02-01')).status, 403);
  });

  await t.test('CAM-024 apertura inicial simultánea sólo para administradores',async()=>{
    const { Caja }=mongoose.models;
    const login=actor=>request(actor,'/usuarios/login','POST',{email:actor.email,password:'Contraseña temporal 1'});
    await login(customer);
    await login(professionalUser);
    assert.equal(await Caja.countDocuments(),0);
    const responses=await Promise.all([login(admin),login(superadmin)]);
    assert.ok(responses.every(r=>r.status===200));
    assert.equal(await Caja.countDocuments({abierta:true}),1);
  });

  // Keep regression coverage for the prior accounting mode, explicitly enabled only in these fixtures.
  process.env.FEATURE_FINANZAS_AVANZADAS = 'true';
  await t.test('books one cash movement and recomputes a coverage for concurrent retries, then reverses it', async () => {
    const account = await CuentaFinanciera.create({ nombre: 'Caja sintética', tipo: 'efectivo' });
    const service = (await Servicio.create({cliente:client._id,profesional:professional._id,tipoServicio:new mongoose.Types.ObjectId(),
      fechaInicio:'2020-01-01',fechaFin:'2020-01-01',estado:'finalizado',horaInicio:'01:00',horaFin:'02:00',diasSemana:[3]}))._id;
    const coverage = await Cobertura.create({ servicio: service, totalServicio: 100 });
    const payment = { cuenta: String(account._id), monto: '40,25', fecha: '2026-06-01', medio: 'Efectivo', operacion: randomUUID() };
    const responses = await Promise.all([1, 2].map(() => request(admin, `/coberturas/${service}/pagos`, 'POST', payment)));
    for (const result of responses) assert.equal(result.status, 200, JSON.stringify(result.body));
    const persisted = await Cobertura.findById(coverage._id).lean();
    assert.equal(persisted.totalPagado, 40.25);
    assert.equal(persisted.estado, 'parcial');
    assert.equal(persisted.pagos.length, 1);
    assert.equal(await Movimiento.countDocuments({ origenId: coverage._id }), 1);
    assert.equal((await request(superadmin, '/finanzas/cierres/2026-06', 'PUT', { cerrado: true, motivo: 'Cierre de prueba' })).status, 200);
    const endpoint = `/coberturas/${coverage._id}/pagos/${persisted.pagos[0]._id}`;
    const reversal = { operacion: randomUUID(), fecha: '2026-06-05' };
    assert.equal((await request(admin, endpoint, 'DELETE', reversal)).status, 409);
    assert.equal((await request(superadmin, '/finanzas/cierres/2026-06', 'PUT', { cerrado: false, motivo: 'Reapertura de prueba' })).status, 200);
    assert.equal((await request(admin, endpoint, 'DELETE', reversal)).status, 200);
    assert.equal(await Movimiento.countDocuments({ origenId: coverage._id }), 2);
    assert.equal((await Cobertura.findById(coverage._id)).totalPagado, 0);
  });

  await t.test('uses explicit patient permissions for drafts, publishes versions and preserves an original external PDF', async () => {
    const patient = await Paciente.findOne({ nombreApellido: 'Paciente sintético' });
    const access = `/pacientes/${patient._id}/accesos`;
    const grant = (tipo, perfil) => request(admin, access, 'PUT', { tipo, perfil, activo: true, accesoInformes: true });
    assert.equal((await grant('Profesional', professional._id)).status, 200);
    const blocks = [{ tipo: 'titulo', texto: 'Visita de prueba' }, { tipo: 'parrafo', texto: 'Contenido sintético sin historia clínica real.' }];
    const created = await request(professionalUser, '/informes', 'POST', { paciente: patient._id, titulo: 'Informe de prueba', bloques: blocks });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const endpoint = `/informes/${created.body._id}`;
    assert.equal((await request(customer, endpoint)).status, 404);
    assert.equal((await grant('Cliente', client._id)).status, 200);
    assert.equal((await request(customer, endpoint)).status, 404);
    assert.equal((await request(professionalUser, `${endpoint}/publicar`, 'POST')).status, 200);
    const viewed = await request(customer, endpoint);
    assert.equal(viewed.status, 200);
    assert.equal(viewed.body.contenido.titulo, 'Informe de prueba');
    assert.equal(viewed.body.versiones, undefined);
    const generated = await raw(customer, `${endpoint}/documento`);
    assert.equal(generated.status, 200);
    assert.match(generated.headers.get('cache-control'), /no-store/);
    const firstPdf = await PDFDocument.load(await generated.arrayBuffer());
    assert.ok(Math.abs(firstPdf.getPage(0).getWidth() - 595.28) < 1);

    const draft = await request(professionalUser, endpoint, 'PUT', { titulo: 'Informe rectificado', motivoRectificacion: 'Corrección de prueba', bloques: [] });
    assert.equal(draft.status, 200);
    assert.equal((await request(customer, endpoint)).body.contenido.titulo, 'Informe de prueba');
    const source = await PDFDocument.create();
    source.addPage();
    const original = Buffer.from(await source.save());
    const form = new FormData();
    form.append('archivo', new Blob([original], { type: 'application/pdf' }), 'original.pdf');
    assert.equal((await request(professionalUser, `${endpoint}/archivo`, 'POST', form)).status, 200);
    assert.equal((await request(professionalUser, `${endpoint}/publicar`, 'POST')).status, 200);
    const file = await raw(customer, `${endpoint}/documento`);
    assert.equal(file.status, 200);
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), original);
    assert.equal((await request(admin, access, 'PUT', { tipo: 'Cliente', perfil: client._id, activo: false, accesoInformes: false })).status, 200);
    assert.equal((await request(customer, endpoint)).status, 404);
  });

  await t.test('exports filtered finance reports with numeric amounts, typed dates and private files', async () => {
    const path = '/finanzas/reportes/caja';
    const filters = '?desde=2026-06-01&hasta=2026-06-30';
    const workbookResponse = await raw(admin, `${path}/xlsx${filters}`);
    assert.equal(workbookResponse.status, 200);
    const entries = unzipSync(new Uint8Array(await workbookResponse.arrayBuffer()));
    const sheet = strFromU8(entries['xl/worksheets/sheet1.xml']);
    const styles = strFromU8(entries['xl/styles.xml']);
    const cell = (position) => sheet.match(new RegExp(`<c\\b(?=[^>]*\\br="${position}")[^>]*>[\\s\\S]*?<\\/c>`))?.[0] || '';
    assert.match(styles, /dd\/mm\/yyyy/);
    const excelDate = (Date.UTC(2026, 5, 1) - Date.UTC(1899, 11, 30)) / 86_400_000;
    assert.match(cell('A2'), /\bs="\d+"/);
    assert.match(cell('A2'), new RegExp(`<v>${excelDate}</v>`));
    assert.match(cell('F2'), /<v>40\.25<\/v>/);
    assert.match(cell('G3'), /<v>40\.25<\/v>/);
    assert.equal((await raw(customer, `${path}/xlsx${filters}`)).status, 403);
    const pdfResponse = await raw(admin, `${path}/pdf${filters}`);
    assert.ok((await PDFDocument.load(await pdfResponse.arrayBuffer())).getPageCount() > 0);
    const movement = await Movimiento.findOne({ origen: 'cobertura' });
    const receipt = await PDFDocument.create(); receipt.addPage();
    const form = new FormData();
    form.append('archivo', new Blob([await receipt.save()], { type: 'application/pdf' }), 'comprobante.pdf');
    const fileEndpoint = `/finanzas/movimientos/${movement._id}/comprobante`;
    assert.equal((await request(admin, fileEndpoint, 'POST', form)).status, 200);
    assert.equal((await raw(customer, fileEndpoint)).status, 403);
    assert.equal((await raw(admin, fileEndpoint)).status, 200);
    assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/uploads/comprobante.pdf`)).status, 404);
  });

  await t.test('registers and reverses a partial payment and both sides of an internal transfer', async (context) => {
    process.env.FEATURE_HONORARIOS = 'true';
    context.after(() => { delete process.env.FEATURE_HONORARIOS; });
    const origin = await CuentaFinanciera.findOne({ nombre: 'Caja sintética' });
    const destination = await CuentaFinanciera.create({ nombre: 'Banco sintético', tipo: 'banco' });
    const obligation = await request(admin, '/finanzas/obligaciones', 'POST', {
      tipo: 'honorario', profesional: professional._id, concepto: 'Honorario manual de prueba', importe: '140.25', vencimiento: '2026-07-15',
    });
    assert.equal(obligation.status, 201);
    const payment = await request(admin, `/finanzas/obligaciones/${obligation.body._id}/pagos`, 'POST', {
      operacion: randomUUID(), cuenta: origin._id, monto: '30.25', fecha: '2026-07-10',
    });
    assert.equal(payment.status, 200);
    assert.equal(payment.body.pagadoCentavos, 3025);
    const expense = await Movimiento.findOne({ origenId: obligation.body._id, origen: 'obligacion' });
    assert.equal((await request(admin, `/finanzas/movimientos/${expense._id}/revertir`, 'POST', {
      operacion: randomUUID(), motivo: 'Reversión de prueba', fecha: '2026-07-10',
    })).status, 200);
    const recorded = await request(admin, '/finanzas/obligaciones');
    assert.equal(recorded.body.find((item) => item._id === obligation.body._id).pagadoCentavos, 0);

    const movement = await request(admin, '/finanzas/movimientos', 'POST', { operacion: randomUUID(), cuenta: origin._id, destino: destination._id,
      monto: '25.00', fecha: '2026-07-10', tipo: 'transferencia', concepto: 'Transferencia de prueba' });
    assert.equal(movement.status, 201, JSON.stringify(movement.body));
    assert.equal(movement.body.length, 2);
    assert.equal((await request(admin, `/finanzas/movimientos/${movement.body[0]._id}/revertir`, 'POST', {
      operacion: randomUUID(), motivo: 'Reversión de transferencia', fecha: '2026-07-10',
    })).body.length, 2);
    const accounts = await request(admin, '/finanzas/cuentas');
    assert.equal(accounts.body.find(({ _id }) => _id === String(origin._id)).saldoCentavos, 0);
    assert.equal(accounts.body.find(({ _id }) => _id === String(destination._id)).saldoCentavos, 0);
    const liabilities = await raw(admin, '/finanzas/reportes/obligaciones/xlsx?tipo=honorario&desde=2026-07-01&hasta=2026-07-31');
    assert.equal(liabilities.status, 200);
    const entries = unzipSync(new Uint8Array(await liabilities.arrayBuffer()));
    assert.match(strFromU8(entries['xl/sharedStrings.xml']), /Honorario manual de prueba/);
    assert.equal((await raw(admin, '/finanzas/reportes/coberturas/xlsx?estado=pago')).status, 200);
    assert.equal((await raw(admin, '/finanzas/reportes/cierres/pdf')).status, 200);
  });

  await t.test('CAM-005 disables honorarios by default, preserves cash history, reverses historical payments and reactivates safely', async (context) => {
    context.after(() => { delete process.env.FEATURE_HONORARIOS; });
    const account = await CuentaFinanciera.findOne({ nombre: 'Caja sintética' });
    const old = await mongoose.models.ObligacionPago.findOne({ tipo: 'honorario' });
    const endpoint = `/finanzas/obligaciones/${old._id}/pagos`;
    const body = { tipo: 'honorario', profesional: professional._id, concepto: 'Honorario bloqueado', importe: '50' };
    const payment = { cuenta: String(account._id), monto: '12.34', fecha: '2032-02-01', operacion: randomUUID() };
    assert.equal((await request(admin, '/usuarios/me')).body.features.honorarios, false);
    assert.equal((await request(admin, '/finanzas/obligaciones', 'POST', body)).status, 403);
    assert.equal((await request(admin, endpoint, 'POST', payment)).status, 403);
    assert.equal((await request(admin, '/finanzas/obligaciones?tipo=honorario')).status, 403);
    assert.equal((await raw(admin, '/finanzas/reportes/obligaciones/xlsx?tipo=honorario')).status, 403);
    assert.ok((await request(admin, '/finanzas/obligaciones')).body.every((item) => item.tipo !== 'honorario'));
    process.env.FEATURE_HONORARIOS = 'true';
    assert.equal((await request(admin, '/usuarios/me')).body.features.honorarios, true);
    assert.equal((await request(admin, '/finanzas/obligaciones?tipo=honorario')).status, 200);
    assert.equal((await request(admin, endpoint, 'POST', payment)).status, 200);
    const historical = await Movimiento.findOne({ operacion: payment.operacion });
    const before = (await request(admin, '/resumen?periodo=2032-02')).body;
    delete process.env.FEATURE_HONORARIOS;
    const after = (await request(admin, '/resumen?periodo=2032-02')).body;
    assert.equal(after.egresosCentavos, before.egresosCentavos);
    assert.equal(after.honorarios, 0);
    assert.equal((await raw(admin, '/finanzas/reportes/caja/xlsx?desde=2032-02-01&hasta=2032-02-28')).status, 200);
    assert.equal((await request(admin, `/finanzas/movimientos/${historical._id}/revertir`, 'POST', { fecha: '2032-02-02', motivo: 'Anulación histórica de prueba', operacion: randomUUID() })).status, 200);
    assert.equal((await mongoose.models.ObligacionPago.findById(old._id)).pagadoCentavos, 0);
    const expense = { cuenta: String(account._id), concepto: 'Gasto directo de prueba', monto: '23.45', fecha: '2032-02-03', operacion: randomUUID() };
    const [first, second] = await Promise.all([request(admin, '/finanzas/gastos', 'POST', expense), request(admin, '/finanzas/gastos', 'POST', expense)]);
    assert.equal(first.status, 201); assert.equal(second.status, 201); assert.equal(first.body._id, second.body._id);
    assert.equal(await Movimiento.countDocuments({ operacion: expense.operacion }), 1);
    const obligation = await mongoose.models.ObligacionPago.findById(first.body.origenId);
    assert.equal(obligation.tipo, 'gasto'); assert.equal(obligation.pagadoCentavos, 2345);
    assert.equal((await request(customer, '/finanzas/gastos', 'POST', expense)).status, 403);
    assert.equal((await request(admin, `/finanzas/movimientos/${first.body._id}/revertir`, 'POST', { fecha: '2032-02-04', motivo: 'Reversión de gasto', operacion: randomUUID() })).status, 200);
    assert.equal((await mongoose.models.ObligacionPago.findById(obligation._id)).pagadoCentavos, 0);
    process.env.FEATURE_HONORARIOS = 'true';
    assert.equal((await request(admin, '/finanzas/obligaciones?tipo=honorario')).body[0]._id, String(old._id));
    assert.equal((await request(admin, endpoint, 'POST', { ...payment, operacion: randomUUID(), fecha: '2032-03-01' })).status, 200);
  });

  await t.test('CAM-003 agenda period retains exact occurrences, chronological order, explicit roles and state after date edits', async () => {
    const patient = await Paciente.findOne();
    const [a, b] = await TipoServicio.create([{ nombre: 'Agenda Enfermería', color: '#128476' }, { nombre: 'Agenda Acompañamiento', color: '#2867aa' }]);
    const base = { cliente: client._id, profesional: professional._id, fechaInicio: new Date('2015-12-08T18:00:00Z'), fechaFin: new Date('2015-12-08T19:00:00Z'), diasSemana: [2], horaFin: '12:00' };
    const services = await Servicio.create([
      { ...base, tipoServicio: a._id, paciente: patient._id, horaInicio: '08:00', estado: 'activo' },
      { ...base, tipoServicio: a._id, horaInicio: '10:00', estado: 'pausado' },
      { ...base, tipoServicio: b._id, horaInicio: '09:00', estado: 'finalizado' },
      { ...base, tipoServicio: b._id, fechaInicio: '2015-12-16', fechaFin: '2015-12-16', diasSemana: [3], horaInicio: '11:00', estado: 'cancelado' },
      { ...base, tipoServicio: a._id, fechaInicio: '2016-01-05', fechaFin: '2016-01-05', horaInicio: '07:00' },
    ]);
    const ids = services.map(({ _id }) => String(_id));
    await Cobertura.create([{ servicio: services[0]._id, totalServicio: 150, totalPagado: 20, estado: 'parcial' },
      { servicio: services[1]._id, totalServicio: 50, estado: 'impago' }, { servicio: services[2]._id, totalServicio: 50, totalPagado: 50, estado: 'pago' }]);
    await mongoose.models.Asignacion.create({ cliente: client._id, profesional: professional._id, activo: false });
    const endpoint = '/agenda/periodo?start=2015-12-01&end=2015-12-31';
    const response = await request(admin, endpoint);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.deepEqual(response.body.dias['2015-12-08'], [ids[0], ids[2], ids[1]]);
    assert.deepEqual(response.body.dias['2015-12-16'], [ids[3]]);
    assert.ok(!response.body.servicios.some((item) => item._id === ids[4]));
    const first = response.body.servicios.find((item) => item._id === ids[0]);
    assert.equal(first.paciente._id, String(patient._id));
    assert.equal(first.cliente._id, String(client._id));
    assert.equal(first.profesional._id, String(professional._id));
    assert.equal(first.cobertura.estado, 'parcial'); assert.equal(first.asignacion.activo, false);
    assert.equal(response.body.servicios.find((item) => item._id === ids[3]).cobertura, null);
    assert.ok(!response.body.servicios.find((item) => item._id === ids[1]).paciente);
    assert.equal((await request(customer, endpoint)).status, 403);
    assert.equal((await request(professionalUser, endpoint)).status, 403);
    assert.equal((await request(admin, '/agenda/periodo?start=2026-02-30&end=2026-03-31')).status, 400);
    assert.equal((await request(admin, '/agenda/periodo?start=2026-03-01&end=2026-07-31')).status, 400);
    assert.deepEqual((await request(superadmin, '/agenda/periodo?start=2016-01-01&end=2016-01-31')).body.dias['2016-01-05'], [ids[4]]);
    const changed = await request(admin, `/servicios/${ids[0]}`, 'PUT', { fechaInicio: '2015-12-09', fechaFin: '2015-12-09', diasSemana: [3], horaInicio: '07:00' });
    assert.equal(changed.status, 200, JSON.stringify(changed.body));
    const after = (await request(admin, endpoint)).body;
    assert.deepEqual(after.dias['2015-12-08'], [ids[2], ids[1]]);
    assert.deepEqual(after.dias['2015-12-09'], [ids[0]]);
    assert.deepEqual(after.dias['2015-12-16'], [ids[3]]);
  });

  await t.test('CAM-001 dashboard cash uses selected period and disjoint priorities, with filtered drill-down and permissions', async () => {
    const { localDate } = require('../utils/finanzas');
    const account = await CuentaFinanciera.findOne({ nombre: 'Caja sintética' });
    const today = localDate();
    const baseline = (await request(admin, '/resumen?periodo=2031-05')).body;
    assert.equal(baseline.ingresosCentavos, 0); assert.equal(baseline.egresosCentavos, 0);
    const coverage = await Cobertura.create({ servicio: (await Servicio.create({cliente:client._id,profesional:professional._id,tipoServicio:new mongoose.Types.ObjectId(),estado:'finalizado',fechaInicio:'2021-01-01',fechaFin:'2021-01-01',horaInicio:'09:00',horaFin:'10:00',diasSemana:[5]}))._id, totalServicio: 100, totalPagado: 10, estado: 'parcial', vencimiento: '2000-01-01', pagos: [{ monto: 10, admin: admin._id }] });
    const payment = await request(admin, `/coberturas/${coverage.servicio}/pagos`, 'POST', { cuenta: String(account._id), monto: '25', fecha: '2031-05-01', operacion: randomUUID() });
    assert.equal(payment.status, 200, JSON.stringify(payment.body));
    const expense = await request(admin, '/finanzas/obligaciones', 'POST', { tipo: 'gasto', concepto: 'Gasto agenda', importe: '30', vencimiento: today });
    assert.equal(expense.status, 201);
    assert.equal((await request(admin, `/finanzas/obligaciones/${expense.body._id}/pagos`, 'POST', { cuenta: String(account._id), monto: '5', fecha: '2031-05-03', operacion: randomUUID() })).status, 200);
    const adjustment = await request(admin, '/finanzas/movimientos', 'POST', { cuenta: String(account._id), monto: '12', fecha: '2031-05-01', operacion: randomUUID(), tipo: 'ajuste', sentido: 'ingreso', concepto: 'Ajuste sintético' });
    assert.equal(adjustment.status, 201);
    const summary = (await request(admin, '/resumen?periodo=2031-05')).body;
    assert.equal(summary.ingresosCentavos, 2500); assert.equal(summary.egresosCentavos, 500);
    assert.equal(summary.cobrosHistoricos, baseline.cobrosHistoricos + 1);
    assert.equal(summary.vencidas, baseline.vencidas + 1);
    assert.equal(summary.coberturasPorCobrar, summary.vencidas + summary.impagasNoVencidas + summary.parcialesNoVencidas);
    assert.equal(summary.otrasObligaciones, baseline.otrasObligaciones + 1);
    assert.equal(summary.pagos, summary.honorarios + summary.otrasObligaciones);
    const others = await request(admin, '/finanzas/obligaciones?estado=pendientes&tipo=otras');
    assert.ok(others.body.some((item) => item._id === expense.body._id));
    assert.ok(others.body.every((item) => item.tipo !== 'honorario' && item.saldoCentavos > 0));
    assert.equal((await request(admin, '/resumen?periodo=2031-06')).body.ingresosCentavos, 0);
    assert.equal((await request(admin, '/resumen?periodo=2026-07')).body.ingresosCentavos, 3025);
    assert.equal((await request(admin, '/resumen?periodo=2026-07')).body.egresosCentavos, 3025);
    assert.equal((await request(admin, '/resumen?periodo=2031-13')).status, 400);
    assert.equal((await request(customer, '/resumen?periodo=2031-05')).status, 403);
    assert.equal((await request(professionalUser, '/informes?borradores=true')).status, 403);
    const patient = await Paciente.findOne();
    const draft = await request(admin, '/informes', 'POST', { paciente: patient._id, profesional: professional._id, titulo: 'Borrador dashboard', bloques: [{ tipo: 'parrafo', texto: 'Informe sintético de prueba.' }] });
    assert.equal(draft.status, 201);
    const drafts = await request(admin, '/informes?borradores=true');
    assert.ok(drafts.body.some((item) => item._id === draft.body._id && item.paciente._id === String(patient._id) && item.titulo === 'Borrador dashboard'));
    assert.equal((await request(admin, '/resumen?periodo=2031-05')).body.borradores, summary.borradores + 1);
    assert.equal((await request(admin, `/informes/${draft.body._id}/publicar`, 'POST')).status, 200);
    assert.equal((await request(admin, '/resumen?periodo=2031-05')).body.borradores, summary.borradores);
  });

  await t.test('inventories and removes only old, unreferenced generated photos in the temporary volume', async () => {
    const { reconcilePhotos } = require('../scripts/reconciliar-fotos');
    const photos = process.env.UPLOADS_DIR;
    const old = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const [unused, linked, recent] = Array.from({ length: 3 }, () => `${randomUUID()}.png`);
    await fs.mkdir(photos, { recursive: true });
    for (const item of [unused, linked, recent, '1761877701579.jpg']) {
      const filename = path.join(photos, item);
      await fs.writeFile(filename, 'synthetic test fixture');
      if (item !== recent) await fs.utimes(filename, old, old);
    }
    await Profesional.updateOne({ _id: professional._id }, { fotoUrl: `/uploads/${linked}` });
    const simulation = await reconcilePhotos();
    assert.deepEqual(simulation.candidatos, [unused]);
    assert.equal(simulation.eliminados, 0);
    assert.equal((await reconcilePhotos({ apply: true })).eliminados, 1);
    assert.deepEqual(new Set(await fs.readdir(photos)), new Set([linked, recent, '1761877701579.jpg']));
  });

  delete process.env.FEATURE_FINANZAS_AVANZADAS;
  await t.test('CAM-010 autentica con cookies, respeta los cuatro roles y revoca la sesión al salir', async () => {
    for (const actor of [admin, superadmin, customer, professionalUser]) {
      const login = password => raw(actor, '/usuarios/login', 'POST', { email: actor.email, password });
      assert.equal((await login(randomUUID())).status, 401);
      const response = await login('Contraseña temporal 1');
      assert.equal(response.status, 200);
      assert.equal((await response.json()).rol, actor.rol);
      const cookie = response.headers.get('set-cookie');
      assert.ok(cookie.includes('HttpOnly'));
      const send = (route, method) => fetch('http://127.0.0.1:' + server.address().port + '/api/usuarios/' + route,
        { method, headers: { Cookie: cookie.split(';')[0] } });
      assert.equal((await (await send('me')).json()).rol, actor.rol);
      assert.equal((await send('logout','POST')).status, 200);
      assert.equal((await send('me')).status, 401);
      actor.tokenVersion = (await Usuario.findById(actor._id)).tokenVersion;
    }
  });
  await t.test('CAM-028 protege cuentas y exige la clave temporal antes de acceder', async () => {
    const path = '/usuarios/' + superadmin._id;
    for (const body of [{ activo:false }, { rol:'admin' }]) assert.equal((await request(superadmin, path, 'PUT', body)).status,409);
    assert.equal((await request(admin, '/usuarios/'+admin._id, 'PUT', {rol:'superadmin'})).status,403);
    assert.equal((await request(admin, path, 'PUT', {email:'otro@example.test'})).status,403);
    assert.equal((await request(superadmin,path+'/permanent','DELETE')).status,409);
    const role = 'cliente', password = randomUUID(), email='prueba@example.test';
    const result=await request(superadmin,'/usuarios','POST',{nombre:'Prueba',email,rol:role,password});
    assert.equal(result.status,201);
    const endpoint='/usuarios/'+result.body.id;
    const previous=await Usuario.findById(result.body.id);
    const next=randomUUID();
    assert.equal((await request(admin,endpoint+'/reset-password','PUT',{password:next})).status,403);
    const reset=await request(superadmin,endpoint+'/reset-password','PUT',{password:next});
    assert.deepEqual(reset.body,{ok:true});
    assert.equal((await request(previous,'/usuarios/me')).status,401);
    const forced=await Usuario.findById(result.body.id);
    assert.equal((await request(forced,'/portal')).status,403);
    assert.equal((await request(forced,'/usuarios/cambiar-password','PUT',{password:next})).status,400);
    assert.equal((await request(forced,'/usuarios/cambiar-password','PUT',{password})).status,200);
    assert.equal((await request(forced,'/usuarios/me')).status,401);
    assert.equal((await request(superadmin,endpoint,'DELETE')).status,200);
    assert.equal((await request(admin,'/usuarios/login','POST',{password,email})).status,401);
    assert.equal((await request(superadmin,endpoint,'PUT',{activo:true})).status,200);
    assert.equal((await request(admin,'/usuarios/login','POST',{password,email})).status,200);
    assert.equal(await Auditoria.countDocuments({entidadId:previous._id,accion:'restablecimiento_administrativo'}),1);
    const other=await Usuario.create({nombre:'Segunda',email:'segunda@example.test',rol:'superadmin',password,requiereCambioPassword:false});
    const results=await Promise.all([superadmin,other].map(actor=>request(actor,'/usuarios/'+actor._id,'PUT',{activo:false})));
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const active=await Usuario.findOne({rol:'superadmin',activo:true});
    assert.equal(await Usuario.countDocuments({rol:'superadmin',activo:true}),1);
    await request(active,path,'PUT',{activo:true});
    superadmin.tokenVersion=(await Usuario.findById(superadmin._id)).tokenVersion;
  });

  await t.test('CAM-029 código y autorización de un uso, asistencia, expiración, límites y sesión revocada', async () => {
    const mailbox = require('../utils/resetEmail').mailbox;
    const email='prueba@example.test';
    const user=await Usuario.findOne({email});
    const ask = address=>request(admin,'/usuarios/forgot-password','POST',{email:address});
    const check = code=>request(admin,'/usuarios/verificar-codigo','POST',{email,code});
    assert.deepEqual(await ask(email),await ask('ausente@example.test'));
    const code=mailbox.get(email);
    assert.ok(/^\d{6}$/.test(code));
    await ask(email);
    assert.ok(mailbox.get(email)===code);
    const wrong = code === '000000'?'111111':'000000';
    for(let i=0;i<5;i++) assert.equal((await check(wrong)).status,400);
    assert.equal((await check(code)).status,400);
    await Usuario.updateOne({email},{$set:{'recuperacion.requests':[Date.now()-35000]}});
    await ask(email);
    await Usuario.updateOne({email},{$set:{'recuperacion.expiresAt':new Date(0)}});
    assert.equal((await check(mailbox.get(email))).status,400);
    await Usuario.updateOne({email},{$set:{'recuperacion.requests':[Date.now()-70000,Date.now()-35000]}});
    await ask(email);
    const last=mailbox.get(email);
    const valid=await check(last);
    assert.equal(valid.status,200);
    assert.equal((await check(last)).status,400);
    assert.equal((await request(admin,'/usuarios/asistencia','POST',{email})).status,202);
    assert.ok((await request(superadmin,'/usuarios')).body.find(row=>row.email===email).asistenciaSolicitada);
    const body={token:valid.body.token,password:randomUUID()};
    const finish=()=>request(admin,'/usuarios/reset-password','POST',body);
    assert.deepEqual((await Promise.all([finish(),finish()])).map(r=>r.status).sort(),[200,400]);
    assert.equal((await request(user,'/usuarios/me')).status,401);
    assert.equal((await request(admin,'/usuarios/login','POST',{email,password:body.password})).status,200);
  });
  await t.test('CAM-014 y CAM-018 normaliza personas, conserva empresas y muestra servicios directos sin observaciones privadas', async () => {
    const make = fields=>request(admin,'/clientes','POST',{...profile,dni:'00.102.003',nombreApellido:"  ÁNGELA   DE LA O'NEILL-PÉREZ ",...fields});
    for(const fechaNacimiento of ['2025-02-29','1900-03-01','2099-01-01']) assert.equal((await make({fechaNacimiento})).status,400);
    assert.equal((await make({email:'correo@invalido'})).status,400);
    const row=await make({fechaNacimiento:'2000-02-29',email:' PROFILE@example.test '});
    assert.equal(row.status,201);
    assert.equal(row.body.dni,'00102003');
    assert.equal(row.body.nombreApellido,"Ángela de la O'Neill-Pérez");
    assert.equal(row.body.email,profile.email);
    assert.equal((await make({dni:'00102003'})).status,409);
    const org=await make({tipoPersona:'juridica',tipoIdentificacion:'CUIT',dni:'30-00000000-1',nombreApellido:'ONG TEST SA',fechaNacimiento:undefined});
    assert.equal(org.body.nombreApellido,'ONG TEST SA');
    assert.equal(org.body.fechaNacimiento,undefined);
    const update='/clientes/'+row.body._id;
    assert.equal((await request(admin,update,'PUT',{nombreApellido:'Ana'})).status,200);
    for (const activo of [false,true]) assert.equal((await request(admin,update+'/estado','PATCH',{activo})).status,200);
    assert.equal((await request(superadmin,update+'/permanent','DELETE')).status,200);
    const type=await TipoServicio.create({nombre:'Directo'});
    const service=await Servicio.create({cliente:client._id,profesional:professional._id,tipoServicio:type._id,fechaInicio:new Date(),horaInicio:'09:00',horaFin:'12:00',diasSemana:[3],observacionesInternas:'Privado'});
    for(const actor of [customer,professionalUser]) {
      const portal=await request(actor,'/portal');
      const entry=portal.body.servicios.find(s=>s._id===String(service._id));
      assert.ok(entry);
      assert.equal(entry.observacionesInternas,undefined);
    }
  });
  await t.test('CAM-015/016/017 límites inclusivos, alta histórica y reanudación concurrente',async()=>{
    const { finalizeExpired }=require('../services/cicloServicios');
    const { occurrences }=require('../utils/agenda');
    const today=require('../utils/finanzas').localDate();
    const type=await TipoServicio.create({nombre:'Histórico'});
    const base={cliente:client._id,profesional:professional._id,tipoServicio:type._id,importe:'100.05',fechaInicio:'2020-01-01',fechaFin:'2020-01-02',diasSemana:[3,4],horaInicio:'08:00',horaFin:'09:00'};
    const create=fields=>request(admin,'/servicios','POST',{...base,...fields});
    for(const fields of [{fechaFin:'2019-12-31'},{horaFin:'06:00'},{diasSemana:[]},{fechaInicio:'2020-02-31'},{importe:'-1'},{cliente:randomUUID()}]) {
      assert.equal((await create({...fields,confirmarHistorico:true})).status,400);
    }
    assert.equal((await create({})).status,409);
    const historic=await create({confirmarHistorico:true});
    assert.equal(historic.status,201);
    assert.equal(historic.body.estado,'finalizado');
    const live=await create({fechaFin:today});
    assert.equal(live.body.estado,'activo');
    const open=await create({fechaFin:null,fechaInicio:today});
    assert.equal(open.body.estado,'activo');
    const next=await create({fechaInicio:'2099-01-01',fechaFin:null});
    assert.equal(next.body.estado,'activo');
    const [one,two,three]=await Servicio.create(['activo','pausado','cancelado'].map(estado=>({...base,estado})));
    await Promise.all([finalizeExpired(),finalizeExpired()]);
    await finalizeExpired();
    assert.equal(await Auditoria.countDocuments({entidadId:{$in:[one._id,two._id,three._id]},accion:'finalizacion_automatica'}),2);
    assert.equal((await Servicio.findById(three)).estado,'cancelado');
    assert.equal((await Cobertura.findOne({servicio:historic.body._id})).totalServicio,100.05);
    const oldDay='2020-01-01';
    const oldRange='?start='+oldDay+'&end='+oldDay;
    const period=(await request(admin,'/agenda/periodo'+oldRange)).body;
    const day=(await request(admin,'/agenda/dia?fecha='+oldDay)).body;
    const events=(await request(admin,'/servicios/agenda'+oldRange)).body;
    const summary=(await request(admin,'/agenda/resumen'+oldRange)).body;
    const expected=period.dias[oldDay].sort();
    assert.ok(expected.includes(historic.body._id));
    assert.deepEqual(day.map(s=>s._id).sort(),expected);
    assert.deepEqual(events.map(event=>event.extendedProps.servicioId).sort(),expected);
    assert.equal(summary[oldDay].reduce((n,t)=>n+t.cantidad,0),expected.length);
    for(const endpoint of ['/agenda/dia?fecha=2020-02-31','/agenda/resumen?start=2020-01-01&end=2040-12-31','/servicios/agenda?start=x&end=y']) {
      assert.equal((await request(admin,endpoint)).status,400);
    }
    const range={start:'2020-01-01',end:'2020-01-04'};
    assert.deepEqual(occurrences({...base,estado:'activo'},range,'2020-01-02'),['2020-01-01','2020-01-02']);
    for(const estado of ['finalizado','cancelado','pausado']) {
      assert.deepEqual(occurrences({...base,fechaFin:null,estado},range,'2020-01-02'),['2020-01-01']);
    }
  });
  await t.test('CAM-022 a 026 caja compartida, pagos, cierre concurrente, reimpresión y reversión posterior',async()=>{
    const {Caja}=mongoose.models;
    const current=async()=> (await request(admin,'/finanzas/caja')).body;
    const close=box=>request(admin,'/finanzas/cajas/'+box._id+'/cerrar','POST',{cantidad:box.resumen.cantidad,confirmar:true,observaciones:'Ejemplo sintético'});
    const start=await current();
    assert.equal((await close(start)).status,200);
    const first=await current();
    assert.equal(first.resumen.cantidad,0);
    for(const path of ['/movimientos','/cuentas','/obligaciones','/movimientos/'+admin._id+'/comprobante']) {
      assert.equal((await request(admin,'/finanzas'+path,'POST',{})).status,403);
    }
    const type=await TipoServicio.create({nombre:'Caja integral'});
    const create=()=>request(admin,'/servicios','POST',{cliente:client._id,profesional:professional._id,tipoServicio:type._id,importe:500000,fechaInicio:'2020-01-01',fechaFin:'2020-01-02',confirmarHistorico:true,horaInicio:'10:00',horaFin:'12:00',diasSemana:[3]});
    const service=(await create()).body;
    const path='/coberturas/'+service._id+'/pagos';
    const pending='/finanzas/pagos?servicio='+service._id;
    const due=async()=> (await request(admin,pending)).body.items;
    assert.equal((await due())[0].saldo,50000000);
    const pay=body=>request(admin,path,'POST',body);
    const transfer={operacion:randomUUID(),monto:200000,medio:'Transferencia'};
    for(const monto of [0,-1,0.005]) assert.equal((await pay({...transfer,monto})).status,400);
    assert.equal((await pay({...transfer,medio:'inválido'})).status,400);
    assert.equal((await request(customer,path,'POST',transfer)).status,403);
    const repeats=await Promise.all([pay(transfer),pay(transfer)]);
    assert.deepEqual(repeats.map(r=>r.status),[200,200]);
    assert.equal((await due())[0].saldo,30000000);
    assert.equal((await pay({...transfer,operacion:randomUUID(),monto:300001})).status,409);
    const cash={operacion:randomUUID(),monto:300000,medio:'Efectivo'};
    assert.equal((await pay(cash)).status,200);
    assert.deepEqual(await due(),[]);
    const registered = (await request(admin,pending+'&vista=registrados')).body;
    assert.equal(registered.items.length,2);
    assert.ok(registered.options.servicio.some(([id])=>id===String(service._id)));
    assert.deepEqual((await request(admin,pending+'&vista=registrados&medio=Transferencia')).body.items.map(p=>p.operacion),[transfer.operacion]);
    for(const ext of ['pdf','xlsx']) assert.equal((await raw(admin,'/finanzas/pagos/'+ext+'?vista=registrados')).status,200);
    const coverage=await Cobertura.findOne({servicio:service._id});
    assert.equal(coverage.totalPagado,500000);
    assert.equal(coverage.pagos.length,2);
    const body={operacion:randomUUID(),monto:85000,medio:'Efectivo',concepto:'Egreso de prueba'};
    const spend=()=>request(admin,'/finanzas/gastos','POST',body);
    const expenses=await Promise.all([spend(),spend()]);
    assert.deepEqual(expenses.map(r=>r.status),[201,201]);
    const box=await current();
    const r=box.resumen;
    assert.deepEqual([r.cantidad,r.ingresos,r.egresos,r.neto],[3,50000000,8500000,41500000]);
    assert.deepEqual(r.medios.map(m=>m.neto),[21500000,20000000,0]);
    assert.equal(box.movimientos.filter(m=>m.sentido==='ingreso').length,2);
    const closed=await Promise.all([close(box),close(box)]);
    assert.deepEqual(closed.map(r=>r.status).sort(),[200,409]);
    const history='/finanzas/cajas/'+box._id;
    const copy=(await request(admin,history)).body;
    assert.equal(copy.movimientos.length,3);
    const print=async()=>Buffer.from(await (await raw(admin,history+'/pdf')).arrayBuffer());
    const receipt=await print();
    assert.equal((await PDFDocument.load(receipt)).getPageCount(),1);
    if (process.env.CUIDARTE_TEST_PDF_DIR) await fs.writeFile(require('node:path').join(process.env.CUIDARTE_TEST_PDF_DIR,'cierre-sintetico.pdf'),receipt);
    assert.equal((await raw(admin,history+'/xlsx')).status,200);
    assert.equal((await raw(customer,history+'/pdf')).status,403);
    const reopened=await current();
    assert.deepEqual([reopened.resumen.ingresos,reopened.resumen.egresos,reopened.resumen.neto],[0,0,0]);
    assert.equal(await Caja.countDocuments({abierta:true}),1);
    assert.equal((await pay(cash)).status,200);
    assert.equal((await current()).resumen.cantidad,0);
    assert.equal((await request(admin,'/coberturas/'+coverage._id+'/pagos/'+coverage.pagos[0]._id,'DELETE',{operacion:randomUUID()})).status,200);
    assert.equal((await current()).resumen.neto,-20000000);
    assert.deepEqual((await request(admin,history)).body,copy);
    assert.ok((await print()).equals(receipt));
    const open=await current();
    const last={...transfer,operacion:randomUUID()};
    const [payment,closure]=await Promise.all([pay(last),close(open)]);
    assert.equal(payment.status,200);
    assert.ok([200,409].includes(closure.status));
    assert.equal(await Movimiento.countDocuments({operacion:last.operacion,caja:{$exists:true}}),1);
    assert.equal(await Caja.countDocuments({abierta:true}),1);
    const oldMovement=await Movimiento.findOne({origen:'obligacion',caja:{$exists:false}});
    assert.ok(oldMovement);
    const reverseExpense=(id,operation)=>request(admin,'/finanzas/movimientos/'+id+'/revertir','POST',{
      motivo:'Verificación de egreso sintético',operacion:operation
    });
    assert.equal((await reverseExpense(oldMovement._id,randomUUID())).status,403);
    const expenseId=expenses[0].body._id;
    const operation=randomUUID();
    assert.equal((await reverseExpense(expenseId,operation)).status,200);
    assert.equal((await reverseExpense(expenseId,operation)).status,200);
    assert.equal((await reverseExpense(expenseId,randomUUID())).status,409);
    const counter=await Movimiento.findOne({contrapartida:expenseId});
    assert.equal(String(counter.caja),(await current())._id);
    assert.equal(counter.montoCentavos,8500000);
    assert.equal(counter.sentido,'ingreso');
    assert.ok((await print()).equals(receipt));
    const cancelled=(await create()).body;
    assert.equal((await request(admin,'/servicios/'+cancelled._id,'DELETE',{decision:'mantener',motivoCancelacion:'Cambio de agenda',confirmar:true,operacion:randomUUID(),saldoEsperado:50000000})).status,200);
    assert.equal((await request(admin,'/finanzas/pagos?servicio='+cancelled._id)).body.items[0].estado,'cancelado');
  });
  await t.test('CAM-031 a 034 informes directos y por servicio, autoría, permisos, rectificación y anulación', async()=>{
    const service=await Servicio.findOne({observacionesInternas:'Privado'});
    const content={titulo:'Seguimiento de prestación',periodo:'Noviembre',bloques:[{tipo:'subtitulo',texto:'Evaluación'},{tipo:'lista',items:['Primera observación','Otra observación']},
      ...Array.from({length:6},()=>({tipo:'parrafo',texto:'Contenido sintético de prueba. '.repeat(100)}))]};
    const create=(actor,body)=>request(actor,'/informes','POST',{...content,...body});
    assert.equal((await create(customer,{cliente:client._id})).status,403);
    assert.equal((await create(professionalUser,{cliente:client._id})).status,404);
    assert.equal((await create(admin,{servicio:service._id,cliente:new mongoose.Types.ObjectId()})).status,400);
    const direct=await create(admin,{cliente:client._id});
    assert.equal(direct.status,201);
    const draft='/informes/'+direct.body._id;
    assert.equal((await request(customer,draft)).status,404);
    assert.equal((await request(admin,draft+'/borrador','DELETE')).status,200);
    assert.equal((await request(admin,draft)).status,404);
    const report=await create(admin,{servicio:service._id});
    assert.equal(report.status,201);
    const url='/informes/'+report.body._id;
    assert.equal(report.body.contenido.autor,String(admin._id));
    assert.equal(report.body.profesional,String(professional._id));
    assert.equal(report.body.cliente,String(client._id));
    assert.equal((await request(professionalUser,url)).status,404);
    assert.equal((await request(admin,url+'/publicar','POST')).status,200);
    assert.equal((await request(professionalUser,url,'PUT',content)).status,404);
    const unauthorized=await Usuario.create({nombre:'Perfil ajeno',email:'ajeno@example.test',password:randomUUID(),rol:'cliente',requiereCambioPassword:false});
    assert.equal((await request(unauthorized,url)).status,404);
    assert.equal((await raw(unauthorized,url+'/documento')).status,404);
    const pdf=await raw(customer,url+'/documento');
    assert.equal(pdf.status,200);
    const bytes=Buffer.from(await pdf.arrayBuffer());
    assert.ok((await PDFDocument.load(bytes)).getPageCount()>1);
    if(process.env.CUIDARTE_TEST_PDF_DIR) await fs.writeFile(path.join(process.env.CUIDARTE_TEST_PDF_DIR,'informe-sintetico.pdf'),bytes);
    const updated=await request(admin,url,'PUT',{...content,titulo:'Corrección',motivoRectificacion:'Revisión sintética'});
    assert.equal(updated.status,200);
    assert.equal((await request(customer,url)).body.contenido.titulo,content.titulo);
    const published=await request(admin,url+'/publicar','POST');
    assert.equal(published.body.versiones.length,2);
    const oldPdf=url+'/documento?version='+published.body.versiones[0]._id;
    assert.equal((await raw(customer,oldPdf)).status,404);
    assert.ok(bytes.equals(Buffer.from(await (await raw(admin,oldPdf)).arrayBuffer())));
    assert.equal((await request(admin,url+'/archivar','POST',{})).status,400);
    assert.equal((await request(admin,url+'/archivar','POST',{motivo:'Prueba'})).status,200);
    assert.equal((await request(customer,url)).status,404);
    assert.equal((await raw(customer,url+'/documento')).status,404);
    assert.equal((await request(superadmin,url)).body.versiones.length,2);
    assert.equal((await request(admin,url+'/borrador','DELETE')).status,404);
    assert.equal((await create(professionalUser,{servicio:service._id})).status,201);
  });
  await t.test('CAM-016 y 024 reinicio real de API conserva la caja y finaliza vencidos una sola vez', async () => {
    const { Caja } = mongoose.models;
    const box = await Caja.findOne({abierta:true}).lean();
    const count = await Movimiento.countDocuments({caja:box._id});
    const draft = await Servicio.create({
      cliente:client._id, profesional:professional._id, tipoServicio:(await TipoServicio.findOne())._id,
      estado:'pausado', fechaInicio:'2022-01-01', fechaFin:'2022-01-01', diasSemana:[6], horaInicio:'10:00', horaFin:'13:00'
    });
    for (let i=0;i<2;i++) {
      const binding=net.createServer().listen(0,'127.0.0.1');
      await once(binding,'listening');
      const apiPort=String(binding.address().port);
      await new Promise(resolve=>binding.close(resolve));
      const api=spawn(process.execPath,[path.resolve(__dirname,'../index.js')],{
        env:{...process.env, APP_ENV:'test', NODE_ENV:'test', MONGO_URI:uri, DB_NAME:database, PORT:apiPort,
          FRONTEND_ORIGINS:'http://localhost:31845'},
        windowsHide:true,stdio:['ignore','pipe','ignore']
      });
      try {
        await new Promise((resolve,reject)=>{
          const timeout=setTimeout(()=>reject(Error('Tiempo agotado al iniciar la API temporal')),15000);
          api.stdout.on('data',chunk=>{if(chunk.toString().includes('puerto '+apiPort)){clearTimeout(timeout);resolve();}});
          api.once('exit',()=>{clearTimeout(timeout);reject(Error('La API temporal se detuvo'));});
        });
        const url='http://127.0.0.1:'+apiPort+'/api/finanzas/caja';
        const token=jwt.sign({id:admin._id,tokenVersion:admin.tokenVersion},process.env.JWT_SECRET);
        const response=await fetch(url,{headers:{Cookie:'token='+token,Origin:'http://localhost:31845'}});
        assert.equal(response.headers.get('access-control-allow-origin'),'http://localhost:31845');
        assert.equal(response.headers.get('access-control-allow-credentials'),'true');
        assert.equal(response.status,200);
        const result=await response.json();
        assert.equal(result._id,String(box._id));
        assert.equal(result.movimientos.length,count);
        assert.equal(await Caja.countDocuments({abierta:true}),1);
        assert.equal((await Servicio.findById(draft._id)).estado,'finalizado');
        assert.equal(await Auditoria.countDocuments({entidadId:draft._id,accion:'finalizacion_automatica'}),1);
      } finally {
        if (api.pid && api.exitCode===null) {
          const exited=once(api,'exit');
          api.kill();
          await exited;
        }
      }
    }
  });

  if (process.env.CUIDARTE_BROWSER_QA === '1') {
    await t.test('CAM-011 a 044 · interfaz, permisos, finanzas y portada en siete anchos', async () => {
      const type = await TipoServicio.create({ nombre: 'Enfermería domiciliaria', color: '#007f77' });
      const services = await Promise.all(['09:00','09:30'].map(horaInicio => Servicio.create({
        cliente: client._id, profesional: professional._id, tipoServicio: type._id, estado: 'activo',
        importe: 175000, fechaInicio: new Date('2024-01-01'), horaInicio, horaFin:'11:00', diasSemana:[0,1,2,3,4,5,6]
      })));
      await Cobertura.create({servicio:services[0]._id, totalServicio: 175000, totalPagado:0, estado:'impago'});
      const extra=await TipoServicio.create({nombre:'Prueba de cancelación'});
      const samples=await Servicio.create(['10:00','10:30'].map(horaInicio=>({
        cliente:client._id,profesional:professional._id,tipoServicio:extra._id,estado:'activo',importe:500000,
        fechaInicio:new Date('2090-01-01'),horaInicio,horaFin:'12:00',diasSemana:[1,2,3,4,5]
      })));
      await Cobertura.create(samples.map(s=>({servicio:s._id,totalServicio:500000})));
      await require('../test-support/browser.cjs')(server, services.map(s => String(s._id)),samples.map(s=>String(s._id)));
      // Logout in Chrome invalidates every previous session of that account.
      for(const actor of [admin,superadmin,customer,professionalUser]){
        actor.tokenVersion=(await Usuario.findById(actor._id)).tokenVersion;
      }
    });
  }
  await t.test('CAM-035 a 037 · anulación, cancelación atómica y conciliación de caja',async suite=>{
    const tipo=await TipoServicio.create({nombre:'Asistencia para conciliación'});
    const create=async()=>{
      const result=await request(admin,'/servicios','POST',{cliente:client._id,profesional:professional._id,tipoServicio:tipo._id,
        importe:500000,fechaInicio:'2025-01-01',horaInicio:'10:00',horaFin:'12:00',diasSemana:[3]});
      assert.equal(result.status,201);
      const service=result.body._id;
      const coverage=await Cobertura.findOne({servicio:service}).lean();
      assert.equal(coverage.anulacion,undefined);
      const url='/coberturas/'+coverage._id;
      return {service,url,coverage,read:()=>Cobertura.findById(coverage._id).lean(),
        rows:async(vista='pendientes')=>(await request(admin,'/finanzas/pagos?vista='+vista+'&servicio='+service)).body.items,
        pay:monto=>request(admin,'/coberturas/'+service+'/pagos','POST',{operacion:randomUUID(),medio:'Transferencia',monto}),
        cancel:body=>request(admin,'/servicios/'+service,'DELETE',body),
        edit:body=>request(admin,'/servicios/'+service,'PUT',body),
        waive:(body,user=admin)=>request(user,url+'/anular-saldo','POST',body)};
    };
    const operation=(saldoEsperado=50000000)=>({operacion:randomUUID(),saldoEsperado,confirmar:true,
      motivoAnulacion:'Carga duplicada',motivoCancelacion:'Alta equivocada',decision:'anular'});
    const current=async()=> (await request(admin,'/finanzas/caja')).body;
    const dashboard=async()=> (await request(admin,'/resumen')).body.coberturasPorCobrar;
    const close=box=>request(admin,'/finanzas/cajas/'+box._id+'/cerrar','POST',{cantidad:box.resumen.cantidad,confirmar:true});
    assert.equal((await close(await current())).status,200);
    const a=await create();
    const before=await dashboard();
    const empty=await current();
    assert.equal((await a.rows())[0].saldo,50000000);
    assert.equal((await a.edit({estado:'cancelado'})).status,409);
    assert.equal((await a.cancel({...operation(),decision:''})).status,400);
    assert.equal((await a.cancel({...operation(),decision:'mantener'})).status,200);
    assert.equal((await a.rows())[0].estado,'cancelado');
    for (const user of [customer,professionalUser]) assert.equal((await a.waive(operation(),user)).status,403);
    for (const patch of [{motivoAnulacion:'  '},{confirmar:false},{monto:-1},{monto:999999}]) {
      assert.equal((await a.waive({...operation(),...patch})).status,400);
    }
    const op=operation();
    assert.deepEqual((await Promise.all([a.waive(op),a.waive(op)])).map(r=>r.status),[200,200]);
    assert.equal((await a.waive(operation())).status,409);
    assert.equal((await a.waive({...op,motivoAnulacion:'Otro'})).status,409);
    assert.equal(await dashboard(),before-1);
    assert.deepEqual(await a.rows(),[]);
    assert.deepEqual(await a.rows('registrados'),[]);
    const [history]=await a.rows('anulaciones');
    assert.deepEqual([history.total,history.abonado,history.anulado,history.resultado,history.saldo],[50000000,0,50000000,'anulado',0]);
    assert.equal(history.motivo,op.motivoAnulacion);
    assert.equal(await Auditoria.countDocuments({operacion:op.operacion}),1);
    assert.deepEqual((await current()).resumen,empty.resumen);
    const b=await create();
    assert.equal(await dashboard(),before);
    assert.equal((await b.pay(200000)).status,200);
    assert.equal((await b.rows())[0].saldo,30000000);
    assert.equal((await b.pay(300000)).status,200);
    assert.equal((await b.waive(operation(0))).status,409);
    assert.equal((await b.read()).estado,'pago');
    assert.deepEqual(await b.rows(),[]);
    assert.equal((await b.rows('registrados')).length,2);
    const paid=await current();
    assert.deepEqual([paid.resumen.cantidad,paid.resumen.ingresos,paid.resumen.egresos,paid.resumen.neto],[2,50000000,0,50000000]);
    assert.equal((await close(paid)).status,200);
    const print=async()=>Buffer.from(await (await raw(admin,'/finanzas/cajas/'+paid._id+'/pdf')).arrayBuffer());
    const receipt=await print();
    assert.equal((await PDFDocument.load(receipt)).getPageCount(),1);
    if(process.env.CUIDARTE_TEST_PDF_DIR) await fs.writeFile(require('node:path').join(process.env.CUIDARTE_TEST_PDF_DIR,'cierre-cam035.pdf'),receipt);
    assert.equal((await b.cancel({...operation(0),decision:undefined})).status,200);
    assert.equal((await b.read()).pagos.length,2);
    const c=await create();
    const combined=operation();
    assert.equal((await c.cancel(combined)).status,200);
    assert.equal((await c.cancel(combined)).status,200);
    assert.equal(await Auditoria.countDocuments({operacion:combined.operacion}),2);
    const audit=await Auditoria.findOne({operacion:combined.operacion,accion:'anulacion_saldo'});
    assert.deepEqual([audit.anterior,audit.posterior,audit.saldoAnterior,audit.anuladoCentavos,audit.saldoPosterior],['impago','anulado',50000000,50000000,0]);
    assert.equal((await Servicio.findById(c.service)).estado,'cancelado');
    assert.equal((await c.edit({estado:'activo'})).status,409);
    assert.equal((await current()).resumen.cantidad,0);
    const d=await create();
    await d.pay(200000);
    const old=await d.read();
    const partial=await current();
    assert.equal((await d.waive(operation())).status,409);
    assert.equal((await d.waive(operation(30000000),superadmin)).status,200);
    const updated=await d.read();
    assert.deepEqual(updated.pagos,old.pagos);
    assert.deepEqual([updated.estado,updated.anulacion.centavos,updated.totalPagado,updated.totalServicio],['cerrado_anulacion',30000000,200000,500000]);
    assert.equal((await d.edit({importe:510000})).status,409);
    assert.equal((await d.pay(1)).status,409);
    assert.equal((await request(admin,d.url+'/pagos/'+old.pagos[0]._id,'DELETE',{operacion:randomUUID()})).status,409);
    assert.deepEqual((await current()).resumen,partial.resumen);
    assert.ok((await print()).equals(receipt));
    for (const ext of ['pdf','xlsx']) {
      const file=await raw(admin,'/finanzas/pagos/'+ext+'?vista=anulaciones');
      assert.equal(file.status,200);
      const bytes=Buffer.from(await file.arrayBuffer());
      assert.equal(bytes.subarray(0,2).toString(),ext==='pdf'?'%P':'PK');
      if(process.env.CUIDARTE_TEST_PDF_DIR) await fs.writeFile(require('node:path').join(process.env.CUIDARTE_TEST_PDF_DIR,'anulaciones.'+ext),bytes);
    }
    for(const change of [r=>r.pay(1),r=>r.edit({importe:520000})]) {
      const row=await create();
      const race=await Promise.all([change(row),row.waive(operation())]);
      assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
    }
    await suite.test('revierte servicio y cobertura si falla la segunda auditoría',async sub=>{
      const e=await create();
      const original=Auditoria.create;
      const body=operation();
      sub.mock.method(Auditoria,'create',function(rows,options){
        if(rows[0]?.accion==='anulacion_saldo') throw new (require('../utils/operaciones').OperationError)(503,'Fallo simulado');
        return original.call(this,rows,options);
      });
      assert.equal((await e.cancel(body)).status,503);
      assert.equal(await Auditoria.countDocuments({operacion:body.operacion}),0);
      assert.equal((await e.read()).anulacion,undefined);
      assert.equal((await Servicio.findById(e.service)).estado,'activo');
    });
  });
  await t.test('CAM-040 · solo perfiles autorizados, activos y sin campos privados',async()=>{
    const url='http://127.0.0.1:'+server.address().port+'/api/profesionales/publicos';
    const read=async()=> (await fetch(url)).json();
    assert.deepEqual(await read(),[]);
    const person=await Profesional.create({...profile,nombreApellido:'ROL DE PRUEBA',profesion:'Prueba',
      dni:'9900990099',cbuCvu:'0000',publicarPerfil:true,fotoUrl:'https://example.test/uploads/retrato.png?privado=1'});
    assert.deepEqual(await read(),[{nombreApellido:person.nombreApellido,profesion:'Prueba',fotoUrl:'/uploads/retrato.png'}]);
    await Profesional.updateOne({_id:person._id},{fotoUrl:'https://example.test/otro.png'});
    assert.equal((await read())[0].fotoNoDisponible,true);
    await Profesional.updateOne({_id:person._id},{activo:false});
    assert.deepEqual(await read(),[]);
  });
  await t.test('CAM-048 · publicación individual, privacidad y auditoría',publication);
  await t.test('CAM-038 · dry-run detecta índices incompatibles, duplicados y filtros parciales sin escribir',async()=>{
    const {inspectIndexes}=require('../scripts/preflight-local');
    const {audit}=require('../utils/auditoriaLocal');
    const db=mongoose.connection.db;
    const clean=await inspectIndexes(db,mongoose.models);
    assert.deepEqual(clean.duplicados,[]);
    assert.deepEqual(clean.conflictos,[]);
    const example=db.collection('preflight_prueba');
    await example.insertMany([{estado:'a'},{estado:'a'},{estado:'b',codigo:'x'},{estado:'c',codigo:'x'}]);
    await example.createIndex({estado:1});
    const models=[{collection:{name:example.collectionName},schema:{indexes:()=>[
      [{estado:1},{unique:true}],[{codigo:1},{unique:true,partialFilterExpression:{estado:'b'}}]
    ]}}];
    const outcome=await inspectIndexes(db,models);
    assert.deepEqual(outcome.conflictos,['preflight_prueba.estado']);
    assert.deepEqual(outcome.faltantes,['preflight_prueba.codigo']);
    assert.deepEqual(outcome.duplicados,[{indice:'preflight_prueba.estado',grupos:1}]);
    assert.deepEqual(await inspectIndexes(db,models),outcome);
    assert.equal((await example.indexes()).length,2);
    assert.equal(await example.countDocuments(),4);
    const report=await audit(db,{uploads:process.env.UPLOADS_DIR,privados:process.env.PRIVATE_FILES_DIR});
    assert.equal(report.issues['informes.paciente: requerido ausente'],undefined);
    assert.equal(report.issues['auditorias.actor: referencia ausente'],undefined);
  });
});
