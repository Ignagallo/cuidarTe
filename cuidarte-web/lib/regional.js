const moneda = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const fecha = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/La_Rioja', day: '2-digit', month: '2-digit', year: 'numeric' });
const fechaHora = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/La_Rioja', day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23' });

export function pesos(value) {
  return moneda.format(value ?? 0);
}

export function fechaArgentina(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value.split('-').reverse().join('/');
  return value ? fecha.format(new Date(value)) : '—';
}

export function hoyArgentina() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/La_Rioja', dateStyle: 'short' }).format(new Date());
}

export function fechaHoraArgentina(value) {
  return value ? fechaHora.format(new Date(value)) : '—';
}
