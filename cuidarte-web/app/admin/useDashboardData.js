'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { requestSequence } from '@/lib/agenda.mjs';

export default function useDashboardData(path, resources) {
  const [result, setResult] = useState({ path: null, data: null, error: '', loading: true });
  const sequence = useRef(null);
  const lastRequest = useRef(0);
  if (!sequence.current) sequence.current = requestSequence();
  const refresh = useCallback(async () => {
    const { signal, isCurrent } = sequence.current.begin();
    lastRequest.current = Date.now();
    setResult((previous) => ({ path, data: previous.path === path ? previous.data : null, error: '', loading: true }));
    try {
      const data = await apiFetch(path, { signal, cache: 'no-store' });
      if (isCurrent()) setResult({ path, data, error: '', loading: false });
    } catch (error) {
      if (isCurrent()) setResult((previous) => ({ ...previous, loading: false, error: error.message }));
    }
  }, [path]);
  useEffect(() => {
    refresh();
    const requests = sequence.current;
    const onReturn = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRequest.current > 1500) refresh();
    };
    const onChange = (event) => { if (resources.includes(event.detail)) refresh(); };
    window.addEventListener('focus', onReturn);
    window.addEventListener('pageshow', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('cuidarte:dashboard-change', onChange);
    return () => {
      requests.cancel();
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('pageshow', onReturn);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('cuidarte:dashboard-change', onChange);
    };
  }, [refresh, resources]);
  return { ...(result.path === path ? result : { data: null, error: '', loading: true }), refresh };
}
