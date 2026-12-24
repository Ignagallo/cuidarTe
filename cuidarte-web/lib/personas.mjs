function today() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/La_Rioja' }).format(new Date());
}
function birthError(date, now = today()) {
  const d = new Date(date);
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(d.getTime()) || d.toISOString().slice(0,10) !== date) return 'Ingresá una fecha de nacimiento válida.';
  if (date > now) return 'La fecha de nacimiento no puede ser futura.';
  const age = Number(now.slice(0,4)) - Number(date.slice(0,4)) - Number(now.slice(5) < date.slice(5));
  return age > 110 ? 'La edad no puede superar los 110 años.' : '';
}
export { today, birthError };
export function documentLabel(row) {
  const raw = String(row.dni || '');
  const digits = raw.replace(/[. ]/g,'');
  if (row.tipoPersona === 'juridica' || row.tipoIdentificacion && row.tipoIdentificacion !== 'DNI' || !/^\d{1,8}$/.test(digits)) return raw || '—';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g,'.');
}
export function displayName(row) {
  const name = row.nombreApellido || '';
  if (row.conservarNombre || row.datosFiscales?.razonSocial || row.tipoPersona === 'juridica' || (name !== name.toUpperCase() && name !== name.toLowerCase())) return name;
  return name.trim().replace(/\s+/g,' ').toLowerCase().replace(/\p{L}+/gu,(word,i)=>i&&['de','del','la','las','los','y'].includes(word)?word:word[0].toUpperCase()+word.slice(1));
}
export function profileError(form, previous) {
  if (form.email !== previous?.email && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(form.email.trim())) return 'Ingresá un correo válido.';
  if (form.tipoPersona !== 'juridica' && form.fechaNacimiento !== previous?.fechaNacimiento?.slice(0,10)) return birthError(form.fechaNacimiento);
  return '';
}
