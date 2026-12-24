export default function IdentityFields({form,update,client}) {
  const company = form.tipoPersona === 'juridica';
  return <>
    {client && <label className="grid gap-1 text-sm">Tipo de cliente
      <select className="cu-control" value={form.tipoPersona || 'fisica'} onChange={e=>update('tipoPersona',e.target.value)}>
        <option value="fisica">Persona física</option><option value="juridica">Persona jurídica</option>
      </select></label>}
    <label className="grid gap-1 text-sm">Documento
      <select className="cu-control" value={company?'CUIT':form.tipoIdentificacion || 'DNI'} disabled={company} onChange={e=>update('tipoIdentificacion',e.target.value)}>
        {['DNI','CUIT','Pasaporte','Otro'].map(t=><option key={t}>{t}</option>)}
      </select></label>
    {!company && <label className="text-sm sm:col-span-2"><input type="checkbox" checked={!!form.conservarNombre} onChange={e=>update('conservarNombre',e.target.checked)} /> Conservar las mayúsculas del nombre como las ingresé</label>}
  </>;
}
