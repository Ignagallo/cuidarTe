"use client";

import { useContext, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import AdminAuthContext from "@/components/AdminAuthContext";
import Modal from "@/components/Modal";
import Button from './Button';
import { Trash2 } from 'lucide-react';

export default function DeletePermanentlyButton({ endpoint, label = "Eliminar definitivamente", recordLabel, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [dependencies, setDependencies] = useState(null);
  const [resolveDependencies, setResolveDependencies] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const deleteStarted = useRef(false);
  const previewRequest = useRef(0);
  const { isSuperadmin, notify } = useContext(AdminAuthContext);

  const ready = dependencies && !dependencies.some((entry) => !entry.resoluble) && (!dependencies.length || resolveDependencies);

  const open = async () => {
    const request = ++previewRequest.current;
    setDependencies(null);
    setResolveDependencies(false);
    setErrorMessage("");
    setConfirmOpen(true);
    try {
      const data = await apiFetch(endpoint);
      if (request === previewRequest.current) {
        setDependencies(data.dependencias);
        setConfirmation(data.confirmacion);
      }
    } catch (error) {
      if (request === previewRequest.current) setErrorMessage(error.message);
    }
  };

  const close = () => {
    if (deleteStarted.current) return;
    ++previewRequest.current;
    setConfirmOpen(false);
  };

  const remove = async () => {
    if (!ready || deleteStarted.current) return;
    deleteStarted.current = true;
    setDeleting(true);
    setErrorMessage("");
    try {
      await apiFetch(endpoint, { method: "DELETE", body: JSON.stringify({ resolverDependencias: resolveDependencies, confirmacion: confirmation }) });
    } catch (error) {
      const message = error.message || "No se pudo eliminar el registro.";
      setErrorMessage(message);
      if (error.data?.dependencias) {
        setDependencies(error.data.dependencias);
        setConfirmation(error.data.confirmacion);
        setResolveDependencies(false);
      }
      notify(message, "error");
      setDeleting(false);
      deleteStarted.current = false;
      return;
    }

    try {
      const refreshed = await onDeleted?.();
      notify(refreshed === false ? "El registro se eliminó, pero no se pudo actualizar la lista. Volvé a cargar la sección." : "Registro eliminado correctamente.", refreshed === false ? "error" : "success");
    } catch (_refreshError) {
      notify("El registro se eliminó, pero no se pudo actualizar la lista. Volvé a cargar la sección.", "error");
    } finally {
      setDeleting(false);
      deleteStarted.current = false;
      setConfirmOpen(false);
    }
  };

  if (!isSuperadmin) return null;

  return (
    <>
      <Button
        variant="danger" appearance="soft" size="sm" icon={Trash2}
        onClick={open}
        busy={deleting}
        aria-label={deleting ? `Eliminando ${recordLabel || "registro"}` : label}
      >
        {label}
      </Button>
      {confirmOpen && (
        <Modal
          title="Confirmar eliminación permanente"
          onClose={close}
          closeOnEscape={!deleting}
          showCloseButton={!deleting}
          size="max-w-md"
        >
          <div className="space-y-4">
            <p className="text-sm leading-6 text-slate-700">
              {recordLabel ? <>Vas a eliminar <strong>{recordLabel}</strong>.</> : "Vas a eliminar este registro."}
              {" "}La operación es permanente y no se puede deshacer.
            </p>
            {!dependencies && !errorMessage && <p role="status" className="text-sm text-slate-600">Revisando dependencias…</p>}
            {dependencies?.length > 0 && (
              <div className="space-y-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
                <ul className="list-disc space-y-1 pl-4">
                  {dependencies.map(({ codigo, cantidad, mensaje }) => <li key={codigo}>{mensaje} ({cantidad})</li>)}
                </ul>
                {dependencies.every((entry) => entry.resoluble) && (
                  <label className="flex items-start gap-2">
                    <input type="checkbox" checked={resolveDependencies} onChange={(e) => setResolveDependencies(e.target.checked)} />
                    Aplicar estos cambios junto con la eliminación.
                  </label>
                )}
              </div>
            )}
            {errorMessage && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorMessage}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button disabled={deleting} onClick={close}>Cancelar</Button>
              <Button variant="danger" icon={Trash2} busy={deleting} disabled={!ready} onClick={remove}>Eliminar definitivamente</Button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
