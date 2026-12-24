// app/login/page.jsx
"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import {sessionHome} from '@/lib/sessionHome.mjs';
import Modal from "@/components/Modal";

export default function LoginPage() {
  const router = useRouter();

  const [mode, setMode] = useState("login"); // login | forgot
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState("");
  const [grant, setGrant] = useState("");
  const [repeat, setRepeat] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [confirmLanding, setConfirmLanding] = useState(false);

  const handleLogoClick = (event) => {
    if (!email.trim() && !password) return;
    event.preventDefault();
    setConfirmLanding(true);
  };

  const onLogin = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setLoading(true);

    try {
      const data = await apiFetch("/api/usuarios/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      router.replace(sessionHome(data));
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  function switchMode(next) {
    setErr(""); setMsg(""); setMode(next); setCode(""); setGrant(""); setRepeat(""); setPassword("");
  }
  const onForgotPassword = async (e, step = mode) => {
    e.preventDefault();
    if (loading) return;
    if (step === 'reset' && password !== repeat) return setErr('Las contraseñas no coinciden.');
    setErr(""); setMsg(""); setLoading(true);
    try {
      const endpoint = { forgot: 'forgot-password', code: 'verificar-codigo', reset: 'reset-password', help: 'asistencia' }[step];
      const body = step === 'reset' ? { token: grant, password } : step === 'code' ? { email, code } : { email };
      const result = await apiFetch('/api/usuarios/' + endpoint, { method: 'POST', body: JSON.stringify(body) });
      switchMode({ forgot: 'code', code: 'reset', reset: 'login', help: 'login' }[step]);
      if (step === 'code') setGrant(result.token);
      setMsg(step === 'reset' ? 'Contraseña actualizada. Ya podés ingresar.' : result.message || '');
    } catch (error) { setErr(error.message); }
    finally { setLoading(false); }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-[#1D4A74] p-6">
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2 animate-fade-in">
        {/* COLUMNA IZQUIERDA – SOLO DESKTOP */}
        <div className="hidden md:flex flex-col justify-center items-center bg-[#1D4A74] text-white p-10 space-y-6">
          <Link
            href="/"
            onClick={handleLogoClick}
            aria-label="Volver a la página principal de Cuidarte"
            className="h-60 w-60 rounded-full bg-white shadow-lg flex items-center justify-center overflow-hidden focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#04BF8A]"
          >
            <Image
              src="/nuevologoSinFondo.png"
              alt="Logo cuidarTE"
              width={256}
              height={256}
              className="object-contain"
              priority
            />
          </Link>

          <div className="text-center space-y-3">
            <h2 className="text-2xl font-semibold">
              Cuidar también es organizar
            </h2>
            <p className="text-sm text-white/80 leading-relaxed max-w-xs">
              Accedé al sistema de gestión de cuidarTE para acompañar, registrar
              y mejorar cada atención.
            </p>
          </div>
        </div>

        {/* COLUMNA DERECHA – FORMULARIO */}
        <form
          onSubmit={mode === "login" ? onLogin : onForgotPassword}
          className="p-8 md:p-10 space-y-6 flex flex-col justify-center animate-slide-in"
        >
          <Link
            href="/"
            onClick={handleLogoClick}
            aria-label="Volver a la página principal de Cuidarte"
            className="mx-auto grid h-16 w-40 place-items-center rounded-xl bg-white md:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#04BF8A]"
          >
            <Image src="/nuevologoSinFondo.png" alt="Cuidarte" width={160} height={48} className="h-12 w-auto object-contain" />
          </Link>
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-bold text-[#1D4A74]">
              {mode === "login" ? "Iniciar sesión" : "Recuperar contraseña"}
            </h1>
            <p className="text-sm text-gray-500">
              {mode === "login"
                ? "Ingresá tus credenciales para continuar"
                : mode === 'code' ? 'Ingresá el código de seis dígitos que recibiste por correo.' : mode === 'reset' ? 'Elegí una contraseña nueva.' : "Ingresá el email asociado a tu cuenta"}
            </p>
          </div>

          <div className="space-y-4">
            <input
              className="w-full text-[#1D4A74] border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-[#04BF8A] transition"
              placeholder="Email"
              type="email" autoComplete="username" readOnly={['code','reset'].includes(mode)} aria-label="Correo electrónico"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            {mode === "login" && (
              <input
                className="w-full text-[#1D4A74] border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-[#04BF8A] transition"
                autoComplete="current-password" placeholder="Contraseña"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            )}
            {mode === 'code' && <input required aria-label="Código de seis dígitos" className="cu-control w-full" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="Código de 6 dígitos" value={code} onChange={e=>setCode(e.target.value)} />}
            {mode === 'reset' && <>
              <input required className="cu-control w-full" type="password" minLength={6} autoComplete="new-password" placeholder="Nueva contraseña" value={password} onChange={e=>setPassword(e.target.value)} />
              <input required className="cu-control w-full" type="password" minLength={6} autoComplete="new-password" placeholder="Confirmá la contraseña" value={repeat} onChange={e=>setRepeat(e.target.value)} />
            </>}
          </div>

          {err && <p className="text-red-600 text-sm">{err}</p>}
          {msg && <p className="text-green-600 text-sm">{msg}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 rounded-xl bg-[#04BF8A] text-white font-medium hover:bg-[#00A884] transition disabled:opacity-60"
          >
            {loading
              ? "Procesando…"
              : mode === "login"
                ? "Entrar"
                : ({forgot:"Enviar código", code:"Verificar código", reset:"Guardar contraseña", help:"Solicitar asistencia"})[mode]}
          </button>

          <div className="text-sm text-center text-slate-600 grid gap-3">
            {mode === 'code' && <button type="button" disabled={loading} onClick={e=>onForgotPassword(e,'forgot')}>Reenviar código</button>}
            {['forgot','code'].includes(mode) && <button type="button" disabled={loading} onClick={()=>switchMode('help')}>No tengo acceso al correo · Pedir ayuda a un superadministrador</button>}
            {mode === "login" ? (
              <button
                type="button"
                disabled={loading} onClick={() => switchMode("forgot")}
                className="underline hover:text-[#1D4A74]"
              >
                ¿Olvidaste tu contraseña?
              </button>
            ) : (
              <button
                type="button"
                disabled={loading} onClick={() => switchMode("login")}
                className="underline hover:text-[#1D4A74]"
              >
                Volver al inicio de sesión
              </button>
            )}
          </div>
        </form>
      </div>

      {confirmLanding && (
        <Modal title="¿Salir del inicio de sesión?" onClose={() => setConfirmLanding(false)} size="max-w-md">
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-600">Hay datos ingresados que todavía no se enviaron. Si volvés a la página principal, se perderán.</p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setConfirmLanding(false)} className="min-h-11 rounded-xl border border-slate-300 px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#04BF8A]">Seguir aquí</button>
              <button type="button" onClick={() => router.push("/")} className="min-h-11 rounded-xl bg-[#1D4A74] px-4 py-2 font-medium text-white hover:bg-[#163a5c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#04BF8A]">Volver a la página principal</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Animaciones simples */}
      <style jsx>{`
        .animate-fade-in {
          animation: fadeIn 0.6s ease-out both;
        }
        .animate-slide-in {
          animation: slideIn 0.6s ease-out both;
        }
        @keyframes fadeIn {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        @keyframes slideIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </main>
  );
}
