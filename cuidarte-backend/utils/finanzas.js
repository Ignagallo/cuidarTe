const { createHash } = require('node:crypto');
const mongoose = require('mongoose');
const { Movimiento, CuentaFinanciera, CierreFinanciero } = require('../models/Finanzas');
const { OperationError } = require('./operaciones');

const dateFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/La_Rioja', dateStyle: 'short' });
const financeKey = 'operaciones-financieras';

function centavos(value, { zero = false } = {}) {
  const source = typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';
  const match = /^(\d{1,12})(?:[.,](\d{1,2}))?$/.exec(source);
  if (!match) throw new OperationError(400, 'Indicá un importe válido con hasta dos decimales.');
  const amount = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  if (amount === 0 && !zero) throw new OperationError(400, 'El importe debe ser mayor a cero.');
  return amount;
}

function localDate(value = dateFormatter.format(new Date())) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new OperationError(400, 'Fecha inválida.');
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new OperationError(400, 'Fecha inválida.');
  }
  return value;
}

function parseBooking(body, optionalAccount = false) {
  const { operacion, cuenta, monto, fecha, medio } = body || {};
  if (typeof operacion !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(operacion)) {
    throw new OperationError(400, 'La operación necesita un identificador válido para evitar duplicados.');
  }
  if ((!optionalAccount || cuenta) && !mongoose.isObjectIdOrHexString(cuenta)) throw new OperationError(400, 'Seleccioná una cuenta financiera.');
  return { operacion, cuenta, montoCentavos: centavos(monto), fecha: localDate(fecha), medio: typeof medio === 'string' ? medio.trim().slice(0, 80) : '' };
}

async function ensureOpen(fecha, session) {
  if (await CierreFinanciero.exists({ periodo: fecha.slice(0, 7), cerrado: true }).session(session)) {
    throw new OperationError(409, 'El período está cerrado.');
  }
}

async function ensureAccount(cuenta, session) {
  if (!await CuentaFinanciera.exists({ _id: cuenta, activa: true }).session(session)) {
    throw new OperationError(400, 'La cuenta financiera seleccionada no está activa.');
  }
}

function fingerprint(...parts) {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

async function findBooking(operacion, huella, session) {
  const existing = await Movimiento.find({ operacion }).select('+huella').session(session).lean();
  if (existing.some((item) => item.huella !== huella)) {
    throw new OperationError(409, 'El identificador de operación ya se usó con otros datos.');
  }
  return existing;
}

function bookingData(data, user, movement) {
  const { operacion, cuenta, montoCentavos, fecha, medio } = data;
  return { operacion, cuenta, montoCentavos, fecha, medio, periodo: fecha.slice(0, 7), autor: user._id, ...movement };
}

module.exports = { centavos, localDate, financeKey, parseBooking, ensureOpen, ensureAccount, fingerprint, findBooking, bookingData };
