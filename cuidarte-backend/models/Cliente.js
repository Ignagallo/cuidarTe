// models/Cliente.js
const mongoose = require('mongoose');
const { Schema } = mongoose;
const ClienteSchema = new mongoose.Schema({
  usuario: { type: Schema.Types.ObjectId, ref: 'Usuario' },
  tipoPersona: { type: String, enum: ['fisica','juridica'] },
  tipoIdentificacion: { type: String, enum: ['DNI','CUIT','Pasaporte','Otro'] },
  conservarNombre: Boolean,
  nombreApellido: { type: String, required: true },
  email:          { type: String, required: true, lowercase: true, trim: true  },
  direccion:      { type: String, required: true },
  dni:            { type: String, required: true, unique: true },
  fechaNacimiento:{ type: Date, required() { return this.tipoPersona !== 'juridica'; } },
  telefono:       { type: String, required: true },
  datosFiscales: {
    tipoDocumento: { type: String, enum: ['CUIT', 'CUIL', 'DNI'] },
    identificacion: { type: String, trim: true, maxlength: 24 },
    razonSocial: { type: String, trim: true, maxlength: 160 },
    condicionIVA: { type: String, trim: true, maxlength: 100 },
    domicilio: { type: String, trim: true, maxlength: 180 },
  },
  activo:         { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Cliente', ClienteSchema);
