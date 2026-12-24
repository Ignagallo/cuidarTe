'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { FileText, LayoutDashboard, UsersRound, Stethoscope, CalendarDays, Wallet, UserCog, ShieldCheck, Home, LogOut, X, ChevronRight, UserRound, Menu } from 'lucide-react';

export const navigationGroups = [
  { label: 'General', items: [{ href: '/admin', label: 'Inicio', icon: LayoutDashboard }] },
  { label: 'Gestión asistencial', items: [{ href: '/admin/clientes', label: 'Clientes', icon: UsersRound }, { href: '/admin/profesionales', label: 'Profesionales', icon: Stethoscope }, { href: '/admin/servicios', label: 'Servicios', icon: CalendarDays }, { href:'/admin/informes',label:'Informes',icon:FileText }] },
  { label: 'Gestión financiera', items: [{ href: '/admin/finanzas', label: 'Finanzas', icon: Wallet }] },
  { label: 'Administración', items: [{ href: '/admin/usuarios', label: 'Usuarios', icon: UserCog }, { href: '/admin/auditoria', label: 'Auditoría', icon: ShieldCheck, superadmin: true }] },
];

export function navigationActive(pathname, href) {
  return href === '/admin' ? pathname === href : pathname.startsWith(href) || href === '/admin/finanzas' && pathname.startsWith('/admin/coberturas');
}

export default function MobileAdminNav({ open, onOpen, onClose, pathname, user, isSuperadmin, onNavigate, onLogout, loggingOut }) {
  const trigger = useRef(null);
  const panel = useRef(null);
  const closeButton = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const openingTrigger = trigger.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus({ preventScroll: true });
    const key = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== 'Tab') return;
      const items = [...(panel.current?.querySelectorAll('button:not([disabled]), a[href]') || [])];
      const first = items[0]; const last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || !panel.current?.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !panel.current?.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    const media = window.matchMedia('(min-width: 1024px)');
    const resize = (event) => { if (event.matches) onCloseRef.current(); };
    document.addEventListener('keydown', key); media.addEventListener('change', resize);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', key); media.removeEventListener('change', resize); openingTrigger?.focus({ preventScroll: true }); };
  }, [open]);

  return <>
    <button ref={trigger} type="button" aria-label="Abrir menú" aria-expanded={open} aria-controls="mobile-admin-menu" tabIndex={open ? -1 : 0} aria-hidden={open || undefined} onClick={onOpen} className={`fixed bottom-5 right-5 z-50 grid h-14 w-14 place-items-center rounded-full bg-[var(--cu-primary)] text-white shadow-lg transition active:scale-95 lg:hidden ${open ? 'pointer-events-none opacity-0' : ''}`}><Menu size={27} aria-hidden="true" /></button>
    <div id="mobile-admin-menu" ref={panel} role={open ? 'dialog' : undefined} aria-modal={open || undefined} aria-label="Menú administrativo" inert={!open} className={`fixed inset-0 z-50 bg-[var(--cu-navy)] text-white transition-[clip-path] duration-500 ease-in-out lg:hidden ${open ? 'pointer-events-auto' : 'pointer-events-none'}`} style={{ clipPath: open ? 'circle(150% at 100% 100%)' : 'circle(0% at 100% 100%)' }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="mx-auto flex h-dvh max-w-xl flex-col overflow-y-auto overscroll-contain px-5 py-5 sm:px-7" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center gap-3 border-b border-white/15 pb-4"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-white p-1.5"><Image src="/nuevologoSinFondo.png" alt="Logo Cuidarte" width={65} height={65} className="max-h-full w-auto object-contain" /></span><div className="min-w-0 flex-1"><h2 className="text-xl font-bold leading-tight">Cuidarte</h2><p className="mt-1 text-xs text-teal-100">Panel administrativo</p></div><button type="button" ref={closeButton} aria-label="Cerrar menú" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/20 bg-white/10 text-white transition hover:bg-white/20 active:scale-95 focus-visible:outline-teal-200"><X aria-hidden="true" size={24} /></button></header>
        <AdminLinks {...{pathname,user,isSuperadmin,onNavigate,onLogout,loggingOut}}/>
      </div>
    </div>
  </>;
}

export function AdminLinks({pathname,user,isSuperadmin,onNavigate,onLogout,loggingOut,collapsed=false}){
  return <div className={'flex flex-1 flex-col '+(collapsed?'cu-nav-compact':'')}>
        <div className="cu-nav-profile my-4 flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 p-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-100 text-[var(--cu-primary)]"><UserRound size={20} aria-hidden="true" /></span><div className="min-w-0"><p className="break-words text-sm font-semibold">{user?.nombre || 'Usuario'}</p><p className="text-xs text-slate-200">{isSuperadmin ? 'Superadministrador' : 'Administrador'}</p></div></div>
        <nav className="space-y-3" aria-label="Navegación administrativa">{navigationGroups.map((group) => <section key={group.label}><h3 className="cu-group-label mb-1.5 px-1 text-xs font-semibold tracking-wide text-slate-300">{group.label}</h3><div className="grid gap-1.5">{group.items.filter((item) => !item.superadmin || isSuperadmin).map(({ href, label, icon: Icon }) => {
          const active = navigationActive(pathname, href);
          return <Link title={label} aria-label={label} key={href} href={href} onClick={(event) => onNavigate(event, href)} aria-current={active ? 'page' : undefined} className={`cu-mobile-option ${active ? 'cu-mobile-option--active' : ''}`}><Icon size={21} aria-hidden="true" className="shrink-0" /><span className="flex-1">{label}</span><ChevronRight size={17} aria-hidden="true" className="shrink-0 text-white/70" /></Link>;
        })}</div></section>)}</nav>
        <div className="mt-auto border-t border-white/15 pt-4"><Link title="Página principal" aria-label="Página principal" href="/" onClick={(event) => onNavigate(event, '/')} className="cu-mobile-option"><Home size={21} aria-hidden="true" /><span className="flex-1">Regresar a la página principal</span><ChevronRight size={17} aria-hidden="true" /></Link><button type="button" aria-label="Cerrar sesión" title="Cerrar sesión" disabled={loggingOut} onClick={onLogout} className="cu-mobile-option cu-mobile-logout mt-2 w-full"><LogOut size={21} aria-hidden="true" /><span>{loggingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}</span></button></div>
  </div>;
}
