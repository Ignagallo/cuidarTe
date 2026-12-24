const mongoose=require('mongoose');
const {loadEnvironment,connectChecked,requireScriptTarget}=require('../utils/environment');
const {inspect,apply}=require('../services/historicos');

async function main(args){
  const production=args.includes('--produccion');
  const write=args.includes('--aplicar');
  const option=prefix=>args.find(a=>a.startsWith(prefix))?.slice(prefix.length);
  const plan=option('--plan=');
  const date=option('--corte=');
  if(write===args.includes('--dry-run') || write&&!/^[0-9a-f]{64}$/.test(plan||'') ||
    args.some(a=>!/^--(dry-run|aplicar|produccion|plan=.+|corte=.+|confirmar-base=.+)$/.test(a)))
    throw Error('Argumentos inválidos');
  const cutoff=date?new Date(date):undefined;
  if(date && cutoff.toISOString()!==date) throw Error('Fecha ISO UTC inválida');
  const config=loadEnvironment({developmentOnly:!production});
  if(production?config.mode!=='production':!config.localDev||config.database!=='cuidarte_dev') throw Error('Destino inválido');
  requireScriptTarget(config,write,args);
  if(write && !args.includes('--confirmar-base='+config.database)) throw Error('Confirmación inválida');
  const {db}=await connectChecked(mongoose,config);
  const hello=await db.command({hello:1});
  if(!hello.isWritablePrimary || !production && (hello.setName!=='cuidarteDev'||hello.hosts?.length!==1||hello.hosts[0]!=='127.0.0.1:27183'))
    throw Error('Topología inesperada');
  const indexes=await db.collection('auditorias').indexes();
  if(!indexes.some(i=>i.unique && i.key.operacion===1 && i.key.accion===1 && Object.keys(i.key).length===2 &&
      i.partialFilterExpression?.operacion?.$type==='string')) throw Error('Falta índice de idempotencia');
  if(write) console.log(JSON.stringify(await apply(plan,cutoff)));
  else {
    const {stats,plan}=await inspect({cutoff});
    console.log(JSON.stringify({simulacion:true,plan,...stats}));
  }
}
main(process.argv.slice(2)).catch(e=>{
  console.error('Regularización detenida.',e.name==='Error'&&['Argumentos inválidos','Destino inválido','Confirmación inválida','Topología inesperada','Falta índice de idempotencia'].includes(e.message)?e.message:'Revisá entorno, permisos, corte e identificador de la simulación.');
  process.exitCode=1;
}).finally(()=>mongoose.disconnect());
