// routes/usuarios.js
const express = require("express");
const router = express.Router();
const Usuario = require("../models/Usuario");
const auth = require("../middleware/auth");
const requireRole = require("../middleware/requireRole");
const { registerPermanent, administrativeKey } = require('../utils/eliminacionAdministrativa');
const { OperationError, transact, recordAudit, operationFailure } = require('../utils/operaciones');
const resetEmailConfig = require('../utils/resetEmail');
const limitRequests = require('../middleware/limitRequests');
const Cliente = require("../models/Cliente");
const Profesional = require("../models/Profesional");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const isTokenVersionCurrent = require("../utils/isTokenVersionCurrent");
const isLastActiveSuperadmin = require("../utils/isLastActiveSuperadmin");
const { validatePassword } = require("../utils/password");
const { createPasswordRecoveryHandlers } = require("../utils/passwordRecoveryHandlers");
const { cookieName, cookieOptions } = require('../utils/sessionCookie');
const { features } = require('../utils/features');

const passwordRecoveryHandlers = createPasswordRecoveryHandlers({
  users: require('../services/recuperacion').users,
  ...resetEmailConfig(),
});

const { clear, assistance } = require('../services/recuperacion');
const { cleanName, cleanEmail } = require('../utils/personas');
const { setTimeout: delay } = require('node:timers/promises');
const recoveryLimit = limitRequests(8, 15 * 60 * 1000);
router.post('/forgot-password', recoveryLimit, async (req, res) => {
  // Respond independently of delivery time. The message never goes through the HTTP response.
  const config = resetEmailConfig();
  if (!config.emailConfigured) return passwordRecoveryHandlers.requestReset(req, res);
  try { cleanEmail(req.body?.email); } catch { return res.status(400).json({ error: 'Ingresá un correo válido.' }); }
  passwordRecoveryHandlers.requestReset(req, { status() { return this; }, json() {} })
    .catch(() => console.error('No se pudo tramitar la recuperación.'));
  await delay(120);
  res.status(202).json(require('../utils/passwordRecoveryHandlers').GENERIC_REQUEST_RESPONSE);
});
router.post('/asistencia', recoveryLimit, assistance);
router.post('/verificar-codigo', limitRequests(25, 15 * 60 * 1000), passwordRecoveryHandlers.verifyCode);
router.post("/reset-password", limitRequests(10, 15 * 60 * 1000), passwordRecoveryHandlers.resetPassword);

//----------------------- AUTH / SESION -------------------
// LOGIN
router.post("/login", limitRequests(30, 15 * 60 * 1000), async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') return res.status(401).json({ error: 'Credenciales inválidas' });

  const usuario = await Usuario.findOne({ email: email.trim().toLowerCase(), activo: true });
  if (!usuario)
    return res.status(401).json({ error: "Credenciales inválidas" });

  const ok = await usuario.compararPassword(password);
  if (!ok) return res.status(401).json({ error: "Credenciales inválidas" });

  if (!usuario.requiereCambioPassword && ['admin','superadmin'].includes(usuario.rol)) {
    await require('../services/caja').ensureBox(usuario);
  }
  const token = jwt.sign(
    { id: usuario._id, rol: usuario.rol, tokenVersion: usuario.tokenVersion ?? 0 },
    process.env.JWT_SECRET,
    { expiresIn: "7d" },
  );

  res.cookie(cookieName, token, {
    ...cookieOptions,
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });

  res.json({
    id: usuario._id,
    nombre: usuario.nombre,
    email: usuario.email,
    rol: usuario.rol,
    requiereCambioPassword: usuario.requiereCambioPassword,
  });
});
// LOGOUT
router.post("/logout", async (_req, res) => {
  const token = _req.cookies?.[cookieName];
  if (token) {
    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (_error) {
      // Invalid or expired cookies can still be cleared.
    }
    if (payload) {
      try {
        const version = payload.tokenVersion ?? 0;
        await Usuario.updateOne({ _id: payload.id, tokenVersion: version === 0 ? { $in: [0, null] } : version }, { $inc: { tokenVersion: 1 } });
      } catch (_error) {
        return res.status(500).json({ error: "No se pudo invalidar la sesión" });
      }
    }
  }
  res.clearCookie(cookieName, {
    ...cookieOptions,
  });
  res.json({ ok: true });
});
// ADMIN
router.get("/me", auth, (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({
    id: req.user._id,
    nombre: req.user.nombre,
    email: req.user.email,
    rol: req.user.rol,
    requiereCambioPassword: req.user.requiereCambioPassword,
    features: features(),
  });
});

