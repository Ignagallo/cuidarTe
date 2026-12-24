function httpsURL(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url : null;
  } catch (_error) { return null; }
}

function resetEmailConfig(env = process.env, fetchRequest = fetch) {
  if (env.APP_ENV === 'test') return env === process.env && env.CUIDARTE_TEST_MAIL === 'memory'
    ? { emailConfigured: true, sendRecoveryEmail: async message => { if (message.email.endsWith('@example.test')) mailbox.set(message.email, message.code); } }
    : { emailConfigured: false };
  if (env.APP_ENV === 'development') {
    const fs = require('node:fs/promises');
    const path = require('node:path');
    const { randomUUID } = require('node:crypto');
    const { isolatedDirectory, devWebOrigin, devRoot } = require('./environment');
    return { emailConfigured: true, frontendBaseUrl: devWebOrigin, async sendRecoveryEmail(message) {
      const replica = await fs.stat(path.join(devRoot, 'replica-installed.json')).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
      if (!replica && !/@example\.test$/i.test(message.email)) return;
      const directory = isolatedDirectory('mail');
      await fs.writeFile(path.join(directory, `${randomUUID()}.json`), JSON.stringify(message), { flag: 'wx', mode: 0o600 });
    } };
  }
  const endpoint = httpsURL(env.PASSWORD_RESET_EMAIL_ENDPOINT);

  const secret = env.PASSWORD_RESET_EMAIL_TOKEN;
  return {
    emailConfigured: Boolean(endpoint && secret),
    async sendRecoveryEmail({ email, name, code, expiresAt }) {
      const response = await fetchRequest(endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8_000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({ action: 'password-reset', email, name, code, expiresAt }),
      });
      if (!response.ok) throw new Error('El servicio de correo rechazó el envío');
    },
  };
}

const mailbox = new Map();
if (process.env.APP_ENV === 'test') resetEmailConfig.mailbox = mailbox;
module.exports = resetEmailConfig;
