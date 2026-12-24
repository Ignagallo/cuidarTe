//cuidarte-backend/middleware/auth.js
const jwt = require("jsonwebtoken");
const Usuario = require("../models/Usuario");
const isTokenVersionCurrent = require("../utils/isTokenVersionCurrent");
const { cookieName } = require('../utils/sessionCookie');

module.exports = async function auth(req, res, next) {
  try {
    const token = req.cookies?.[cookieName];
    if (!token) {
      return res.status(401).json({ error: "No autenticado" });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);

    const user = await Usuario.findById(payload.id);
    if (!user || !user.activo) {
      return res.status(401).json({ error: "No autenticado" });
    }
    if (!isTokenVersionCurrent(payload.tokenVersion, user.tokenVersion)) {
      return res.status(401).json({ error: "No autenticado" });
    }

    if (user.requiereCambioPassword && !['/api/usuarios/me', '/api/usuarios/cambiar-password'].includes(req.baseUrl + req.path)) {
      return res.status(403).json({ error: 'Debés cambiar tu contraseña para continuar.' });
    }
    if (/^\/api\/(servicios|agenda|portal|resumen|coberturas|informes|finanzas)$/.test(req.baseUrl) && Usuario.db.readyState === 1) {
      try { await require('../services/cicloServicios').finalizeExpired(); }
      catch { return res.status(503).json({ error: 'No se pudieron actualizar los estados operativos.' }); }
    }
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: "No autenticado" });
  }
};
