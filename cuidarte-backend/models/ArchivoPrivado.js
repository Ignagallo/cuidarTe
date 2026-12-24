const { Schema, model } = require('mongoose');

const schema = new Schema({
  clave: { type: String, required: true, unique: true, immutable: true, select: false },
  tipo: { type: String, enum: ['informe', 'comprobante'], required: true, immutable: true },
  nombre: { type: String, required: true, immutable: true },
  bytes: { type: Number, required: true, immutable: true },
  paginas: { type: Number, required: true, immutable: true },
  sha256: { type: String, required: true, immutable: true },
  autor: { type: Schema.Types.ObjectId, required: true, immutable: true },
}, { timestamps: true });

module.exports = model('ArchivoPrivado', schema);
