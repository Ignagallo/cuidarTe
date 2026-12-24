const mongoose = require('mongoose');
const Cobertura = require('../models/Cobertura');
const { Movimiento } = require('../models/Finanzas');
const Servicio = require('../models/Servicio');
const { loadEnvironment, connectChecked } = require('../utils/environment');

async function review() {
  const rows = await Cobertura.find().lean();
  const moves = new Map((await Movimiento.find().select('medio numeroCaja montoCentavos origenId').lean()).map(m=>[String(m._id),m]));
  const services = new Set((await Servicio.distinct('_id')).map(String));
  const report = {version:1,simulacion:true,escrituras:0,coberturas:rows.length,pagos:0,anulados:0,vigentesSinMovimiento:0,
    conMovimiento:0,sinFecha:0,sinMedio:0,sinServicio:0,sinId:0,referenciasInvalidas:0,posiblesDuplicados:0,sobrepagos:0,totalVigenteCentavos:0};
  const seen=new Set();
  for (const row of rows) {
    if(row.totalServicio<row.totalPagado) report.sobrepagos++;
    for (const p of row.pagos) {
      const move=moves.get(String(p.movimiento));
      report.pagos++;
      if (p.anulado) report.anulados++;
      else {
        report.totalVigenteCentavos+=Math.round(p.monto*100);
        if (!move) report.vigentesSinMovimiento++;
      }
      if (move) report.conMovimiento++;
      if (p.movimiento && (!move || String(move.origenId)!==String(row._id) || move.montoCentavos!==Math.round(p.monto*100))) report.referenciasInvalidas++;
      if (!p.fecha) report.sinFecha++;
      if (!p._id) report.sinId++;
      if (!services.has(String(row.servicio))) report.sinServicio++;
      const medium=p.medio||move?.medio;
      if (!medium) report.sinMedio++;
      const key=JSON.stringify([row.servicio,p.fecha,p.monto,medium]);
      if(seen.has(key)) report.posiblesDuplicados++;
      seen.add(key);
    }
  }
  return report;
}
if (require.main===module) (async()=>{
  const config=loadEnvironment({developmentOnly:true});
  if(!config.localDev || !process.argv.includes('--dry-run') || process.argv.includes('--aplicar')) throw Error();
  await connectChecked(mongoose,config);
  console.log(JSON.stringify(await review()));
})().catch(()=>{console.error('La revisión requiere desarrollo local y --dry-run.');process.exitCode=1;}).finally(()=>mongoose.disconnect());
module.exports={review};
