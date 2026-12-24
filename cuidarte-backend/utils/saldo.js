const {centavos} = require('./finanzas');
const {OperationError} = require('./operaciones');

function amounts(coverage) {
  const total = centavos(coverage.totalServicio, {zero:true});
  const abonado = centavos(coverage.totalPagado ?? 0, {zero:true});
  const anulado = coverage.anulacion?.centavos ?? 0;
  if (!Number.isSafeInteger(anulado) || anulado < 0) throw new OperationError(409, 'Anulación pendiente de revisión.');
  return {total, abonado, anulado, saldo:total - abonado - anulado};
}

function requireEditable(coverage) {
  if (coverage?.anulacion) throw new OperationError(409, 'Saldo anulado. La operación requiere una revisión administrativa.');
}

function paidCents(coverage) {
  const paid = (coverage.pagos || []).filter(p => !p.anulado)
    .reduce((sum,p) => sum + centavos(p.monto, {zero:true}), 0);
  if (!Number.isSafeInteger(paid)) throw new OperationError(409,'Revisá la suma de los cobros.');
  return paid;
}

function verifiedPaid(coverage) {
  const paid=paidCents(coverage);
  if (paid !== amounts(coverage).abonado) {
    throw new OperationError(409, 'El historial y el total pagado requieren revisión.');
  }
  return paid;
}
module.exports = {amounts, requireEditable, paidCents, verifiedPaid};
