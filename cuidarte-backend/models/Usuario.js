// models/Usuario.js
const mongoose = require("mongoose");
const { hashPassword, comparePassword } = require("../utils/password");

const usuarioSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      index: true,
    },

    password: { type: String, required: true },

    rol: {
      type: String,
      enum: ["superadmin", "admin", "profesional", "cliente"],
      default: "cliente",
    },

    // 🔗 VINCULACIONES
    clienteRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cliente",
      default: null,
    },

    profesionalRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Profesional",
      default: null,
    },

    activo: { type: Boolean, default: true },

    tokenVersion: { type: Number, default: 0 },

    recuperacion: { type: mongoose.Schema.Types.Mixed, select: false },
    asistenciaSolicitada: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },

    requiereCambioPassword: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

// Hash password
usuarioSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await hashPassword(this.password);
});

usuarioSchema.methods.compararPassword = function (password) {
  return comparePassword(password, this.password);
};

module.exports = mongoose.model("Usuario", usuarioSchema);
