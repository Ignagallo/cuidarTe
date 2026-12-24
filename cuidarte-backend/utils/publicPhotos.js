const fs = require('node:fs/promises');
const path = require('node:path');
const Profesional = require('../models/Profesional');

const directory = path.resolve(__dirname, '..', process.env.UPLOADS_DIR || 'uploads');
const generatedName = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(jpg|png|webp)$/i;

function managedPhotoPath(url) {
  const name = typeof url === 'string' && url.startsWith('/uploads/') ? url.slice(9) : '';
  return generatedName.test(name) ? path.join(directory, name) : null;
}

async function removeUnusedPhoto(url) {
  const filename = managedPhotoPath(url);
  if (!filename) return 'invalid';
  if (await Profesional.exists({ fotoUrl: url })) return 'referenced';
  try {
    await fs.unlink(filename);
    return 'deleted';
  } catch (error) {
    if (error.code === 'ENOENT') return 'missing';
    throw error;
  }
}

module.exports = { directory, managedPhotoPath, removeUnusedPhoto };
