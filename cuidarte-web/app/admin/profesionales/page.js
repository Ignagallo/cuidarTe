'use client';

import { documentLabel, displayName } from '@/lib/personas.mjs';
import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Stethoscope, Pencil, UserRound, PauseCircle, CircleCheck, LayoutGrid, Table2, Eye } from 'lucide-react';
import { apiAssetUrl, apiFetch } from '@/lib/api';
import { normalizeSearch } from '@/lib/search';
import ProfesionalModal from './ProfesionalModal';
import DeletePermanentlyButton from '@/components/DeletePermanentlyButton';
import RecordStatusFilter from '@/components/RecordStatusFilter';
import { useAdminTable } from '@/components/AdminTableControls';
import AdminDataTable, { PageHeader, TableToolbar, SearchInput, Metrics, ActionGroup } from '@/components/AdminTable';
import Button from '@/components/Button';
import EstadoBadge from '@/components/EstadoBadge';
import RecordDetails from '@/components/RecordDetails';
import { estadosPerfil } from '@/lib/estados';
import { fechaArgentina } from '@/lib/regional';

function visibilityLabel(item) {
  if (item.publicarPerfil !== true) return 'Sin publicar';
  return item.activo ? 'Visible en portada' : 'Oculto por inactividad';
}

export default function ProfesionalesPage() {
  const [list, setList] = useState([]);
  const [view, setView] = useState('table');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('activos');
  const [professionalId, setProfessionalId] = useState('');
  const [failedPhotos, setFailedPhotos] = useState(() => new Set());
  const [changing, setChanging] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { const data = await apiFetch('/api/profesionales?includeInactive=true'); setList(Array.isArray(data) ? data : []); return true; }
    catch (error) { setError(error.message || 'No se pudieron cargar los profesionales'); return false; }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('profesional') || '';
    if (id) { setProfessionalId(id); setStatus('todos'); }
    load();
  }, [load]);

  async function changeStatus(professional) {
    if (changing) return;
    const activo = !professional.activo;
    if (!activo && !confirm(`¿Desactivar a ${professional.nombreApellido}?`)) return;
    setChanging(professional._id);
    try { await apiFetch(`/api/profesionales/${professional._id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }); await load(); }
    catch (error) { setError(error.message || 'No se pudo cambiar el estado del profesional'); }
    finally { setChanging(''); }
  }
  const query = normalizeSearch(search);
  const filtered = list.filter((item) => (!professionalId || item._id === professionalId) && (status === 'todos' || Boolean(item.activo) === (status === 'activos')) &&
    [item.nombreApellido, item.profesion, item.telefono, String(item.dni).replaceAll(".",""), documentLabel(item), item.email].some((value) => normalizeSearch(value).includes(query)));
  const table = useAdminTable(filtered, `${search}/${status}/${professionalId}`, { priority: (item) => item.activo ? 0 : 1, sorters: {
    nombre: { label: 'Nombre', value: (item) => item.nombreApellido }, especialidad: { label: 'Profesión', value: (item) => item.profesion }, telefono: { label: 'Teléfono', value: (item) => item.telefono },
  } });
  const active = list.filter((item) => item.activo).length;
  const avatar = (item) => item.fotoUrl && !failedPhotos.has(item.fotoUrl) ? <Image src={apiAssetUrl(item.fotoUrl)} alt={item.nombreApellido} width={48} height={48} unoptimized onError={() => setFailedPhotos((current) => new Set(current).add(item.fotoUrl))} className="h-12 w-12 shrink-0 rounded-xl object-cover" /> : <span title="Sin fotografía" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500"><UserRound size={23} aria-label="Sin fotografía" /></span>;
  const columns = [
    { key: 'nombre', label: 'Profesional', primary: true, render: (item) => <div className="flex items-center gap-3 min-w-0">{avatar(item)}<div className="min-w-0"><strong>{displayName(item)}</strong><p className="text-xs font-normal text-slate-500 break-all">{item.email}</p>{item.publicarPerfil === true && <span className="text-xs font-medium text-teal-800">{visibilityLabel(item)}</span>}</div></div> },
    { key: 'dni', label:'Documento', render:documentLabel },
    { key: 'profesion', label: 'Profesión', render: (item) => item.profesion },
    { key: 'telefono', label: 'Teléfono', render: (item) => item.telefono || '—' },
    { key: 'estado', label: 'Estado', render: (item) => <EstadoBadge estado={item.activo ? 'activo' : 'inactivo'} catalogo={estadosPerfil} /> },
    { key: 'acciones', label: 'Acciones', actions: true, render: (item) => <ActionGroup><Button variant="view" appearance="soft" size="sm" icon={Eye} onClick={() => setDetail(item)}>Ver perfil</Button><Button variant="edit" appearance="soft" size="sm" icon={Pencil} onClick={() => { setEditing(item); setOpen(true); }}>Editar</Button>
      <Button variant={item.activo ? 'warning' : 'success'} appearance="soft" size="sm" icon={item.activo ? PauseCircle : CircleCheck} busy={changing === item._id} disabled={Boolean(changing)} onClick={() => changeStatus(item)}>{item.activo ? 'Desactivar' : 'Reactivar'}</Button><DeletePermanentlyButton recordLabel={item.nombreApellido} endpoint={`/api/profesionales/${item._id}/permanent`} onDeleted={load} /></ActionGroup> },
  ];
  return <div className="space-y-4 min-w-0">
    <PageHeader title="Profesionales" description="Administrá perfiles y especialidades del equipo asistencial." icon={Stethoscope} actionLabel="Nuevo profesional" action={() => { setEditing(null); setOpen(true); }} />
    <Metrics items={[{ label: 'Total', value: list.length }, { label: 'Activos', value: active, variant: 'success' }, { label: 'Inactivos', value: list.length - active }]} />
    <TableToolbar table={table} active={Boolean(search || professionalId || status !== 'activos')} onClear={() => { setSearch(''); setStatus('activos'); setProfessionalId(''); }}>
      <SearchInput label="Buscar profesionales" placeholder="Nombre, profesión, DNI o teléfono" value={search} onChange={setSearch} /><RecordStatusFilter value={status} onChange={setStatus} />
      <Button appearance="soft" variant={view === 'table' ? 'edit' : 'secondary'} aria-pressed={view === 'table'} size="sm" icon={Table2} onClick={() => setView('table')}>Tabla</Button><Button appearance="soft" variant={view === 'cards' ? 'edit' : 'secondary'} aria-pressed={view === 'cards'} size="sm" icon={LayoutGrid} onClick={() => setView('cards')}>Tarjetas</Button>
      {professionalId && <Button appearance="soft" onClick={() => setProfessionalId('')}>Mostrar todos los profesionales</Button>}
    </TableToolbar>
    <AdminDataTable table={table} columns={columns} totalCount={list.length} loading={loading} error={error} onRetry={load} cards={view === 'cards'} empty="No hay profesionales para los filtros seleccionados." />
    {detail && <RecordDetails title={detail.nombreApellido} fields={[["Profesión", detail.profesion], [detail.tipoIdentificacion || 'DNI', documentLabel(detail)], ['Teléfono', detail.telefono], ['Correo', detail.email], ['Dirección', detail.direccion], ['Nacimiento', fechaArgentina(detail.fechaNacimiento?.slice(0, 10))], ['Estado', detail.activo ? 'Activo' : 'Inactivo'], ['Página principal', visibilityLabel(detail)], ['Observaciones', detail.observaciones]]} onClose={() => setDetail(null)}><div className="mb-3">{avatar(detail)}</div></RecordDetails>}
    <ProfesionalModal open={open} editing={editing} onClose={() => setOpen(false)} onSaved={load} />
  </div>;
}
