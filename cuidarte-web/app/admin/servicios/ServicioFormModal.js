// app/admin/servicios/ServicioFormModal.js
"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { hoyArgentina, pesos } from '@/lib/regional';
import TipoServicioModal from "./TipoServicioModal";
import { apiFetch } from "@/lib/api";
import Modal from "@/components/Modal";
import AdminAuthContext from "@/components/AdminAuthContext";
import DeletePermanentlyButton from '@/components/DeletePermanentlyButton';
import Button from '@/components/Button';
import { Pencil, PauseCircle } from 'lucide-react';

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const inputBase = 'cu-control w-full';

export default function ServicioFormModal({
  open,
  onClose,
  onSaved,
  initialData,
  clientes = [],
  profesionales = [],
  tiposServicio = [],
  onTipoServicioCreated,
  onTipoServicioUpdated,
  onTipoServicioDeleted,
}) {
  const { registerUnsavedForm } = useContext(AdminAuthContext);
  const editMode = !!initialData;
  const [importe, setImporte] = useState(0);
  const [form, setForm] = useState({
    tipoServicio: "",
    cliente: "",
    profesional: "",
    paciente: "",
    fechaInicio: "",
    fechaFin: "",
    horaInicio: "",
    horaFin: "",
    diasSemana: [],
    estado: "activo",
    indicaciones: "",
    observacionesInternas: "",
    importe: Number(importe) || 0,
  });

  const [indefinido, setIndefinido] = useState(false);
  const [err, setErr] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [patients, setPatients] = useState([]);

  useEffect(() => {
    registerUnsavedForm("servicio-form", open && dirty);
    return () => registerUnsavedForm("servicio-form", false);
  }, [dirty, open, registerUnsavedForm]);

  /* ================= MODAL TIPO SERVICIO ================= */
  const [showTipoModal, setShowTipoModal] = useState(false);
  const [tipoEditando, setTipoEditando] = useState(null);

  /* ================= AUTOCOMPLETE TIPO SERVICIO ================= */
  const [queryTipo, setQueryTipo] = useState("");
  const [showTipos, setShowTipos] = useState(false);
  const openEditarTipo = (tipo) => {
    setTipoEditando(tipo);
    setShowTipoModal(true);
  };
  const eliminarTipo = async (id) => {
    if (!confirm("¿Desactivar este tipo de servicio?")) return;

    await apiFetch(`/api/tipos-servicio/${id}`, {
      method: "DELETE",
    });

    onTipoServicioDeleted?.(id);
  };

  const tiposFiltrados = tiposServicio.filter((t) =>
    t.nombre.toLowerCase().includes(queryTipo.toLowerCase()),
  );

  /* ================= AUTOCOMPLETE CLIENTE ================= */
  const [queryCliente, setQueryCliente] = useState("");
  const [showClientes, setShowClientes] = useState(false);

  const clientesFiltrados = clientes.filter((c) =>
    c.nombreApellido.toLowerCase().includes(queryCliente.toLowerCase()),
  );

  /* ================= AUTOCOMPLETE PROFESIONAL ================= */
  const [queryProfesional, setQueryProfesional] = useState("");
  const [showProfesionales, setShowProfesionales] = useState(false);

  const profesionalesFiltrados = profesionales.filter((p) =>
    `${p.nombreApellido} ${p.profesion || ""}`
      .toLowerCase()
      .includes(queryProfesional.toLowerCase()),
  );

  /* ================= INIT ================= */
  useEffect(() => {
    if (!open) return;

    const toYMD = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

    if (initialData) {
      setForm({
        tipoServicio: initialData.tipoServicio?._id || "",
        cliente: initialData.cliente?._id || "",
        profesional: initialData.profesional?._id || "",
        paciente: initialData.paciente?._id || initialData.paciente || '',
        fechaInicio: toYMD(initialData.fechaInicio),
        fechaFin: toYMD(initialData.fechaFin),
        horaInicio: initialData.horaInicio || "",
        horaFin: initialData.horaFin || "",
        diasSemana: initialData.diasSemana || [],
        estado: initialData.estado || "activo",
        indicaciones: initialData.indicaciones || "",
        observacionesInternas: initialData.observacionesInternas || "",
      });
      setImporte(initialData.importe ?? 0);
      setIndefinido(!initialData.fechaFin);
    } else {
      setForm({
        tipoServicio: "",
        cliente: "",
        profesional: "",
        paciente: "",
        fechaInicio: "",
        fechaFin: "",
        horaInicio: "",
        horaFin: "",
        diasSemana: [],
        estado: "activo",
        indicaciones: "",
        observacionesInternas: "",
      });
      setIndefinido(false);
      setImporte(0);
    }

    setErr("");
    setDirty(false);
    setQueryCliente("");
    setQueryProfesional("");
  }, [open, initialData]);

  useEffect(() => {
    if (!open || !form.cliente) { setPatients([]); return; }
    setPatients([]);
    const request = new AbortController();
    apiFetch(`/api/pacientes?cliente=${form.cliente}`, { signal: request.signal }).then(rows => { if (!request.signal.aborted) setPatients(rows); })
      .catch((error) => { if (error.name !== 'AbortError') setErr(error.message); });
    return () => request.abort();
  }, [form.cliente, open]);

  const toggleDia = (i) => {
    updateForm((prev) => ({
      ...prev,
      diasSemana: prev.diasSemana.includes(i)
        ? prev.diasSemana.filter((d) => d !== i)
        : [...prev.diasSemana, i],
    }));
  };

  const updateForm = (updater) => {
    setForm(updater);
    setDirty(true);
  };

  const requestClose = () => {
    if (savingRef.current) return;
    if (dirty && !confirm("Hay cambios sin guardar. ¿Querés cerrar el formulario?")) return;
    onClose();
  };

  const submit = async (e) => {
    e.preventDefault();
    if (savingRef.current) return;
    setErr("");

    if ((!editMode || ['activo', 'pausado'].includes(form.estado)) && (!form.cliente || !form.profesional || !form.tipoServicio)) {
      setErr("Cliente, profesional y tipo de servicio son obligatorios.");
      return;
    }

    if (!form.fechaInicio) {
      setErr("La fecha de inicio es obligatoria.");
      return;
    }

    if (!indefinido && !form.fechaFin) return setErr('Indicá la fecha de finalización o seleccioná el servicio sin fecha.');
    if (!indefinido && form.fechaFin && form.fechaFin < form.fechaInicio) {
      setErr("La fecha de fin no puede ser menor a la de inicio.");
      return;
    }

    if (!form.horaInicio || !form.horaFin) {
      setErr("Debe completar el horario.");
      return;
    }

    if (form.horaFin <= form.horaInicio) {
      setErr("La hora de fin debe ser posterior a la de inicio.");
      return;
    }

    if (!form.diasSemana.length) {
      setErr("Debe seleccionar al menos un día de atención.");
      return;
    }

    const historical = !indefinido && form.fechaFin < hoyArgentina() && (!editMode || ['activo','pausado'].includes(form.estado));
    if (historical && !confirm('El período ya terminó. ¿Registrar como histórico finalizado y conservar la cobertura para cobros?')) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const data = { ...form, confirmarHistorico:historical };
      if (editMode && !form.cliente) delete data.cliente;
      if (editMode && !form.profesional) delete data.profesional;
      if (editMode && !form.tipoServicio) delete data.tipoServicio;
      await onSaved({
        ...data,
        fechaFin: indefinido ? null : form.fechaFin,
        importe
      });
      setDirty(false);
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally { savingRef.current = false; setSaving(false); }
  };

  if (!open) return null;

  return (
    <Modal title={editMode ? "Editar servicio" : "Nuevo servicio"} onClose={requestClose} closeOnEscape={!saving} showCloseButton={!saving} size="max-w-3xl" bodyClassName="min-h-0 overflow-y-auto p-0">
        <form onSubmit={submit} className="space-y-6 p-4 sm:p-6">
          {/* CLIENTE / PROFESIONAL */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* CLIENTE */}
            <div className="relative">
              <label className="text-sm font-medium text-gray-700 mb-1 block">
                Cliente
              </label>
              <input
                className={inputBase}
                placeholder="Buscar cliente por nombre…"
                value={
                  form.cliente
                    ? clientes.find((c) => c._id === form.cliente)
                        ?.nombreApellido || ""
                    : queryCliente
                }
                onChange={(e) => {
                  setQueryCliente(e.target.value);
                  updateForm((current) => ({ ...current, cliente: "", paciente: "" }));
                  setShowClientes(true);
                }}
                onFocus={() => setShowClientes(true)}
                onBlur={() => {
                  setTimeout(() => setShowClientes(false), 150);
                }}
              />
              {showClientes && (
                <div className="absolute z-10 w-full mt-1 bg-white border rounded-xl shadow-lg max-h-[220px] overflow-y-auto">
                  {clientesFiltrados.length === 0 && (
                    <div className="px-4 py-2 text-sm text-gray-500">
                      Sin resultados
                    </div>
                  )}
                  {clientesFiltrados.map((c) => (
                    <button
                      type="button"
                      key={c._id}
                      onClick={() => {
                        updateForm((current) => ({ ...current, cliente: c._id, paciente: "" }));
                        setQueryCliente("");
                        setShowClientes(false);
                      }}
                      className="block w-full text-left px-4 py-2 hover:bg-[#1D4A74]/10 text-[#1D4A74]"
                    >
                      {c.nombreApellido}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* PROFESIONAL */}
            <div className="relative">
              <label className="text-sm font-medium text-gray-700 mb-1 block">
                Profesional
              </label>
              <input
                className={inputBase}
                placeholder="Buscar profesional por nombre…"
                value={
                  form.profesional
                    ? profesionales.find((p) => p._id === form.profesional)
                        ?.nombreApellido || ""
                    : queryProfesional
                }
                onChange={(e) => {
                  setQueryProfesional(e.target.value);
                  updateForm((current) => ({ ...current, profesional: "" }));
                  setShowProfesionales(true);
                }}
                onFocus={() => setShowProfesionales(true)}
                onBlur={() => {
                  setTimeout(() => setShowProfesionales(false), 150);
                }}
              />
              {showProfesionales && (
                <div className="absolute z-10 w-full mt-1 bg-white border rounded-xl shadow-lg max-h-48 overflow-auto">
                  {profesionalesFiltrados.length === 0 && (
                    <div className="px-4 py-2 text-sm text-gray-500">
                      Sin resultados
                    </div>
                  )}
                  {profesionalesFiltrados.map((p) => (
                    <button
                      type="button"
                      key={p._id}
                      onClick={() => {
                        updateForm((current) => ({ ...current, profesional: p._id }));
                        setQueryProfesional("");
                        setShowProfesionales(false);
                      }}
                      className="block w-full text-left px-4 py-2 hover:bg-[#1D4A74]/10 text-[#1D4A74]"
                    >
                      {p.nombreApellido} — {p.profesion}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {form.cliente && (patients.length > 0 || !!form.paciente) && <label className="grid gap-1 text-sm text-slate-700">Otra persona atendida (opcional)
            <select disabled={!!initialData?.paciente} className={inputBase} value={form.paciente} onChange={(event) => updateForm((current) => ({ ...current, paciente: event.target.value }))}>
              <option value="">Sin persona diferenciada</option>
              {form.paciente && !patients.some((patient) => patient._id === form.paciente) && <option value={form.paciente}>Paciente histórico</option>}
              {patients.map((patient) => <option key={patient._id} value={patient._id}>{patient.nombreApellido}</option>)}
            </select>
          </label>}

          {/* SELECTOR SERVICIO */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">
              Tipo de servicio
            </h3>

            <div className="flex gap-2">
              <div className="relative w-full">
                <label className="text-sm font-medium text-gray-700 mb-1 block">
                  Tipo de servicio
                </label>

                <div className="flex gap-2">
                  <input
                    className={inputBase}
                    placeholder="Seleccionar tipo de servicio…"
                    value={
                      form.tipoServicio
                        ? tiposServicio.find((t) => t._id === form.tipoServicio)
                            ?.nombre || ""
                        : queryTipo
                    }
                    onChange={(e) => {
                      setQueryTipo(e.target.value);
                      updateForm((current) => ({ ...current, tipoServicio: "" }));
                      setShowTipos(true);
                    }}
                    onFocus={() => setShowTipos(true)}
                    onBlur={() => setTimeout(() => setShowTipos(false), 150)}
                  />

                  <button
                    type="button"
                    onClick={() => setShowTipoModal(true)}
                    className="
                      px-4 rounded-xl
                      bg-[#04BF8A] text-white
                      hover:bg-[#00a884]
                      transition
                    "
                    title="Crear nuevo tipo"
                  >
                    +
                  </button>
                </div>

                {showTipos && (
                  <div
                    className="
                      absolute z-10 w-full mt-1
                      bg-white border rounded-xl shadow-lg
                      max-h-[220px] overflow-y-auto
                    "
                  >
                    {tiposFiltrados.length === 0 && (
                      <div className="px-4 py-2 text-sm text-gray-500">
                        Sin resultados
                      </div>
                    )}

                    {tiposFiltrados.map((t) => (
                      <div
                        key={t._id}
                        className="
                        flex items-center justify-between
                        px-4 py-2
                        hover:bg-[#1D4A74]/10
                        transition
                        group
                      "
                      >
                        {/* SELECT */}
                        <button
                          type="button"
                          onClick={() => {
                            updateForm((current) => ({ ...current, tipoServicio: t._id }));
                            setQueryTipo("");
                            setShowTipos(false);
                          }}
                          className="
                            flex items-center gap-2
                            text-left flex-1
                            text-[#1D4A74]
                          "
                        >
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: t.color }}
                          />
                          <span>{t.nombre}{!t.activo && ' · Inactivo'}</span>
                        </button>

                        {/* ACTIONS */}
                        <div className="flex flex-wrap items-center gap-1">
                          {/* EDIT */}
                          <Button variant="edit" appearance="soft" size="icon" icon={Pencil} title="Editar tipo" aria-label="Editar tipo" onClick={() => openEditarTipo(t)} />
                          <DeletePermanentlyButton label="Eliminar tipo" recordLabel={t.nombre} endpoint={`/api/tipos-servicio/${t._id}/permanent`} onDeleted={async () => { setShowTipos(false); await onTipoServicioDeleted?.(t._id); }} />

                          {/* DELETE */}
                          <Button variant="warning" appearance="soft" size="icon" icon={PauseCircle} title="Desactivar tipo" aria-label="Desactivar tipo" onClick={() => eliminarTipo(t._id)} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {editMode && (
              <select
                className={inputBase}
                aria-label="Estado operativo" disabled={initialData?.estado === 'cancelado'} value={form.estado}
                onChange={(e) => updateForm((current) => ({ ...current, estado: e.target.value }))}
              >
                <option value="activo">Activo</option>
                <option value="pausado">Pausado</option>
                <option value="finalizado">Finalizado</option>
                {initialData?.estado==='cancelado' && <option value="cancelado">Cancelado</option>}
              </select>
            )}
          </div>

          {/* PERÍODO */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">
              Período del servicio
            </h3>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[['fechaInicio','Fecha de inicio'],['fechaFin','Fecha de finalización'],['horaInicio','Hora de entrada'],['horaFin','Hora de salida']].map(([key,label])=>
                <label key={key} className="grid gap-1 text-sm min-w-0">{label}
                  <input type={key.startsWith('fecha')?'date':'time'} className={inputBase} value={form[key]}
                    required disabled={key==='fechaFin' && indefinido} min={key==='fechaFin'?form.fechaInicio:undefined}
                    onChange={e=>updateForm({...form,[key]:e.target.value})}/>
                </label>)}
            </div>
            {!indefinido && form.fechaFin && form.fechaFin<hoyArgentina() && <p className="text-amber-800 text-sm">Período vencido. El alta se registrará como Finalizado.</p>}
            <label className="flex items-center gap-2 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={indefinido}
                onChange={(e) => { setIndefinido(e.target.checked); if (e.target.checked) setForm({...form,fechaFin:''}); setDirty(true); }}
              />
              Servicio sin fecha de finalización
            </label>
          </div>

          {/* DÍAS */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-gray-600 uppercase tracking-wide">
              Días de atención
            </h3>

            <div className="flex flex-wrap gap-2">
              {[1,2,3,4,5,6,0].map((i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => toggleDia(i)}
                  className={`px-3 py-1.5 rounded-full border transition ${
                    form.diasSemana.includes(i)
                      ? "bg-[#04BF8A] text-white border-[#04BF8A]"
                      : "bg-white text-[#1D4A74] border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  {DIAS[i]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="importe" className="text-sm font-medium text-gray-700">
              Importe cotizado · {pesos(Number(importe))}
            </label>
            <input
              type="number"
              min="0"
              id="importe" required step="0.01"
              value={importe}
              onChange={(e) => { setImporte(e.target.value); setDirty(true); }}
              className={inputBase} 
              placeholder="0"
            />
          </div>

          <label className="grid gap-1 text-sm">Indicaciones para el profesional
          <textarea
            className={`${inputBase} min-h-[90px]`}
            placeholder="Indicaciones adicionales para el profesional…"
            value={form.indicaciones}
            onChange={(e) => updateForm((current) => ({ ...current, indicaciones: e.target.value }))}
          />

          </label>
          <label className="grid gap-1 text-sm">Observaciones internas
          <textarea
            className={`${inputBase} min-h-[90px]`}
            placeholder="Observaciones internas (solo administración)…"
            value={form.observacionesInternas}
            onChange={(e) =>
              updateForm((current) => ({ ...current, observacionesInternas: e.target.value }))
            }
          />

          </label>
          {err && <p className="text-red-600 text-sm">{err}</p>}

          {/* FOOTER */}
          <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-slate-200 bg-white pt-4 sm:flex-row sm:justify-end">
            <Button onClick={requestClose} disabled={saving}>Cancelar</Button>
            <Button type="submit" variant="success" busy={saving}>{editMode ? "Guardar cambios" : "Crear servicio"}</Button>
          </div>
        </form>
        <TipoServicioModal
          open={showTipoModal}
          initialData={tipoEditando}
          onClose={() => {
            setShowTipoModal(false);
            setTipoEditando(null);
          }}
          onCreated={(nuevo) => {
            onTipoServicioCreated?.(nuevo);
            updateForm((f) => ({ ...f, tipoServicio: nuevo._id }));
          }}
          onUpdated={(actualizado) => {
            onTipoServicioUpdated?.(actualizado);
            updateForm((f) => ({ ...f, tipoServicio: actualizado._id }));
          }}
        />
    </Modal>
  );
}
