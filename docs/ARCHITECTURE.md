# 24SevenLibrary Management ERP — System Architecture

## 1. Layered Architecture
- **Presentation Layer (`src/pages`, `src/components`)**: React 19 + Tailwind CSS v4 dark sleek dashboard (`#060B16` obsidian navy, `#EF4444` crimson alerts, `#CBD5E1` silver text, `#22D3EE` neon cyan highlights). Validation via `react-hook-form` + `zod`. Charts via `recharts` computed strictly from Postgres records.
- **State & Realtime Layer (`src/contexts`, `src/hooks`)**: `AuthContext` manages Supabase Auth sessions and loads RBAC role (`admin`, `manager`, `staff`, `member`) from `profiles`. `useRealtimeTable` subscribes to `postgres_changes` on `attendance_logs`, `notifications`, `seats`, and `lockers`.
- **Service Layer (`src/services/api.ts`, `src/lib/exports.ts`)**: Clean API client injecting Bearer JWT tokens and handling PDF (`jsPDF`) and Excel (`xlsx`) generation.
- **Serverless API Layer (`api/*.js`)**: Vercel serverless functions backed by Supabase Service Role client (`api/db-client.js`) + RBAC guard (`api/_auth.js`) for transactional updates, payment allocation, due recalculation, refund reversals, audit logging, and notification dispatch.
- **Edge Functions (`supabase/functions/dispatch-notifications`)**: Standalone Deno Edge Function for scheduled/webhook Email & WhatsApp dispatch.
- **Database & Storage (`supabase/migrations/`)**: PostgreSQL 15+ schema with strict foreign keys, check constraints, RLS policies, and `member-docs` storage bucket.

## 2. Module Dependency & Workflow Map
1. **Members (`api/members.js`)** -> Uploads photo/ID proof via `api/upload.js` to `member-docs` bucket -> Links optional `seats.id` -> Updates `seats.status`.
2. **Memberships (`api/memberships.js`)** -> Reads authoritative `membership_plans.price` & `duration_days` -> Computes `net_amount`, `paid_amount`, `due_amount` -> Inserts `payments` receipt if initial payment > 0 -> Triggers `notifications` & `audit_logs`.
3. **Payments & Dues (`api/payments.js`)** -> Records `membership`, `locker`, `fine`, `deposit`, or `refund` -> Auto-allocates or targets specific `membership_id` / `locker_allocation_id` -> Recalculates `paid_amount` & `due_amount` -> Issues PDF receipt.
4. **Lockers & Seats (`api/lockers.js`, `api/seats.js`)** -> Allocates locker with deposit + monthly fee -> Tracks dues & releases locker back to `available`.
5. **Attendance (`api/attendance.js`)** -> Enforces no duplicate open check-in -> Updates `seats.status` (`occupied` / `available`) -> Computes exact `duration_minutes` on check-out -> Broadcasts via Supabase Realtime.
6. **Notifications (`api/notifications.js`)** -> Writes `in_app` notification immediately (`delivered`) -> Dispatches `email` via Resend or `whatsapp` via Meta Cloud API ONLY when server credentials exist; otherwise records `pending_config` honestly.
