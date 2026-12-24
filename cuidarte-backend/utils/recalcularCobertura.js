const {requireEditable,paidCents}=require('./saldo');
const {centavos}=require('./finanzas');

module.exports = function recalcularCobertura(cobertura) {
  requireEditable(cobertura);
  const totalCentavos=paidCents(cobertura);
  const contratado=centavos(cobertura.totalServicio,{zero:true});
  cobertura.totalPagado = totalCentavos / 100;

  if (totalCentavos <= 0) cobertura.estado = "impago";
  else if (totalCentavos < contratado) cobertura.estado = "parcial";
  else cobertura.estado = "pago";
};
