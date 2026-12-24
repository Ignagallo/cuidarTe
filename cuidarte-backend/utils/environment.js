const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');

const backend = path.resolve(__dirname, '..');
// Una instalación de desarrollo puede apuntar a su carpeta privada sin depender del editor.
function resolveDevRoot(env, file = path.join(backend, 'dev-root.local.json')) {
  if (env.CUIDARTE_DEV_DATA_ROOT) return env.CUIDARTE_DEV_DATA_ROOT;
  if (env.APP_ENV === 'production' || env.APP_ENV === 'test' || !fs.existsSync(file)) return;
  const { localAppData } = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!env.LOCALAPPDATA || typeof localAppData !== 'string' || !localAppData || path.isAbsolute(localAppData)) {
    throw new Error('Revisá dev-root.local.json y LOCALAPPDATA.');
  }
  const root = path.resolve(env.LOCALAPPDATA, localAppData);
  const relative = path.relative(env.LOCALAPPDATA, root);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative) ||
      !fs.existsSync(path.join(root, '.env.development.local')) || path.relative(root, fs.realpathSync(root))) {
    throw new Error('No se encontró la configuración privada de desarrollo en LocalAppData.');
  }
  return root;
}

const customDevRoot = resolveDevRoot(process.env);
const devRoot = customDevRoot ? path.resolve(customDevRoot) : path.join(backend, '.local-dev');
const devFile = customDevRoot ? path.join(devRoot, '.env.development.local') : path.join(backend, '.env.development.local');
const devDatabase = 'cuidarte_dev';
const devUser = 'cuidarte_dev_app';
const devPort = 27183;
const devSet = 'cuidarteDev';
const devApiPort = 31846;
const devWebOrigin = 'http://localhost:31845';

function validateEnvironment(env, { developmentOnly = false } = {}) {
  const mode = env.APP_ENV;
  if (!['development', 'test', 'production'].includes(mode) || developmentOnly && mode !== 'development') {
    throw new Error('Indicá APP_ENV explícitamente. Para desarrollo usá npm run dev.');
  }
  if (!env.MONGO_URI || !env.DB_NAME || !env.JWT_SECRET) throw new Error('Faltan MONGO_URI, DB_NAME o JWT_SECRET.');
  if (mode === 'production') {
    if (env.DB_NAME === devDatabase || /^cuidarte_test_/i.test(env.DB_NAME)) throw new Error('La base configurada no corresponde a producción.');
    if (!env.UPLOADS_DIR || !env.PRIVATE_FILES_DIR || !env.FRONTEND_ORIGINS) throw new Error('Configurá explícitamente almacenamiento y orígenes de producción.');
    return { mode, uri: env.MONGO_URI, database: env.DB_NAME };
  }
  let uri;
  try { uri = new URL(env.MONGO_URI); } catch { throw new Error('URI de MongoDB inválida.'); }
  const local = uri.protocol === 'mongodb:' && uri.hostname === '127.0.0.1';
  if (uri.pathname !== `/${env.DB_NAME}` || uri.hash) throw new Error('El nombre de la URL y DB_NAME deben coincidir.');
  if (mode === 'test') {
    if (!local || !/^cuidarte_test_[a-f0-9]{32}$/.test(env.DB_NAME) || uri.searchParams.get('replicaSet') !== 'cuidarteTest') throw new Error('La base de pruebas debe ser local y descartable.');
    return { mode, uri: env.MONGO_URI, database: env.DB_NAME };
  }
  const localDev = local && uri.port === String(devPort) && uri.searchParams.get('replicaSet') === devSet && uri.searchParams.get('authSource') === devDatabase;
  const atlasDev = uri.protocol === 'mongodb+srv:' && env.DEV_ATLAS_HOST && uri.hostname === env.DEV_ATLAS_HOST && !uri.port;
  if (env.DB_NAME !== devDatabase || !uri.password || decodeURIComponent(uri.username) !== devUser || (!localDev && !atlasDev)) {
    throw new Error('Desarrollo requiere cuidarte_dev, usuario exclusivo y una instancia local o host Atlas autorizado.');
  }
  if (env.JWT_SECRET.length < 32) throw new Error('Configurá un JWT_SECRET exclusivo de desarrollo de al menos 32 caracteres.');
  return { mode, uri: env.MONGO_URI, database: env.DB_NAME, localDev };
}

