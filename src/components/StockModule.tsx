import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Droplets,
  Fuel,
  PackagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatGallons,
  fuelTypeLabel,
  getTodayDates,
  isoToFormattedDate,
  parseFormattedDateToIso,
} from '../lib/formatters';
import type { FuelMovementRecord, FuelType } from '../types/fuel';
import { Pagination } from './Pagination';

interface StockModuleProps {
  movements: FuelMovementRecord[];
  currentUserName: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  isLoading: boolean;
  onCreateStockEntry: (payload: Omit<FuelMovementRecord, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateStockEntry: (
    id: string,
    payload: Partial<Omit<FuelMovementRecord, 'id' | 'createdAt' | 'createdBy'>>
  ) => Promise<void>;
  onDeleteStockEntry: (id: string) => Promise<void>;
}

interface StockFormState {
  fuelType: FuelType;
  dateFormatted: string;
  gallons: string;
  workTask: string;
  entryNote: string;
}

function buildInitialStockForm(): StockFormState {
  return {
    fuelType: 'petroleo',
    dateFormatted: getTodayDates().formatted,
    gallons: '',
    workTask: '',
    entryNote: '',
  };
}

export function StockModule({
  movements,
  currentUserName,
  canCreate,
  canEdit,
  canDelete,
  isLoading,
  onCreateStockEntry,
  onUpdateStockEntry,
  onDeleteStockEntry,
}: StockModuleProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<StockFormState>(buildInitialStockForm);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [fuelFilter, setFuelFilter] = useState<'todos' | FuelType>('todos');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const nativeDateInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isFormOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFormOpen(false);
        setEditingId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFormOpen]);

  const stockStats = useMemo(() => {
    let entradasPetroleo = 0;
    let salidasPetroleo = 0;
    let entradasGasolina = 0;
    let salidasGasolina = 0;

    for (const mov of movements) {
      const gal = Number(mov.gallons || 0);
      if (mov.movementType === 'entrada') {
        if (mov.fuelType === 'gasolina') entradasGasolina += gal;
        else entradasPetroleo += gal;
      } else {
        if (mov.fuelType === 'gasolina') salidasGasolina += gal;
        else salidasPetroleo += gal;
      }
    }

    const stockPetroleo = entradasPetroleo - salidasPetroleo;
    const stockGasolina = entradasGasolina - salidasGasolina;
    const stockTotal = stockPetroleo + stockGasolina;

    return {
      entradasPetroleo,
      salidasPetroleo,
      stockPetroleo,
      entradasGasolina,
      salidasGasolina,
      stockGasolina,
      stockTotal,
    };
  }, [movements]);

  const filteredStockEntries = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...movements]
      .filter((m) => m.movementType === 'entrada')
      .sort((a, b) => {
        if (a.dateIso !== b.dateIso) return b.dateIso.localeCompare(a.dateIso);
        return b.createdAt - a.createdAt;
      })
      .filter((m) => {
        if (fuelFilter !== 'todos' && m.fuelType !== fuelFilter) return false;
        if (!query) return true;

        return (
          fuelTypeLabel(m.fuelType).toLowerCase().includes(query) ||
          m.dateFormatted.toLowerCase().includes(query) ||
          m.workTask.toLowerCase().includes(query) ||
          (m.entryNote || '').toLowerCase().includes(query) ||
          m.createdBy.toLowerCase().includes(query)
        );
      });
  }, [movements, searchTerm, fuelFilter]);

  const safePage = Math.min(
    currentPage,
    Math.max(1, Math.ceil(filteredStockEntries.length / pageSize))
  );
  const paginatedEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredStockEntries.slice(start, start + pageSize);
  }, [filteredStockEntries, safePage, pageSize]);

  const stockPreview = useMemo(() => {
    const editingRecord = editingId ? movements.find((m) => m.id === editingId) : null;
    const currentFuelStock =
      form.fuelType === 'gasolina' ? stockStats.stockGasolina : stockStats.stockPetroleo;

    const baseWithoutEditing =
      editingRecord && editingRecord.fuelType === form.fuelType
        ? currentFuelStock - Number(editingRecord.gallons || 0)
        : currentFuelStock;

    const parsedAdd = Number(form.gallons);
    const addGallons = Number.isFinite(parsedAdd) && parsedAdd > 0 ? parsedAdd : 0;

    return {
      currentFuelStock: baseWithoutEditing,
      projectedStock: baseWithoutEditing + addGallons,
      addGallons,
    };
  }, [form.fuelType, form.gallons, stockStats, editingId, movements]);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(buildInitialStockForm());
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (mov: FuelMovementRecord) => {
    setEditingId(mov.id);
    setForm({
      fuelType: mov.fuelType,
      dateFormatted: mov.dateFormatted,
      gallons: String(mov.gallons),
      workTask: mov.workTask,
      entryNote: mov.entryNote ?? '',
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const dateIso = parseFormattedDateToIso(form.dateFormatted);
    if (!dateIso) {
      setFormError('Ingresa una fecha válida con formato día/mes/año (DD/MM/AAAA).');
      return;
    }

    const gallonsNum = Number(form.gallons);
    if (!Number.isFinite(gallonsNum) || gallonsNum <= 0) {
      setFormError('La cantidad a ingresar en galones debe ser mayor a cero.');
      return;
    }

    if (!form.workTask.trim()) {
      setFormError('Ingresa una descripción o proveedor para el ingreso de stock.');
      return;
    }

    const payload: Omit<FuelMovementRecord, 'id' | 'createdAt'> = {
      movementType: 'entrada',
      fuelType: form.fuelType,
      dateFormatted: form.dateFormatted.trim(),
      dateIso,
      operatorName: '',
      vehicleName: '',
      farmName: '',
      workTask: form.workTask.trim(),
      entryNote: form.entryNote.trim() || undefined,
      pendingQuantity: 0,
      gallons: gallonsNum,
      totalCost: 0,
      createdBy: currentUserName,
    };

    setIsSaving(true);
    try {
      if (editingId) {
        const { createdBy: _omit, ...updateFields } = payload;
        await onUpdateStockEntry(editingId, updateFields);
      } else {
        await onCreateStockEntry(payload);
      }
      setIsFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el ingreso de stock.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setIsSaving(true);
    try {
      await onDeleteStockEntry(id);
      setConfirmDeleteId(null);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Tarjetas de Stock Actual */}
      <section aria-label="Stock actual disponible" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stock Actual Total</span>
            <Droplets className="h-4 w-4 text-teal-700" />
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              stockStats.stockTotal < 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatGallons(stockStats.stockTotal)}{' '}
            <span className="text-sm font-normal text-slate-500">gal</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {filteredStockEntries.length} ingreso(s) de stock registrados
          </p>
        </div>

        {[
          {
            label: 'Stock Petróleo',
            stock: stockStats.stockPetroleo,
            entradas: stockStats.entradasPetroleo,
            salidas: stockStats.salidasPetroleo,
            barColor: 'bg-slate-800',
          },
          {
            label: 'Stock Gasolina',
            stock: stockStats.stockGasolina,
            entradas: stockStats.entradasGasolina,
            salidas: stockStats.salidasGasolina,
            barColor: 'bg-teal-700',
          },
        ].map((item) => {
          const ratio =
            item.entradas > 0
              ? Math.max(0, Math.min(100, (item.stock / item.entradas) * 100))
              : 0;
          return (
            <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>{item.label}</span>
                <Fuel className="h-4 w-4 text-slate-400" />
              </div>
              <p
                className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
                  item.stock < 0 ? 'text-red-600' : 'text-slate-900'
                }`}
              >
                {formatGallons(item.stock)}{' '}
                <span className="text-sm font-normal text-slate-500">gal</span>
              </p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    item.stock < 0 ? 'bg-red-600' : item.barColor
                  }`}
                  style={{ width: `${ratio}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>Ingresos: {formatGallons(item.entradas)} gal</span>
                <span>Consumo: {formatGallons(item.salidas)} gal</span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Barra de Acción */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Ingresos de Stock</h2>
          <p className="text-xs text-slate-500">
            Registra recargas de tanque o compras para aumentar el stock disponible de combustible.
          </p>
        </div>

        {canCreate ? (
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex h-11 sm:h-10 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Aumentar Stock</span>
          </button>
        ) : (
          <p className="text-xs text-slate-500">
            Modo consulta: puedes revisar el stock y el historial de ingresos.
          </p>
        )}
      </section>

      {/* Modal para Aumentar / Editar Stock */}
      {isFormOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsFormOpen(false);
              setEditingId(null);
            }
          }}
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 flex flex-col max-h-[92dvh] sm:max-h-[88vh] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 shrink-0">
              <div>
                <h2 id="stock-modal-title" className="text-sm sm:text-base font-bold text-slate-900">
                  {editingId ? 'Editar Ingreso de Stock' : 'Aumentar Stock de Combustible'}
                </h2>
                <p className="text-xs text-slate-500">
                  Suma galones al inventario disponible de Petróleo o Gasolina.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  setEditingId(null);
                }}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 shrink-0"
                aria-label="Cerrar formulario"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Tipo de combustible */}
                  <div>
                    <label
                      htmlFor="stock-fuel-type"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Tipo de combustible *
                    </label>
                    <select
                      id="stock-fuel-type"
                      value={form.fuelType}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, fuelType: e.target.value as FuelType }))
                      }
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    >
                      <option value="petroleo">Petróleo</option>
                      <option value="gasolina">Gasolina</option>
                    </select>
                  </div>

                  {/* Fecha */}
                  <div>
                    <label
                      htmlFor="stock-date"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Fecha (día/mes/año) *
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="stock-date"
                        type="text"
                        inputMode="numeric"
                        placeholder="DD/MM/AAAA"
                        maxLength={10}
                        value={form.dateFormatted}
                        onChange={(e) => {
                          let v = e.target.value.replace(/[^\d/]/g, '');
                          if (v.length === 2 && form.dateFormatted.length === 1) v += '/';
                          if (v.length === 5 && form.dateFormatted.length === 4) v += '/';
                          setForm((prev) => ({ ...prev, dateFormatted: v.slice(0, 10) }));
                        }}
                        className="h-11 sm:h-10 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                      />
                      <input
                        ref={nativeDateInputRef}
                        type="date"
                        tabIndex={-1}
                        aria-hidden="true"
                        value={parseFormattedDateToIso(form.dateFormatted) ?? getTodayDates().iso}
                        onChange={(e) => {
                          if (e.target.value) {
                            setForm((prev) => ({
                              ...prev,
                              dateFormatted: isoToFormattedDate(e.target.value),
                            }));
                          }
                        }}
                        className="sr-only"
                      />
                      <button
                        type="button"
                        onClick={() => nativeDateInputRef.current?.showPicker?.()}
                        className="inline-flex h-11 sm:h-10 w-11 sm:w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                        title="Elegir en calendario"
                        aria-label="Elegir fecha en calendario"
                      >
                        <Calendar className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({ ...prev, dateFormatted: getTodayDates().formatted }))
                        }
                        className="inline-flex h-11 sm:h-10 shrink-0 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Hoy
                      </button>
                    </div>
                  </div>
                </div>

                {/* Cantidad a ingresar */}
                <div>
                  <label
                    htmlFor="stock-gallons"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Cantidad a ingresar (galones) *
                  </label>
                  <input
                    id="stock-gallons"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="Ej. 500.00"
                    value={form.gallons}
                    onChange={(e) => setForm((prev) => ({ ...prev, gallons: e.target.value }))}
                    className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                {/* Descripción / Proveedor */}
                <div>
                  <label
                    htmlFor="stock-task"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Descripción / Proveedor *
                  </label>
                  <input
                    id="stock-task"
                    type="text"
                    required
                    maxLength={300}
                    placeholder="Ej. Compra cisterna proveedor / Recarga tanque principal"
                    value={form.workTask}
                    onChange={(e) => setForm((prev) => ({ ...prev, workTask: e.target.value }))}
                    className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                {/* Guía / Comprobante */}
                <div>
                  <label
                    htmlFor="stock-note"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Guía / Comprobante (opcional)
                  </label>
                  <input
                    id="stock-note"
                    type="text"
                    maxLength={200}
                    placeholder="Ej. Guía 001-452 / Factura F001-128"
                    value={form.entryNote}
                    onChange={(e) => setForm((prev) => ({ ...prev, entryNote: e.target.value }))}
                    className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                </div>

                {/* Vista previa de proyección de stock */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between text-slate-600 tabular-nums">
                    <span>Stock actual ({fuelTypeLabel(form.fuelType)}):</span>
                    <span className="font-mono font-semibold text-slate-900">
                      {formatGallons(stockPreview.currentFuelStock)} gal
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 tabular-nums">
                    <span>Nuevo stock proyectado:</span>
                    <span className="font-mono font-bold text-emerald-700">
                      {formatGallons(stockPreview.projectedStock)} gal
                    </span>
                  </div>
                </div>

                {formError ? (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {formError}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 px-4 py-3.5 sm:px-6 border-t border-slate-200 bg-slate-50 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingId(null);
                  }}
                  className="inline-flex h-11 sm:h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex h-11 sm:h-10 items-center justify-center rounded-lg bg-teal-700 px-5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {isSaving ? 'Guardando…' : editingId ? 'Actualizar Ingreso' : 'Guardar Ingreso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Tabla de Historial de Ingresos de Stock */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'petroleo', label: 'Petróleo' },
                { id: 'gasolina', label: 'Gasolina' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setFuelFilter(opt.id);
                  setCurrentPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  fuelFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Buscar descripción, guía, fecha…"
              aria-label="Buscar ingresos de stock"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-11 rounded bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : paginatedEntries.length === 0 ? (
          <div className="p-10 text-center">
            <PackagePlus className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">
              {searchTerm || fuelFilter !== 'todos'
                ? 'No se encontraron ingresos de stock con los filtros aplicados'
                : 'Aún no hay ingresos de stock registrados'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {canCreate
                ? 'Haz clic en "Aumentar Stock" para registrar el primer abastecimiento.'
                : 'Los ingresos de stock aparecerán aquí en tiempo real.'}
            </p>
            {canCreate && !searchTerm && fuelFilter === 'todos' ? (
              <button
                type="button"
                onClick={openCreateForm}
                className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" />
                <span>Aumentar Stock</span>
              </button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Tipo de combustible</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Fecha</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Descripción / Proveedor</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Guía / Comprobante</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                    Cantidad ingresada
                  </th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Registrado por</th>
                  {canEdit || canDelete ? (
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                      Acciones
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedEntries.map((mov) => {
                  const isDeleting = confirmDeleteId === mov.id;
                  return (
                    <tr key={mov.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {fuelTypeLabel(mov.fuelType)}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {mov.dateFormatted}
                      </td>
                      <td className="px-4 py-3 text-slate-700 max-w-xs truncate" title={mov.workTask}>
                        {mov.workTask}
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {mov.entryNote || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        +{formatGallons(mov.gallons)} gal
                      </td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                        {mov.createdBy || '—'}
                      </td>
                      {canEdit || canDelete ? (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isDeleting ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleConfirmDelete(mov.id)}
                                disabled={isSaving}
                                className="inline-flex h-8 items-center rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
                              >
                                Eliminar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700 hover:bg-slate-50"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {canEdit ? (
                                <button
                                  type="button"
                                  onClick={() => openEditForm(mov)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                  aria-label="Editar ingreso de stock"
                                  title="Editar"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                              {canDelete ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(mov.id)}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-red-600 hover:bg-red-50"
                                  aria-label="Eliminar ingreso de stock"
                                  title="Eliminar"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                            </div>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={safePage}
          totalItems={filteredStockEntries.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
