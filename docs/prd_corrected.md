# PRD v4.2 Corrected — Sistem Reservasi Private Mengemudi Bengkulu

> This document is the **corrected and implementation-ready** version of PRD v4.1.
> All 9 issues from the review have been resolved. Changes are marked with 🔧.

---

## 1. Overview & Problem Statement

*(Unchanged from v4.1 — solid as-is)*

Driving school in Bengkulu. Manual WhatsApp scheduling → self-service web booking system. Students see real-time slot availability, system auto-assigns cars + instructors, prevents double-booking via DB-level locking. All config via lookup tables, zero ENUMs.

---

## 2. User Roles & Access Control

| Role | Description | Access |
|---|---|---|
| Student | End user, books driving sessions | `/login`, `/dashboard`, `/booking`, `/history` |
| Admin | Manages all operations | `/admin/dashboard`, `/admin/students`, `/admin/schedule`, `/admin/master-data` |

RBAC via Supabase Auth + PostgreSQL RLS. JWT with role claim in `app_metadata`.

### 🔧 Auth Method (Changed from v4.1)

| Method | Type | Notes |
|---|---|---|
| **Email + Password** | Primary | Free on Supabase |
| **Google OAuth** | Secondary | Free on Supabase |
| ~~Phone + OTP~~ | ~~Removed~~ | Requires paid Twilio |

**Post-registration**: Phone number is a **required profile field** that must be filled immediately after first login (enforced via middleware redirect to `/complete-profile` if `phone` is NULL).

Cloudflare Turnstile on Register & Login pages (max 5 attempts/IP/min).

---

## 3. Frontend Architecture & UI/UX

### 3.1 Student Pages (Mobile-First, ≤3 taps to book)

#### `/login` & `/register`
- Email + password form, Google OAuth button
- Turnstile widget on both pages
- New accounts: `quota = 0`, `phone = NULL`

#### `/complete-profile` (🔧 New)
- Shown after first login if `phone` is NULL
- Required fields: full name, phone number
- Cannot access other pages until completed (middleware guard)

#### `/dashboard`
- Quota card (remaining sessions). If `0` → warning banner + disabled booking button + WhatsApp link to admin
- Upcoming schedule cards (date, session, car category, pickup info)

#### `/booking` (Multi-step wizard)
- **Step 1**: Date picker (horizontal). 🔧 Window: H+1 to H+7 (tomorrow through 7 days ahead). Non-operational days hidden automatically.
- **Step 2**: Category selection (dropdown from allowed categories). 🔧 **Auto-skip if only 1 category allowed** — show as info text instead.
- **Step 3**: Session time slots. Available = green, full = grey/disabled. Click green → confirmation modal.

#### `/history`
- Card list with status badges from `booking_statuses`. Filter by status, 10 items/page.

### 3.2 Admin Pages (Desktop-First, sidebar + content)

#### `/admin/dashboard`
- Metrics: total active students, today's sessions, active cars, active instructors
- Bar chart: booking distribution per session (last 7 days)

#### `/admin/students`
- Searchable table. Action: "Add Package" → multi-select categories, quota (5/7/9/11/13/15/custom/unlimited), pickup flag, SIM flag

#### `/admin/schedule`
- Timeline grid: X = Sessions, Y = Instructors. Booking cards at intersections.
- Force Cancel: checks `is_terminal`. If non-terminal → cancel + restore quota

#### `/admin/master-data`
- CRUD: `car_categories`, `sessions` + `session_schedules`, `cars`, `instructors`

---

## 4. Tech Stack

| Layer | Technology | Deployment | Cost |
|---|---|---|---|
| Frontend & API | 🔧 **Next.js 16** (App Router) | Vercel Free | Rp 0 |
| Backend & Auth | Supabase (PostgreSQL 15+, Auth, RLS) | Supabase Free | Rp 0 |
| State Mgmt | 🔧 **Hybrid**: RSC for initial loads, SWR for mutations/real-time | Client+Server | Rp 0 |
| Anti-Bot | Cloudflare Turnstile | Client + Server | Rp 0 |
| Rate Limiting | 🔧 `@upstash/ratelimit` + Upstash Redis Free | Server | Rp 0 |
| Validation | Zod schemas on every API route | Server | Rp 0 |

### 🔧 Data Fetching Strategy
- **RSC (Server Components)**: Dashboard metrics, student list, master data, schedule grid (initial render)
- **SWR (Client)**: Slot availability polling, booking mutations, quota refresh after actions

---

## 5. Database Schema (PostgreSQL 15+)

