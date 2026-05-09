# PRD v4.2 Corrected — Sistem Reservasi Private Mengemudi Bengkulu

> Authoritative spec for implementation. Corrected from v4.1 — all issues resolved.

## 1. Overview

Driving school in Bengkulu. Replace manual WhatsApp scheduling with self-service web booking.
Students see real-time slot availability, system auto-assigns cars + instructors, prevents double-booking via DB-level locking. All config via lookup tables, zero ENUMs.

## 2. Roles & Access

| Role | Access |
|---|---|
| Student | `/login`, `/register`, `/complete-profile`, `/dashboard`, `/booking`, `/history` |
| Admin | `/admin/dashboard`, `/admin/students`, `/admin/schedule`, `/admin/master-data` |

RBAC: Supabase Auth JWT + PostgreSQL RLS. Role stored in `profiles.role`.

### Auth Method
- **Primary**: Email + password (free on Supabase)
- **Secondary**: Google OAuth (free on Supabase)
- **Post-registration**: Phone number required via `/complete-profile` (middleware enforced)
- **Anti-bot**: Cloudflare Turnstile on Register & Login (max 5 attempts/IP/min)

## 3. Frontend Architecture

### 3.1 Student Pages (Mobile-First, ≤3 taps to book)

**`/login` & `/register`**: Email+password form, Google OAuth button, Turnstile widget. New accounts: quota=0, phone=NULL.

**`/complete-profile`**: Required after first login if phone is NULL. Fields: full_name, phone. Middleware blocks all other routes until completed.

**`/dashboard`**: Quota card (remaining sessions, or "Unlimited" badge). If 0 → warning banner + disabled booking + WhatsApp link. Upcoming schedule cards.

**`/booking`** (Multi-step wizard):
- Step 1: Date picker (H+1 to H+7). Non-operational days hidden.
- Step 2: Category selection. Auto-skip if only 1 category allowed.
- Step 3: Session slots. Green=available, grey=full. Click green → confirm modal.
- On success → toast + redirect to dashboard.

**`/history`**: Card list with status badges. Filter by status. 10 items/page.

### 3.2 Admin Pages (Desktop-First, sidebar + content)

