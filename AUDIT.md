> OUTDATED HISTORICAL RECORD — This Phase 1 audit predates the Neon migration and is retained for traceability. It is not the current security or architecture specification.

> OUTDATED HISTORICAL RECORD — This Phase 1 audit predates the Neon migration and is retained for traceability. It is not the current security or architecture specification.

# Phase 1 Audit — EOTC Sunday School Member Registration

Status: audit only. No application code, configuration, dependencies, or data were changed. Three independent GPT reviewers inspected the repository as Architecture/Database, Security, and QA/Performance/Mobile specialists.

## Executive summary

The repository is a Next.js/React/TypeScript UI prototype. The eight-step registration workflow, existing fields, reference options, custom-option flow, Ethiopian date picker, draft restore/clear, receipt, admin filters, moderation, and CSV export are represented in the UI. The only persistence implementation is browser `localStorage`; the admin gate is a client-side `sessionStorage` flag. There is no Supabase/Postgres schema, Auth, RLS, private Storage integration, server API, migration, audit log, test suite, or load-test harness.

Do not collect real member personal data with the current implementation. The first implementation gate is requirements confirmation, followed by the server-side Supabase trust boundary.

## Scope and verified facts

- App Router pages are `/`, `/register`, and `/admin`: `app/page.tsx:17-27`, `app/register/page.tsx:1-4`, `app/admin/page.tsx:1-4`.
- The intended data-access abstraction is `MemberRepository`: `lib/types.ts:213-232`.
- The only repository implementation is `MockMemberRepository`, backed by browser storage: `lib/repository.ts:88-105`, `lib/repository.ts:211-562`.
- Drafts are auto-saved in the browser: `components/RegistrationWizard.tsx:72-97`, `lib/repository.ts:225-237`.
- Submissions are normalized and written to local storage only: `components/RegistrationWizard.tsx:182-208`, `lib/repository.ts:246-350`.
- Admin listing, filtering, statistics, updates, custom-option moderation, and export use the same browser data: `lib/repository.ts:353-562`.
- The admin “login” accepts any email and sets a session flag: `components/AdminConsole.tsx:303-319`.
- Existing fields/options/features to preserve are documented by the types and wizard: account, personal, address, repeating education/spiritual/professional records, Gubae RSVP and contacts, consent, uploads, draft workflow, receipt/print, admin review, custom-option moderation, and CSV export. Custom values are intentionally allowed only for the seven fields in `lib/reference-data.ts:40-70`.
- The public reference HTML says it is visual-only and marks Professional fields as unverified: `public/assets/aistudio/member-registration-reference_5fd3d9a6.html:6-7`, `:659-660`.
- No `.git` directory, `AGENTS.md`, or `PROJECT_STATUS.md` was found at the workspace root. `git status` therefore could not run; no baseline/diff review was possible.

## Verification results

| Check | Result |
|---|---|
| `pnpm exec tsc --noEmit --incremental false` | Passed |
| `pnpm build` | Passed; six static pages generated. Next skipped linting during build. |
| `pnpm lint` | Failed: `hooks/use-mobile.ts:14` (`react-hooks/set-state-in-effect`); warnings at `components/RegistrationWizard.tsx:622` and `components/AdminConsole.tsx:1056` for raw `<img>`. |
| Automated tests | Not available; `package.json:5-10` has no test script and no test/spec/load-test files were found. |
| Browser/mobile E2E | Not run; no browser test harness is configured. |
| Supabase/RLS/storage/backup verification | Not applicable; no backend implementation exists. |

## Findings

Each finding includes the current evidence, production risk, and the recommended fix. “Critical” means the system must not collect real data until corrected.

### Critical

#### C-01 — No real registration backend or shared source of truth

- Evidence: `lib/repository.ts:88-105`, `lib/repository.ts:246-350`.
- Risk: A submission exists only in one browser profile. Staff on another device cannot see it; data can be lost, tampered with, or exhausted by browser quota.
- Fix: Add Next.js server routes/Server Actions using a server-only Supabase client. Persist members and related rows in Postgres; keep the mock adapter isolated to an explicit demo mode.

#### C-02 — Admin access is not authentication or authorization

- Evidence: `app/admin/page.tsx:1-4`; `components/AdminConsole.tsx:110-117`, `:303-319`.
- Risk: Anyone can set the `sessionStorage` flag, enter any email, view/modify/export member data, and moderate options. There is no actor identity or server guard.
- Fix: Use Supabase Auth with invite-only staff accounts, MFA, server-side route checks, role checks on every query/mutation/export/signed URL, and RLS on every table and storage object.

