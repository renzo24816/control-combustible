import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { AccessCodeLogin } from './components/AccessCodeLogin';
import { AppShell } from './components/AppShell';
import { CatalogModule } from './components/CatalogModule';
import { DashboardView } from './components/DashboardView';
import { FirebaseAuthGate } from './components/FirebaseAuthGate';
import { FuelModule } from './components/FuelModule';
import { LimitsModule } from './components/LimitsModule';
import { StockModule } from './components/StockModule';
import { UsersModule } from './components/UsersModule';
import {
  auth,
  BLUEPRINT_LIMITS,
  BOOTSTRAP_ADMIN_EMAIL,
  COMPANY_ID,
  db,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  getRolePermissions,
  type ActiveTab,
  type AppUser,
  type CompanyMemberRecord,
  type FarmRecord,
  type FuelLimitRecord,
  type FuelMovementRecord,
  type OperatorRecord,
  type UserRole,
  type VehicleRecord,
} from './types/fuel';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  return 0;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthorizedMember, setIsAuthorizedMember] = useState<boolean | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [membershipError, setMembershipError] = useState<string | null>(null);

  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('inicio');

  const [users, setUsers] = useState<AppUser[]>([]);
  const [companyMembers, setCompanyMembers] = useState<CompanyMemberRecord[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [operators, setOperators] = useState<OperatorRecord[]>([]);
  const [farms, setFarms] = useState<FarmRecord[]>([]);
  const [movements, setMovements] = useState<FuelMovementRecord[]>([]);
  const [limits, setLimits] = useState<FuelLimitRecord[]>([]);
  const [isDataLoading, setIsDataLoading] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // 1. Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setSessionUserId(null);
        setIsAuthorizedMember(null);
        setIsFirebaseAdmin(false);
        setMembershipError(null);
        setUsers([]);
        setCompanyMembers([]);
        setVehicles([]);
        setOperators([]);
        setFarms([]);
        setMovements([]);
        setLimits([]);
      }
    });
    return unsubscribe;
  }, []);

  // 2. Verify workspace authorization once Google user is signed in
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let cancelled = false;

    const verifyAccess = async () => {
      setIsAuthorizedMember(null);
      setMembershipError(null);

      try {
        const isBootstrap =
          firebaseUser.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL;

        let adminGrantExists = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
          adminGrantExists = adminSnap.exists();
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `admins/${firebaseUser.uid}`);
        }

        const adminFlag = isBootstrap || adminGrantExists;
        if (cancelled) return;
        setIsFirebaseAdmin(adminFlag);

        if (adminFlag) {
          setIsAuthorizedMember(true);
          return;
        }

        try {
          const memberSnap = await getDoc(doc(db, 'companyMembers', firebaseUser.uid));
          if (cancelled) return;
          if (
            memberSnap.exists() &&
            memberSnap.data()?.active === true &&
            memberSnap.data()?.companyId === COMPANY_ID
          ) {
            setIsAuthorizedMember(true);
          } else {
            setIsAuthorizedMember(false);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `companyMembers/${firebaseUser.uid}`);
        }
      } catch (err) {
        if (!cancelled) {
          setMembershipError(
            err instanceof Error ? err.message : 'No se pudo verificar la autorización.'
          );
          setIsAuthorizedMember(false);
        }
      }
    };

    void verifyAccess();
    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser]);

  // 3. Subscribe to Firestore collections only when auth is ready & member is authorized
  const uid = firebaseUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid || isAuthorizedMember !== true) return;

    setIsDataLoading(true);
    let loadedCount = 0;
    const expectedStreams = isFirebaseAdmin ? 7 : 6;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= expectedStreams) {
        setIsDataLoading(false);
      }
    };

    const reportSnapshotError = (error: unknown, path: string) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (structuredErr) {
        setFatalError(structuredErr as Error);
      }
    };

    const unsubUsers = onSnapshot(
      query(collection(db, 'accessUsers'), where('companyId', '==', COMPANY_ID), limit(500)),
      (snap) => {
        setUsers(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              role: (data.role as UserRole) || 'consulta',
              accessCode: String(data.accessCode ?? ''),
              active: Boolean(data.active),
              createdAt: toMillis(data.createdAt),
            };
          })
        );
        markLoaded();
      },
      (err) => reportSnapshotError(err, 'accessUsers')
    );

    const unsubVehicles = onSnapshot(
      query(collection(db, 'vehicles'), where('companyId', '==', COMPANY_ID), limit(500)),
      (snap) => {
        setVehicles(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              createdAt: toMillis(data.createdAt),
            };
          })
        );
        markLoaded();
      },
      (err) => reportSnapshotError(err, 'vehicles')
    );

    const unsubOperators = onSnapshot(
      query(collection(db, 'operators'), where('companyId', '==', COMPANY_ID), limit(500)),
      (snap) => {
        setOperators(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              createdAt: toMillis(data.createdAt),
            };
          })
        );
        markLoaded();
      },
      (err) => reportSnapshotError(err, 'operators')
    );

    const unsubFarms = onSnapshot(
      query(collection(db, 'farms'), where('companyId', '==', COMPANY_ID), limit(500)),
      (snap) => {
        setFarms(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              createdAt: toMillis(data.createdAt),
            };
          })
        );
        markLoaded();
      },
      (err) => reportSnapshotError(err, 'farms')
    );

    const unsubMovements = onSnapshot(
      query(collection(db, 'fuelMovements'), where('companyId', '==', COMPANY_ID), limit(500)),
      (snap) => {
        setMovements(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              movementType: data.movementType === 'entrada' ? 'entrada' : 'salida',
              fuelType: data.fuelType === 'gasolina' ? 'gasolina' : 'petroleo',
              dateFormatted: String(data.dateFormatted ?? ''),
              dateIso: String(data.dateIso ?? ''),
              operatorName: String(data.operatorName ?? ''),
              vehicleName: String(data.vehicleName ?? ''),
              farmName: data.farmName ? String(data.farmName) : undefined,
              workTask: String(data.workTask ?? ''),
              entryNote: data.entryNote ? String(data.entryNote) : undefined,
              pendingQuantity:
                typeof data.pendingQuantity === 'number' && data.pendingQuantity > 0
                  ? data.pendingQuantity
                  : undefined,
              gallons: Number(data.gallons || 0),
              totalCost:
                typeof data.totalCost === 'number' && data.totalCost > 0
                  ? data.totalCost
                  : undefined,
              createdBy: String(data.createdBy ?? ''),
              createdAt: toMillis(data.createdAt),
            };
          })
        );
        markLoaded();
      },
      (err) => reportSnapshotError(err, 'fuelMovements')
    );

    const unsubLimits = onSnapshot(
      query(collection(db, 'fuelLimits'), where('companyId', '==', COMPANY_ID), limit(500)),
      (snap) => {
        setLimits(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              targetType: data.targetType === 'operador' ? 'operador' : 'vehiculo',
              targetName: String(data.targetName ?? ''),
              fuelType:
                data.fuelType === 'petroleo' || data.fuelType === 'gasolina'
                  ? data.fuelType
                  : 'todos',
              period:
                data.period === 'diario' || data.period === 'semanal'
                  ? data.period
                  : 'mensual',
              maxGallons: Number(data.maxGallons || 0),
              active: Boolean(data.active),
              createdAt: toMillis(data.createdAt),
            };
          })
        );
        markLoaded();
      },
      (err) => reportSnapshotError(err, 'fuelLimits')
    );

    let unsubMembers: (() => void) | null = null;
    if (isFirebaseAdmin) {
      unsubMembers = onSnapshot(
        query(collection(db, 'companyMembers'), where('companyId', '==', COMPANY_ID), limit(200)),
        (snap) => {
          setCompanyMembers(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                companyId: String(data.companyId ?? COMPANY_ID),
                uid: String(data.uid ?? d.id),
                active: Boolean(data.active),
                createdAt: toMillis(data.createdAt),
              };
            })
          );
          markLoaded();
        },
        (err) => reportSnapshotError(err, 'companyMembers')
      );
    }

    return () => {
      unsubUsers();
      unsubVehicles();
      unsubOperators();
      unsubFarms();
      unsubMovements();
      unsubLimits();
      if (unsubMembers) unsubMembers();
    };
  }, [authReady, uid, isAuthorizedMember, isFirebaseAdmin]);

  const currentUser = useMemo(() => {
    if (!sessionUserId) return null;
    const found = users.find((u) => u.id === sessionUserId);
    if (!found || !found.active) return null;
    return found;
  }, [sessionUserId, users]);

  const handleBootstrapDefaultAdmin = async (): Promise<AppUser> => {
    if (!firebaseUser) {
      throw new Error('Debes iniciar sesión con Google primero.');
    }
    const path = 'accessUsers';
    try {
      const ref = await addDoc(collection(db, path), {
        companyId: COMPANY_ID,
        name: 'Administrador Principal',
        role: 'admin',
        accessCode: '123456',
        active: true,
        createdByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: ref.id,
        name: 'Administrador Principal',
        role: 'admin',
        accessCode: '123456',
        active: true,
        createdAt: Date.now(),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  if (!authReady || !firebaseUser || isAuthorizedMember !== true) {
    return (
      <FirebaseAuthGate
        authReady={authReady}
        firebaseUser={firebaseUser}
        isAuthorizedMember={isAuthorizedMember}
        membershipError={membershipError}
      />
    );
  }

  if (!currentUser) {
    return (
      <AccessCodeLogin
        users={users}
        isLoading={isDataLoading}
        dbError={null}
        googleEmail={firebaseUser.email}
        onGoogleSignOut={() => void signOut(auth)}
        onAuthenticated={(user) => {
          setSessionUserId(user.id);
          setActiveTab('inicio');
        }}
        onBootstrapDefaultAdmin={handleBootstrapDefaultAdmin}
      />
    );
  }

  const permissions = getRolePermissions(currentUser.role);
  const effectiveTab: ActiveTab =
    activeTab === 'usuarios' && !permissions.canManageUsers ? 'inicio' : activeTab;

  const handleCreateMovement = async (
    payload: Omit<FuelMovementRecord, 'id' | 'createdAt'>
  ) => {
    const path = 'fuelMovements';
    try {
      await addDoc(collection(db, path), {
        companyId: COMPANY_ID,
        movementType: payload.movementType,
        fuelType: payload.fuelType,
        dateFormatted: payload.dateFormatted.slice(0, 10),
        dateIso: payload.dateIso.slice(0, 10),
        operatorName: payload.operatorName.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
        vehicleName: payload.vehicleName.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
        farmName: (payload.farmName ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
        workTask: payload.workTask.slice(0, BLUEPRINT_LIMITS.MAX_TASK_LENGTH),
        entryNote: (payload.entryNote ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NOTE_LENGTH),
        pendingQuantity: payload.pendingQuantity ?? 0,
        gallons: payload.gallons,
        totalCost: payload.totalCost ?? 0,
        createdBy: payload.createdBy.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
        createdByUid: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleUpdateMovement = async (
    recordId: string,
    payload: Partial<Omit<FuelMovementRecord, 'id' | 'createdAt' | 'createdBy'>>
  ) => {
    const path = `fuelMovements/${recordId}`;
    try {
      await updateDoc(doc(db, 'fuelMovements', recordId), {
        movementType: payload.movementType,
        fuelType: payload.fuelType,
        dateFormatted: (payload.dateFormatted ?? '').slice(0, 10),
        dateIso: (payload.dateIso ?? '').slice(0, 10),
        operatorName: (payload.operatorName ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
        vehicleName: (payload.vehicleName ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
        farmName: (payload.farmName ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
        workTask: (payload.workTask ?? '').slice(0, BLUEPRINT_LIMITS.MAX_TASK_LENGTH),
        entryNote: (payload.entryNote ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NOTE_LENGTH),
        pendingQuantity: payload.pendingQuantity ?? 0,
        gallons: payload.gallons,
        totalCost: payload.totalCost ?? 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDeleteMovement = async (recordId: string) => {
    const path = `fuelMovements/${recordId}`;
    try {
      await deleteDoc(doc(db, 'fuelMovements', recordId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <AppShell
      activeTab={effectiveTab}
      onSelectTab={setActiveTab}
      currentUser={currentUser}
      onLogout={() => {
        setSessionUserId(null);
        setActiveTab('inicio');
      }}
    >
      {effectiveTab === 'inicio' ? (
        <DashboardView
          movements={movements}
          vehicles={vehicles}
          operators={operators}
          farms={farms}
          limits={limits}
          isLoading={isDataLoading}
          onNavigate={setActiveTab}
        />
      ) : null}

      {effectiveTab === 'combustible' ? (
        <FuelModule
          movements={movements}
          vehicles={vehicles}
          operators={operators}
          farms={farms}
          limits={limits}
          currentUserName={currentUser.name}
          canCreate={permissions.canCreateFuel}
          canEdit={permissions.canEditFuel}
          canDelete={permissions.canDeleteFuel}
          isLoading={isDataLoading}
          onNavigate={setActiveTab}
          onCreateMovement={handleCreateMovement}
          onUpdateMovement={handleUpdateMovement}
          onDeleteMovement={handleDeleteMovement}
        />
      ) : null}

      {effectiveTab === 'stock' ? (
        <StockModule
          movements={movements}
          currentUserName={currentUser.name}
          canCreate={permissions.canCreateFuel}
          canEdit={permissions.canEditFuel}
          canDelete={permissions.canDeleteFuel}
          isLoading={isDataLoading}
          onCreateStockEntry={handleCreateMovement}
          onUpdateStockEntry={handleUpdateMovement}
          onDeleteStockEntry={handleDeleteMovement}
        />
      ) : null}

      {effectiveTab === 'vehiculos' ? (
        <CatalogModule
          title="Vehículos"
          singularLabel="Vehículo"
          placeholder="Ej. Tractor John Deere 6110J / Camioneta Hilux B2K-412"
          entityType="vehiculo"
          items={vehicles}
          movements={movements}
          canManage={permissions.canManageCatalogs}
          canDelete={permissions.canDeleteCatalogs}
          isLoading={isDataLoading}
          onCreate={async (name) => {
            const path = 'vehicles';
            try {
              await addDoc(collection(db, path), {
                companyId: COMPANY_ID,
                name: name.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, path);
            }
          }}
          onUpdate={async (recordId, name) => {
            const path = `vehicles/${recordId}`;
            try {
              await updateDoc(doc(db, 'vehicles', recordId), {
                name: name.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
          }}
          onDelete={async (recordId) => {
            const path = `vehicles/${recordId}`;
            try {
              await deleteDoc(doc(db, 'vehicles', recordId));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, path);
            }
          }}
        />
      ) : null}

      {effectiveTab === 'operadores' ? (
        <CatalogModule
          title="Operadores"
          singularLabel="Operador"
          placeholder="Ej. Juan Pérez Quispe"
          entityType="operador"
          items={operators}
          movements={movements}
          canManage={permissions.canManageCatalogs}
          canDelete={permissions.canDeleteCatalogs}
          isLoading={isDataLoading}
          onCreate={async (name) => {
            const path = 'operators';
            try {
              await addDoc(collection(db, path), {
                companyId: COMPANY_ID,
                name: name.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, path);
            }
          }}
          onUpdate={async (recordId, name) => {
            const path = `operators/${recordId}`;
            try {
              await updateDoc(doc(db, 'operators', recordId), {
                name: name.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
          }}
          onDelete={async (recordId) => {
            const path = `operators/${recordId}`;
            try {
              await deleteDoc(doc(db, 'operators', recordId));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, path);
            }
          }}
        />
      ) : null}

      {effectiveTab === 'fundos' ? (
        <CatalogModule
          title="Fundos"
          singularLabel="Fundo"
          placeholder="Ej. Fundo Santa Rosa / Sector Norte"
          entityType="fundo"
          items={farms}
          movements={movements}
          canManage={permissions.canManageCatalogs}
          canDelete={permissions.canDeleteCatalogs}
          isLoading={isDataLoading}
          onCreate={async (name) => {
            const path = 'farms';
            try {
              await addDoc(collection(db, path), {
                companyId: COMPANY_ID,
                name: name.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, path);
            }
          }}
          onUpdate={async (recordId, name) => {
            const path = `farms/${recordId}`;
            try {
              await updateDoc(doc(db, 'farms', recordId), {
                name: name.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
          }}
          onDelete={async (recordId) => {
            const path = `farms/${recordId}`;
            try {
              await deleteDoc(doc(db, 'farms', recordId));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, path);
            }
          }}
        />
      ) : null}

      {effectiveTab === 'limites' ? (
        <LimitsModule
          limits={limits}
          movements={movements}
          vehicles={vehicles}
          operators={operators}
          canManage={permissions.canManageLimits}
          isLoading={isDataLoading}
          onCreateLimit={async (payload) => {
            const path = 'fuelLimits';
            try {
              await addDoc(collection(db, path), {
                companyId: COMPANY_ID,
                targetType: payload.targetType,
                targetName: payload.targetName.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                fuelType: payload.fuelType,
                period: payload.period,
                maxGallons: payload.maxGallons,
                active: payload.active,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, path);
            }
          }}
          onUpdateLimit={async (recordId, payload) => {
            const path = `fuelLimits/${recordId}`;
            try {
              await updateDoc(doc(db, 'fuelLimits', recordId), {
                targetType: payload.targetType,
                targetName: (payload.targetName ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                fuelType: payload.fuelType,
                period: payload.period,
                maxGallons: payload.maxGallons,
                active: payload.active,
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
          }}
          onDeleteLimit={async (recordId) => {
            const path = `fuelLimits/${recordId}`;
            try {
              await deleteDoc(doc(db, 'fuelLimits', recordId));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, path);
            }
          }}
        />
      ) : null}

      {effectiveTab === 'usuarios' && permissions.canManageUsers ? (
        <UsersModule
          users={users}
          companyMembers={companyMembers}
          currentUserId={currentUser.id}
          isLoading={isDataLoading}
          onCreateUser={async (payload) => {
            const path = 'accessUsers';
            try {
              await addDoc(collection(db, path), {
                companyId: COMPANY_ID,
                name: payload.name.slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                role: payload.role,
                accessCode: payload.accessCode,
                active: payload.active,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, path);
            }
          }}
          onUpdateUser={async (recordId, payload) => {
            const path = `accessUsers/${recordId}`;
            try {
              await updateDoc(doc(db, 'accessUsers', recordId), {
                name: (payload.name ?? '').slice(0, BLUEPRINT_LIMITS.MAX_NAME_LENGTH),
                role: payload.role,
                accessCode: payload.accessCode,
                active: payload.active,
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
          }}
          onDeleteUser={async (recordId) => {
            const path = `accessUsers/${recordId}`;
            try {
              await deleteDoc(doc(db, 'accessUsers', recordId));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, path);
            }
          }}
          onAuthorizeMemberUid={async (memberUid) => {
            const path = `companyMembers/${memberUid}`;
            try {
              await setDoc(doc(db, 'companyMembers', memberUid), {
                companyId: COMPANY_ID,
                uid: memberUid,
                active: true,
                createdByUid: firebaseUser.uid,
                createdAt: serverTimestamp(),
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.WRITE, path);
            }
          }}
          onToggleMemberActive={async (memberUid, active) => {
            const path = `companyMembers/${memberUid}`;
            try {
              await updateDoc(doc(db, 'companyMembers', memberUid), {
                active,
              });
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, path);
            }
          }}
          onRemoveMemberUid={async (memberUid) => {
            const path = `companyMembers/${memberUid}`;
            try {
              await deleteDoc(doc(db, 'companyMembers', memberUid));
            } catch (err) {
              handleFirestoreError(err, OperationType.DELETE, path);
            }
          }}
        />
      ) : null}
    </AppShell>
  );
}
