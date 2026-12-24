import {estadosCobertura} from '@/lib/estados';
import Link from 'next/link';
import { CalendarDays, Pencil } from 'lucide-react';
import Modal from '@/components/Modal';
import Button, { buttonClass } from '@/components/Button';
import EstadoBadge from '@/components/EstadoBadge';
import { estadosServicio } from '@/lib/estados';
import { fechaArgentina, hoyArgentina, pesos } from '@/lib/regional';

function upcoming(service) {
  if (service.estado!=='activo') return;
  const today=hoyArgentina();
  const date=new Date([today,service.fechaInicio.slice(0,10)].sort().at(-1));
  const time=new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/La_Rioja',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(new Date());
  for(let i=0;i<=7;i++,date.setUTCDate(date.getUTCDate()+1)){
    const key=date.toISOString().slice(0,10);
    if (service.fechaFin && key>service.fechaFin.slice(0,10)) return;
    if (key===today && time>service.horaInicio) continue;
    if (service.diasSemana.includes(date.getUTCDay())) return fechaArgentina(key)+' · '+service.horaInicio;
  }
}
export default function ServiceDetails({service:s,title,period,days,edit,close}) {
  const c=s.cobertura;
  const due=c?.saldo;
  const next=upcoming(s);
  const reports='/admin/informes?servicio='+s._id;
  return <Modal title="Ficha del servicio" size="max-w-3xl" onClose={close}>
    <div className="grid gap-4 text-sm">
      <header className="flex flex-wrap items-center gap-3 rounded-xl bg-[#13334d] p-5 text-white">
        <CalendarDays/><h2 className="text-xl font-semibold">{title}</h2><EstadoBadge estado={s.estado} catalogo={estadosServicio}/><strong className="ml-auto text-xl">{pesos(s.importe)}</strong>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-xl border border-slate-200 p-4 space-y-2"><h3 className="font-bold">Personas vinculadas</h3>
          <p>Cliente · {s.cliente?.nombreApellido || 'Archivado'}</p>{s.paciente && <p>Persona atendida · {s.paciente.nombreApellido}</p>}
          <p>Profesional · {s.profesional?.nombreApellido || 'Archivado'}</p>
        </section>
        <section className="rounded-xl border border-slate-200 p-4 space-y-2"><h3 className="font-bold">Programación</h3>
          <p>{period}</p><p>{days} · {s.horaInicio} a {s.horaFin}</p>
          {next && <p className="text-teal-800">Próxima prestación · {next}</p>}
          {s.cierreOperativo && <p>Cierre · {fechaArgentina(s.cierreOperativo)}</p>}
          {!s.fechaFin && !s.cierreOperativo && ['finalizado','cancelado'].includes(s.estado) && <p>Sin fecha histórica de cierre</p>}
        </section>
      </div>
      {c?<section className="rounded-xl bg-teal-50 p-4 space-y-3"><h3 className="font-bold">Cobertura · {c.anulado?estadosCobertura[c.estado]?.label:due<0?'Sobrepago histórico':due===0?'Abonado':c.totalPagado?'Parcialmente abonado':'Impago'}</h3>
        <div className="flex flex-wrap gap-4">Total {pesos(c.totalServicio)} · Abonado {pesos(c.totalPagado)} {c.anulado>0 && <span>Anulado {pesos(c.anulado/100)}</span>}<strong>Pendiente {pesos(Math.max(due,0)/100)}</strong></div>
        <Link className={buttonClass('view','soft')} href={'/admin/finanzas?servicio='+s._id+'&accion=ver'}>Consultar cobertura</Link>
        {due>0 && <Link className={buttonClass('success')} href={'/admin/finanzas?servicio='+s._id+'&accion=cobrar'}>Registrar pago</Link>}
      </section>:<p>Sin cobertura registrada</p>}
      {s.indicaciones && <p className="whitespace-pre-wrap break-words"><b>Indicaciones</b> · {s.indicaciones}</p>}
      {s.observacionesInternas && <p className="whitespace-pre-wrap break-words"><b>Observaciones internas</b> · {s.observacionesInternas}</p>}
      <div className="flex gap-2 flex-wrap"><Button icon={Pencil} variant="edit" onClick={edit}>Editar servicio</Button>
        <Link className={buttonClass('document','soft')} href={reports}>Ver informes</Link>
        {s.cliente && s.profesional && <Link className={buttonClass('document')} href={reports+'&accion=nuevo'}>Crear informe</Link>}
      </div>
    </div>
  </Modal>;
}
