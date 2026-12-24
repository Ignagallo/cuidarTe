const { OperationError } = require('./operaciones');

function features() { return { honorarios: process.env.FEATURE_HONORARIOS === 'true' }; }

function requireHonorarios(type) {
  if (type === 'honorario' && !features().honorarios) throw new OperationError(403, 'La gestión de honorarios está deshabilitada.');
}

function obligationTypeFilter(type) {
  requireHonorarios(type);
  if (['honorario', 'gasto', 'proveedor'].includes(type)) return { tipo: type };
  if (!features().honorarios || type === 'otras') return { tipo: { $ne: 'honorario' } };
  return {};
}

function advanced() { return process.env.FEATURE_FINANZAS_AVANZADAS === 'true'; }
module.exports = { advanced, features, requireHonorarios, obligationTypeFilter };
