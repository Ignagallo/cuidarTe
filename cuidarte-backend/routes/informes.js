const express = require('express');
const mongoose = require('mongoose');
const Informe = require('../models/Informe');
const ArchivoPrivado = require('../models/ArchivoPrivado');
const { scopeFor, editable, identify, unavailable, localDate } = require('../services/accesoInformes');
const auth = require('../middleware/auth');
const { isAdmin } = require('../utils/accesoPaciente');
const { OperationError, transact, recordAudit, operationFailure } = require('../utils/operaciones');
const { administrativeKey } = require('../utils/eliminacionAdministrativa');
const { pdfUpload, stagePDF, discardPDF, downloadPDF } = require('../utils/archivosPrivados');
const { validateBlocks, buildPDF, normalize } = require('../utils/documentos');

const router = express.Router();
router.use(auth, (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });

function route(action) {
  return async (req, res) => { try { await action(req, res); } catch (error) { operationFailure(res, error); } };
}

function content(body, actor) {
  const titulo = normalize(body?.titulo, 160);
  if (!titulo) throw new OperationError(400, 'Ingresá el título del informe.');
  return { titulo, emision:localDate(body.emision || undefined), autorNombre:actor.nombre, periodo: normalize(body.periodo, 60), autor: actor._id, bloques: validateBlocks(body.bloques),
    motivoRectificacion: normalize(body.motivoRectificacion, 300) || undefined };
}

async function retrieve(req, session, write = false) {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new OperationError(404, 'Informe no disponible');
  const report = await Informe.findOne({$and:[{_id:req.params.id},await scopeFor(req.user,session)]}).session(session);
  if (!report || write && !editable(req.user,report)) throw unavailable();
  return report;
}

function visible(report, user) {
  const canWrite=editable(user,report);
  const history=canWrite || isAdmin(user);
  const content=canWrite && report.borrador ? report.borrador : report.versiones.at(-1);
  return { _id:report._id, cliente:report.cliente, paciente:report.paciente, profesional:report.profesional,
    servicio:report.servicio, identificacion:report.identificacion, estado:report.estado, editable:canWrite,
    contenido:content, actualizado:report.updatedAt, version:report.versiones.length, borrador:canWrite && !!report.borrador,
    anulacion:history ? report.anulacion:undefined,
    versiones:history ? report.versiones.map(({_id,publicadoEn,titulo,autorNombre,motivoRectificacion})=>({_id,publicadoEn,titulo,autorNombre,motivoRectificacion})):undefined };
}

router.get('/', route(async (req, res) => {
  const filter = {};
  if (req.query.borradores === 'true') {
    if (!isAdmin(req.user)) throw new OperationError(403, 'No autorizado.');
    const offset = Number(req.query.offset || 0);
    if (!Number.isSafeInteger(offset) || offset < 0) throw new OperationError(400, 'Paginación inválida.');
    const drafts = await Informe.find({ estado: { $nin:['archivado','anulado'] }, borrador: { $exists: true, $ne: null } })
      .select('paciente borrador.titulo updatedAt').populate('paciente', 'nombreApellido')
      .sort({ updatedAt: -1, _id: -1 }).skip(offset).limit(100).lean();
    return res.json(drafts.map((report) => ({ _id: report._id, paciente: report.paciente, titulo: report.borrador?.titulo, updatedAt: report.updatedAt })));
  }
  if (req.query.paciente !== undefined) {
    if (!mongoose.isObjectIdOrHexString(req.query.paciente)) throw new OperationError(400, 'Paciente inválido');
    filter.paciente = req.query.paciente;
  }
  for (const key of ['cliente','servicio','profesional']) {
    if (req.query[key]!==undefined && !mongoose.isObjectIdOrHexString(req.query[key])) throw new OperationError(400,'Filtro inválido.');
    if (req.query[key]) filter[key]=req.query[key];
  }
  const items=await Informe.find({$and:[filter,await scopeFor(req.user,null)]})
    .select('-versiones.bloques -borrador.bloques').sort({updatedAt:-1}).lean();
  res.json(items.map(report=>{
    const {contenido,versiones,...item}=visible(report,req.user);
    return {...item,titulo:contenido?.titulo,autor:contenido?.autorNombre,emision:contenido?.emision,publicadoEn:contenido?.publicadoEn};
  }));
}));

router.post('/', route(async (req,res)=>{
  if(!isAdmin(req.user) && req.user.rol!=='profesional') throw new OperationError(403,'No autorizado.');
  const result=await transact(administrativeKey,async session=>{
    const links=await identify(req.body||{},req.user,session);
    const [report]=await Informe.create([{...links,borrador:content(req.body,req.user)}],{session});
    await recordAudit(session,req.user,'informe_creado','informes',report._id);
    return report;
  });
  res.status(201).json(visible(result,req.user));
}));

router.get('/:id', route(async (req, res) => res.json(visible(await retrieve(req, null), req.user))));

router.put('/:id', route(async (req, res) => {
  const result = await transact(administrativeKey, async (session) => {
    const report = await retrieve(req, session, true);
    if (req.body?.actualizado && report.updatedAt.toISOString()!==req.body.actualizado) throw new OperationError(409,'El informe cambió. Volvé a abrirlo.');
    const next = content(req.body, req.user);
    if (report.borrador?.archivo && next.bloques.length && req.body?.quitarPDF !== true) throw new OperationError(409, 'El borrador contiene un PDF. Quitá el adjunto antes de usar el editor.');
    report.borrador = { ...next, archivo: req.body?.quitarPDF === true ? undefined : report.borrador?.archivo };
    await report.save({ session });
    await recordAudit(session, req.user, 'borrador_editado', 'informes', report._id);
    return report;
  });
  res.json(visible(result, req.user));
}));

