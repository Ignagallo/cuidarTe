const Cobertura=require('../models/Cobertura');
const {localDate}=require('../utils/finanzas');
const fold=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
const {amounts}=require('../utils/saldo');
const {inspect}=require('./historicos');

async function list(query) {
  const annulments=query.vista==='anulaciones';
  const pending=!annulments && query.vista!=='registrados';
  const today=localDate();
  const rows=await Cobertura.find().lean();
  const historical=annulments?null:await inspect({rows});
  await Cobertura.populate(rows,[{path:'servicio',select:'tipoServicio cliente profesional estado referenciasHistoricas.tipoServicio',
    populate:[{path:'tipoServicio',select:'nombre'},{path:'cliente',select:'nombreApellido'},{path:'profesional',select:'nombreApellido'}]},{path:'pagos.admin',select:'nombre'}]);
  const civilDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/La_Rioja'});
  const all=[];
  let historicos=0,sobrepagos=0;
  for(const c of rows){
    const s=c.servicio;
    const {total,abonado,anulado,saldo}=amounts(c);
    const common={cobertura:c._id,servicio:s?._id,tipo:s?.tipoServicio?.nombre || s?.referenciasHistoricas?.tipoServicio?.nombre || 'Servicio histórico',tipoId:s?.tipoServicio?._id,
      cliente:s?.cliente?.nombreApellido,clienteId:s?.cliente?._id,profesional:s?.profesional?.nombreApellido,profesionalId:s?.profesional?._id,estado:s?.estado,saldo,anulado};
    if(annulments) {
      const a=c.anulacion;
      if(a) all.push({...common,_id:c._id,operacion:a.operacion,fecha:a.fecha,fechaFiltro:civilDate.format(a.fecha),
        cliente:a.cliente||common.cliente,tipo:a.prestacion||common.tipo,total:a.contratado,abonado:a.abonado,
        motivo:a.motivo,responsable:a.responsable||String(a.usuario),resultado:a.posterior,anterior:a.anterior});
      continue;
    }
    if(saldo<0) sobrepagos++;
    const overdue=!!c.vencimiento && c.vencimiento<today;
    if(pending && saldo>0) all.push({...common,_id:c._id,total,abonado,vencimiento:c.vencimiento,
      financiero:overdue?'Vencido':c.totalPagado?'Parcialmente abonado':'Impago',parcial:!!c.totalPagado,vencido:overdue,fechaFiltro:c.vencimiento});
    for(const [index,p] of (c.pagos || []).entries()){
      const state=historical.states.get(String(c._id)+'/'+index);
      const m=state.move;
      if(state.status==='pendiente') historicos++;
      if(pending) continue;
      const id=p._id || String(c._id)+'-'+(index+1);
      const caja=state.box?.numero;
      all.push({...common,_id:id,operacion:p.operacion || m?.operacion || (p._id?String(p._id):'Sin registrar'),fecha:state.date,
        pagoOriginal:p._id,movimiento:m?._id||p.movimiento,nota:p.nota,referencia:p.referencia,registro:state.registro,regularizado:state.regularizado,
        estadoHistorico:state.status,detalleRevision:state.reason,origenHistorico:p.movimiento?'Con movimiento':m?'Coincidencia por operación':'Sin movimiento',
        fechaFiltro:state.date?civilDate.format(state.date):null,
        monto:state.amount,medio:p.medio||m?.medio||'Sin informar',posterior:p.saldoPosteriorCentavos,
        responsable:p.responsable||m?.responsable||p.admin?.nombre,caja,
        situacion:state.label});
    }
  }
  const options={};
  for(const key of ['cliente','profesional','tipo','medio']) {
    const entries=all.filter(row=>row[key]).map(row=>[String(row[key+'Id']||row[key]),row[key]]);
    options[key]=Array.from(new Map(entries)).sort((a,b)=>a[1].localeCompare(b[1],'es'));
  }
  const byService = new Map();
  for (const row of all) {
    if (!row.servicio) continue;
    const id = String(row.servicio);
    byService.set(id, [row.tipo, row.cliente, id.slice(-6)].filter(Boolean).join(' · '));
  }
  options.servicio = Array.from(byService).sort((a,b)=>a[1].localeCompare(b[1],'es'));
  const filtered=all.filter(row=>{
    if (query.sobrepagos==='1' && row.saldo>=0) return false;
    if (query.servicio && String(row.servicio)!==query.servicio) return false;
    if (query.desde && (!row.fechaFiltro||row.fechaFiltro<localDate(query.desde))) return false;
    if (query.hasta && (!row.fechaFiltro||row.fechaFiltro>localDate(query.hasta))) return false;
    if (['cliente','profesional','tipo','medio','estado','situacion'].some(key=>query[key] && query[key]!==String(row[key+'Id']||row[key]))) return false;
    if (query.q && !fold([row.tipo,row.cliente,row.profesional,row.operacion,row.responsable,row.medio,row.motivo].join(' ')).includes(fold(query.q))) return false;
    const f=query.financiero;
    if (f==='vencidas') return row.vencido;
    if (f==='impago-no-vencido'||f==='parcial-no-vencido') return !row.vencido && row.parcial===f.startsWith('parcial');
    if (f==='impago'||f==='parcial') return row.parcial===(f==='parcial');
    return true;
  });
  filtered.sort((a,b)=>pending?Number(b.vencido)-Number(a.vencido)||Number(a.parcial)-Number(b.parcial)||(a.vencimiento||'z').localeCompare(b.vencimiento||'z'):new Date(b.fecha)-new Date(a.fecha));
  return {items:filtered,options,historicos,sobrepagos};
}
async function history(){
  const {items}=await list({vista:'registrados'});
  const groups=[];
  for(const status of ['anterior','vinculado','pendiente']){
    const rows=items.filter(p=>p.estadoHistorico===status);
    if(!rows.length) continue;
    const total=rows.some(p=>p.monto==null)?null:rows.reduce((sum,p)=>sum+p.monto,0);
    if(total!==null&&!Number.isSafeInteger(total)) throw new (require('../utils/operaciones').OperationError)(409,'Importes pendientes de revisión.');
    const dates=rows.map(p=>p.fechaFiltro).filter(Boolean).sort();
    const title={anterior:'Registro histórico — Anterior al sistema de caja',vinculado:'Pagos vinculados a cierres existentes',pendiente:'Pendientes de regularización'}[status];
    groups.push({status,title,total,cantidad:rows.length,desde:dates.length===rows.length?dates[0]:null,
      hasta:dates.length===rows.length?dates.at(-1):null,rows});
  }
  return groups;
}
module.exports={list,history};
