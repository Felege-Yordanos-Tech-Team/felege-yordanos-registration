# ፈለገ ዮርዳኖስ ሰንበት ትምህርት ቤት — Member Registration Portal

Official bilingual (Amharic / English) member registration and administrative directory portal for **Bole Debre Salem Medhanealem, St. John the Baptist & Abune Aregawi Cathedral — Felege Yordanos Sunday School (EOTC)**.

## Features

- **Landing & Staff Authentication (`/`, `/auth/sign-in`)**
  - Staff-only authentication backed by PostgreSQL sessions and scrypt password hashing.
  - Database-enforced login rate limiting (blocks after 3 failed attempts within a 15-minute window).
  - Password visibility toggle and automatic redirect for active sessions.
- **8-Step Member Registration Wizard (`/register`)**
  - Bilingual form covering Account, Personal, Address, Academic Education, Spiritual Education, Professional, Gubae Participation, and Review steps.
  - Interactive **Kenat** Ethiopian Calendar date picker (`kenat`) with leap-year ጳጉሜ support and Gregorian conversion.
  - Strict Ethiopian phone validation (`09XXXXXXXX`, `07XXXXXXXX`, `+2519XXXXXXXX`, `+2517XXXXXXXX`).
  - Searchable comboboxes with custom-entry support. Registration drafts stay in memory and are cleared on refresh.
- **Executive Staff Dashboard (`/admin`)**
  - Collapsible sidebar navigation, live KPI analytics cards, status/Gubae distribution breakdown, and member directory table with profile drawer and CSV export.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling:** Tailwind CSS v4
- **Calendar:** `kenat` (Ethiopian Calendar)
- **Database & Auth:** PostgreSQL (`pg`), local/Neon schema migrations (`db/migrations/`), S3-compatible object storage

## Getting Started

### Prerequisites

- Node.js 18+
- `pnpm`
- PostgreSQL (local Docker or hosted Neon)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env.local` and fill in your database and auth secrets:

```bash
cp .env.example .env.local
```

Key variables:
- `DATABASE_URL` — PostgreSQL runtime connection string
- `RATE_LIMIT_SECRET` — Random secret used to hash login rate-limit keys
- `APP_URL` — Base URL of the deployed application
- `TRUSTED_PROXY` — Set to `"true"` behind Vercel or a reverse proxy

### 3. Run database migrations & bootstrap staff

```powershell
$env:MIGRATION_DATABASE_URL = "<owner-connection-string>?sslmode=verify-full"
pnpm db:migrate
pnpm auth:bootstrap
Remove-Item Env:MIGRATION_DATABASE_URL
```

### 4. Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start Next.js development server |
| `pnpm build` | Create production build |
| `pnpm lint` | Run ESLint |
| `pnpm db:migrate` | Apply pending SQL migrations in `db/migrations/` |
| `pnpm auth:bootstrap` | Bootstrap initial staff admin account |
| `pnpm test:db` | Run database integration tests |
| `pnpm test:auth` | Run authentication integration tests |
| `pnpm test:storage` | Run storage integration tests |
