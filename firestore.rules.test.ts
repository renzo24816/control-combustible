/**
 * Phase 0: Security Rules Verification Specification ("Dirty Dozen" Payloads)
 * Maps each adversarial payload from security_spec.md to the exact rule gate that rejects it.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  payload: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcingGate: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on fuelMovements',
    collection: 'fuelMovements',
    operation: 'list',
    payload: { auth: null },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isVerifiedUser()',
  },
  {
    id: 2,
    name: 'Unverified email spoofing admin email',
    collection: 'accessUsers',
    operation: 'create',
    payload: { email: 'renzocalixtoids@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Outsider listing company fuelMovements',
    collection: 'fuelMovements',
    operation: 'list',
    payload: { uid: 'outsider-123', companyId: 'empresa-principal' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isCompanyMember(resource.data.companyId)',
  },
  {
    id: 4,
    name: 'Shadow ghost field on vehicle create',
    collection: 'vehicles',
    operation: 'create',
    payload: { companyId: 'empresa-principal', name: 'Tractor 1', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'data.keys().hasOnly([...])',
  },
  {
    id: 5,
    name: 'Oversized path document ID poisoning',
    collection: 'vehicles',
    operation: 'create',
    payload: { docId: 'a'.repeat(150) },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isValidId(vehicleId)',
  },
  {
    id: 6,
    name: 'Zero or negative gallons in fuelMovement',
    collection: 'fuelMovements',
    operation: 'create',
    payload: { gallons: 0 },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'data.gallons > 0',
  },
  {
    id: 7,
    name: 'Client timestamp spoofing on create',
    collection: 'fuelMovements',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'incoming().createdAt == request.time',
  },
  {
    id: 8,
    name: 'Immutable createdByUid mutation on update',
    collection: 'fuelMovements',
    operation: 'update',
    payload: { createdByUid: 'spoofed-uid' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'affectedKeys().hasOnly(...) && incoming().createdByUid == existing().createdByUid',
  },
  {
    id: 9,
    name: 'Non-admin creating accessUser',
    collection: 'accessUsers',
    operation: 'create',
    payload: { role: 'admin', accessCode: '999999' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isAdmin()',
  },
  {
    id: 10,
    name: 'Invalid 6-digit access code pattern',
    collection: 'accessUsers',
    operation: 'create',
    payload: { accessCode: '12AB56' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: "data.accessCode.matches('^[0-9]{6}$')",
  },
  {
    id: 11,
    name: 'Self-promotion into admins collection',
    collection: 'admins',
    operation: 'create',
    payload: { uid: 'attacker-uid' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isAdmin()',
  },
  {
    id: 12,
    name: 'Invalid DD/MM/YYYY date format',
    collection: 'fuelMovements',
    operation: 'create',
    payload: { dateFormatted: '2026-12-08' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: "data.dateFormatted.matches('^[0-9]{2}/[0-9]{2}/[0-9]{4}$')",
  },
];
