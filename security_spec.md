# Security Specification — Prayagi Store & Services (Firestore)

## 1. Data Invariants
1. **Queue Summary Isolation (`/queue_status/{dateKey}`)**:
   - Holds only non-PII counters (`date`, `nextNumber`, `lastCalled`, `waitingCount`, `todayOpen`, `lastTokenId`, `note`, `updatedAt`).
   - Public reads (`get`, `list`) allowed.
   - Changing `todayOpen`, `lastCalled`, or `note` is strictly limited to `isStaff()`.
   - Non-staff creates and updates must pair atomically (`existsAfter` + `getAfter`) with a valid token document in `/tokens/{lastTokenId}` matching `date`, `tokenNumber`, and a valid Indian mobile (`^[6-9][0-9]{9}$`), and require `todayOpen == true` on existing days. When `isOtpGateLive() == true`, the caller and paired token must carry server-verified OTP claims.
2. **Owner-Only Admin & Staff Allowlist (`/staff_allowlist/{staffEmail}`)**:
   - Hardcoded owner bootstrap emails (`prayagideepak@gmail.com`, `prayagijanseva@gmail.com`) require `request.auth.token.email_verified == true`.
   - Staff access requires an active document at `/staff_allowlist/{email}` (keyed by lowercase email) where `active == true`.
   - Non-owner users cannot add, modify, or remove staff allowlist entries.
3. **Token Rules & No-Login Customer Intake (`/tokens/{tokenId}`)**:
   - No customer login is required for `/token/`. Customer creates always require a valid 10-digit Indian mobile (`^[6-9][0-9]{9}$`) — empty mobile creates are rejected by Firestore rules for all non-staff callers.
   - `otpVerified: true` and `verifiedMobile` can ONLY be accepted when backed by server-minted Firebase Custom Auth claims (`request.auth.token.otpVerified == true && request.auth.token.verifiedMobile == request.resource.data.mobile`). Browser scripts can never forge `otpVerified: true`.
   - Once `isOtpGateLive() == true`, unauthenticated `guest` creates are denied and OTP verification is mandatory for all non-staff creates.
   - Only owning signed-in user (`userId == request.auth.uid`) or `isStaff()` may read/list `/tokens`.
4. **Booking Rules (`/bookings/{bookingId}`)**:
   - No login is required on homepage `/#booking`. Every create requires a valid 10-digit Indian mobile (`^[6-9][0-9]{9}$`), `status == 'requested'`, and server timestamp consistency.
   - Same server-claim enforcement for `otpVerified` / `verifiedMobile`; once `isOtpGateLive() == true`, non-staff creates require OTP verification.
   - Only `isStaff()` may confirm/reschedule or mark completed; `userId` and `mobile` are immutable.
5. **Customer Directory Privacy (`/customers/{customerId}`)**:
   - Readable/writable only by `isStaff()`, or the matching signed-in owner `userId == request.auth.uid` on `/customer/`.
6. **CMS Content & Closures**:
   - `/site_content/live` and `/closures/{dateKey}` are publicly readable and strictly owner-only writable.
   - `/site_content/draft` and `/cms_audit/{auditId}` are owner-only.

## 2. Adversarial Security Checks (Expected: PERMISSION_DENIED)
1. Unauthenticated `create` on `/tokens/{id}` with empty mobile `""` or non-Indian mobile `"1234567890"`.
2. Any anonymous visitor flipping `todayOpen: false` or creating fake `/queue_status/{date}` without an atomic valid token.
3. Non-staff client forging `otpVerified: true` or mismatched `verifiedMobile` without Worker-signed Custom Auth claims.
4. Customer setting `paid: true` or `status: "completed"` on `/tokens` or `/bookings`.
5. Non-owner reading or mutating `/staff_allowlist`.
6. Unverified email claiming owner email (`email_verified: false`).
7. Customer listing all `/tokens` or `/bookings` without `userId == request.auth.uid`.
8. Non-staff creating or updating `/tokens` once `todayOpen == false` on `/queue_status/{dateKey}`.
9. Injecting a 2,000-character document ID (fails `isValidId`).
10. Staff member writing `/site_content/live` (owner-only).
11. Modifying immutable `createdAt` or `userId` on `/bookings` update.
12. Deleting `/closures/2026-12-25` as a non-owner user.
