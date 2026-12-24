const fs = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');
const Profesional = require('../models/Profesional');
const { loadEnvironment, connectChecked, requireScriptTarget } = require('../utils/environment');

async function reconcilePhotos({ apply = false, minimumHours = 168, now = Date.now() } = {}) {
  const { directory, managedPhotoPath, removeUnusedPhoto } = require('../utils/publicPhotos');
  const limits = now - minimumHours * 60 * 60 * 1000;
  const files = await fs.readdir(directory, { withFileTypes: true });
  const candidates = [];
  let deleted = 0;
  let skipped = 0;
  for (const item of files) {
    const url = `/uploads/${item.name}`;
    const file = managedPhotoPath(url);
    if (!item.isFile() || file !== path.join(directory, item.name)) continue;
    try {
      const details = await fs.lstat(file);
      if (!details.isFile() || details.mtimeMs >= limits || await Profesional.exists({ fotoUrl: url })) continue;
      candidates.push(item.name);
      if (apply && await removeUnusedPhoto(url) === 'deleted') deleted += 1;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      skipped += 1;
    }
  }
  return { simulacion: !apply, antiguedadMinimaHoras: minimumHours, candidatos: candidates, eliminados: deleted, omitidos: skipped };
}

async function main() {
  const config = loadEnvironment({ development: process.argv.includes('--development') });
  const apply = process.argv.includes('--aplicar');
  requireScriptTarget(config, apply);
  const minimumHours = Number(process.argv.find((arg) => arg.startsWith('--horas='))?.slice(8) ?? 168);
  if (!Number.isInteger(minimumHours) || minimumHours < 24) throw new Error('Usá una antigüedad de al menos 24 horas.');
  if (apply && !process.argv.includes(`--confirmar-base=${process.env.DB_NAME}`)) throw new Error('Confirmá el nombre de la base luego de revisar la simulación.');
  try {
    await connectChecked(mongoose, config);
    const report = await reconcilePhotos({ apply, minimumHours });
    console.log(JSON.stringify(report, null, 2));
  } finally { await mongoose.disconnect(); }
}

if (require.main === module) main().catch((error) => {
  console.error(error.code || error.message);
  process.exitCode = 1;
});

module.exports = { reconcilePhotos };
