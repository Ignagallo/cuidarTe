"use client";

import { useCallback, useEffect, useState, useContext, useRef } from 'react';
import { apiFetch, downloadDocument, uploadPrivatePDF } from '@/lib/api';
import Modal from './Modal';
import AdminAuthContext from './AdminAuthContext';
import ReportsList from './ReportsList';
import DocumentActions from '@/app/admin/finanzas/DocumentActions';
import { fechaArgentina, hoyArgentina } from '@/lib/regional';
import PrivatePdfPreview from './PrivatePdfPreview';
import Button from './Button';
import { FileText, Pencil } from 'lucide-react';

const fields = { parrafo: 'Párrafo', titulo: 'Título', subtitulo: 'Subtítulo', negrita: 'Negrita', cursiva: 'Cursiva', lista: 'Lista', tabla: 'Tabla', salto: 'Salto de página' };
const input = 'cu-control w-full';
const blank = { cliente:'', servicio:'', emision:'', titulo: '', periodo: '', motivoRectificacion: '', bloques: [], profesional: '' };

function readBlock(block) {
  if (block.tipo === 'lista') return block.items.join('\n');
  if (block.tipo === 'tabla') return block.filas.map((row) => row.join(' | ')).join('\n');
  return block.texto || '';
}

function writeBlock(tipo, text) {
  if (tipo === 'lista') return { tipo, items: text.split('\n') };
  if (tipo === 'tabla') return { tipo, filas: text.split('\n').filter(Boolean).map((line) => line.split('|').map((cell) => cell.trim())) };
  if (tipo === 'salto') return { tipo };
  return { tipo, texto: text };
}

function Preview({ blocks }) {
  return <div className="max-w-3xl space-y-2 rounded-xl border bg-white p-4 text-sm">
    {blocks.map((block, index) => {
      if (block.tipo === 'salto') return <hr key={index} className="border-dashed" />;
      if (block.tipo === 'lista') return <ul key={index} className="list-disc pl-5">{block.items.map((item, itemIndex) => <li key={itemIndex}>{item}</li>)}</ul>;
      if (block.tipo === 'tabla') return <div key={index} className="overflow-x-auto"><table className="w-full border-collapse"><tbody>{block.filas.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex} className="border p-2">{cell}</td>)}</tr>)}</tbody></table></div>;
      if (block.tipo === 'titulo') return <h3 key={index} className="text-xl font-semibold">{block.texto}</h3>;
      if (block.tipo === 'subtitulo') return <h4 key={index} className="text-base font-semibold">{block.texto}</h4>;
      return <p key={index} className={`whitespace-pre-wrap ${block.tipo === 'negrita' ? 'font-semibold' : block.tipo === 'cursiva' ? 'italic' : ''}`}>{block.texto}</p>;
    })}
  </div>;
}

