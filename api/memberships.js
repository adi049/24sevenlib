import supabase from './db-client.js';
import { applyCors, dispatchNotificationRecord, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

function computeMembershipStatus(endDateStr, currentStatus) {
  if (currentStatus === 'cancelled') return 'cancelled';
  const now = new Date();
  const end = new Date(endDateStr);
  if (end < now) return 'expired';
  const diffDays = (end.getTime() - now.getTime()) / 86400000;
  if (diffDays <= 7) return 'expiring_soon';
  return 'active';
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      let query = supabase
        .from('memberships')
        .select('*, members(id, member_code, full_name, email, phone, user_id), membership_plans(id, name, code, duration_days, price, shift_type)')
        .order('created_at', { ascending: false });

      const { data, error } = await query;
      if (error) throw error;

      let rows = (data || []).map((ms) => ({
        ...ms,
        status: computeMembershipStatus(ms.end_date, ms.status),
      }));

      if (auth.role === 'member') {
        rows = rows.filter((r) => r.members?.user_id === auth.user.id || r.members?.email === auth.user.email);
      }
      return res.status(200).json(rows);
    }

    if (req.method === 'POST') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;

      const {
        member_id,
        plan_id,
        start_date,
        discount_amount = 0,
        initial_payment = 0,
        payment_method = 'upi',
        transaction_ref = '',
        auto_renew = false,
        notes = '',
        is_renewal = false,
      } = req.body;

      if (!member_id || !plan_id) {
        return res.status(400).json({ error: 'member_id and plan_id are required' });
      }

      const [{ data: member, error: memberErr }, { data: plan, error: planErr }] = await Promise.all([
        supabase.from('members').select('*').eq('id', Number(member_id)).single(),
        supabase.from('membership_plans').select('*').eq('id', Number(plan_id)).single(),
      ]);

      if (memberErr || !member) return res.status(404).json({ error: 'Member not found' });
      if (planErr || !plan) return res.status(404).json({ error: 'Membership plan not found' });

      const fee_amount = Number(plan.price);
      const discount = Math.max(0, Number(discount_amount || 0));
      if (discount > fee_amount) {
        return res.status(400).json({ error: 'Discount cannot exceed plan fee' });
      }
      const net_amount = Number((fee_amount - discount).toFixed(2));
      const paid_amount = Math.max(0, Number(initial_payment || 0));
      if (paid_amount > net_amount) {
        return res.status(400).json({ error: 'Initial payment cannot exceed net payable amount' });
      }
      const due_amount = Number((net_amount - paid_amount).toFixed(2));

      const start = start_date ? new Date(start_date) : new Date();
      const end = new Date(start.getTime() + Number(plan.duration_days) * 86400000);
      const computedStatus = computeMembershipStatus(end.toISOString(), 'active');

      // If renewing, mark previous active memberships of this member as expired/superseded if needed
      if (is_renewal) {
        await supabase
          .from('memberships')
          .update({ status: 'expired' })
          .eq('member_id', member.id)
          .in('status', ['active', 'expiring_soon']);
      }

      const { data: membership, error: msErr } = await supabase
        .from('memberships')
        .insert({
          member_id: member.id,
          plan_id: plan.id,
          start_date: start.toISOString(),
          end_date: end.toISOString(),
          fee_amount,
          discount_amount: discount,
          net_amount,
          paid_amount,
          due_amount,
          status: computedStatus,
          auto_renew: Boolean(auto_renew),
          notes,
        })
        .select('*, members(id, member_code, full_name, email, phone), membership_plans(id, name, code, duration_days, price, shift_type)')
        .single();

      if (msErr) throw msErr;

      // Ensure member status is active
      if (member.status !== 'active') {
        await supabase.from('members').update({ status: 'active' }).eq('id', member.id);
      }

      let paymentRecord = null;
      if (paid_amount > 0) {
        const receipt_no = `RCP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
        const { data: payData, error: payErr } = await supabase
          .from('payments')
          .insert({
            receipt_no,
            member_id: member.id,
            membership_id: membership.id,
            payment_type: 'membership',
            amount: paid_amount,
            payment_method,
            transaction_ref: transaction_ref || null,
            status: 'completed',
            notes: is_renewal ? `Renewal payment for ${plan.name}` : `Initial enrollment for ${plan.name}`,
            created_by: auth.user.email,
            paid_at: new Date().toISOString(),
          })
          .select()
          .single();
        if (payErr) throw payErr;
        paymentRecord = payData;
      }

      // Dispatch real notifications (in-app + email if configured)
      const actionLabel = is_renewal ? 'Membership Renewed' : 'Membership Activated';
      const msg = `${member.full_name} (${member.member_code}) enrolled in ${plan.name} until ${end.toLocaleDateString()}. Net: ₹${net_amount}, Paid: ₹${paid_amount}, Due: ₹${due_amount}.`;
      await Promise.all([
        dispatchNotificationRecord({
          member_id: member.id,
          user_id: member.user_id,
          channel: 'in_app',
          event_type: is_renewal ? 'membership_renewed' : 'membership_created',
          title: actionLabel,
          message: msg,
        }),
        dispatchNotificationRecord({
          member_id: member.id,
          user_id: member.user_id,
          channel: 'email',
          event_type: is_renewal ? 'membership_renewed' : 'membership_created',
          title: `24SevenLibrary — ${actionLabel}`,
          message: msg,
          recipient: member.email,
        }),
      ]);

      await writeAuditLog(auth, is_renewal ? 'renew_membership' : 'create_membership', 'memberships', membership.id, {
        member_id: member.id,
        plan_id: plan.id,
        net_amount,
        paid_amount,
        due_amount,
      });

      return res.status(201).json({ membership, payment: paymentRecord });
    }

    if (req.method === 'PUT') {
      if (!requireRoles(auth, ['admin', 'manager'], res)) return;
      const { id, status, auto_renew, notes } = req.body;
      if (!id) return res.status(400).json({ error: 'Membership id is required' });

      const { data, error } = await supabase
        .from('memberships')
        .update({ ...(status ? { status } : {}), ...(auto_renew !== undefined ? { auto_renew } : {}), ...(notes !== undefined ? { notes } : {}) })
        .eq('id', id)
        .select('*, members(id, member_code, full_name, email, phone), membership_plans(id, name, code, duration_days, price, shift_type)')
        .single();
      if (error) throw error;
      await writeAuditLog(auth, 'update_membership', 'memberships', id, { status, auto_renew });
      return res.status(200).json(data);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Memberships API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
