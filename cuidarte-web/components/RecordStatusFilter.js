export default function RecordStatusFilter({ value, onChange }) {
  return (
    <select
      aria-label="Estado del registro"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="cu-control"
    >
      <option value="activos">Activos</option>
      <option value="inactivos">Inactivos</option>
      <option value="todos">Todos los estados</option>
    </select>
  );
}
