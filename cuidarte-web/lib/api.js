const LOCAL_API_BASE = 'http://localhost:31846';

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE?.trim().replace(/\/+$/, '') || LOCAL_API_BASE;

export function apiAssetUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path) || path.startsWith('//')) {
    if (API_BASE === LOCAL_API_BASE || API_BASE === 'http://localhost:31847') {
      // Historical records may point to production. Only display copies from local storage.
      try {
        const pathname = new URL(path, LOCAL_API_BASE).pathname;
        if (/^\/uploads\/[a-z0-9][a-z0-9_-]*\.(jpe?g|png|webp)$/i.test(pathname)) return `${API_BASE}${pathname}`;
      } catch (_) {}
      return `${API_BASE}/uploads/unavailable.png`;
    }
    if (/^https?:\/\//i.test(path)) return path;
  }
  return `${API_BASE.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

async function handleResponse(resp) {
  let data = null;
  try {
    data = await resp.json();
  } catch (_) {}

  if (!resp.ok) {
    const error = new Error(data?.error || data?.message || `HTTP ${resp.status}`);
    error.status = resp.status;
    error.data = data;
    throw error;
  }

  return data;
}

export async function apiFetch(path, options = {}) {
  const url = path.startsWith('http')
    ? path
    : `${API_BASE}${path}`;

  const resp = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await handleResponse(resp);
  if (typeof window !== 'undefined' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method?.toUpperCase())) {
    const resource = /^\/api\/(servicios|asignaciones|coberturas|finanzas|informes|tipos-servicio|pacientes|clientes|profesionales)(?:\/|$)/.exec(path)?.[1];
    if (resource) window.dispatchEvent(new CustomEvent('cuidarte:dashboard-change', { detail: resource }));
  }
  return data;
}

export async function getMe(options = {}) {
  const resp = await fetch(`${API_BASE}/api/usuarios/me`, {
    credentials: 'include',
    ...options,
  });

  if (!resp.ok) return null;
  return handleResponse(resp);
}

export async function logout() {
  return apiFetch('/api/usuarios/logout', { method: 'POST' });
}

export async function uploadImage(file) {
  const formData = new FormData();
  formData.append('foto', file);
  const response = await fetch(`${API_BASE}/api/upload`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  return handleResponse(response);
}

export async function deleteUploadedImage(url) {
  const filename = url?.startsWith('/uploads/') ? url.slice('/uploads/'.length) : '';
  if (!filename) return;
  return apiFetch(`/api/upload/${encodeURIComponent(filename)}`, { method: 'DELETE' });
}

export async function uploadPrivatePDF(path, file) {
  const form = new FormData();
  form.append('archivo', file);
  return handleResponse(await fetch(`${API_BASE}${path}`, { method: 'POST', credentials: 'include', body: form }));
}

export async function fetchDocument(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options });
  if (!response.ok) await handleResponse(response);
  return response;
}

export async function downloadDocument(path, name) {
  const response = await fetchDocument(path);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
