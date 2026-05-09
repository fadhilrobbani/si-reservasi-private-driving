# Execution Plan — SI Reservasi Private Mengemudi Bengkulu

> This document details the step-by-step engineering tasks to implement PRD v4.2 Corrected.
> Tasks are designed to affect limited files, be independently testable, and include acceptance criteria.

---

## Phase 0: Project Foundation ✅ DONE

### Task 0.1 — Initialize shadcn/ui
- **Files**: `components.json`, `app/globals.css`, `lib/utils.ts`, `tailwind.config.ts` (or PostCSS config)
- **Steps**: Run `pnpm dlx shadcn@latest init` with Next.js + Tailwind v4 setup. Ensure `components.json` sets `framework: next`.
- **Acceptance**:
  - `components.json` created.
  - `cn()` utility in `lib/utils.ts` is functional.

### Task 0.2 — Core Dependencies
- **Files**: `package.json`, `pnpm-lock.yaml`
- **Steps**: Install `@supabase/supabase-js`, `@supabase/ssr`, `swr`, `zod`, `sonner`, `@upstash/ratelimit`, `@upstash/redis`, `date-fns`.
- **Acceptance**: All packages present and `pnpm build` passes.

### Task 0.3 — Supabase Client Setup
- **Files**: `lib/supabase/client.ts`, `lib/supabase/server.ts`, `lib/supabase/middleware.ts`, `.env.local.example`
- **Steps**: Implement `createBrowserClient` and `createServerClient` (with async `cookies()`). Create middleware helper for session refresh.
- **Acceptance**: Valid client functions returning Supabase instance. Env file documented.

### Task 0.4 — Middleware Auth Guard
- **Files**: `middleware.ts` (or `proxy.ts` based on Next 16 docs)
- **Steps**: Protect `/student/*` and `/admin/*`. Redirect unauthenticated to `/login`. Redirect authenticated but no `phone` to `/complete-profile`.
- **Acceptance**: Unauthorized access correctly redirects.

### Task 0.5 — App Layout Shells
- **Files**: `app/layout.tsx`, `app/globals.css`, `app/(student)/layout.tsx`, `app/(admin)/layout.tsx`, `components/providers.tsx`
- **Steps**: Configure `next/font` with brand fonts, set CSS variable tokens. Create student mobile shell and admin sidebar shell. Add `Toaster`.
- **Acceptance**: Shells render correctly; theme colors apply.

---

## Phase 1: Database Schema & RPC (Supabase)
**Rationale**: Auth (Phase 2) depends on `profiles` table. Must create schema first.

### Task 1.1 — Migrations: Core Schema
- **Files**: `supabase/migrations/001_core_schema.sql`
- **Steps**: Create all 12 tables with constraints (DOW=0 for Sunday, UNIQUE car/instructor per booking). Add auto-insert trigger for `profiles`.
- **Acceptance**: Migration applies without error on empty Supabase DB.

### Task 1.2 — Migrations: RLS & Seeds
- **Files**: `supabase/migrations/002_rls_policies.sql`, `supabase/migrations/003_seed_data.sql`
- **Steps**: Implement RLS policies per PRD. Seed car categories, sessions, schedules, and statuses.
- **Acceptance**: Student can only read their data. Seed data populates correctly.

### Task 1.3 — Migrations: RPC Functions
- **Files**: `supabase/migrations/004_rpc.sql`
- **Steps**: Implement `check_availability`, `create_booking` (pessimistic locking, cross-category instructor check), and `cancel_booking`.
- **Acceptance**: Booking logic works atomically. Availability counts are accurate.

---

## Phase 2: Authentication
**Prerequisite**: Phase 1 (Database) must be complete.

### Task 2.1 — Login Page
- **Files**: `app/(auth)/login/page.tsx`, `app/(auth)/layout.tsx`, `app/api/auth/login/route.ts`, `components/auth/login-form.tsx`
- **Steps**: Build email+password form + Google button + Turnstile. API route handles Supabase login.
- **Acceptance**: Successful login redirects to dashboard. Invalid login shows error toast.

