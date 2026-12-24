'use client';
import {useEffect,useState} from 'react';
import {Ban, Eye, CircleDollarSign} from 'lucide-react';
import {apiFetch} from '@/lib/api';
import {fechaArgentina,fechaHoraArgentina,pesos} from '@/lib/regional';
import {useAdminTable} from '@/components/AdminTableControls';
import AdminDataTable,{TableToolbar,SearchInput,ActionGroup} from '@/components/AdminTable';
import Button from '@/components/Button';
import EstadoBadge from '@/components/EstadoBadge';
import BalanceModal from '@/components/BalanceModal';
import {estadosServicio,estadosCobertura} from '@/lib/estados';
import GestionPagosModal from '../coberturas/GestionPagosModal';
import DocumentActions from './DocumentActions';

const financial={'impago':'Impago','parcial':'Parcialmente abonado','vencidas':'Vencido','impago-no-vencido':'Impago vigente','parcial-no-vencido':'Parcial vigente'};
const labels={cliente:'Cliente',profesional:'Profesional',tipo:'Tipo de servicio',servicio:'Servicio contratado',estado:'Estado del servicio',financiero:'Estado del pago',medio:'Medio de pago',situacion:'Situación'};
const text=(key,label)=>({key,label,render:r=>r[key]||'—'});
const amount=(key,label)=>({key,label,align:'right',render:r=>r[key]!=null?<span className={key==='saldo'?'font-semibold text-amber-800':key==='monto'&&r.situacion!=='Anulado'?'font-semibold text-emerald-800':'text-slate-700'}>{pesos(r[key]/100)}</span>:'—'});

