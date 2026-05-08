# MedBridge — Patient Features Specification

## Summary
This specification covers all patient-facing functionality in MedBridge: managing the personal health profile, uploading medical documentation, granting and revoking scoped document access to specific doctors, browsing and booking doctor-published appointment slots, and reviewing past visits with the summaries doctors have recorded. It depends on the auth slice for identity and on the doctor slice for the artifacts patients act on (slots to book, doctors to share with, visit summaries to read back).

## Description
The patient slice gives a logged-in patient the ability to:
1. **Maintain a single source of truth for their health profile** — names, date of birth, allergies, chronic conditions, regular medications.
2. **Upload medical documents** (PDF, PNG, JPEG up to 10 MB) and curate which specific doctor sees which specific document via explicit, revocable grants.
3. **Book appointments** by selecting a doctor's published slot — with strict transactional guarantees so a slot can be booked exactly once even under concurrent attempts.
4. **Review their care history** — list completed visits with the diagnosis, recommendations, prescribed medications, and test referrals their doctor recorded.

This slice is the consumer side of the doctor slice's outputs: patients read slots from `GET /slots` (defined in the doctor spec) and read visit summaries authored via the doctor spec. It is therefore the last to be implemented.

## Dependencies
- **Upstream:** `auth.spec.md` — requires JWT middleware, role-gate middleware (`requireRole('patient')`), and seeded patient users.
- **Upstream:** `doctor.spec.md` — patients book slots created by doctors (`GET /slots`), share documents with seeded doctors, and read visit summaries written by doctors (`POST /appointments/{id}/visit-summary`). The `appointment` table and `slot` table must exist before patient booking and visit history can function.
- **Downstream:** none.

## Functional Requirements
1. **FR-P-001** The system SHALL allow an authenticated patient to view their health profile via `GET /patients/me/profile`, returning HTTP 200 with `{firstName, lastName, dateOfBirth, allergies[], chronicConditions[], regularMedications[]}`.
2. **FR-P-002** The system SHALL allow an authenticated patient to update their health profile via `PUT /patients/me/profile` with the same fields, persisting changes atomically and returning HTTP 200 with the updated profile.
3. **FR-P-003** The system SHALL allow an authenticated patient to upload a medical document via `POST /patients/me/documents` as `multipart/form-data` accepting PDF, PNG, JPEG up to 10 MB. On success: the file is stored, a metadata row is persisted (`id, patientId, filename, mimeType, sizeBytes, uploadedAt, storageKey`), and the server returns HTTP 201 with the document descriptor `{id, filename, mimeType, sizeBytes, uploadedAt}`.
4. **FR-P-004** The system SHALL allow an authenticated patient to list their documents via `GET /patients/me/documents`, returning HTTP 200 with an array of document descriptors owned by the caller.
5. **FR-P-005** The system SHALL allow an authenticated patient to grant a doctor access to a specific document via `POST /patients/me/documents/{docId}/shares` with body `{doctorId}`, recording an explicit grant row (`patientId, doctorId, documentId, grantedAt`) and returning HTTP 201.
6. **FR-P-006** The system SHALL allow an authenticated patient to revoke a previously granted share via `DELETE /patients/me/documents/{docId}/shares/{doctorId}`, removing the grant row and returning HTTP 204.
7. **FR-P-007** The system SHALL allow an authenticated patient to book a published, unbooked slot via `POST /appointments` with body `{slotId}`. The operation MUST be atomic: the slot is marked booked AND the appointment row is inserted in the same transaction. On success: HTTP 201 with `{id, patientId, doctorId, slotId, status:'BOOKED'}`.
8. **FR-P-008** The system SHALL reject `POST /appointments` for a slot already booked with HTTP 409 `{"error":"SLOT_ALREADY_BOOKED"}`, with no partial appointment row created.
9. **FR-P-009** The system SHALL allow an authenticated patient to view their visit history via `GET /patients/me/visits`, returning HTTP 200 with an array of appointments where `status='COMPLETED'`, each including the full visit summary recorded by the doctor (`diagnosis, recommendations, prescribedMedications[], testReferrals[]`), ordered by completion timestamp descending.
10. **FR-P-010** The system SHALL consume the `GET /slots?doctorId=&from=&to=` endpoint (defined in `doctor.spec.md`) for slot discovery; this slice does not redefine it but tests against it.

