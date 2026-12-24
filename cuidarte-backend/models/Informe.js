const { Schema, model } = require('mongoose');
const id = Schema.Types.ObjectId;

const contenido = new Schema({
  titulo: { type: String, required: true, trim: true, maxlength: 160 },
  periodo: { type: String, maxlength: 60 },
  autor: { type: id, required: true },
  bloques: [Schema.Types.Mixed],
  archivo: { type: id, ref: 'ArchivoPrivado' },
  motivoRectificacion: { type: String, maxlength: 300 },
  autorNombre: String,
  emision: String,
  creadoEn: { type: Date, default: Date.now },
  publicadoEn: Date,
});

const schema = new Schema({
  cliente: {type:id,ref:'Cliente'},
  paciente: { type: id, ref: 'Paciente', required() { return !this.cliente; } },
  identificacion: {cliente:String,paciente:String,servicio:String,profesional:String,matricula:String},
  anulacion: {motivo:String,fecha:Date,usuario:id,nombre:String},
  profesional: { type: id, ref: 'Profesional' },
  servicio: { type: id, ref: 'Servicio' },
  estado: { type: String, enum: ['borrador', 'publicado', 'rectificado', 'archivado', 'anulado'], default: 'borrador' },
  borrador: contenido,
  versiones: [contenido],
}, { timestamps: true, optimisticConcurrency: true });

schema.index({ cliente:1, estado:1, updatedAt:-1 });
schema.index({ servicio:1 });
schema.index({ paciente: 1, estado: 1, updatedAt: -1 });
schema.index({ profesional: 1, updatedAt: -1 });

module.exports = model('Informe', schema);