//------------- SESION CLIENTE / PROFESIONAL---------------
// CAMBIAR PASSWORD (usuario logueado)
router.put("/cambiar-password", auth, async (req, res) => {
  try {
    const { password } = req.body;

    if (!validatePassword(password)) {
      return res
        .status(400)
        .json({ error: "La contraseña debe tener al menos 6 caracteres" });
    }

    await changePassword(req, req.user._id, password, false);
    res.clearCookie(cookieName, cookieOptions);
    res.json({ ok: true });
  } catch (error) { operationFailure(res, error); }
});

function invalidate(user) {
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  for (const field of Object.keys(clear)) { user.set(field, undefined); user.markModified(field); }
}
async function changePassword(req, id, password, force) {
  await transact(administrativeKey, async session => {
    const user = await Usuario.findById(id).session(session);
    if (!user) throw new OperationError(404, 'Usuario no encontrado.');
    const self = String(req.user._id) === String(id);
    if (self && !isTokenVersionCurrent(req.user.tokenVersion, user.tokenVersion)) throw new OperationError(401, 'Sesión vencida.');
    if (user.requiereCambioPassword && await user.compararPassword(password)) throw new OperationError(400, 'Elegí una contraseña diferente a la temporal.');
    user.password = password;
    user.requiereCambioPassword = force;
    invalidate(user);
    await user.save({ session });
    await recordAudit(session, req.user, req.route.path === '/cambiar-password' ? 'cambio_clave' : 'restablecimiento_administrativo', 'usuarios', user._id);
  });
}

router.get('/', auth, requireRole('admin'), async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const assistance = req.user.rol === 'superadmin' ? ' +asistenciaSolicitada' : '';
  res.json(await Usuario.find().select('nombre email activo rol clienteRef profesionalRef' + assistance).sort({ createdAt: -1 }));
});

async function bindProfile(user, profileId, session) {
  if (!profileId) return;
  const model = { cliente: Cliente, profesional: Profesional }[user.rol];
  if (!model || !mongoose.isObjectIdOrHexString(profileId)) throw new OperationError(400, 'Perfil inválido.');
  const ref = user.rol + 'Ref';
  if (user[ref] && String(user[ref]) !== profileId) throw new OperationError(409, 'El usuario ya tiene perfil.');
  if (!await model.exists({ _id: profileId, activo: true, usuario: { $in: [null, user._id] } }).session(session) ||
      await Usuario.exists({ _id: { $ne: user._id }, [ref]: profileId }).session(session)) {
    throw new OperationError(409, 'El perfil ya está vinculado o está inactivo.');
  }
  user[ref] = profileId;
}

router.post('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const { nombre, email, password, rol, perfil } = req.body || {};
    if (!validatePassword(password)) throw new OperationError(400, 'La contraseña debe tener al menos 6 caracteres.');
    const allowed = req.user.rol === 'superadmin' ? Usuario.schema.path('rol').enumValues : ['cliente', 'profesional'];
    if (!allowed.includes(rol)) throw new OperationError(403, 'No autorizado para asignar ese rol.');
    const id = await transact(administrativeKey, async session => {
      const user = new Usuario({ nombre: cleanName(nombre, req.body.conservarNombre === true), email: cleanEmail(email), password, rol });
      await bindProfile(user, perfil, session);
      await user.save({ session });
      await recordAudit(session, req.user, 'alta', 'usuarios', user._id);
      return user._id;
    });
    res.status(201).json({ id });
  } catch (error) { operationFailure(res, error); }
});
router.put('/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const { nombre, email, rol, activo } = req.body || {};
    if (activo !== undefined && typeof activo !== 'boolean') throw new OperationError(400, 'Estado inválido');
    const result = await transact(administrativeKey, async (session) => {
      const user = await Usuario.findById(req.params.id).session(session);
      if (!user) throw new OperationError(404, 'Usuario no encontrado');
      const roleChanged = rol !== undefined && rol !== user.rol;
      const stateChanged = activo !== undefined && activo !== user.activo;
      if (req.user.rol !== 'superadmin' && ['superadmin','admin'].includes(user.rol)) {
        throw new OperationError(403, 'Solo un superadmin puede cambiar esta cuenta administrativa');
      }
      if (rol !== undefined && !Usuario.schema.path('rol').enumValues.includes(rol)) throw new OperationError(400, 'Rol inválido');
      if (roleChanged && req.user.rol !== 'superadmin' && !['cliente', 'profesional'].includes(rol)) {
        throw new OperationError(403, 'No autorizado para asignar ese rol');
      }
      if (user.rol === 'superadmin' && user.activo && (roleChanged || activo === false) &&
          isLastActiveSuperadmin(user, await Usuario.countDocuments({ rol: 'superadmin', activo: true }).session(session))) {
        throw new OperationError(409, 'Se debe conservar un superadministrador activo');
      }
      if (nombre !== undefined && nombre !== user.nombre) user.nombre = cleanName(nombre, req.body.conservarNombre === true);
      if (email !== undefined && email !== user.email) {
        if (req.user.rol !== 'superadmin') throw new OperationError(403, 'Sólo un superadministrador puede cambiar el correo de acceso.');
        user.email = cleanEmail(email);
      }
      if (roleChanged) {
        user.rol = rol;
        if (rol !== 'cliente') user.clienteRef = null;
        if (rol !== 'profesional') user.profesionalRef = null;
      }
      if (stateChanged) user.activo = activo;
      await bindProfile(user, req.body.perfil, session);
      if (roleChanged || stateChanged || user.isModified('email') || user.isModified('clienteRef') || user.isModified('profesionalRef')) invalidate(user);
      await user.save({ session });
      await recordAudit(session, req.user, roleChanged ? 'cambio_rol' : stateChanged ? 'cambio_estado' : 'edicion', 'usuarios', user._id);
      return { id: user._id, nombre: user.nombre, email: user.email, rol: user.rol, activo: user.activo };
    });
    res.json(result);
  } catch (error) { operationFailure(res, error); }
});

