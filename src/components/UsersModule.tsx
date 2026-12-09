import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, RefreshCw, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type AppUser,
  type CompanyMemberRecord,
  type UserRole,
} from '../types/fuel';
import { Pagination } from './Pagination';

interface UsersModuleProps {
  users: AppUser[];
  companyMembers: CompanyMemberRecord[];
  currentUserId: string;
  isLoading: boolean;
  onCreateUser: (payload: Omit<AppUser, 'id' | 'createdAt'>) => Promise<void>;
  onUpdateUser: (
    id: string,
    payload: Partial<Omit<AppUser, 'id' | 'createdAt'>>
  ) => Promise<void>;
  onDeleteUser: (id: string) => Promise<void>;
  onAuthorizeMemberUid: (uid: string) => Promise<void>;
  onToggleMemberActive: (uid: string, active: boolean) => Promise<void>;
  onRemoveMemberUid: (uid: string) => Promise<void>;
}

function generateSixDigitCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    const code = String(Math.floor(100000 + Math.random() * 900000));
    if (!existingCodes.has(code)) return code;
  }
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function UsersModule({
  users,
  companyMembers,
  currentUserId,
  isLoading,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onAuthorizeMemberUid,
  onToggleMemberActive,
  onRemoveMemberUid,
}: UsersModuleProps) {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('operador');
  const [accessCode, setAccessCode] = useState('');
  const [active, setActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [newMemberUid, setNewMemberUid] = useState('');
  const [memberError, setMemberError] = useState('');

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const activeAdminCount = useMemo(
    () => users.filter((u) => u.role === 'admin' && u.active).length,
    [users]
  );

  const existingCodes = useMemo(() => new Set(users.map((u) => u.accessCode)), [users]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setRole('operador');
    setAccessCode(generateSixDigitCode(existingCodes));
    setActive(true);
    setFormError('');
    setActionError('');
    setIsFormOpen(true);
  };

  const openEdit = (user: AppUser) => {
    setEditingId(user.id);
    setName(user.name);
    setRole(user.role);
    setAccessCode(user.accessCode);
    setActive(user.active);
    setFormError('');
    setActionError('');
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = name.trim();
    if (!cleanName) {
      setFormError('Ingresa el nombre del usuario.');
      return;
    }

    const cleanCode = accessCode.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setFormError('El código de acceso debe tener exactamente 6 dígitos numéricos.');
      return;
    }

    const duplicateCode = users.some(
      (u) => u.id !== editingId && u.accessCode === cleanCode
    );
    if (duplicateCode) {
      setFormError('Ese código de 6 dígitos ya está asignado a otro usuario.');
      return;
    }

    if (editingId) {
      const targetUser = users.find((u) => u.id === editingId);
      if (
        targetUser &&
        targetUser.role === 'admin' &&
        targetUser.active &&
        (role !== 'admin' || !active) &&
        activeAdminCount <= 1
      ) {
        setFormError('Debe existir al menos un usuario Administrador activo en el sistema.');
        return;
      }
    }

    setIsSaving(true);
    try {
      const payload = {
        name: cleanName,
        role,
        accessCode: cleanCode,
        active,
      };
      if (editingId) {
        await onUpdateUser(editingId, payload);
      } else {
        await onCreateUser(payload);
      }
      setIsFormOpen(false);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No se pudo guardar el usuario.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (user: AppUser) => {
    setActionError('');
    if (user.id === currentUserId) {
      setActionError('No puedes eliminar el usuario con el que tienes la sesión iniciada.');
      setConfirmDeleteId(null);
      return;
    }
    if (user.role === 'admin' && user.active && activeAdminCount <= 1) {
      setActionError('Debe permanecer al menos un Administrador activo.');
      setConfirmDeleteId(null);
      return;
    }
    setIsSaving(true);
    try {
      await onDeleteUser(user.id);
      setConfirmDeleteId(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddMemberUid = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberError('');
    const cleanUid = newMemberUid.trim();
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleanUid)) {
      setMemberError('Ingresa un UID de Firebase válido.');
      return;
    }
    setIsSaving(true);
    try {
      await onAuthorizeMemberUid(cleanUid);
      setNewMemberUid('');
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'No se pudo autorizar el UID.');
    } finally {
      setIsSaving(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return [...users]
      .sort((a, b) => a.createdAt - b.createdAt)
      .filter((u) => {
        if (!query) return true;
        return (
          u.name.toLowerCase().includes(query) ||
          (ROLE_LABELS[u.role] ?? u.role).toLowerCase().includes(query)
        );
      });
  }, [users, searchTerm]);

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filteredUsers.length / pageSize)));
  const paginatedUsers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, safePage, pageSize]);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Control de Usuarios y Códigos de Acceso</h2>
          <p className="text-xs text-slate-500">
            Asigna roles y códigos únicos de 6 dígitos almacenados en Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Nuevo Usuario</span>
        </button>
      </section>

      {isFormOpen ? (
        <section className="rounded-xl border border-slate-300 bg-white p-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              {editingId ? 'Editar Usuario' : 'Registrar Nuevo Usuario'}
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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  placeholder="Ej. Carlos Mendoza"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Rol asignado *
                </label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                >
                  <option value="admin">Administrador</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="operador">Operador</option>
                  <option value="consulta">Solo Lectura</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">{ROLE_DESCRIPTIONS[role]}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Código de acceso (6 dígitos) *
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    placeholder="123456"
                    value={accessCode}
                    onChange={(e) =>
                      setAccessCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                    }
                    className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-semibold tracking-widest text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                  />
                  <button
                    type="button"
                    onClick={() => setAccessCode(generateSixDigitCode(existingCodes))}
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    title="Generar código aleatorio"
                    aria-label="Generar código aleatorio de 6 dígitos"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Usuario activo (puede iniciar sesión)</span>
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
                {isSaving ? 'Guardando…' : editingId ? 'Actualizar Usuario' : 'Guardar Usuario'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {actionError ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {actionError}
        </div>
      ) : null}

      {/* Tabla de usuarios */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Usuarios Registrados</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {filteredUsers.length} usuario(s) en el sistema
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
              placeholder="Buscar por nombre o rol…"
              aria-label="Buscar usuarios"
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
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Nombre</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Rol</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Código de Acceso</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Estado</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedUsers.map((user) => {
                  const isRevealed = Boolean(revealedIds[user.id]);
                  const isDeleting = confirmDeleteId === user.id;

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900 whitespace-nowrap">
                        {user.name}
                        {user.id === currentUserId ? (
                          <span className="ml-2 text-[11px] font-normal text-teal-700">
                            (Sesión actual)
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                        {ROLE_LABELS[user.role] ?? user.role}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <span className="font-mono font-semibold tracking-widest text-slate-900 tabular-nums">
                            {isRevealed ? user.accessCode : '••••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedIds((prev) => ({
                                ...prev,
                                [user.id]: !prev[user.id],
                              }))
                            }
                            className="inline-flex h-7 w-7 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                            aria-label={isRevealed ? 'Ocultar código' : 'Mostrar código'}
                            title={isRevealed ? 'Ocultar código' : 'Mostrar código'}
                          >
                            {isRevealed ? (
                              <EyeOff className="h-3.5 w-3.5" />
                            ) : (
                              <Eye className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            user.active ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {user.active ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isDeleting ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDelete(user)}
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
                            <button
                              type="button"
                              onClick={() => openEdit(user)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                              aria-label={`Editar ${user.name}`}
                              title="Editar"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(user.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-red-600 hover:bg-red-50"
                              aria-label={`Eliminar ${user.name}`}
                              title="Eliminar"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          currentPage={safePage}
          totalItems={filteredUsers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </section>

      {/* Dispositivos / Cuentas Google Autorizadas por UID */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 text-teal-700 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Cuentas Google Autorizadas (Dispositivos)
            </h3>
            <p className="text-xs text-slate-500">
              Si otro colaborador inicia sesión desde su propio teléfono con otra cuenta de Google, autoriza aquí su UID de Firebase.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddMemberUid} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newMemberUid}
            onChange={(e) => {
              setNewMemberUid(e.target.value);
              setMemberError('');
            }}
            placeholder="Pega aquí el UID de Firebase del colaborador…"
            className="h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
          />
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Autorizar UID</span>
          </button>
        </form>

        {memberError ? (
          <p role="alert" className="text-xs font-medium text-red-600">
            {memberError}
          </p>
        ) : null}

        {companyMembers.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">UID Autorizado</th>
                  <th className="px-3.5 py-2.5 font-semibold">Estado</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {companyMembers.map((member) => (
                  <tr key={member.id}>
                    <td className="px-3.5 py-2.5 font-mono text-slate-800">{member.uid}</td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`font-semibold ${
                          member.active ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {member.active ? 'Activo' : 'Suspendido'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => void onToggleMemberActive(member.uid, !member.active)}
                        className="text-xs font-medium text-teal-700 hover:underline"
                      >
                        {member.active ? 'Suspender' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onRemoveMemberUid(member.uid)}
                        className="text-xs font-medium text-red-600 hover:underline"
                      >
                        Revocar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
