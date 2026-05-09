<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->
for other agents to reference please read .agents folder

---

# Project: SI Reservasi Private Mengemudi Bengkulu

## What Is This?
A self-service driving school reservation system. Students see real-time slot availability and book driving sessions (≤3 taps). System auto-assigns cars + instructors, prevents double-booking via PL/pgSQL pessimistic locking. Replaces manual WhatsApp-based scheduling.

## Corrected PRD
The authoritative specification is **PRD v4.2 Corrected** located at:
- Review: `docs/prd_review.md` (if exists)
- Reference images: `docs/assets/` (pricing flyers, session schedule, branding)

## Tech Stack
| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript 5 |
| UI | shadcn/ui (must `init` first) + Tailwind CSS v4 |
| Auth | Supabase Auth (email+password, Google OAuth) |
| Database | Supabase PostgreSQL 15+ with RLS |
| State | Hybrid: RSC for initial loads, SWR for mutations/real-time |
| Validation | Zod |
| Anti-Bot | Cloudflare Turnstile |
| Rate Limit | @upstash/ratelimit + Upstash Redis |
| Deploy | Vercel (Free) + Supabase (Free) |
| Package Manager | pnpm |

## Architecture Decisions
1. **No ENUMs** — All config uses Lookup Tables (car_categories, sessions, booking_statuses)
2. **Critical logic in DB** — Booking + cancel via PL/pgSQL RPC (SERIALIZABLE isolation)
3. **Auth flow** — Email/Google OAuth → required `/complete-profile` for phone number
4. **`day_of_week`** — `0=Sunday` (matches PostgreSQL `EXTRACT(DOW)`)
5. **Student = mobile-first**, **Admin = desktop-first**
6. **12 tables total**: profiles, car_categories, sessions, session_schedules, cars, instructors, student_packages, package_allowed_categories, booking_statuses, bookings, audit_logs

## Coding Conventions
- Use `@/` path alias for imports
- Follow shadcn skill rules: `gap-*` not `space-y-*`, semantic colors, `cn()` for conditionals
- RSC by default, `'use client'` only when needed (hooks, event handlers, browser APIs)
- `async` params/searchParams/cookies/headers (Next.js 16 requirement)
- Zod validation on every API route handler
- All components in `components/` with `ui/` subdirectory for shadcn primitives
