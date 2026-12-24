const mongoose = require('mongoose');
const Auditoria = require('../models/Auditoria');
const BloqueoOperacion = require('../models/BloqueoOperacion');

function stubTransaction(mock) {
  const session = { test: true };
  mock.method(mongoose.connection, 'transaction', async (work) => work(session));
  mock.method(BloqueoOperacion, 'updateOne', async () => ({ modifiedCount: 1 }));
  return mock.method(Auditoria, 'create', async (items) => items);
}

function query(resolve) {
  return {
    session() { return this; },
    lean() { return this; },
    then(resolveValue, rejectValue) { return Promise.resolve().then(resolve).then(resolveValue, rejectValue); },
  };
}

module.exports = { stubTransaction, query };
