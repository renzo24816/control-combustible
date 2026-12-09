# Security Specification — Control de Combustible (Firestore)

## 1. Data Invariants

1. **Authenticated & Verified Identity**: Every read and write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Workspace Scoping & No Blanket Reads**: Every operational collection (`accessUsers`, `vehicles`, `operators`, `farms`, `fuelMovements`, `fuelLimits`) binds documents to `companyId` (`^[a-zA-Z0-9_-]+$`, `1..64` chars). `allow get` and `allow list` validate either `isAdmin()` or `isCompanyMember(resource.data.companyId)`—never blanket `isSignedIn()`.
3. **Zero PII Exposure**: Operational collections store no email addresses, phone numbers, or personal addresses.
4. **Bootstrapped Admin & RBAC Integrity**: Only the bootstrapped admin (`renzocalixtoids@gmail.com`) or UIDs listed in `/admins/{uid}` can manage `/admins`, `/companyMembers`, and `/accessUsers`.
5. **Strict Key Allowlisting & Immutability**: Every `create` checks `keys().hasAll(...) && keys().hasOnly(...)`; every `update` uses `affectedKeys().hasOnly(...)` and preserves immutable fields (`companyId`, `createdByUid`, `createdAt`).
6. **Temporal Integrity**: `createdAt == request.time` on creation and `updatedAt == request.time` on updates.
7. **Domain Numeric & Format Invariants**:
   - `fuelMovements.gallons > 0`, `pendingQuantity >= 0`, `totalCost >= 0`.
   - `fuelMovements.dateFormatted` matches `^[0-9]{2}/[0-9]{2}/[0-9]{4}$` and `dateIso` matches `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`.
   - `accessUsers.accessCode` matches `^[0-9]{6}$`.
   - `fuelLimits.maxGallons > 0`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Unauthenticated Read/Write**: `request.auth == null` reading `/fuelMovements` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `request.auth.token.email = "renzocalixtoids@gmail.com"` with `email_verified = false` -> `PERMISSION_DENIED`.
3. **Non-Member Cross-Company List**: Signed-in verified outsider listing `/fuelMovements` where `companyId == "empresa-principal"` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field on Create**: Creating `/vehicles/v1` with `{ ..., isAdmin: true }` -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
5. **Oversized Document ID Poisoning**: Creating `/vehicles/<150-char-id>` -> `PERMISSION_DENIED` (`isValidId`).
6. **Zero or Negative Gallons**: Creating `/fuelMovements/m1` with `gallons: 0` or `gallons: -5` -> `PERMISSION_DENIED`.
7. **Client Timestamp Spoofing**: Creating `/fuelMovements/m1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Owner Spoofing on Update**: Updating `/fuelMovements/m1` changing `createdByUid` or `companyId` -> `PERMISSION_DENIED`.
9. **Non-Admin Creating Access Code User**: Authorized `companyMember` (non-admin) attempting to create `/accessUsers/u2` with `role: "admin"` -> `PERMISSION_DENIED`.
10. **Invalid 6-Digit Code Format**: Admin creating `/accessUsers/u2` with `accessCode: "12345"` or `"abcdef"` -> `PERMISSION_DENIED`.
11. **Self-Promotion to Admins**: Non-admin user writing `/admins/{uid}` -> `PERMISSION_DENIED`.
12. **Invalid Date Format**: Creating `/fuelMovements/m1` with `dateFormatted: "2026-12-08"` instead of `DD/MM/YYYY` -> `PERMISSION_DENIED`.