## Non-Functional Requirements
- **NFR-P-001** All authenticated read endpoints in this slice (`/patients/me/profile`, `/patients/me/documents`, `/patients/me/visits`) SHALL respond in under 300 ms at p95 measured locally with the seeded dataset of 100 patients, 20 doctors, 1000 slots, and 500 appointments.
- **NFR-P-002** Slot booking SHALL be transactionally consistent under concurrent attempts: given N concurrent `POST /appointments` calls for the same `slotId`, exactly one returns HTTP 201 and all others return HTTP 409. Verified by an integration test running at least 10 parallel requests.
- **NFR-P-003** Document upload SHALL be atomic with respect to metadata and file storage: if the file write fails after the metadata row is inserted, the metadata insert is rolled back so no orphan record remains.
- **NFR-P-004** The system SHALL emit a structured JSON log (timestamp, level, requestId, userId, route, statusCode, durationMs) for every HTTP request handled by this slice. Logs MUST NOT contain document file bytes.
- **NFR-P-005** Uploaded documents MUST be stored with a non-guessable storage key (e.g., UUID-based) so a doctor with a stale URL cannot bypass share-grant checks via direct storage access.

## Edge Cases
- **EC-P-001** When a patient attempts to book a slot whose `startsAt` is in the past relative to server time, the server returns HTTP 422 `{"error":"SLOT_IN_PAST"}` and creates no appointment.
- **EC-P-002** When a patient revokes a document share for a doctor who is currently viewing it, subsequent `GET` requests by that doctor for the document return HTTP 403 `{"error":"ACCESS_REVOKED"}` (or HTTP 404 for direct id access, consistent with non-disclosure).
- **EC-P-003** When a patient queries `GET /patients/me/visits` before any appointment is completed, the server returns HTTP 200 with `[]` (not 404).
- **EC-P-004** When an appointment's slot `startsAt` has passed and status is still `BOOKED` (no summary recorded), the appointment is excluded from `GET /patients/me/visits` (which lists only `COMPLETED`).
- **EC-P-005** When a patient calls `POST /patients/me/documents/{docId}/shares` for a doctorId that does not exist, the server returns HTTP 404 `{"error":"NOT_FOUND"}`.
- **EC-P-006** When a patient calls `POST /patients/me/documents/{docId}/shares` for a `(docId, doctorId)` pair that already has an active grant, the server returns HTTP 200 (or 201 idempotent) with the existing grant — no duplicate row is created.
- **EC-P-007** When a patient calls `DELETE /patients/me/documents/{docId}/shares/{doctorId}` for a grant that does not exist, the server returns HTTP 204 (idempotent revoke).
- **EC-P-008** When a patient attempts to book a slot whose `slotId` does not exist, the server returns HTTP 404 `{"error":"NOT_FOUND"}`.

## Validation Rules
- **VR-P-001** Patient profile: `dateOfBirth` MUST be an ISO-8601 date strictly in the past (`< today` at server time); `firstName` and `lastName` MUST be non-empty strings ≤ 100 characters; `allergies`, `chronicConditions`, and `regularMedications` MUST be arrays of strings each ≤ 200 characters. Violations return HTTP 422 `{"error":"VALIDATION_ERROR"}` listing offending fields.
- **VR-P-002** Document upload: `mimeType` MUST be one of `{application/pdf, image/png, image/jpeg}`; otherwise HTTP 415 `{"error":"UNSUPPORTED_MEDIA_TYPE"}`. File size MUST be ≤ 10485760 bytes; otherwise HTTP 413 `{"error":"FILE_TOO_LARGE"}`.
- **VR-P-003** `POST /patients/me/documents/{docId}/shares` body MUST include `doctorId` as a non-empty string; the referenced doctor MUST exist (else HTTP 404 per EC-P-005).
- **VR-P-004** `POST /appointments` body MUST include `slotId` as a non-empty string; the referenced slot MUST exist (else HTTP 404 per EC-P-008).
- **VR-P-005** `GET /patients/me/visits` accepts no parameters; any query params MUST be ignored (not rejected).

