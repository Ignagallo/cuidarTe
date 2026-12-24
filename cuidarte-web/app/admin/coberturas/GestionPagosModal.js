"use client";

import { useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { fechaArgentina, fechaHoraArgentina, hoyArgentina, pesos } from '@/lib/regional';
import AdminAuthContext from '@/components/AdminAuthContext';
import Modal from '@/components/Modal';
import EstadoCoberturaBadge from './EstadoCoberturaBadge';
import HonorariosServicio from './HonorariosServicio';
import Button from '@/components/Button';
import { CircleDollarSign, Ban } from 'lucide-react';

const input = 'cu-control min-w-0';
const empty = { monto: '', medio: '', referencia:'', nota: '' };

export default function GestionPagosModal({ cobertura, paymentDetail, onClose, onUpdated }) {
  const { registerUnsavedForm, features } = useContext(AdminAuthContext);
  const [summary, setSummary] = useState(!!paymentDetail?.summary);
  const detail = paymentDetail && !paymentDetail.summary ? paymentDetail : null;
  const [data, setData] = useState(cobertura);
  const waived=data.anulacion?.centavos??0;
  const due=Math.round(data.totalServicio*100)-Math.round((data.totalPagado??0)*100)-waived;
  const [accounts, setAccounts] = useState([]);

  const [form, setForm] = useState(() => ({ ...empty, fecha: hoyArgentina() }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);

  const [reversal, setReversal] = useState(null);
  const [deadline, setDeadline] = useState(cobertura.vencimiento || '');
  const booking = useRef(null);
  const saving = useRef(false);
  const dirty = Boolean(form.monto || form.nota || form.referencia || reversal || deadline !== (data.vencimiento || ''));

  useEffect(() => {
    registerUnsavedForm('gestion-pago-form', dirty);
    return () => registerUnsavedForm('gestion-pago-form', false);
  }, [dirty, registerUnsavedForm]);

  useEffect(() => {
    if (!features.honorarios) return;
    const request = new AbortController();
    apiFetch('/api/finanzas/cuentas', { signal: request.signal })
      .then((items) => setAccounts(items.filter((account) => account.activa)))
      .catch((error) => { if (error.name !== 'AbortError') setError(error.message); })
      ;
    return () => request.abort();
  }, [features.honorarios]);

  function field(event) {
    const { name, value } = event.target;
    booking.current = null;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function perform(endpoint, method, payload, onSuccess) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch(endpoint, { method, body: JSON.stringify(payload) });
      setData(result);
      setChanged(true);
      onSuccess();
    } catch (error) { setError(error.message); }
    finally { saving.current = false; setBusy(false); }
  }

  function collect(event) {
    event.preventDefault();
    booking.current ||= crypto.randomUUID();
    perform(`/api/coberturas/${cobertura.servicio._id}/pagos`, 'POST', { ...form, operacion: booking.current }, () => {
      booking.current = null;
      setForm(empty);
    });
  }

  function close() {
    if (saving.current || (dirty && !confirm('¿Cerrar el formulario con cambios pendientes?'))) return;
    if (changed) onUpdated?.();
    else onClose();
  }

  return (
    <Modal title={detail?'Detalle del cobro':summary?'Detalle de cobertura':'Cobros de cobertura'} onClose={close} closeOnEscape={!busy} showCloseButton={!busy} size="max-w-4xl">
      <div className="space-y-5 text-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p>{cobertura.servicio?.tipoServicio?.nombre || 'Servicio'} · {cobertura.servicio?.cliente?.nombreApellido || 'Cliente'}</p>
            <p className="text-sm text-slate-600">{[cobertura.servicio?.paciente?.nombreApellido, cobertura.servicio?.profesional?.nombreApellido].filter(Boolean).join(' · ')}</p></div>
          <EstadoCoberturaBadge estado={data.estado} />
        </div>
        {detail && <div className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm">
          <strong className="block break-all text-teal-900">Operación {detail.operacion}</strong>
          <p>{fechaHoraArgentina(detail.fecha)} · {detail.situacion}</p>
          <p>{detail.responsable || 'Responsable sin registrar'} · {detail.medio} · {detail.caja ? 'Caja N.º '+detail.caja : 'Sin caja asociada'}</p>
          {detail.posterior != null && <p>Saldo después del cobro {pesos(detail.posterior/100)}</p>}
        </div>}
        <dl className="grid gap-2 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-3">
          {[['Total', data.totalServicio], ['Cobrado', data.totalPagado], ...(waived?[['Anulado',waived/100]]:[]),['Pendiente', Math.max(0,due)/100]].map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd className="font-semibold">{pesos(value)}</dd></div>
          ))}
        </dl>
        {waived>0 && <p className="rounded-lg p-3 bg-slate-100 break-words">Saldo anulado · {fechaHoraArgentina(data.anulacion.fecha)} · {data.anulacion.responsable} · {data.anulacion.motivo}</p>}
        {!waived && !detail && <form onSubmit={(event) => { event.preventDefault(); perform(`/api/coberturas/${data._id}`, 'PUT', { vencimiento: deadline }, () => {}); }} className="flex flex-wrap items-end gap-2 text-sm">
          <label className="grid gap-1">Vencimiento<input type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} className={input} /></label>
          <Button type="submit" variant="edit" appearance="soft" disabled={busy || deadline === (data.vencimiento || '')}>Guardar vencimiento</Button>
        </form>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
        {data.totalPagado > data.totalServicio && <p role="status" className="text-amber-800">El importe histórico supera el total del servicio. Requiere revisión.</p>}
        {summary && due>0 && <Button variant="success" onClick={()=>setSummary(false)}>Registrar pago</Button>}
        {!detail && !summary && cobertura.servicio?._id && due>0 && (
          <form onSubmit={collect} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">Importe a cobrar<input name="monto" required inputMode="decimal" value={form.monto} onChange={field} className={input}/></label>
            <label className="grid gap-1 text-sm">Medio de pago<select name="medio" required value={form.medio} onChange={field} className={input}><option value="">Elegir medio</option><option>Efectivo</option><option>Transferencia</option><option>Cheque</option></select></label>
            <label className="grid gap-1 text-sm">Referencia opcional<input name="referencia" maxLength={100} value={form.referencia} onChange={field} className={input}/></label>
            <label className="grid gap-1 text-sm">Observaciones<input name="nota" maxLength={300} value={form.nota} onChange={field} className={input}/></label>
            <Button onClick={()=>field({target:{name:'monto',value:(due/100).toFixed(2)}})} disabled={busy}>Completar saldo</Button>
            <Button type="submit" variant="success" icon={CircleDollarSign} busy={busy}>Registrar cobro</Button>
          </form>
        )}
        <ul className="divide-y rounded-xl border">
          {data.pagos?.map((payment,index) => (!detail || (payment._id || data._id+'-'+(index+1))===detail._id) && (
            <li key={payment._id || index} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <div className="min-w-0 break-words"><strong>{pesos(payment.monto)}</strong> · {fechaArgentina(payment.fechaOperativa || payment.fecha)} {payment.anulado && '· Anulado'}
                <p>{payment.medio || 'Medio sin informar'} · {payment.numeroCaja ? 'Caja '+payment.numeroCaja : 'Histórico'} {payment.referencia}</p>
                {payment.nota && <p className="text-slate-600">{payment.nota}</p>}
              </div>
              {!waived && !payment.anulado && payment.movimiento && payment._id && <div className="flex gap-2">
                <Button variant="danger" appearance="soft" size="sm" icon={Ban} disabled={busy} onClick={() => { setReversal({ id: payment._id, fecha: hoyArgentina(), operacion: crypto.randomUUID() }); }}>Anular</Button>
              </div>}
            </li>
          ))}
          {!data.pagos?.length && <li className="p-3 text-sm text-slate-500">Todavía no hay cobros registrados.</li>}
        </ul>
        {reversal && <form onSubmit={(event) => { event.preventDefault(); perform(`/api/coberturas/${data._id}/pagos/${reversal.id}`, 'DELETE', reversal, () => setReversal(null)); }} className="flex flex-wrap items-end gap-2 rounded-xl border border-red-200 p-3 text-sm">
          <p>La reversión se registrará hoy en la caja abierta.</p>
          <Button type="submit" variant="danger" busy={busy}>Confirmar anulación</Button>
          <Button disabled={busy} onClick={() => setReversal(null)}>Cancelar</Button>
        </form>}
        {features.honorarios && cobertura.servicio?._id && <HonorariosServicio service={cobertura.servicio} accounts={accounts} />}
      </div>
    </Modal>
  );
}
