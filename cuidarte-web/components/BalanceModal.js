'use client';

import {useRef,useState} from 'react';
import {Ban} from 'lucide-react';
import {apiFetch} from '@/lib/api';
import {pesos} from '@/lib/regional';
import {estadosServicio} from '@/lib/estados';
import Modal from './Modal';
import Button from './Button';

export default function BalanceModal({row,cancel=false,onClose,onRefresh}) {
  const [decision,setDecision]=useState(cancel?'':'anular');
  const [reuse,setReuse]=useState(false);
  const [motive,setMotive]=useState('');
  const [reason,setReason]=useState('');
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [stale,setStale]=useState(false);
  const sending=useRef(false);
  const id=useRef(null);
  const waive=decision==='anular';
  const positive=row.saldo>0;
  const description=reuse?reason:motive;
  const valid=confirmed && (!cancel || (reason.trim() && (!positive || decision))) && (!waive || (positive && description.trim()));
  function close(){
    if(sending.current) return;
    if(stale) onRefresh();
    else onClose();
  }
  async function submit(event) {
    event.preventDefault();
    if(!valid || sending.current || stale) return;
    sending.current=true;
    setBusy(true);
    setError('');
    id.current??=crypto.randomUUID();
    try{
      await apiFetch(cancel?'/api/servicios/'+row.servicio:'/api/coberturas/'+row.cobertura+'/anular-saldo',{
        method:cancel?'DELETE':'POST',
        body:JSON.stringify({operacion:id.current,confirmar:true,decision:decision||undefined,saldoEsperado:row.saldo??0,
          motivoCancelacion:cancel?reason:undefined,motivoAnulacion:waive?description:undefined})
      });
      onRefresh();
    }catch(e){
      setError(e.message);
      if(e.status===409) setStale(true);
      sending.current=false;
      setBusy(false);
    }
  }
  const money=n=>n==null?'Sin cobertura':pesos(n/100);
  return <Modal title={cancel?'Cancelar servicio':'Anular saldo pendiente'} onClose={close} closeOnEscape={!busy} showCloseButton={!busy} size="max-w-xl">
    <form className="grid gap-4 text-sm" onSubmit={submit}>
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4">
        {[['Cliente',row.cliente],['Servicio',row.tipo],['Estado operativo',estadosServicio[row.estado]?.label],
          ['Contratado',money(row.total)],['Abonado',money(row.abonado)],[row.saldo<0?'Sobrepago histórico':'Saldo pendiente',money(row.saldo==null?null:Math.abs(row.saldo))]].map(([label,value])=>
          <div key={label}><dt className="text-slate-600">{label}</dt><dd className="font-semibold break-words">{value||'Sin informar'}</dd></div>)}
      </dl>
      <fieldset className="grid gap-3" disabled={busy||stale} onChange={()=>setConfirmed(false)}>
        {cancel && positive && <fieldset className="grid gap-2"><legend className="font-semibold mb-2">¿Qué hacemos con el saldo?</legend>
          {['mantener','anular'].map(value=><label key={value} className="rounded-lg border p-3 hover:bg-slate-50 cursor-pointer">
            <input type="radio" required name="decision" value={value} checked={decision===value} onChange={()=>setDecision(value)}/> {value==='mantener'?'Mantener saldo pendiente':'Anular saldo pendiente'}
          </label>)}</fieldset>}
        {cancel && <label className="grid gap-1">Motivo de cancelación<input className="cu-control" maxLength={160} value={reason} onChange={e=>setReason(e.target.value)} required/></label>}
        {waive && <><div className="rounded-xl p-4 bg-rose-50 text-rose-950"><strong className="block mb-1">Se anularán {money(row.saldo)}</strong>
          Esta operación elimina la obligación de cobrar el saldo restante, pero conserva el historial del servicio y los pagos realizados. No genera movimientos de caja.</div>
          {cancel && <label><input type="checkbox" checked={reuse} onChange={e=>setReuse(e.target.checked)}/> Usar el mismo motivo para la anulación</label>}
          {!reuse && <label className="grid gap-1">Motivo de anulación<textarea className="cu-control" required maxLength={160} value={motive} onChange={e=>setMotive(e.target.value)}/></label>}</>}
      </fieldset>
      <label><input type="checkbox" checked={confirmed} required disabled={busy||stale} onChange={e=>setConfirmed(e.target.checked)}/> Revisé los datos y confirmo {cancel?'la cancelación':'la anulación'}{cancel&&waive?' y la anulación del saldo':''}.</label>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={busy} onClick={close}>{stale?'Volver y actualizar':'Volver'}</Button>
        <Button type="submit" icon={Ban} variant="danger" busy={busy} disabled={!valid||stale}>{cancel?'Confirmar cancelación':'Confirmar anulación'}</Button>
      </div>
    </form>
  </Modal>;
}
