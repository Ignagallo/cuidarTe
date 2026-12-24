'use client';

import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {LogOut} from 'lucide-react';
import {getMe, logout} from '@/lib/api';
import {sessionHome} from '@/lib/sessionHome.mjs';
import AdminLoading from './AdminLoading';
import Button from './Button';

export default function PortalLayout({role, children}) {
  const router=useRouter();
  const [ready,setReady]=useState(false);
  const [leaving,setLeaving]=useState(false);
  const [error,setError]=useState('');
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const request=new AbortController();
    getMe({signal:request.signal}).then(user=>{
      if (request.signal.aborted) return;
      if (sessionHome(user)!=='/'+role) return router.replace(sessionHome(user));
      setReady(true);
    }).catch(()=>{if(!request.signal.aborted)setError('No se pudo verificar la sesión.');});
    return ()=>request.abort();
  },[role,router,attempt]);

  async function exit() {
    if (leaving) return;
    setLeaving(true);
    try {
      await logout();
      router.replace('/login');
      router.refresh();
    } catch {
      setLeaving(false);
      setError('No se pudo cerrar la sesión. Intentá nuevamente.');
    }
  }

  if (!ready && !error) return <AdminLoading/>;
  return <div className="min-h-screen bg-slate-50">
    <header className="flex flex-wrap items-center justify-between gap-3 bg-[#13334d] px-4 py-3 text-white">
      <span className="font-semibold">Cuidarte · {role==='profesional'?'Profesional':'Cliente'}</span>
      {ready && <Button icon={LogOut} appearance="soft" busy={leaving} onClick={exit}>Cerrar sesión</Button>}
    </header>
    {error && <div className="mx-auto max-w-5xl p-4" role="alert">{error}
      {!ready && <Button onClick={()=>{setError('');setAttempt(n=>n+1);}}>Reintentar</Button>}
    </div>}
    {ready && <main>{children}</main>}
  </div>;
}