### Task 2.2 — Register Page
- **Files**: `app/(auth)/register/page.tsx`, `app/api/auth/register/route.ts`, `components/auth/register-form.tsx`
- **Steps**: Build registration form. API route creates user and redirects to `/complete-profile`.
- **Acceptance**: New user created with 'student' role. Redirects correctly.

### Task 2.3 — Google OAuth & Complete Profile
- **Files**: `app/api/auth/callback/route.ts`, `app/(auth)/complete-profile/page.tsx`, `app/api/profile/complete/route.ts`
- **Steps**: Handle OAuth callback. Build complete profile form (phone required). Update `profiles` table.
- **Acceptance**: OAuth logs user in. Users missing phone forced to complete profile before accessing dashboard.

### Task 2.4 — Logout
- **Files**: `app/api/auth/logout/route.ts`
- **Steps**: Handle session clear and redirect to `/login`.
- **Acceptance**: Clicking logout logs user out securely.

---

## Phase 3: Student Portal

### Task 3.1 — Dashboard
- **Files**: `app/(student)/dashboard/page.tsx`, `components/student/quota-card.tsx`, `components/student/upcoming-schedule.tsx`
- **Steps**: Fetch active packages and upcoming bookings via RSC.
- **Acceptance**: Displays correct quota. Zero quota shows warning. Mobile responsive.

### Task 3.2 — Booking Wizard
- **Files**: `app/(student)/booking/page.tsx`, `components/student/booking-wizard.tsx`
- **Steps**: Horizontal date picker (H+1 to H+7). Category select. SWR fetch for slots. Confirm modal calling `create_booking` RPC.
- **Acceptance**: Available/Full slots colored correctly. Valid booking redirects with success toast.

### Task 3.3 — History
- **Files**: `app/(student)/history/page.tsx`, `components/student/history-list.tsx`
- **Steps**: Fetch past bookings. Add status filter.
- **Acceptance**: Displays paginated history. Badges show correct status colors.

---

## Phase 4: Admin Portal

### Task 4.1 — Dashboard Metrics
- **Files**: `app/(admin)/admin/dashboard/page.tsx`, `components/admin/metrics-cards.tsx`
- **Steps**: Fetch summary counts. Add bar chart for bookings/session.
- **Acceptance**: Metrics display accurately via RSC.

### Task 4.2 — Student Management
- **Files**: `app/(admin)/admin/students/page.tsx`, `components/admin/student-table.tsx`, `components/admin/add-package-dialog.tsx`, `app/api/admin/students/package/route.ts`
- **Steps**: Render searchable table. Dialog to add packages (supports `is_unlimited`).
- **Acceptance**: Admin can search students and successfully add new packages.

### Task 4.3 — Schedule Management
- **Files**: `app/(admin)/admin/schedule/page.tsx`, `components/admin/schedule-grid.tsx`, `app/api/admin/schedule/cancel/route.ts`
- **Steps**: Render timeline grid (Sessions x Instructors). Implement force cancel button.
- **Acceptance**: Grid shows daily bookings. Force cancel cancels booking and restores quota.

### Task 4.4 — Master Data CRUD
- **Files**: `app/(admin)/admin/master-data/*`
- **Steps**: CRUD interfaces for categories, sessions, cars, instructors.
- **Acceptance**: Entities can be created/edited/deactivated. Violations return clear errors.

---

## Phase 5: Polish & Hardening

### Task 5.1 — Error States & Rate Limiting
- **Files**: `app/error.tsx`, `app/not-found.tsx`, loading states. `lib/rate-limit.ts`
- **Steps**: Implement Upstash rate limiting on API routes. Add error boundaries and Skeletons.
- **Acceptance**: Rate limits enforced (429 status). Loading skeletons display correctly.
