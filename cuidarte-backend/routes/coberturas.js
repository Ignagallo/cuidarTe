const express = require("express");
const router = express.Router();
const Cobertura = require("../models/Cobertura");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { registerPermanent } = require('../utils/eliminacionAdministrativa');
const coveragePriority = { impago: 0, parcial: 1, pago: 2 };

/**
 * GET /api/coberturas
 * Listar coberturas
 */
router.get("/", auth, requireRole("admin"), async (_req, res) => {
  const items = await Cobertura.find()
    .populate({
      path: "servicio",
      select: "estado cliente profesional paciente tipoServicio",
      populate: [
        { path: "cliente", select: "nombreApellido" },
        { path: "profesional", select: "nombreApellido" },
        { path: "paciente", select: "nombreApellido" },
        { path: "tipoServicio", select: "nombre color" },
      ],
    })
    .populate("pagos.admin", "nombre")
    .sort({ updatedAt: -1 })
    .lean();

  items.sort((first, second) => (coveragePriority[first.estado] ?? 3) - (coveragePriority[second.estado] ?? 3));
  res.json(items);
});

const {resolveBalance} = require('../services/anulaciones');
const {operationFailure} = require('../utils/operaciones');

router.post('/:id/anular-saldo', auth, requireRole('admin'), async (req,res)=>{
  try {
    res.json(await resolveBalance(req.params.id,req.body,req.user));
  } catch (error) { operationFailure(res,error); }
});

const { setDeadline, receive, editLegacyPayment, reverse } = require('../services/cobros');

router.put('/:id', auth, requireRole('admin'), setDeadline);
router.post('/:servicioId/pagos', auth, requireRole('admin'), receive);
router.put('/:coberturaId/pagos/:pagoId', auth, requireRole('admin'), editLegacyPayment);
router.delete('/:coberturaId/pagos/:pagoId', auth, requireRole('admin'), reverse);

registerPermanent(router, 'coberturas');

module.exports = router;
