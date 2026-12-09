import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  Copy,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeLimitConsumption,
  copyFuelForExcel,
  exportFuelToExcel,
  formatGallons,
  fuelTypeLabel,
  getTodayDates,
  isoToFormattedDate,
  parseFormattedDateToIso,
} from '../lib/formatters';
import type {
  ActiveTab,
  FarmRecord,
  FuelLimitRecord,
  FuelMovementRecord,
  FuelType,
  OperatorRecord,
  VehicleRecord,
} from '../types/fuel';
import { Pagination } from './Pagination';

interface FuelModuleProps {
  movements: FuelMovementRecord[];
  vehicles: VehicleRecord[];
  operators: OperatorRecord[];
  farms: FarmRecord[];
  limits: FuelLimitRecord[];
  currentUserName: string;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  isLoading: boolean;
  onCreateMovement: (payload: Omit<FuelMovementRecord, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateMovement: (
    id: string,
    payload: Partial<Omit<FuelMovementRecord, 'id' | 'createdAt' | 'createdBy'>>
  ) => Promise<void>;
  onDeleteMovement: (id: string) => Promise<void>;
  onNavigate: (tab: ActiveTab) => void;
}

interface FuelFormState {
  fuelType: FuelType;
  dateFormatted: string;
  operatorName: string;
  vehicleName: string;
  workTask: string;
  farmName: string;
  entryNote: string;
  pendingQuantity: string;
  gallons: string;
}

function buildInitialForm(
  operators: OperatorRecord[],
  vehicles: VehicleRecord[]
): FuelFormState {
  return {
    fuelType: 'petroleo',
    dateFormatted: getTodayDates().formatted,
    operatorName: operators[0]?.name ?? '',
    vehicleName: vehicles[0]?.name ?? '',
    workTask: '',
    farmName: '',
    entryNote: '',
    pendingQuantity: '',
    gallons: '',
  };
}

export function FuelModule({
  movements,
  vehicles,
  operators,
  farms,
  limits,
  currentUserName,
  canCreate,
  canEdit,
  canDelete,
  isLoading,
  onCreateMovement,
  onUpdateMovement,
  onDeleteMovement,
  onNavigate,
}: FuelModuleProps) {
  const sortedOperators = useMemo(
    () => [...operators].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [operators]
  );
  const sortedVehicles = useMemo(
    () => [...vehicles].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [vehicles]
  );
  const sortedFarms = useMemo(
    () => [...farms].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [farms]
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FuelFormState>(() =>
    buildInitialForm(sortedOperators, sortedVehicles)
  );
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [fuelFilter, setFuelFilter] = useState<'todos' | FuelType>('todos');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [copyMessage, setCopyMessage] = useState('');

  // Modal de exportación / copia (Todo o rango de fechas)
  const [exportModalAction, setExportModalAction] = useState<'copy' | 'excel' | null>(null);
  const [exportScope, setExportScope] = useState<'all' | 'range'>('all');
  const [exportFromDate, setExportFromDate] = useState<string>(() => {
    const now = new Date();
    return `01/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
  });
  const [exportToDate, setExportToDate] = useState<string>(() => getTodayDates().formatted);
  const [exportError, setExportError] = useState('');

  const nativeDateInputRef = useRef<HTMLInputElement | null>(null);
  const exportFromDateRef = useRef<HTMLInputElement | null>(null);
  const exportToDateRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isFormOpen && !exportModalAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (exportModalAction) {
          setExportModalAction(null);
          setExportError('');
        } else {
          setIsFormOpen(false);
          setEditingId(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFormOpen, exportModalAction]);

  const filteredMovements = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...movements]
      .filter((m) => m.movementType === 'salida')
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
          m.operatorName.toLowerCase().includes(query) ||
          m.vehicleName.toLowerCase().includes(query) ||
          m.workTask.toLowerCase().includes(query) ||
          (m.farmName || '').toLowerCase().includes(query) ||
          (m.entryNote || '').toLowerCase().includes(query)
        );
      });
  }, [movements, searchTerm, fuelFilter]);

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filteredMovements.length / pageSize)));
  const paginatedMovements = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredMovements.slice(start, start + pageSize);
  }, [filteredMovements, safePage, pageSize]);

  const activeLimitWarnings = useMemo(() => {
    const parsedGallons = Number(form.gallons);
    const addGallons = Number.isFinite(parsedGallons) && parsedGallons > 0 ? parsedGallons : 0;
    const parsedDateIso = parseFormattedDateToIso(form.dateFormatted) ?? getTodayDates().iso;

    const baseMovements = editingId ? movements.filter((m) => m.id !== editingId) : movements;

    const matchingLimits = limits.filter((l) => {
      if (!l.active) return false;
      if (l.fuelType !== 'todos' && l.fuelType !== form.fuelType) return false;
      if (l.targetType === 'vehiculo') {
        return l.targetName.trim().toLowerCase() === form.vehicleName.trim().toLowerCase();
      }
      return l.targetName.trim().toLowerCase() === form.operatorName.trim().toLowerCase();
    });

    return matchingLimits
      .map((limit) => {
        const current = computeLimitConsumption(limit, baseMovements, parsedDateIso);
        const projected = current.consumed + addGallons;
        const projectedPct = limit.maxGallons > 0 ? (projected / limit.maxGallons) * 100 : 0;
        return {
          limit,
          projected,
          projectedPct,
          status:
            projectedPct >= 100
              ? ('excedido' as const)
              : projectedPct >= 80
              ? ('alerta' as const)
              : ('normal' as const),
        };
      })
      .filter((w) => w.status !== 'normal');
  }, [form, limits, movements, editingId]);

  const openCreateForm = () => {
    setEditingId(null);
    setForm(buildInitialForm(sortedOperators, sortedVehicles));
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditForm = (mov: FuelMovementRecord) => {
    setEditingId(mov.id);
    setForm({
      fuelType: mov.fuelType,
      dateFormatted: mov.dateFormatted,
      operatorName: mov.operatorName,
      vehicleName: mov.vehicleName,
      workTask: mov.workTask,
      farmName: mov.farmName ?? '',
      entryNote: mov.entryNote ?? '',
      pendingQuantity:
        typeof mov.pendingQuantity === 'number' && mov.pendingQuantity > 0
          ? String(mov.pendingQuantity)
          : '',
      gallons: String(mov.gallons),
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

    if (!form.operatorName.trim()) {
      setFormError('Selecciona el nombre del conductor desde el módulo Operador.');
      return;
    }
    if (!form.vehicleName.trim()) {
      setFormError('Selecciona el vehículo desde el módulo Vehículos.');
      return;
    }

    if (!form.workTask.trim()) {
      setFormError('Ingresa la labor a realizar.');
      return;
    }

    let pendingNum: number | undefined = undefined;
    if (form.pendingQuantity.trim() !== '') {
      const parsedPending = Number(form.pendingQuantity);
      if (!Number.isFinite(parsedPending) || parsedPending < 0) {
        setFormError('La cantidad por confirmar no puede ser negativa.');
        return;
      }
      pendingNum = parsedPending;
    }

    const gallonsNum = Number(form.gallons);
    if (!Number.isFinite(gallonsNum) || gallonsNum <= 0) {
      setFormError('La cantidad de combustible en galones debe ser mayor a cero.');
      return;
    }

    const payload: Omit<FuelMovementRecord, 'id' | 'createdAt'> = {
      movementType: 'salida',
      fuelType: form.fuelType,
      dateFormatted: form.dateFormatted.trim(),
      dateIso,
      operatorName: form.operatorName.trim(),
      vehicleName: form.vehicleName.trim(),
      farmName: form.farmName.trim() || undefined,
      workTask: form.workTask.trim(),
      entryNote: form.entryNote.trim() || undefined,
      pendingQuantity: pendingNum,
      gallons: gallonsNum,
      totalCost: 0,
      createdBy: currentUserName,
    };

    setIsSaving(true);
    try {
      if (editingId) {
        const { createdBy: _omit, ...updateFields } = payload;
        await onUpdateMovement(editingId, updateFields);
      } else {
        await onCreateMovement(payload);
      }
      setIsFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setIsSaving(false);
    }
  };

  const exportPreviewResult = useMemo(() => {
    if (exportScope === 'all') {
      return { rows: filteredMovements, valid: true, error: '' };
    }
    const fromIso = parseFormattedDateToIso(exportFromDate);
    const toIso = parseFormattedDateToIso(exportToDate);
    if (!fromIso || !toIso) {
      return {
        rows: [] as FuelMovementRecord[],
        valid: false,
        error: 'Ingresa fechas válidas en formato DD/MM/AAAA para "Desde" y "Hasta".',
      };
    }
    if (fromIso > toIso) {
      return {
        rows: [] as FuelMovementRecord[],
        valid: false,
        error: 'La fecha "Desde" no puede ser mayor que la fecha "Hasta".',
      };
    }
    const rows = filteredMovements.filter((m) => m.dateIso >= fromIso && m.dateIso <= toIso);
    return { rows, valid: true, error: '' };
  }, [exportScope, exportFromDate, exportToDate, filteredMovements]);

  const openExportModal = (action: 'copy' | 'excel') => {
    setExportError('');
    setExportModalAction(action);
  };

  const handleConfirmExportAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportError('');

    if (!exportPreviewResult.valid) {
      setExportError(exportPreviewResult.error);
      return;
    }

    const targetRows = exportPreviewResult.rows;
    if (targetRows.length === 0) {
      setExportError('No hay registros disponibles en la selección actual.');
      return;
    }

    if (exportModalAction === 'copy') {
      try {
        await copyFuelForExcel(targetRows);
        setCopyStatus('copied');
        setCopyMessage(
          `${targetRows.length} registro(s) copiados. Pega directamente en Excel (Ctrl+V).`
        );
        setExportModalAction(null);
        setTimeout(() => setCopyStatus('idle'), 3500);
      } catch (err) {
        setExportError(
          err instanceof Error ? err.message : 'No se pudo copiar al portapapeles.'
        );
      }
      return;
    }

    if (exportModalAction === 'excel') {
      const rangeSuffix =
        exportScope === 'range'
          ? `${exportFromDate.replace(/\//g, '-')}_al_${exportToDate.replace(/\//g, '-')}`
          : 'todos';
      exportFuelToExcel(targetRows, 'combustible', rangeSuffix);
      setExportModalAction(null);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setIsSaving(true);
    try {
      await onDeleteMovement(id);
      setConfirmDeleteId(null);
    } finally {
      setIsSaving(false);
    }
  };

  const operatorMissing =
    form.operatorName &&
    !sortedOperators.some((o) => o.name.toLowerCase() === form.operatorName.toLowerCase());
  const vehicleMissing =
    form.vehicleName &&
    !sortedVehicles.some((v) => v.name.toLowerCase() === form.vehicleName.toLowerCase());
  const farmMissing =
    form.farmName &&
    !sortedFarms.some((f) => f.name.toLowerCase() === form.farmName.toLowerCase());

  return (
    <div className="space-y-4">
      {/* Barra de Acciones: único botón Registrar + Exportar / Copiar para Excel */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {canCreate ? (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex h-11 sm:h-10 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Registrar</span>
            </button>
          ) : (
            <p className="text-xs text-slate-500">
              Modo consulta: puedes buscar, filtrar y exportar registros.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openExportModal('copy')}
            disabled={filteredMovements.length === 0}
            className="inline-flex h-10 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            {copyStatus === 'copied' ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : (
              <Copy className="h-4 w-4 text-slate-500" />
            )}
            <span>Copiar para Excel</span>
          </button>

          <button
            type="button"
            onClick={() => openExportModal('excel')}
            disabled={filteredMovements.length === 0}
            className="inline-flex h-10 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-45 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Exportar Excel (.xlsx)</span>
          </button>
        </div>
      </section>

      {copyStatus !== 'idle' ? (
        <div
          role="status"
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            copyStatus === 'copied'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {copyMessage}
        </div>
      ) : null}

      {/* Modal de Selección de Alcance para Copiar / Exportar Excel */}
      {exportModalAction ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setExportModalAction(null);
              setExportError('');
            }
          }}
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-200">
              <div>
                <h2 id="export-modal-title" className="text-sm sm:text-base font-bold text-slate-900">
                  {exportModalAction === 'excel'
                    ? 'Exportar a Excel (.xlsx)'
                    : 'Copiar datos para Excel'}
                </h2>
                <p className="text-xs text-slate-500">
                  Elige si deseas incluir todos los registros o un rango de fechas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExportModalAction(null);
                  setExportError('');
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmExportAction} className="p-4 sm:p-5 space-y-4">
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="export-scope"
                      checked={exportScope === 'all'}
                      onChange={() => {
                        setExportScope('all');
                        setExportError('');
                      }}
                      className="h-4 w-4 text-teal-700 focus:ring-teal-700"
                    />
                    <span className="text-xs font-semibold text-slate-900">
                      Todos los registros
                    </span>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {filteredMovements.length} reg.
                  </span>
                </label>

                <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="export-scope"
                      checked={exportScope === 'range'}
                      onChange={() => {
                        setExportScope('range');
                        setExportError('');
                      }}
                      className="h-4 w-4 text-teal-700 focus:ring-teal-700"
                    />
                    <span className="text-xs font-semibold text-slate-900">
                      Desde un rango de fecha seleccionada
                    </span>
                  </div>
                </label>
              </div>

              {exportScope === 'range' ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="export-from"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Desde (DD/MM/AAAA)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="export-from"
                          type="text"
                          inputMode="numeric"
                          placeholder="DD/MM/AAAA"
                          maxLength={10}
                          value={exportFromDate}
                          onChange={(e) => {
                            let v = e.target.value.replace(/[^\d/]/g, '');
                            if (v.length === 2 && exportFromDate.length === 1) v += '/';
                            if (v.length === 5 && exportFromDate.length === 4) v += '/';
                            setExportFromDate(v.slice(0, 10));
                            setExportError('');
                          }}
                          className="h-10 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        />
                        <input
                          ref={exportFromDateRef}
                          type="date"
                          tabIndex={-1}
                          aria-hidden="true"
                          value={parseFormattedDateToIso(exportFromDate) ?? getTodayDates().iso}
                          onChange={(e) => {
                            if (e.target.value) {
                              setExportFromDate(isoToFormattedDate(e.target.value));
                              setExportError('');
                            }
                          }}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          onClick={() => exportFromDateRef.current?.showPicker?.()}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                          aria-label="Seleccionar fecha desde"
                        >
                          <Calendar className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="export-to"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Hasta (DD/MM/AAAA)
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id="export-to"
                          type="text"
                          inputMode="numeric"
                          placeholder="DD/MM/AAAA"
                          maxLength={10}
                          value={exportToDate}
                          onChange={(e) => {
                            let v = e.target.value.replace(/[^\d/]/g, '');
                            if (v.length === 2 && exportToDate.length === 1) v += '/';
                            if (v.length === 5 && exportToDate.length === 4) v += '/';
                            setExportToDate(v.slice(0, 10));
                            setExportError('');
                          }}
                          className="h-10 flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        />
                        <input
                          ref={exportToDateRef}
                          type="date"
                          tabIndex={-1}
                          aria-hidden="true"
                          value={parseFormattedDateToIso(exportToDate) ?? getTodayDates().iso}
                          onChange={(e) => {
                            if (e.target.value) {
                              setExportToDate(isoToFormattedDate(e.target.value));
                              setExportError('');
                            }
                          }}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          onClick={() => exportToDateRef.current?.showPicker?.()}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                          aria-label="Seleccionar fecha hasta"
                        >
                          <Calendar className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 tabular-nums">
                    {exportPreviewResult.valid ? (
                      <>
                        Registros encontrados en el rango:{' '}
                        <strong className="font-semibold text-slate-900">
                          {exportPreviewResult.rows.length}
                        </strong>
                      </>
                    ) : (
                      <span className="text-amber-700">{exportPreviewResult.error}</span>
                    )}
                  </p>
                </div>
              ) : null}

              {exportError ? (
                <p role="alert" className="text-xs font-medium text-red-600">
                  {exportError}
                </p>
              ) : null}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setExportModalAction(null);
                    setExportError('');
                  }}
                  className="inline-flex h-11 sm:h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!exportPreviewResult.valid || exportPreviewResult.rows.length === 0}
                  className={`inline-flex h-11 sm:h-10 items-center justify-center gap-2 rounded-lg px-5 text-xs font-semibold text-white disabled:opacity-45 ${
                    exportModalAction === 'excel'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-teal-700 hover:bg-teal-800'
                  }`}
                >
                  {exportModalAction === 'excel' ? (
                    <>
                      <FileSpreadsheet className="h-4 w-4" />
                      <span>Descargar Excel</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar ({exportPreviewResult.rows.length})</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Adaptable a Dispositivos Móviles */}
      {isFormOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fuel-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsFormOpen(false);
              setEditingId(null);
            }
          }}
        >
          <div className="w-full sm:max-w-2xl bg-white rounded-t-2xl sm:rounded-xl border border-slate-200 flex flex-col max-h-[92dvh] sm:max-h-[88vh] overflow-hidden">
            {/* Header fijo del Modal */}
            <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 sm:py-4 border-b border-slate-200 shrink-0">
              <div>
                <h2 id="fuel-modal-title" className="text-sm sm:text-base font-bold text-slate-900">
                  {editingId ? 'Editar Registro de Combustible' : 'Registrar Combustible'}
                </h2>
                <p className="text-xs text-slate-500">
                  Completa los campos en orden para guardar el movimiento.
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

            {/* Cuerpo scrollable del Modal */}
            <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
                {sortedOperators.length === 0 || sortedVehicles.length === 0 ? (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span>
                      {sortedOperators.length === 0 && sortedVehicles.length === 0
                        ? 'Aún no hay operadores ni vehículos registrados.'
                        : sortedOperators.length === 0
                        ? 'Aún no hay operadores registrados en Operadores.'
                        : 'Aún no hay vehículos registrados en Vehículos.'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {sortedOperators.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsFormOpen(false);
                            onNavigate('operadores');
                          }}
                          className="rounded-md bg-amber-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                        >
                          Ir a Operadores
                        </button>
                      ) : null}
                      {sortedVehicles.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsFormOpen(false);
                            onNavigate('vehiculos');
                          }}
                          className="rounded-md bg-amber-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                        >
                          Ir a Vehículos
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* Campos estrictamente en el orden solicitado */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* 1. Tipo de combustible */}
                  <div>
                    <label
                      htmlFor="fuel-type"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Tipo de combustible *
                    </label>
                    <select
                      id="fuel-type"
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

                  {/* 2. Fecha (día/mes/año) */}
                  <div>
                    <label
                      htmlFor="fuel-date"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Fecha (día/mes/año) *
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="fuel-date"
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
                        className="h-11 sm:h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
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

                  {/* 3. Nombre del conductor */}
                  <div>
                    <label
                      htmlFor="fuel-operator"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Nombre del conductor *
                    </label>
                    <select
                      id="fuel-operator"
                      value={form.operatorName}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, operatorName: e.target.value }))
                      }
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    >
                      <option value="">Seleccionar conductor…</option>
                      {operatorMissing ? (
                        <option value={form.operatorName}>{form.operatorName}</option>
                      ) : null}
                      {sortedOperators.map((op) => (
                        <option key={op.id} value={op.name}>
                          {op.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 4. Vehículo */}
                  <div>
                    <label
                      htmlFor="fuel-vehicle"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Vehículo *
                    </label>
                    <select
                      id="fuel-vehicle"
                      value={form.vehicleName}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, vehicleName: e.target.value }))
                      }
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    >
                      <option value="">Seleccionar vehículo…</option>
                      {vehicleMissing ? (
                        <option value={form.vehicleName}>{form.vehicleName}</option>
                      ) : null}
                      {sortedVehicles.map((veh) => (
                        <option key={veh.id} value={veh.name}>
                          {veh.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 5. Labor a realizar */}
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="fuel-task"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Labor a realizar *
                    </label>
                    <input
                      id="fuel-task"
                      type="text"
                      required
                      maxLength={300}
                      placeholder="Ej. Fumigación lote 4 / Recarga cisterna"
                      value={form.workTask}
                      onChange={(e) => setForm((prev) => ({ ...prev, workTask: e.target.value }))}
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>

                  {/* 6. Fundo */}
                  <div>
                    <label
                      htmlFor="fuel-farm"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Fundo
                    </label>
                    <select
                      id="fuel-farm"
                      value={form.farmName}
                      onChange={(e) => setForm((prev) => ({ ...prev, farmName: e.target.value }))}
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    >
                      <option value="">— Seleccionar fundo (opcional) —</option>
                      {farmMissing ? <option value={form.farmName}>{form.farmName}</option> : null}
                      {sortedFarms.map((farm) => (
                        <option key={farm.id} value={farm.name}>
                          {farm.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* 7. Ingreso (opcional) */}
                  <div>
                    <label
                      htmlFor="fuel-entry-note"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Ingreso (opcional)
                    </label>
                    <input
                      id="fuel-entry-note"
                      type="text"
                      maxLength={200}
                      placeholder="Ej. Guía 001-452 / Vale interno"
                      value={form.entryNote}
                      onChange={(e) => setForm((prev) => ({ ...prev, entryNote: e.target.value }))}
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>

                  {/* 8. Cantidad por confirmar (opcional) */}
                  <div>
                    <label
                      htmlFor="fuel-pending"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Cantidad por confirmar (opcional)
                    </label>
                    <input
                      id="fuel-pending"
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00 gal"
                      value={form.pendingQuantity}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, pendingQuantity: e.target.value }))
                      }
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>

                  {/* 9. Cantidad de combustible */}
                  <div>
                    <label
                      htmlFor="fuel-gallons"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Cantidad de combustible (galones) *
                    </label>
                    <input
                      id="fuel-gallons"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="Ej. 25.50"
                      value={form.gallons}
                      onChange={(e) => setForm((prev) => ({ ...prev, gallons: e.target.value }))}
                      className="h-11 sm:h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                  </div>
                </div>

                {/* Alertas en tiempo real de límites */}
                {activeLimitWarnings.length > 0 ? (
                  <div className="space-y-2">
                    {activeLimitWarnings.map(({ limit, projected, projectedPct, status }) => (
                      <div
                        key={limit.id}
                        className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${
                          status === 'excedido'
                            ? 'border-red-200 bg-red-50 text-red-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">
                            {status === 'excedido' ? 'Límite excedido' : 'Límite preventivo'}:
                          </span>{' '}
                          {limit.targetType === 'vehiculo' ? 'Vehículo' : 'Operador'}{' '}
                          <strong>{limit.targetName}</strong> ({limit.period}) alcanzará{' '}
                          <strong className="font-mono tabular-nums">
                            {formatGallons(projected)} / {formatGallons(limit.maxGallons)} gal
                          </strong>{' '}
                          ({projectedPct.toFixed(1)}%).
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}

                {formError ? (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {formError}
                  </p>
                ) : null}
              </div>

              {/* Footer fijo del Modal */}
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
                  {isSaving ? 'Guardando…' : editingId ? 'Actualizar Registro' : 'Guardar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Buscador, Filtros, Tabla de Registros y Paginación */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {/* Filtro Combustible */}
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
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
              placeholder="Buscar conductor, vehículo, fundo, labor, fecha…"
              aria-label="Buscar registros de combustible"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="h-11 rounded bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : paginatedMovements.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              {searchTerm || fuelFilter !== 'todos'
                ? 'No se encontraron registros con los filtros aplicados'
                : 'Aún no hay registros de combustible'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {canCreate
                ? 'Haz clic en "Registrar" para agregar el primer registro.'
                : 'Los registros aparecerán aquí en tiempo real.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Tipo de combustible</th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Fecha</th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Nombre del conductor</th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Vehículo</th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Labor a realizar</th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Fundo</th>
                  <th className="px-3.5 py-3 font-semibold whitespace-nowrap">Ingreso</th>
                  <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">
                    Cantidad por confirmar
                  </th>
                  <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">
                    Cantidad de combustible
                  </th>
                  {canEdit || canDelete ? (
                    <th className="px-3.5 py-3 font-semibold text-right whitespace-nowrap">
                      Acciones
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedMovements.map((mov) => {
                  const isDeleting = confirmDeleteId === mov.id;
                  return (
                    <tr key={mov.id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-3 text-slate-800 whitespace-nowrap">
                        {fuelTypeLabel(mov.fuelType)}
                      </td>
                      <td className="px-3.5 py-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {mov.dateFormatted}
                      </td>
                      <td className="px-3.5 py-3 text-slate-800 whitespace-nowrap">
                        {mov.operatorName || '—'}
                      </td>
                      <td className="px-3.5 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {mov.vehicleName || '—'}
                      </td>
                      <td
                        className="px-3.5 py-3 text-slate-700 max-w-[200px] truncate"
                        title={mov.workTask}
                      >
                        {mov.workTask}
                      </td>
                      <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                        {mov.farmName || '—'}
                      </td>
                      <td className="px-3.5 py-3 text-slate-600 whitespace-nowrap">
                        {mov.entryNote || '—'}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {typeof mov.pendingQuantity === 'number' && mov.pendingQuantity > 0
                          ? `${formatGallons(mov.pendingQuantity)} gal`
                          : '—'}
                      </td>
                      <td className="px-3.5 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatGallons(mov.gallons)} gal
                      </td>
                      {canEdit || canDelete ? (
                        <td className="px-3.5 py-3 text-right whitespace-nowrap">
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
                                  aria-label="Editar registro"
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
                                  aria-label="Eliminar registro"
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
          totalItems={filteredMovements.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
