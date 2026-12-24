'use client';

import { Search, X, RefreshCw, Inbox, Plus } from 'lucide-react';
import Button from './Button';
import AdminTableControls from './AdminTableControls';

export function PageHeader({ title, description, icon: Icon, action, actionLabel, children, heading: Heading = 'h1' }) {
  return <header className="cu-page-header"><div className="flex min-w-0 items-center gap-3">{Icon && <span className="cu-page-icon"><Icon size={25} aria-hidden="true" /></span>}<div className="min-w-0"><Heading className="cu-page-title">{title}</Heading>{description && <p className="cu-description">{description}</p>}</div></div><div className="flex flex-wrap items-center gap-2">{children}{action && <Button variant="primary" icon={Plus} onClick={action}>{actionLabel}</Button>}</div></header>;
}

export function SearchInput({ label, value, onChange, placeholder }) {
  return <label className="cu-search"><Search size={18} aria-hidden="true" className="cu-search-icon" /><span className="sr-only">{label}</span><input className="cu-control" type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder || label} /></label>;
}

export function TableToolbar({ table, children, onClear, active }) {
  return <div className="cu-table-toolbar"><div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}{active && <Button variant="secondary" appearance="soft" icon={X} onClick={onClear}>Limpiar filtros</Button>}</div><AdminTableControls table={table} mode="sort" /></div>;
}

export function Metrics({ items }) {
  return <div className="cu-metrics">{items.map(({ label, value, variant = 'secondary', onClick }) => {
    const Tag = onClick ? 'button' : 'div';
    return <Tag key={label} className={`cu-metric text-left cu-metric--${variant}`} onClick={onClick}><span>{label}</span><strong>{value}</strong></Tag>;
  })}</div>;
}

export function ActionGroup({ children }) { return <div className="cu-action-group">{children}</div>; }

export default function AdminDataTable({ table, columns, loading, error, onRetry, totalCount, empty = 'No hay registros para los filtros seleccionados.', cards = false }) {
  return <section className="cu-data-card" aria-label="Listado de registros">
    {error && <div className="cu-table-error" role="alert"><span>{error}</span>{onRetry && <Button icon={RefreshCw} appearance="soft" onClick={onRetry}>Reintentar</Button>}</div>}
    {loading ? <div role="status" className="cu-table-empty">Cargando registros…</div> : table.items.length ? <div className="cu-table-scroll"><table className={`cu-data-table ${cards ? 'cu-data-table--cards' : ''}`}>
      <thead><tr>{columns.map(({ key, label, align }) => <th key={key} scope="col" className={align === 'right' ? 'cu-number' : ''}>{label}</th>)}</tr></thead>
      <tbody>{table.items.map((record) => <tr key={record._id}>{columns.map(({ key, label, render, align, primary, actions }) => <td key={key} data-label={primary || actions ? undefined : label} className={`${primary ? 'cu-primary-cell' : ''} ${actions ? 'cu-actions-cell' : ''} ${align === 'right' ? 'cu-number' : ''}`}>{render(record)}</td>)}</tr>)}</tbody>
    </table></div> : <div className="cu-table-empty"><Inbox aria-hidden="true" size={28} />{empty}</div>}
    <div className="cu-table-footer"><AdminTableControls table={table} mode="pagination" totalCount={totalCount} /></div>
  </section>;
}
