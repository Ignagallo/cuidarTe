'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Pencil, Eye, PauseCircle, CircleCheck, Ban } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import ServicioFormModal from './ServicioFormModal';
import DeletePermanentlyButton from '@/components/DeletePermanentlyButton';
import { useAdminTable } from '@/components/AdminTableControls';
import AdminDataTable, { PageHeader, TableToolbar, SearchInput, Metrics, ActionGroup } from '@/components/AdminTable';
import Button from '@/components/Button';
import EstadoBadge from '@/components/EstadoBadge';
import ServiceDetails from './ServiceDetails';
import { hoyArgentina } from '@/lib/regional';
import { normalizeSearch } from '@/lib/search';
import BalanceModal from '@/components/BalanceModal';
import { estadosServicio, estadosCobertura } from '@/lib/estados';
import { fechaArgentina, pesos } from '@/lib/regional';

const statePriority = { pausado: 0, activo: 1, finalizado: 2, cancelado: 3 };
const typeName = (service) => service.tipoServicio?.nombre || service.referenciasHistoricas?.tipoServicio?.nombre || 'Servicio sin tipo disponible';
const date = (value) => fechaArgentina(value?.slice(0, 10));
const days = (values = []) => [...values].sort((a,b)=>(a||7)-(b||7)).map((day) => ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][day]).join(', ');
const period = (service) => `${date(service.fechaInicio)} – ${service.fechaFin ? date(service.fechaFin) : 'Indefinido'}`;