#### C-03 — Member PII and previews are stored as plaintext browser data

- Evidence: `lib/repository.ts:20-22`, `:88-105`, `:225-237`, `:345-348`; `components/RegistrationWizard.tsx:85-97`; `lib/media.ts:154-189`, `:269-278`.
- Risk: Names, phones, addresses, emergency contacts, professional data, and image previews are exposed to shared devices, browser extensions, backups, and storage tampering. `clearDraft()` does not clear submitted mock records.
- Fix: Store production records in Postgres and files in private Storage. Keep only minimal, short-lived draft state client-side or use a protected server draft token. Define retention, correction, deletion, and abandoned-upload cleanup policies.

#### C-04 — All trust-critical validation is client-side

- Evidence: `components/RegistrationWizard.tsx:182-194`; `lib/validation.ts:459-478`.
- Risk: A crafted request or modified local draft can bypass required fields, enums, lengths, date rules, consent, nested-record validation, and file checks.
- Fix: Validate the complete payload at the server boundary with a strict schema and database constraints. Generate ownership IDs and timestamps server-side. Never trust `RegistrationDraft` from the browser.

#### C-05 — No RLS, transaction boundary, or server ownership model exists

- Evidence: no server data-access/API/migration files; `SECURITY.md:37-44` is only a future checklist.
- Risk: A direct client-to-Supabase implementation could expose member data or a service key and could leave partial related records.
- Fix: Use server-only Supabase clients, RLS on all tables/storage objects, least-privilege policies, and one database transaction for member plus related rows and audit event. Never expose `service_role` in `NEXT_PUBLIC_*`.

### High

#### H-01 — Reference numbers are not concurrency-safe or database-sequenced

- Evidence: `lib/repository.ts:250-252`; manual document duplicate check at `:427-434`.
- Risk: `members.length + 1` collides across browsers, tabs, deletions, and concurrent submissions. Document assignment is not protected by a database unique constraint.
- Fix: Confirm the required visible format, then allocate reference/document numbers with a Postgres sequence or locked counter inside a transaction and enforce uniqueness. Keep document number nullable until authorized assignment if that remains the business rule.

#### H-02 — Submission has no idempotency key

- Evidence: `lib/types.ts:223`; `components/RegistrationWizard.tsx:182-207`; `lib/repository.ts:246-350`.
- Risk: Refreshes, retries, or network timeouts can create duplicate members.
- Fix: Send a client-generated submission UUID plus request hash, enforce a unique idempotency key, and return the original result for a safe retry.

#### H-03 — Optimistic locking is only a local timestamp comparison

- Evidence: `lib/repository.ts:415-447`; custom-option moderation at `:450-550` has no expected-version check.
- Risk: Concurrent staff updates can overwrite each other silently, especially moderation versus status/document updates.
- Fix: Add `version bigint NOT NULL`, update atomically with `WHERE id = ? AND version = ?`, increment version, return a conflict on zero rows, and apply the same guard to custom-option actions.

#### H-04 — Required private upload workflow is not implemented and current limits conflict with requirements

- Evidence: `lib/media.ts:105-151`, `:154-189`, `:196-279`; `lib/reference-data.ts:14`.
- Risk: No bytes are uploaded, no private buckets or signed URLs exist, and browser-only magic-byte checks are not a server control. Forms allow 10 MB globally instead of PDF max 4 MB/image form about 1 MB; photo output is not enforced at about 300 KB; compression only estimates size after one `canvas.toDataURL()` call.
- Fix: Implement server/Edge upload processing with real-file-type validation, final byte-size checks, image resize/compression with retry/failure handling, PDF max 4 MB, form-image target about 1 MB with readability preview, private UUID object paths, malware/scan status, orphan cleanup, and 5–15 minute signed URLs.

#### H-05 — No rate limiting, CSRF/origin checks, CAPTCHA/honeypot, or login throttling

- Evidence: `components/RegistrationWizard.tsx:182-207`; `SECURITY.md:54-60`; no server endpoint exists.
- Risk: Public submission and upload abuse can exhaust storage or create spam; a future admin endpoint could be brute-forced or cross-site invoked.
- Fix: Add per-IP and normalized-phone rate limits, login backoff, Turnstile/honeypot where public registration is enabled, Origin/CSRF checks, and server-side request limits.

