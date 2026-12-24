const { Caja, Movimiento } = require('../models/Finanzas');
const { OperationError, recordAudit, transact } = require('../utils/operaciones');
const { financeKey, parseBooking, findBooking, fingerprint, bookingData, localDate } = require('../utils/finanzas');

const means=['Efectivo','Transferencia','Cheque'];
const clean = (text='',max=300) => {
  if (typeof text!=='string' || text.trim().length>max) throw new OperationError(400,'Revisá la extensión del texto.');
  return text.trim();
};
function entryData(body) {
  const data = parseBooking({operacion:body?.operacion, medio:body?.medio, monto:body?.monto},true);
  if (!means.includes(data.medio)) throw new OperationError(400,'Elegí efectivo, transferencia o cheque.');
  return {...data, referencia:clean(body.referencia,100), observaciones:clean(body.nota)};
}
async function open(session,user) {
  const active=await Caja.findOne({abierta:true}).session(session);
  if (active) return active;
  const last=await Caja.findOne().sort({numero:-1}).session(session);
  const [created]=await Caja.create([{numero:(last?.numero||0)+1,abiertoPor:user._id,responsableApertura:user.nombre}],{session});
  await recordAudit(session,user,'apertura_caja','cajas',created._id);
  return created;
}
async function ensureBox(user) {
  try { return await transact(financeKey,session=>open(session,user)); }
  catch (error) {
    if(error.code!==11000) throw error;
    return transact(financeKey,session=>open(session,user));
  }
}
async function stamp(session,user,data={}) {
  const box=await open(session,user);
  return {caja:box._id,numeroCaja:box.numero,responsable:user.nombre,referencia:data.referencia,observaciones:data.observaciones};
}
function totals(moves) {
  const zero=()=>({ingresos:0,egresos:0,neto:0,cantidad:0});
  const map=new Map(means.map(name=>[name,zero()]));
  const result=zero();
  for(const move of moves){
    const name=move.medio || 'Sin informar';
    if(!map.has(name)) map.set(name,zero());
    for(const row of [map.get(name),result]) {
      row[move.sentido==='ingreso'?'ingresos':'egresos']+=move.montoCentavos;
      row.neto=row.ingresos-row.egresos;
      row.cantidad++;
      if (![row.ingresos,row.egresos,row.neto].every(Number.isSafeInteger)) throw new OperationError(409,'Los totales superan el límite admitido.');
    }
  }
  return {...result,medios:Array.from(map,([medio,values])=>({medio,...values}))};
}
async function detail(box,session) {
  // Fields shown in closed documents are copied into each immutable entry when booked.
  const movimientos=await Movimiento.find({caja:box._id}).select('-__v -comprobante -conciliadoEn -conciliadoPor -updatedAt')
    .sort({createdAt:1,_id:1}).session(session).lean();
  return {...box.toObject(),movimientos,resumen:box.abierta?totals(movimientos):box.resumen};
}
async function current(user) {
  return transact(financeKey,async session=>detail(await open(session,user),session));
}
async function closed(id) {
  const box=await Caja.findOne({_id:id,abierta:false});
  if(!box) throw new OperationError(404,'Cierre no encontrado.');
  return detail(box,null);
}
async function close(user,id,body) {
  if(body?.confirmar!==true) throw new OperationError(400,'Confirmá el cierre.');
  return transact(financeKey,async session=>{
    const box=await Caja.findOne({_id:id,abierta:true}).session(session);
    if(!box) throw new OperationError(409,'La caja ya se cerró. Actualizá la vista.');
    const {resumen}=await detail(box,session);
    if(resumen.cantidad!==body.cantidad) throw new OperationError(409,'Cambió la caja. Revisá los movimientos antes de confirmar.');
    box.set({abierta:false,cierre:new Date(),cerradoPor:user._id,responsableCierre:user.nombre,
      observaciones:clean(body.observaciones,500),resumen,versionDocumento:1});
    await box.save({session});
    await recordAudit(session,user,'cierre_caja','cajas',box._id);
    const next=await open(session,user);
    return {cerrada:box,actual:next};
  });
}
async function expense(user,body) {
  const data=entryData(body);
  const concepto=clean(body.concepto,160);
  if (!concepto) throw new OperationError(400,'Ingresá el concepto del egreso.');
  const huella=fingerprint('gasto',user._id,concepto,data.montoCentavos,data.medio,data.referencia,data.observaciones);
  return transact(financeKey,async session=>{
    const [existing]=await findBooking(data.operacion,huella,session);
    if(existing) return existing._id;
    const [row]=await Movimiento.create([bookingData({...data,fecha:localDate()},user,{
      ...await stamp(session,user,data),huella,origen:'gasto',sentido:'egreso',concepto
    })],{session});
    await recordAudit(session,user,'egreso_caja','finanzas',row._id);
    return row._id;
  });
}
module.exports={entryData,stamp,current,closed,close,expense,ensureBox,totals};