export default function ServiciosAdminPage() {
  const [servicios, setServicios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [clientes, setClientes] = useState([]);
  const [profesionales, setProfesionales] = useState([]);
  const [search, setSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('activo');
  const [serviceId, setServiceId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [tiposServicio, setTiposServicio] = useState([]);
  const [cancel,setCancel]=useState(null);
  const [changing, setChanging] = useState('');

  async function load() {
    setLoading(true); setError('');
    try { const data = await apiFetch('/api/servicios'); const rows = Array.isArray(data) ? data : []; setServicios(rows); return rows; }
    catch (error) { setError(error.message); return false; }
    finally { setLoading(false); }
  }
  async function loadAux() {
    const [clients, professionals, types] = await Promise.all([apiFetch('/api/clientes'), apiFetch('/api/profesionales'), apiFetch('/api/tipos-servicio')]);
    setClientes(clients); setProfesionales(professionals); setTiposServicio(types);
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('servicio') || '';
    setClienteId(params.get('cliente') || '');
    const state = params.get('estado');
    setServiceId(id);
    setEstadoFilter(Object.hasOwn(estadosServicio,state)?state:id || state==='todos'?'todos':'activo');
    load().then((rows) => {
      if (params.get('accion') === 'nuevo') { setEditing(null); setModalOpen(true); }
      if (params.get('accion') === 'ver' && Array.isArray(rows)) setDetail(rows.find(row=>row._id===id));
      if (params.get('accion') === 'editar' && Array.isArray(rows)) {
        const service = rows.find((item) => item._id === id);
        if (service) { setEditing(service); setModalOpen(true); }
      }
    });
    loadAux().catch((error) => setError(error.message));
  }, []);

  const [clienteId,setClienteId] = useState('');
  const filtered = useMemo(() => {
    const query = normalizeSearch(search);
    return servicios.filter((service) => (!clienteId || service.cliente?._id === clienteId) && (!serviceId || service._id === serviceId) && (estadoFilter === 'todos' || service.estado === estadoFilter) &&
      [typeName(service), service.cliente?.nombreApellido, service.paciente?.nombreApellido, service.profesional?.nombreApellido].some((value) => normalizeSearch(value).includes(query)));
  }, [servicios, search, estadoFilter, serviceId, clienteId]);
  const table = useAdminTable(filtered, `${search}/${estadoFilter}/${serviceId}`, { priority: (service) => statePriority[service.estado] ?? 4, sorters: {
    tipo: { label: 'Tipo de servicio', value: typeName }, cliente: { label: 'Cliente', value: (service) => service.cliente?.nombreApellido }, profesional: { label: 'Profesional', value: (service) => service.profesional?.nombreApellido }, inicio: { label: 'Fecha de inicio', value: (service) => service.fechaInicio }, hora: { label: 'Horario', value: (service) => service.horaInicio },
  } });

  async function save(data) {
    await apiFetch(editing ? `/api/servicios/${editing._id}` : '/api/servicios', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(data) });
    setModalOpen(false); await load();
  }
  async function changeState(service, state) {
    if (changing) return;
    if (state === 'cancelado') {
      return setCancel({...service.cobertura,servicio:service._id,cliente:service.cliente?.nombreApellido,
        tipo:typeName(service),estado:service.estado,total:service.cobertura?.total??Math.round(service.importe*100)});
    }
    if (state === 'pausado' && !confirm('¿Pausar este servicio?')) return;
    setChanging(service._id);
    try {
      await apiFetch(`/api/servicios/${service._id}`, { method: 'PUT', body: JSON.stringify({ estado: state }) });
      await load();
    } catch (error) { setError(error.message); }
    finally { setChanging(''); }
  }
  const columns = [
    { key: 'tipo', label: 'Servicio', primary: true, render: (service) => <div><strong>{typeName(service)}</strong><p className="text-xs font-normal text-slate-500">{pesos(service.importe)}</p></div> },
    { key: 'cliente', label: 'Cliente', render: (service) => <div>{service.cliente?.nombreApellido || 'Sin cliente disponible'}{service.paciente && <p className="text-xs text-slate-500">Paciente: {service.paciente.nombreApellido}</p>}</div> },
    { key: 'profesional', label: 'Profesional', render: (service) => service.profesional?.nombreApellido || '—' },
    { key: 'horario', label: 'Días y horario', render: (service) => <div>{days(service.diasSemana)}<p className="text-xs text-slate-500 tabular-nums">{service.horaInicio} – {service.horaFin}</p></div> },
    { key: 'periodo', label: 'Período', render: service=><span className="whitespace-nowrap">{date(service.fechaInicio)}<br/>{service.fechaFin?date(service.fechaFin):'Indefinido'}{service.fechaInicio?.slice(0,10)>hoyArgentina() && service.estado==='activo' && <b className="block text-xs text-teal-700">Próximo inicio</b>}</span> },
    { key: 'estado', label: 'Estado', render: (service) => <div className="grid gap-1 justify-items-start"><EstadoBadge estado={service.estado} catalogo={estadosServicio} />{service.cobertura && <EstadoBadge estado={service.cobertura.estado} catalogo={estadosCobertura}/>}</div> },
    { key: 'acciones', label: 'Acciones', actions: true, render: (service) => <ActionGroup>
      <Button variant="view" appearance="soft" size="sm" icon={Eye} onClick={() => setDetail(service)}>Ver</Button><Button variant="edit" appearance="soft" size="sm" icon={Pencil} onClick={() => { setEditing(service); setModalOpen(true); }}>Editar</Button>
      {['activo', 'pausado'].includes(service.estado) && <Button variant={service.estado === 'activo' ? 'warning' : 'success'} appearance="soft" size="sm" icon={service.estado === 'activo' ? PauseCircle : CircleCheck} disabled={Boolean(changing)} busy={changing === service._id} onClick={() => changeState(service, service.estado === 'activo' ? 'pausado' : 'activo')}>{service.estado === 'activo' ? 'Pausar' : 'Reactivar'}</Button>}
      {['activo','pausado'].includes(service.estado) && <Button variant="danger" appearance="soft" size="sm" icon={Ban} disabled={Boolean(changing)} onClick={() => changeState(service, 'cancelado')}>Cancelar</Button>}
      <DeletePermanentlyButton recordLabel={`${typeName(service)} · ${service.cliente?.nombreApellido || 'sin cliente'}`} endpoint={`/api/servicios/${service._id}/permanent`} onDeleted={load} />
    </ActionGroup> },
  ];
  return <div className="space-y-4 min-w-0">
    <PageHeader title="Servicios" description="Programación, asignaciones y estados operativos." icon={CalendarDays} actionLabel="Nuevo servicio" action={() => { setEditing(null); setModalOpen(true); }} />
    <Metrics items={['todos','activo','pausado','finalizado','cancelado'].map((key,index)=>({
      label:['Total','Activos','Pausados','Finalizados','Cancelados'][index],value:servicios.filter(s=>!index||s.estado===key).length,
      variant:key===estadoFilter?'view':'secondary', onClick:()=>{setEstadoFilter(key);setClienteId('');setServiceId('');setSearch('');}
    }))} />
    {clienteId && <Button onClick={()=>setClienteId('')}>Mostrar todos los clientes</Button>}
    <TableToolbar table={table} active={Boolean(search || serviceId || estadoFilter !== 'activo')} onClear={() => { setSearch(''); setServiceId(''); setEstadoFilter('activo');setClienteId(''); }}><SearchInput label="Buscar servicios" value={search} onChange={setSearch} placeholder="Cliente, paciente, profesional o tipo" /><select className="cu-control" aria-label="Filtrar servicios por estado" value={estadoFilter} onChange={(event) => setEstadoFilter(event.target.value)}><option value="todos">Todos los estados</option>{Object.entries(estadosServicio).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}</select>{serviceId && <Button appearance="soft" onClick={() => setServiceId('')}>Mostrar todos los servicios</Button>}</TableToolbar>
    <AdminDataTable table={table} columns={columns} totalCount={servicios.length} loading={loading} error={error} onRetry={load} empty="No hay servicios para los filtros seleccionados." />
    {cancel && <BalanceModal row={cancel} cancel onClose={()=>setCancel(null)} onRefresh={()=>{setCancel(null);load();}}/>}
    {detail && <ServiceDetails service={detail} title={typeName(detail)} days={days(detail.diasSemana)} period={period(detail)}
      edit={()=>{setEditing(detail);setDetail(null);setModalOpen(true);}} close={()=>setDetail(null)}/>}
    {modalOpen && <ServicioFormModal open={modalOpen} initialData={editing} onClose={() => setModalOpen(false)} onSaved={save} clientes={clientes} profesionales={profesionales} tiposServicio={tiposServicio}
      onTipoServicioCreated={(newType) => setTiposServicio((previous) => [...previous, newType])} onTipoServicioUpdated={(updated) => setTiposServicio((previous) => previous.map((type) => type._id === updated._id ? updated : type))} onTipoServicioDeleted={(id) => setTiposServicio((previous) => previous.map((type) => type._id === id ? { ...type, activo: false } : type))} />}
  </div>;
}
