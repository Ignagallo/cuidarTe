const { createHash, randomBytes, randomInt, createHmac } = require("node:crypto");

const minutes = Number(process.env.PASSWORD_RESET_MINUTES || 10);
const PASSWORD_RESET_TTL_MS = (Number.isInteger(minutes) && minutes > 0 && minutes <= 60 ? minutes : 10) * 60000;

function codeHash(email, code, key = process.env.JWT_SECRET) {
  return createHmac('sha256', key).update(JSON.stringify(['recuperacion', email, code])).digest('hex');
}
const newCode = () => String(randomInt(1000000)).padStart(6, '0');

function createPasswordResetToken() {
  return randomBytes(32).toString("hex");
}

function hashPasswordResetToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

module.exports = { codeHash, newCode,
  PASSWORD_RESET_TTL_MS,
  createPasswordResetToken,
  hashPasswordResetToken,
};
