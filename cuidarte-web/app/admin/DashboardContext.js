'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import Modal from '@/components/Modal';
import InformesPanel from '@/components/InformesPanel';
import PacientesClienteModal from './clientes/PacientesClienteModal';

const button = 'min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-medium text-[#1D4A74] hover:bg-slate-50 disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-teal-600';

export default function DashboardContext({ kind, onClose }) {
  const [choices, setChoices] = useState([]);
  const [professionals, setProfessionals] = useState([]);
  const [selected, setSelected] = useState(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const drafts = kind === 'borradores';
  const patient = kind === 'paciente';

  useEffect(() => {
    const request = new AbortController();
    setLoading(true); setError('');
    const options = { signal: request.signal };
    const path = patient ? '/api/clientes' : drafts ? `/api/informes?borradores=true&offset=${offset}` : '/api/pacientes';
    Promise.all([apiFetch(path, options), patient ? Promise.resolve([]) : apiFetch('/api/profesionales', options)]).then(([rows, people]) => {
      if (!request.signal.aborted) { setChoices(rows); setProfessionals(people); }
    }).catch((error) => { if (!request.signal.aborted) setError(error.message); }).finally(() => { if (!request.signal.aborted) setLoading(false); });
    return () => request.abort();
  }, [drafts, patient, offset, retry]);

  if (patient && selected) return <PacientesClienteModal cliente={selected} initialAction="nuevo" onClose={onClose} />;
  return <Modal title={patient ? 'Nuevo paciente' : drafts ? 'Informes en borrador' : 'Crear informe'} size="max-w-4xl" onClose={onClose}>
    <div className="space-y-3">
      {selected && !patient ? <><button type="button" className={button} onClick={() => { setSelected(null); if (drafts) setRetry((value) => value + 1); }}>Volver al listado</button><p className="text-sm font-semibold text-slate-700">Paciente {drafts ? selected.paciente?.nombreApellido : selected.nombreApellido}</p><InformesPanel key={selected._id} patientId={drafts ? selected.paciente._id : selected._id} role="admin" professionals={professionals} initialReportId={drafts ? selected._id : undefined} initialCreate={!drafts} /></> : <>
        {loading && <p role="status" className="text-sm text-slate-600">Cargando…</p>}
        {error && <div role="alert" className="text-sm text-rose-800">{error} <button className={button} onClick={() => setRetry((value) => value + 1)}>Reintentar</button></div>}
        {!loading && !error && <>{drafts ? <>
          <ul className="divide-y rounded-xl border border-slate-200">{choices.map((item) => <li key={item._id}><button type="button" disabled={!item.paciente} onClick={() => setSelected(item)} className="w-full px-3 py-3 text-left text-sm hover:bg-slate-50 disabled:opacity-60"><strong className="block text-[#1D4A74]">{item.titulo || 'Informe sin título'}</strong><span>{item.paciente?.nombreApellido || 'Paciente no disponible'}</span></button></li>)}{!choices.length && <li className="p-3 text-sm text-slate-600">No hay borradores en esta página.</li>}</ul>
          <div className="flex gap-2"><button className={button} disabled={!offset} onClick={() => setOffset(offset - 100)}>Anterior</button><button className={button} disabled={choices.length < 100} onClick={() => setOffset(offset + 100)}>Siguiente</button></div>
        </> : <label className="grid gap-2 text-sm">{patient ? 'Seleccioná el cliente o responsable' : 'Seleccioná el paciente'}<select value="" className={`${button} w-full`} onChange={(event) => setSelected(choices.find((item) => item._id === event.target.value) || null)}><option value="">Seleccionar</option>{choices.map((item) => <option key={item._id} value={item._id}>{item.nombreApellido}</option>)}</select>{!choices.length && <span className="text-slate-600">No hay perfiles disponibles.</span>}</label>}</>}
      </>}
    </div>
  </Modal>;
}
