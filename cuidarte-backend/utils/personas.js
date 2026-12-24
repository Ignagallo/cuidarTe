const { OperationError } = require('./operaciones');

function cleanName(value, preserve = false) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/gu, ' ') : '';
  if (!name || name.length > 160) throw new OperationError(400, 'Revisá el nombre completo.');
  if (preserve || (name !== name.toLowerCase() && name !== name.toUpperCase())) return name;
  return name.toLocaleLowerCase('es-AR').replace(/\p{L}+/gu, (word, index) =>
    index && ['de', 'del', 'la', 'las', 'los', 'y'].includes(word) ? word : word[0].toUpperCase() + word.slice(1));
}

function cleanEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const [name, domain] = email.split('@');
  if (email.length > 254 || name.length > 64 || !/^[^\s<>@,;]+@[^\s@]+\.[^\s@]+$/u.test(email) ||
     /^\.|\.$|\.\./.test(name) || domain.split('.').some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))) {
    throw new OperationError(400, 'Ingresá un correo válido, por ejemplo nombre@dominio.com.');
  }
  return email;
}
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

async function profileData(Model, data, body, id) {
  const current = id ? await Model.findById(id).select('dni tipoPersona tipoIdentificacion nombreApellido email fechaNacimiento datosFiscales conservarNombre').lean() : null;
  const company = (data.tipoPersona ?? current?.tipoPersona) === 'juridica';
  const type = data.tipoIdentificacion || current?.tipoIdentificacion || 'DNI';
  const preserve = body.conservarNombre === true || company || !!current?.datosFiscales?.razonSocial;
  if (data.nombreApellido !== undefined && data.nombreApellido !== current?.nombreApellido) data.nombreApellido = cleanName(data.nombreApellido, preserve);
  if (data.email !== undefined && data.email !== current?.email) data.email = cleanEmail(data.email);
  if (data.dni !== undefined && (data.dni !== current?.dni || type !== (current?.tipoIdentificacion || 'DNI'))) {
    if (typeof data.dni !== 'string' || !data.dni.trim()) throw new OperationError(400,'Ingresá el documento como texto.');
    data.dni = data.dni.trim();
    if (type === 'DNI' && !company) {
      data.dni = data.dni.replace(/[. ]/g,'');
      if (!/^\d{1,12}$/.test(data.dni)) throw new OperationError(400,'Ingresá un DNI numérico.');
      const pattern = new RegExp('^' + data.dni.split('').join('[. ]*') + '$');
      if (await Model.exists({ dni: pattern, ...(id && { _id: { $ne:id } }) })) throw new OperationError(409,'Ese documento ya está registrado.');
    }
  }
  if (!company && data.fechaNacimiento !== undefined) {
    const date = typeof data.fechaNacimiento === 'string' ? data.fechaNacimiento.replace(/T00:00:00.000Z$/, '') : '';
    if (!date || date !== current?.fechaNacimiento?.toISOString().slice(0,10)) {
      const error = birthError(date);
      if (error) throw new OperationError(400,error);
    }
  }
  if (!company && current?.tipoPersona === 'juridica' && !data.fechaNacimiento && !current.fechaNacimiento) throw new OperationError(400,'Ingresá la fecha de nacimiento.');
  if (company) delete data.fechaNacimiento;
  return data;
}
module.exports = { cleanName, cleanEmail, profileData, birthError, today };
