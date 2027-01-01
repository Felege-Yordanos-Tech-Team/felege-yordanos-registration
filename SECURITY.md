# Security & Production Readiness Guide (Neon Postgres + Neon Object Storage)

This application is currently a **UI-only prototype using mock data stored in the browser (`localStorage` / `sessionStorage`)**. It does **not** connect to a real database, does **not** enforce real authentication, and must **not** be used to collect real personal information until the checklist below is completed with **Supabase (Postgres + Auth + private Storage)**.

---

## Current implementation boundary

- Supabase Auth remains the existing identity provider and is not migrated in this task.
- Neon Postgres stores member data and file metadata. Neon Object Storage stores private photo and form bytes.
- The older Supabase checklist below is retained as historical context; the active controls are documented in the Neon migration sections.

## 1. Protections Already Active in This UI Prototype

- Strict client-side input validation with centralized length limits (`FIELD_LIMITS`) and control/bidi-override stripping that **preserves all Amharic/Ge'ez characters and punctuation verbatim**.
- Ethiopian phone format validation (`+2519`, `+2517`, `09`, `07`).
- Content-based file verification (magic-byte checks) for PDF (`%PDF-`), PNG, and JPEG uploads; SVG/HTML disguised as images are rejected. Current server limits are 10 MB photo input, 1 MB form input, and approximately 300 KB final photos.
- No raw HTML injection (`dangerouslySetInnerHTML`, `innerHTML`, `document.write`) and strict raster-only data URL validation before image rendering.
- No hardcoded secrets, API keys, or admin passwords in client code.
- No logging of personal member data to the browser console.
- Hardened CSV export: UTF-8 BOM for Amharic display in Excel, formula-injection neutralization on text cells, and strict digit/`+`-only phone text formulas (`="09..."` / `="+251..."`).
- Preview-compatible HTTP security headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`, `Cross-Origin-Opener-Policy`, baseline CSP).
- Admin route (`/admin`) unlinked from public pages and clearly labeled as a **Demo / UI-only login**.

---

## 2. Mandatory Supabase Checklist Before Real Use

### A. Server-Side Validation (Never Trust Browser Input)
- Mirror every `FIELD_LIMITS` cap, required field, enum value (gender, marital status, membership type, status, registration type, Gubae attendance), and Ethiopian phone regex inside **Postgres `CHECK` constraints** and/or a **Supabase Edge Function / Next.js Route Handler** using a strict schema validator (e.g., Zod).
- Validate Ethiopian Calendar date bounds (birth year `1920–2019 E.C.`, registration year `1972–2019 E.C.`, leap-year `ጳጉሜ 6`) on the server before storing both the E.C. fields and the canonical ISO Gregorian `date` column.
- Strip ASCII control characters and bidi override characters server-side **without stripping or normalizing away Ethiopic Unicode blocks**.
- Enforce `UNIQUE` constraint on `document_number` (when non-null) and use optimistic concurrency checks (`updated_at` timestamp matching) on admin updates so **20+ concurrent users/admins** cannot overwrite each other's changes silently.

### B. Real Admin Login & Roles (Replace Demo Gate)
- Remove the demo `sessionStorage` gate in `/admin` immediately before real deployment.
- Enable **Supabase Auth** (email + strong password, **invite-only** admin signup disabled publicly). MFA is currently an accepted risk; see the active Neon migration controls below.
- Store admin roles in a dedicated `admin_users` table (or signed JWT app_metadata claims — never user-editable `user_metadata`):
  - `super_admin`: Manage admin accounts, exports, backups, and global reference options.
  - `verifier`: View members, assign document numbers/membership types, set `Active`/`Inactive`, approve/merge/reject unverified custom options.
- Verify the caller's session and role **on the server** for every admin page request, mutation, export, and signed-URL request.

### C. Row Level Security (RLS)
- Enable RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`) on **every** table (`members`, `education_entries`, `spiritual_entries`, `professional_entries`, `gubae_contacts`, `custom_options`, `reference_options`, `audit_logs`).
- Public / anonymous visitors:
  - **ZERO `SELECT`, `UPDATE`, or `DELETE` access** on any member or contact table.
  - Submit registrations exclusively through a validated server endpoint or Edge Function using the service role key (or strictly scoped `INSERT`-only policy that forces `status = 'Inactive'`, `document_number = NULL`, and `membership_type = NULL`).
