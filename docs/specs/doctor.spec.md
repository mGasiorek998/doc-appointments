# MedBridge — Doctor Features Specification

## Summary
This specification covers all doctor-facing functionality in MedBridge: managing the doctor profile, publishing appointment slots, viewing booked appointments together with the patient's shared health context, and recording visit summaries (diagnosis, recommendations, prescribed medications, test referrals). It depends on the auth slice for identity and on no patient-specific behavior at build time, but it must be in place before patient appointment booking and visit history can be exercised end-to-end.

## Description
The doctor slice gives a logged-in doctor the ability to:
1. **Manage their professional profile** — first name, last name, specialization.
2. **Publish availability** — create non-overlapping time slots that all authenticated patients can browse.
3. **Work their day** — list their booked appointments, and for each, pull the patient's health profile plus any documents the patient has explicitly shared with the doctor.
4. **Record clinical outcomes** — attach a structured visit summary to a booked appointment, finalizing it.

Slot publishing is the upstream dependency for patient booking; visit summaries are the upstream dependency for patient visit history. Both are owned by this slice.

## Dependencies
- **Upstream:** `auth.spec.md` — requires the JWT middleware, role-gate middleware (`requireRole('doctor')`), and seeded doctor users.
- **Downstream:** `patient.spec.md` — patients read slots created here (`GET /slots`), book appointments against them, and read visit summaries through their visit-history endpoint.

## Functional Requirements
1. **FR-D-001** The system SHALL allow an authenticated doctor to view their profile via `GET /doctors/me/profile`, returning HTTP 200 with `{firstName, lastName, specialization}`.
2. **FR-D-002** The system SHALL allow an authenticated doctor to update their profile via `PUT /doctors/me/profile` with body `{firstName, lastName, specialization}`, persisting changes atomically and returning HTTP 200 with the updated profile.
3. **FR-D-003** The system SHALL allow an authenticated doctor to publish an appointment slot via `POST /doctors/me/slots` with body `{startsAt, endsAt}` (ISO-8601). Each slot is a contiguous time block belonging to exactly one doctor (the caller). On success: HTTP 201 with the slot descriptor `{id, doctorId, startsAt, endsAt, booked:false}`.
4. **FR-D-004** The system SHALL expose `GET /slots?doctorId=&from=&to=` to all authenticated users (both roles), returning HTTP 200 with the list of slots for the given doctor whose `startsAt` falls within `[from, to)`. This is the read endpoint patients use to discover availability.
5. **FR-D-005** The system SHALL allow an authenticated doctor to list their booked appointments via `GET /doctors/me/appointments`, returning HTTP 200 with an array of appointments where `appointment.doctorId` equals the caller's `userId`. Each entry MUST include the patient's identity, the slot, and appointment status.
6. **FR-D-006** The system SHALL allow an authenticated doctor, for an appointment they own, to retrieve the patient's health profile and the set of documents the patient has explicitly shared with this doctor — via `GET /doctors/me/appointments/{appointmentId}/patient-context` (or equivalent nested route). The response MUST exclude any document the patient has not granted access to.
7. **FR-D-007** The system SHALL allow an authenticated doctor to record a visit summary for an appointment they own via `POST /appointments/{id}/visit-summary` with body `{diagnosis, recommendations, prescribedMedications[], testReferrals[]}`. On success: the appointment status transitions from `BOOKED` to `COMPLETED`, the summary is persisted linked to the appointment, and the server returns HTTP 201 with the persisted summary.

## Non-Functional Requirements
- **NFR-D-001** All authenticated read endpoints in this slice (`/doctors/me/profile`, `/doctors/me/appointments`, `/slots`, `/doctors/me/appointments/{id}/patient-context`) SHALL respond in under 300 ms at p95 measured locally with the seeded dataset of 100 patients, 20 doctors, 1000 slots, and 500 appointments.
- **NFR-D-002** Slot creation SHALL detect overlaps via a database-enforced check (transactional read + insert under a serializable or equivalent isolation guarantee) so that two concurrent overlapping `POST /doctors/me/slots` requests cannot both succeed.
- **NFR-D-003** The system SHALL emit a structured JSON log (timestamp, level, requestId, userId, route, statusCode, durationMs) for every HTTP request handled by this slice.
- **NFR-D-004** Visit-summary writes SHALL be transactional: the appointment status transition and the summary insert are committed together or not at all.

