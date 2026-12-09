import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { computeLimitConsumption, formatGallons, fuelTypeLabel } from '../lib/formatters';
import type {
  FuelLimitRecord,
  FuelMovementRecord,
  LimitFuelType,
  LimitPeriod,
  LimitTargetType,
  OperatorRecord,
  VehicleRecord,
} from '../types/fuel';
import { Pagination } from './Pagination';

interface LimitsModuleProps {
  limits: FuelLimitRecord[];
  movements: FuelMovementRecord[];
  vehicles: VehicleRecord[];
  operators: OperatorRecord[];
  canManage: boolean;
  isLoading: boolean;
  onCreateLimit: (payload: Omit<FuelLimitRecord, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateLimit: (
    id: string,
    payload: Partial<Omit<FuelLimitRecord, 'id' | 'createdAt'>>
  ) => Promise<void>;
  onDeleteLimit: (id: string) => Promise<void>;
}

export function LimitsModule({
  limits,
  movements,
  vehicles,
  operators,
  canManage,
  isLoading,
  onCreateLimit,
  onUpdateLimit,
  onDeleteLimit,
}: LimitsModuleProps) {
  const sortedVehicles = useMemo(
    () => [...vehicles].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [vehicles]
  );
  const sortedOperators = useMemo(
    () => [...operators].sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [operators]
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [targetType, setTargetType] = useState<LimitTargetType>('vehiculo');
  const [targetName, setTargetName] = useState('');
  const [fuelType, setFuelType] = useState<LimitFuelType>('todos');
  const [period, setPeriod] = useState<LimitPeriod>('mensual');
  const [maxGallons, setMaxGallons] = useState('');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const targetOptions = targetType === 'vehiculo' ? sortedVehicles : sortedOperators;

  const openCreate = () => {
    setEditingId(null);
    setTargetType('vehiculo');
    setTargetName(sortedVehicles[0]?.name ?? '');
    setFuelType('todos');
    setPeriod('mensual');
    setMaxGallons('');
    setActive(true);
    setFormError('');
    setIsFormOpen(true);
  };

  const openEdit = (lim: FuelLimitRecord) => {
    setEditingId(lim.id);
    setTargetType(lim.targetType);
    setTargetName(lim.targetName);
    setFuelType(lim.fuelType);
    setPeriod(lim.period);
    setMaxGallons(String(lim.maxGallons));
    setActive(lim.active);
    setFormError('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!targetName.trim()) {
      setFormError(
        `Selecciona un ${targetType === 'vehiculo' ? 'vehículo' : 'operador'} para asignar el límite.`
      );
      return;
    }

    const gallonsNum = Number(maxGallons);
    if (!Number.isFinite(gallonsNum) || gallonsNum <= 0) {
      setFormError('El límite máximo en galones debe ser mayor a cero.');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        targetType,
        targetName: targetName.trim(),
        fuelType,
        period,
        maxGallons: gallonsNum,
        active,
      };

      if (editingId) {
        await onUpdateLimit(editingId, payload);
      } else {
        await onCreateLimit(payload);
      }
      setIsFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el límite.');
    } finally {
      setIsSaving(false);
    }
  };

  const enrichedLimits = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return limits
      .map((limit) => ({
        limit,
        ...computeLimitConsumption(limit, movements),
      }))
      .filter(({ limit }) => {
        if (!query) return true;
        return (
          limit.targetName.toLowerCase().includes(query) ||
          limit.targetType.toLowerCase().includes(query) ||
          limit.period.toLowerCase().includes(query) ||
          limit.fuelType.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => b.percentage - a.percentage);
  }, [limits, movements, searchTerm]);

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(enrichedLimits.length / pageSize)));
  const paginatedLimits = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return enrichedLimits.slice(start, start + pageSize);
  }, [enrichedLimits, safePage, pageSize]);

  return (
    <div className="space-y-5">
      {canManage ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Reglas de Límite de Consumo</h2>
            <p className="text-xs text-slate-500">
              Define topes en galones para vehículos u operadores y recibe alertas automáticas.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Nuevo Límite</span>
          </button>
        </section>
      ) : null}

      {isFormOpen && canManage ? (
        <section className="rounded-xl border border-slate-300 bg-white p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              {editingId ? 'Editar Límite de Combustible' : 'Configurar Límite de Combustible'}
            </h3>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="Cerrar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Aplicar límite a
                </label>
                <select
                  value={targetType}
                  onChange={(e) => {
                    const nextType = e.target.value as LimitTargetType;
                    setTargetType(nextType);
                    const list = nextType === 'vehiculo' ? sortedVehicles : sortedOperators;
                    setTargetName(list[0]?.name ?? '');
                  }}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  <option value="vehiculo">Vehículo</option>
                  <option value="operador">Operador</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {targetType === 'vehiculo' ? 'Vehículo *' : 'Operador *'}
                </label>
                <select
                  value={targetName}
                  onChange={(e) => setTargetName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  <option value="">Seleccionar…</option>
                  {targetName &&
                  !targetOptions.some((t) => t.name.toLowerCase() === targetName.toLowerCase()) ? (
                    <option value={targetName}>{targetName}</option>
                  ) : null}
                  {targetOptions.map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Combustible
                </label>
                <select
                  value={fuelType}
                  onChange={(e) => setFuelType(e.target.value as LimitFuelType)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  <option value="todos">Todos</option>
                  <option value="petroleo">Petróleo</option>
                  <option value="gasolina">Gasolina</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Período
                </label>
                <select
                  value={period}
                  onChange={(e) => setPeriod(e.target.value as LimitPeriod)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  <option value="diario">Diario</option>
                  <option value="semanal">Semanal</option>
                  <option value="mensual">Mensual</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Límite máximo (galones) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="Ej. 150"
                  value={maxGallons}
                  onChange={(e) => setMaxGallons(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Límite activo</span>
            </label>

            {formError ? (
              <p role="alert" className="text-xs font-medium text-red-600">
                {formError}
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="inline-flex h-10 items-center rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex h-10 items-center rounded-lg bg-teal-700 px-5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {isSaving ? 'Guardando…' : editingId ? 'Actualizar Límite' : 'Guardar Límite'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Listado */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Límites Configurados</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {enrichedLimits.length} regla(s) registrada(s)
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Buscar vehículo, operador o período…"
              aria-label="Buscar límites"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="h-11 rounded bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : paginatedLimits.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">No hay límites registrados</p>
            <p className="mt-1 text-xs text-slate-500">
              {canManage
                ? 'Crea un nuevo límite para controlar el gasto por vehículo u operador.'
                : 'Aún no se han configurado límites de combustible.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Tipo</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Vehículo / Operador</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Combustible</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Período</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Consumo vs Límite</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Estado</th>
                  {canManage ? (
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                      Acciones
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedLimits.map(({ limit, consumed, percentage, status }) => {
                  const isDeleting = confirmDeleteId === limit.id;
                  return (
                    <tr key={limit.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {limit.targetType === 'vehiculo' ? 'Vehículo' : 'Operador'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                        {limit.targetName}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {limit.fuelType === 'todos' ? 'Todos' : fuelTypeLabel(limit.fuelType)}
                      </td>
                      <td className="px-4 py-3 capitalize text-slate-700 whitespace-nowrap">
                        {limit.period}
                      </td>
                      <td className="px-4 py-3 min-w-[200px]">
                        <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums mb-1">
                          <span>
                            {formatGallons(consumed)} / {formatGallons(limit.maxGallons)} gal
                          </span>
                          <span className="font-mono font-semibold">{percentage.toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              !limit.active
                                ? 'bg-slate-300'
                                : status === 'excedido'
                                ? 'bg-red-600'
                                : status === 'alerta'
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.min(100, percentage)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {!limit.active ? (
                          <span className="text-slate-400 font-medium">Inactivo</span>
                        ) : status === 'excedido' ? (
                          <span className="font-semibold text-red-600">Excedido</span>
                        ) : status === 'alerta' ? (
                          <span className="font-semibold text-amber-600">Alerta (&ge;80%)</span>
                        ) : (
                          <span className="font-semibold text-emerald-700">Normal</span>
                        )}
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isDeleting ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteLimit(limit.id);
                                  setConfirmDeleteId(null);
                                }}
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
                              <button
                                type="button"
                                onClick={() => openEdit(limit)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                aria-label="Editar límite"
                                title="Editar"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(limit.id)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-red-600 hover:bg-red-50"
                                aria-label="Eliminar límite"
                                title="Eliminar"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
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
          totalItems={enrichedLimits.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
