const mongoose = require('mongoose');
const Auditoria = require('../models/Auditoria');
const BloqueoOperacion = require('../models/BloqueoOperacion');

class OperationError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The same document serializes changes that share an invariant across collections.
async function transact(key, execute) {
  return mongoose.connection.transaction(async (session) => {
    for (const lock of (Array.isArray(key) ? key : [key]).filter(Boolean)) {
      await BloqueoOperacion.updateOne({ _id: lock }, { $inc: { version: 1 } }, { upsert: true, session });
    }
    return execute(session);
  });
}

async function recordAudit(session, actor, accion, entidad, entidadId, detalle = [], resultado = 'confirmado', motivo) {
  await Auditoria.create([{ actor: actor._id, rol: actor.rol, accion, entidad, entidadId, detalle, resultado, motivo }], { session });
}

function operationFailure(res, error) {
  if (error instanceof OperationError) return res.status(error.status).json({ error: error.message });
  if (error?.code === 11000) return res.status(409).json({ error: 'El registro ya existe o cambió. Recargá e intentá nuevamente.' });
  if (error?.name === 'ValidationError' || error?.name === 'CastError') {
    return res.status(400).json({ error: 'Revisá los datos ingresados.' });
  }
  console.error('Error en operación:', error?.code || error?.name || 'UNKNOWN');
  return res.status(503).json({ error: 'No se pudo completar la operación.' });
}

function updateEntityState(model, entity, transactionKey) {
  return async (req, res, active) => {
    try {
      if (!mongoose.isObjectIdOrHexString(req.params.id) || typeof active !== 'boolean') {
        throw new OperationError(400, 'Identificador o estado inválido.');
      }
      await transact(transactionKey, async (session) => {
        const row = await model.findByIdAndUpdate(req.params.id, { activo: active }, { session });
        if (!row) throw new OperationError(404, 'Registro no encontrado.');
        if (row.activo !== active) await recordAudit(session, req.user, active ? 'reactivacion' : 'desactivacion', entity, row._id);
      });
      res.json({ ok: true });
    } catch (error) { operationFailure(res, error); }
  };
}

module.exports = { OperationError, transact, recordAudit, operationFailure, updateEntityState };