## Edge Cases
- **EC-D-001** When a doctor publishes a slot whose `[startsAt, endsAt)` interval intersects any existing slot of theirs (any non-zero overlap), the system returns HTTP 409 `{"error":"SLOT_OVERLAP"}` and persists no new slot. Back-to-back slots (`existing.endsAt == new.startsAt`) are allowed.
- **EC-D-002** When a doctor attempts `POST /appointments/{id}/visit-summary` for an appointment already in status `COMPLETED`, the server returns HTTP 409 `{"error":"VISIT_ALREADY_FINALIZED"}` and the existing summary is left unchanged.
- **EC-D-003** When an appointment's slot `startsAt` has passed and the appointment is still `BOOKED` without a recorded summary, the appointment remains in `BOOKED` (no auto-completion); only an explicit `POST /appointments/{id}/visit-summary` may complete it.
- **EC-D-004** When a doctor calls `GET /doctors/me/appointments/{id}/patient-context` for an appointment they do not own, the server returns HTTP 404 `{"error":"NOT_FOUND"}` (identical body for missing and unauthorized resources, to avoid existence disclosure).
- **EC-D-005** When a doctor retrieves patient context and the patient has revoked all previously granted document shares, the response MUST still return HTTP 200 with the patient profile and an empty `documents: []` array.
- **EC-D-006** When `GET /slots?doctorId=&from=&to=` is called for a doctor with no slots in the window, the server returns HTTP 200 with `[]` (not 404).

## Validation Rules
- **VR-D-001** Slot creation MUST require: `startsAt` and `endsAt` are valid ISO-8601 timestamps, `startsAt < endsAt`, and `(endsAt - startsAt)` is between 5 and 240 minutes inclusive. Violations return HTTP 422 `{"error":"INVALID_SLOT_RANGE"}`.
- **VR-D-002** Slot `startsAt` MUST be strictly in the future (greater than server `now()`); a slot starting in the past returns HTTP 422 `{"error":"INVALID_SLOT_RANGE"}`.
- **VR-D-003** `GET /slots` query parameters: `doctorId` is required and MUST reference an existing doctor; `from` and `to` are required ISO-8601 timestamps with `from < to`. Violations return HTTP 422 `{"error":"VALIDATION_ERROR"}`.
- **VR-D-004** Doctor profile fields: `firstName` and `lastName` MUST be non-empty strings ≤ 100 characters; `specialization` MUST be a non-empty string ≤ 200 characters. Violations return HTTP 422 `{"error":"VALIDATION_ERROR"}`.
- **VR-D-005** Visit summary: `diagnosis` MUST be a non-empty string ≤ 2000 characters; `recommendations` MUST be a string ≤ 4000 characters (may be empty); `prescribedMedications` and `testReferrals` MUST be arrays (may be empty) of strings each ≤ 500 characters. Violations return HTTP 422 `{"error":"VALIDATION_ERROR"}`.

