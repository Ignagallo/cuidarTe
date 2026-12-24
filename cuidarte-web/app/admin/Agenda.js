'use client';

import { useMemo, useReducer } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, ArrowUpRight, Pencil, Wallet, UserRound, Stethoscope, Users, RefreshCw } from 'lucide-react';
import Modal from '@/components/Modal';
import EstadoBadge from '@/components/EstadoBadge';
import { estadosServicio, estadosCobertura } from '@/lib/estados';
import { hoyArgentina, pesos } from '@/lib/regional';
import { agendaReducer, agendaSelection, categories, dayLabel, monthGrid, monthLabel, servicesByDate, shiftDay, shiftMonth } from '@/lib/agenda.mjs';
import useDashboardData from './useDashboardData';
import { buttonClass } from '@/components/Button';

const resources = ['servicios', 'asignaciones', 'coberturas', 'tipos-servicio', 'pacientes', 'clientes', 'profesionales'];
const button = `${buttonClass('secondary', 'soft', 'sm')} gap-1.5`;
const action = `${buttonClass('view', 'soft', 'sm')} gap-1.5`;
const weekdays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

function color(value) { return /^#[0-9a-f]{6}$/i.test(value) ? value : '#64748b'; }
const serviceCount = (count) => `${count} ${count === 1 ? 'servicio' : 'servicios'}`;

function CategoryDot({ type }) {
  return <span className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/15" style={{ backgroundColor: color(type.color) }} aria-hidden="true" />;
}

function ServiceCard({ service }) {
  const { cliente, profesional, paciente, tipoServicio, cobertura, asignacion, estado } = service;
  const href = `/admin/servicios?servicio=${service._id}`;
  return <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4" style={{ borderLeft: `4px solid ${color(tipoServicio.color)}` }}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h4 className="break-words font-semibold text-[#1D4A74]">{tipoServicio.nombre}</h4>
        <p className="mt-1 flex items-center gap-1.5 text-sm font-medium tabular-nums text-slate-700"><Clock3 size={15} aria-hidden="true" />{service.horaInicio || 'Sin horario'}{service.horaFin && ` – ${service.horaFin}`}</p>
      </div>
      <div className="flex flex-wrap gap-1.5"><EstadoBadge estado={estado} catalogo={estadosServicio} prefix="Servicio" /><EstadoBadge estado={cobertura?.estado || 'sin_cobertura'} catalogo={estadosCobertura} prefix="Cobertura" />{cobertura?.anulado>0 && <small>Anulado {pesos(cobertura.anulado/100)}</small>}</div>
    </div>
    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
      {paciente && <div className="flex min-w-0 gap-2"><UserRound className="mt-0.5 shrink-0 text-slate-500" size={16} aria-hidden="true" /><div className="min-w-0"><dt className="text-xs text-slate-500">Persona atendida</dt><dd className="break-words text-slate-800">{paciente.nombreApellido}</dd></div></div>}
      <div className="flex min-w-0 gap-2"><Stethoscope className="mt-0.5 shrink-0 text-slate-500" size={16} aria-hidden="true" /><div className="min-w-0"><dt className="text-xs text-slate-500">Profesional</dt><dd className="break-words text-slate-800">{profesional?.nombreApellido || 'Sin datos disponibles'}{profesional?.profesion && <span className="block text-xs text-slate-500">{profesional.profesion}</span>}</dd></div></div>
      <div className="flex min-w-0 gap-2"><Users className="mt-0.5 shrink-0 text-slate-500" size={16} aria-hidden="true" /><div className="min-w-0"><dt className="text-xs text-slate-500">Cliente</dt><dd className="break-words text-slate-800">{cliente?.nombreApellido || 'Sin datos disponibles'}</dd></div></div>
      {asignacion && <div><dt className="text-xs text-slate-500">Asignación cliente-profesional</dt><dd className="text-slate-800">{asignacion.activo === true ? 'Activa' : asignacion.activo === false ? 'Inactiva' : 'Sin dato'}</dd></div>}
    </dl>
    <div className="mt-3 flex flex-wrap gap-1 border-t border-slate-100 pt-2">
      <Link className={action} href={href+'&accion=ver'}><ArrowUpRight size={15} aria-hidden="true" />Ver servicio</Link>
      <Link className={`${buttonClass('edit', 'soft', 'sm')} gap-1.5`} href={`${href}&accion=editar`}><Pencil size={14} aria-hidden="true" />Editar</Link>
      {cobertura && <Link className={`${buttonClass('success', 'soft', 'sm')} gap-1.5`} href={`/admin/finanzas?servicio=${service._id}&accion=cobro`}><Wallet size={15} aria-hidden="true" />Cobertura</Link>}
      {cliente && <Link className={action} href={`/admin/clientes?cliente=${cliente._id}${paciente ? `&paciente=${paciente._id}&accion=paciente` : ''}`}>{paciente ? 'Consultar paciente' : 'Consultar cliente'}</Link>}
      {profesional && <Link className={action} href={`/admin/profesionales?profesional=${profesional._id}`}>Consultar profesional</Link>}
    </div>
  </article>;
}

function ServiceList({ services, loading, error }) {
  if (loading && !services.length) return <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Cargando servicios…</p>;
  if (error && !services.length) return <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">No se pudieron consultar los servicios. {error}</p>;
  if (!services.length) return <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">No hay servicios para los filtros seleccionados.</p>;
  return <div className="space-y-3">{services.map((service) => <ServiceCard key={service._id} service={service} />)}</div>;
}

export default function Agenda() {
  const today = hoyArgentina();
  const [state, dispatch] = useReducer(agendaReducer, today, agendaSelection);
  const month = state.month;
  const range = useMemo(() => monthGrid(month), [month]);
  const { data, loading, error, refresh } = useDashboardData(`/api/agenda/periodo?start=${range.start}&end=${range.end}`, resources);
  const types = useMemo(() => categories(data?.servicios || []), [data]);
  const selected = servicesByDate(data, state.date, state);
  const panelServices = state.panel ? servicesByDate(data, state.panel.date, { ...state, tipo: state.panel.tipo || state.tipo }) : [];
  const panelType = types.find((type) => type._id === state.panel?.tipo);
  const move = (amount) => dispatch({ type: 'date', date: state.view === 'mes' ? shiftMonth(state.date.startsWith(month) ? state.date : `${month}-01`, amount) : shiftDay(state.date, amount) });
  const show = (date, tipo) => dispatch({ type: 'detail', date, tipo });
  const filtersActive = Boolean(state.tipo || state.estado);

  return <section aria-labelledby="agenda-titulo" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="space-y-4 p-3.5 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3"><span className="rounded-xl bg-teal-50 p-2.5 text-teal-800"><CalendarDays size={23} aria-hidden="true" /></span><div><h2 id="agenda-titulo" className="text-lg font-semibold text-[#1D4A74]">Agenda de servicios</h2><p className="text-sm text-slate-600">Programación y seguimiento</p></div></div>
        <div aria-label="Vista de agenda" className="flex rounded-lg border border-slate-200 bg-slate-50 p-1">{[['mes', 'Mes'], ['dia', 'Día']].map(([view, label]) => <button key={view} type="button" aria-pressed={state.view === view} onClick={() => dispatch({ type: 'view', view })} className={`min-h-9 rounded-md px-4 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-teal-600 ${state.view === view ? 'bg-[#1D4A74] text-white shadow-sm' : 'text-slate-600 hover:bg-white'}`}>{label}</button>)}</div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <h3 aria-live="polite" className="text-base font-semibold text-slate-800 sm:text-lg">{state.view === 'mes' ? monthLabel(`${month}-01`) : dayLabel(state.date)}</h3>
        <div className="flex flex-wrap gap-1.5"><button className={button} aria-label={state.view === 'mes' ? 'Mes anterior' : 'Día anterior'} onClick={() => move(-1)}><ChevronLeft size={18} /></button><button className={button} onClick={() => dispatch({ type: 'date', date: today })}>Hoy</button><button className={button} aria-label={state.view === 'mes' ? 'Mes siguiente' : 'Día siguiente'} onClick={() => move(1)}><ChevronRight size={18} /></button><button className={button} aria-label="Actualizar agenda" onClick={refresh}><RefreshCw size={16} /></button></div>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label className="grid w-full min-w-0 gap-1 text-slate-600 sm:w-auto">Tipo de servicio<select className={`${button} w-full min-w-0 justify-start`} value={state.tipo} onChange={(e) => dispatch({ type: 'filter', filter: 'tipo', value: e.target.value })}><option value="">Todos los tipos</option>{state.tipo && !types.some((t) => t._id === state.tipo) && <option value={state.tipo}>Tipo seleccionado (sin servicios)</option>}{types.map((t) => <option key={t._id} value={t._id}>{t.nombre}</option>)}</select></label>
        <label className="grid w-full min-w-0 gap-1 text-slate-600 sm:w-auto">Estado operativo<select className={`${button} w-full min-w-0 justify-start`} value={state.estado} onChange={(e) => dispatch({ type: 'filter', filter: 'estado', value: e.target.value })}><option value="">Todos los estados</option>{Object.entries(estadosServicio).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select></label>
        {filtersActive && <button type="button" className={action} onClick={() => { dispatch({ type: 'filter', filter: 'tipo', value: '' }); dispatch({ type: 'filter', filter: 'estado', value: '' }); }}>Limpiar filtros</button>}
      </div>
      {loading && <p role="status" className="text-sm text-slate-600">Actualizando agenda…</p>}
      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800"><span>No se pudo actualizar la agenda. {error}</span><button className={button} onClick={refresh}>Reintentar</button></div>}
    </div>
    {state.view === 'mes' ? <>
      <div className="grid grid-cols-7 border-y border-slate-200 bg-slate-50 text-center text-xs font-semibold text-slate-600 sm:text-sm">{weekdays.map((day) => <div className="py-2" key={day}>{day}</div>)}</div>
      <div className="grid grid-cols-7" aria-label="Calendario mensual">
        {range.days.map((date) => {
          const rows = servicesByDate(data, date, state);
          const groups = categories(rows);
          const isToday = date === today;
          const active = date === state.date;
          return <div key={date} data-date={date} className={`min-h-[76px] min-w-0 border-b border-r border-slate-100 p-0.5 sm:min-h-[112px] sm:p-2 ${active ? 'bg-teal-50 ring-1 ring-inset ring-teal-400' : date.startsWith(month) ? 'bg-white' : 'bg-slate-50'}`}>
            <button type="button" aria-label={`${dayLabel(date)}${isToday ? ', hoy' : ''}, ${serviceCount(rows.length)}`} aria-pressed={active} aria-current={isToday ? 'date' : undefined} onClick={() => show(date)} className={`flex min-h-9 min-w-9 items-center justify-center rounded-lg text-sm font-semibold focus-visible:ring-2 focus-visible:ring-teal-600 sm:ml-auto ${isToday ? 'bg-[#1D4A74] text-white' : date.startsWith(month) ? 'text-slate-800 hover:bg-slate-100' : 'text-slate-500 hover:bg-slate-100'}`}>{Number(date.slice(-2))}</button>
            <div className="mt-0.5 flex flex-wrap items-center gap-0.5 sm:gap-1">{groups.map((group) => <button key={group._id} type="button" title={`${group.nombre}: ${group.count}`} aria-label={`${dayLabel(date)}, ${group.nombre}: ${serviceCount(group.count)}`} onClick={() => show(date, group._id)} className="flex min-h-9 min-w-9 items-center justify-center gap-1 rounded-full border border-slate-200 bg-white px-1.5 text-xs font-bold text-slate-800 hover:border-teal-600 hover:bg-teal-50 focus-visible:ring-2 focus-visible:ring-teal-600 sm:justify-start sm:px-2" style={{ borderBottomColor: color(group.color), borderBottomWidth: 3 }}><span className="hidden sm:inline-flex"><CategoryDot type={group} /></span>{group.count}</button>)}</div>
          </div>;
        })}
      </div>
    </> : <div className="space-y-3 border-t border-slate-100 p-3.5 sm:p-5"><p className="text-sm font-medium text-slate-600" aria-live="polite">{serviceCount(selected.length)} · orden cronológico</p><ServiceList services={selected} loading={loading} error={error} /></div>}
    <div className="space-y-2 p-3.5 text-xs text-slate-600 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><strong className="text-slate-700">Tipos de servicio</strong>{types.length ? types.map((type) => <span key={type._id} className="inline-flex items-center gap-1.5"><CategoryDot type={type} />{type.nombre}</span>) : <span>Sin categorías en el período</span>}</div>
      {data?.servicios.some((service) => ['finalizado', 'cancelado'].includes(service.estado) && !service.fechaFin) && <p>Hay servicios cerrados sin fecha de fin registrada. Sus fechas muestran la programación conservada.</p>}
    </div>
    {state.panel && <Modal side size="max-w-none sm:max-w-xl" title={dayLabel(state.panel.date)} onClose={() => dispatch({ type: 'close' })} bodyClassName="p-4 sm:p-5"><div className="space-y-3"><p className="text-sm font-medium text-slate-600" aria-live="polite">{serviceCount(panelServices.length)}{panelType ? ` · ${panelType.nombre}` : ''}</p>{loading && panelServices.length > 0 && <p role="status" className="text-sm">Actualizando servicios…</p>}{error && <button className={button} onClick={refresh}>Reintentar consulta</button>}<ServiceList services={panelServices} loading={loading} error={error} /></div></Modal>}
  </section>;
}