## Error Handling
- **EH-P-001** Missing/invalid/expired JWT → HTTP 401 `{"error":"UNAUTHENTICATED"}` (handled by auth-slice middleware).
- **EH-P-002** A doctor token reaches a `requireRole('patient')` endpoint → HTTP 403 `{"error":"FORBIDDEN"}` and an audit log entry is written.
- **EH-P-003** A patient calls a resource they do not own (e.g., `GET /patients/me/documents/{docId}` for a doc owned by another patient) → HTTP 404 `{"error":"NOT_FOUND"}`. The response MUST be identical for missing and unauthorized resources to avoid existence disclosure.
- **EH-P-004** Two patients submit `POST /appointments` for the same `slotId` concurrently → exactly one gets HTTP 201; the loser's transaction is rolled back and returns HTTP 409 `{"error":"SLOT_ALREADY_BOOKED"}` with no partial appointment row.
- **EH-P-005** Document file write to storage fails after the metadata row was prepared → the metadata insert is rolled back within the same transaction; the API returns HTTP 500 `{"error":"UPLOAD_FAILED"}` with a structured error log (`requestId`, underlying cause).
- **EH-P-006** Booking attempt against a slot in the past → HTTP 422 `{"error":"SLOT_IN_PAST"}` (per EC-P-001), no appointment created.
- **EH-P-007** Malformed JSON body → HTTP 400 `{"error":"MALFORMED_JSON"}`.

## Authorization
- **AUTH-P-001** All endpoints under `/patients/me/*` and `POST /appointments` require the `patient` role.
- **AUTH-P-002** A patient MAY read and write only resources where the resource's `patientId` equals the authenticated `userId` (own profile, own documents, own appointments, own visit history). Cross-patient access returns HTTP 403 (or HTTP 404 for direct id access, per EH-P-003).
- **AUTH-P-003** Sharing a document is authorized only for the document's owning patient. The grant row is the SOLE basis for doctor read access to that document; revoking it (via `DELETE /patients/me/documents/{docId}/shares/{doctorId}`) MUST immediately make subsequent doctor reads fail (per EC-P-002 and `doctor.spec.md` AUTH-D-004).
- **AUTH-P-004** A patient MAY NOT create, modify, or delete: slots, doctor profiles, visit summaries, or appointments belonging to other patients. Any such attempt returns HTTP 403 `{"error":"FORBIDDEN"}`.