## Error Handling
- **EH-D-001** Missing/invalid/expired JWT → HTTP 401 `{"error":"UNAUTHENTICATED"}` (handled by the auth-slice middleware; included here for completeness).
- **EH-D-002** A patient token reaches a `requireRole('doctor')` endpoint → HTTP 403 `{"error":"FORBIDDEN"}` and an audit log entry is written.
- **EH-D-003** A doctor calls a doctor-scoped resource owned by another doctor (e.g., updating someone else's slot) → HTTP 403 `{"error":"FORBIDDEN"}`.
- **EH-D-004** Slot referenced in a request does not exist → HTTP 404 `{"error":"NOT_FOUND"}`.
- **EH-D-005** Concurrent overlap on slot insert (database constraint trips after the in-handler check) → HTTP 409 `{"error":"SLOT_OVERLAP"}`. The transaction rolls back; no partial slot row remains.
- **EH-D-006** Visit summary write fails mid-transaction (e.g., DB error after the status flip) → the entire transaction rolls back; appointment status remains `BOOKED`; no summary row remains; HTTP 500 `{"error":"INTERNAL_ERROR"}` and a structured error log with `requestId`.
- **EH-D-007** Malformed JSON body → HTTP 400 `{"error":"MALFORMED_JSON"}`.

## Authorization
- **AUTH-D-001** All endpoints under `/doctors/me/*` and `POST /appointments/{id}/visit-summary` require the `doctor` role.
- **AUTH-D-002** A doctor MAY create, update, or delete only slots where `slot.doctorId == authenticated userId`. Violations return HTTP 403.
- **AUTH-D-003** A doctor MAY record visit summaries only for appointments where `appointment.doctorId == authenticated userId`. Violations return HTTP 403.
- **AUTH-D-004** A doctor MAY read patient profile and document data ONLY for patients who (a) have an appointment booked with this doctor AND (b) for documents specifically, have an explicit active share grant to this doctor. Otherwise HTTP 403 (or 404 for direct doc-id access, per EH-D-004).
- **AUTH-D-005** `GET /slots` is readable by any authenticated user (patient or doctor) so patients can discover availability.

## Acceptance Criteria
- [ ] **AC-D-001** Given an authenticated doctor, when the doctor sends `GET /doctors/me/profile`, then the server returns HTTP 200 with a body containing `firstName`, `lastName`, and `specialization`.
- [ ] **AC-D-002** Given an authenticated doctor, when the doctor sends `PUT /doctors/me/profile` with a valid `{firstName, lastName, specialization}` payload, then the server persists the update and returns HTTP 200 with the updated profile.
- [ ] **AC-D-003** Given an authenticated doctor, when the doctor sends `POST /doctors/me/slots` with valid `startsAt` (in the future) and `endsAt` timestamps that do not overlap any existing slot of theirs, then the server creates a slot bound to the doctor's `userId` and returns HTTP 201 with the slot descriptor.
- [ ] **AC-D-004** Given an authenticated doctor with an existing slot from `10:00–11:00`, when the doctor sends `POST /doctors/me/slots` for `10:30–11:30`, then the server returns HTTP 409 `{"error":"SLOT_OVERLAP"}` and persists no new slot.
- [ ] **AC-D-005** Given a doctor with a slot from `10:00–11:00`, when the doctor sends `POST /doctors/me/slots` for `11:00–12:00` (back-to-back, no overlap), then the server returns HTTP 201.
- [ ] **AC-D-006** Given a `POST /doctors/me/slots` body with `endsAt <= startsAt`, when the request is processed, then the server returns HTTP 422 `{"error":"INVALID_SLOT_RANGE"}`.
- [ ] **AC-D-007** Given a `POST /doctors/me/slots` body with a duration of 3 minutes, when the request is processed, then the server returns HTTP 422 `{"error":"INVALID_SLOT_RANGE"}`.
- [ ] **AC-D-008** Given an authenticated user (patient or doctor) and a doctorId with published slots in a date window, when they send `GET /slots?doctorId=doc-A&from=2026-05-08T00:00:00Z&to=2026-05-15T00:00:00Z`, then the server returns HTTP 200 with an array of that doctor's slots within the window.
- [ ] **AC-D-009** Given a doctor with no slots in the requested window, when `GET /slots` is called, then the server returns HTTP 200 with `[]`.
- [ ] **AC-D-010** Given an authenticated doctor with at least one booked appointment, when the doctor sends `GET /doctors/me/appointments`, then the server returns HTTP 200 with an array of appointments where each entry has `doctorId` equal to the doctor's `userId`.
- [ ] **AC-D-011** Given an authenticated doctor whose patient has an active share grant for `documentId='doc-1'`, when the doctor retrieves that patient's context through their owned appointment, then the server returns HTTP 200 including `doc-1` in the documents array along with the patient's health profile.
- [ ] **AC-D-012** Given an authenticated doctor whose patient has revoked all document shares, when the doctor retrieves that patient's context, then the server returns HTTP 200 with the profile and `documents: []`.
- [ ] **AC-D-013** Given an authenticated doctor with `appointmentId='appt-1'` in status `BOOKED` and assigned to that doctor, when the doctor sends `POST /appointments/appt-1/visit-summary` with valid `diagnosis`, `recommendations`, `prescribedMedications[]`, and `testReferrals[]`, then the appointment status transitions to `COMPLETED` and the server returns HTTP 201 with the persisted summary linked to `appointmentId='appt-1'`.
- [ ] **AC-D-014** Given an appointment already in status `COMPLETED`, when a doctor sends `POST /appointments/{id}/visit-summary` again, then the server returns HTTP 409 `{"error":"VISIT_ALREADY_FINALIZED"}` and the existing summary is unchanged.
- [ ] **AC-D-015** Given a `POST /appointments/{id}/visit-summary` body with empty `diagnosis`, when the request is processed, then the server returns HTTP 422 `{"error":"VALIDATION_ERROR"}`.
- [ ] **AC-D-016** Given a doctor `dr-A` and an appointment owned by doctor `dr-B`, when `dr-A` calls `POST /appointments/{appointmentBId}/visit-summary`, then the server returns HTTP 403 `{"error":"FORBIDDEN"}`.
- [ ] **AC-D-017** Given a `patient` token, when the client calls `POST /doctors/me/slots`, then the server returns HTTP 403 `{"error":"FORBIDDEN"}` (enforced by `requireRole('doctor')` from the auth slice).

## Definition of Done
- [ ] All Acceptance Criteria above pass against a freshly booted local environment with auth-slice seed data.
- [ ] Database schema includes tables/columns for: `doctor_profile`, `slot` (with overlap detection), `appointment` (with `status` enum), `visit_summary` (linked to appointment).
- [ ] All endpoints are wired behind the JWT verification middleware and `requireRole('doctor')` middleware from the auth slice (except `GET /slots`, which only requires authentication).
- [ ] Slot overlap detection is enforced at both the application layer AND a database-level constraint (e.g., exclusion constraint or transactional check) to survive concurrent inserts.
- [ ] Visit-summary write is wrapped in a single transaction with the appointment status update.
- [ ] Unit tests cover: profile read/update, slot creation success, slot overlap rejection, slot duration validation, slot in past validation, listing slots in window, listing booked appointments, patient-context with and without shares, visit summary success, visit summary on already-completed appointment, cross-doctor access denial, role-gate denial.
- [ ] At least one integration test exercises the full doctor flow against a real database: log in as seeded doctor → publish slot → (test fixture creates a booking) → fetch appointments → fetch patient context → record visit summary → verify status transitions to `COMPLETED`.
- [ ] Structured JSON request logs are visible on stdout for every endpoint in this slice.
- [ ] OpenAPI / route documentation is updated for all endpoints introduced here.
- [ ] Code reviewed and merged.
