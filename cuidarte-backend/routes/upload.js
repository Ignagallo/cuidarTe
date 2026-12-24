const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const router = express.Router();
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const validateImage = require('../utils/validateImage');
const { directory: uploadDirectory, removeUnusedPhoto } = require('../utils/publicPhotos');
const maxImageBytes = 5 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxImageBytes + 1, files: 1, fields: 0, parts: 2 },
});

router.post('/', auth, requireRole('admin'), upload.single('foto'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No se subió archivo' });
    if (req.file.size > maxImageBytes) return res.status(413).json({ error: 'La imagen no puede superar 5MB' });
    const extension = validateImage(req.file.mimetype, req.file.originalname, req.file.buffer);
    if (!extension) {
      return res.status(400).json({ error: 'Formato de imagen no válido' });
    }

    let image;
    try {
      image = await sharp(req.file.buffer, { failOn: 'warning', limitInputPixels: 25_000_000 })
        .autoOrient()
        .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
        .toFormat(extension === '.jpg' ? 'jpeg' : extension.slice(1))
        .toBuffer();
    } catch (_error) {
      return res.status(400).json({ error: 'La imagen está dañada o supera las dimensiones admitidas' });
    }

    const filename = `${crypto.randomUUID()}${extension}`;
    await fs.mkdir(uploadDirectory, { recursive: true });
    const filenameOnDisk = path.join(uploadDirectory, filename);
    const file = await fs.open(filenameOnDisk, 'wx');
    try {
      try {
        await file.writeFile(image);
      } finally {
        await file.close();
      }
    } catch (error) {
      await fs.unlink(filenameOnDisk).catch((cleanupError) => {
        console.error('Error limpiando imagen incompleta:', cleanupError.code || 'UNKNOWN');
      });
      throw error;
    }
    res.json({ url: `/uploads/${filename}` });
  } catch (error) {
    console.error('Error guardando imagen:', error.code || 'UNKNOWN');
    if (error.code === 'ENOSPC' || error.code === 'EACCES' || error.code === 'EROFS') {
      return res.status(500).json({ error: 'El almacenamiento de imágenes no está disponible. Verificá los permisos y el disco configurado en el servidor.' });
    }
    res.status(500).json({ error: 'No se pudo guardar la imagen. Intentá nuevamente.' });
  }
});

router.delete('/:filename', auth, requireRole('admin'), async (req, res) => {
  try {
    const result = await removeUnusedPhoto(`/uploads/${req.params.filename}`);
    if (result === 'invalid') return res.status(400).json({ error: 'Archivo de imagen inválido' });
    if (result === 'referenced') {
      return res.status(409).json({ error: 'La imagen sigue asociada a un profesional' });
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('Error eliminando imagen:', error.code || 'UNKNOWN');
    res.status(500).json({ error: 'No se pudo eliminar la imagen' });
  }
});

router.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'La imagen no puede superar 5MB' });
  }
  if (error instanceof multer.MulterError && error.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({ error: 'El archivo debe enviarse en el campo foto.' });
  }
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: 'Enviá solo una imagen en el campo foto.' });
  }
  if (error) return res.status(400).json({ error: 'No se pudo procesar la imagen' });
  next();
});

module.exports = router;
