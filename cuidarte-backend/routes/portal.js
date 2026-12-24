const express = require('express');
const auth = require('../middleware/auth');
const Servicio = require('../models/Servicio');
const Paciente = require('../models/Paciente');
const AccesoPaciente = require('../models/AccesoPaciente');
const Cliente = require('../models/Cliente');
const Profesional = require('../models/Profesional');
const { portalScope } = require('../utils/accesoPaciente');

const router = express.Router();

router.get('/', auth, async (req, res) => {
  if (!['cliente', 'profesional'].includes(req.user.rol)) return res.status(403).json({ error: 'Portal reservado a clientes y profesionales' });
  res.set('Cache-Control', 'private, no-store');
  const scope = await portalScope(req.user);
  if (!scope) return res.json({ perfil: null, pacientes: [], servicios: [] });
  const profile = scope.tipo === 'Cliente' ? Cliente : Profesional;
  const perfil = await profile.findById(scope.perfil).select('nombreApellido email telefono profesion').lean();
  const links = await AccesoPaciente.find(scope).select('paciente accesoInformes').lean();
  const pacientes = await Paciente.find({ _id: { $in: links.map(({ paciente }) => paciente) }, activo: true }).select('nombreApellido').sort('nombreApellido').lean();
  const access = new Map(links.map(({ paciente, accesoInformes }) => [String(paciente), accesoInformes]));
  const servicios = await Servicio.find({ $or: [{ paciente: null }, { paciente: { $in: pacientes.map(({ _id }) => _id) } }],
    [scope.tipo === 'Cliente' ? 'cliente' : 'profesional']: scope.perfil,
  }).select('cliente paciente tipoServicio estado fechaInicio fechaFin horaInicio horaFin diasSemana historialProfesionales')
    .populate('cliente', 'nombreApellido tipoPersona').populate('tipoServicio', 'nombre').sort({ fechaInicio: -1 }).limit(150).lean();
  for (const item of servicios) {
    item.requiereConfirmarResponsable=Boolean(item.historialProfesionales?.length);
    delete item.historialProfesionales;
  }
  res.json({ perfil, pacientes: pacientes.map((item) => ({ ...item, accesoInformes: access.get(String(item._id)) })), servicios });
});

module.exports = router;
