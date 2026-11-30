-- 24SevenLibrary Management ERP - Row Level Security & Atomic Helper Functions

-- Helper function to inspect current user's ERP role
CREATE OR REPLACE FUNCTION public.get_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Enable RLS across all domain tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membership_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lockers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locker_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles policies
CREATE POLICY "profiles_select_self_or_staff" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.get_user_role() IN ('admin', 'manager', 'staff'));
CREATE POLICY "profiles_update_admin" ON public.profiles
  FOR UPDATE USING (public.get_user_role() = 'admin' OR auth.uid() = id);

-- Operational Staff (admin, manager, staff) access
CREATE POLICY "plans_read_all_auth" ON public.membership_plans
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "plans_manage_admin_manager" ON public.membership_plans
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager'));

CREATE POLICY "seats_read_all_auth" ON public.seats
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "seats_manage_ops" ON public.seats
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager', 'staff'));

CREATE POLICY "lockers_read_all_auth" ON public.lockers
  FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "lockers_manage_ops" ON public.lockers
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager', 'staff'));

-- Members: Ops see all; Member role sees only own record
CREATE POLICY "members_select_policy" ON public.members
  FOR SELECT USING (public.get_user_role() IN ('admin', 'manager', 'staff') OR user_id = auth.uid());
CREATE POLICY "members_write_ops" ON public.members
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager', 'staff'));

-- Memberships: Ops see all; Member sees own
CREATE POLICY "memberships_select_policy" ON public.memberships
  FOR SELECT USING (
    public.get_user_role() IN ('admin', 'manager', 'staff')
    OR EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.user_id = auth.uid())
  );
CREATE POLICY "memberships_write_ops" ON public.memberships
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager', 'staff'));

-- Locker allocations
CREATE POLICY "locker_alloc_select_policy" ON public.locker_allocations
  FOR SELECT USING (
    public.get_user_role() IN ('admin', 'manager', 'staff')
    OR EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.user_id = auth.uid())
  );
CREATE POLICY "locker_alloc_write_ops" ON public.locker_allocations
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager', 'staff'));

-- Payments: Ops see all; Member sees own; only admin/manager can issue refunds/deletes
CREATE POLICY "payments_select_policy" ON public.payments
  FOR SELECT USING (
    public.get_user_role() IN ('admin', 'manager', 'staff')
    OR EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.user_id = auth.uid())
  );
CREATE POLICY "payments_insert_ops" ON public.payments
  FOR INSERT WITH CHECK (public.get_user_role() IN ('admin', 'manager', 'staff'));
CREATE POLICY "payments_update_manager" ON public.payments
  FOR UPDATE USING (public.get_user_role() IN ('admin', 'manager'));

-- Attendance
CREATE POLICY "attendance_select_policy" ON public.attendance_logs
  FOR SELECT USING (
    public.get_user_role() IN ('admin', 'manager', 'staff')
    OR EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.user_id = auth.uid())
  );
CREATE POLICY "attendance_write_ops" ON public.attendance_logs
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager', 'staff'));

-- Notifications
CREATE POLICY "notifications_select_policy" ON public.notifications
  FOR SELECT USING (
    public.get_user_role() IN ('admin', 'manager', 'staff')
    OR user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.members m WHERE m.id = member_id AND m.user_id = auth.uid())
  );
CREATE POLICY "notifications_update_read" ON public.notifications
  FOR UPDATE USING (
    public.get_user_role() IN ('admin', 'manager', 'staff')
    OR user_id = auth.uid()
  );

-- Integration settings & audit logs: Admin / Manager only
CREATE POLICY "integration_settings_admin" ON public.integration_settings
  FOR ALL USING (public.get_user_role() IN ('admin', 'manager'));
CREATE POLICY "audit_logs_read_admin" ON public.audit_logs
  FOR SELECT USING (public.get_user_role() IN ('admin', 'manager'));

-- Enable Realtime on core live tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.seats;
ALTER PUBLICATION supabase_realtime ADD TABLE public.lockers;
