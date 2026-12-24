const { Schema, model } = require('mongoose');

const schema = new Schema({
  paciente: { type: Schema.Types.ObjectId, ref: 'Paciente', required: true },
  perfil: { type: Schema.Types.ObjectId, required: true, refPath: 'tipo' },
  tipo: { type: String, enum: ['Cliente', 'Profesional'], required: true },
  activo: { type: Boolean, default: true },
  accesoInformes: { type: Boolean, default: false },
}, { timestamps: true });

schema.index({ paciente: 1, tipo: 1, perfil: 1 }, { unique: true });
schema.index({ tipo: 1, perfil: 1, activo: 1 });

module.exports = model('AccesoPaciente', schema);
