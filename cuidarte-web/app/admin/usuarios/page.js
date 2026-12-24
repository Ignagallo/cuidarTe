'use client';

import { useContext, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import Modal from '@/components/Modal';
import UsuarioForm from '@/components/UsuarioForm';
import DeletePermanentlyButton from '@/components/DeletePermanentlyButton';
import { useAdminTable } from '@/components/AdminTableControls';
import RecordStatusFilter from '@/components/RecordStatusFilter';
import { normalizeSearch } from '@/lib/search';
import AdminAuthContext from '@/components/AdminAuthContext';
import Button from '@/components/Button';
import AdminDataTable, { PageHeader, Metrics, SearchInput, TableToolbar, ActionGroup } from '@/components/AdminTable';
import { UserCog, Pencil, PauseCircle, KeyRound, PlayCircle, Eye } from 'lucide-react';

const roles = { superadmin:'Superadministrador', admin:'Administrador', cliente:'Cliente', profesional:'Profesional' };
const compact = { size: 'sm', appearance: 'soft' };

function Reset({ user, close, saved }) {
  const [password,setPassword] = useState('');
  const [force,setForce] = useState(true);
  const [generated,setGenerated] = useState(false);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  function generate() {
    setPassword(Array.from(crypto.getRandomValues(new Uint8Array(18)), byte => byte.toString(16).padStart(2,'0')).join(''));
    setGenerated(true);
    setForce(true);
  }
  async function save(e) {
    e.preventDefault();
    if (busy || !confirm('¿Confirmás la identidad y el restablecimiento de esta cuenta? Se cerrarán sus sesiones.')) return;
    setBusy(true);
    try {
      await apiFetch('/api/usuarios/'+user._id+'/reset-password',{method:'PUT',body:JSON.stringify({password, requiereCambioPassword:force})});
      setPassword('');
      saved();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <Modal title="Restablecer contraseña" onClose={()=> !busy && close()}>
    <form className="grid gap-4" onSubmit={save}>
      <p>Verificá la identidad de {user.nombre} antes de continuar.</p>
      <label>Nueva contraseña<input className="cu-control w-full" type={generated?'text':'password'} autoComplete="new-password" required minLength={6} value={password} onChange={e=>{setGenerated(false);setPassword(e.target.value);}} /></label>
      <Button onClick={generate} icon={KeyRound}>Generar contraseña temporal</Button>
      {generated && <p>Copiala ahora y entregala por un canal privado. Al guardar dejará de mostrarse.</p>}
      <label><input type="checkbox" checked={force} disabled={generated} onChange={e=>setForce(e.target.checked)} /> Exigir cambio al ingresar</label>
      {error && <p role="alert">{error}</p>}
      <Button type="submit" variant="document" busy={busy}>Restablecer contraseña</Button>
    </form>
  </Modal>;
}

export default function Users() {
  const { isSuperadmin, currentUser } = useContext(AdminAuthContext);
  const [users,setUsers] = useState([]);
  const [status,setStatus] = useState('activos');
  const [role,setRole] = useState('');
  const [search,setSearch] = useState('');
  const [modal,setModal] = useState(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState('');
  const close = () => setModal(null);
  async function load() {
    setLoading(true);
    try { setUsers(await apiFetch('/api/usuarios')); setError(''); }
    catch(e) { setError(e.message); } finally { setLoading(false); }
  }
  useEffect(()=>{
    const value = new URLSearchParams(location.search).get('estado');
    if (['activos','inactivos','todos'].includes(value)) setStatus(value);
    load();
  },[]);
  const rows = users.filter(u=>(status==='todos'||u.activo===(status==='activos')) && (!role||role===u.rol)
    && normalizeSearch([u.nombre,u.email,roles[u.rol]].join(' ')).includes(normalizeSearch(search)));
  const table = useAdminTable(rows,[status,role,search].join('/'),{priority:u=>u.asistenciaSolicitada?0:1,sorters:{
    nombre:{label:'Nombre',value:u=>u.nombre},email:{label:'Correo',value:u=>u.email},rol:{label:'Rol',value:u=>roles[u.rol]}
  }});
  function saved(renew=false) {
    close();
    if (renew) location.assign('/login'); else load();
  }
  async function toggle(user) {
    if (busy || !confirm(user.activo?'¿Deshabilitar esta cuenta y cerrar sus sesiones?':'¿Reactivar esta cuenta?')) return;
    setBusy(user._id);
    try { await apiFetch('/api/usuarios/'+user._id,{method:'PUT',body:JSON.stringify({activo:!user.activo})}); saved(user._id===currentUser.id); }
    catch(e){setError(e.message);} finally { setBusy(''); }
  }
  function actions(u) {
    const allowed=isSuperadmin || !['admin','superadmin'].includes(u.rol);
    return <ActionGroup>
      <Button {...compact} variant="view" icon={Eye} onClick={()=>setModal({view:u})}>Ver</Button>
      {allowed && <Button {...compact} variant="edit" icon={Pencil} onClick={()=>setModal({edit:u})}>Editar</Button>}
      {isSuperadmin && <Button {...compact} variant="document" icon={KeyRound} onClick={()=>setModal({reset:u})}>Restablecer contraseña</Button>}
      {allowed && <Button {...compact} busy={busy===u._id} variant={u.activo?'warning':'success'} icon={u.activo?PauseCircle:PlayCircle} onClick={()=>toggle(u)}>{u.activo?'Deshabilitar':'Reactivar'}</Button>}
      <DeletePermanentlyButton label="Eliminar definitivamente" recordLabel={u.nombre} endpoint={'/api/usuarios/'+u._id+'/permanent'} onDeleted={load}/>
    </ActionGroup>;
  }
  const columns=[
    {key:'nombre',label:'Nombre',primary:true,render:u=><>{u.nombre}{u.asistenciaSolicitada && <p className="text-amber-800">Solicita asistencia</p>}</>},
    {key:'email',label:'Correo de acceso',render:u=>u.email},
    {key:'rol',label:'Rol',render:u=>roles[u.rol]},
    {key:'perfil',label:'Perfil',render:u=>['cliente','profesional'].includes(u.rol)?u[u.rol+'Ref']?'Vinculado':'Sin vincular':'—'},
    {key:'estado',label:'Estado',render:u=><b className={u.activo?'text-green-700':'text-slate-600'}>{u.activo?'Activo':'Inactivo'}</b>},
    {key:'acciones',label:'Acciones',actions:true,render:actions}
  ];
  const active=users.filter(u=>u.activo).length;
  return <div className="space-y-5">
    <PageHeader title="Usuarios" icon={UserCog} description={isSuperadmin?'Administrá accesos y solicitudes de asistencia.':'Las cuentas administrativas están protegidas. Podés consultar sus datos.'} action={()=>setModal({edit:null})} actionLabel="Nuevo usuario"/>
    <Metrics items={[{label:'Activos',value:active,variant:'success'},{label:'Inactivos',value:users.length-active},{label:'Superadministradores activos',value:users.filter(u=>u.activo&&u.rol==='superadmin').length}]}/>
    <TableToolbar table={table} active={search||role||status!=='activos'} onClear={()=>{setSearch('');setRole('');setStatus('activos');}}>
      <SearchInput label="Buscar por nombre, correo o rol" value={search} onChange={setSearch}/>
      <RecordStatusFilter value={status} onChange={setStatus}/>
      <select className="cu-control" aria-label="Rol" value={role} onChange={e=>setRole(e.target.value)}><option value="">Todos los roles</option>{Object.entries(roles).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
    </TableToolbar>
    <AdminDataTable table={table} columns={columns} loading={loading} error={error} onRetry={load} totalCount={users.length}/>
    {modal?.view && <Modal title="Datos de acceso" onClose={close}><dl className="grid gap-3">{columns.slice(0,-1).map(c=><div key={c.key}><dt className="text-sm text-slate-500">{c.label}</dt><dd>{c.render(modal.view)}</dd></div>)}</dl></Modal>}
    {modal?.reset && <Reset user={modal.reset} close={close} saved={()=>saved(modal.reset._id===currentUser.id)}/>}
    {modal && 'edit' in modal && <Modal title={modal.edit?'Editar usuario':'Nuevo usuario'} onClose={close} closeOnEscape={false} showCloseButton={false}>
      <UsuarioForm key={modal.edit?._id || 'new'} initialData={modal.edit} onCancel={close} onSubmit={async data=>{
        const row=modal.edit;
        await apiFetch('/api/usuarios'+(row?'/'+row._id:''),{method:row?'PUT':'POST',body:JSON.stringify(data)});
        saved(row && row._id===currentUser.id && (row.email!==data.email || row.rol!==data.rol));
      }}/>
    </Modal>}
  </div>;
}
