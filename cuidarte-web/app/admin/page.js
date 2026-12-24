'use client';

import Link from 'next/link';
import { CalendarPlus, UserRoundPlus, FilePlus2, CircleDollarSign, ChevronRight, RefreshCw } from 'lucide-react';
import { buttonClass } from '@/components/Button';
import Agenda from './Agenda';
import Prioridades from './Prioridades';
import useDashboardData from './useDashboardData';

const resources=['servicios','coberturas','finanzas','informes'];
const actions=[
  ['Registrar pago',CircleDollarSign,'/admin/finanzas?vista=pendientes','success'],
  ['Nuevo servicio',CalendarPlus,'/admin/servicios?accion=nuevo','primary'],
  ['Nuevo cliente',UserRoundPlus,'/admin/clientes?accion=nuevo','view'],
  ['Crear informe',FilePlus2,'/admin/informes?accion=nuevo','document'],
];

export default function AdminDashboard(){
  const {data,loading,error,refresh}=useDashboardData('/api/resumen',resources);
  return <div className="cu-dashboard">
    <h1 className="sr-only">Inicio administrativo</h1>
    <div className="cu-dashboard-grid">
      <Agenda/>
      <aside className="min-w-0 space-y-4" aria-label="Resumen operativo">
        <Link href="/admin/finanzas?vista=pendientes" className="flex items-center gap-3 rounded-2xl bg-[#13334d] p-5 text-white shadow-sm transition hover:bg-[#17476b]">
          <CircleDollarSign className="text-teal-200" size={30}/>
          <div className="flex-1"><h2 className="font-semibold">Coberturas por cobrar</h2>
            <p className="text-sm text-slate-200">Servicios con saldo pendiente</p></div>
          <strong className="text-3xl tabular-nums" aria-live="polite">{data?.coberturasPorCobrar??(loading?'…':'—')}</strong>
          <ChevronRight size={18}/>
        </Link>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 text-lg font-semibold text-[#17476b]">Acciones rápidas</h2>
          <div className="grid gap-2">{actions.map(([name,Icon,href,variant])=><Link key={href} href={href} className={buttonClass(variant,'soft')+' cu-quick-action'}>
            <Icon size={18} aria-hidden="true"/><span className="flex-1 text-left">{name}</span><ChevronRight size={16}/>
          </Link>)}</div>
        </section>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <Prioridades summary={data} loading={loading}/>
        <button type="button" disabled={loading} onClick={refresh} className={buttonClass('secondary','soft','sm')}><RefreshCw size={16}/>Actualizar resumen</button>
      </aside>
    </div>
  </div>;
}
