const { Schema, model } = require('mongoose');

const schema = new Schema({
  nombreApellido: { type: String, required: true, trim: true, maxlength: 160 },
  dni: { type: String, trim: true, maxlength: 30 },
  fechaNacimiento: Date,
  activo: { type: Boolean, default: true },
}, { timestamps: true });

schema.index({ activo: -1, nombreApellido: 1 });
schema.index({ dni: 1 }, { unique: true, partialFilterExpression: { dni: { $type: 'string' } } });

module.exports = model('Paciente', schema);
