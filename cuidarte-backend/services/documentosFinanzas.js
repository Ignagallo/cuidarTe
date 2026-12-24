const {buildExcel,buildPDF}=require('../utils/documentos');
const {OperationError}=require('../utils/operaciones');
const argentina = new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/La_Rioja',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const when=value=>value?argentina.format(new Date(value)):'—';
const currency=new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'});
const money=value=>currency.format(value/100);
const format='¤ #,##0.00';
const table=filas=>({tipo:'tabla',filas});
const heading=texto=>({tipo:'subtitulo',texto});

async function send(res,ext,name,excel,pdf) {
  if(!['pdf','xlsx'].includes(ext)) throw new OperationError(400,'Formato inválido.');
  res.attachment(name+'.'+ext);
  res.send(ext==='pdf'?await buildPDF(pdf):await buildExcel(excel));
}

async function ticket(res,ext,box) {
  const {resumen:r,movimientos:rows}=box;
  const titulo='Cierre de caja N.º '+box.numero;
  const headers=['Fecha y hora','Concepto','Cliente y servicio','Medio','Importe','Responsable','Observaciones'];
  const line=m=>[when(m.createdAt),m.concepto,m.prestacion||'—',m.medio||'Sin informar',money(m.montoCentavos),m.responsable,[m.referencia,m.observaciones].filter(Boolean).join(' · ')];
  const bloques=[];
  for (const [label,dir] of [['Ingresos','ingreso'],['Egresos','egreso']]) {
    const group=rows.filter(m=>m.sentido===dir);
    if(group.length) bloques.push(heading(label),table([headers,...group.map(line)]));
  }
  bloques.push(heading('Resumen por medio de pago'),table([['Medio','Ingresos','Egresos','Neto'],
    ...r.medios.map(m=>[m.medio,money(m.ingresos),money(m.egresos),money(m.neto)]),
    ['Total',money(r.ingresos),money(r.egresos),money(r.neto)]]),
    {tipo:'negrita',texto:r.cantidad+' movimientos · Flujo neto '+money(r.neto)},
    {tipo:'parrafo',texto:'Observaciones del cierre · '+(box.observaciones||'—')});
  const columns=['Sentido',...headers,'Operación'];
  await send(res,ext,'cierre-'+box.numero,{
    titulo,columnas:columns.map((header,key)=>({header,key,width:24,format:key===5?format:undefined})),
    filas:rows.map(m=>{ const values=[m.sentido,...line(m),m.operacion]; values[5]=m.montoCentavos/100; return values; }),
    totales:['Flujo neto',null,null,null,null,r.neto/100]
  },{titulo,bloques,firma:'Firma del responsable',fechaDocumento:box.cierre,pie:'Cuidarte · Caja '+box.numero+' · v'+box.versionDocumento+' · Documento interno sin valor fiscal',
    detalles:['Apertura · '+when(box.apertura)+' · '+box.responsableApertura,'Cierre · '+when(box.cierre)+' · '+box.responsableCierre]});
}

async function payments(res,ext,rows,view) {
  const annulments=view==='anulaciones';
  const pending=!annulments && view!=='registrados';
  const titulo=annulments?'Anulaciones de saldo':pending?'Pagos pendientes':'Pagos registrados';
  const columns=annulments?['Operación','Fecha y hora','Cliente','Servicio','Contratado','Cobrado','Anulado','Motivo','Responsable','Estado']:pending?['Servicio','Cliente','Profesional','Estado','Total','Abonado','Pendiente','Vencimiento','Pago']:
    ['Operación','Fecha y hora','Cliente','Servicio','Profesional','Importe','Medio','Saldo posterior','Responsable','Caja','Estado'];
  const values=rows.map(m=>annulments?[m.operacion,when(m.fecha),m.cliente,m.tipo,m.total,m.abonado,m.anulado,m.motivo,m.responsable,m.resultado==='anulado'?'Anulado':'Cerrado con anulación']:pending?[m.tipo,m.cliente,m.profesional,m.estado,m.total,m.abonado,m.saldo,m.vencimiento?.split('-').reverse().join('/'),m.financiero]:
    [m.operacion,when(m.fecha),m.cliente,m.tipo,m.profesional,m.monto,m.medio,m.posterior,m.responsable,m.caja,m.situacion]);
  const amounts=pending||annulments?[4,5,6]:[5,7];
  const pdfRows=values.map(row=>row.map((v,i)=>v==null?'—':amounts.includes(i)?money(v):String(v)));
  const filas=values.map(row=>row.map((v,i)=>v!=null&&amounts.includes(i)?v/100:v));
  await send(res,ext,annulments?'anulaciones':pending?'pendientes':'registrados',{titulo,filas,columnas:columns.map((header,key)=>({header,key,width:24,format:amounts.includes(key)?format:undefined}))},
    {titulo,horizontal:true,bloques:[table([columns,...pdfRows])]});
}
async function history(res,ext,group){
  const headers=['Fecha original','Cliente','Servicio','Medio','Importe','Responsable','Estado','Caja','Origen','ID original'];
  const values=group.rows.map(p=>[p.fecha?when(p.fecha):'Sin registrar',p.cliente,p.tipo,p.medio==='Sin informar'?'Sin registrar':p.medio,p.monto==null?null:p.monto/100,
    p.responsable,p.situacion,p.caja||'—',p.origenHistorico,p.pagoOriginal?.toString()||'Sin registrar'].map(v=>v??'Sin registrar'));
  const titulo=group.title;
  const period=group.desde?[group.desde,group.hasta].map(d=>d.split('-').reverse().join('/')).join(' a '):'Sin determinar';
  await send(res,ext,'registro-'+group.status,{
    titulo,columnas:headers.map((header,key)=>({header,key,width:25,format:key===4?format:undefined})),
    filas:values,totales:['Total registrado',null,null,null,group.total==null?'Por verificar':group.total/100]
  },{titulo,horizontal:true,detalles:['Período · '+period,group.cantidad+' pagos · Total registrado '+(group.total==null?'por verificar':money(group.total))],
    bloques:[table([headers,...values.map((row,i)=>row.map((v,k)=>k===4&&group.rows[i].monto!=null?money(group.rows[i].monto):String(v)))])],
    pie:'Cuidarte · Consulta histórica · No constituye un cierre de caja'});
}
module.exports={ticket,payments,history};
