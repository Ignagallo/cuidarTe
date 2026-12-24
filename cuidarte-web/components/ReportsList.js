'use client';
import {useState} from 'react';
import { Eye, FileText } from 'lucide-react';
import AdminDataTable,{PageHeader,Metrics,TableToolbar,SearchInput} from './AdminTable';
import {useAdminTable} from './AdminTableControls';
import Button from './Button';
import {fechaArgentina} from '@/lib/regional';
import {normalizeSearch} from '@/lib/search';

export default function ReportsList({rows,initial,loading,error,retry,create,select,busy,admin}) {
  const [filters,set]=useState(initial);
  const change=(key,value)=>set(previous=>({...previous,[key]:value}));
  const list=rows.filter(row=>
    ['cliente','profesional','servicio'].every(k=>!filters[k]||filters[k]===row[k]) &&
    (!filters.estado||filters.estado===row.status) && (!filters.fecha||filters.fecha===row.emision) &&
    normalizeSearch([row.titulo,row.autor,...Object.values(row.labels)].join(' ')).includes(normalizeSearch(filters.q||'')));
  const table=useAdminTable(list,JSON.stringify(filters),{sorters:{fecha:{label:'Emisión',value:r=>r.emision},titulo:{label:'Título',value:r=>r.titulo}}});
  const columns=[{key:'titulo',label:'Título',primary:true,render:r=><strong>{r.titulo || 'Sin título'}</strong>},
    ...[['cliente','Cliente'],['servicio','Servicio'],['profesional','Profesional']].map(([key,label])=>({key,label,render:r=>r.labels[key]||'—'})),
    {key:'autor',label:'Autor',render:r=>r.autor||'Sin registrar'},
    {key:'fecha',label:'Emisión',render:r=>fechaArgentina(r.emision)},
    {key:'status',label:'Estado',render:r=><span className="rounded-lg bg-slate-100 px-2 py-1 text-xs">{r.status}</span>},
    {key:'actions',label:'Acciones',actions:true,render:r=><Button variant="view" appearance="soft" size="sm" icon={Eye} disabled={busy} onClick={()=>select(r)}>{r.editable?'Ver y gestionar':'Ver informe'}</Button>}];
  const fields=[['cliente','Cliente'],['profesional','Profesional'],['servicio','Servicio']];
  return <>
    <PageHeader title="Informes" icon={FileText} description="Consultá informes y versiones de las prestaciones autorizadas." actionLabel="Nuevo informe" action={create}/>
    {admin && <Metrics items={['Borrador','Publicado','Rectificado','Anulado'].map(label=>({label,value:rows.filter(r=>r.status===label).length,onClick:()=>change('estado',label)}))}/>}
    <TableToolbar table={table} active={Object.values(filters).some(Boolean)} onClear={()=>set({})}>
      <SearchInput label="Buscar por título, autor o persona" value={filters.q||''} onChange={value=>change('q',value)}/>
      {fields.map(([key,label])=>{
        const options=new Map(rows.filter(r=>r[key]).map(r=>[r[key],r.labels[key]||'Histórico']));
        return <select className="cu-control max-w-full" key={key} value={filters[key]||''} aria-label={label} onChange={e=>change(key,e.target.value)}>
          <option value="">{label}</option>
          {filters[key]&&!options.has(filters[key])&&<option value={filters[key]}>{label} seleccionado</option>}
          {[...options].map(([id,name])=><option key={id} value={id}>{name}{key==='servicio'?' · '+id.slice(-6):''}</option>)}
        </select>;
      })}
      <select className="cu-control" aria-label="Estado del informe" value={filters.estado||''} onChange={e=>change('estado',e.target.value)}>
        <option value="">Todos los estados</option>{['Borrador','Publicado','Rectificado','Anulado','Archivado'].map(s=><option key={s}>{s}</option>)}
      </select>
      <label className="text-sm">Emisión <input type="date" className="cu-control" value={filters.fecha||''} onChange={e=>change('fecha',e.target.value)}/></label>
    </TableToolbar>
    <AdminDataTable table={table} columns={columns} loading={loading} error={error} onRetry={retry}/>
  </>;
}