export default function InformesPanel({ patientId, role, professionals = [], standalone=false, services=[], initialReportId, initialCreate = false }) {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(blank);
  const [mode, setMode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState(null);
  const [showPDF, setShowPDF] = useState(false);
  const admin = role === 'admin' || role === 'superadmin';
  const canCreate = admin || role === 'profesional';

  const [catalog,setCatalog]=useState({clients:[],pros:[],services:[]});
  const [loading,setLoading]=useState(true);
  const [initial,setInitial]=useState(null);
  const {registerUnsavedForm}=useContext(AdminAuthContext);
  const running=useRef(false);
  const load = useCallback(async (signal) => {
    setLoading(true);
    try {
      const [list,clients,pros,services]=await Promise.all([
        apiFetch('/api/informes'+(patientId?'?paciente='+patientId:''),{signal}),
        ...['clientes','profesionales','servicios'].map(resource=>admin&&standalone?apiFetch('/api/'+resource,{signal}):[])
      ]);
      if(!signal?.aborted){setItems(admin||patientId?list:list.filter(item=>!item.paciente));setCatalog({clients,pros,services});setError('');}
    } catch(error){if(!signal?.aborted)setError(error.message);}
    finally {if(!signal?.aborted)setLoading(false);}
  },[patientId,admin,standalone]);
  useEffect(()=>{
    const request=new AbortController();
    const query=standalone?Object.fromEntries(new URLSearchParams(location.search)):{};
    const preset={cliente:query.cliente||'',servicio:query.servicio||'',estado:query.estado==='borrador'?'Borrador':''};
    setInitial(preset);
    setSelected(null);
    setForm({...blank,cliente:preset.cliente,servicio:preset.servicio,emision:hoyArgentina()});
    setMode(initialCreate||query.accion==='nuevo'?'edit':'');
    load(request.signal);
    if(initialReportId) apiFetch('/api/informes/'+initialReportId,{signal:request.signal}).then(r=>{
      if(!request.signal.aborted){setSelected(r);setMode('view');}
    }).catch(e=>{if(!request.signal.aborted)setError(e.message);});
    return ()=>request.abort();
  },[load,initialReportId,initialCreate,standalone]);
  useEffect(()=>{
    registerUnsavedForm('informe',mode==='edit');
    return ()=>registerUnsavedForm('informe',false);
  },[registerUnsavedForm,mode]);
  const available=standalone?catalog.services:services;
  const pros=standalone?catalog.pros:professionals;
  const service=available.find(s=>s._id===form.servicio);
  const person=service?.cliente?._id||form.cliente;
  const responsible=form.profesional || service?.profesional?._id || '';
  const statuses={borrador:'Borrador',publicado:'Publicado',rectificado:'Rectificado',archivado:'Archivado',anulado:'Anulado'};
  const rows=items.map(r=>({...r,labels:{...r.identificacion,cliente:r.identificacion?.cliente||r.identificacion?.paciente},
    status:r.borrador?'Borrador':statuses[r.estado]}));
  function create(){
    setSelected(null);setFile(null);setShowPDF(false);setMode('edit');setError('');
    setForm({...blank,cliente:initial.cliente,servicio:initial.servicio,emision:hoyArgentina()});
  }
  function close(){
    if(busy || (mode==='edit'&&!confirm('¿Cerrar sin guardar este borrador?')))return;
    setMode('');setSelected(null);setFile(null);setShowPDF(false);setError('');
  }

  async function perform(task) {
    if (running.current) return;
    running.current=true;
    setBusy(true);
    setError('');
    try { await task(); }
    catch (error) { setError(error.message); }
    finally { running.current=false;setBusy(false); }
  }

  function select(item) {
    return perform(async () => {
      const report = await apiFetch(`/api/informes/${item._id}`);
      setSelected(report);
      setShowPDF(false);
      setFile(null);
      setMode('view');
    });
  }

  function edit() {
    const source = selected.contenido || blank;
    setForm({ ...blank, ...source, emision:draft?source.emision||hoyArgentina():hoyArgentina(), motivoRectificacion: draft ? source.motivoRectificacion || '' : '',
      bloques: source.archivo ? [] : source.bloques || [], quitarPDF: false });
    setMode('edit');
  }

  function save(event) {
    event.preventDefault();
    perform(async () => {
      const id = selected?._id;
      let report = await apiFetch(id ? `/api/informes/${id}` : '/api/informes', {
        method: id ? 'PUT' : 'POST', body: JSON.stringify({ ...form, actualizado:selected?.actualizado, profesional:responsible, cliente:person, paciente:patientId }),
      });
      setSelected(report);
      if (file) report = await uploadPrivatePDF(`/api/informes/${report._id}/archivo`, file);
      setSelected(report);
      setFile(null);
      setMode('view');
      await load();
    });
  }

  function handleAction(verb) {
    return perform(async () => {
      const motivo=verb==='archivar'?prompt('Motivo de la anulación. Se conservará el historial.')?.trim():undefined;
      if (verb==='archivar'&&!motivo) return;
      if (verb==='publicar'&&!confirm('¿Publicar esta versión para los destinatarios autorizados?')) return;
      if (verb==='borrador'&&!confirm('¿Eliminar este borrador?')) return;
      const report = await apiFetch(`/api/informes/${selected._id}/${verb}`, { method:verb==='borrador'?'DELETE':'POST',body:JSON.stringify({motivo,borrador:selected.contenido?._id}) });
      if(verb==='borrador'){setMode('');setSelected(null);await load();return;}
      setSelected(report);
      await load();
    });
  }

  function download(params = '', original = false) {
    return perform(() => downloadDocument(`/api/informes/${selected._id}/documento${params}`, original ? 'informe-original.pdf' : 'informe-cuidarte.pdf'));
  }

  function setBlock(index, block) {
    setForm({ ...form, bloques: form.bloques.map((current, position) => position === index ? block : current) });
  }

  const draft=selected?.borrador;
  return <section className="space-y-4 min-w-0 text-slate-800">
    {initial && <ReportsList initial={initial} rows={rows} loading={loading} error={!mode&&error} retry={()=>load()} create={canCreate?create:null} select={select} busy={busy} admin={admin}/>}
    {mode && <Modal title={mode==='edit'?(selected?'Editar informe':'Nuevo informe'):'Detalle del informe'} onClose={close} size="max-w-4xl" zIndexClass="z-[70]" showCloseButton={!busy} closeOnEscape={!busy}>
    {busy && <p role="status" className="pb-2 text-sm text-slate-600">Actualizando informe…</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
    {mode === 'edit' && <form onSubmit={save} className="space-y-3 rounded-xl border p-4">
      {!selected && !patientId && <div className="grid gap-3 sm:grid-cols-2">
        {admin && <label className="grid gap-1 text-sm">Cliente<select className={input} required value={person} onChange={e=>setForm({...form,cliente:e.target.value,servicio:'',profesional:'',confirmarResponsable:false})}>
          <option value="">Elegir cliente</option>{catalog.clients.map(c=><option key={c._id} value={c._id}>{c.nombreApellido}</option>)}
        </select></label>}
        <label className="grid gap-1 text-sm">Servicio{admin?' (opcional)':''}<select className={input} value={form.servicio} required={!admin}
          onChange={e=>setForm({...form,servicio:e.target.value,profesional:'',confirmarResponsable:false})}>
          <option value="">{admin?'Informe directo':'Elegir servicio'}</option>
          {available.filter(s=>!form.cliente||s.cliente?._id===form.cliente).map(s=><option key={s._id} value={s._id}>{s.tipoServicio?.nombre} · {s.cliente?.nombreApellido} · {fechaArgentina(s.fechaInicio?.slice(0,10))} · {s._id.slice(-6)}</option>)}
        </select></label>
        {service && <div className="sm:col-span-2 text-sm text-teal-800">{service.paciente?.nombreApellido && 'Persona atendida · '+service.paciente.nombreApellido+' · '}{service.profesional?.nombreApellido}</div>}
        {(service?.historialProfesionales?.length>0 || service?.requiereConfirmarResponsable) && <label className="sm:col-span-2"><input type="checkbox" required checked={!!form.confirmarResponsable} onChange={e=>setForm({...form,confirmarResponsable:e.target.checked})}/> Verifiqué la asignación profesional para el período informado</label>}
      </div>}
      <label className="block text-sm">Fecha de emisión<input className={input} type="date" required value={form.emision} onChange={e=>setForm({...form,emision:e.target.value})}/></label>
      <label className="block text-sm">Título<input required maxLength={160} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className={input} /></label>
      <label className="block text-sm">Período<input maxLength={60} value={form.periodo} onChange={(e) => setForm({ ...form, periodo: e.target.value })} className={input} /></label>
      {admin && !selected && <label className="block text-sm">Profesional responsable<select required={!!service || !!patientId} value={responsible} onChange={(e) => setForm({ ...form, profesional: e.target.value })} className={input}>
        <option value="">Seleccionar</option>{pros.filter(p=>!service || p._id===service.profesional?._id || service.historialProfesionales?.some(h=>h.profesional===p._id)).map((person) => <option key={person._id} value={person._id}>{person.nombreApellido}</option>)}
      </select></label>}
      {selected?.versiones?.length > 0 && <label className="block text-sm">Motivo de rectificación<input required maxLength={300} value={form.motivoRectificacion || ''} onChange={(e) => setForm({ ...form, motivoRectificacion: e.target.value })} className={input} /></label>}
      {form.archivo && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.quitarPDF} onChange={(e) => setForm({ ...form, quitarPDF: e.target.checked })} />Quitar el PDF del borrador</label>}
      <label className="block text-sm">PDF externo original<input type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} className={input} /></label>
      {!file && (!form.archivo || form.quitarPDF) && <div className="space-y-3">
        {form.bloques.map((block, index) => <div key={index} className="space-y-2 rounded-lg bg-slate-50 p-3">
          <div className="flex justify-between gap-2"><select aria-label={`Formato del bloque ${index + 1}`} value={block.tipo} onChange={(e) => setBlock(index, writeBlock(e.target.value, readBlock(block)))} className={input}>
            {Object.entries(fields).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select><button type="button" className="text-sm text-red-800" onClick={() => setForm({ ...form, bloques: form.bloques.filter((_, position) => position !== index) })}>Quitar</button></div>
          {block.tipo !== 'salto' && <textarea aria-label={`Contenido del bloque ${index + 1}`} value={readBlock(block)} rows={6} maxLength={4000} placeholder={block.tipo === 'tabla' ? 'Separá las columnas con | y las filas con un salto de línea' : undefined} onChange={(e) => setBlock(index, writeBlock(block.tipo, e.target.value))} className={input} />}
        </div>)}
        <button type="button" onClick={() => setForm({ ...form, bloques: [...form.bloques, { tipo: 'parrafo', texto: '' }] })} className="text-sm text-[#1D4A74] underline">Agregar bloque</button>
        {form.bloques.length > 0 && <Preview blocks={form.bloques} />}
      </div>}
      <div className="flex flex-wrap gap-2"><Button type="submit" variant="success" busy={busy}>Guardar borrador</Button>
        <button type="button" disabled={busy} onClick={() => { if(confirm('¿Descartar cambios?')) {setMode(selected ? 'view' : '');setFile(null);} }} className="px-2 text-sm">Cancelar</button></div>
    </form>}
    {mode === 'view' && selected && <div className="space-y-3 rounded-xl border p-4">
      <h4 className="font-semibold">{selected.contenido?.titulo}</h4>
      <p className="text-sm">{selected.identificacion?.cliente} {selected.identificacion?.paciente} · {selected.identificacion?.servicio} · {selected.identificacion?.profesional}</p>
      <p className="text-sm">Autor · {selected.contenido?.autorNombre || 'Sin registrar'} · {fechaArgentina(selected.contenido?.emision)} · {draft?'Borrador':'Versión '+selected.version}</p>
      {selected.contenido?.periodo && <p className="text-sm">{selected.contenido.periodo}</p>}
      {!selected.contenido?.archivo && selected.contenido?.bloques?.length > 0 && <Preview blocks={selected.contenido.bloques} />}
      {selected.anulacion?.motivo && <p>Anulado · {selected.anulacion.motivo} · {selected.anulacion.nombre} · {fechaArgentina(selected.anulacion.fecha)}</p>}
      {showPDF && <PrivatePdfPreview endpoint={`/api/informes/${selected._id}/documento${draft ? '?borrador=true' : ''}`} />}
      <div className="flex flex-wrap gap-2">
        {selected.editable && <Button variant="edit" appearance="soft" disabled={busy} icon={Pencil} onClick={edit}>{draft ? 'Editar borrador' : 'Rectificar'}</Button>}
        {selected.editable && draft && <Button variant="success" busy={busy} onClick={() => handleAction('publicar')}>Publicar</Button>}
        {selected.contenido && <DocumentActions path={'/api/informes/'+selected._id} query={draft?'?borrador=true':''} name="informe" excel={false} print document/>}
        {draft && selected.editable && <Button variant="danger" disabled={busy} onClick={()=>handleAction('borrador')}>Eliminar borrador</Button>}
        {selected.contenido && <Button variant="document" appearance="soft" icon={FileText} onClick={() => setShowPDF(!showPDF)} aria-expanded={showPDF}>{showPDF ? 'Ocultar vista previa' : 'Ver PDF'}</Button>}
        {admin && selected.editable && selected.version>0 && <Button variant="danger" disabled={busy} onClick={()=>handleAction('archivar')}>Anular</Button>}
      </div>
      {selected.versiones?.length > 0 && <div className="text-sm">Versión publicada vigente · {selected.estado==='anulado'?'Anulada':selected.version}</div>}
      {selected.versiones?.length > 0 && <details><summary className="text-sm">Versiones publicadas</summary><ul className="text-sm">
        {selected.versiones.map((version) => <li key={version._id}><button type="button" onClick={() => download(`?version=${version._id}`)} className="py-1 underline">{fechaArgentina(version.publicadoEn)} · {version.titulo} · {version.autorNombre} {version.motivoRectificacion}</button><DocumentActions path={'/api/informes/'+selected._id} query={'?version='+version._id} name="informe" excel={false} print document/></li>)}
      </ul></details>}
    </div>}
    </Modal>}
  </section>;
}
