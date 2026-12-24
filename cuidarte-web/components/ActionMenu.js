'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ellipsis, Pencil, PauseCircle, KeyRound, ArrowUpRight } from 'lucide-react';
import Button from './Button';

const byLabel = { Editar: ['edit', Pencil], Desactivar: ['warning', PauseCircle], Cancelar: ['warning', PauseCircle], 'Resetear contraseña': ['warning', KeyRound] };

export default function ActionMenu({ actions }) {
  const [position, setPosition] = useState(null);
  const anchor = useRef(null);
  const menu = useRef(null);
  const close = () => { setPosition(null); anchor.current?.focus({ preventScroll: true }); };
  useEffect(() => {
    if (!position) return;
    menu.current?.querySelector('button')?.focus();
    const key = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); setPosition(null); anchor.current?.focus({ preventScroll: true }); }
      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
      const buttons = [...(menu.current?.querySelectorAll('button') || [])];
      const current = buttons.indexOf(document.activeElement);
      event.preventDefault(); buttons[(current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [position]);
  if (!actions.length) return null;
  return <><Button ref={anchor} size="icon" appearance="soft" variant="view" icon={Ellipsis} aria-label="Más acciones" title="Más acciones" aria-expanded={Boolean(position)} onClick={() => {
    const rect = anchor.current.getBoundingClientRect();
    setPosition({ top: Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - actions.length * 48 - 20)), left: Math.max(8, Math.min(rect.right - 220, window.innerWidth - 228)) });
  }} />{position && createPortal(<><div className="fixed inset-0 z-40" onClick={close} /><div ref={menu} style={position} className="fixed z-50 grid w-[220px] gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
    {actions.map((action) => { const [variant, Icon] = byLabel[action.label] || ['view', ArrowUpRight]; return <Button key={action.label} variant={action.variant || variant} appearance="soft" size="sm" icon={Icon} onClick={() => { close(); action.onClick(); }}>{action.label}</Button>; })}
  </div></>, document.body)}</>;
}
