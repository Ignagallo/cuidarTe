const express = require("express");
const router = express.Router();

const { schedule } = require('../services/cicloServicios');
const { occurrences, parseRange, serviceType } = require('../utils/agenda');
const Servicio = require("../models/Servicio");
const Cliente = require("../models/Cliente");
const Profesional = require("../models/Profesional");
const Cobertura = require("../models/Cobertura");
const mongoose = require("mongoose");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { registerPermanent, administrativeKey } = require('../utils/eliminacionAdministrativa');
const { OperationError, transact, recordAudit, operationFailure } = require('../utils/operaciones');
const { amounts, requireEditable } = require('../utils/saldo');
const { resolveBalance } = require('../services/anulaciones');
const { centavos, financeKey } = require('../utils/finanzas');
const TipoServicio = require('../models/TipoServicio');
const Paciente = require('../models/Paciente');
const AccesoPaciente = require('../models/AccesoPaciente');
const recalcularCobertura = require("../utils/recalcularCobertura");

/* ======================================================
   HELPERS
====================================================== */

function formatDateTime(d,time) {
  return d.toISOString().slice(0,10) + 'T' + time + ':00';
}

/* ======================================================
   LISTAR SERVICIOS (ADMIN)
====================================================== */
router.get("/", auth, requireRole("admin"), async (req, res) => {
  const {cliente}=req.query;
  if(cliente!==undefined && !mongoose.isObjectIdOrHexString(cliente)) return res.status(400).json({error:'Cliente inválido.'});
  const items = await Servicio.find(cliente?{cliente}:{})
    .populate("cliente", "nombreApellido")
    .populate("profesional", "nombreApellido profesion")
    .populate("tipoServicio", "nombre")
    .populate("paciente", "nombreApellido")
    .sort({ createdAt: -1 });

  const coverage = await Cobertura.find({ servicio:{ $in:items.map(s=>s._id) } }).select('servicio estado totalServicio totalPagado vencimiento anulacion.centavos').lean();
  const byService = new Map(coverage.map(c=>[String(c.servicio),{...c,...amounts(c)}]));
  res.json(items.map(s=>({ ...s.toObject(), cobertura:byService.get(String(s._id)) })));
});

/* ======================================================
   CREAR SERVICIO (ADMIN)
====================================================== */
const serviceFields = ['cliente', 'profesional', 'tipoServicio', 'paciente', 'estado', 'fechaInicio', 'fechaFin', 'horaInicio', 'horaFin', 'diasSemana', 'indicaciones', 'observacionesInternas', 'importe'];

function serviceData(input = {}) {
  const data = Object.fromEntries(serviceFields.filter((field) => Object.hasOwn(input, field)).map((field) => [field, input[field]]));
  if (Object.hasOwn(data, 'importe')) data.importe = centavos(data.importe, { zero: true }) / 100;
  if (data.paciente === '') data.paciente = null;
  return data;
}

async function checkReferences(data, existing, session) {
  for (const [field, Model] of [['cliente', Cliente], ['profesional', Profesional], ['tipoServicio', TipoServicio]]) {
    if (data[field] === undefined || (String(data[field]) === String(existing?.[field]) && !(data.estado === 'activo' && existing?.estado !== 'activo'))) continue;
    if (!mongoose.isObjectIdOrHexString(data[field]) || !await Model.exists({ _id: data[field], activo: true }).session(session)) {
      throw new OperationError(400, 'Seleccioná un ' + field + ' activo.');
    }
  }
  if (existing?.paciente && data.paciente !== undefined && String(data.paciente) !== String(existing.paciente)) {
    throw new OperationError(409, 'El servicio ya tiene una persona atendida. Conservá su vínculo histórico.');
  }
  const patient = data.paciente === undefined ? existing?.paciente : data.paciente;
  if (!patient || (String(patient) === String(existing?.paciente) && (data.cliente === undefined || String(data.cliente) === String(existing.cliente)))) return;
  const client = data.cliente || existing?.cliente;
  if (!mongoose.isObjectIdOrHexString(patient) || !await Paciente.exists({ _id: patient, activo: true }).session(session) ||
      !await AccesoPaciente.exists({ paciente: patient, perfil: client, tipo: 'Cliente', activo: true }).session(session)) {
    throw new OperationError(400, 'Elegí un paciente activo vinculado al cliente.');
  }
}

router.post('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const data = serviceData(req.body);
    const result = await transact(administrativeKey, async (session) => {
      if (data.estado === 'cancelado') throw new OperationError(400,'No se puede crear un servicio ya cancelado.');
      schedule(data, null, req.body.confirmarHistorico);
      await checkReferences(data, null, session);
      const [created] = await Servicio.create([{ ...data, creadoPor: req.user._id }], { session });
      await Cobertura.create([{ servicio: created._id, totalServicio: created.importe }], { session });
      await recordAudit(session, req.user, 'alta', 'servicios', created._id);
      return created;
    });
    res.status(201).json(result);
  } catch (error) { operationFailure(res, error); }
});

