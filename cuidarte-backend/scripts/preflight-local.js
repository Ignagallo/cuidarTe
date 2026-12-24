// CAM-038. Diagnóstico local sin creación de esquemas, índices ni registros.
const {isDeepStrictEqual}=require('node:util');
const mongoose=require('mongoose');
const {loadEnvironment,connectChecked}=require('../utils/environment');
const {audit}=require('../utils/auditoriaLocal');
const {amounts,verifiedPaid}=require('../utils/saldo');
const {expiredFilter}=require('../services/cicloServicios');

async function inspectIndexes(db,models){
  const existing=new Set((await db.listCollections({}, {nameOnly:true}).toArray()).map(item=>item.name));
  const result={declarados:0,unicos:0,faltantes:[],conflictos:[],duplicados:[]};
  for(const model of Object.values(models)){
    const name=model.collection.name;
    const collection=db.collection(name);
    const indexes=existing.has(name)?await collection.indexes():[];
    for(const [key,options] of model.schema.indexes()){
      result.declarados++;
      const label=name+'.'+Object.keys(key).join('+');
      const expected=options.name||Object.entries(key).flat().join('_');
      const index=indexes.find(item=>item.name===expected||isDeepStrictEqual(Object.entries(item.key),Object.entries(key)));
      if(!index) result.faltantes.push(label);
      else if(index.name!==expected||!isDeepStrictEqual(Object.entries(index.key),Object.entries(key))||
        !!index.unique!==!!options.unique||!!index.sparse!==!!options.sparse||index.collation||
        !isDeepStrictEqual(index.partialFilterExpression,options.partialFilterExpression)) result.conflictos.push(label);
      if(!options.unique) continue;
      result.unicos++;
      if(!existing.has(name)) continue;
      const match=options.partialFilterExpression||{};
      const group=Object.fromEntries(Object.keys(key).map((field,i)=>['field'+i,{$ifNull:['$'+field,null]}]));
      const duplicates=await collection.aggregate([
        {$match:match},{$group:{_id:group,n:{$sum:1}}},{$match:{n:{$gt:1}}},{$count:'groups'}
      ]).toArray();
      if(duplicates.length) result.duplicados.push({indice:label,grupos:duplicates[0].groups});
    }
  }
  return result;
}

async function main(){
  if(process.argv.length!==3 || process.argv[2]!=='--dry-run') throw Error('Modo inválido');
  const config=loadEnvironment({developmentOnly:true});
  if(!config.localDev || config.database!=='cuidarte_dev') throw Error('Solo réplica local');
  mongoose.set('autoCreate',false);
  mongoose.set('autoIndex',false);
  const {db}=await connectChecked(mongoose,config);
  const hello=await db.command({hello:1});
  if(hello.hosts?.length!==1 || hello.hosts[0]!=='127.0.0.1:27183' || !hello.isWritablePrimary) throw Error('Topología inesperada');
  const report=await audit(db,{uploads:process.env.UPLOADS_DIR,privados:process.env.PRIVATE_FILES_DIR});
  const indexes=await inspectIndexes(db,mongoose.models);
  const expired=await mongoose.models.Servicio.countDocuments(expiredFilter());
  const publicProfiles=await mongoose.models.Profesional.countDocuments({activo:true,publicarPerfil:true});
  let inconsistent=0,historic=0;
  for await(const row of db.collection('coberturas').find({})){
    try {
      const {saldo,anulado,abonado}=amounts(row);
      verifiedPaid(row);
      if(row.anulacion ? (!anulado||saldo!==0||row.estado!==(abonado?'cerrado_anulacion':'anulado')) :
          ['anulado','cerrado_anulacion'].includes(row.estado)) inconsistent++;
      historic+=(row.pagos||[]).filter(p=>!p.anulado&&!p.movimiento).length;
    }catch{inconsistent++;}
  }
  console.log(JSON.stringify({base:config.database,indices:indexes,vencidos:expired,perfilesPublicables:publicProfiles,
    coberturasInconsistentes:inconsistent,cobrosSinMovimiento:historic,alertas:report.issues},null,2));
  if(indexes.conflictos.length||indexes.duplicados.length||inconsistent) process.exitCode=2;
}

if(require.main===module) main().catch(()=>{console.error('Diagnóstico interrumpido. Verificá --dry-run y la configuración local.');process.exitCode=1;})
  .finally(()=>mongoose.disconnect());
module.exports={inspectIndexes};
