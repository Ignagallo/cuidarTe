"use client";

import { useCallback, useContext, useEffect, useState } from 'react';
import AdminAuthContext from '@/components/AdminAuthContext';
import { apiFetch } from '@/lib/api';
import { fechaHoraArgentina } from '@/lib/regional';

export default function AuditoriaPage() {
  const { isSuperadmin } = useContext(AdminAuthContext);
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [resource, setResource] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (previous) => {
    const params = new URLSearchParams();
    if (resource) params.set('entidad', resource);
    if (previous) params.set('antesDe', previous);
    setLoading(true);
    setError('');
    try {
      const page = await apiFetch(`/api/auditoria?${params}`);
      setItems((current) => previous ? [...current, ...page.items] : page.items);
      setCursor(page.siguiente);
    } catch (error) { setError(error.message); }
    finally { setLoading(false); }
  }, [resource]);

  useEffect(() => { if (isSuperadmin) load(); }, [isSuperadmin, load]);
  if (!isSuperadmin) return <p className="text-slate-700">Esta sección requiere permisos de superadministrador.</p>;

  return <section className="space-y-4 text-slate-800">
    <h1 className="text-2xl font-semibold text-[#1D4A74]">Auditoría</h1>
    <label className="grid max-w-xs gap-1 text-sm">Entidad<select value={resource} onChange={(e) => setResource(e.target.value)} className="rounded-lg border bg-white p-2">
      <option value="">Todas</option>{['usuarios', 'clientes', 'pacientes', 'profesionales', 'servicios', 'coberturas', 'finanzas', 'informes'].map((item) => <option key={item} value={item}>{item}</option>)}
    </select></label>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {loading && <p role="status">Cargando auditoría…</p>}
    <div className="overflow-x-auto rounded-xl border bg-white"><table className="w-full text-left text-sm"><thead><tr>{['Fecha', 'Acción', 'Entidad', 'Responsable', 'Resultado'].map((heading) => <th key={heading} scope="col" className="p-3">{heading}</th>)}</tr></thead>
      <tbody>{items.map((item) => <tr key={item._id} className="border-t"><td className="p-3">{fechaHoraArgentina(item.fecha)}</td><td className="p-3">{item.accion.replaceAll('_', ' ')}{item.motivo && <small className="block text-slate-500">{item.motivo}</small>}</td><td className="p-3">{item.entidad}<small className="block text-slate-500">{item.entidadId}</small></td><td className="p-3">{item.actorNombre || item.actor}<small className="block text-slate-500">{item.rol}</small></td><td className="p-3">{item.resultado}</td></tr>)}</tbody>
    </table></div>
    {!items.length && !loading && !error && <p className="text-sm">Sin operaciones registradas para este filtro.</p>}
    {cursor && <button type="button" disabled={loading} onClick={() => load(cursor)} className="rounded-lg bg-[#1D4A74] px-4 py-2 text-white">Ver más</button>}
  </section>;
}