All tables use UUID v4 PKs. No ENUMs. RLS on every table. 🔧 **Total: 12 tables** (was 10).

### 5.1 `profiles` (🔧 New — was missing)

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK, FK `auth.users.id` ON DELETE CASCADE |
| full_name | VARCHAR(100) | NOT NULL |
| phone | VARCHAR(20) | UNIQUE, **NULL** (required post-registration) |
| role | VARCHAR(20) | NOT NULL, DEFAULT `'student'`, CHECK IN (`'student'`, `'admin'`) |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT `now()` |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT `now()` |

Trigger: `on_auth_user_created` → auto-insert row into `profiles` with role `'student'`.

### 5.2 `car_categories` (Lookup Table)

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(20) | UNIQUE, NOT NULL |
| name | VARCHAR(100) | NOT NULL |
| transmission | VARCHAR(20) | NOT NULL |
| seat_rows | INTEGER | NOT NULL, CHECK (≥1) |
| sort_order | INTEGER | NOT NULL, DEFAULT 0 |
| is_active | BOOLEAN | NOT NULL, DEFAULT true |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT `now()` |

UNIQUE(transmission, seat_rows, name). Trigger: before deactivation, check no active cars reference this category.

### 5.3 `sessions` (Lookup Table)

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(20) | UNIQUE, NOT NULL |
| session_name | VARCHAR(50) | NOT NULL |
| start_time | TIME | NOT NULL |
| end_time | TIME | NOT NULL, CHECK (end > start) |
| sort_order | INTEGER | NOT NULL, DEFAULT 0 |
| is_active | BOOLEAN | NOT NULL, DEFAULT true |

Trigger: before deactivation, check no BOOKED bookings exist in future dates.

### 5.4 `session_schedules`

| Column | Type | Constraint |
|---|---|---|
| session_id | UUID | FK `sessions.id` ON DELETE CASCADE |
| day_of_week | SMALLINT | NOT NULL, CHECK (0–6) |

🔧 **Convention: `0=Sunday`** (matches PostgreSQL `EXTRACT(DOW ...)`). Was `0=Monday` in v4.1 — **critical fix**.

UNIQUE(session_id, day_of_week).

### 5.5 `cars`

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| plate_number | VARCHAR(20) | UNIQUE, NOT NULL |
| category_id | UUID | FK `car_categories.id` ON DELETE RESTRICT |
| brand | VARCHAR(50) | NULL |
| model | VARCHAR(50) | NULL |
| is_active | BOOLEAN | NOT NULL, DEFAULT true |

### 5.6 `instructors`

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| name | VARCHAR(100) | NOT NULL |
| phone | VARCHAR(20) | UNIQUE, NULL |
| is_active | BOOLEAN | NOT NULL, DEFAULT true |

### 5.7 `student_packages`

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| student_id | UUID | FK `profiles.id` ON DELETE CASCADE |
| total_quota | INTEGER | NULL, CHECK (NULL or >0) |
| used_quota | INTEGER | NOT NULL, DEFAULT 0, CHECK (≥0) |
| is_unlimited | BOOLEAN | 🔧 NOT NULL, DEFAULT false |
| is_antar_jemput | BOOLEAN | NOT NULL, DEFAULT false |
| is_sim_included | BOOLEAN | 🔧 NOT NULL, DEFAULT false |
| is_active | BOOLEAN | NOT NULL, DEFAULT true |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT `now()` |

🔧 **Changes from v4.1**:
- Added `is_unlimited` for "Sepuasnya" packages
- Added `is_sim_included` for SIM bundle tracking
- `total_quota` is now **nullable** (NULL when `is_unlimited = true`)
- CHECK: `(is_unlimited = true AND total_quota IS NULL) OR (is_unlimited = false AND total_quota IS NOT NULL AND used_quota <= total_quota)`

### 5.8 `package_allowed_categories` (Junction)

| Column | Type | Constraint |
|---|---|---|
| package_id | UUID | FK `student_packages.id` ON DELETE CASCADE |
| category_id | UUID | FK `car_categories.id` ON DELETE CASCADE |

Composite PK: (package_id, category_id).

### 5.9 `booking_statuses` (Lookup Table)

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| code | VARCHAR(20) | UNIQUE, NOT NULL |
| label | VARCHAR(50) | NOT NULL |
| is_terminal | BOOLEAN | NOT NULL, DEFAULT false |
| sort_order | INTEGER | NOT NULL, DEFAULT 0 |

Seed: BOOKED (non-terminal), DONE (terminal), CANCELLED (terminal), NO_SHOW (terminal).

