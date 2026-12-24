'use client';
import {useEffect,useState,useRef,useContext} from 'react';
import {Eye,LockKeyhole,ArrowUpRight,ArrowDownLeft,RotateCcw,RefreshCw} from 'lucide-react';
import {apiFetch} from '@/lib/api';
import {fechaHoraArgentina,pesos} from '@/lib/regional';
import {normalizeSearch} from '@/lib/search';
import {useAdminTable} from '@/components/AdminTableControls';
import AdminDataTable,{TableToolbar,SearchInput,ActionGroup,Metrics} from '@/components/AdminTable';
import AdminAuthContext from '@/components/AdminAuthContext';
import Modal from '@/components/Modal';
import Button from '@/components/Button';
import HistoricalPayments from './HistoricalPayments';
import DocumentActions from './DocumentActions';

const base='/api/finanzas/';
const cash=n=>pesos(n/100);
const date=value=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Argentina/La_Rioja'}).format(new Date(value));
const small={appearance:'soft',size:'sm'};

function Summary({box}) {
  const r=box.resumen;
  return <section className="grid gap-3">
    <div className="text-sm"><h2 className="text-xl font-semibold text-[#17476B]">Caja N.º {box.numero} · {box.abierta?'Abierta':'Cerrada'}</h2>
      <p>Apertura · {fechaHoraArgentina(box.apertura)} · {box.responsableApertura}</p>
      {box.cierre && <p>Cierre · {fechaHoraArgentina(box.cierre)} · {box.responsableCierre}</p>}
    </div>
    <Metrics items={[{label:'Ingresos',value:cash(r.ingresos),variant:'success'},{label:'Egresos',value:cash(r.egresos),variant:'danger'},{label:'Flujo neto',value:cash(r.neto),variant:'view'},{label:'Movimientos',value:r.cantidad}]}/>
    <div className="grid gap-2 sm:grid-cols-3">{r.medios.map(m=><div key={m.medio} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
      <p className="font-semibold">{m.medio} · {cash(m.neto)}</p>
      <p className="text-slate-600">Ingresos {cash(m.ingresos)} · Egresos {cash(m.egresos)}</p>
    </div>)}</div>
    {box.observaciones && <p className="break-words">Observaciones · {box.observaciones}</p>}
  </section>;
}
function Movements({box,reverse}) {
  const [kind,setKind]=useState('');
  const rows=box.movimientos.filter(m=>!kind||(kind==='reversion'?m.origen==='reversion':m.sentido===kind && m.origen!=='reversion'));
  const table=useAdminTable(rows,box._id+kind);
  const reversed=new Set(box.movimientos.filter(r=>r.contrapartida).map(r=>r.contrapartida));
  const columns=[
    {key:'fecha',label:'Fecha y hora',render:m=>fechaHoraArgentina(m.createdAt)},
    {key:'sentido',label:'Tipo',render:m=><b className={m.sentido==='ingreso'?'text-green-700':'text-red-700'}>{m.origen==='reversion'?'Reversión · ':''}{m.sentido==='ingreso'?'↙ Ingreso':'↗ Egreso'}</b>},
    {key:'concepto',label:'Concepto',primary:true,render:m=><div>{m.concepto}{m.regularizado && <p className="text-xs text-teal-800">Pago histórico vinculado</p>}<p className="font-normal text-xs">{m.prestacion} {m.referencia} {m.observaciones}</p></div>},
    {key:'medio',label:'Medio',render:m=>m.medio||'Sin informar'},
    {key:'importe',label:'Importe',align:'right',render:m=>cash(m.montoCentavos)},
    {key:'autor',label:'Responsable',render:m=>m.responsable},
    {key:'action',label:'Operación',render:m=>m.origen==='gasto'&&!reversed.has(m._id)?<Button {...small} icon={RotateCcw} variant="danger" onClick={()=>reverse(m)}>Revertir</Button>:<small className="break-all">{m.operacion}</small>}
  ];
  return <div className="grid gap-2 min-w-0">
    <select className="cu-control justify-self-start" value={kind} onChange={e=>setKind(e.target.value)} aria-label="Tipo de movimiento">
      <option value="">Todos los movimientos</option><option value="ingreso">Ingresos</option><option value="egreso">Egresos</option><option value="reversion">Reversiones</option>
    </select>
    <AdminDataTable table={table} columns={columns} empty="Sin movimientos en este período."/>
  </div>;
}
function BoxForm({mode,box,move,close,saved}) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [dirty,setDirty]=useState(false);
  const op=useRef(null);
  const saving=useRef(false);
  const {registerUnsavedForm}=useContext(AdminAuthContext);
  useEffect(()=>{registerUnsavedForm('box',dirty);return ()=>registerUnsavedForm('box',false);},[dirty,registerUnsavedForm]);
  const closing=mode==='close';
  async function submit(e){
    e.preventDefault();
    if(saving.current)return;
    saving.current=true;setBusy(true);
    op.current ||= crypto.randomUUID();
    const values=Object.fromEntries(new FormData(e.currentTarget));
    const path=closing?'cajas/'+box._id+'/cerrar':move?'movimientos/'+move._id+'/revertir':'gastos';
    const body=closing?{...values,confirmar:true,cantidad:box.resumen.cantidad}:{...values,operacion:op.current};
    try{await apiFetch(base+path,{method:'POST',body:JSON.stringify(body)});saved();}
    catch(e){setError(e.message);}finally{setBusy(false);saving.current=false;}
  }
  return <Modal title={closing?'Confirmar cierre de caja':move?'Revertir egreso':'Registrar egreso'} onClose={()=>!busy&&(!dirty||confirm('¿Descartar los cambios?'))&&close()} size={closing?'max-w-3xl':'max-w-md'}>
    <form className="grid gap-4" onSubmit={submit} onChange={()=>{op.current=null;setDirty(true);}}>
      {closing?<><Summary box={box}/><p>Se consolidarán estos movimientos y se abrirá una caja nueva en cero.</p></>:move?
        <><p>{move.concepto} · {cash(move.montoCentavos)}. Se compensará en la caja abierta.</p><label className="grid gap-1">Motivo<input className="cu-control" name="motivo" maxLength={160} required/></label></>:<>
        <label className="grid gap-1">Concepto<input className="cu-control" name="concepto" maxLength={160} required/></label>
        <label className="grid gap-1">Importe<input className="cu-control" name="monto" inputMode="decimal" required/></label>
        <label className="grid gap-1">Medio de pago<select name="medio" className="cu-control" required><option value="">Elegir medio</option><option>Efectivo</option><option>Transferencia</option><option>Cheque</option></select></label>
        <label className="grid gap-1">Referencia opcional<input className="cu-control" name="referencia" maxLength={100}/></label>
      </>}
      {!move && <label className="grid gap-1">Observaciones<textarea className="cu-control" name={closing?'observaciones':'nota'} maxLength={300}/></label>}
      {error && <p className="text-red-700" role="alert">{error}</p>}
      <Button type="submit" variant={closing||move?'danger':'primary'} busy={busy}>{closing?'Cerrar y abrir siguiente caja':move?'Confirmar reversión':'Guardar egreso'}</Button>
    </form>
  </Modal>;
}
function Ticket({box}) {
  return <DocumentActions path={base+'cajas/'+box._id} name={'cierre-'+box.numero} print/>;
}
export default function Caja({history,change}) {
  const [data,setData]=useState(null);
  const [detail,setDetail]=useState(null);
  const [mode,setMode]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [refresh,setRefresh]=useState(0);
  const [query,setQuery]=useState('');
  const [from,setFrom]=useState('');
  const [until,setUntil]=useState('');
  const [move,setMove]=useState(null);
  const reload=()=>setRefresh(v=>v+1);
  useEffect(()=>{
    const controller=new AbortController();
    setLoading(true);setError('');
    apiFetch(base+(history?'cajas':'caja'),{signal:controller.signal}).then(result=>{if(!controller.signal.aborted)setData(result);})
      .catch(e=>{if(!controller.signal.aborted)setError(e.message);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[history,refresh]);
  const rows=history?(data||[]).filter(b=>(!from||date(b.cierre)>=from)&&(!until||date(b.cierre)<=until)&&normalizeSearch([b.numero,b.responsableCierre,b.responsableApertura].join(' ')).includes(normalizeSearch(query))):[];
  const table=useAdminTable(rows,[query,from,until].join('/'));
  function reverse(m){setMove(m);setMode('reverse');}
  async function view(box){
    try {setDetail(await apiFetch(base+'cajas/'+box._id));}catch(e){setError(e.message);}
  }
  const columns=[
    {key:'numero',label:'Caja',primary:true,render:b=>'N.º '+b.numero},
    {key:'apertura',label:'Apertura',render:b=>fechaHoraArgentina(b.apertura)},
    {key:'cierre',label:'Cierre',render:b=>fechaHoraArgentina(b.cierre)},
    {key:'responsable',label:'Responsable',render:b=>b.responsableCierre},
    ...[['ingresos','Ingresos'],['egresos','Egresos'],['neto','Flujo neto'],['cantidad','Movimientos']].map(([key,label])=>({key,label,align:'right',render:b=>key==='cantidad'?b.resumen[key]:cash(b.resumen[key])})),
    {key:'acciones',label:'Acciones',actions:true,render:b=><ActionGroup><Button {...small} variant="view" icon={Eye} onClick={()=>view(b)}>Ver detalle</Button><Ticket box={b}/></ActionGroup>}
  ];
  return <div className="space-y-4">
    {error && <p role="alert" className="text-red-700">{error} <Button onClick={reload}>Reintentar</Button></p>}
    {history?<>
      <HistoricalPayments/>
      <TableToolbar table={table} active={query||from||until} onClear={()=>{setQuery('');setFrom('');setUntil('');}}>
        <SearchInput label="Número o responsable" value={query} onChange={setQuery}/>
        <label>Cierre desde <input type="date" className="cu-control" value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>Hasta <input type="date" className="cu-control" value={until} onChange={e=>setUntil(e.target.value)}/></label>
      </TableToolbar>
      <AdminDataTable table={table} columns={columns} loading={loading} empty="No hay cierres para mostrar."/>
    </>:loading?<p role="status">Cargando caja…</p>:data&&<>
      <Summary box={data}/>
      <ActionGroup>
        <Button variant="success" icon={ArrowDownLeft} onClick={()=>change('pendientes')}>Registrar cobro</Button>
        <Button icon={ArrowUpRight} variant="primary" onClick={()=>setMode('expense')}>Registrar egreso</Button>
        <Button icon={LockKeyhole} variant="edit" onClick={()=>setMode('close')}>Cerrar caja</Button>
        <Button icon={RefreshCw} onClick={reload}>Actualizar</Button>
      </ActionGroup>
      <Movements box={data} reverse={reverse}/>
    </>}
    {detail && !mode && <Modal title="Detalle del cierre" size="max-w-5xl" onClose={()=>setDetail(null)}>
      <div className="space-y-4"><Summary box={detail}/><ActionGroup><Ticket box={detail}/></ActionGroup><Movements box={detail} reverse={reverse}/></div>
    </Modal>}
    {mode && <BoxForm mode={mode} box={detail||data} move={move} close={()=>{setMode('');setMove(null);reload();}} saved={()=>{setMode('');setMove(null);setDetail(null);reload();}}/>}
  </div>;
}
