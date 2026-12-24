const { Schema, model } = require('mongoose');

const schema = new Schema({
  actor: { type: Schema.Types.ObjectId, required: true, immutable: true },
  rol: { type: String, required: true, immutable: true },
  accion: { type: String, required: true, immutable: true },
  entidad: { type: String, required: true, immutable: true },
  entidadId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  resultado: { type: String, enum: ['confirmado', 'rechazado'], default: 'confirmado', immutable: true },
  motivo: { type: String, maxlength: 160, immutable: true },
  operacion: String,
  servicio: Schema.Types.ObjectId, cobertura: Schema.Types.ObjectId,
  anterior:String, posterior:String, saldoAnterior:Number, anuladoCentavos:Number, saldoPosterior:Number,
  huella: {type:String, select:false},
  // Evidencia de conciliación, separada de las transacciones de dinero.
  historico: {type:new Schema({
    clase:{type:String,enum:['anterior','vinculado'],required:true},
    pago:Schema.Types.ObjectId, movimiento:Schema.Types.ObjectId, caja:Schema.Types.ObjectId,
    cliente:Schema.Types.ObjectId, administrador:Schema.Types.ObjectId, fechaOriginal:Date,
    importeCentavos:{type:Number,required:true,validate:Number.isSafeInteger},
    medio:String, operacionOriginal:String, criterio:String
  },{_id:false}), default:undefined, immutable:true},
  detalle: [{ _id: false, codigo: String, cantidad: Number }],
  fecha: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false });

schema.index({operacion:1,accion:1}, {unique:true,partialFilterExpression:{operacion:{$type:'string'}}});
schema.index({ fecha: -1, _id: -1 });
schema.index({ entidad: 1, entidadId: 1, fecha: -1 });

module.exports = model('Auditoria', schema);
