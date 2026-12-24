// app/admin/layout.js
"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { getMe, logout } from "@/lib/api";
import {sessionHome} from '@/lib/sessionHome.mjs';
import AdminLoading from "../../components/AdminLoading";
import AdminAuthContext from "../../components/AdminAuthContext";
import Modal from "@/components/Modal";
import MobileAdminNav, { AdminLinks } from '@/components/MobileAdminNav';
import Button from '@/components/Button';
import { Menu, X, ArrowRight } from 'lucide-react';

const COLLAPSED_WIDTH = 68; // ancho sidebar colapsado (px)

export default function AdminLayout({ children }) {
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [authAttempt, setAuthAttempt] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isSuperadmin, setIsSuperadmin] = useState(false);
  const [features, setFeatures] = useState({ honorarios: false });
  const [currentUser, setCurrentUser] = useState(null);
  const [dirtyForms, setDirtyForms] = useState(() => new Set());
  const [pendingNavigation, setPendingNavigation] = useState(null);
  const [adminNotice, setAdminNotice] = useState(null);

  const pathname = usePathname();
  const router = useRouter();

  const registerUnsavedForm = useCallback((formId, dirty) => {
    setDirtyForms((current) => {
      if (current.has(formId) === dirty) return current;
      const next = new Set(current);
      if (dirty) next.add(formId);
      else next.delete(formId);
      return next;
    });
  }, []);

  const notify = useCallback((message, type = "success") => {
    setAdminNotice({ message, type, id: Date.now() });
  }, []);

  const handleNavigation = (event, href) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (href === pathname) { setMobileOpen(false); return; }
    if (dirtyForms.size) {
      event.preventDefault();
      setMobileOpen(false);
      setPendingNavigation({ href });
    }
  };
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  useEffect(() => {
    const request = new AbortController();
    setAuthError(false);
    getMe({ signal: request.signal }).then((user) => {
      if (request.signal.aborted) return;
      if (sessionHome(user)!=='/admin') return router.replace(sessionHome(user));
      setIsSuperadmin(user.rol === 'superadmin');
      setFeatures({ honorarios: user.features?.honorarios === true });
      setCurrentUser(user);
      setCheckingAuth(false);
    }).catch((error) => { if (error.name !== 'AbortError') setAuthError(true); });
    return () => request.abort();
  }, [router, authAttempt]);

  const performLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } catch (_error) {
      alert("No se pudo cerrar la sesión. Intentá nuevamente.");
      setLoggingOut(false);
      return;
    }
    router.replace("/login");
    router.refresh();
  };
  const handleLogout = () => {
    if (dirtyForms.size) { setMobileOpen(false); setPendingNavigation({ logout: true }); }
    else performLogout();
  };

  if (authError) return <div className="mx-auto my-12 max-w-lg rounded-xl border bg-white p-5 text-slate-800">
    <p role="alert">No se pudo verificar la sesión.</p>
    <button type="button" onClick={() => setAuthAttempt((attempt) => attempt + 1)} className="mt-3 rounded-lg bg-[#1D4A74] px-3 py-2 text-white">Reintentar</button>
  </div>;
  if (checkingAuth) {
    return <AdminLoading />;
  }

  return (
    <div className="cu-admin min-h-screen relative overflow-hidden">
      <aside style={{width:open?250:COLLAPSED_WIDTH}}
        className="hidden lg:flex fixed left-0 inset-y-0 z-30 flex-col bg-[var(--cu-navy)] text-white transition-[width] duration-300 overflow-y-auto overflow-x-hidden p-2.5">
        <div className="flex items-center gap-3 border-b border-white/15 pb-3">
          <button className="cu-mobile-option shrink-0" onClick={()=>setOpen(!open)} aria-expanded={open} aria-label={open?'Cerrar barra lateral':'Abrir barra lateral'}><Menu size={21}/></button>
          {open && <strong className="text-xl">Cuidarte</strong>}
        </div>
        <AdminLinks collapsed={!open} pathname={pathname} user={currentUser} isSuperadmin={isSuperadmin} onNavigate={handleNavigation} onLogout={handleLogout} loggingOut={loggingOut}/>
      </aside>
      <MobileAdminNav open={mobileOpen} onOpen={() => setMobileOpen(true)} onClose={() => setMobileOpen(false)} pathname={pathname} user={currentUser} isSuperadmin={isSuperadmin} onNavigate={handleNavigation} onLogout={handleLogout} loggingOut={loggingOut} />

      {/* ===== CONTENIDO ===== */}
      <main
        inert={mobileOpen || undefined}
        className={`
        p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-6 transition-all
        ${open ? "lg:ml-[250px]" : "lg:ml-[68px]"}
      `}
      >
        <header className="lg:hidden mb-5 flex min-h-14 items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2 shadow-sm">
          <Link
            href="/"
            onClick={(event) => handleNavigation(event, '/')}
            aria-label="Volver a la página principal de Cuidarte"
            className="inline-flex min-h-11 items-center rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#04BF8A]"
          >
            <Image src="/nuevologoSinFondo.png" alt="Cuidarte" width={180} height={54} className="h-10 w-auto object-contain" />
          </Link>
          <span className="hidden text-sm font-medium text-slate-500 sm:inline">Panel administrativo</span>
        </header>
        {adminNotice && (
          <div role={adminNotice.type === "error" ? "alert" : "status"} className={`mb-4 rounded-xl border px-4 py-3 text-sm ${adminNotice.type === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
            <div className="flex items-center justify-between gap-3">
              <span>{adminNotice.message}</span>
              <button type="button" onClick={() => setAdminNotice(null)} aria-label="Cerrar aviso" className="rounded p-2 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#04BF8A]"><X size={18} aria-hidden="true" /></button>
            </div>
          </div>
        )}
        <AdminAuthContext.Provider value={{ isSuperadmin, features, currentUser, registerUnsavedForm, notify }}>
          {children}
        </AdminAuthContext.Provider>
      </main>

      {pendingNavigation && (
        <Modal title={pendingNavigation.logout ? '¿Cerrar sesión?' : '¿Salir de esta sección?'} onClose={() => setPendingNavigation(null)} size="max-w-md">
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">Hay cambios sin guardar en el formulario abierto. Si continuás, esos cambios se perderán.</p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button onClick={() => setPendingNavigation(null)}>Seguir editando</Button>
              <Button variant="warning" icon={ArrowRight} onClick={() => { const target = pendingNavigation; setPendingNavigation(null); if (target.logout) performLogout(); else router.push(target.href); }}>Continuar</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