### 5.10 `bookings`

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| date | DATE | NOT NULL |
| session_id | UUID | FK `sessions.id`, NOT NULL |
| student_id | UUID | FK `profiles.id`, NOT NULL |
| package_id | UUID | FK `student_packages.id`, NOT NULL |
| car_id | UUID | FK `cars.id`, NOT NULL |
| instructor_id | UUID | FK `instructors.id`, NOT NULL |
| status_id | UUID | FK `booking_statuses.id`, NOT NULL, DEFAULT → BOOKED |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT `now()` |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT `now()` |

**Constraints**:
- UNIQUE(date, session_id, student_id) — 1 booking per student per session per day
- 🔧 UNIQUE(date, session_id, car_id) — prevent same car double-assigned
- 🔧 UNIQUE(date, session_id, instructor_id) — prevent same instructor double-assigned

**Triggers**:
- BEFORE INSERT: validate `car.category_id` exists in student's `package_allowed_categories`
- BEFORE UPDATE: reject changes FROM terminal status
- AFTER terminal status change: log to `audit_logs`

### 5.11 `audit_logs` (🔧 New — was missing)

| Column | Type | Constraint |
|---|---|---|
| id | UUID | PK |
| table_name | VARCHAR(50) | NOT NULL |
| record_id | UUID | NOT NULL |
| action | VARCHAR(20) | NOT NULL |
| old_data | JSONB | NULL |
| new_data | JSONB | NULL |
| performed_by | UUID | FK `profiles.id`, NULL |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT `now()` |

### 5.12 ERD Summary

| Parent | Child | Relation | ON DELETE |
|---|---|---|---|
| auth.users | profiles | 1:1 | CASCADE |
| profiles | student_packages | 1:N | CASCADE |
| profiles | bookings | 1:N | RESTRICT |
| car_categories | cars | 1:N | RESTRICT |
| car_categories | package_allowed_categories | M:N | CASCADE |
| sessions | session_schedules | 1:N | CASCADE |
| sessions | bookings | 1:N | RESTRICT |
| instructors | bookings | 1:N | RESTRICT |
| cars | bookings | 1:N | RESTRICT |
| booking_statuses | bookings | 1:N | RESTRICT |
| student_packages | package_allowed_categories | 1:N | CASCADE |
| student_packages | bookings | 1:N | RESTRICT |

---

## 6. Core Business Rules

### 6.1 Availability Algorithm (Inventory Filtering)

1. Receive input: Date (T), student_id
2. Get `allowed_category_ids` from `package_allowed_categories` WHERE package_id IN (active packages with remaining quota **OR** `is_unlimited = true`) 🔧
3. Get `session_ids` from `sessions` WHERE `is_active=true` AND id IN (`session_schedules` WHERE `day_of_week = EXTRACT(DOW FROM T)`) 🔧 Fixed: uses DOW (0=Sunday)
4. For each (session_id, category_id):
   - `car_stock` = COUNT active cars with this category
   - `instructor_stock` = COUNT active instructors
   - `booked_cars` = COUNT bookings for date+session with car in this category
   - 🔧 `booked_instructors` = COUNT bookings for date+session (cross-category)
5. 🔧 Available if `MIN(car_stock - booked_cars, instructor_stock - booked_instructors) > 0`
6. Return array grouped per session, with sub-info per category

Single RPC call to minimize round-trips.

### 6.2 Booking (Anti Double-Booking)

PL/pgSQL stored function. Isolation: SERIALIZABLE.

