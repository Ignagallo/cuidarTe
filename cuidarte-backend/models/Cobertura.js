const mongoose = require("mongoose");

const PagoSchema = new mongoose.Schema(
  {
    monto: {
      type: Number,
      required: true,
      min: 0,
    },

    fecha: {
      type: Date,
      default: Date.now,
    },

    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Usuario",
      required: true,
    },

    nota: {
      type: String,
      trim: true,
    },
    medio: String, referencia: String, responsable: String, operacion: String,
    saldoPosteriorCentavos: Number, caja: mongoose.Schema.Types.ObjectId, numeroCaja: Number,
    movimiento: { type: mongoose.Schema.Types.ObjectId, ref: 'Movimiento' },
    movimientoReversion: { type: mongoose.Schema.Types.ObjectId, ref: 'Movimiento' },
    cuenta: { type: mongoose.Schema.Types.ObjectId, ref: 'CuentaFinanciera' },
    fechaOperativa: String,

    // 👇 auditoría
    editadoPor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Usuario",
    },
    editadoEn: Date,
    anulado: {
      type: Boolean,
      default: false,
    },
    anuladoPor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Usuario",
    },
    anuladoEn: Date,
  },
  { _id: true },
);

const CoberturaSchema = new mongoose.Schema(
  {
    servicio: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Servicio",
      required: true,
      unique: true, // una cobertura por servicio
    },

    totalServicio: {
      type: Number,
      required: true,
      min: 0,
    },

    totalPagado: {
      type: Number,
      default: 0,
      min: 0,
    },
    vencimiento: String,

    estado: {
      type: String,
      enum: ["impago", "parcial", "pago", "anulado", "cerrado_anulacion"],
      default: "impago",
      index: true,
    },

    anulacion: {
      type: new mongoose.Schema({
        operacion: { type:String, required:true },
        centavos: { type:Number, required:true, min:1, validate:Number.isSafeInteger },
        motivo: { type:String, required:true, maxlength:160 },
        fecha: { type:Date, required:true },
        usuario: { type:mongoose.Schema.Types.ObjectId, ref:'Usuario', required:true },
        responsable: String, anterior:String, posterior:String,
        cliente:String, prestacion:String, contratado:Number, abonado:Number
      }, {_id:false}),
      default: undefined
    },
    pagos: [PagoSchema],
  },
  { timestamps: true },
);

module.exports = mongoose.model("Cobertura", CoberturaSchema);
