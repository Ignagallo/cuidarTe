const asDate = (day) => new Date(`${day}T00:00:00Z`);
const asKey = (date) => date.toISOString().slice(0, 10);
const monthFormat = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const initialCapital = (text) => text[0].toUpperCase() + text.slice(1);

export const monthLabel = (day) => initialCapital(monthFormat.format(asDate(day)));
export const dayLabel = (day) => initialCapital(dayFormat.format(asDate(day)));

export function shiftDay(day, amount) {
  const date = asDate(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return asKey(date);
}

export function shiftMonth(day, amount) {
  const date = asDate(day);
  const number = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount);
  const last = new Date(date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  date.setUTCDate(Math.min(number, last.getUTCDate()));
  return asKey(date);
}

export function monthGrid(month) {
  const first = `${month}-01`;
  const last = shiftDay(shiftMonth(first, 1), -1);
  const start = shiftDay(first, -((asDate(first).getUTCDay() + 6) % 7));
  const end = shiftDay(last, (7 - asDate(last).getUTCDay()) % 7);
  const days = [];
  for (let date = start; date <= end; date = shiftDay(date, 1)) days.push(date);
  return { start, end, days };
}

export function agendaSelection(date) {
  return { date, month: date.slice(0, 7), view: 'mes', panel: null, tipo: '', estado: '' };
}

export function agendaReducer(state, action) {
  switch (action.type) {
    case 'detail': return { ...state, date: action.date, panel: { date: action.date, tipo: action.tipo || '' } };
    case 'close': return { ...state, panel: null };
    case 'view': return { ...state, view: action.view };
    case 'date': return { ...state, date: action.date, month: action.date.slice(0, 7), panel: null };
    case 'filter': return { ...state, [action.filter]: action.value };
    default: return state;
  }
}

export function servicesByDate(period, date, { tipo = '', estado = '' } = {}) {
  const ids = new Set(period?.dias?.[date] || []);
  return (period?.servicios || []).filter((s) => ids.has(s._id) && (!tipo || String(s.tipoServicio?._id) === tipo) && (!estado || s.estado === estado));
}

export function categories(services) {
  const types = new Map();
  for (const service of services) {
    const type = service.tipoServicio;
    const id = String(type._id);
    if (!types.has(id)) types.set(id, { ...type, _id: id, count: 0 });
    types.get(id).count += 1;
  }
  return [...types.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es-AR'));
}

// A late request may resolve even after aborting (e.g. an intermediary cache).
export function requestSequence() {
  let current;
  return {
    begin() {
      current?.abort();
      const controller = new AbortController();
      current = controller;
      return { signal: controller.signal, isCurrent: () => current === controller && !controller.signal.aborted };
    },
    cancel() { current?.abort(); },
  };
}