1. `SELECT ... FOR UPDATE` on `student_packages` (lock student's row)
2. Validate quota: if `is_unlimited = false` AND `used_quota >= total_quota` → rollback 🔧
3. Check slot availability (car stock + 🔧 instructor stock cross-category)
4. SELECT available car (same category, not booked for date+session, `ORDER BY RANDOM() LIMIT 1`)
5. 🔧 SELECT available instructor (not booked for date+session **in any category**, `ORDER BY RANDOM() LIMIT 1`)
6. INSERT booking + UPDATE `used_quota` (skip increment if `is_unlimited`) 🔧
7. COMMIT. On conflict → rollback + error "SlotHabis"

### 6.3 Cancellation

🔧 **Clarified rules**:
- **Students**: Cannot cancel at all. All cancellations go through Admin.
- **Admin Force Cancel**: Check `is_terminal`. If non-terminal → set CANCELLED + restore `used_quota` (decrement 1, skip if `is_unlimited`). If terminal → reject.
- Rationale: The business requires admin oversight for all cancellations (consistent with current WhatsApp workflow).

### 6.4 Booking Date Window (🔧 Clarified)

- **Earliest**: Tomorrow (H+1)
- **Latest**: 7 days from today (H+7)
- **Today**: Not bookable (even if sessions haven't started)
- **Non-operational days**: Hidden automatically (no `session_schedules` entries for that day-of-week)

---

## 7. Non-Functional Requirements

*(Unchanged from v4.1)*

| Metric | Target |
|---|---|
| API Response (check slot) | < 500ms (p95) |
| API Response (booking) | < 1000ms (p95) |
| FCP | < 2s (4G) |
| Uptime | 99.5% |
| Concurrent Users | 50 simultaneous |

### Security

| Aspect | Implementation |
|---|---|
| Authentication | 🔧 Supabase Auth (email+password, Google OAuth) |
| Authorization | PostgreSQL RLS + middleware role check |
| Anti-Bot | Cloudflare Turnstile (Register & Login) |
| Rate Limiting | 🔧 Upstash Redis: Booking 30 req/min/user, Read 100 req/min/user |
| Input Validation | Zod schema on every API route |
| Environment | All credentials in Vercel Env Vars |

### 🔧 RLS Policy Summary (New)

| Table | Student | Admin |
|---|---|---|
| profiles | SELECT/UPDATE own row | SELECT/UPDATE all |
| car_categories | SELECT where is_active | FULL CRUD |
| sessions | SELECT where is_active | FULL CRUD |
| session_schedules | SELECT | FULL CRUD |
| cars | SELECT where is_active | FULL CRUD |
| instructors | SELECT where is_active | FULL CRUD |
| student_packages | SELECT own | SELECT/INSERT/UPDATE all |
| package_allowed_categories | SELECT own packages | FULL CRUD |
| booking_statuses | SELECT | FULL CRUD |
| bookings | SELECT own, INSERT via RPC | SELECT all, UPDATE status |
| audit_logs | No access | SELECT |

---

## 8. API Endpoints

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | /api/auth/register | Public | Register (email+password, Turnstile) |
| POST | /api/auth/login | Public | Login (email+password) |
| GET | /api/auth/callback | Public | Google OAuth callback |
| PUT | /api/profile/complete | Student | 🔧 Complete profile (phone required) |
| GET | /api/student/quota | Student | Remaining quota |
| GET | /api/slots/available | Student | Check slots (date, category) |
| POST | /api/bookings/create | Student | New booking (RPC) |
| GET | /api/bookings/upcoming | Student | Upcoming schedule |
| GET | /api/bookings/history | Student | History |
| GET | /api/admin/metrics | Admin | Dashboard metrics |
| GET | /api/admin/students | Admin | Student list |
| POST | /api/admin/students/package | Admin | Add package |
| GET | /api/admin/schedule | Admin | Daily schedule |
| POST | /api/admin/schedule/cancel | Admin | Force cancel |
| CRUD | /api/admin/master-data/* | Admin | Lookup + inventory CRUD |

---

## 9. Changelog from v4.1

| # | Issue | Resolution |
|---|---|---|
| 1 | `day_of_week` 0=Mon vs DOW 0=Sun | 🔧 Changed to `0=Sunday` matching `EXTRACT(DOW)` |
| 2 | Missing UNIQUE on car/instructor per booking | 🔧 Added `UNIQUE(date,session_id,car_id)` and `UNIQUE(date,session_id,instructor_id)` |
| 3 | No `profiles` table | 🔧 Added §5.1 with auth trigger |
| 4 | No `audit_logs` table | 🔧 Added §5.11 |
| 5 | Phone OTP not free | 🔧 Switched to email+password & Google OAuth. Phone as required profile field |
| 6 | "Sepuasnya" unlimited not supported | 🔧 Added `is_unlimited` + nullable `total_quota` with CHECK constraint |
| 7 | Instructor not checked cross-category | 🔧 Updated algorithm §6.1 & §6.2 to check instructors across all categories |
| 8 | Next.js 14 vs 16 | 🔧 Updated to Next.js 16 + hybrid RSC/SWR strategy |
| 9 | Booking date window ambiguous | 🔧 Clarified: H+1 to H+7, today not bookable |
| 10 | Missing `is_sim_included` | 🔧 Added to `student_packages` |
| 11 | RLS policies undefined | 🔧 Added policy summary table §7 |
| 12 | Rate limiting mechanism unspecified | 🔧 Specified Upstash Redis |
| 13 | `/complete-profile` flow missing | 🔧 Added page + middleware guard |
