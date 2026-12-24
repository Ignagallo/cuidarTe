'use client';

import { useContext, useEffect, useId, useRef, useState } from 'react';
import AdminAuthContext from '@/components/AdminAuthContext';
import { apiFetch } from '@/lib/api';
import Button from './Button';

const ROLES = [
  { value: 'superadmin', label: 'Superadministrador' },
  { value: 'admin', label: 'Administrador' },
  { value: 'profesional', label: 'Profesional' },
  { value: 'cliente', label: 'Cliente' },
];

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm font-medium text-gray-700">
        {label}
      </label>
      {children}
    </div>
  );
}

function RoleHint({ rol }) {
  if (rol === 'superadmin') {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">
        Esta cuenta tiene permisos reservados para operaciones sensibles.
      </div>
    );
  }
  if (rol === 'admin') {
    return (
      <div className="rounded-xl bg-[#1D4A74]/10 border border-[#1D4A74]/30 px-4 py-3 text-sm text-[#1D4A74]">
        Este usuario podrá realizar operaciones administrativas habituales; no podrá eliminar permanentemente registros ni gestionar roles privilegiados.
      </div>
    );
  }

  if (rol === 'profesional') {
    return (
      <div className="rounded-xl bg-[#04BF8A]/10 border border-[#04BF8A]/40 px-4 py-3 text-sm text-[#0f5132]">
        Este usuario deberá vincularse a un <strong>perfil profesional</strong>.
      </div>
    );
  }

  if (rol === 'cliente') {
    return (
      <div className="rounded-xl bg-gray-100 border px-4 py-3 text-sm text-gray-700">
        Este usuario representará a un <strong>cliente</strong> del sistema.
      </div>
    );
  }

  return null;
}

export default function UsuarioForm({ initialData, onSubmit, onCancel }) {
  const { isSuperadmin, registerUnsavedForm } = useContext(AdminAuthContext);
  const formId = useId();
  const [form, setForm] = useState({
    nombre: '',
    email: '',
    password: '',
    rol: 'cliente',
    activo: true,
  });
  const [profiles, setProfiles] = useState([]);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    registerUnsavedForm(formId, dirty);
    return () => registerUnsavedForm(formId, false);
  }, [dirty, formId, registerUnsavedForm]);

  useEffect(() => {
    if (initialData) {
      setForm({
        nombre: initialData.nombre || '',
        email: initialData.email || '',
        password: '',
        rol: initialData.rol || 'cliente',
        activo: initialData.activo ?? true,
      });
    } else setForm({ nombre:'', email:'', password:'', rol:'cliente', activo:true });
    setDirty(false);
  }, [initialData]);

  const profilePath = { cliente: 'clientes', profesional: 'profesionales' }[form.rol];
  useEffect(() => {
    let current = true;
    setProfiles([]);
    if (profilePath) apiFetch('/api/' + profilePath).then(rows => { if (current) setProfiles(rows); })
      .catch(() => { if (current) setError('No se pudieron cargar los perfiles.'); });
    return () => { current = false; };
  }, [profilePath]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, ...(name === 'rol' && { perfil: '' }), [name]: type === 'checkbox' ? checked : value });
    setDirty(true);
  };

  const requestCancel = () => {
    if (savingRef.current) return;
    if (dirty && !window.confirm('Hay cambios sin guardar. ¿Querés cerrar el formulario?')) return;
    onCancel();
  };

  const submit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    savingRef.current = true; setSaving(true);
    try { await onSubmit(form); }
    catch (error) { setError(error.message); }
    finally { savingRef.current = false; setSaving(false); }
  };

  const inputBase = 'cu-control w-full';

  return (
    <form autoComplete="off" onSubmit={submit} className="space-y-5">
      <div key={form.rol} className="animate-[fadeIn_0.2s_ease-out]">
        <RoleHint rol={form.rol} />
      </div>
      <Field label="Nombre completo">
        <input
          name="nombre"
          value={form.nombre}
          onChange={handleChange}
          className={inputBase}
          placeholder="Ej: Juan Pérez"
          required
        />
      </Field>

      <label className="block text-sm"><input type="checkbox" name="conservarNombre" checked={!!form.conservarNombre} onChange={handleChange} /> Conservar mayúsculas como las ingresé</label>
      <Field label="Correo de acceso">
        <input
          type="email"
          name="email" autoComplete="off" readOnly={!!initialData && !isSuperadmin}
          value={form.email}
          onChange={handleChange}
          className={inputBase}
          placeholder="usuario@correo.com"
          required
        />
      </Field>

      {!initialData && (
        <Field label="Contraseña inicial">
          <input
            type="password"
            name="password" autoComplete="new-password" minLength={6}
            value={form.password}
            onChange={handleChange}
            className={inputBase}
            placeholder="Ingresá una contraseña temporal"
            required
          />
        </Field>
      )}

      <Field label="Rol del usuario">
        <select
          name="rol"
          value={form.rol}
          onChange={handleChange}
          className={inputBase}
        >
          {ROLES.filter((r) => {
            if (isSuperadmin) return true;
            if (['admin', 'superadmin'].includes(initialData?.rol)) {
              return r.value === initialData.rol;
            }
            return ['profesional', 'cliente'].includes(r.value);
          }).map(r => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>
      </Field>

      {profilePath && (initialData?.[form.rol + 'Ref'] ? <p>Perfil vinculado</p> :
        <Field label="Vincular perfil existente">
          <select className={inputBase} name="perfil" value={form.perfil || ''} onChange={handleChange}>
            <option value="">Vincular más adelante</option>
            {profiles.map(p => <option key={p._id} value={p._id}>{p.nombreApellido}</option>)}
          </select>
        </Field>)}
      {error && <p role="alert" className="text-red-700">{error}</p>}

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-6 border-t">
        <Button onClick={requestCancel} disabled={saving}>Cancelar</Button>
        <Button type="submit" variant="success" busy={saving}>Guardar usuario</Button>
      </div>
    </form>
  );
}
