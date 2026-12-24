export default function EstadoBadge({ estado, catalogo, prefix }) {
  const item = catalogo[estado] || { label: estado || 'Sin dato', style: 'bg-slate-100 text-slate-700' };
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${item.style}`}>{prefix && `${prefix}: `}{item.label}</span>;
}
