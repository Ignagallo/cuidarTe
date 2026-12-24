const AccesoPaciente = require('../models/AccesoPaciente');
const Paciente = require('../models/Paciente');
const Cliente = require('../models/Cliente');
const Profesional = require('../models/Profesional');

const perfiles = {
  cliente: { model: Cliente, tipo: 'Cliente', campo: 'clienteRef' },
  profesional: { model: Profesional, tipo: 'Profesional', campo: 'profesionalRef' },
};

function isAdmin(user) {
  return ['admin', 'superadmin'].includes(user.rol);
}

async function portalScope(user, session) {
  const role = perfiles[user.rol];
  const id = role && user[role.campo];
  if (!id || !await role.model.exists({ _id: id, activo: true }).session(session)) return null;
  return { tipo: role.tipo, perfil: id, activo: true };
}

async function authorizedPatient(user, patientId, { informes = false, session = null } = {}) {
  const filter = { _id: patientId };
  if (!isAdmin(user)) {
    const scope = await portalScope(user, session);
    if (!scope) return null;
    const conditions = { ...scope, paciente: patientId };
    if (informes) conditions.accesoInformes = true;
    if (!await AccesoPaciente.exists(conditions).session(session)) return null;
    filter.activo = true;
  }
  return Paciente.findOne(filter).session(session).lean();
}

module.exports = { authorizedPatient, portalScope, isAdmin };
