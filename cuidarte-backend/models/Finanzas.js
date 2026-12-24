const { Schema, model } = require('mongoose');
const id = Schema.Types.ObjectId;
const positive = { type: Number, min: 1, required: true, validate: Number.isSafeInteger };

const cuenta = new Schema({
  nombre: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
  tipo: { type: String, enum: ['efectivo', 'banco', 'billetera', 'otra'], required: true },
  activa: { type: Boolean, default: true },
}, { timestamps: true });

const movimiento = new Schema({
  cuenta: { type: id, ref: 'CuentaFinanciera' },
  caja: { type:id, ref:'Caja', immutable:true },
  numeroCaja: Number,
  responsable: String,
  referencia: { type:String, maxlength:100 },
  observaciones: { type:String, maxlength:300 },
  prestacion: String,
  sentido: { type: String, enum: ['ingreso', 'egreso'], required: true },
  origen: { type: String, enum: ['cobertura', 'obligacion', 'apertura', 'ajuste', 'transferencia', 'reversion', 'gasto'], required: true },
  origenId: id,
  contrapartida: id,
  origenRevertido: String,
  comprobante: id,
  montoCentavos: positive,
  operacion: { type: String, required: true, immutable: true },
  huella: { type: String, required: true, immutable: true, select: false },
  fecha: { type: String, required: true },
  periodo: { type: String, required: true },
  concepto: { type: String, trim: true, maxlength: 160 },
  medio: { type: String, trim: true, maxlength: 80 },
  autor: { type: id, required: true },
  conciliadoEn: Date,
  conciliadoPor: id,
}, { timestamps: true });

movimiento.index({ caja:1, createdAt:1 });
movimiento.index({ operacion: 1, sentido: 1 }, { unique: true });
movimiento.index({ cuenta: 1, fecha: -1, _id: -1 });
movimiento.index({ periodo: 1, _id: -1 });
movimiento.index({ origen: 1, origenId: 1 });
movimiento.index({ contrapartida: 1 }, { unique: true, partialFilterExpression: { contrapartida: { $type: 'objectId' }, origen: 'reversion' } });

const obligacion = new Schema({
  tipo: { type: String, enum: ['honorario', 'gasto', 'proveedor'], required: true },
  profesional: { type: id, ref: 'Profesional' },
  servicio: { type: id, ref: 'Servicio' },
  concepto: { type: String, required: true, trim: true, maxlength: 160 },
  categoria: { type: String, trim: true, maxlength: 80 },
  vencimiento: String,
  importeCentavos: positive,
  pagadoCentavos: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  autor: { type: id, required: true },
}, { timestamps: true });
obligacion.index({ vencimiento: 1 });

const cierre = new Schema({
  periodo: { type: String, required: true, unique: true },
  cerrado: { type: Boolean, required: true },
  autor: { type: id, required: true },
  motivo: { type: String, required: true, trim: true, maxlength: 160 },
}, { timestamps: true });

const caja = new Schema({
  numero: {type:Number, required:true, unique:true, immutable:true},
  abierta: {type:Boolean, required:true, default:true},
  apertura: {type:Date, required:true, default:Date.now, immutable:true},
  abiertoPor: {type:id, required:true, immutable:true},
  responsableApertura: String,
  cierre: Date, cerradoPor: id, responsableCierre: String, observaciones: String,
  resumen: Schema.Types.Mixed, versionDocumento:Number
});
caja.index({ abierta:1 },{unique:true,partialFilterExpression:{abierta:true}});
caja.index({ cierre:-1 });

module.exports = {
  Caja: model('Caja', caja),
  CuentaFinanciera: model('CuentaFinanciera', cuenta),
  Movimiento: model('Movimiento', movimiento),
  ObligacionPago: model('ObligacionPago', obligacion),
  CierreFinanciero: model('CierreFinanciero', cierre),
};
