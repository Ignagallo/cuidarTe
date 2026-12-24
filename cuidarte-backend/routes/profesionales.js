// routes/profesionales.js
const express = require('express');
const router = express.Router();
const Profesional = require('../models/Profesional');
const requireRole = require('../middleware/requireRole');
const { registerPermanent, administrativeKey } = require('../utils/eliminacionAdministrativa');
const { profileData } = require('../utils/personas');
const { OperationError, operationFailure, updateEntityState, transact, recordAudit } = require('../utils/operaciones');
const auth = require('../middleware/auth');
const fs = require('node:fs/promises');
const { managedPhotoPath, removeUnusedPhoto } = require('../utils/publicPhotos');

const editableFields = ['conservarNombre', 'tipoIdentificacion', 'nombreApellido', 'profesion', 'telefono', 'email', 'direccion', 'observaciones', 'fotoUrl', 'dni', 'fechaNacimiento', 'cbuCvu'];

function editableData(body = {}) {
  return Object.fromEntries(editableFields.filter((key) => Object.hasOwn(body, key)).map((key) => [key, body[key]]));
}

async function photoAvailable(url) {
  if (url === '') return true;
  const filename = managedPhotoPath(url);
  if (!filename) return false;
  try {
    return (await fs.stat(filename)).isFile();
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function cleanPreviousPhoto(url) {
  try {
    await removeUnusedPhoto(url);
  } catch (error) {
    console.error('Error limpiando fotografía anterior:', error.code || 'UNKNOWN');
  }
}

// Endpoint público: solo datos que pueden mostrarse en la landing.
router.get('/publicos', async (_req, res) => {
  try {
    res.set('Cache-Control','no-store');
    const items = await Profesional.find({ activo: true, publicarPerfil:true })
      .select('nombreApellido profesion fotoUrl -_id')
      .sort({ nombreApellido: 1 })
      .lean();
    res.json(items.map(({nombreApellido,profesion,fotoUrl})=>{
      // No devolver hosts, parámetros ni rutas arbitrarias de perfiles antiguos.
      let foto;
      if(fotoUrl) {
        try {
          const path=new URL(fotoUrl,'http://localhost').pathname;
          if(/^\/uploads\/[a-z0-9][a-z0-9_-]*\.(?:jpe?g|png|webp)$/i.test(path)) foto=path;
        } catch { /* Se muestra el avatar. */ }
      }
      return {nombreApellido,profesion,...(foto?{fotoUrl:foto}:fotoUrl?{fotoNoDisponible:true}:{})};
    }));
  } catch {
    res.status(500).json({ error: 'No se pudieron cargar los profesionales' });
  }
});

// LISTAR (admin)
router.get('/', auth, requireRole('admin'), async (req, res) => {
  const filter = req.query.includeInactive === 'true' ? {} : { activo: true };
  const items = await Profesional.find(filter).sort({ activo: -1, createdAt: -1 });
  res.json(items);
});

// OBTENER UNO (admin)
router.get('/:id', auth, requireRole('admin'), async (req, res) => {
  const item = await Profesional.findById(req.params.id);
  if (!item)
    return res.status(404).json({ error: 'Profesional no encontrado' });
  res.json(item);
});

// CREAR (admin)
router.post('/', auth, requireRole('admin'), async (req, res) => {
  try {
    const data = await profileData(Profesional, editableData(req.body), req.body);
    if (Object.hasOwn(data, 'fotoUrl') && !await photoAvailable(data.fotoUrl)) {
      return res.status(400).json({ error: 'Volvé a cargar una fotografía válida' });
    }
    const nuevo = await Profesional.create(data);
    res.status(201).json(nuevo);
  } catch (e) {
    if (e.code === 11000 && e.keyPattern?.dni) {
      return res.status(409).json({ error: 'Ya existe un profesional con ese DNI' });
    }
    operationFailure(res, e);
  }
});

// ACTUALIZAR (admin)
router.put('/:id', auth, requireRole('admin'), async (req, res) => {
  try {
    const data = await profileData(Profesional, editableData(req.body), req.body, req.params.id);
    const visibility = Object.hasOwn(req.body, 'publicarPerfil');
    if (visibility && typeof req.body.publicarPerfil !== 'boolean') {
      throw new OperationError(400, 'Revisá la opción de publicación.');
    }
    const filter = { _id: req.params.id };
    let previousPhoto;
    if (Object.hasOwn(data, 'fotoUrl')) {
      const current = await Profesional.findById(req.params.id).select('fotoUrl').lean();
      if (!current) return res.status(404).json({ error: 'Profesional no encontrado' });
      if (data.fotoUrl === current.fotoUrl) {
        delete data.fotoUrl;
      } else {
        if (!await photoAvailable(data.fotoUrl)) {
          return res.status(400).json({ error: 'Volvé a cargar una fotografía válida' });
        }
        previousPhoto = current.fotoUrl;
        filter.fotoUrl = previousPhoto ?? null;
      }
    }
    const save = (session) => Profesional.findOneAndUpdate(filter, { $set: data },
      { returnDocument: 'after', runValidators: true, session });
    const actualizado = visibility ? await transact(administrativeKey, async (session) => {
      const current = await Profesional.findById(req.params.id)
        .select('activo publicarPerfil updatedAt nombreApellido profesion').session(session).lean();
      if (!current) throw new OperationError(404, 'Profesional no encontrado');
      const publish = req.body.publicarPerfil;
      if (publish && !current.activo) {
        throw new OperationError(409, 'Reactivá al profesional antes de mostrarlo en la página principal.');
      }
      if (publish && Object.hasOwn(req.body, 'versionPerfil') &&
          (current.updatedAt?.toISOString() ?? null) !== req.body.versionPerfil) {
        throw new OperationError(409, 'El perfil cambió. Recargá la lista y revisá los datos antes de publicarlo.');
      }
      if (publish && ![data.nombreApellido ?? current.nombreApellido, data.profesion ?? current.profesion]
        .every(value => typeof value === 'string' && value.trim())) {
        throw new OperationError(400, 'Completá el nombre y la profesión antes de publicar.');
      }
      data.publicarPerfil = publish;
      const saved = await save(session);
      if (saved && publish !== (current.publicarPerfil === true)) {
        await recordAudit(session, req.user, publish ? 'publicacion_de_perfil' : 'retiro_de_perfil', 'profesionales', saved._id);
      }
      return saved;
    }) : await save(null);
    if (!actualizado && Object.hasOwn(filter, 'fotoUrl')) {
      return res.status(409).json({ error: 'La fotografía cambió mientras editabas. Recargá el perfil e intentá nuevamente.' });
    }
    if (!actualizado)
      return res.status(404).json({ error: 'Profesional no encontrado' });
    if (previousPhoto) await cleanPreviousPhoto(previousPhoto);
    res.json(actualizado);
  } catch (e) {
    operationFailure(res, e);
  }
});

const changeState = updateEntityState(Profesional, 'profesionales', administrativeKey);
router.patch('/:id/estado', auth, requireRole('admin'), (req, res) => changeState(req, res, req.body?.activo));
router.delete('/:id', auth, requireRole('admin'), (req, res) => changeState(req, res, false));

registerPermanent(router, 'profesionales', { afterDelete: (record) => cleanPreviousPhoto(record.fotoUrl) });

module.exports = router;
