// routes/agenda.js
const express = require("express");
const router = express.Router();
const Servicio = require("../models/Servicio");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const Cobertura = require("../models/Cobertura");
const Asignacion = require('../models/Asignacion');
const { parseRange, buildPeriod, occurrences, serviceType } = require('../utils/agenda');
const { operationFailure } = require('../utils/operaciones');

router.get('/periodo', auth, requireRole('admin'), async (req, res) => {
  try {
    const range = parseRange(req.query.start, req.query.end);
    const services = await Servicio.find({ fechaInicio: { $lt: range.until },
      $or: [{ fechaFin: null }, { fechaFin: { $gte: range.from } }] })
      .select('tipoServicio cliente profesional paciente fechaInicio fechaFin horaInicio horaFin diasSemana estado pausas cierreOperativo referenciasHistoricas.tipoServicio')
      .populate('tipoServicio', 'nombre color').populate('cliente', 'nombreApellido')
      .populate('profesional', 'nombreApellido profesion').populate('paciente', 'nombreApellido').lean();
    const [coverages, assignments] = await Promise.all([
      Cobertura.find({ servicio: { $in: services.map((s) => s._id) } }).select('servicio estado anulacion.centavos').lean(),
      Asignacion.find({ cliente: { $in: services.map((s) => s.cliente?._id).filter(Boolean) },
        profesional: { $in: services.map((s) => s.profesional?._id).filter(Boolean) } }).select('cliente profesional activo').lean(),
    ]);
    res.set('Cache-Control', 'private, no-store');
    res.json(buildPeriod(services, coverages, assignments, range));
  } catch (error) { operationFailure(res, error); }
});

// dentro del loop de servicios
router.get("/", auth, requireRole("admin"), async (req, res) => {
  const cobertura = await Cobertura.findOne();
  res.json(cobertura);
});

router.get("/resumen", auth, requireRole("admin"), async (req, res) => {
  try {
    const range = parseRange(req.query.start, req.query.end);
    const servicios = await Servicio.find({
      fechaInicio: { $lt: range.until },
      $or: [{ fechaFin: null }, { fechaFin: { $gte: range.from } }],
    }).populate("tipoServicio", "nombre color").lean();
    const coberturas = await Cobertura.find({servicio: {$in: servicios.map(s=>s._id)}}).select('servicio estado anulacion.centavos').lean();
    const porServicio = new Map(coberturas.map(c=>[String(c.servicio), c.estado]));
    const resumen = {};

    for (const s of servicios) {
      const tipo = serviceType(s);
      for (const key of occurrences(s, range)) {
        if (!resumen[key]) resumen[key] = [];
        let entry = resumen[key].find(
          (e) => e.tipoId === String(tipo._id),
        );
        if (!entry) {
          entry = {
            tipoId: String(tipo._id),
            nombre: tipo.nombre,
            color: tipo.color,
            cantidad: 0,
            estadoCobertura: porServicio.get(String(s._id)) || "sin_cobertura",
          };
          resumen[key].push(entry);
        }

        entry.cantidad += 1;
      }
    }

    res.json(resumen);
  } catch (e) {
    operationFailure(res,e);
  }
});

// GET /api/agenda/dia?fecha=YYYY-MM-DD
router.get("/dia", auth, requireRole("admin"), async (req, res) => {
  try {
    const { fecha } = req.query;
    if (!fecha) {
      return res.status(400).json({ error: "Fecha requerida" });
    }

    const range = parseRange(fecha,fecha);
    const date = range.from;
    const day = date.getUTCDay();

    const servicios = await Servicio.find({
      fechaInicio: { $lt: range.until },
      $or: [{ fechaFin: null }, { fechaFin: { $gte: date } }],
      diasSemana: day,
    })
      .populate("cliente", "nombreApellido")
      .populate("profesional", "nombreApellido profesion")
      .populate("tipoServicio", "nombre color")
      .lean();
    const activos = servicios.filter(service => occurrences(service, range).length);
    const coberturas = await Cobertura.find({servicio: {$in: activos.map(s=>s._id)}}).select('servicio estado anulacion.centavos').lean();
    const porServicio = new Map(coberturas.map(c=>[String(c.servicio), {estado:c.estado,anulado:c.anulacion?.centavos||0}]));
    return res.json(activos.map(s=>({...s,tipoServicio:serviceType(s),cobertura:porServicio.get(String(s._id)) || {estado:'sin_cobertura'}})));
  } catch (e) {
    operationFailure(res,e);
  }
});

module.exports = router;
