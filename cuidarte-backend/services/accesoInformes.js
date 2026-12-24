const mongoose=require('mongoose');
const Cliente=require('../models/Cliente');
const Profesional=require('../models/Profesional');
const Servicio=require('../models/Servicio');
const AccesoPaciente=require('../models/AccesoPaciente');
const Paciente=require('../models/Paciente');
const { OperationError }=require('../utils/operaciones');
const { portalScope, isAdmin, authorizedPatient }=require('../utils/accesoPaciente');
const {localDate}=require('../utils/finanzas');

const denied={_id:{$in:[]}};
const published=['publicado','rectificado'];
const id=value=>mongoose.isObjectIdOrHexString(value);
const equals=(first,second)=>String(first)===String(second);
const unavailable=()=>new OperationError(404,'Informe no disponible.');
const validStates={ $nin:['archivado','anulado'] };

function editable(user,report) {
  if (!report || ['archivado','anulado'].includes(report.estado)) return false;
  if (isAdmin(user)) return true;
  const active=report.borrador || report.versiones.at(-1);
  return user.rol==='profesional' && equals(user.profesionalRef,report.profesional) && equals(active?.autor,user._id);
}

async function scopeFor(user,session) {
  if(isAdmin(user)) return {};
  const scope=await portalScope(user,session);
  if (!scope) return denied;
  const patients=await AccesoPaciente.distinct('paciente',{...scope,accesoInformes:true}).session(session);
  const permitted=await Paciente.distinct('_id',{_id:{$in:patients},activo:true}).session(session);
  const linked={paciente:{$in:permitted}};
  if (user.rol==='cliente') {
    const client=await Cliente.findById(scope.perfil).select('tipoPersona').session(session).lean();
    const direct={cliente:scope.perfil,paciente:null};
    return {estado:{$in:published},$or:client?.tipoPersona==='juridica'?[linked]:[linked,direct]};
  }
  // A professional may only see their own assigned services and explicit patient grants.
  const services=await Servicio.distinct('_id',{profesional:scope.perfil}).session(session);
  return {profesional:scope.perfil,estado:validStates,$and:[
    {$or:[{servicio:{$in:services}},{servicio:null,paciente:{$in:permitted}}]},
    {$or:[linked,{paciente:null}]},
    {$or:[{estado:{$in:published}},{'borrador.autor':user._id}]}
  ]};
}

async function identify(body,user,session) {
  const {servicio,cliente,paciente,profesional}=body;
  if ([servicio,cliente,paciente,profesional].some(v=>v!=null && v!=='' && !id(v))) throw new OperationError(400,'Vínculo inválido.');
  const service=servicio && await Servicio.findById(servicio).populate('tipoServicio','nombre').session(session);
  if(servicio && (!service || !service.cliente || !service.profesional)) throw unavailable();
  if(service && ['cliente','paciente'].some(k=>body[k] && !equals(body[k],service[k]))) {
    throw new OperationError(400,'Las personas seleccionadas no coinciden con el servicio.');
  }
  const patientId=service?.paciente || paciente || undefined;
  const clientId=service?.cliente || cliente || undefined;
  const previous = service && profesional && !equals(profesional,service.profesional);
  if (previous && (!isAdmin(user) || !service.historialProfesionales.some(row=>equals(row.profesional,profesional)))) throw unavailable();
  const professionalId=previous ? profesional : service?.profesional || (isAdmin(user)?profesional:user.profesionalRef) || undefined;
  if(!patientId && !clientId) throw new OperationError(400,'Elegí un cliente o una prestación.');
  if(!isAdmin(user) && ((!service && !patientId) || !equals(user.profesionalRef,professionalId) || !await portalScope(user,session))) throw unavailable();
  const person=patientId && await authorizedPatient(user,patientId,{informes:true,session});
  const client=clientId && await Cliente.findById(clientId).session(session);
  const pro=professionalId && await Profesional.findById(professionalId).session(session);
  if(patientId&&!person?.activo || clientId&&!client?.activo || professionalId&&!pro?.activo) throw unavailable();
  if (patientId && clientId && !await AccesoPaciente.exists({perfil:clientId,paciente:patientId,tipo:'Cliente',activo:true}).session(session)) throw unavailable();
  if (client?.tipoPersona==='juridica'&&!person) throw new OperationError(409,'Identificá a la persona atendida antes de redactar el informe.');
  if (service?.historialProfesionales?.length && body.confirmarResponsable!==true) throw new OperationError(409,'Verificá el profesional responsable del período.');
  return {cliente:clientId, paciente:patientId, profesional:professionalId, servicio:service?._id,
    identificacion:{cliente:client?.nombreApellido,paciente:person?.nombreApellido,profesional:pro?.nombreApellido,
    matricula:pro?.matricula,servicio:service?.tipoServicio?.nombre}};
}
module.exports={scopeFor,editable,identify,unavailable,localDate};