/* ======================================================
   AGENDA DERIVADA DE SERVICIOS
   (admin / cliente / profesional)
====================================================== */
router.get("/agenda", auth, requireRole("admin"), async (req, res) => {
  try {
    const { start, end } = req.query;
    if (!start || !end) {
      return res.status(400).json({ error: "Rango de fechas inválido" });
    }

    const range = parseRange(start,end);
    const startDate = new Date(start);

    const filtro = {
      fechaInicio: { $lt: range.until },
      $or: [
        { fechaFin: { $gte: startDate } },
        { fechaFin: null }, // servicios indefinidos
      ],
    };

    const servicios = await Servicio.find(filtro)
      .populate("cliente", "nombreApellido")
      .populate("profesional", "nombreApellido profesion")
      .populate("tipoServicio", "nombre");

    const events = [];

    for (const s of servicios) {
      const tipo = serviceType(s);
      for (const day of occurrences(s, range)) {
        const d = new Date(day);

        events.push({
          id: `${s._id}-${d.toISOString().slice(0, 10)}`,
          title: `${tipo.nombre} — ${
            s?.cliente?.nombreApellido || ""
          }`,
          start: formatDateTime(d, s.horaInicio),
          end: formatDateTime(d, s.horaFin),
          allDay: false,
          extendedProps: {
            servicioId: s._id.toString(),
            cliente: s?.cliente || null,
            profesional: s?.profesional || null,
            tipoServicio: tipo,
            fecha: d.toISOString().slice(0, 10),
            horaInicio: s.horaInicio,
            horaFin: s.horaFin,
            diasSemana: s.diasSemana,
            indicaciones: s.indicaciones || "",
          },
        });
      }
    }

    res.json(events);
  } catch (e) {
    operationFailure(res,e);
  }
});

/* ======================================================
   EDITAR SERVICIO (ADMIN)
====================================================== */
router.put('/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const data = serviceData(req.body);
    const result = await transact([administrativeKey, financeKey], async (session) => {
      const existing = await Servicio.findById(req.params.id).session(session);
      if (!existing) throw new OperationError(404, 'Servicio no encontrado');
      if (data.estado === 'cancelado' && existing.estado !== 'cancelado') throw new OperationError(409,'Usá Cancelar para revisar el saldo y registrar el motivo.');
      schedule(data, existing, req.body.confirmarHistorico);
      if (data.estado === 'activo' && existing.estado !== 'activo') {
        for (const key of ['cliente','tipoServicio','profesional']) data[key] ??= existing[key];
      }
      await checkReferences(data, existing, session);
      if (data.profesional && existing.profesional && String(data.profesional)!==String(existing.profesional)) {
        data.historialProfesionales=[...(existing.historialProfesionales||[]),{profesional:existing.profesional,reemplazadoEn:new Date()}];
      }
      if (['cliente','paciente'].some(key=>data[key] && String(data[key])!==String(existing[key])) &&
          await require('../models/Informe').exists({servicio:existing._id}).session(session)) {
        throw new OperationError(409,'El servicio ya tiene informes. Conservá la identidad de la persona atendida.');
      }
      if (['activo', 'pausado'].includes(data.estado || existing.estado) && ['cliente', 'tipoServicio', 'profesional'].some((field) => !data[field] && !existing[field])) {
        throw new OperationError(409, 'Para volver a operar el servicio, elegí cliente, profesional y tipo activos.');
      }
      const coverage = await Cobertura.findOne({ servicio: existing._id }).session(session);
      if ((data.importe !== undefined && data.importe !== existing.importe) ||
          (['finalizado','cancelado'].includes(existing.estado) && data.estado && existing.estado !== data.estado) ||
          ['cliente','tipoServicio'].some(k=>data[k] !== undefined && String(data[k]) !== String(existing[k]))) {
        requireEditable(coverage);
      }
      if (data.importe !== undefined && data.importe !== existing.importe && coverage && data.importe < coverage.totalPagado) throw new OperationError(409, 'El importe no puede ser inferior a lo ya abonado.');
      if (data.importe !== undefined && data.importe !== existing.importe && !coverage) throw new OperationError(409, 'El servicio no tiene una cobertura asociada; no se actualizó el importe');
      const updated = await Servicio.findByIdAndUpdate(req.params.id, data, { returnDocument: 'after', runValidators: true, session });
      if (coverage && data.importe !== undefined && data.importe !== existing.importe && Number(coverage.totalServicio) !== Number(updated.importe)) {
        coverage.totalServicio = updated.importe;
        recalcularCobertura(coverage);
        await coverage.save({ session });
      }
      await recordAudit(session, req.user, 'edicion', 'servicios', updated._id);
      return updated;
    });
    res.json(result);
  } catch (error) { operationFailure(res, error); }
});

/* ======================================================
   CANCELAR SERVICIO (ADMIN)
====================================================== */
router.delete("/:id", auth, requireRole("admin"), async (req, res) => {
  try {
    res.json(await resolveBalance(req.params.id,req.body,req.user,true));
  } catch (error) { operationFailure(res,error); }
});

registerPermanent(router, 'servicios');

module.exports = router;