#### H-06 — No immutable audit log or protected export boundary

- Evidence: `lib/repository.ts:407-558`; `components/AdminConsole.tsx:272-289`; `SECURITY.md:62-70`.
- Risk: Sign-ins, failed access, staff changes, custom-option decisions, signed URLs, and CSV exports cannot be attributed or investigated. CSV contains broad PII.
- Fix: Add append-only `audit_log` with actor, action, target, request ID, timestamp, and redacted changed-field summary. Authorize export server-side, log it, and consider streaming/filtered exports.

#### H-07 — Final submission omits repeating-record validation

- Evidence: `lib/validation.ts:459-478` validates steps 1, 2, 3, 7, and consent only; entry validators are at `:283-425`.
- Risk: Modified/stale drafts can contain malformed education, spiritual, or professional entries and dates.
- Fix: Revalidate every child array on submit at both server and database boundaries; enforce enum and date relationships.

#### H-08 — Mock sample records are mixed with user records

- Evidence: `lib/repository.ts:88-98`; `lib/mock-data.ts:7-275`.
- Risk: Counts, searches, and exports include fake records unless production replacement is complete.
- Fix: Keep seed data behind an explicit development-only flag and exclude it from production queries/exports.

### Medium

#### M-01 — Search, pagination, stats, and export are in-memory

- Evidence: `lib/repository.ts:166-209`, `:353-367`; `components/AdminConsole.tsx:272-284`.
- Risk: Every request loads/filter/sorts the full dataset. The export asks for up to 10,000 rows and is built in browser memory. This does not satisfy 3,000 records plus 20 concurrent staff reliably.
- Fix: Move filtering, counts, search, pagination, and export selection to Postgres. Use stable keyset pagination, indexed filters, controlled exports, and connection pooling/transaction pooler.

#### M-02 — Ethiopian date persistence and cross-field rules are incomplete

- Evidence: `lib/ethiopian-calendar.ts:40-49`; `lib/types.ts:3-7`; `lib/validation.ts:174-191`, `:444-455`.
- Risk: Dates are untyped JSON with generic 1900–2100 validation; storage has no canonical Gregorian date or database consistency check. Birth-after-registration is accepted, and a tampered draft can set family count with `no` attendance.
- Fix: Store validated E.C. components plus canonical Gregorian `date`, enforce round-trip consistency and business ranges server-side, and test Pagume 5/6, leap years, and cross-field rules.

#### M-03 — Approved custom options are stored but not fed back into the wizard

- Evidence: `lib/types.ts:227`; `lib/repository.ts:402-405`; static options passed at `components/RegistrationWizard.tsx:1176-1185`.
- Risk: Staff approval does not reliably improve future selection options, causing repeated custom requests.
- Fix: Define lookup ownership and load active approved values server-side while preserving the seven-field custom-option policy.

#### M-04 — Mobile date picker can create a date without an explicit selection

- Evidence: `components/EthiopianDatePicker.tsx:49-51`, `:67-71`, `:125-128`.
- Risk: Opening an empty mobile picker initializes to `maxYear`, month 1, day 1; tapping Select can store 2019-01-01 E.C. without the user choosing it.
- Fix: Keep null/unselected state, require an explicit valid selection, and disable Apply until selected.

#### M-05 — Overlay accessibility is incomplete

- Evidence: `components/FormField.tsx:33-35`; `components/EthiopianDatePicker.tsx:136-162`, `:220-226`; `components/RecordModal.tsx:27-83`; `components/SearchableCombobox.tsx:165-180`.
- Risk: Date labels point at a wrapper rather than a labelable control; dialogs/comboboxes do not consistently trap or restore focus or mark the background inert.
- Fix: Connect labels to actual controls, add initial/return focus, focus trapping, `aria-labelledby`, modal semantics, and inert background behavior.

#### M-06 — Rapid admin filter changes can apply stale responses

- Evidence: `components/AdminConsole.tsx:143-167`.
- Risk: With real network latency, an older request can overwrite the result for a newer filter/search state.
- Fix: Debounce search and use cancellation or a request sequence token before applying results.

#### M-07 — Draft schema, errors, and observability are incomplete

