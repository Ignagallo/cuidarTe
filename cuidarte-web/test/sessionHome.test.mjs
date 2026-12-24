import test from 'node:test';
import assert from 'node:assert/strict';
import {sessionHome} from '../lib/sessionHome.mjs';

test('CAM-010 inicio del rol efectivo y contraseña temporal', () => {
  for (const [rol,route] of Object.entries({admin:'/admin',superadmin:'/admin',profesional:'/profesional',cliente:'/cliente'})) {
    assert.equal(sessionHome({rol}),route);
    assert.equal(sessionHome({rol,requiereCambioPassword:true}),'/cambiar-password');
  }
  for (const user of [null,{}, {rol:'constructor'}, {nombre:'Super Admin'}]) assert.equal(sessionHome(user),'/login');
});
