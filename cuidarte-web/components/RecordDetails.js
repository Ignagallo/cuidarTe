import Modal from './Modal';

export default function RecordDetails({ title, fields, onClose, children }) {
  return <Modal title={title} onClose={onClose} size="max-w-2xl">{children}<dl className="grid gap-3 sm:grid-cols-2">{fields.map(([label, value]) => <div key={label} className="min-w-0 rounded-lg border border-slate-200 p-3"><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 break-words whitespace-pre-wrap text-sm text-slate-800">{value || '—'}</dd></div>)}</dl></Modal>;
}
