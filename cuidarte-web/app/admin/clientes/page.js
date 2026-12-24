'use client';

import { documentLabel, displayName } from '@/lib/personas.mjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { UsersRound, Pencil, UserRound, PauseCircle, CircleCheck } from 'lucide-react';
import ClienteModal from './ClienteModal';
import PacientesClienteModal from './PacientesClienteModal';
import DeletePermanentlyButton from '@/components/DeletePermanentlyButton';
import RecordStatusFilter from '@/components/RecordStatusFilter';
import { useAdminTable } from '@/components/AdminTableControls';
import AdminDataTable, { PageHeader, TableToolbar, SearchInput, Metrics, ActionGroup } from '@/components/AdminTable';
import Button from '@/components/Button';
import EstadoBadge from '@/components/EstadoBadge';
import { estadosPerfil } from '@/lib/estados';
import { apiFetch } from '@/lib/api';
import { normalizeSearch } from '@/lib/search';

export default function ClientesPage() {
  const [clientes, setClientes] = useState([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('activos');
  const [detail, setDetail] = useState(null);
  const [clientId, setClientId] = useState('');
  const [initialPatient, setInitialPatient] = useState('');
  const [changing, setChanging] = useState('');

  const fetchClientes = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await apiFetch('/api/clientes?includeInactive=true');
      const records = Array.isArray(data) ? data : [];
      setClientes(records); return records;
    } catch (error) { setError(error.message || 'No se pudieron cargar los clientes'); return false; }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('cliente') || '';
    if (params.get('accion') === 'nuevo') { setEditing(null);setOpen(true); }
    if (id) { setClientId(id); setStatus('todos'); }
    fetchClientes().then((rows) => {
      if (id && params.get('accion') === 'paciente' && Array.isArray(rows)) {
        const client = rows.find((item) => item._id === id);
        if (client) { setInitialPatient(params.get('paciente') || ''); setDetail(client); }
      }
    });
  }, [fetchClientes]);

  async function changeStatus(cliente) {
    if (changing) return;
    const activo = !cliente.activo;
    if (!activo && !confirm(`¿Desactivar a ${cliente.nombreApellido}?`)) return;
    setChanging(cliente._id);
    try { await apiFetch(`/api/clientes/${cliente._id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo }) }); await fetchClientes(); }
    catch (error) { setError(error.message || 'No se pudo cambiar el estado del cliente'); }
    finally { setChanging(''); }
  }

  const filtered = useMemo(() => clientes.filter((client) => (!clientId || client._id === clientId) && (status === 'todos' || Boolean(client.activo) === (status === 'activos')) &&
    [client.nombreApellido, String(client.dni).replaceAll(".",""), documentLabel(client), client.telefono, client.email].some((value) => normalizeSearch(value).includes(normalizeSearch(search)))), [clientes, search, status, clientId]);
  const table = useAdminTable(filtered, `${search}/${status}/${clientId}`, { priority: (item) => item.activo ? 0 : 1, sorters: {
    nombre: { label: 'Nombre', value: (item) => item.nombreApellido }, dni: { label: 'DNI', value: (item) => item.dni }, telefono: { label: 'Teléfono', value: (item) => item.telefono },
  } });
  const active = clientes.filter((client) => client.activo).length;
  const columns = [
    { key: 'nombre', label: 'Cliente', primary: true, render: (client) => <div><strong>{displayName(client)}</strong><p className="text-xs font-normal text-slate-500 break-all">{client.email}</p></div> },
    { key: 'dni', label: 'Documento', render: documentLabel },
    { key: 'telefono', label: 'Teléfono', render: (client) => client.telefono || '—' },
    { key: 'estado', label: 'Estado', render: (client) => <EstadoBadge estado={client.activo ? 'activo' : 'inactivo'} catalogo={estadosPerfil} /> },
    { key: 'acciones', label: 'Acciones', actions: true, render: (client) => <ActionGroup>
      <Button variant="view" appearance="soft" size="sm" icon={UserRound} onClick={() => setDetail(client)}>Ficha</Button>
      <Button variant="edit" appearance="soft" size="sm" icon={Pencil} onClick={() => { setEditing(client); setOpen(true); }}>Editar</Button>
      <Button variant={client.activo ? 'warning' : 'success'} appearance="soft" size="sm" icon={client.activo ? PauseCircle : CircleCheck} busy={changing === client._id} disabled={Boolean(changing)} onClick={() => changeStatus(client)}>{client.activo ? 'Desactivar' : 'Reactivar'}</Button>
      <DeletePermanentlyButton recordLabel={client.nombreApellido} endpoint={`/api/clientes/${client._id}/permanent`} onDeleted={fetchClientes} />
    </ActionGroup> },
  ];
  return <div className="space-y-4 min-w-0">
    <PageHeader title="Clientes" description="Administrá datos de contacto, servicios e informes." icon={UsersRound} actionLabel="Nuevo cliente" action={() => { setEditing(null); setOpen(true); }} />
    <Metrics items={[{ label: 'Total', value: clientes.length }, { label: 'Activos', value: active, variant: 'success' }, { label: 'Inactivos', value: clientes.length - active }]} />
    <TableToolbar table={table} active={Boolean(search || clientId || status !== 'activos')} onClear={() => { setSearch(''); setStatus('activos'); setClientId(''); }}>
      <SearchInput label="Buscar clientes" placeholder="Nombre, DNI, correo o teléfono" value={search} onChange={setSearch} /><RecordStatusFilter value={status} onChange={setStatus} />
      {clientId && <Button appearance="soft" onClick={() => setClientId('')}>Mostrar todos los clientes</Button>}
    </TableToolbar>
    <AdminDataTable table={table} columns={columns} totalCount={clientes.length} loading={loading} error={error} onRetry={fetchClientes} empty="No hay clientes que coincidan con los filtros." />
    {detail && <PacientesClienteModal key={detail._id} cliente={detail} initialPatient={initialPatient} onClose={() => { setDetail(null); setInitialPatient(''); }} />}
    {open && <ClienteModal editing={editing} onClose={() => setOpen(false)} onSaved={fetchClientes} />}
  </div>;
}
