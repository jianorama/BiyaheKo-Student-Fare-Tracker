# BiyaheKo Firestore Security Architecture & Test Specification

## 1. Data Invariants
1. **Master Gate & PII Isolation**: Sensitive student PII (`email`, `address`, `contactNumber`, `idFrontImage`, `idBackImage`, `passwordHash`) and driver PII (`licenseNumber`, `contactNumber`, `passwordHash`) live strictly in `/students/{studentId}/private/{docId}` and `/drivers/{driverId}/private/{docId}`, readable ONLY by the document owner (`ownerUid == request.auth.uid`) or a verified Admin.
2. **Account Immutability After Registration**: Students and drivers cannot modify their own registration details or self-promote `verificationStatus` after creation (`pending` on create; only Admin can transition to `verified` or `rejected`).
3. **Approval Gate for Tracking & Reporting**: Only verified students (`verificationStatus == 'verified'` in `/students/{studentId}`) may create `/trips/{tripId}` or `/reports/{reportId}`.
4. **Driver Plate Scoping**: Drivers can list/read ONLY reports matching their own verified `/driverPlates/{plateKey}` record and can update ONLY `driverReply`, `driverRepliedAt`, and `updatedAt`.
5. **Student Report Deletion Guard**: Students may delete ONLY their own reports while `status == 'Submitted'`.
6. **Freedom Wall Master Gate**: Replies live in `/freedomPosts/{postId}/replies/{replyId}` and require the parent `/freedomPosts/{postId}` document to exist via `exists()`.
7. **Temporal Integrity**: Creation and update timestamps match server time (`request.time`) or immutable `createdAt`.
8. **Strict Key & Size Enforcement**: Every create enforces `hasAll` + `hasOnly` and bounds every string (`size() <= max`) and path ID (`^[a-zA-Z0-9_\\-]+$`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Create**: Creating a Freedom Wall post with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Self-Verification Escalation**: Creating `/students/{id}` with `verificationStatus: 'verified'` as non-admin -> `PERMISSION_DENIED`.
3. **Post-Registration Profile Edit**: Updating `/students/{id}` fields (`fullName`, `schoolName`) as student -> `PERMISSION_DENIED`.
4. **Cross-Owner PII Read**: Reading `/students/otherId/private/pii` as non-owner non-admin -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field**: Creating `/reports/{id}` with extra field `isAdminApproved: true` -> `PERMISSION_DENIED`.
6. **ID Poisoning Attack**: Writing document at `/trips/../../../bad$id` -> `PERMISSION_DENIED` by `isValidId()`.
7. **Unverified Student Reporting**: Creating `/reports/{id}` when student doc is `pending` or `rejected` -> `PERMISSION_DENIED`.
8. **Handled Report Deletion**: Student attempting `delete` on `/reports/{id}` when `status == 'Under review'` -> `PERMISSION_DENIED`.
9. **Driver Cross-Plate Reply**: Driver updating `driverReply` on a report for a different `plateKey` -> `PERMISSION_DENIED`.
10. **Driver Overwriting Admin Response**: Driver attempting `affectedKeys().hasOnly(['driverReply', ...])` violation by also modifying `status` or `adminResponse` -> `PERMISSION_DENIED`.
11. **Terminal State Violation**: Non-admin attempting update on `/reports/{id}` after `status == 'Resolved'` -> `PERMISSION_DENIED`.
12. **Blanket List Query Scraping**: Listing `/reports` or `/trips` without scoping to `ownerUid == request.auth.uid` (or matching verified driver plate) -> `PERMISSION_DENIED`.
