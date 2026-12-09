import React, { useState } from 'react';
import {
  Fuel,
  Gauge,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  PackagePlus,
  ShieldAlert,
  Truck,
  Users,
  UserCheck,
  X,
} from 'lucide-react';
import { ROLE_LABELS, type ActiveTab, type AppUser } from '../types/fuel';

interface AppShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  currentUser: AppUser;
  onLogout: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'inicio', label: 'Inicio', icon: LayoutDashboard },
  { id: 'combustible', label: 'Combustible', icon: Fuel },
  { id: 'stock', label: 'Stock', icon: PackagePlus },
  { id: 'vehiculos', label: 'Vehículos', icon: Truck },
  { id: 'operadores', label: 'Operadores', icon: UserCheck },
  { id: 'fundos', label: 'Fundos', icon: MapPin },
  { id: 'limites', label: 'Límites', icon: Gauge },
  { id: 'usuarios', label: 'Usuarios', icon: Users, adminOnly: true },
];

const TAB_TITLES: Record<ActiveTab, { title: string; subtitle: string }> = {
  inicio: {
    title: 'Resumen General',
    subtitle: 'Stock actual, gastos, límites y ranking de consumo de flota',
  },
  combustible: {
    title: 'Registro de Combustible',
    subtitle: 'Control de consumo de combustible por vehículo, conductor y exportación a Excel',
  },
  stock: {
    title: 'Stock de Combustible',
    subtitle: 'Existencias disponibles e historial de ingresos para aumentar el stock',
  },
  vehiculos: {
    title: 'Vehículos',
    subtitle: 'Catálogo de unidades vehiculares disponibles para despacho',
  },
  operadores: {
    title: 'Operadores',
    subtitle: 'Conductores y operadores habilitados para el retiro de combustible',
  },
  fundos: {
    title: 'Fundos',
    subtitle: 'Catálogo de fundos y sectores operativos',
  },
  limites: {
    title: 'Límites de Combustible',
    subtitle: 'Topes de consumo diarios, semanales o mensuales por vehículo u operador',
  },
  usuarios: {
    title: 'Administración de Usuarios',
    subtitle: 'Gestión de accesos, roles y códigos de 6 dígitos',
  },
};

export function AppShell({
  activeTab,
  onSelectTab,
  currentUser,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.adminOnly || currentUser.role === 'admin'
  );
  const currentMeta = TAB_TITLES[activeTab];

  const handleNavClick = (tab: ActiveTab) => {
    onSelectTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-slate-800">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
            <Fuel className="h-5 w-5" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap truncate">
            FuelControl Pro
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menú principal">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="mb-3">
            <p className="text-sm font-semibold text-white truncate">{currentUser.name}</p>
            <p className="text-xs text-slate-400">
              {ROLE_LABELS[currentUser.role] ?? currentUser.role}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[82vw] bg-slate-900 text-slate-100 flex flex-col border-r border-slate-800">
            <div className="flex h-14 items-center justify-between px-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white">
                  <Fuel className="h-4 w-4" />
                </div>
                <span className="font-display text-sm font-bold text-white whitespace-nowrap">
                  FuelControl Pro
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
                aria-label="Cerrar menú"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-700 text-white'
                        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-slate-800 p-4">
              <div className="mb-3">
                <p className="text-sm font-semibold text-white truncate">{currentUser.name}</p>
                <p className="text-xs text-slate-400">
                  {ROLE_LABELS[currentUser.role] ?? currentUser.role}
                </p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-medium text-white whitespace-nowrap"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-slate-200 bg-white px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 truncate">
                {currentMeta.title}
              </h1>
              <p className="hidden sm:block text-xs text-slate-500 truncate">
                {currentMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-600">
              <ShieldAlert className="h-3.5 w-3.5 text-teal-700 shrink-0" />
              <span className="font-medium text-slate-900 whitespace-nowrap">
                {currentUser.name}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="whitespace-nowrap">
                {ROLE_LABELS[currentUser.role] ?? currentUser.role}
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