- Authenticated verified admins only:
  - `SELECT` / `UPDATE` scoped to verified role membership (`EXISTS (SELECT 1 FROM admin_users WHERE user_id = auth.uid() AND active = true)`).
- Never expose the Supabase `service_role` key to browser code (`NEXT_PUBLIC_*`).

### D. Private File Storage
- Create **private** Supabase Storage buckets (`member-photos`, `member-forms`) with **public access disabled**.
- Enforce server-side file-size limits: approximately 300 KB final JPEG photos and 1 MB for PDF/image forms.
- Store objects under non-guessable UUID paths: `members/{member_uuid}/photo.jpg` and `members/{member_uuid}/form.{pdf|png|jpg}`.
- Re-verify magic bytes (and optionally run malware/antivirus scanning) inside an upload handler before accepting the file.
- Serve photos and uploaded forms to authenticated admins **only** via short-lived signed URLs (e.g., 5–15 minutes expiry).

### E. Rate Limiting
- Rate-limit public registration submissions and file upload endpoints per IP address and per normalized phone number (e.g., via Upstash Redis, Cloudflare WAF, or Supabase Edge Function limiter) to prevent flooding and storage exhaustion.

### Neon migration controls

- Neon Postgres is the system of record. The application connects with the restricted `app_runtime` role, never the database owner, and sets `app.user_id` inside every transaction before querying application tables.
- RLS is forced on application tables. Neon Object Storage buckets are private; the browser receives only short-lived presigned URLs after the server authorizes the corresponding `member_files` row.
- Login attempts are rate-limited in Neon Postgres to five attempts per email/IP key per 15-minute window, with a 15-minute block. Neon Object Storage may additionally return `503 SlowDown` during heavy use; callers must back off.

### Accepted risk: MFA temporarily disabled

The current staff access policy does not require MFA for `super_admin`. Access still requires a valid Supabase Auth session plus an active row in the Neon `staff_profiles` table and an active `user_roles` row. This is an accepted risk until an approved MFA provider and enrollment/recovery process are selected. `super_admin` actions remain server-authorized and RLS-protected.

### Storage capacity warning

The application treats 5,000,000,000 bytes as the Free Object Storage budget and returns a warning to `super_admin` at 80% usage. The value is calculated from active `member_files` metadata and must be reconciled with Neon’s project-level Object Storage usage dashboard during operations.
- Rate-limit `/admin` login attempts and enable account lockout / exponential backoff on repeated failures.

### F. Spam & Abuse Protection
- Add **Cloudflare Turnstile** (or hCaptcha) verification on the Step 8 Submit endpoint before accepting a real registration.
- Include a hidden honeypot field rejected silently on the server.
- Validate `Origin` / CSRF protections on all state-changing endpoints.

### G. Immutable Audit Log
- Create an append-only `audit_logs` table (no `UPDATE`/`DELETE` policies for regular admins) recording:
  - `actor_user_id`, `action`, `target_table`, `target_id`, timestamp, and summary of changed fields (without duplicating sensitive raw documents).
- Log every:
  - Admin sign-in / sign-out and failed access attempt.
  - Status change (`Inactive` → `Active` or vice versa), document number assignment, and membership type change.
  - Custom option `approve`, `merge`, or `reject` decision.
  - CSV export (who exported how many rows and which filter was active).

### H. Backups, Encryption & Data Retention
- Enable **automated daily Postgres backups** and **Point-in-Time Recovery (PITR)** on Supabase; perform a quarterly restore drill into a staging database to verify backups actually recover cleanly.
- Back up private Storage buckets on a matching schedule (or replicate to encrypted off-site object storage).
- Document a retention and privacy policy covering:
  - Consent text and member right to request correction or deletion.
  - Automatic cleanup of abandoned upload objects that are never linked to a submitted member record.
  - Safe handling of downloaded CSV files containing personal phone numbers and addresses (encrypt or delete local spreadsheets after use).
- Switch CSP `script-src` from `'unsafe-inline' 'unsafe-eval'` to strict nonce-based headers in production hosting where Next.js runs in production mode (`next start`).
- Enable `frame-ancestors 'none'` / `X-Frame-Options: DENY` in production hosting once the app runs standalone outside an embedded preview iframe.