- Evidence: `lib/repository.ts:212-223` only checks `id` and `account`; draft write errors are swallowed at `:230-235`; export has no `try/catch` at `components/AdminConsole.tsx:272-289`.
- Risk: Stale/malformed drafts can crash after a deployment; quota and export failures are invisible; there is no error monitoring or telemetry.
- Fix: Version and parse drafts with migration/reset behavior, surface failures, add structured redacted error monitoring, and never log personal data.

#### M-08 — CSP is permissive for production PII

- Evidence: `next.config.ts:24-50` allows `'unsafe-inline'` and `'unsafe-eval'` and omits `frame-ancestors`/`X-Frame-Options`.
- Risk: Weaker XSS containment and clickjacking protection.
- Fix: Use nonce/hash-based CSP, remove `unsafe-eval`, add explicit framing protection after preview embedding is no longer required, and add only the required Supabase origin.

### Low

#### L-01 — Lint is not a release gate and dependency versions drift

- Evidence: `next.config.ts:5-7` ignores ESLint during builds; `package.json:20` uses Next 15 while `package.json:33` uses `eslint-config-next` 16.
- Risk: CI can ship lint failures and incompatible tooling; unused `@google/genai` and `firebase-tools` add maintenance/supply-chain surface.
- Fix: Align compatible versions, remove unused dependencies after confirmation, and require lint to pass in CI/build release gates.

#### L-02 — Raw `<img>` previews bypass Next optimization

- Evidence: `components/RegistrationWizard.tsx:622-626`; `components/AdminConsole.tsx:1056-1060`.
- Risk: Increased client memory/bandwidth. The impact is limited for local data URLs but should be intentional.
- Fix: Document the local-preview exception or use an optimized preview strategy once files move to Storage.

#### L-03 — README and environment template describe the wrong application state

- Evidence: `README.md:5-19`; `.env.example:1-9`.
- Risk: Operators may configure Gemini/AI Studio instead of Supabase, and the setup does not clearly state the mock-only limitation.
- Fix: Replace with project setup, Supabase environment separation, required checks, and an explicit no-real-data warning.

## Proposed target architecture

Keep the existing UI and field/option behavior, but establish these layers:

1. **UI layer** — existing wizard/admin components, Amharic text unchanged, no service key, no direct database writes.
2. **Validation layer** — shared TypeScript schemas for client hints and server enforcement; validate enums, lengths, Unicode controls, E.C. dates, cross-field rules, nested records, consent version, and upload metadata.
3. **Service layer** — server-only registration, member search, admin mutation, custom-option moderation, export, and signed-URL services. Each service authenticates the request, authorizes the role, applies rate limits, and writes an audit event.
4. **Data-access layer** — Supabase server client with parameterized queries/RPCs, transactions, RLS, stable pagination, and no service key in browser code.
5. **Storage layer** — private `member-photos` and `member-forms` buckets; staged UUID paths, server processing/scanning, file metadata rows, signed URLs only.
6. **Operations** — structured redacted error monitoring, daily database backups plus PITR, encrypted Storage backup/replication, quarterly restore drills, documented RPO/RTO, and staging load/security tests.

For approximately 3,000 members and 20 concurrent staff, Supabase Postgres is sufficient if queries are indexed and paginated. Use the Supabase transaction pooler for server connections; do not create unbounded per-request pools.

## Proposed normalized database schema

All tables use UUID primary keys generated by Postgres, UTC `timestamptz` audit timestamps, database-owned `created_at`/`updated_at`, foreign keys, checks, and indexes. Related rows are written in one transaction.

### `members`

`id`, unique `submission_id` idempotency key, unique `reference_code`, nullable unique `document_number`, names, email, normalized/display phone, lookup FKs for rank/gender/marital status/registration type/status/membership type, baptism fields, E.C. and Gregorian birth/registration date columns, consent timestamp/version, `submitted_at`, `version bigint default 1`, `created_by_user_id`, and `source` (`staff`/`self_registration`). Status defaults to `Inactive`; document number and membership type remain null until authorized assignment if that is confirmed.

### `addresses`

One current row per member: `member_id` unique FK, country, city/sub-city lookup IDs or text values, unverified flags, woreda, sefer, house number, timestamps, and version.

### `education`

Many rows per member: level lookup, field/institution lookup or text plus unverified flags, E.C./Gregorian start/end dates, `till_present`, `sort_order`, FKs, and date-order checks.

### `spiritual_education`

Many rows per member: spiritual education/place/granted-by lookup or text plus unverified flags, E.C./Gregorian start/end dates, `sort_order`, FKs, and date-order checks.

