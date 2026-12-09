import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Clock,
  Droplets,
  Fuel,
  Gauge,
  MapPin,
  Truck,
  UserCheck,
} from 'lucide-react';
import {
  computeLimitConsumption,
  formatCurrency,
  formatGallons,
  fuelTypeLabel,
  movementTypeLabel,
} from '../lib/formatters';
import type {
  ActiveTab,
  FarmRecord,
  FuelLimitRecord,
  FuelMovementRecord,
  OperatorRecord,
  VehicleRecord,
} from '../types/fuel';

interface DashboardViewProps {
  movements: FuelMovementRecord[];
  vehicles: VehicleRecord[];
  operators: OperatorRecord[];
  farms: FarmRecord[];
  limits: FuelLimitRecord[];
  isLoading: boolean;
  onNavigate: (tab: ActiveTab) => void;
}

export function DashboardView({
  movements,
  vehicles,
  operators,
  farms,
  limits,
  isLoading,
  onNavigate,
}: DashboardViewProps) {
  const summary = useMemo(() => {
    let entradasPetroleo = 0;
    let salidasPetroleo = 0;
    let entradasGasolina = 0;
    let salidasGasolina = 0;
    let totalCost = 0;
    let totalPending = 0;
    let totalEntradasCount = 0;
    let totalSalidasCount = 0;

    const vehicleMap = new Map<string, { gallons: number; cost: number; count: number }>();
    const operatorMap = new Map<string, { gallons: number; cost: number; count: number }>();
    const farmMap = new Map<string, { gallons: number; count: number }>();

    for (const mov of movements) {
      const gal = Number(mov.gallons || 0);
      const cost = Number(mov.totalCost || 0);
      const pending = Number(mov.pendingQuantity || 0);

      totalPending += pending;

      if (mov.movementType === 'entrada') {
        totalEntradasCount += 1;
        if (mov.fuelType === 'gasolina') {
          entradasGasolina += gal;
        } else {
          entradasPetroleo += gal;
        }
      } else {
        totalSalidasCount += 1;
        totalCost += cost;
        if (mov.fuelType === 'gasolina') {
          salidasGasolina += gal;
        } else {
          salidasPetroleo += gal;
        }

        if (mov.vehicleName) {
          const prev = vehicleMap.get(mov.vehicleName) ?? { gallons: 0, cost: 0, count: 0 };
          vehicleMap.set(mov.vehicleName, {
            gallons: prev.gallons + gal,
            cost: prev.cost + cost,
            count: prev.count + 1,
          });
        }

        if (mov.operatorName) {
          const prev = operatorMap.get(mov.operatorName) ?? { gallons: 0, cost: 0, count: 0 };
          operatorMap.set(mov.operatorName, {
            gallons: prev.gallons + gal,
            cost: prev.cost + cost,
            count: prev.count + 1,
          });
        }

        const farmKey = mov.farmName?.trim() || 'Sin fundo asignado';
        const prevFarm = farmMap.get(farmKey) ?? { gallons: 0, count: 0 };
        farmMap.set(farmKey, {
          gallons: prevFarm.gallons + gal,
          count: prevFarm.count + 1,
        });
      }
    }

    const totalEntradas = entradasPetroleo + entradasGasolina;
    const totalSalidas = salidasPetroleo + salidasGasolina;
    const stockPetroleo = entradasPetroleo - salidasPetroleo;
    const stockGasolina = entradasGasolina - salidasGasolina;
    const stockTotal = totalEntradas - totalSalidas;

    const vehicleRanking = Array.from(vehicleMap.entries())
      .map(([name, stats]) => ({
        name,
        ...stats,
        share: totalSalidas > 0 ? (stats.gallons / totalSalidas) * 100 : 0,
      }))
      .sort((a, b) => b.gallons - a.gallons);

    const operatorRanking = Array.from(operatorMap.entries())
      .map(([name, stats]) => ({
        name,
        ...stats,
        share: totalSalidas > 0 ? (stats.gallons / totalSalidas) * 100 : 0,
      }))
      .sort((a, b) => b.gallons - a.gallons);

    const farmRanking = Array.from(farmMap.entries())
      .map(([name, stats]) => ({
        name,
        ...stats,
        share: totalSalidas > 0 ? (stats.gallons / totalSalidas) * 100 : 0,
      }))
      .sort((a, b) => b.gallons - a.gallons);

    const activeLimits = limits
      .filter((l) => l.active)
      .map((limit) => ({
        limit,
        ...computeLimitConsumption(limit, movements),
      }))
      .sort((a, b) => b.percentage - a.percentage);

    const alertLimitsCount = activeLimits.filter((l) => l.status !== 'normal').length;

    const recentMovements = [...movements]
      .sort((a, b) => {
        if (a.dateIso !== b.dateIso) return b.dateIso.localeCompare(a.dateIso);
        return b.createdAt - a.createdAt;
      })
      .slice(0, 6);

    return {
      entradasPetroleo,
      salidasPetroleo,
      entradasGasolina,
      salidasGasolina,
      stockPetroleo,
      stockGasolina,
      stockTotal,
      totalEntradas,
      totalSalidas,
      totalCost,
      totalPending,
      totalEntradasCount,
      totalSalidasCount,
      vehicleRanking,
      operatorRanking,
      farmRanking,
      activeLimits,
      alertLimitsCount,
      recentMovements,
    };
  }, [movements, limits]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="h-32 rounded-xl border border-slate-200 bg-white p-5 animate-pulse">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-32 rounded bg-slate-200" />
              <div className="mt-3 h-3 w-40 rounded bg-slate-100" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
          <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section aria-label="Indicadores principales" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Stock Actual Total</span>
            <Droplets className="h-4 w-4 text-teal-700" />
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
              summary.stockTotal < 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatGallons(summary.stockTotal)} <span className="text-sm font-normal text-slate-500">gal</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Petróleo {formatGallons(summary.stockPetroleo)} gal · Gasolina {formatGallons(summary.stockGasolina)} gal
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Gasto / Consumo (Salidas)</span>
            <ArrowUpRight className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatGallons(summary.totalSalidas)} <span className="text-sm font-normal text-slate-500">gal</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {summary.totalSalidasCount} despachos
            {summary.totalCost > 0 ? ` · ${formatCurrency(summary.totalCost)}` : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Ingresos / Entradas</span>
            <ArrowDownRight className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatGallons(summary.totalEntradas)} <span className="text-sm font-normal text-slate-500">gal</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {summary.totalEntradasCount} abastecimientos registrados
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Por Confirmar y Límites</span>
            {summary.alertLimitsCount > 0 ? (
              <AlertTriangle className="h-4 w-4 text-red-600" />
            ) : (
              <Clock className="h-4 w-4 text-slate-500" />
            )}
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatGallons(summary.totalPending)} <span className="text-sm font-normal text-slate-500">gal</span>
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {summary.alertLimitsCount > 0 ? (
              <span className="font-semibold text-red-600">
                {summary.alertLimitsCount} límite(s) en alerta o excedido
              </span>
            ) : (
              <span>{summary.activeLimits.length} límite(s) activos sin alertas</span>
            )}
          </p>
        </div>
      </section>

      {/* Catalog Quick Counts + Quick Action */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('vehiculos')}
            className="inline-flex items-center gap-1.5 hover:text-teal-700 transition-colors"
          >
            <Truck className="h-4 w-4 text-slate-400" />
            <strong className="font-mono text-sm text-slate-900 tabular-nums">{vehicles.length}</strong>
            <span>Vehículos</span>
          </button>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <button
            type="button"
            onClick={() => onNavigate('operadores')}
            className="inline-flex items-center gap-1.5 hover:text-teal-700 transition-colors"
          >
            <UserCheck className="h-4 w-4 text-slate-400" />
            <strong className="font-mono text-sm text-slate-900 tabular-nums">{operators.length}</strong>
            <span>Operadores</span>
          </button>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <button
            type="button"
            onClick={() => onNavigate('fundos')}
            className="inline-flex items-center gap-1.5 hover:text-teal-700 transition-colors"
          >
            <MapPin className="h-4 w-4 text-slate-400" />
            <strong className="font-mono text-sm text-slate-900 tabular-nums">{farms.length}</strong>
            <span>Fundos</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('combustible')}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Fuel className="h-4 w-4" />
          <span>Ir a Registro de Combustible</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Stock por Tipo + Estado de Límites */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Balance de Stock por Combustible</h2>
              <p className="text-xs text-slate-500">Ingresos acumulados menos consumos registrados</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('stock')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Aumentar stock
            </button>
          </div>

          <div className="mt-4 space-y-5">
            {[
              {
                label: 'Petróleo',
                entradas: summary.entradasPetroleo,
                salidas: summary.salidasPetroleo,
                stock: summary.stockPetroleo,
                barColor: 'bg-slate-800',
              },
              {
                label: 'Gasolina',
                entradas: summary.entradasGasolina,
                salidas: summary.salidasGasolina,
                stock: summary.stockGasolina,
                barColor: 'bg-teal-700',
              },
            ].map((item) => {
              const ratio =
                item.entradas > 0
                  ? Math.max(0, Math.min(100, (item.stock / item.entradas) * 100))
                  : 0;
              return (
                <div key={item.label} className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{item.label}</span>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        item.stock < 0 ? 'text-red-600' : 'text-slate-900'
                      }`}
                    >
                      {formatGallons(item.stock)} gal disponibles
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        item.stock < 0 ? 'bg-red-600' : item.barColor
                      }`}
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                    <span>Entradas: {formatGallons(item.entradas)} gal</span>
                    <span>Salidas: {formatGallons(item.salidas)} gal</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Monitoreo de Límites */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Control de Límites Activos</h2>
              <p className="text-xs text-slate-500">Consumo actual frente al tope asignado</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('limites')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Gestionar
            </button>
          </div>

          {summary.activeLimits.length === 0 ? (
            <div className="py-10 text-center">
              <Gauge className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No hay límites configurados aún
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Define topes diarios, semanales o mensuales para vehículos u operadores.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {summary.activeLimits.slice(0, 5).map(({ limit, consumed, percentage, status }) => (
                <div key={limit.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-slate-900">{limit.targetName}</span>
                      <span className="text-slate-400"> · </span>
                      <span className="text-slate-500 capitalize">
                        {limit.targetType === 'vehiculo' ? 'Vehículo' : 'Operador'} · {limit.period}
                      </span>
                    </div>
                    <span
                      className={`font-semibold whitespace-nowrap shrink-0 ${
                        status === 'excedido'
                          ? 'text-red-600'
                          : status === 'alerta'
                          ? 'text-amber-600'
                          : 'text-emerald-700'
                      }`}
                    >
                      {status === 'excedido'
                        ? 'Excedido'
                        : status === 'alerta'
                        ? 'Alerta (>=80%)'
                        : 'Normal'}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        status === 'excedido'
                          ? 'bg-red-600'
                          : status === 'alerta'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.min(100, percentage)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 tabular-nums">
                    <span>
                      {formatGallons(consumed)} / {formatGallons(limit.maxGallons)} gal
                    </span>
                    <span>{percentage.toFixed(1)}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Rankings: Vehículos + Operadores / Fundos */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Ranking de Vehículos */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Ranking de Vehículos</h2>
              <p className="text-xs text-slate-500">Mayor consumo en galones</p>
            </div>
            <Truck className="h-4 w-4 text-slate-400" />
          </div>

          {summary.vehicleRanking.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Aún no hay salidas registradas por vehículo.
            </p>
          ) : (
            <ol className="mt-4 space-y-3.5">
              {summary.vehicleRanking.slice(0, 6).map((row, idx) => (
                <li key={row.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-900">
                      <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                      {row.name}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatGallons(row.gallons)} gal
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-800"
                      style={{ width: `${Math.min(100, row.share)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>{row.count} despacho(s)</span>
                    <span>{row.share.toFixed(1)}%</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Ranking de Operadores */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Ranking de Operadores</h2>
              <p className="text-xs text-slate-500">Consumo por conductor</p>
            </div>
            <UserCheck className="h-4 w-4 text-slate-400" />
          </div>

          {summary.operatorRanking.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Aún no hay salidas registradas por operador.
            </p>
          ) : (
            <ol className="mt-4 space-y-3.5">
              {summary.operatorRanking.slice(0, 6).map((row, idx) => (
                <li key={row.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-900">
                      <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                      {row.name}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatGallons(row.gallons)} gal
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-700"
                      style={{ width: `${Math.min(100, row.share)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>{row.count} despacho(s)</span>
                    <span>{row.share.toFixed(1)}%</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Consumo por Fundo */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Consumo por Fundo</h2>
              <p className="text-xs text-slate-500">Distribución operativa</p>
            </div>
            <MapPin className="h-4 w-4 text-slate-400" />
          </div>

          {summary.farmRanking.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Sin consumos asignados a fundos todavía.
            </p>
          ) : (
            <ol className="mt-4 space-y-3.5">
              {summary.farmRanking.slice(0, 6).map((row, idx) => (
                <li key={row.name} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-slate-900">
                      <span className="font-mono text-slate-400 mr-1.5">{idx + 1}.</span>
                      {row.name}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatGallons(row.gallons)} gal
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-600"
                      style={{ width: `${Math.min(100, row.share)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                    <span>{row.count} despacho(s)</span>
                    <span>{row.share.toFixed(1)}%</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Últimos Movimientos */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Últimos Movimientos de Combustible</h2>
            <p className="text-xs text-slate-500">Actividad reciente sincronizada con Firebase Firestore</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('combustible')}
            className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
          >
            Ver todos
          </button>
        </div>

        {summary.recentMovements.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-700">No existen movimientos registrados</p>
            <p className="mt-1 text-xs text-slate-500">
              Registra ingresos en el módulo Stock o consumos en Combustible para visualizar las estadísticas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Fecha</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Movimiento</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Combustible</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Vehículo</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Conductor</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Labor</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Galones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.recentMovements.map((mov) => (
                  <tr key={mov.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      {mov.dateFormatted}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          mov.movementType === 'entrada' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {movementTypeLabel(mov.movementType)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {fuelTypeLabel(mov.fuelType)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {mov.vehicleName || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {mov.operatorName || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                      {mov.workTask || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                      {mov.movementType === 'entrada' ? '+' : '-'}
                      {formatGallons(mov.gallons)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
