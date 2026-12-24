"use client";

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { fechaArgentina } from '@/lib/regional';
import InformesPanel from './InformesPanel';

export default function PortalAsistencial({ role }) {
  const [data, setData] = useState(null);
  const [selection, setSelection] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    apiFetch('/api/portal', { signal: request.signal }).then((portal) => {
      setData(portal);
      setSelection('');
    }).catch((error) => { if (error.name !== 'AbortError') setError(error.message); });
    return () => request.abort();
  }, []);

  const patient = data?.pacientes.find((item) => item._id === selection);
  return <div className="mx-auto max-w-5xl space-y-5 break-words px-4 py-6 text-slate-800">
    <h1 className="text-2xl font-semibold text-[#1D4A74]">{role === 'cliente' ? 'Mi atención' : 'Mi actividad profesional'}</h1>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
    {!data && !error && <p role="status">Cargando información…</p>}
    {data && !data.perfil && <p>Tu cuenta todavía no tiene un perfil activo vinculado.</p>}
    {data?.perfil && <>
      <section className="rounded-xl border bg-white p-4"><h2 className="font-semibold">Mi perfil</h2>
        <p>{data.perfil.nombreApellido}{data.perfil.profesion && ` · ${data.perfil.profesion}`}</p>
        <p className="text-sm text-slate-600">{data.perfil.email} · {data.perfil.telefono}</p>
      </section>
      {data.pacientes.length > 0 ? <label className="grid max-w-sm gap-1 text-sm font-medium">Paciente<select value={selection} onChange={(event) => setSelection(event.target.value)} className="rounded-lg border bg-white p-2">
        <option value="">Servicios directos</option>
        {data.pacientes.map((item) => <option key={item._id} value={item._id}>{item.nombreApellido}</option>)}
      </select></label> : null}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-semibold">Prestaciones</h2>
        <ul aria-label="Prestaciones del perfil" tabIndex={0} className="max-h-72 overflow-y-auto divide-y divide-slate-200 pr-2 text-sm">{data.servicios.filter((item) => (item.paciente || '') === selection).map((item) => <li key={item._id} className="py-2">
          {role === 'profesional' && item.cliente?.nombreApellido && item.cliente.nombreApellido + ' · '}{item.tipoServicio?.nombre || 'Prestación'} · {fechaArgentina(item.fechaInicio?.slice(0,10))} · {item.estado} · {item.horaInicio} a {item.horaFin}
        </li>)}</ul>
        {!data.servicios.some((item) => (item.paciente || '') === selection) && <p className="text-sm text-slate-600">Sin prestaciones para mostrar.</p>}
      </section>
      {!patient && <InformesPanel role={role} services={data.servicios.filter(s=>!s.paciente)}/>}
      {patient?.accesoInformes && <div className="rounded-xl border bg-white p-4"><InformesPanel key={selection} patientId={selection} role={role} /></div>}
    </>}
  </div>;
}
