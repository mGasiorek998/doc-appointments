# MedBridge — Auth Feature Specification

## Summary
This specification covers the authentication foundation of MedBridge: a predefined (seeded) user database and a login endpoint that issues signed JWTs for both `patient` and `doctor` roles. It is the prerequisite for every other feature in the system — every authenticated endpoint (patient profile, slot management, appointments, visit summaries, etc.) relies on the JWT issued here for identity and role-based authorization. No self-service signup is in scope; users are inserted at deploy time via a seed script so the prototype is demoable from a clean install.

## Description
The auth slice provides:
1. A deterministic seed mechanism that inserts a fixed set of patients and doctors (with hashed passwords) into the user table whenever the application boots against an empty database.
2. A single `POST /auth/login` endpoint that validates credentials, issues a JWT (`userId`, `role`, 24h expiry), and returns clean, predictable error bodies.
3. Cross-cutting authentication and authorization middleware that every other feature consumes: bearer-token verification, role gating, and standardized 401/403/400 responses.

It does **not** include role-specific business logic — slot management, profile management, document uploads, etc. live in the Doctor and Patient specs and assume this slice is already running.

## Dependencies
- **Upstream:** none. This is the foundational slice.
- **Downstream:** `doctor.spec.md`, `patient.spec.md` — both consume the JWT and the auth/role middleware defined here.

## Functional Requirements
1. **FR-A-001** The system SHALL ship a deterministic seed routine that, on application startup against an empty user table, inserts a fixed set of users covering both roles: at minimum 5 patients and 3 doctors, each with a stable email, a bcrypt-hashed password, and a role. The seed MUST be idempotent — re-running it against an already-seeded database MUST NOT create duplicates or change existing records.
2. **FR-A-002** The system SHALL expose `POST /auth/login` accepting JSON body `{email, password}`, validating credentials against the seeded user database, and returning HTTP 200 with `{token, userId, role}` where `token` is a signed JWT containing `userId` and `role` (`patient`|`doctor`) with a 24-hour expiry.
3. **FR-A-003** The system SHALL reject `POST /auth/login` requests with unknown email or wrong password using HTTP 401 and body `{"error":"INVALID_CREDENTIALS"}`. The response MUST be identical for unknown-email and wrong-password to avoid user enumeration.
4. **FR-A-004** The system SHALL provide a reusable JWT-verification middleware that all downstream feature endpoints use. The middleware MUST extract `userId` and `role` from the bearer token, attach them to the request context, and reject missing/invalid/expired tokens with HTTP 401 `{"error":"UNAUTHENTICATED"}`.
5. **FR-A-005** The system SHALL provide a reusable role-gate middleware (`requireRole('patient'|'doctor')`) that downstream feature endpoints use to restrict actions by role, returning HTTP 403 `{"error":"FORBIDDEN"}` on mismatch.
6. **FR-A-006** The system SHALL document the seeded credentials (email + plaintext password) in a developer-facing README section so the prototype is demoable without database inspection.

## Non-Functional Requirements
- **NFR-A-001** `POST /auth/login` SHALL respond in under 300 ms at p95 on a developer laptop with the seeded dataset.
- **NFR-A-002** Passwords MUST be stored as bcrypt hashes (cost factor ≥ 10). Plaintext passwords MUST NOT appear in the database, in logs, or in any HTTP response body.
- **NFR-A-003** The JWT signing secret MUST be loaded from an environment variable (e.g., `JWT_SECRET`); the application MUST fail to boot if the secret is missing or empty.
- **NFR-A-004** The system SHALL emit a structured JSON log (timestamp, level, requestId, userId-or-null, route, statusCode, durationMs) for every `/auth/login` request to stdout. The log MUST NOT include the request password.
- **NFR-A-005** The seed routine MUST complete within 10 seconds on a developer laptop.

## Edge Cases
- **EC-A-001** When the seed routine runs against a database that already contains a subset of seed users (partial state), it MUST insert only the missing users without modifying or deleting existing ones.
- **EC-A-002** When `POST /auth/login` receives an email that exists but with the wrong password, the response MUST be byte-identical (status, body, headers other than `requestId`) to the response for an unknown email — same `INVALID_CREDENTIALS` payload.
- **EC-A-003** When a JWT is presented after its 24-hour expiry, the verification middleware MUST return HTTP 401 `{"error":"UNAUTHENTICATED"}` regardless of how recently the token was issued.
- **EC-A-004** When `Authorization` header is present but does not begin with `Bearer ` (case-insensitive), the middleware MUST treat it as missing and return HTTP 401 `{"error":"UNAUTHENTICATED"}`.

## Validation Rules
- **VR-A-001** `email` on `POST /auth/login` MUST match RFC 5322 basic format and `password` MUST be a non-empty string. Violations return HTTP 422 with `{"error":"VALIDATION_ERROR","fields":{"email":"...","password":"..."}}` listing only the offending fields.
- **VR-A-002** Request body for `POST /auth/login` MUST be valid JSON; malformed JSON returns HTTP 400 `{"error":"MALFORMED_JSON"}` before any handler logic runs.