export default function Payments({registered,initial,change,view}) {
  const annulments=view==='anulaciones';
  const [waiver,setWaiver]=useState(null);
  const [filters,setFilters]=useState(()=>({sobrepagos:initial.sobrepagos||'',situacion:initial.revision?"Pendiente de regularización":"",financiero:financial[initial.estado]?initial.estado:'',servicio:initial.servicio||''}));
  const [data,setData]=useState({items:[],options:{}});
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [refresh,setRefresh]=useState(0);
  const [selected,setSelected]=useState(null);
  const [opening,setOpening]=useState('');
  const query='?'+new URLSearchParams({...filters,vista:view});
  function set(key,value){setFilters(old=>({...old,[key]:value}));}
  useEffect(()=>{
    const request=new AbortController();
    setLoading(true);
    const timeout=setTimeout(()=>apiFetch('/api/finanzas/pagos'+query,{signal:request.signal}).then(rows=>{
      if (!request.signal.aborted){setData(rows);setError('');}
    }).catch(e=>{if(!request.signal.aborted)setError(e.message);})
    .finally(()=>{if(!request.signal.aborted)setLoading(false);}),180);
    return ()=>{clearTimeout(timeout);request.abort();};
  },[query,refresh]);
  async function show(id,service,signal,payment){
    setOpening(id||service);
    try {
      const all=await apiFetch('/api/coberturas',{signal});
      const row=all.find(c=>c._id===id || (service && c.servicio?._id===service));
      if (!row) throw new Error('No se encontró la cobertura.');
      if (!signal?.aborted) setSelected({coverage:row,payment});
    } catch(e){if(!signal?.aborted)setError(e.message);} finally {if(!signal?.aborted)setOpening('');}
  }
  useEffect(()=>{
    const request=new AbortController();
    if(initial.servicio && initial.accion) show(null,initial.servicio,request.signal);
    return ()=>request.abort();
  },[initial.servicio,initial.accion]);
  const options={...data.options,financiero:Object.entries(financial),estado:Object.entries(estadosServicio).map(([k,s])=>[k,s.label]),
    situacion:['Caja abierta','Caja cerrada','Registro histórico','Vinculado a cierre','Pendiente de regularización','Anulado'].map(v=>[v,v])};
  const table=useAdminTable(data.items,query,{sorters:{cliente:{label:'Cliente',value:r=>r.cliente},importe:{label:'Importe',value:r=>annulments?r.anulado:registered?r.monto:r.saldo}}});
  const people=[{key:'tipo',label:'Servicio',primary:true,render:r=><strong>{r.tipo}</strong>},text('cliente','Cliente'),text('profesional','Profesional')];
  const actions={key:'acciones',label:'Acciones',actions:true,render:r=><ActionGroup>
    <Button icon={registered?Eye:CircleDollarSign} variant={registered?'view':'success'} appearance="soft" size="sm" busy={opening===r.cobertura} disabled={!!opening} onClick={()=>show(r.cobertura,null,null,registered?r:null)}>{registered?'Ver cobro':'Registrar pago'}</Button>
    {!registered && <Button icon={Eye} variant="view" appearance="soft" size="sm" disabled={!!opening} onClick={()=>show(r.cobertura,null,null,{summary:true})}>Cobertura</Button>}
    {!registered && <Button icon={Ban} variant="danger" appearance="soft" size="sm" disabled={!!opening} onClick={()=>setWaiver(r)}>Anular saldo</Button>}
  </ActionGroup>};
  const columns=annulments?[
    ...people.slice(0,2),amount('total','Contratado'),amount('abonado','Cobrado'),amount('anulado','Anulado'),
    {key:'fecha',label:'Fecha y hora',render:r=>fechaHoraArgentina(r.fecha)},text('motivo','Motivo'),text('responsable','Responsable'),
    {key:'resultado',label:'Estado',render:r=><EstadoBadge estado={r.resultado} catalogo={estadosCobertura}/>},
    {key:'operacion',label:'Operación',render:r=><small className="break-all">{r.operacion}</small>}
  ]:registered?[
    {key:'operacion',label:'Operación',render:r=><small className="break-all">{r.operacion}</small>},
    {key:'fecha',label:'Fecha y hora',render:r=>fechaHoraArgentina(r.fecha)},...people,amount('monto','Importe'),text('medio','Medio'),amount('posterior','Saldo posterior'),text('responsable','Responsable'),text('caja','Caja'),text('situacion','Estado'),actions
  ]:[...people,{key:'estado',label:'Estado operativo',render:r=><EstadoBadge estado={r.estado} catalogo={estadosServicio}/>},amount('total','Total'),amount('abonado','Abonado'),amount('saldo','Pendiente'),
    {key:'vence',label:'Vencimiento',render:r=>fechaArgentina(r.vencimiento)},text('financiero','Estado del pago'),actions];
  return <div className="space-y-4">
    {(data.historicos>0||data.sobrepagos>0) && <aside className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
      Revisión financiera · Pagos por regularizar ({data.historicos}) · Coberturas con sobrepago ({data.sobrepagos}).
      {data.historicos>0 && <button className="ml-2 underline" onClick={()=>change('historial')}>Revisar históricos</button>}
      {data.sobrepagos>0 && <button className="ml-2 underline" onClick={()=>registered?setFilters({sobrepagos:'1'}):change('registrados',{sobrepagos:'1'})}>Ver sobrepagos</button>}
    </aside>}
    <TableToolbar table={table} active={Object.values(filters).some(Boolean)} onClear={()=>setFilters({})}>
      <SearchInput label={annulments?'Buscar anulaciones':'Buscar pagos'} value={filters.q||''} onChange={v=>set('q',v)}/>
      <DocumentActions path="/api/finanzas/pagos" name={view} query={query}/>
    </TableToolbar>
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {['cliente','profesional','tipo',...(annulments?['servicio']:registered?['servicio','medio','situacion']:['estado','financiero'])].map(k=>
        <select key={k} aria-label={labels[k]} className="cu-control w-full min-w-0" value={filters[k]||''} onChange={e=>set(k,e.target.value)}>
          <option value="">{labels[k]}</option>{options[k]?.map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>)}
      {['desde','hasta'].map(key=><label key={key} className="grid gap-1 text-xs text-slate-600">{annulments?'Anulación':registered?'Pago':'Vencimiento'} {key}<input type="date" className="cu-control" value={filters[key]||''} onChange={e=>set(key,e.target.value)}/></label>)}
      {!registered && filters.servicio && <Button onClick={()=>set('servicio','')}>Mostrar todos los servicios</Button>}
    </div>
    {!loading && !error && !registered && <p className="text-sm font-semibold">{annulments?'Total anulado':'Total pendiente'} · {pesos(data.items.reduce((sum,r)=>sum+(annulments?r.anulado:r.saldo),0)/100)}</p>}
    {waiver && <BalanceModal row={waiver} onClose={()=>setWaiver(null)} onRefresh={()=>{setWaiver(null);setRefresh(n=>n+1);}}/>}
    <AdminDataTable table={table} columns={columns} loading={loading} error={error} onRetry={()=>setRefresh(refresh+1)}/>
    {selected && <GestionPagosModal cobertura={selected.coverage} paymentDetail={selected.payment} onClose={()=>setSelected(null)} onUpdated={()=>{setSelected(null);setRefresh(refresh+1);}}/>}
  </div>;
}
