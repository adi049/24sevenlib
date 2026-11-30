-- 24SevenLibrary Management ERP - Initial Schema Migration
-- PostgreSQL / Supabase

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. User Profiles & Roles
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'staff' CHECK (role IN ('admin', 'manager', 'staff', 'member')),
  phone text,
  avatar_url text,
  branch_name text DEFAULT 'Main 24x7 Flagship Hub',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Membership Plans
CREATE TABLE IF NOT EXISTS public.membership_plans (
  id serial PRIMARY KEY,
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  duration_days integer NOT NULL CHECK (duration_days > 0),
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  shift_type text NOT NULL CHECK (shift_type IN ('24x7', 'day', 'night', 'weekend')),
  locker_included boolean NOT NULL DEFAULT false,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Study Seats
CREATE TABLE IF NOT EXISTS public.seats (
  id serial PRIMARY KEY,
  seat_number text NOT NULL UNIQUE,
  zone text NOT NULL,
  floor text NOT NULL,
  has_power boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'reserved', 'maintenance')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Lockers
CREATE TABLE IF NOT EXISTS public.lockers (
  id serial PRIMARY KEY,
  locker_number text NOT NULL UNIQUE,
  zone text NOT NULL,
  size text NOT NULL CHECK (size IN ('standard', 'large', 'premium')),
  monthly_fee numeric(12,2) NOT NULL CHECK (monthly_fee >= 0),
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'maintenance')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Members
CREATE TABLE IF NOT EXISTS public.members (
  id serial PRIMARY KEY,
  member_code text NOT NULL UNIQUE,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  whatsapp_opt_in boolean NOT NULL DEFAULT true,
  photo_url text,
  id_proof_url text,
  id_proof_type text DEFAULT 'Aadhaar / National ID',
  address text,
  emergency_contact text,
  assigned_seat_id integer REFERENCES public.seats(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Memberships
CREATE TABLE IF NOT EXISTS public.memberships (
  id serial PRIMARY KEY,
  member_id integer NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  plan_id integer NOT NULL REFERENCES public.membership_plans(id) ON DELETE RESTRICT,
  start_date timestamptz NOT NULL,
  end_date timestamptz NOT NULL,
  fee_amount numeric(12,2) NOT NULL CHECK (fee_amount >= 0),
  discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  net_amount numeric(12,2) NOT NULL CHECK (net_amount >= 0),
  paid_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expiring_soon', 'expired', 'cancelled')),
  auto_renew boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Locker Allocations
CREATE TABLE IF NOT EXISTS public.locker_allocations (
  id serial PRIMARY KEY,
  locker_id integer NOT NULL REFERENCES public.lockers(id) ON DELETE CASCADE,
  member_id integer NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  start_date timestamptz NOT NULL,
  end_date timestamptz NOT NULL,
  monthly_fee numeric(12,2) NOT NULL CHECK (monthly_fee >= 0),
  deposit_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (deposit_amount >= 0),
  paid_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (due_amount >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released', 'expired')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Payments & Refunds Ledger
CREATE TABLE IF NOT EXISTS public.payments (
  id serial PRIMARY KEY,
  receipt_no text NOT NULL UNIQUE,
  member_id integer NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  membership_id integer REFERENCES public.memberships(id) ON DELETE SET NULL,
  locker_allocation_id integer REFERENCES public.locker_allocations(id) ON DELETE SET NULL,
  payment_type text NOT NULL CHECK (payment_type IN ('membership', 'locker', 'fine', 'deposit', 'refund')),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('upi', 'card', 'cash', 'bank_transfer')),
  transaction_ref text,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'refunded', 'partial_refund', 'failed')),
  notes text,
  created_by text,
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Attendance Logs
CREATE TABLE IF NOT EXISTS public.attendance_logs (
  id serial PRIMARY KEY,
  member_id integer NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  seat_id integer REFERENCES public.seats(id) ON DELETE SET NULL,
  check_in_at timestamptz NOT NULL DEFAULT now(),
  check_out_at timestamptz,
  duration_minutes integer,
  method text NOT NULL DEFAULT 'desk' CHECK (method IN ('desk', 'qr', 'biometric', 'self')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id serial PRIMARY KEY,
  member_id integer REFERENCES public.members(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('in_app', 'email', 'whatsapp')),
  event_type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  recipient text,
  status text NOT NULL CHECK (status IN ('delivered', 'pending_config', 'failed', 'queued')),
  provider_response text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Integration Settings (Non-secret configuration)
CREATE TABLE IF NOT EXISTS public.integration_settings (
  id serial PRIMARY KEY,
  provider text NOT NULL UNIQUE,
  display_name text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT false,
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id serial PRIMARY KEY,
  actor_email text,
  actor_role text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_memberships_member_status ON public.memberships(member_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_member_paid_at ON public.payments(member_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_active ON public.attendance_logs(member_id) WHERE check_out_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON public.notifications(channel, is_read, created_at DESC);