## Error Handling
- **EH-A-001** Missing/invalid/expired JWT on any protected route → HTTP 401 `{"error":"UNAUTHENTICATED"}`. No business logic executes; no state mutates.
- **EH-A-002** Authenticated user attempts an action outside their role (e.g., a `patient` token calling a `doctor`-only route) → HTTP 403 `{"error":"FORBIDDEN"}`. The action is not performed and an audit log entry is written with `userId`, `role`, and `route`.
- **EH-A-003** Login validation fails → HTTP 422 `{"error":"VALIDATION_ERROR","fields":{...}}`. No DB lookup is performed.
- **EH-A-004** Malformed JSON request body → HTTP 400 `{"error":"MALFORMED_JSON"}`. No handler logic runs.
- **EH-A-005** JWT signing fails (e.g., missing secret detected at runtime) → HTTP 500 `{"error":"INTERNAL_ERROR"}` and a structured error log entry with `requestId`. This MUST NOT occur on a correctly configured deployment because of NFR-A-003.

## Authorization
- **AUTH-A-001** `POST /auth/login` is the only endpoint in this slice and is publicly reachable (no token required).
- **AUTH-A-002** All other features in the system MUST sit behind the JWT-verification middleware defined by FR-A-004; unauthenticated requests MUST never reach business logic.
- **AUTH-A-003** Role-restricted features MUST additionally sit behind the role-gate middleware (FR-A-005). The role claim in the JWT is the single source of truth — handlers MUST NOT re-derive role from the database on every request.

## Acceptance Criteria
- [ ] **AC-A-001** Given a clean database, when the application boots, then the seed routine runs and at least 5 patient users and 3 doctor users are present in the user table with bcrypt-hashed passwords.
- [ ] **AC-A-002** Given an already-seeded database, when the application boots a second time, then no duplicate users are created and no existing user rows are modified.
- [ ] **AC-A-003** Given a seeded patient with valid credentials, when the client sends `POST /auth/login` with that email and password, then the server returns HTTP 200 with a body containing `token`, `userId`, and `role='patient'`, and the `token` is a JWT whose payload includes `userId`, `role='patient'`, and an `exp` claim 24 hours in the future.
- [ ] **AC-A-004** Given a seeded doctor submitting an incorrect password, when the client sends `POST /auth/login`, then the server returns HTTP 401 with body `{"error":"INVALID_CREDENTIALS"}` and no token is issued.
- [ ] **AC-A-005** Given an unknown email submitted to `POST /auth/login`, when the request is processed, then the server returns the same HTTP 401 `{"error":"INVALID_CREDENTIALS"}` body as for a wrong-password case (no user-enumeration leak).
- [ ] **AC-A-006** Given a malformed email (`"not-an-email"`) on `POST /auth/login`, when the request is processed, then the server returns HTTP 422 with `{"error":"VALIDATION_ERROR","fields":{"email":"..."}}` and no DB query is performed.
- [ ] **AC-A-007** Given any protected endpoint registered by a downstream feature, when the client calls it without an `Authorization` header, then the server returns HTTP 401 `{"error":"UNAUTHENTICATED"}` and no business logic executes.
- [ ] **AC-A-008** Given a JWT signed with a different secret, when the client calls a protected endpoint with that token, then the server returns HTTP 401 `{"error":"UNAUTHENTICATED"}`.
- [ ] **AC-A-009** Given a patient token, when the client calls a `doctor`-only route registered behind `requireRole('doctor')`, then the server returns HTTP 403 `{"error":"FORBIDDEN"}` and an audit log entry is written.
- [ ] **AC-A-010** Given the README, when a new developer reads it, then seeded credentials for at least one patient and one doctor are listed and usable verbatim against `POST /auth/login`.

## Definition of Done
- [ ] All Acceptance Criteria above are met and demonstrable via `curl` or an HTTP client against a freshly booted local environment.
- [ ] Seed script is wired into application startup (or a documented `npm run seed` / equivalent invoked by the boot command) and runs idempotently.
- [ ] JWT verification middleware and role-gate middleware are exported as reusable modules consumed by `doctor.spec.md` and `patient.spec.md` implementations.
- [ ] Unit tests cover: successful login, invalid credentials (wrong password), invalid credentials (unknown email), validation errors, expired token rejection, malformed Authorization header, role-gate rejection.
- [ ] At least one integration test boots the app against a clean DB, verifies seed inserts, logs in as a seeded patient, and uses the returned token against a trivial protected endpoint.
- [ ] Structured JSON request logs are visible on stdout for every `/auth/login` call and contain no plaintext passwords.
- [ ] README documents: how to run the seed, the seeded credentials, and how to obtain a token via `POST /auth/login`.
- [ ] `JWT_SECRET` env var is documented in `.env.example` and the app refuses to boot without it.
- [ ] Code reviewed and merged.