function isolatedDirectory(name) {
  const folder = path.join(devRoot, name);
  fs.mkdirSync(devRoot, { recursive: true, mode: 0o700 });
  if (path.relative(devRoot, fs.realpathSync(devRoot))) throw new Error('El directorio de desarrollo no puede redirigirse a otra ubicación.');
  fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (path.relative(folder, fs.realpathSync(folder))) throw new Error('El directorio de desarrollo no puede redirigirse a otra ubicación.');
  return folder;
}

function loadEnvironment({ development = false, developmentOnly = false, allowReplicaRecovery = false } = {}) {
  if (development || process.env.APP_ENV === 'development' || developmentOnly) {
    if (!fs.existsSync(devFile)) throw new Error('Falta .env.development.local. Ejecutá npm run dev:mongo o configurá el entorno Atlas exclusivo.');
    const values = dotenv.parse(fs.readFileSync(devFile));
    const config = validateEnvironment(values, { developmentOnly: true });
    if (fs.existsSync(path.join(devRoot, 'replica-in-progress.json')) && !allowReplicaRecovery) {
      throw new Error('Hay una restauración local pendiente. Completá la recuperación antes de iniciar el backend.');
    }
    if (fs.existsSync(path.join(devRoot, 'replica-installed.json'))) {
      const relative = process.env.LOCALAPPDATA && path.relative(path.resolve(process.env.LOCALAPPDATA), devRoot);
      if (!config.localDev || values.FEATURE_HONORARIOS !== 'false' || !customDevRoot || !relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new Error('La réplica operativa requiere una raíz privada en LocalAppData, MongoDB local y FEATURE_HONORARIOS=false.');
      }
    }
    Object.assign(process.env, values, { APP_ENV: 'development', NODE_ENV: 'development',
      UPLOADS_DIR: isolatedDirectory('uploads'), PRIVATE_FILES_DIR: isolatedDirectory('privados'), DEV_MAIL_DIR: isolatedDirectory('mail'),
      FRONTEND_ORIGINS: devWebOrigin, PORT: String(devApiPort),
      FEATURE_FINANZAS_AVANZADAS: 'false', PASSWORD_RESET_FRONTEND_URL: devWebOrigin, PASSWORD_RESET_EMAIL_ENDPOINT: '', PASSWORD_RESET_EMAIL_TOKEN: '',
    });
    return config;
  }
  return validateEnvironment(process.env, { developmentOnly });
}

async function connectChecked(mongoose, config) {
  // No automatic index or collection writes until the development credentials have been verified.
  await mongoose.connect(config.uri, { dbName: config.database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 12000 });
  try {
    if (mongoose.connection.name !== config.database) throw new Error('MongoDB devolvió una base distinta de la esperada.');
    if (config.mode === 'development') {
      const status = await mongoose.connection.db.command({ connectionStatus: 1 });
      const roles = status.authInfo?.authenticatedUserRoles || [];
      if (roles.length !== 1 || roles[0].role !== 'readWrite' || roles[0].db !== devDatabase || !status.authInfo?.authenticatedUsers?.some((user) => user.user === devUser)) {
        throw new Error('Las credenciales de desarrollo deben tener exclusivamente readWrite sobre cuidarte_dev.');
      }
      const hello = await mongoose.connection.db.command({ hello: 1 });
      if (!hello.setName || config.localDev && hello.setName !== devSet) throw new Error('Desarrollo necesita un replica set independiente.');
    }
    return mongoose.connection;
  } catch (error) { await mongoose.disconnect(); throw error; }
}

async function ensureIndexes(mongoose) {
  for (const model of Object.values(mongoose.models)) await model.createIndexes();
}

function requireScriptTarget(config, write = false, args = process.argv) {
  if (config.mode === 'test') throw new Error('Los scripts administrativos no se ejecutan en el entorno de pruebas.');
  if (config.mode === 'production' && (!args.includes('--produccion') || write && !args.includes(`--confirmar-base=${config.database}`))) {
    throw new Error('La ejecución productiva requiere autorización explícita y confirmación de base para escribir.');
  }
}

module.exports = { resolveDevRoot, validateEnvironment, loadEnvironment, connectChecked, ensureIndexes, requireScriptTarget, isolatedDirectory,
  backend, devRoot, devFile, devDatabase, devUser, devPort, devSet, devApiPort, devWebOrigin };
