const express = require('express');
const mongoose = require('mongoose');
const Paciente = require('../models/Paciente');
const AccesoPaciente = require('../models/AccesoPaciente');
const Cliente = require('../models/Cliente');
const Profesional = require('../models/Profesional');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const { registerPermanent, administrativeKey } = require('../utils/eliminacionAdministrativa');
const { OperationError, transact, recordAudit, operationFailure } = require('../utils/operaciones');

const router = express.Router();
const perfiles = { Cliente, Profesional };

function patientData(body) {
  const values = {};
  for (const field of ['nombreApellido', 'dni', 'fechaNacimiento', 'activo']) {
    if (Object.hasOwn(body || {}, field)) values[field] = body[field];
  }
  if (values.dni === '') values.dni = undefined;
  return values;
}

router.get('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const { cliente, incluirInactivos } = req.query;
    const filter = incluirInactivos === 'true' ? {} : { activo: true };
    if (cliente !== undefined) {
      if (!mongoose.isObjectIdOrHexString(cliente)) throw new OperationError(400, 'Cliente inválido');
      const links = await AccesoPaciente.find({ perfil: cliente, tipo: 'Cliente', ...(incluirInactivos === 'true' ? {} : { activo: true }) }).select('paciente').lean();
      filter._id = { $in: links.map(({ paciente }) => paciente) };
    }
    const items = await Paciente.find(filter).sort({ activo: -1, nombreApellido: 1 }).limit(200).lean();
    res.set('Cache-Control', 'private, no-store');
    res.json(items);
  } catch (error) { operationFailure(res, error); }
});

router.post('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const data = patientData(req.body);
    const cliente = req.body?.cliente;
    const paciente = await transact(administrativeKey, async (session) => {
      if (cliente !== undefined && (!mongoose.isObjectIdOrHexString(cliente) || !await Cliente.exists({ _id: cliente, activo: true }).session(session))) {
        throw new OperationError(400, 'Seleccioná un cliente activo.');
      }
      const [created] = await Paciente.create([data], { session });
      await recordAudit(session, req.user, 'alta', 'pacientes', created._id);
      if (cliente) {
        await AccesoPaciente.create([{ paciente: created._id, perfil: cliente, tipo: 'Cliente' }], { session });
        await recordAudit(session, req.user, 'alta_vinculo', 'pacientes', created._id);
      }
      return created;
    });
    res.status(201).json(paciente);
  } catch (error) { operationFailure(res, error); }
});

router.patch('/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const data = patientData(req.body);
    const update = { $set: data };
    if (Object.hasOwn(data, 'dni') && data.dni === undefined) {
      delete data.dni;
      update.$unset = { dni: 1 };
    }
    const patient = await transact(administrativeKey, async (session) => {
      const item = await Paciente.findByIdAndUpdate(req.params.id, update, { returnDocument: 'after', runValidators: true, session });
      if (!item) throw new OperationError(404, 'Paciente no encontrado');
      await recordAudit(session, req.user, Object.hasOwn(data, 'activo') ? 'cambio_estado' : 'edicion', 'pacientes', item._id);
      return item;
    });
    res.json(patient);
  } catch (error) { operationFailure(res, error); }
});

router.get('/:id/accesos', auth, requireRole('admin'), async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) throw new OperationError(400, 'Paciente inválido');
    const links = await AccesoPaciente.find({ paciente: req.params.id }).populate('perfil', 'nombreApellido activo').lean();
    res.set('Cache-Control', 'private, no-store');
    res.json(links);
  } catch (error) { operationFailure(res, error); }
});

router.put('/:id/accesos', auth, requireRole('admin'), async (req, res) => {
  try {
    const { tipo, perfil, activo, accesoInformes } = req.body || {};
    if (!Object.hasOwn(perfiles, tipo) || !mongoose.isObjectIdOrHexString(perfil) || !mongoose.isObjectIdOrHexString(req.params.id) ||
        typeof activo !== 'boolean' || typeof accesoInformes !== 'boolean') {
      throw new OperationError(400, 'Indicá el perfil y los permisos explícitos.');
    }
    const link = await transact(administrativeKey, async (session) => {
      const paciente = req.params.id;
      if (!await Paciente.exists({ _id: paciente, ...(activo ? { activo: true } : {}) }).session(session)) {
        throw new OperationError(404, 'Paciente no disponible');
      }
      if (activo && !await perfiles[tipo].exists({ _id: perfil, activo: true }).session(session)) {
        throw new OperationError(404, 'Perfil no disponible');
      }
      const updated = await AccesoPaciente.findOneAndUpdate({ paciente, tipo, perfil },
        { $set: { activo, accesoInformes: activo && accesoInformes } }, { upsert: activo, returnDocument: 'after', runValidators: true, session });
      if (!updated) throw new OperationError(404, 'Vínculo no encontrado');
      await recordAudit(session, req.user, activo ? 'permiso_asignado' : 'permiso_revocado', 'pacientes', paciente);
      return updated;
    });
    res.json(link);
  } catch (error) { operationFailure(res, error); }
});

registerPermanent(router, 'pacientes');

module.exports = router;
