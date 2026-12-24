// models/Servicio.js
const mongoose = require('mongoose');
const { Schema } = mongoose;

const ServicioSchema = new Schema({
  tipoServicio: {
    type: Schema.Types.ObjectId,
    ref: 'TipoServicio',
    required: true
  },

  importe: {
    type: Number,
    default: 0,
    min: 0
  },

  estado: {
    type: String,
    enum: ['activo', 'pausado', 'finalizado', 'cancelado'],
    default: 'activo'
  },

  fechaInicio: { type: Date, required: true },
  fechaFin: { type: Date }, // opcional (servicio indefinido)

  horaInicio: { type: String, required: true },
  horaFin: { type: String, required: true },

  diasSemana: {
    type: [Number],
    required: true,
    validate: v => v.every(d => d >= 0 && d <= 6)
  },

  cliente: {
    type: Schema.Types.ObjectId,
    ref: 'Cliente',
    required: true
  },

  profesional: {
    type: Schema.Types.ObjectId,
    ref: 'Profesional',
    required: true
  },
  paciente: { type: Schema.Types.ObjectId, ref: 'Paciente' },

  historialProfesionales: [{ _id:false, profesional:{type:Schema.Types.ObjectId,ref:'Profesional'}, reemplazadoEn:Date }],
  pausas: [{ _id: false, desde: String, hasta: String }],
  cierreOperativo: String,
  indicaciones: { type: String },

  observacionesInternas: { type: String },

  referenciasHistoricas: {
    cliente: { id: Schema.Types.ObjectId },
    profesional: { id: Schema.Types.ObjectId },
    tipoServicio: { id: Schema.Types.ObjectId, nombre: String },
  },

  creadoPor: {
    type: Schema.Types.ObjectId,
    ref: 'Usuario'
  }

}, { timestamps: true });

ServicioSchema.index({ estado: 1, fechaFin: 1 });
module.exports = mongoose.model('Servicio', ServicioSchema);