router.delete('/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    await transact(administrativeKey, async (session) => {
      const user = await Usuario.findById(req.params.id).session(session);
      if (!user) throw new OperationError(404, 'Usuario no encontrado');
      if (['admin', 'superadmin'].includes(user.rol) && req.user.rol !== 'superadmin') {
        throw new OperationError(403, 'Solo un superadmin puede desactivar una cuenta administrativa');
      }
      if (user.rol === 'superadmin' && user.activo &&
          isLastActiveSuperadmin(user, await Usuario.countDocuments({ rol: 'superadmin', activo: true }).session(session))) {
        throw new OperationError(409, 'Se debe conservar un superadministrador activo');
      }
      if (!user.activo) return;
      user.activo = false;
      invalidate(user);
      await user.save({ session });
      await recordAudit(session, req.user, 'desactivacion', 'usuarios', user._id);
    });
    res.json({ ok: true });
  } catch (error) { operationFailure(res, error); }
});

registerPermanent(router, 'usuarios');

// RESET PASSWORD (admin)
router.put(
  '/:id/reset-password', auth, requireRole('superadmin'), async (req, res) => {
    const { password, requiereCambioPassword = true } = req.body || {};
    if (!validatePassword(password) || typeof requiereCambioPassword !== 'boolean') return res.status(400).json({ error: 'Revisá la contraseña y la opción de cambio obligatorio.' });
    try {
      await changePassword(req, req.params.id, password, requiereCambioPassword);
      res.json({ ok: true });
    } catch (error) { operationFailure(res, error); }
  },
);

for (const [role, model] of [['cliente', Cliente], ['profesional', Profesional]]) {
  router.post('/:id/asignar-' + role, auth, requireRole('admin'), async (req, res) => {
    try {
      const profileId = req.body?.[role + 'Id'];
      if (!mongoose.isObjectIdOrHexString(profileId)) throw new OperationError(400, 'Perfil inválido');
      const reference = role + 'Ref';
      const result = await transact(administrativeKey, async (session) => {
        const user = await Usuario.findById(req.params.id).session(session);
        if (!user) throw new OperationError(404, 'Usuario no encontrado');
        if (user.rol !== role) throw new OperationError(400, 'El rol del usuario no coincide con el perfil');
        if (user[reference]) throw new OperationError(409, 'El usuario ya tiene un perfil asignado');
        await bindProfile(user, profileId, session);
        invalidate(user);
        await user.save({ session });
        await recordAudit(session, req.user, 'perfil_asignado', 'usuarios', user._id);
        return { id: user._id, nombre: user.nombre, rol: user.rol, [reference]: user[reference] };
      });
      res.json({ ok: true, usuario: result });
    } catch (error) { operationFailure(res, error); }
  });
}

module.exports = router;
