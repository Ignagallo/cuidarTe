const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID, createHash } = require('node:crypto');
const multer = require('multer');
const { PDFDocument } = require('pdf-lib');
const { directory: publicDirectory } = require('./publicPhotos');
const { OperationError } = require('./operaciones');

const bytesLimit = 12 * 1024 * 1024;
const uploader = multer({ storage: multer.memoryStorage(), limits: { fileSize: bytesLimit + 1, files: 1, fields: 0, parts: 2 } });
function pdfUpload(req, res, next) {
  uploader.single('archivo')(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE' || req.file?.size > bytesLimit) return res.status(413).json({ error: 'El PDF no puede superar 12 MB.' });
    if (error) return res.status(400).json({ error: 'Enviá un solo PDF en el campo archivo.' });
    next();
  });
}

const privateDirectory = path.resolve(__dirname, '..', process.env.PRIVATE_FILES_DIR || 'privados');
function inside(root, folder) {
  const relative = path.relative(root, folder);
  return !relative || (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith(`..${path.sep}`));
}

async function privateRoot() {
  if (inside(publicDirectory, privateDirectory) || inside(privateDirectory, publicDirectory)) {
    throw new OperationError(503, 'El almacenamiento privado necesita un directorio independiente.');
  }
  await fs.mkdir(privateDirectory, { recursive: true, mode: 0o700 });
  const resolved = await fs.realpath(privateDirectory);
  const publicResolved = await fs.realpath(publicDirectory).catch((error) => {
    if (error.code === 'ENOENT') return publicDirectory;
    throw error;
  });
  if (inside(publicResolved, resolved) || inside(resolved, publicResolved)) {
    throw new OperationError(503, 'El almacenamiento privado comparte la ubicación de los archivos públicos.');
  }
  return resolved;
}

async function safePath(key) {
  if (!/^[0-9a-f-]{36}\.pdf$/i.test(key)) throw new OperationError(404, 'Archivo no encontrado');
  return path.join(await privateRoot(), key);
}

async function stagePDF(file, tipo, autor) {
  if (!file || file.mimetype !== 'application/pdf' || !/\.pdf$/i.test(file.originalname) ||
      !file.buffer.subarray(0, 8).toString('ascii').match(/^%PDF-\d\.\d/)) {
    throw new OperationError(400, 'Seleccioná un archivo PDF válido.');
  }
  let pages;
  try {
    const pdf = await PDFDocument.load(file.buffer, { throwOnInvalidObject: true, updateMetadata: false });
    pages = pdf.getPageCount();
    if (pages === 0 || pages > 500 || pdf.isEncrypted) throw new Error('unsupported PDF');
  } catch (_error) { throw new OperationError(400, 'El PDF está dañado, protegido o supera las 500 páginas.'); }
  const clave = `${randomUUID()}.pdf`;
  try { await fs.writeFile(await safePath(clave), file.buffer, { flag: 'wx', mode: 0o600 }); }
  catch (error) { if (error.code !== 'EEXIST') await discardPDF(clave); throw error; }
  const nombre = file.originalname.split(/[\\/]/).at(-1).replace(/[\x00-\x1f\x7f]/g, '').slice(0, 150);
  return { clave, tipo, autor, nombre, bytes: file.buffer.length, paginas: pages, sha256: createHash('sha256').update(file.buffer).digest('hex') };
}

async function discardPDF(key) {
  try { await fs.unlink(await safePath(key)); }
  catch (error) { if (error.code !== 'ENOENT') console.error('Error limpiando archivo privado:', error.code || error.name); }
}

async function downloadPDF(res, file) {
  let buffer;
  try { buffer = await fs.readFile(await safePath(file.clave)); }
  catch (error) {
    if (error.code === 'ENOENT') throw new OperationError(404, 'El archivo no está disponible.');
    throw error;
  }
  if (buffer.length !== file.bytes || createHash('sha256').update(buffer).digest('hex') !== file.sha256) {
    throw new OperationError(503, 'Falló la verificación de integridad del archivo.');
  }
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  res.attachment(file.nombre || 'documento.pdf').type('application/pdf').send(buffer);
}

module.exports = { pdfUpload, stagePDF, discardPDF, downloadPDF };
