import React, { useMemo, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatGallons } from '../lib/formatters';
import type { FuelMovementRecord } from '../types/fuel';
import { Pagination } from './Pagination';

export interface CatalogItem {
  id: string;
  name: string;
  createdAt: number;
}

interface CatalogModuleProps {
  title: string;
  singularLabel: string;
  placeholder: string;
  entityType: 'vehiculo' | 'operador' | 'fundo';
  items: CatalogItem[];
  movements: FuelMovementRecord[];
  canManage: boolean;
  canDelete: boolean;
  isLoading: boolean;
  onCreate: (name: string) => Promise<void>;
  onUpdate: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function CatalogModule({
  title,
  singularLabel,
  placeholder,
  entityType,
  items,
  movements,
  canManage,
  canDelete,
  isLoading,
  onCreate,
  onUpdate,
  onDelete,
}: CatalogModuleProps) {
  const [newName, setNewName] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const usageByName = useMemo(() => {
    const map = new Map<string, { count: number; gallons: number }>();
    for (const mov of movements) {
      if (mov.movementType !== 'salida') continue;
      const rawName =
        entityType === 'vehiculo'
          ? mov.vehicleName
          : entityType === 'operador'
          ? mov.operatorName
          : mov.farmName || '';
      const key = rawName.trim().toLowerCase();
      if (!key) continue;
      const prev = map.get(key) ?? { count: 0, gallons: 0 };
      map.set(key, {
        count: prev.count + 1,
        gallons: prev.gallons + Number(mov.gallons || 0),
      });
    }
    return map;
  }, [movements, entityType]);

  const filteredItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...items]
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .filter((item) => !query || item.name.toLowerCase().includes(query));
  }, [items, searchTerm]);

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filteredItems.length / pageSize)));
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setErrorMsg(`Ingresa el nombre del ${singularLabel.toLowerCase()}.`);
      return;
    }

    const exists = items.some((i) => i.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setErrorMsg(`Ya existe un ${singularLabel.toLowerCase()} con ese nombre.`);
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      await onCreate(trimmed);
      setNewName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) {
      setErrorMsg(`El nombre del ${singularLabel.toLowerCase()} no puede estar vacío.`);
      return;
    }
    const exists = items.some(
      (i) => i.id !== id && i.name.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      setErrorMsg(`Ya existe otro ${singularLabel.toLowerCase()} con ese nombre.`);
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      await onUpdate(id, trimmed);
      setEditingId(null);
      setEditingName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo actualizar.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setIsSaving(true);
    setErrorMsg('');
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo eliminar.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Formulario de registro (solo nombre) */}
      {canManage ? (
        <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <form onSubmit={handleCreate} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor={`new-${entityType}`}
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nombre de {singularLabel.toLowerCase()}
              </label>
              <input
                id={`new-${entityType}`}
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setErrorMsg('');
                }}
                placeholder={placeholder}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
              />
            </div>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Registrar {singularLabel}</span>
            </button>
          </form>
          {errorMsg ? (
            <p role="alert" className="mt-2.5 text-xs font-medium text-red-600">
              {errorMsg}
            </p>
          ) : null}
        </section>
      ) : null}

      {/* Tabla + Buscador + Paginación */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Listado de {title}</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {filteredItems.length} registro(s) encontrado(s)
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
              placeholder={`Buscar ${singularLabel.toLowerCase()}…`}
              aria-label={`Buscar ${singularLabel.toLowerCase()}`}
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-10 rounded bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : paginatedItems.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-700">
              {searchTerm
                ? `No se encontraron resultados para "${searchTerm}"`
                : `No hay ${title.toLowerCase()} registrados todavía`}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {canManage
                ? `Usa el campo superior para registrar el primer ${singularLabel.toLowerCase()}.`
                : 'Contacta a un administrador o supervisor para agregar registros.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nombre</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                    Salidas Asociadas
                  </th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                    Consumo Acumulado
                  </th>
                  {canManage || canDelete ? (
                    <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">
                      Acciones
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedItems.map((item) => {
                  const stats = usageByName.get(item.name.trim().toLowerCase()) ?? {
                    count: 0,
                    gallons: 0,
                  };
                  const isEditing = editingId === item.id;
                  const isDeleting = confirmDeleteId === item.id;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="h-9 w-full max-w-sm rounded-md border border-teal-700 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            autoFocus
                          />
                        ) : (
                          <span>{item.name}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {stats.count}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatGallons(stats.gallons)} gal
                      </td>
                      {canManage || canDelete ? (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleSaveEdit(item.id)}
                                disabled={isSaving}
                                className="inline-flex h-8 items-center gap-1 rounded-md bg-teal-700 px-2.5 text-xs font-medium text-white hover:bg-teal-800"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Guardar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(null);
                                  setEditingName('');
                                }}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Cancelar</span>
                              </button>
                            </div>
                          ) : isDeleting ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-xs text-red-600 font-medium mr-1">
                                ¿Eliminar?
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleConfirmDelete(item.id)}
                                disabled={isSaving}
                                className="inline-flex h-8 items-center rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
                              >
                                Sí, eliminar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              {canManage ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(item.id);
                                    setEditingName(item.name);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                  aria-label={`Editar ${item.name}`}
                                  title="Editar"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                              {canDelete ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteId(item.id);
                                    setEditingId(null);
                                  }}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-red-600 hover:bg-red-50"
                                  aria-label={`Eliminar ${item.name}`}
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
          totalItems={filteredItems.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </section>
    </div>
  );
}