### `professional`

Many rows per member: occupation, employer, role, work location, E.C./Gregorian start/end dates, `currently_working`, `sort_order`, and the invariant that current work has no end date. Professional fields require business confirmation because the reference HTML marks them as estimated.

### `contacts`

Many rows per member for `confessor`, `emergency`, `secondary_phone`, and `gubae_former_member`, with optional name/relationship, normalized/display phone, `sort_order`, and optional RSVP FK. Do not make phone unique; families may share a number.

### `gubae_rsvp`

One row per member with constrained `will_attend` (`yes`, `no`, `not_sure`), `family_members_count` check 0–50, timestamps, and version. Confirm whether `no` must force count to zero.

### `lookups`

UUID, category, stable code, Amharic/English labels, source value, active flag, sort order, and unique case-insensitive `(category, code)`. Seed every current option and keep custom values restricted to the seven existing fields.

### `custom_option_requests`

Member FK, field key, raw/normalized values, constrained status (`unverified`, `approved`, `merged`, `rejected`), merged lookup FK, review note, reviewer, created/reviewed timestamps, and source row/column where needed. Deduplicate pending `(member, field, normalized value)` requests.

### `files`

Member FK, `file_kind` (`photo`/`form`), bucket/path, original filename, detected MIME, final/original sizes, SHA-256, dimensions, scan status, uploader, created/deleted timestamps. Partial unique indexes allow one current photo and one current form per member. Buckets remain private.

### `users`, `roles`, `user_roles`

Use Supabase `auth.users` for identity. Add application user status/display data, stable roles, active role grants, grant actor/time, and MFA-required state. Roles:

- `super_admin`: manage staff accounts, lookups, exports, backup administration/policy.
- `data_entry`: view/search members, enter/edit permitted member data, assign approved verification fields only as authorized, and moderate custom options if confirmed.

Never authorize from user-editable metadata.

### `audit_log`

Append-only UUID rows containing actor, action, target table/ID, request ID, timestamp, and redacted changed-field summary. Log sign-in/sign-out/failures, member create/update, status/document/membership changes, custom-option decisions, signed-URL issuance, and CSV exports. Regular roles cannot update/delete audit rows.

## Database behavior and indexes

- One transaction for member, address, child records, contacts, RSVP, custom-option requests, file metadata, and audit event. File bytes are staged/scanned outside the DB transaction, then linked atomically; clean orphaned staged objects.
- Use a sequence/locked counter for document/reference allocation and unique constraints for both.
- Use `version` compare-and-swap for staff edits.
- Warn staff about likely duplicates using normalized name + birth date, or normalized phone; do not make phone unique and do not disclose duplicate details to anonymous users.
- Add indexes for status, registration type/year, Gubae attendance, normalized phone, reference/document number, FK columns, and stable `(submitted_at DESC, id DESC)` pagination. Use a normalized search column or scoped `pg_trgm` indexes for staff search.
- Use server-side pagination and controlled/streamed exports; never fetch all PII into the browser by default.

## Security and RLS model

- Anonymous users have no member/contact `SELECT`, `UPDATE`, or `DELETE` access.
- Public self-registration, if enabled, calls only a validated server endpoint and forces `Inactive`, null document number, and null membership type.
- Authenticated active staff can read only through active-role policies. `data_entry` receives the minimum allowed mutations; `super_admin` manages roles/lookups/exports.
- RLS is enabled on every application table and Storage object. Private buckets require active staff authorization and UUID member paths.
- Service key exists only on the server. All state-changing endpoints validate Origin/CSRF, rate-limit, and audit.

## Staff entry versus member self-registration

### Staff-authenticated entry

Require Supabase Auth before the wizard, record `created_by_user_id`, show duplicate candidates to staff, allow role-dependent edits, and expose document/membership/status assignment only through authorized server operations. All staff changes use optimistic versions and audit events.

### Member self-registration

The current public wizard behaves like anonymous self-registration. If retained, use server-validated insert-only behavior, short-lived server drafts instead of PII in `localStorage`, consent versioning, rate limiting, CAPTCHA/honeypot, Origin checks, idempotency, and a generic non-sensitive confirmation. Never grant anonymous read/update/delete or reveal whether a duplicate exists. If members must later view/correct records, add verified email/phone OTP or Supabase Auth with separate member policies and a staff-mediated correction path.

## Phased implementation plan

### Phase 0 — Requirements and status baseline