// Authorize before parsing the upload and recheck authorization in the transaction.
router.post('/:id/archivo', async (req, res, next) => {
  try { await retrieve(req, null, true); next(); } catch (error) { operationFailure(res, error); }
}, pdfUpload, route(async (req, res) => {
  const file = await stagePDF(req.file, 'informe', req.user._id);
  try {
    const result = await transact(administrativeKey, async (session) => {
      const report = await retrieve(req, session, true);
      if (!report.borrador) throw new OperationError(409, 'Abrí un borrador de rectificación primero.');
      const [created] = await ArchivoPrivado.create([file], { session });
      report.borrador.set({ archivo: created._id, bloques: [], autor: req.user._id });
      await report.save({ session });
      await recordAudit(session, req.user, 'archivo_informe_cargado', 'informes', report._id);
      return report;
    });
    res.json(visible(result, req.user));
  } catch (error) { await discardPDF(file.clave); throw error; }
}));

router.post('/:id/publicar', route(async (req, res) => {
  const result = await transact(administrativeKey, async (session) => {
    const report = await retrieve(req, session, true);
    const draft = report.borrador;
    if (req.body?.borrador && String(draft?._id)!==req.body.borrador) throw new OperationError(409,'El borrador cambió. Revisalo antes de publicar.');
    if (!draft || (!draft.archivo && !draft.bloques.some((block) => block.texto || block.items?.length || block.filas?.length))) {
      throw new OperationError(409, 'Completá el borrador antes de publicar.');
    }
    const rectification = report.versiones.length > 0;
    if (rectification && !draft.motivoRectificacion) throw new OperationError(400, 'Ingresá el motivo de rectificación.');
    report.versiones.push({ ...draft.toObject(), publicadoEn: new Date() });
    report.estado = rectification ? 'rectificado' : 'publicado';
    report.borrador = undefined;
    await report.save({ session });
    await recordAudit(session, req.user, rectification ? 'informe_rectificado' : 'informe_publicado', 'informes', report._id);
    return report;
  });
  res.json(visible(result, req.user));
}));

router.post('/:id/archivar', route(async (req, res) => {
  if (!isAdmin(req.user)) throw new OperationError(403, 'Acceso administrativo requerido');
  const result = await transact(administrativeKey, async (session) => {
    const report = await retrieve(req, session, true);
    const motivo=normalize(req.body?.motivo,300);
    if (!report.versiones.length || !motivo) throw new OperationError(400,'La anulación de un informe publicado exige motivo.');
    report.estado='anulado';
    report.anulacion={motivo,fecha:new Date(),usuario:req.user._id,nombre:req.user.nombre};
    await report.save({ session });
    await recordAudit(session, req.user, 'informe_anulado', 'informes', report._id);
    return report;
  });
  res.json(visible(result, req.user));
}));

router.delete('/:id/borrador',route(async(req,res)=>{
  await transact(administrativeKey,async session=>{
    const report=await retrieve(req,session,true);
    if(!report.borrador || (!isAdmin(req.user) && String(report.borrador.autor)!==String(req.user._id))) throw unavailable();
    if (report.versiones.length) {report.borrador=undefined;await report.save({session});}
    else await report.deleteOne({session});
    await recordAudit(session,req.user,'borrador_eliminado','informes',report._id);
  });
  res.json({ok:true});
}));

router.get('/:id/documento', route(async (req, res) => {
  const report = await retrieve(req, null);
  const owner = isAdmin(req.user) || editable(req.user, report);
  if(!owner && (req.query.version || req.query.borrador)) throw unavailable();
  let selected = report.versiones.at(-1);
  if (owner && req.query.version) selected = report.versiones.id(req.query.version);
  else if (owner && req.query.borrador === 'true') selected = report.borrador;
  if (!selected) throw new OperationError(404, 'Documento no disponible');
  await recordAudit(undefined, req.user, 'documento_consultado', 'informes', report._id);
  if (selected.archivo) {
    const file = await ArchivoPrivado.findOne({ _id: selected.archivo, tipo: 'informe' }).select('+clave').lean();
    if (!file) throw new OperationError(404, 'Archivo no encontrado');
    return downloadPDF(res, file);
  }
  const info=report.identificacion || {};
  const number=selected.publicadoEn ? report.versiones.findIndex(v=>v._id.equals(selected._id))+1 : 'borrador';
  const details=['Informe N.º '+report._id+' · '+(selected.emision?.split('-').reverse().join('/')||'Sin fecha de emisión')];
  for (const [label,value] of [['Cliente',info.cliente],['Persona atendida',info.paciente],['Servicio',info.servicio],['Profesional responsable',info.profesional],
    ['Matrícula',info.matricula],['Autor',selected.autorNombre],['Período evaluado',selected.periodo]]) if(value) details.push(label+' · '+value);
  if(report.estado==='anulado') details.push('DOCUMENTO ANULADO');
  const pdf=await buildPDF({titulo:selected.titulo,detalles:details,fechaDocumento:selected.publicadoEn||selected.creadoEn,
    pie:'Cuidarte · Confidencial · '+report._id+' · Versión '+number,
    bloques:selected.bloques, firma:'Espacio para firma'});
  res.set('X-Content-Type-Options', 'nosniff').attachment('informe-cuidarte.pdf').type('application/pdf').send(pdf);
}));

module.exports = router;
