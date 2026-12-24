const { spawnSync } = require('node:child_process');
const env = { ...process.env, APP_ENV: 'test', NODE_ENV: 'test' };
for (const key of ['MONGO_URI', 'DB_NAME', 'JWT_SECRET', 'PASSWORD_RESET_EMAIL_ENDPOINT', 'PASSWORD_RESET_EMAIL_TOKEN', 'PASSWORD_RESET_FRONTEND_URL', 'UPLOADS_DIR', 'PRIVATE_FILES_DIR', 'FEATURE_HONORARIOS','FEATURE_FINANZAS_AVANZADAS']) delete env[key];
const result = spawnSync(process.execPath, ['--test', ...process.argv.slice(2)], { env, stdio: 'inherit' });
process.exitCode = result.status ?? 1;
