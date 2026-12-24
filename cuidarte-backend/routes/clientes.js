// routes/clientes.js
const express = require('express');
const router = express.Router();
const Cliente = require('../models/Cliente');
const requireRole = require('../middleware/requireRole');
const { registerPermanent, administrativeKey } = require('../utils/eliminacionAdministrativa');
const { profileData } = require('../utils/personas');
const { operationFailure, updateEntityState } = require('../utils/operaciones');
const auth = require('../middleware/auth');

const editableFields = ['conservarNombre', 'tipoIdentificacion', 'tipoPersona', 'nombreApellido', 'email', 'direccion', 'dni', 'fechaNacimiento', 'telefono'];

function editableData(body = {}) {
  const data = Object.fromEntries(editableFields.filter((key) => Object.hasOwn(body, key)).map((key) => [key, body[key]]));
  if (body.datosFiscales && typeof body.datosFiscales === 'object') {
    const fiscal = body.datosFiscales;
    data.datosFiscales = Object.fromEntries(['tipoDocumento', 'identificacion', 'razonSocial', 'condicionIVA', 'domicilio']
      .filter((key) => typeof fiscal[key] === 'string' && fiscal[key].trim()).map((key) => [key, fiscal[key].trim()]));
  }
  return data;
}

// LISTAR para administración; por defecto solo devuelve perfiles activos.
router.get('/', auth, requireRole('admin'), async (req, res) => {
  const filtro = req.query.includeInactive === 'true' ? {} : { activo: true };
  const items = await Cliente.find(filtro)
    .sort({ activo: -1, createdAt: -1 });
  res.json(items);
});

// OBTENER UNO
router.get('/:id', auth, requireRole('admin'), async (req, res) => {
  const item = await Cliente.findById(req.params.id);
  if (!item)
    return res.status(404).json({ error: 'Cliente no encontrado' });
  res.json(item);
});

// CREAR
router.post('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const nuevo = await Cliente.create(await profileData(Cliente, editableData(req.body), req.body));
    res.status(201).json(nuevo);
  } catch (e) 
  {
    if (e.code === 11000 && e.keyPattern?.dni) {
      return res.status(409).json({ error: 'Ya existe un cliente con ese DNI' });
    }
    operationFailure(res, e);
  }
});

// ACTUALIZAR
router.put('/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const actualizado = await Cliente.findByIdAndUpdate(
      req.params.id,
      { $set: await profileData(Cliente, editableData(req.body), req.body, req.params.id) },
      { returnDocument: 'after', runValidators: true }
    );
    if (!actualizado)
      return res.status(404).json({ error: 'Cliente no encontrado' });
    res.json(actualizado);
  } catch (e) 
  {
    operationFailure(res, e);
  }
});

const changeState = updateEntityState(Cliente, 'clientes', administrativeKey);
router.patch('/:id/estado', auth, requireRole('admin'), (req, res) => changeState(req, res, req.body?.activo));
router.delete('/:id', auth, requireRole('admin'), (req, res) => changeState(req, res, false));

registerPermanent(router, 'clientes');

module.exports = router;
