export const estadosServicio = {
  activo: { label: 'Activo', style: 'bg-emerald-50 text-emerald-800' },
  pausado: { label: 'Pausado', style: 'bg-amber-50 text-amber-900' },
  finalizado: { label: 'Finalizado', style: 'bg-slate-100 text-slate-700' },
  cancelado: { label: 'Cancelado', style: 'bg-rose-50 text-rose-800' },
};

export const estadosCobertura = {
  impago: { label: 'Impaga', style: 'bg-rose-50 text-rose-800' },
  parcial: { label: 'Cobro parcial', style: 'bg-amber-50 text-amber-900' },
  pago: { label: 'Cobrada', style: 'bg-emerald-50 text-emerald-800' },
  anulado: { label: 'Anulado', style: 'bg-slate-100 text-slate-800' },
  cerrado_anulacion: { label: 'Cerrado con anulación', style: 'bg-violet-50 text-violet-900' },
  sin_cobertura: { label: 'Sin cobertura', style: 'bg-slate-100 text-slate-700' },
};

export const estadosPerfil = {
  activo: estadosServicio.activo,
  inactivo: { label: 'Inactivo', style: 'bg-slate-100 text-slate-700' },
};
