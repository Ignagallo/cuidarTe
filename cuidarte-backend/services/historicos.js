const Cobertura=require('../models/Cobertura');
const Servicio=require('../models/Servicio');
const {Caja,Movimiento}=require('../models/Finanzas');
const Auditoria=require('../models/Auditoria');
const {financeKey,centavos,fingerprint}=require('../utils/finanzas');
const {OperationError,transact}=require('../utils/operaciones');

const action='regularizacion_historica';
const labels={anulado:'Anulado',abierta:'Caja abierta',cerrada:'Caja cerrada',
  anterior:'Registro histórico',vinculado:'Vinculado a cierre',pendiente:'Pendiente de regularización'};
const same=(a,b)=>a!=null && b!=null && String(a)===String(b);
const byId=rows=>new Map(rows.map(row=>[String(row._id),row]));
const validDate=value=>value instanceof Date && Number.isFinite(value.getTime());

async function inspect({session=null,rows,cutoff}={}){
  const coverages=rows||await Cobertura.find().select('servicio pagos').session(session).lean();
  const services=byId(await Servicio.find().select('cliente referenciasHistoricas.cliente').session(session).lean());
  const boxes=await Caja.find().select('numero apertura cierre abierta').sort({apertura:1}).session(session).lean();
  const first=boxes[0]?.apertura;
  if(cutoff && (!validDate(cutoff)||cutoff>new Date()||first && cutoff>first))
    throw new OperationError(400,'Corte inválido o posterior a la primera apertura.');
  const limit=cutoff||first;
  const cash=byId(boxes);
  const moves=await Movimiento.find({origen:'cobertura',sentido:'ingreso'})
    .select('operacion origenId montoCentavos medio caja numeroCaja responsable').session(session).lean();
  const byMove=byId(moves);
  const byOperation=new Map(moves.map(m=>[m.operacion,m]));
  const previous=await Auditoria.find({accion:action}).select('operacion +huella historico').session(session).lean();
  const recorded=new Map(previous.map(r=>[r.operacion,r]));
  const references=new Map();
  const increment=k=>references.set(k,1+(references.get(k)||0));
  const list=[];
  for(const c of coverages) for(const [index,p] of (c.pagos||[]).entries()){
    const service=services.get(String(c.servicio));
    const linked=p.movimiento?byMove.get(String(p.movimiento)):p.operacion?byOperation.get(p.operacion):null;
    let amount;
    try {amount=centavos(p.monto,{zero:true});} catch (err) {if(!(err instanceof OperationError)) throw err;amount=null;}
    // Sin _id usar una huella estable, nunca el número de fila ni un ObjectId inventado.
    const fallback=fingerprint(c._id,p.fecha,p.monto,p.admin,p.medio,p.referencia);
    const key='historico-'+fingerprint(c._id,p._id||fallback);
    const signature=fingerprint(c._id,c.servicio,p._id,p.movimiento,p.operacion,p.caja,p.numeroCaja,fallback);
    increment(key);
    if(linked) increment(String(linked._id));
    list.push({c,p,index,key,signature,amount,service,linked});
  }
  const candidates=[];
  const stats={pagos:list.length,anulados:0,sinMovimiento:0,conMovimientoSinCaja:0,abierta:0,cerrada:0,
    registrados:0,vinculados:0,paraAgrupar:0,paraVincular:0,pendientes:0,revisionManual:0,sinId:0,sinMedio:0};
  const affected=new Set();
  const states=new Map();
  for(const {c,p,index,key,signature,amount,service,linked:m} of list){
    const box=cash.get(String(m?.caja));
    const old=recorded.get(key);
    let status='pendiente', reason='';
    const validMovement=m && same(m.origenId,c._id) && amount===m.montoCentavos &&
      (!p.operacion||p.operacion===m.operacion) && (!p.medio||!m.medio||p.medio===m.medio) &&
      references.get(String(m._id))===1;
    const medium=p.medio||(validMovement?m.medio:undefined);
    const consistentBox=validMovement && box && (!p.caja||same(p.caja,box._id)) &&
      [p.numeroCaja,m?.numeroCaja].every(n=>n==null||n===box.numero);
    if(p.anulado) {status='anulado';stats.anulados++;}
    else {
      if(!p._id) stats.sinId++;
      if(!medium) stats.sinMedio++;
      if(!p.movimiento){stats.sinMovimiento++;affected.add(String(c._id));}
      else if(m&&!m.caja) stats.conMovimientoSinCaja++;
      if(!service||!amount||references.get(key)!==1) reason='Identidad o importe a revisar';
      else if(p.fecha!=null&&!validDate(p.fecha)) reason='Revisar la fecha original';
      else if((p.movimiento||m)&&!validMovement) reason='Movimiento inconsistente o repetido';
      else if((m?.caja||p.caja||p.numeroCaja!=null||m?.numeroCaja!=null)&&!consistentBox) reason='Referencia de caja sin verificar';
      else if(old && old.huella!==signature) reason='El original cambió después de la regularización';
      else if(box?.abierta===true) {
        if(p.movimiento){status='abierta';stats.abierta++;}
        else reason='Operación sin vínculo en caja abierta';
      } else if(box && (box.abierta!==false||!validDate(box.cierre))) reason='Cierre no confirmado';
      else if(box && p.movimiento) {status='cerrada';stats.cerrada++;}
      else if(old){
        if(old.historico?.clase==='vinculado' && same(old.historico.caja,box?._id) && same(old.historico.movimiento,m?._id)){
          status='vinculado';stats.vinculados++;
        } else if(old.historico?.clase==='anterior' && !box) {status='anterior';stats.registrados++;}
        else reason='Revisar el vínculo anterior';
      } else if(!box && (!validDate(limit)||!validDate(p.fecha)||p.fecha>=limit)) reason='Antigüedad sin acreditar';
      else {
        // Sólo se enlaza por una operación exacta, nunca por similitud de fecha o importe.
        const clase=box?'vinculado':'anterior';
        stats[box?'paraVincular':'paraAgrupar']++;
        const criterio=box?'Operación coincidente con ingreso de cierre':'Fecha anterior a '+limit.toISOString();
        candidates.push({operacion:key,huella:signature,accion:action,actor:'000000000000000000000000',rol:'sistema',
          entidad:'coberturas',entidadId:c._id,cobertura:c._id,servicio:c.servicio,motivo:criterio,
          historico:{clase,criterio,pago:p._id,cliente:service.cliente||service.referenciasHistoricas?.cliente?.id,
            administrador:p.admin,fechaOriginal:p.fecha,importeCentavos:amount,medio:medium,
            movimiento:m?._id,caja:box?._id,operacionOriginal:p.operacion||m?.operacion}});
        reason=criterio;
      }
      if(status==='pendiente') stats.pendientes++;
    }
    states.set(String(c._id)+'/'+index,{status,label:labels[status],reason,amount,date:validDate(p.fecha)?p.fecha:null,move:validMovement?m:null,box:consistentBox?box:null,
      regularizado:status==='anterior'||status==='vinculado',original:p._id,registro:old?._id});
  }
  stats.coberturasSinMovimiento=affected.size;
  stats.revisionManual=stats.pendientes-candidates.length;
  candidates.sort((a,b)=>a.operacion.localeCompare(b.operacion));
  return {states,stats,candidates,plan:fingerprint('CAM-045',Cobertura.db.name,candidates)};
}

async function apply(plan,cutoff){
  const start=await inspect({cutoff});
  if(!start.candidates.length) return {insertados:0,...start.stats};
  return transact(financeKey,async session=>{
    const next=await inspect({session,cutoff});
    if(!next.candidates.length) return {insertados:0,...next.stats};
    if(plan!==next.plan) throw new OperationError(409,'Cambió el lote. Repetí la simulación.');
    await Auditoria.insertMany(next.candidates,{session,ordered:true});
    const after=await inspect({session,cutoff});
    if(after.candidates.length || after.stats.pendientes!==next.stats.revisionManual) throw new OperationError(409,'No se pudo verificar el lote.');
    return {insertados:next.candidates.length,...after.stats};
  });
}
module.exports={inspect,apply};
