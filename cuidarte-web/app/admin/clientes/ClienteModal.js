'use client';

import { useContext, useEffect, useState } from 'react';
import { profileError } from '@/lib/personas.mjs';
import IdentityFields from '@/components/IdentityFields';
import Modal from '@/components/Modal';
import FormField from '@/components/FormField';
import { apiFetch } from '@/lib/api';
import AdminAuthContext from '@/components/AdminAuthContext';
import Button from '@/components/Button';

const initialForm = {
  nombreApellido: '',
  dni: '',
  email: '',
  telefono: '',
  direccion: '',
  fechaNacimiento: '',
  datosFiscales: {},
};

export default function ClienteModal({ editing, onClose, onSaved }) {
  const { registerUnsavedForm } = useContext(AdminAuthContext);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    registerUnsavedForm('cliente-form', dirty);
    return () => registerUnsavedForm('cliente-form', false);
  }, [dirty, registerUnsavedForm]);

  useEffect(() => {
    if (editing) {
      setForm({
        nombreApellido: editing.nombreApellido || '',
        tipoIdentificacion: editing.tipoIdentificacion || 'DNI',
        conservarNombre: editing.conservarNombre || false,
        tipoPersona: editing.tipoPersona || 'fisica',
        dni: editing.dni || '',
        email: editing.email || '',
        telefono: editing.telefono || '',
        direccion: editing.direccion || '',
        datosFiscales: editing.datosFiscales || {},
        fechaNacimiento: editing.fechaNacimiento
          ? editing.fechaNacimiento.slice(0, 10)
          : '',
      });
    } else {
      setForm({ ...initialForm });
    }
    setDirty(false);
    setError('');
  }, [editing]);

  const requestClose = () => {
    if (dirty && !confirm('Hay cambios sin guardar. ¿Querés cerrar el formulario?')) return;
    onClose();
  };

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setDirty(true);
  };

  const updateFiscal = (field, value) => {
    setForm((current) => ({ ...current, datosFiscales: { ...current.datosFiscales, [field]: value } }));
    setDirty(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    const invalid = profileError(form, editing);
    if (invalid) return setError(invalid);
    setLoading(true);
    setError('');

    try {
      await apiFetch(editing ? `/api/clientes/${editing._id}` : '/api/clientes', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({ ...form, tipoIdentificacion: form.tipoPersona === 'juridica' ? 'CUIT' : form.tipoIdentificacion || 'DNI' }),
      });
      setDirty(false);
      await onSaved?.();
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title={editing ? 'Editar cliente' : 'Nuevo cliente'} onClose={requestClose} bodyClassName="min-h-0 overflow-y-auto p-0" size="max-w-2xl">
      <form onSubmit={submit} className="flex min-h-0 flex-col">
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6">
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 sm:col-span-2">{error}</p>}
          <FormField label={form.tipoPersona === 'juridica' ? 'Razón social' : 'Nombre y apellido'} htmlFor="cliente-nombre" required>
            <input id="cliente-nombre" autoComplete="name" className={inputClass} value={form.nombreApellido} onChange={(e) => update('nombreApellido', e.target.value)} required />
          </FormField>
          <IdentityFields form={form} update={update} client/>
          <FormField label="Número de documento" htmlFor="cliente-dni" required>
            <input id="cliente-dni" inputMode={!form.tipoIdentificacion || form.tipoIdentificacion === 'DNI' ? 'numeric':'text'} className={inputClass} value={form.dni} onChange={(e) => update('dni', e.target.value)} required />
          </FormField>
          <FormField label="Correo de contacto" htmlFor="cliente-email" required>
            <input id="cliente-email" type="email" autoComplete="email" className={inputClass} value={form.email} onChange={(e) => update('email', e.target.value)} required />
          </FormField>
          <FormField label="Teléfono" htmlFor="cliente-telefono" required>
            <input id="cliente-telefono" type="tel" autoComplete="tel" className={inputClass} value={form.telefono} onChange={(e) => update('telefono', e.target.value)} required />
          </FormField>
          <FormField label="Dirección" htmlFor="cliente-direccion" required className="sm:col-span-2">
            <input id="cliente-direccion" autoComplete="street-address" className={inputClass} value={form.direccion} onChange={(e) => update('direccion', e.target.value)} required />
          </FormField>
          {form.tipoPersona !== 'juridica' && <FormField label="Fecha de nacimiento" htmlFor="cliente-fecha" required>
            <input id="cliente-fecha" type="date" className={inputClass} value={form.fechaNacimiento} onChange={(e) => update('fechaNacimiento', e.target.value)} required />
          </FormField>}
          <details className="rounded-xl border border-slate-200 p-3 sm:col-span-2">
            <summary className="cursor-pointer text-sm font-semibold text-[#1D4A74]">Datos fiscales opcionales</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <FormField label="Tipo de documento" htmlFor="fiscal-tipo"><select id="fiscal-tipo" value={form.datosFiscales.tipoDocumento || ''} onChange={(e) => updateFiscal('tipoDocumento', e.target.value)} className={inputClass}>
                <option value="">Sin especificar</option>{['CUIT', 'CUIL', 'DNI'].map((type) => <option key={type} value={type}>{type}</option>)}
              </select></FormField>
              {[['identificacion', 'Identificación', 24], ['razonSocial', 'Razón social', 160], ['condicionIVA', 'Condición frente al IVA', 100], ['domicilio', 'Domicilio fiscal', 180]].map(([key, label, max]) => (
                <FormField key={key} label={label} htmlFor={`fiscal-${key}`}><input id={`fiscal-${key}`} maxLength={max} value={form.datosFiscales[key] || ''} onChange={(e) => updateFiscal(key, e.target.value)} className={inputClass} /></FormField>
              ))}
            </div>
          </details>
        </div>
        <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-slate-200 bg-white p-4 sm:flex-row sm:justify-end sm:px-6">
          <Button onClick={requestClose} disabled={loading}>Cancelar</Button>
          <Button type="submit" variant="success" busy={loading}>Guardar cliente</Button>
        </div>
      </form>
    </Modal>
  );
}

const inputClass = 'cu-control w-full';