Confirm document-number format/allocation, staff-only vs public registration, duplicate policy, final Professional fields, consent/retention/deletion rules, Gubae count invariant, and whether members need a claim/status flow. Create `PROJECT_STATUS.md` if the project adopts that convention.

Acceptance: signed field/role/numbering decisions; no production data collection.

### Phase 1 — Supabase foundation

Configure isolated local/staging/production environments and server-only secrets. Create migration baseline, extensions, lookup seeds, role helpers, RLS scaffolding, private buckets, backup/PITR settings, and restore procedure.

Checks: clean migration, seed counts match source options, anonymous access denied, backup restore works in staging.

### Phase 2 — Schema/security

Create normalized tables, FKs, checks, indexes, sequences, version columns, idempotency constraints, audit log, storage policies, and role tests.

Checks: permission matrix for anonymous/data-entry/super-admin; no service key in client bundle; audit append-only.

### Phase 3 — Server registration pipeline

Add strict server validation, transactionally save all related rows, generate IDs/timestamps/numbers server-side, implement idempotency and duplicate warnings, and keep the eight-step UI unchanged.

Checks: valid submit, tampered payload rejection, retry returns same record, rollback leaves no partial rows, concurrent submissions produce no duplicate numbers.

### Phase 4 — File pipeline

Add staged private uploads, server real-type checks, image processing, PDF/image limits, preview confirmation, scan status, signed URLs, and orphan cleanup.

Checks: spoofed extension/magic bytes, 10 MB pre-compression images, photo about 300 KB final target, form image about 1 MB readable, PDF max 4 MB, failed compression rejection, expired URL, unauthorized download denial.

### Phase 5 — Staff console

Replace demo gate with Auth/MFA and server role checks. Move search/stats/pagination/moderation/updates/exports to server services. Add conflict UI and audit events.

Checks: unauthorized route/mutation denial, role matrix, concurrent edit conflict, export scope/logging, custom-option approval propagation.

### Phase 6 — Production verification

Seed 3,000 fake records, simulate at least 20 concurrent users, measure p50/p95 latency/error rate/memory/database load, run accessibility/mobile E2E at 360×800, 390×844, 768px, and desktop sizes, run security/dependency scans, and complete database/Storage restore drills with checksums and permissions.

Release gate: all Critical/High findings resolved, lint/tests/build pass, no personal data in logs, backup restore verified, and operational owner/RPO/RTO documented.

## Acceptance-test matrix for implementation

| Area | Acceptance criterion |
|---|---|
| Fields/options | All existing fields, eight steps, Amharic text, 117 education fields, 152 institutions, 45 spiritual teachers, zero sub-city presets, and seven custom-option fields remain available. |
| Auth/RLS | Anonymous cannot read/update/delete members; data-entry and super-admin permissions are distinct and tested. |
| Validation | Server rejects malformed/tampered fields, enums, dates, nested rows, consent, file metadata, and invalid cross-field relationships. |
| Concurrency | 20+ users produce no lost updates or duplicate numbers; stale version returns a visible conflict. |
| Idempotency/duplicates | Same key returns one record; likely duplicates warn without making phone unique. |
| Uploads | Real type, final size, compression, scan status, private path, signed URL expiry, and unauthorized download behavior are tested. |
| Search/performance | 3,000 records use indexed server search/keyset pagination and controlled exports within agreed p95 targets. |
| Accessibility/mobile | Labels, focus order/traps/restoration, keyboard combobox/date flows, errors, responsive layouts, and Amharic rendering pass at target sizes. |
| Observability | Failures are visible and diagnostically traceable without personal data in logs; audit events cover all sensitive operations. |
| Recovery | Database and private-file backups restore in staging with verified row counts, checksums, relationships, permissions, and documented RPO/RTO. |

## Open questions and limitations

1. Exact document-number format and whether it is generated or manually assigned are unspecified.
2. Professional fields are marked unverified in the source reference.
3. It is not confirmed whether members self-register, staff enter all records, or both flows are required.
4. Duplicate merge/rejection policy and member correction/deletion policy are unspecified.
5. Consent wording/version, retention period, and backup RPO/RTO are unspecified.
6. There is no Git history, migration history, Supabase project, runtime configuration, or production dataset to inspect.

## Phase 1 decision

Audit complete. Implementation is intentionally paused pending your approval and resolution of the Phase 0 questions above. No application code was changed.
