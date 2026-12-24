'use client';

import { useState, useEffect } from 'react';
import { Wallet } from 'lucide-react';
import { PageHeader } from '@/components/AdminTable';
import Button from '@/components/Button';
import Payments from './Payments';
import Caja from './Caja';

const tabs={pendientes:'Pagos pendientes',registrados:'Pagos registrados',anulaciones:'Anulaciones',caja:'Caja',historial:'Historial de cajas'};
export default function Finance() {
  const [state,setState]=useState(null);
  function change(tab,initial={}){
    setState({tab,initial});
    const query=new URLSearchParams({vista:tab,...initial});
    window.history.replaceState(null,'','/admin/finanzas?'+query);
  }
  useEffect(()=>{
    const initial=Object.fromEntries(new URLSearchParams(location.search));
    const tab=initial.vista||initial.tab;
    setState({tab:Object.hasOwn(tabs,tab)?tab:'pendientes',initial});
  },[]);
  const view=state?.tab;
  return <div className="space-y-5 min-w-0">
    <PageHeader icon={Wallet} title="Finanzas" description="Consultá saldos, registrá pagos y revisá los movimientos de caja."/>
    <nav aria-label="Vistas de Finanzas" className="flex flex-wrap gap-2">
      {Object.entries(tabs).map(([key,label])=><Button key={key} variant={view===key?'primary':'secondary'} appearance={view===key?'solid':'soft'} aria-current={view===key?'page':undefined} onClick={()=>change(key)}>{label}</Button>)}
    </nav>
    {state && (['caja','historial'].includes(view)?<Caja key={view} history={view==='historial'} change={change}/>:<Payments key={view} view={view} registered={view==='registrados'} initial={state.initial} change={change}/>)}
  </div>;
}
