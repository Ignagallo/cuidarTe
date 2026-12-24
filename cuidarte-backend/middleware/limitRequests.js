module.exports = function limitRequests(maximum, milliseconds) {
  const entries = new Map();
  let lastSweep = 0;
  return function check(req, res, next) {
    const now = Date.now();
    if (now - lastSweep >= milliseconds) {
      for (const [key, value] of entries) if (value.until <= now) entries.delete(key);
      lastSweep = now;
    }
    const key = req.ip || req.socket.remoteAddress;
    const recent = entries.get(key);
    const entry = recent && recent.until > now ? recent : { until: now + milliseconds, attempts: 0 };
    entries.set(key, entry);
    if (entry.attempts >= maximum) {
      res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
      return res.status(429).json({ error: 'Demasiados intentos. Volvé a intentar en unos minutos.' });
    }
    entry.attempts += 1;
    next();
  };
};
