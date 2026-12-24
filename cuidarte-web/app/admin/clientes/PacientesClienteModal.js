"use client";

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import {estadosCobertura} from '@/lib/estados';
import { fechaArgentina, pesos } from '@/lib/regional';
import Link from 'next/link';
import { displayName, documentLabel } from '@/lib/personas.mjs';
import Modal from '@/components/Modal';
import DeletePermanentlyButton from '@/components/DeletePermanentlyButton';
import InformesPanel from '@/components/InformesPanel';
import { buttonClass } from '@/components/Button';

const input = 'cu-control';
const button = buttonClass('success');

export default function PacientesClienteModal({ cliente, onClose, initialPatient = '', initialAction }) {
  const [services,setServices] = useState([]);
  const [patients, setPatients] = useState([]);
  const [available, setAvailable] = useState([]);
  const [profiles, setProfiles] = useState({ Cliente: [], Profesional: [] });
  const [links, setLinks] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [assignedProfessional, setAssignedProfessional] = useState('');
  const [selected, setSelected] = useState(initialPatient);
  const [newName, setNewName] = useState('');
  const [existing, setExisting] = useState('');
  const [linkForm, setLinkForm] = useState({ tipo: 'Profesional', perfil: '', accesoInformes: false });
  const [tab, setTab] = useState('accesos');
  const [patientForm, setPatientForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [related, all, clients, professionals, assigned, contracted] = await Promise.all([
      apiFetch(`/api/pacientes?cliente=${cliente._id}&incluirInactivos=true`), apiFetch('/api/pacientes'),
      apiFetch('/api/clientes'), apiFetch('/api/profesionales'),
      apiFetch(`/api/asignaciones/cliente/${cliente._id}?includeInactive=true`),
      apiFetch('/api/servicios?cliente='+cliente._id),
    ]);
    setServices(contracted);
    setPatients(related);
    setAvailable(all.filter((candidate) => !related.some((patient) => patient._id === candidate._id)));
    setProfiles({ Cliente: clients, Profesional: professionals });
    setAssignments(assigned);
    setSelected((current) => related.some((patient) => patient._id === current) ? current : initialPatient ? '' : related[0]?._id || '');
  }, [cliente._id, initialPatient]);

  const loadLinks = useCallback(async (id) => {
    if (!id) { setLinks([]); return; }
    setLinks(await apiFetch(`/api/pacientes/${id}/accesos`));
  }, []);

  useEffect(() => { load().catch((error) => setError(error.message)); }, [load]);
  useEffect(() => { loadLinks(selected).catch((error) => setError(error.message)); }, [loadLinks, selected]);

  async function perform(task) {
    setBusy(true);
    setError('');
    try { await task(); }
    catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  async function manageLink(patient, data) {
    await apiFetch(`/api/pacientes/${patient}/accesos`, { method: 'PUT', body: JSON.stringify(data) });
    await loadLinks(patient);
  }

  const patient = patients.find((item) => item._id === selected);
  return <Modal title={displayName(cliente)} size="max-w-4xl" onClose={onClose}>
    <div className="space-y-4">
      <section className="rounded-xl bg-slate-50 p-4 grid gap-2 text-sm">
        <p>{cliente.tipoIdentificacion || 'Documento'} · {documentLabel(cliente)} {cliente.fechaNacimiento && ' · ' + fechaArgentina(cliente.fechaNacimiento.slice(0,10))}</p>
        <p className="break-words">{cliente.email} · {cliente.telefono} · {cliente.direccion}</p>
        <div className="flex flex-wrap gap-2">
          <Link className={buttonClass('view','soft')} href={'/admin/servicios?estado=todos&cliente='+cliente._id}>Ver servicios</Link>
          <Link className={buttonClass('document','soft')} href={'/admin/informes?cliente='+cliente._id}>Consultar informes</Link>
          <Link className={buttonClass('primary')} href={'/admin/informes?accion=nuevo&cliente='+cliente._id}>Crear informe</Link>
        </div>
      </section>
      <details open={!!initialPatient || !!initialAction} className="space-y-3"><summary className="cursor-pointer text-sm font-semibold">Asignaciones y personas atendidas diferenciadas</summary>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {services.length>0 && <details className="rounded-xl border p-3"><summary className="cursor-pointer font-medium">Coberturas por servicio</summary>
        {services.map(s=><div className="mt-2 border-t py-2 text-sm" key={s._id}>
          <Link className="underline font-medium" href={'/admin/servicios?accion=ver&servicio='+s._id}>{s.tipoServicio?.nombre||'Servicio histórico'} · {s.estado}</Link>
          {s.cobertura?<p>{estadosCobertura[s.cobertura.estado]?.label} · Cobrado {pesos(s.cobertura.abonado/100)} · Anulado {pesos(s.cobertura.anulado/100)} · {s.cobertura.saldo<0?'Sobrepago':'Pendiente'} {pesos(Math.abs(s.cobertura.saldo)/100)}</p>:<p>Sin cobertura</p>}
        </div>)}
      </details>}
      <details className="rounded-xl border p-3"><summary className="cursor-pointer font-medium">Asignaciones del cliente</summary>
        <ul className="mt-3 divide-y text-sm">{assignments.map((item) => <li key={item._id} className="flex flex-wrap justify-between gap-2 py-2">
          <span>{item.profesional?.nombreApellido || 'Profesional archivado'} · {item.activo ? 'Activa' : 'Inactiva'}</span>
          <div className="flex flex-wrap gap-2">
            {(item.activo || item.profesional?.activo && cliente.activo) && <button type="button" disabled={busy} onClick={() => perform(async () => { await apiFetch(`/api/asignaciones/${item._id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo: !item.activo }) }); await load(); })} className="px-2 text-[#1D4A74] underline">{item.activo ? 'Desactivar' : 'Reactivar'}</button>}
            <DeletePermanentlyButton label="Eliminar asignación" recordLabel={item.profesional?.nombreApellido || 'Asignación histórica'} endpoint={`/api/asignaciones/${item._id}/permanent`} onDeleted={load} />
          </div></li>)}{!assignments.length && <li className="py-2 text-slate-500">Sin asignaciones.</li>}</ul>
        {cliente.activo && <form className="mt-3 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); perform(async () => {
          await apiFetch('/api/asignaciones', { method: 'POST', body: JSON.stringify({ cliente: cliente._id, profesional: assignedProfessional }) }); setAssignedProfessional(''); await load();
        }); }}><select required aria-label="Profesional para asignar" value={assignedProfessional} onChange={(event) => setAssignedProfessional(event.target.value)} className={input}>
          <option value="">Seleccionar profesional</option>{profiles.Profesional.filter((person) => !assignments.some((assignment) => assignment.profesional?._id === person._id)).map((person) => <option key={person._id} value={person._id}>{person.nombreApellido}</option>)}
        </select><button type="submit" disabled={busy} className={button}>Asignar</button></form>}
      </details>
      {cliente.activo && <details open={initialAction === 'nuevo' ? true : undefined} className="rounded-xl border p-3"><summary className="cursor-pointer font-medium">Agregar paciente a este contexto</summary>
        <form onSubmit={(event) => { event.preventDefault(); perform(async () => {
          const created = await apiFetch('/api/pacientes', { method: 'POST', body: JSON.stringify({ nombreApellido: newName, cliente: cliente._id }) });
          setNewName(''); await load(); setSelected(created._id);
        }); }} className="mt-3 flex flex-wrap gap-2"><input required aria-label="Nombre del nuevo paciente" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Nombre y apellido" className={input} />
          <button type="submit" disabled={busy} className={button}>Crear paciente</button></form>
        {available.length > 0 && <form onSubmit={(event) => { event.preventDefault(); perform(async () => { await manageLink(existing, { tipo: 'Cliente', perfil: cliente._id, activo: true, accesoInformes: false }); await load(); setSelected(existing); setExisting(''); }); }} className="mt-3 flex flex-wrap gap-2">
          <select aria-label="Paciente existente" required value={existing} onChange={(event) => setExisting(event.target.value)} className={input}>
            <option value="">Paciente existente</option>{available.map((item) => <option key={item._id} value={item._id}>{item.nombreApellido}</option>)}
          </select><button type="submit" disabled={busy} className={button}>Vincular</button></form>}
      </details>}
      {initialPatient && !error && !selected && <p className="text-sm text-amber-800">El paciente solicitado no está disponible en los vínculos de este cliente.</p>}
      {patients.length > 0 ? <label className="grid max-w-sm gap-1 text-sm">Paciente<select value={selected} onChange={(event) => { setSelected(event.target.value); setTab('accesos'); setPatientForm(null); }} className={input}>
        {!selected && <option value="">Seleccionar paciente</option>}
        {patients.map((item) => <option key={item._id} value={item._id}>{item.nombreApellido}{!item.activo && ' · Inactivo'}</option>)}
      </select></label> : <p className="text-sm text-slate-600">No hay pacientes vinculados.</p>}
      {patient && <>
        <div className="flex flex-wrap items-center gap-2 text-sm"><p>{patient.dni && `DNI ${documentLabel(patient)} · `}Nacimiento {fechaArgentina(patient.fechaNacimiento?.slice(0, 10))}</p>
          <button type="button" onClick={() => setPatientForm({ nombreApellido: patient.nombreApellido, dni: patient.dni || '', fechaNacimiento: patient.fechaNacimiento?.slice(0, 10) || '' })} className="text-[#1D4A74] underline">Editar datos</button>
          <button type="button" disabled={busy} onClick={() => perform(async () => { await apiFetch(`/api/pacientes/${selected}`, { method: 'PATCH', body: JSON.stringify({ activo: !patient.activo }) }); await load(); })} className="text-[#1D4A74] underline">{patient.activo ? 'Desactivar' : 'Reactivar'}</button>
          <DeletePermanentlyButton endpoint={`/api/pacientes/${selected}/permanent`} recordLabel={patient.nombreApellido} onDeleted={load} />
        </div>
        {patientForm && <form className="flex flex-wrap items-end gap-2 rounded-xl border p-3" onSubmit={(event) => { event.preventDefault(); perform(async () => {
          await apiFetch(`/api/pacientes/${selected}`, { method: 'PATCH', body: JSON.stringify({ ...patientForm, fechaNacimiento: patientForm.fechaNacimiento || null }) });
          setPatientForm(null); await load();
        }); }}>
          <label className="grid gap-1 text-sm">Nombre<input required maxLength={160} value={patientForm.nombreApellido} onChange={(e) => setPatientForm({ ...patientForm, nombreApellido: e.target.value })} className={input} /></label>
          <label className="grid gap-1 text-sm">DNI<input maxLength={30} value={patientForm.dni} onChange={(e) => setPatientForm({ ...patientForm, dni: e.target.value })} className={input} /></label>
          <label className="grid gap-1 text-sm">Nacimiento<input type="date" value={patientForm.fechaNacimiento} onChange={(e) => setPatientForm({ ...patientForm, fechaNacimiento: e.target.value })} className={input} /></label>
          <button type="submit" disabled={busy} className={button}>Guardar</button><button type="button" onClick={() => setPatientForm(null)} className="p-2 text-sm">Cancelar</button>
        </form>}
        <div className="flex gap-2 border-b pb-2 text-sm">{[['accesos', 'Responsables y profesionales'], ['informes', 'Informes']].map(([key, label]) =>
          <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)} className={`rounded-lg px-3 py-2 ${tab === key ? 'bg-[#1D4A74] text-white' : 'bg-slate-50'}`}>{label}</button>)}</div>
        {tab === 'accesos' && <>
          <ul className="divide-y text-sm">{links.map((link) => <li key={link._id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>{link.perfil?.nombreApellido || 'Perfil archivado'} · {link.tipo === 'Cliente' ? 'Responsable' : 'Profesional'} · {link.activo ? (link.accesoInformes ? 'Con acceso a informes' : 'Sin acceso a informes') : 'Acceso revocado'}</span>
            {link.perfil?.activo && <div className="flex gap-2">
              {link.activo && <button type="button" disabled={busy} onClick={() => perform(() => manageLink(selected, { tipo: link.tipo, perfil: link.perfil._id, activo: true, accesoInformes: !link.accesoInformes }))} className="px-2 text-[#1D4A74] underline">{link.accesoInformes ? 'Quitar permiso de informes' : 'Autorizar informes'}</button>}
              <button type="button" disabled={busy} onClick={() => perform(() => manageLink(selected, { tipo: link.tipo, perfil: link.perfil._id, activo: !link.activo, accesoInformes: false }))} className="px-2 underline">{link.activo ? 'Revocar acceso' : 'Restablecer acceso básico'}</button>
            </div>}
          </li>)}</ul>
          {patient.activo && <form onSubmit={(event) => { event.preventDefault(); perform(async () => { await manageLink(selected, { ...linkForm, activo: true }); setLinkForm({ ...linkForm, perfil: '' }); }); }} className="flex flex-wrap items-center gap-2 rounded-xl border p-3 text-sm">
            <select aria-label="Tipo de perfil" value={linkForm.tipo} onChange={(event) => setLinkForm({ ...linkForm, tipo: event.target.value, perfil: '' })} className={input}><option value="Profesional">Profesional</option><option value="Cliente">Responsable</option></select>
            <select required aria-label="Perfil a autorizar" value={linkForm.perfil} onChange={(event) => setLinkForm({ ...linkForm, perfil: event.target.value })} className={input}>
              <option value="">Seleccionar perfil</option>{profiles[linkForm.tipo].map((item) => <option key={item._id} value={item._id}>{item.nombreApellido}</option>)}
            </select><label className="flex items-center gap-1"><input type="checkbox" checked={linkForm.accesoInformes} onChange={(event) => setLinkForm({ ...linkForm, accesoInformes: event.target.checked })} />Autorizar informes</label>
            <button type="submit" disabled={busy} className={button}>Guardar acceso</button>
          </form>}
        </>}
        {tab === 'informes' && <InformesPanel key={selected} patientId={selected} role="admin" professionals={profiles.Profesional} />}
      </>}
      </details>
    </div>
  </Modal>;
}
