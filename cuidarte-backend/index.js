// index.js
const { loadEnvironment, connectChecked, ensureIndexes } = require('./utils/environment');
let configuration;
if (require.main === module) {
  try { configuration = loadEnvironment({ development: process.argv.includes('--development') }); }
  catch (error) { console.error(error.message); process.exit(1); }
}
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const { directory: publicPhotosDirectory } = require("./utils/publicPhotos");

const app = express();
app.set("trust proxy", process.env.APP_ENV === 'production' ? 1 : false);
const trustedOrigins = process.env.FRONTEND_ORIGINS?.split(',').map((origin) => origin.trim()).filter(Boolean) || [
  'http://localhost:3000', 'https://cuidarte-nine.vercel.app', 'https://cuidartelr.com.ar',
];

app.use(
  cors({
    origin: trustedOrigins,
    credentials: true,
  })
);
app.use('/api', (req, res, next) => {
  const origin = req.get('Origin');
  if (origin && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !trustedOrigins.includes(origin)) {
    return res.status(403).json({ error: 'Origen no autorizado' });
  }
  next();
});

// Middlewares base
app.use('/api/informes', express.json({limit:'1mb'}));
app.use(express.json());
app.use(cookieParser());

// Servir archivos estáticos
app.use("/uploads", (req, res, next) => {
  if (!/^\/[a-z0-9][a-z0-9_-]*\.(jpe?g|png|webp)$/i.test(req.path)) return res.sendStatus(404);
  res.set("X-Content-Type-Options", "nosniff");
  next();
}, express.static(publicPhotosDirectory, { dotfiles: "deny" }));

// Rutas
app.use("/api/usuarios", require("./routes/usuarios"));
app.use("/api/clientes", require("./routes/clientes"));
app.use("/api/profesionales", require("./routes/profesionales"));
app.use("/api/servicios", require("./routes/servicios"));
app.use("/api/upload", require("./routes/upload"));
app.use("/api/asignaciones", require("./routes/asignaciones"));
app.use("/api/tipos-servicio", require("./routes/tiposServicio"));
app.use("/api/agenda", require("./routes/agenda"));
app.use("/api/coberturas", require("./routes/coberturas"));
app.use("/api/auditoria", require("./routes/auditoria"));
app.use("/api/pacientes", require("./routes/pacientes"));
app.use("/api/finanzas", require("./routes/finanzas"));
app.use("/api/informes", require("./routes/informes"));
app.use("/api/portal", require("./routes/portal"));
app.use("/api/resumen", require("./routes/resumen"));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error?.type === 'entity.too.large') return res.status(413).json({ error: 'La solicitud supera el tamaño permitido.' });
  if (error?.type === 'entity.parse.failed') return res.status(400).json({ error: 'El contenido de la solicitud es inválido.' });
  console.error('Error en la API:', error?.code || error?.name || 'UNKNOWN');
  return res.status(500).json({ error: 'Ocurrió un error en el servidor.' });
});

// Inicio del servidor
async function start() {
  try {
    await connectChecked(mongoose, configuration);
    await ensureIndexes(mongoose);
    await require('./services/cicloServicios').startCycle();

    console.log("✅ Conectado a MongoDB");
    console.log("🔎 Base de datos conectada");

    // El arranque no crea cuentas ni modifica roles; la provisión se realiza
    // por un procedimiento administrativo explícito.

    const PORT = process.env.PORT || 3001;
    app.listen(PORT, configuration.mode === 'development' ? 'localhost' : configuration.mode === 'test' ? '127.0.0.1' : undefined, () =>
      console.log(`🚀 API corriendo en puerto ${PORT}`)
    );
  } catch (e) {
    console.error('Error al iniciar servidor:', e.code || e.name, configuration?.mode === 'development' && e.name === 'Error' ? e.message : 'Revisá la configuración y la conexión.');
    process.exit(1);
  }
}

if (require.main === module) start();

module.exports = app;
