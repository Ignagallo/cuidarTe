"use client";

import { useCallback, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { hoyArgentina, pesos } from '@/lib/regional';

const field = 'rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm';
const action = 'rounded-lg bg-[#1D4A74] px-3 py-1.5 text-sm text-white disabled:opacity-50';

export default function HonorariosServicio({ service, accounts }) {
  const [obligations, setObligations] = useState([]);
  const [selection, setSelection] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const booking = useRef(null);
  const load = useCallback(async () => {
    const records = await apiFetch(`/api/finanzas/obligaciones?servicio=${service._id}`);
    setObligations(records);
  }, [service._id]);

  async function perform(task) {
    setBusy(true); setError('');
    try { await task(); } catch (error) { setError(error.message); } finally { setBusy(false); }
  }

  function save(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const form = event.currentTarget;
    perform(async () => {
      if (selection) {
        booking.current ||= crypto.randomUUID();
        await apiFetch(`/api/finanzas/obligaciones/${selection._id}/pagos`, { method: 'POST', body: JSON.stringify({ ...data, operacion: booking.current }) });
        setSelection(null);
      } else {
        await apiFetch('/api/finanzas/obligaciones', { method: 'POST', body: JSON.stringify({ ...data, tipo: 'honorario', servicio: service._id, profesional: service.profesional._id }) });
        form.reset();
      }
      booking.current = null;
      await load();
    });
  }

  return <details className="rounded-xl border p-3" onToggle={(event) => { if (event.currentTarget.open) perform(load); }}>
    <summary className="cursor-pointer font-semibold">Honorarios y pagos del servicio</summary>
    {error && <p role="alert" className="py-2 text-sm text-red-800">{error}</p>}
    <ul className="my-2 divide-y text-sm">{obligations.map((item) => <li key={item._id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <span>{item.concepto} · {pesos(item.saldoCentavos / 100)} pendientes</span>
      {item.saldoCentavos > 0 && <button type="button" disabled={busy} onClick={() => { booking.current = null; setSelection(item); }} className={action}>Registrar pago</button>}
    </li>)}{!obligations.length && !busy && <li className="py-2 text-slate-500">Sin obligaciones vinculadas.</li>}</ul>
    {selection ? <form onSubmit={save} onChange={() => { booking.current = null; }} className="flex flex-wrap items-end gap-2 text-sm">
      <label className="grid gap-1">Cuenta<select required name="cuenta" className={field}><option value="">Seleccionar</option>{accounts.map((item) => <option key={item._id} value={item._id}>{item.nombre}</option>)}</select></label>
      <label className="grid gap-1">Importe<input name="monto" required inputMode="decimal" className={field} /></label>
      <label className="grid gap-1">Fecha<input name="fecha" type="date" required defaultValue={hoyArgentina()} className={field} /></label>
      <button type="submit" disabled={busy || !accounts.length} className={action}>Confirmar pago</button>
      <button type="button" disabled={busy} onClick={() => setSelection(null)} className="px-2">Cancelar</button>
    </form> : service.profesional?._id && <form onSubmit={save} className="flex flex-wrap items-end gap-2 text-sm">
      <label className="grid gap-1">Concepto<input name="concepto" required maxLength={160} className={field} /></label>
      <label className="grid gap-1">Honorario acordado<input name="importe" required inputMode="decimal" className={field} /></label>
      <label className="grid gap-1">Vencimiento<input name="vencimiento" type="date" className={field} /></label>
      <button type="submit" disabled={busy} className={action}>Registrar honorario</button>
    </form>}
  </details>;
}
