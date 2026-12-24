'use client';

import Link from 'next/link';
import { AlertCircle, Clock3, CheckCircle2, ChevronRight, PauseCircle, FileText } from 'lucide-react';

export default function Prioridades({ summary, loading }) {
  const rows = summary ? [
    ['Coberturas vencidas', summary.vencidas, '/admin/finanzas?estado=vencidas', AlertCircle, 'text-rose-800 bg-rose-50'],
    ['Coberturas impagas vigentes', summary.impagasNoVencidas, '/admin/finanzas?estado=impago-no-vencido', Clock3, 'text-amber-900 bg-amber-50'],
    ['Coberturas con cobro parcial vigentes', summary.parcialesNoVencidas, '/admin/finanzas?estado=parcial-no-vencido', Clock3, 'text-amber-900 bg-amber-50'],
    ['Servicios pausados', summary.servicios, '/admin/servicios?estado=pausado', PauseCircle, 'text-[#1D4A74] bg-blue-50'],
    ['Informes en borrador', summary.borradores, '/admin/informes?estado=borrador', FileText, 'text-[#1D4A74] bg-blue-50'],
  ] : [];
  const active = rows.filter((row) => row[1] > 0);
  const empty = rows.filter((row) => row[1] === 0);
  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="prioridades-titulo">
    <div className="mb-3 flex flex-wrap items-start justify-between gap-2"><div><h2 id="prioridades-titulo" className="text-lg font-semibold text-[#1D4A74]">Prioridades operativas</h2><p className="text-sm text-slate-600">Situaciones que requieren atención hoy</p></div></div>
    {!summary && <p className="text-sm text-slate-600">{loading ? 'Cargando prioridades…' : 'Resumen no disponible.'}</p>}
    {summary && !active.length && <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800"><CheckCircle2 size={18} aria-hidden="true" />No hay prioridades pendientes.</p>}
    {!!active.length && <ul className="grid gap-2">{active.map(([label, count, href, Icon, colors]) => {
      const content = <><span className={`rounded-lg p-2 ${colors}`}><Icon size={18} aria-hidden="true" /></span><span className="min-w-0 flex-1 text-sm font-medium text-slate-700">{label}</span><strong className="text-lg tabular-nums text-[#1D4A74]">{count}</strong><ChevronRight size={16} className="shrink-0 text-slate-400" aria-hidden="true" /></>;
      const classes = 'flex w-full min-w-0 items-center gap-2.5 rounded-lg border border-slate-200 px-2.5 py-2 text-left hover:border-teal-500 focus-visible:ring-2 focus-visible:ring-teal-600';
      return <li key={label}><Link href={href} className={classes}>{content}</Link></li>;
    })}</ul>}
    {!!empty.length && <details className="mt-3 text-xs text-slate-600"><summary className="cursor-pointer py-1 font-medium">{empty.length} {empty.length === 1 ? 'categoría' : 'categorías'} sin pendientes</summary><ul className="mt-1 flex flex-wrap gap-2">{empty.map(([label, , href]) => <li key={label}><Link href={href} className="underline">{label} · 0</Link></li>)}</ul></details>}
  </section>;
}
