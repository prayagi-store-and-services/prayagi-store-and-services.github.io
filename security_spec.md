# Security Specification — Prayagi Store & Services (Firestore)

## 1. Data Invariants
1. **Queue Summary Isolation**: `/queue_status/{dateKey}` holds only non-PII counters (`date`, `nextNumber`, `lastCalled`, `waitingCount`, `todayOpen`, `note`, `updatedAt`). Public reads allowed; only signed-in owners/staff may mutate directly (customers may increment `nextNumber` + `waitingCount` atomically only when creating their own token via batch/transaction).
2. **Owner-Only Admin & Staff Allowlist**:
   - Hardcoded owner bootstrap emails (`prayagideepak@gmail.com`, `prayagijanseva@gmail.com`) require `request.auth.token.email_verified == true`.
   - Staff access requires an active document at `/staff_allowlist/{email}` (keyed by lowercase email) where `active == true`.
   - Non-owner users cannot add, modify, or remove staff allowlist entries.
3. **PII & Token Ownership**:
   - `/tokens/{tokenId}` contains customer `name`, `mobile`, `userId`. Only the owning user (`userId == request.auth.uid`), an active staff member, or an owner can read or list tokens.
   - Customers cannot spoof `userId`, cannot mark their own token as `paid: true`, and cannot transition status to `completed` or `called`.
4. **Booking Ownership**:
   - `/bookings/{bookingId}` can be read/listed only by the booking's `userId`, active staff, or owner.
   - Only staff/owner may confirm or complete a booking; customers may only create `requested` bookings or cancel their own.
5. **Customer Directory Privacy**:
   - `/customers/{customerId}` is readable/writable only by active staff/owner, or the matching owner `userId == request.auth.uid`.
6. **CMS Content Integrity**:
   - `/site_content/live` is publicly readable so the homepage updates dynamically.
   - `/site_content/draft`, `/cms_audit/{auditId}`, and writing `/site_content/live` are strictly owner-only.
7. **Closures**:
   - `/closures/{dateKey}` is publicly readable (shop closed days are public info) and owner-only writable.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `create` on `/tokens/2026-12-24_9876543210`.
2. Customer spoofing another user's `userId` on `/tokens` create.
3. Customer setting `paid: true` on `/tokens` create.
4. Customer adding shadow field `isAdmin: true` on `/bookings` create.
5. Non-owner reading `/staff_allowlist` or creating a staff entry for themselves.
6. Unverified email claiming owner email (`email: "prayagideepak@gmail.com"`, `email_verified: false`).
7. Customer listing all `/tokens` without filtering by `userId == request.auth.uid`.
8. Customer updating `/tokens/{id}` to `status: "completed"`.
9. Injecting a 2,000-character document ID (fails `isValidId`).
10. Staff member writing `/site_content/live` (owner-only).
11. Modifying immutable `createdAt` or `userId` on `/bookings` update.
12. Deleting `/closures/2026-12-25` as a non-owner user.
