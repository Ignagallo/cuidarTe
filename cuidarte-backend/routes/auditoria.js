const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const Auditoria = require('../models/Auditoria');
const Usuario = require('../models/Usuario');

const router = express.Router();

router.get('/', auth, requireRole('superadmin'), async (req, res) => {
  const { entidad, entidadId, antesDe } = req.query;
  const filter = {};
  if (typeof entidad === 'string') filter.entidad = entidad;
  if (entidadId !== undefined) {
    if (!mongoose.isObjectIdOrHexString(entidadId)) return res.status(400).json({ error: 'Identificador inválido' });
    filter.entidadId = entidadId;
  }
  if (antesDe !== undefined) {
    if (!mongoose.isObjectIdOrHexString(antesDe)) return res.status(400).json({ error: 'Cursor inválido' });
    filter._id = { $lt: antesDe };
  }
  const items = await Auditoria.find(filter).sort({ _id: -1 }).limit(51).lean();
  const pagina = items.slice(0, 50);
  const actors = await Usuario.find({ _id: { $in: pagina.map(({ actor }) => actor) } }).select('nombre').lean();
  const names = new Map(actors.map(({ _id, nombre }) => [String(_id), nombre]));
  res.set('Cache-Control', 'private, no-store');
  res.json({ items: pagina.map((item) => ({ ...item, actorNombre: item.rol === 'sistema' ? 'Sistema' : names.get(String(item.actor)) })), siguiente: items.length > 50 ? pagina.at(-1)._id : null });
});

module.exports = router;
