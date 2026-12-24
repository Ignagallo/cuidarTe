'use client';
import {useState,useEffect} from 'react';
import {History} from 'lucide-react';
import {apiFetch} from '@/lib/api';
import {fechaArgentina,fechaHoraArgentina,pesos} from '@/lib/regional';
import Modal from '@/components/Modal';
import Button from '@/components/Button';
import AdminDataTable,{ActionGroup} from '@/components/AdminTable';
import {useAdminTable} from '@/components/AdminTableControls';
import DocumentActions from './DocumentActions';

const path='/api/finanzas/historicos';
const currency=n=>n==null?'Por verificar':pesos(n/100);
const period=g=>g.desde?fechaArgentina(g.desde)+' – '+fechaArgentina(g.hasta):'Período sin determinar';
const columns=[
  {key:'fecha',label:'Fecha original',render:p=>p.fecha?fechaHoraArgentina(p.fecha):'Sin registrar'},
  {key:'cliente',label:'Cliente y servicio',primary:true,render:p=><div>{p.cliente||'Sin registrar'}<p>{p.tipo}</p></div>},
  {key:'medio',label:'Medio',render:p=>p.medio==='Sin informar'?'Sin registrar':p.medio},
  {key:'importe',label:'Importe',align:'right',render:p=>currency(p.monto)},
  {key:'estado',label:'Estado',render:p=><div>{p.regularizado?'Regularizado · ':''}{p.situacion}{p.caja?' N.º '+p.caja:''}
    <p className="text-xs text-slate-600">{p.origenHistorico} {p.detalleRevision}</p></div>},
  {key:'detalle',label:'Datos originales',render:p=><details className="max-w-xs break-words">
    <summary className="cursor-pointer underline">Consultar</summary>
    <p>Pago · {p.pagoOriginal||'Sin ID original'}</p><p>Cobertura · {p.cobertura}</p>
    {p.movimiento && <p>Movimiento · {p.movimiento}</p>}
    <p>Responsable · {p.responsable||'Sin registrar'}</p>
    {p.referencia && <p>{p.referencia}</p>}{p.nota && <p>{p.nota}</p>}
    {p.registro && <p>Auditoría · {p.registro}</p>}
  </details>}
];

function Detail({group,close}){
  const table=useAdminTable(group.rows,group.status);
  return <Modal title={group.title} size="max-w-6xl" onClose={close}>
    <div className="space-y-3">
      <p>{period(group)} · {group.cantidad} pagos · {currency(group.total)}</p>
      <p className="text-sm">Consulta histórica. Los importes se muestran por separado de la caja actual.</p>
      <ActionGroup><DocumentActions path={path+'/'+group.status} name={'registro-'+group.status} print/></ActionGroup>
      <AdminDataTable table={table} columns={columns}/>
    </div>
  </Modal>;
}

export default function HistoricalPayments(){
  const [groups,setGroups]=useState(null);
  const [selected,select]=useState(null);
  const [retry,reload]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    apiFetch(path,{signal:controller.signal}).then(r=>{if(!controller.signal.aborted)setGroups(r);})
      .catch(()=>{if(!controller.signal.aborted)setGroups(false);});
    return ()=>controller.abort();
  },[retry]);
  if(groups===null) return <p role="status">Consultando registros históricos…</p>;
  if(!groups) return <p role="alert">No se pudieron cargar los registros. <Button onClick={()=>reload(retry+1)}>Reintentar</Button></p>;
  return <>{groups.map(g=><section key={g.status} className="rounded-xl border border-slate-300 bg-slate-50 p-4 flex flex-wrap items-center justify-between gap-3">
    <div><h2 className="font-semibold text-[#17476b]">{g.title}</h2>
      <p className="text-sm">{period(g)} · {g.cantidad} pagos · Total registrado {currency(g.total)}</p>
      <p className="text-xs text-slate-600">Importes de consulta, sin impacto en la caja actual.</p>
    </div>
    <Button icon={History} appearance="soft" variant="view" onClick={()=>select(g)}>Consultar pagos</Button>
  </section>)}
    {selected && <Detail group={selected} close={()=>select(null)}/>}
  </>;
}
