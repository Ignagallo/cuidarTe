const Usuario = require('../models/Usuario');
const { timingSafeEqual } = require('node:crypto');
const { transact, recordAudit } = require('../utils/operaciones');
const { administrativeKey } = require('../utils/eliminacionAdministrativa');
const { cleanEmail } = require('../utils/personas');
const { GENERIC_REQUEST_RESPONSE } = require('../utils/passwordRecoveryHandlers');

const clear = { passwordResetTokenHash: 1, passwordResetExpiresAt: 1, recuperacion: 1, asistenciaSolicitada: 1 };
const change = (task) => transact(administrativeKey, task);
const audit = (session, user, action) => recordAudit(session, { _id: user._id, rol: 'recuperacion' }, action, 'usuarios', user._id);
const users = {
  findActiveByEmail: email => Usuario.findOne({ email, activo: true }).select('_id email tokenVersion'),
  storeResetToken: (user, hash, expiresAt) => change(async session => {
    const current = await Usuario.findOne({ _id: user._id, email: user.email, activo: true }).select('+recuperacion').session(session);
    if (!current || current.tokenVersion !== user.tokenVersion) return false;
    const now = Date.now();
    const requests = (current.recuperacion?.requests || []).filter(t => t > now - 900000);
    if (requests.length >= 3 || requests.at(-1) > now - 30000) return false;
    current.recuperacion = { hash, expiresAt, attempts: 0, requests: [...requests, now] };
    current.passwordResetTokenHash = current.passwordResetExpiresAt = undefined;
    await current.save({ session });
    await audit(session, current, 'codigo_solicitado');
    return true;
  }),
  clearResetToken: (id, hash) => Usuario.updateOne({ _id: id, 'recuperacion.hash': hash }, { $unset: { 'recuperacion.hash': 1 } }),
  verifyCode: (email, hash, grant, now) => change(async session => {
    const user = await Usuario.findOne({ email, activo: true, 'recuperacion.expiresAt': { $gt: now },
      'recuperacion.attempts': { $lt: 5 }, 'recuperacion.hash': { $exists: true } }).select('+recuperacion').session(session);
    if (!user) return false;
    const { hash: stored, requests } = user.recuperacion;
    if (!timingSafeEqual(Buffer.from(stored), Buffer.from(hash))) {
      await Usuario.updateOne({ _id: user._id }, { $inc: { 'recuperacion.attempts': 1 } }, { session });
      await audit(session, user, 'codigo_incorrecto');
      return false;
    }
    user.recuperacion = { requests, grant, validUntil: new Date(now.getTime() + 300000) };
    await user.save({ session });
    await audit(session, user, 'codigo_verificado');
    return true;
  }),
  consumeResetToken: (grant, password, now) => change(async session => {
    const user = await Usuario.findOneAndUpdate({ activo: true, 'recuperacion.grant': grant, 'recuperacion.validUntil': { $gt: now } },
      { $set: { password, requiereCambioPassword: false }, $unset: clear, $inc: { tokenVersion: 1 } }, { session });
    if (user) await audit(session, user, 'clave_recuperada');
    return user;
  }),
};

async function assistance(req, res) {
  let email;
  try { email = cleanEmail(req.body?.email); } catch { return res.status(202).json(GENERIC_REQUEST_RESPONSE); }
  await change(async session => {
    const user = await Usuario.findOneAndUpdate({ email, activo: true, asistenciaSolicitada: null },
      { $set: { asistenciaSolicitada: new Date() } }, { session });
    if (user) await audit(session, user, 'asistencia_solicitada');
  });
  res.status(202).json({ message: 'Solicitud recibida. La asistencia requiere verificar tu identidad.' });
}
module.exports = { users, assistance, clear };
