const express = require("express");
const router = express.Router();
const Asignacion = require("../models/Asignacion");
const Cliente = require('../models/Cliente');
const Profesional = require('../models/Profesional');
const mongoose = require('mongoose');
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { registerPermanent, administrativeKey } = require('../utils/eliminacionAdministrativa');
const { OperationError, transact, recordAudit, operationFailure } = require('../utils/operaciones');

// LISTAR todas (admin)
router.get("/", auth, requireRole("admin"), async (_req, res) => {
  const items = await Asignacion.find({ activo: true })
    .populate("cliente")
    .populate("profesional")
    .sort({ createdAt: -1 });

  res.json(items);
});

// LISTAR por cliente
router.get("/cliente/:id", auth, requireRole("admin"), async (req, res) => {
  const items = await Asignacion.find({
    cliente: req.params.id,
    ...(req.query.includeInactive === 'true' ? {} : { activo: true }),
  }).populate("profesional", 'nombreApellido profesion activo');

  res.json(items);
});

// LISTAR por profesional
router.get("/profesional/:id", auth, requireRole("admin"), async (req, res) => {
  const items = await Asignacion.find({
    profesional: req.params.id,
    activo: true,
  }).populate("cliente");

  res.json(items);
});

// CREAR asignación
router.post("/", auth, requireRole("admin"), async (req, res) => {
  try {
    const { cliente, profesional } = req.body || {};
    const nueva = await transact(administrativeKey, async (session) => {
      await checkProfiles(cliente, profesional, session);
      const [item] = await Asignacion.create([{ cliente, profesional }], { session });
      await recordAudit(session, req.user, 'alta', 'asignaciones', item._id);
      return item;
    });

    res.status(201).json(nueva);
  } catch (e) {
    if (e.code === 11000) {
      return res
        .status(409)
        .json({ error: "La asignación ya existe" });
    }
    operationFailure(res, e);
  }
});

async function checkProfiles(cliente, profesional, session) {
  if (!mongoose.isObjectIdOrHexString(cliente) || !mongoose.isObjectIdOrHexString(profesional) ||
      !await Cliente.exists({ _id: cliente, activo: true }).session(session) ||
      !await Profesional.exists({ _id: profesional, activo: true }).session(session)) {
    throw new OperationError(400, 'Seleccioná un cliente y un profesional activos.');
  }
}

async function changeState(req, res, activo) {
  try {
    if (typeof activo !== 'boolean') throw new OperationError(400, 'Estado inválido.');
    await transact(administrativeKey, async (session) => {
      const item = await Asignacion.findById(req.params.id).session(session);
      if (!item) throw new OperationError(404, 'Asignación no encontrada');
      if (activo) await checkProfiles(item.cliente, item.profesional, session);
      item.activo = activo;
      await item.save({ session });
      await recordAudit(session, req.user, activo ? 'reactivacion' : 'desactivacion', 'asignaciones', item._id);
    });
    res.json({ ok: true });
  } catch (error) { operationFailure(res, error); }
}

router.patch('/:id/estado', auth, requireRole('admin'), (req, res) => changeState(req, res, req.body?.activo));

// DESACTIVAR (soft delete)
router.delete("/:id", auth, requireRole("admin"), (req, res) => changeState(req, res, false));

registerPermanent(router, 'asignaciones');

module.exports = router;
