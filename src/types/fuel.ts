export type UserRole = 'admin' | 'supervisor' | 'operador' | 'consulta';

export type MovementType = 'salida' | 'entrada';
export type FuelType = 'petroleo' | 'gasolina';
export type LimitTargetType = 'vehiculo' | 'operador';
export type LimitFuelType = 'todos' | 'petroleo' | 'gasolina';
export type LimitPeriod = 'diario' | 'semanal' | 'mensual';

export type ActiveTab =
  | 'inicio'
  | 'combustible'
  | 'stock'
  | 'vehiculos'
  | 'operadores'
  | 'fundos'
  | 'limites'
  | 'usuarios';

export interface AppUser {
  id: string;
  name: string;
  role: UserRole;
  accessCode: string;
  active: boolean;
  createdAt: number;
}

export interface CompanyMemberRecord {
  id: string;
  companyId: string;
  uid: string;
  active: boolean;
  createdAt: number;
}

export interface VehicleRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface OperatorRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface FarmRecord {
  id: string;
  name: string;
  createdAt: number;
}

export interface FuelMovementRecord {
  id: string;
  movementType: MovementType;
  fuelType: FuelType;
  dateFormatted: string;
  dateIso: string;
  operatorName: string;
  vehicleName: string;
  farmName?: string;
  workTask: string;
  entryNote?: string;
  pendingQuantity?: number;
  gallons: number;
  totalCost?: number;
  createdBy: string;
  createdAt: number;
}

export interface FuelLimitRecord {
  id: string;
  targetType: LimitTargetType;
  targetName: string;
  fuelType: LimitFuelType;
  period: LimitPeriod;
  maxGallons: number;
  active: boolean;
  createdAt: number;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  supervisor: 'Supervisor',
  operador: 'Operador',
  consulta: 'Solo Lectura',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  admin: 'Acceso total: registra, edita, elimina, gestiona límites y administra códigos de usuarios.',
  supervisor: 'Gestiona combustible, vehículos, operadores, fundos y límites. Sin acceso a usuarios.',
  operador: 'Registra entradas y salidas de combustible y consulta catálogos y límites.',
  consulta: 'Visualiza el resumen, stock, rankings y exporta reportes sin modificar registros.',
};

export interface RolePermissions {
  canCreateFuel: boolean;
  canEditFuel: boolean;
  canDeleteFuel: boolean;
  canManageCatalogs: boolean;
  canDeleteCatalogs: boolean;
  canManageLimits: boolean;
  canManageUsers: boolean;
}

export function getRolePermissions(role: UserRole): RolePermissions {
  switch (role) {
    case 'admin':
      return {
        canCreateFuel: true,
        canEditFuel: true,
        canDeleteFuel: true,
        canManageCatalogs: true,
        canDeleteCatalogs: true,
        canManageLimits: true,
        canManageUsers: true,
      };
    case 'supervisor':
      return {
        canCreateFuel: true,
        canEditFuel: true,
        canDeleteFuel: true,
        canManageCatalogs: true,
        canDeleteCatalogs: true,
        canManageLimits: true,
        canManageUsers: false,
      };
    case 'operador':
      return {
        canCreateFuel: true,
        canEditFuel: false,
        canDeleteFuel: false,
        canManageCatalogs: false,
        canDeleteCatalogs: false,
        canManageLimits: false,
        canManageUsers: false,
      };
    case 'consulta':
    default:
      return {
        canCreateFuel: false,
        canEditFuel: false,
        canDeleteFuel: false,
        canManageCatalogs: false,
        canDeleteCatalogs: false,
        canManageLimits: false,
        canManageUsers: false,
      };
  }
}