## Acceptance Criteria
- [ ] **AC-P-001** Given an authenticated patient with an existing health profile, when the patient sends `GET /patients/me/profile`, then the server returns HTTP 200 with a body containing `firstName`, `lastName`, `dateOfBirth`, `allergies[]`, `chronicConditions[]`, and `regularMedications[]`.
- [ ] **AC-P-002** Given an authenticated patient, when the patient sends `PUT /patients/me/profile` with a valid updated payload, then the server persists the changes atomically and returns HTTP 200 with the updated profile reflecting the new field values.
- [ ] **AC-P-003** Given a `PUT /patients/me/profile` body with `dateOfBirth` set to tomorrow, when the request is processed, then the server returns HTTP 422 `{"error":"VALIDATION_ERROR"}` listing `dateOfBirth`.
- [ ] **AC-P-004** Given an authenticated patient with a 2 MB PDF file, when the patient sends `POST /patients/me/documents` as multipart/form-data, then the server returns HTTP 201 with a document descriptor containing `id`, `filename`, `mimeType='application/pdf'`, `sizeBytes`, and `uploadedAt`, and the file is persisted in storage.
- [ ] **AC-P-005** Given an authenticated patient uploading a `text/plain` file, when the request is processed, then the server returns HTTP 415 `{"error":"UNSUPPORTED_MEDIA_TYPE"}` and no metadata or file is persisted.
- [ ] **AC-P-006** Given an authenticated patient uploading a 12 MB PDF, when the request is processed, then the server returns HTTP 413 `{"error":"FILE_TOO_LARGE"}` and no metadata or file is persisted.
- [ ] **AC-P-007** Given an authenticated patient who owns `documentId='doc-1'`, when the patient sends `POST /patients/me/documents/doc-1/shares` with a target `doctorId`, then the server records a grant row containing `patientId`, `doctorId`, `documentId='doc-1'`, and `grantedAt`, and returns HTTP 201.
- [ ] **AC-P-008** Given an authenticated patient with an existing share grant for `documentId='doc-1'` to `doctorId='doc-A'`, when the patient sends `DELETE /patients/me/documents/doc-1/shares/doc-A`, then the grant row is removed and the server returns HTTP 204.
- [ ] **AC-P-009** Given a deleted share grant, when the affected doctor subsequently attempts to read the document, then the server returns HTTP 403 `{"error":"ACCESS_REVOKED"}` (or 404 for direct id access).
- [ ] **AC-P-010** Given an authenticated patient and a published unbooked `slotId='slot-1'`, when the patient sends `POST /appointments` with body `{"slotId":"slot-1"}`, then the slot is atomically marked booked and the server returns HTTP 201 with an appointment record containing `id`, `patientId`, `doctorId`, `slotId='slot-1'`, and `status='BOOKED'`.
- [ ] **AC-P-011** Given a `slotId='slot-1'` already booked, when a patient sends `POST /appointments` with body `{"slotId":"slot-1"}`, then the server returns HTTP 409 `{"error":"SLOT_ALREADY_BOOKED"}` and creates no new appointment.
- [ ] **AC-P-012** Given 10 concurrent `POST /appointments` calls for the same `slotId`, when all complete, then exactly one returns HTTP 201 and all others return HTTP 409 `{"error":"SLOT_ALREADY_BOOKED"}`, with exactly one appointment row in the database.
- [ ] **AC-P-013** Given a slot whose `startsAt` is in the past, when a patient sends `POST /appointments` for that slot, then the server returns HTTP 422 `{"error":"SLOT_IN_PAST"}` and creates no appointment.
- [ ] **AC-P-014** Given an authenticated patient with two completed appointments, when the patient sends `GET /patients/me/visits`, then the server returns HTTP 200 with an array of those appointments each including the full visit summary, ordered by completion timestamp descending.
- [ ] **AC-P-015** Given an authenticated patient with no completed appointments, when the patient sends `GET /patients/me/visits`, then the server returns HTTP 200 with `[]`.
- [ ] **AC-P-016** Given an authenticated patient whose only appointment is `BOOKED` with a past `startsAt` and no recorded summary, when the patient sends `GET /patients/me/visits`, then that appointment is NOT included in the response.
- [ ] **AC-P-017** Given a patient `pat-A` and a document owned by patient `pat-B`, when `pat-A` calls `POST /patients/me/documents/{docB}/shares`, then the server returns HTTP 404 `{"error":"NOT_FOUND"}` (no existence disclosure).
- [ ] **AC-P-018** Given a `doctor` token, when the client calls `POST /appointments` or any `/patients/me/*` endpoint, then the server returns HTTP 403 `{"error":"FORBIDDEN"}` (enforced by `requireRole('patient')` from the auth slice).

## Definition of Done
- [ ] All Acceptance Criteria above pass against a freshly booted local environment with auth-slice and doctor-slice in place and seed data applied.
- [ ] Database schema includes tables/columns for: `patient_profile`, `document` (with `storageKey`), `document_share` (grant rows with unique `(documentId, doctorId)` index), `appointment` (extended/shared with the doctor slice; with concurrency-safe slot-claim mechanism).
- [ ] Slot-booking concurrency is enforced at the database level (e.g., `SELECT ... FOR UPDATE`, unique constraint on `appointment.slotId`, or equivalent), proven by the parallel-booking integration test (AC-P-012).
- [ ] Document upload uses transactional metadata-then-storage ordering with rollback on storage failure (or storage-then-metadata with cleanup on metadata failure) — no orphan rows or orphan files in the success and failure paths.
- [ ] All endpoints are wired behind the JWT verification middleware and `requireRole('patient')` middleware from the auth slice.
- [ ] Unit tests cover: profile read/update, profile validation (dateOfBirth in future, oversize fields), document upload success, mime-type rejection, size rejection, document listing, share grant creation, idempotent share creation, share revoke, idempotent revoke, share-revoke-then-doctor-read denial, booking success, booking concurrency loser, booking past slot, booking unknown slot, visit history (empty / populated / excludes booked-past), cross-patient access denial, role-gate denial.
- [ ] At least one integration test exercises the full patient flow against a real database: log in as seeded patient → update profile → upload document → grant a doctor access → book a slot published by that doctor → (test fixture has the doctor record a visit summary via the doctor slice) → fetch visit history and verify the summary appears.
- [ ] Concurrency integration test (AC-P-012) runs at least 10 parallel booking attempts and asserts exactly one success.
- [ ] Structured JSON request logs are visible on stdout for every endpoint in this slice; no document bytes appear in logs.
- [ ] OpenAPI / route documentation is updated for all endpoints introduced here.
- [ ] Code reviewed and merged.