**`/admin/dashboard`**: Metrics (active students, today's sessions, active cars, active instructors). Bar chart: bookings per session (7 days).

**`/admin/students`**: Searchable table. "Add Package" action: multi-select categories, quota (5/7/9/11/13/15/custom/unlimited), pickup flag, SIM flag.

**`/admin/schedule`**: Timeline grid (X=Sessions, Y=Instructors). Booking cards at intersections. Force Cancel on non-terminal bookings.

**`/admin/master-data`**: CRUD for car_categories, sessions + session_schedules, cars, instructors.

## 4. Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript 5 |
| UI | shadcn/ui + Tailwind CSS v4 |
| Auth | Supabase Auth (email+password, Google OAuth) |
| Database | Supabase PostgreSQL 15+ with RLS |
| State | Hybrid: RSC initial loads, SWR mutations/real-time |
| Validation | Zod on every API route |
| Anti-Bot | Cloudflare Turnstile |
| Rate Limit | @upstash/ratelimit + Upstash Redis |
| Deploy | Vercel Free + Supabase Free |
| Package Manager | pnpm |

## 5. Database Schema (12 Tables)

All tables: UUID v4 PKs, no ENUMs, RLS enabled.

### 5.1 `profiles`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK, FK auth.users.id ON DELETE CASCADE |
| full_name | VARCHAR(100) | NOT NULL |
| phone | VARCHAR(20) | UNIQUE, NULL (required post-registration) |
| role | VARCHAR(20) | NOT NULL, DEFAULT 'student', CHECK IN ('student','admin') |
| created_at | TIMESTAMPTZ | DEFAULT now() |
| updated_at | TIMESTAMPTZ | DEFAULT now() |

Trigger: `on_auth_user_created` → auto-insert profile with role='student'.

### 5.2 `car_categories`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(20) | UNIQUE, NOT NULL |
| name | VARCHAR(100) | NOT NULL |
| transmission | VARCHAR(20) | NOT NULL |
| seat_rows | INTEGER | NOT NULL, CHECK (>=1) |
| sort_order | INTEGER | DEFAULT 0 |
| is_active | BOOLEAN | DEFAULT true |
| created_at | TIMESTAMPTZ | DEFAULT now() |

UNIQUE(transmission, seat_rows, name). Trigger: block deactivation if active cars exist.

### 5.3 `sessions`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(20) | UNIQUE, NOT NULL |
| session_name | VARCHAR(50) | NOT NULL |
| start_time | TIME | NOT NULL |
| end_time | TIME | NOT NULL, CHECK (end > start) |
| sort_order | INTEGER | DEFAULT 0 |
| is_active | BOOLEAN | DEFAULT true |

Trigger: block deactivation if future BOOKED bookings exist.

### 5.4 `session_schedules`
| Column | Type | Constraint |
|---|---|---|
| session_id | UUID | FK sessions.id ON DELETE CASCADE |
| day_of_week | SMALLINT | NOT NULL, CHECK (0-6), **0=Sunday** (matches EXTRACT(DOW)) |

UNIQUE(session_id, day_of_week).

### 5.5 `cars`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| plate_number | VARCHAR(20) | UNIQUE, NOT NULL |
| category_id | UUID | FK car_categories.id ON DELETE RESTRICT |
| brand | VARCHAR(50) | NULL |
| model | VARCHAR(50) | NULL |
| is_active | BOOLEAN | DEFAULT true |

### 5.6 `instructors`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(100) | NOT NULL |
| phone | VARCHAR(20) | UNIQUE, NULL |
| is_active | BOOLEAN | DEFAULT true |

### 5.7 `student_packages`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| student_id | UUID | FK profiles.id ON DELETE CASCADE |
| total_quota | INTEGER | NULL, CHECK (NULL or >0) |
| used_quota | INTEGER | DEFAULT 0, CHECK (>=0) |
| is_unlimited | BOOLEAN | DEFAULT false |
| is_antar_jemput | BOOLEAN | DEFAULT false |
| is_sim_included | BOOLEAN | DEFAULT false |
| is_active | BOOLEAN | DEFAULT true |
| created_at | TIMESTAMPTZ | DEFAULT now() |

CHECK: `(is_unlimited AND total_quota IS NULL) OR (NOT is_unlimited AND total_quota IS NOT NULL AND used_quota <= total_quota)`

### 5.8 `package_allowed_categories`
| Column | Type | Constraint |
|---|---|---|
| package_id | UUID | FK student_packages.id ON DELETE CASCADE |
| category_id | UUID | FK car_categories.id ON DELETE CASCADE |

Composite PK: (package_id, category_id).

### 5.9 `booking_statuses`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(20) | UNIQUE, NOT NULL |
| label | VARCHAR(50) | NOT NULL |
| is_terminal | BOOLEAN | DEFAULT false |
| sort_order | INTEGER | DEFAULT 0 |

Seeds: BOOKED (non-terminal), DONE (terminal), CANCELLED (terminal), NO_SHOW (terminal).

### 5.10 `bookings`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| date | DATE | NOT NULL |
| session_id | UUID | FK sessions.id, NOT NULL |
| student_id | UUID | FK profiles.id, NOT NULL |
| package_id | UUID | FK student_packages.id, NOT NULL |
| car_id | UUID | FK cars.id, NOT NULL |
| instructor_id | UUID | FK instructors.id, NOT NULL |
| status_id | UUID | FK booking_statuses.id, NOT NULL, DEFAULT→BOOKED |
| created_at | TIMESTAMPTZ | DEFAULT now() |
| updated_at | TIMESTAMPTZ | DEFAULT now() |

UNIQUE(date, session_id, student_id), UNIQUE(date, session_id, car_id), UNIQUE(date, session_id, instructor_id).

Triggers: validate category in allowed_categories on INSERT; reject changes from terminal status on UPDATE; log to audit_logs on terminal transition.

### 5.11 `audit_logs`
| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| table_name | VARCHAR(50) | NOT NULL |
| record_id | UUID | NOT NULL |
| action | VARCHAR(20) | NOT NULL |
| old_data | JSONB | NULL |
| new_data | JSONB | NULL |
| performed_by | UUID | FK profiles.id, NULL |
| created_at | TIMESTAMPTZ | DEFAULT now() |

## 6. Core Business Rules

### 6.1 Availability Algorithm
Input: date (T), student_id. Single RPC call.
1. Get allowed_category_ids from active packages (remaining quota OR is_unlimited)
2. Get session_ids where is_active AND day_of_week = EXTRACT(DOW FROM T)
3. Per (session, category): car_stock - booked_cars; instructor_stock - booked_instructors (cross-category)
4. Available if MIN(available_cars, available_instructors) > 0

### 6.2 Booking (Anti Double-Booking)
PL/pgSQL, SERIALIZABLE isolation.
1. SELECT ... FOR UPDATE on student_packages
2. Validate quota (skip if is_unlimited)
3. Check slot stock
4. Random available car (same category) + random available instructor (cross-category check)
5. INSERT booking + increment used_quota (skip if is_unlimited)
6. COMMIT or rollback with specific error codes

### 6.3 Cancellation (Admin Only)
Check is_terminal → reject if terminal. Otherwise: set CANCELLED, restore used_quota (skip if is_unlimited), audit log.

### 6.4 Booking Date Window
H+1 to H+7. Today not bookable. Non-operational days hidden.

## 7. RLS Policy Summary

| Table | Student | Admin |
|---|---|---|
| profiles | SELECT/UPDATE own | SELECT/UPDATE all |
| car_categories | SELECT active | FULL CRUD |
| sessions | SELECT active | FULL CRUD |
| session_schedules | SELECT | FULL CRUD |
| cars | SELECT active | FULL CRUD |
| instructors | SELECT active | FULL CRUD |
| student_packages | SELECT own | SELECT/INSERT/UPDATE all |
| package_allowed_categories | SELECT own | FULL CRUD |
| booking_statuses | SELECT | FULL CRUD |
| bookings | SELECT own | SELECT all, UPDATE status |
| audit_logs | No access | SELECT |

## 8. API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | /api/auth/register | Public | Register (Turnstile) |
| POST | /api/auth/login | Public | Login |
| GET | /api/auth/callback | Public | Google OAuth callback |
| PUT | /api/profile/complete | Student | Complete profile (phone) |
| GET | /api/student/quota | Student | Remaining quota |
| GET | /api/slots/available | Student | Check slots |
| POST | /api/bookings/create | Student | New booking (RPC) |
| GET | /api/bookings/upcoming | Student | Upcoming schedule |
| GET | /api/bookings/history | Student | History |
| GET | /api/admin/metrics | Admin | Dashboard metrics |
| GET | /api/admin/students | Admin | Student list |
| POST | /api/admin/students/package | Admin | Add package |
| GET | /api/admin/schedule | Admin | Daily schedule |
| POST | /api/admin/schedule/cancel | Admin | Force cancel |
| CRUD | /api/admin/master-data/* | Admin | Lookup + inventory CRUD |

## 9. Non-Functional Requirements

| Metric | Target |
|---|---|
| API (check slot) | < 500ms p95 |
| API (booking) | < 1000ms p95 |
| FCP | < 2s (4G) |
| Uptime | 99.5% |
| Concurrent | 50 users |

Rate limiting: Booking 30 req/min/user, Read 100 req/min/user, Auth 5 req/min/IP.

## 10. Seed Data Reference (from promo images)

**Car Categories**: Mobil Kecil (Manual, 2-baris), Mobil Besar (Matic & Manual, 3-baris)

**Sessions** (Mon–Sat): Sesi 1 (08:00–09:30), Sesi 2 (09:30–11:00), Sesi 3 (11:00–12:30), Sesi 4 (13:30–15:00), Sesi 5 (15:00–16:30), Sesi 6 (16:30–18:00)

**Quota options**: 5x, 7x, 9x, 11x, 13x, 15x, Sepuasnya (unlimited)

**Package modifiers**: is_antar_jemput, is_sim_included
