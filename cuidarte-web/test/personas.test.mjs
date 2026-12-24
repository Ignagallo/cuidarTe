import test from 'node:test';
import assert from 'node:assert/strict';
import { documentLabel, birthError, displayName } from '../lib/personas.mjs';

test('CAM-014 conserva ceros, documentos especiales, nombres y edad calendario',()=>{
  assert.equal(documentLabel({dni:'00123456'}),'00.123.456');
  assert.equal(documentLabel({dni:'00123456',tipoIdentificacion:'Pasaporte'}),'00123456');
  assert.equal(displayName({nombreApellido:'MARÍA DEL PILAR'}),'María del Pilar');
  assert.equal(displayName({nombreApellido:'ABC SRL',tipoPersona:'juridica'}),'ABC SRL');
  assert.ok(birthError('2025-02-29','2026-04-10'));
  assert.equal(birthError('1916-02-29','2027-02-28'),'');
  assert.ok(birthError('1916-02-29','2027-03-01'));
});
