const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const mongoose=require('mongoose');
const {inspect,apply}=require('../services/historicos');

module.exports=async function historical({admin,customer,client,professional,request,raw}){
  const {Caja,Movimiento,Servicio,Cobertura,Auditoria,TipoServicio,CuentaFinanciera}=mongoose.models;
  const type=await TipoServicio.create({nombre:'Servicio sintético'});
  const s=await Servicio.create({cliente:client._id,profesional:professional._id,tipoServicio:type._id,
    fechaInicio:'2020-01-01',estado:'finalizado',horaInicio:'10:00',horaFin:'11:00',diasSemana:[3],importe:100});
  const id=()=>new mongoose.Types.ObjectId();
  const coverage=id();
  const [closed,open]=await Caja.create([
    {numero:1,abierta:false,apertura:new Date('2024-01-01'),cierre:new Date('2024-01-31'),abiertoPor:admin._id,
      responsableApertura:'Prueba',responsableCierre:'Prueba',resumen:{ingresos:2000,egresos:0,neto:2000,cantidad:2,medios:[]}},
    {numero:2,abierta:true,apertura:new Date('2024-02-01'),abiertoPor:admin._id}
  ]);
  const [old,paid,live,missing]=await Movimiento.create([null,closed,open,closed].map(box=>({
    operacion:randomUUID(),origen:'cobertura',origenId:coverage,autor:admin._id,sentido:'ingreso',huella:randomUUID(),
    fecha:'2024-01-05',periodo:'2024-01',medio:'Efectivo',caja:box?._id,numeroCaja:box?.numero,montoCentavos:1000
  })));
  const payment={fecha:new Date('2022-05-05'),monto:10,admin:admin._id};
  const dup={...payment,fecha:new Date('2022-05-03')};
  const pagos=[payment,{...payment,_id:id(),movimiento:old._id},
    {...payment,_id:id(),movimiento:paid._id},{...payment,_id:id(),movimiento:live._id},
    {...payment,_id:id(),operacion:missing.operacion},{...payment,_id:id(),anulado:true},
    {...payment,_id:id(),fecha:null,monto:null},{...payment,_id:id(),movimiento:id()},dup,dup];
  await Cobertura.collection.insertOne({_id:coverage,servicio:s._id,totalServicio:80,totalPagado:90,estado:'pago',pagos});
  const original=async()=>Promise.all([Cobertura,Servicio,Caja,Movimiento,CuentaFinanciera].map(m=>m.find().sort({_id:1}).lean()));
  const snapshot=await original();
  const print=async()=>Buffer.from(await (await raw(admin,'/finanzas/cajas/'+closed._id+'/pdf')).arrayBuffer());
  const pdf=await print();
  const before=await inspect();
  assert.equal(before.stats.paraAgrupar,2);
  assert.equal(before.stats.paraVincular,1);
  assert.equal(before.stats.abierta,1);
  assert.equal(before.stats.cerrada,1);
  assert.equal(before.stats.revisionManual,4);
  assert.equal((await request(admin,'/resumen')).body.cobrosHistoricos,7);
  assert.equal(await Auditoria.countDocuments(),0);
  await assert.rejects(apply('obsoleto'),{status:409});
  const results=await Promise.all([apply(before.plan),apply(before.plan)]);
  assert.deepEqual(results.map(r=>r.insertados).sort(),[0,3]);
  assert.equal((await apply(before.plan)).insertados,0);
  assert.equal(await Auditoria.countDocuments({accion:'regularizacion_historica'}),3);
  const after=await inspect();
  assert.equal(after.stats.registrados,2);
  assert.equal(after.stats.vinculados,1);
  assert.equal(after.stats.pendientes,4);
  assert.equal((await request(customer,'/finanzas/historicos')).status,403);
  const history=(await request(admin,'/finanzas/historicos')).body;
  const [group,bound,manual]=history;
  assert.equal(group.total,2000);
  assert.equal(group.cantidad,2);
  assert.equal(group.desde,'2022-05-04');
  assert.equal(group.rows.find(p=>!p.pagoOriginal).medio,'Sin informar');
  assert.equal(bound.rows[0].caja,closed.numero);
  assert.equal(bound.rows[0].movimiento,String(missing._id));
  const detail=(await request(admin,'/finanzas/cajas/'+closed._id)).body;
  assert.deepEqual(detail.movimientos.filter(m=>m.regularizado).map(m=>m._id),[String(missing._id)]);
  assert.equal(manual.cantidad,4);
  assert.equal(manual.total,null);
  assert.equal((await request(admin,'/resumen')).body.cobrosHistoricos,4);
  const registered=(await request(admin,'/finanzas/pagos?vista=registrados')).body;
  assert.equal(registered.historicos,4);
  assert.equal(registered.items.length,10);
  assert.equal(registered.sobrepagos,1);
  for(const ext of ['pdf','xlsx']){
    const res=await raw(admin,'/finanzas/historicos/anterior/'+ext);
    assert.equal(res.status,200);
    assert.equal(Buffer.from(await res.arrayBuffer()).subarray(0,2).toString(),ext==='pdf'?'%P':'PK');
  }
  assert.ok((await print()).equals(pdf));
  assert.deepEqual(await original(),snapshot);
};
