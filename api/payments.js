import supabase from './db-client.js';
import { applyCors, dispatchNotificationRecord, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('payments')
        .select('*, members(id, member_code, full_name, email, phone, user_id), memberships(id, net_amount, paid_amount, due_amount, membership_plans(name)), locker_allocations(id, monthly_fee, paid_amount, due_amount, lockers(locker_number))')
        .order('paid_at', { ascending: false });
      if (error) throw error;

      let rows = data || [];
      if (auth.role === 'member') {
        rows = rows.filter((r) => r.members?.user_id === auth.user.id || r.members?.email === auth.user.email);
      }
      return res.status(200).json(rows);
    }

    if (req.method === 'POST') {
      const {
        member_id,
        membership_id = null,
        locker_allocation_id = null,
        payment_type = 'membership',
        amount,
        payment_method = 'upi',
        transaction_ref = '',
        notes = '',
        auto_allocate = false,
        reference_payment_id = null,
      } = req.body;

      const numericAmount = Number(amount);
      if (!member_id || !numericAmount || numericAmount <= 0) {
        return res.status(400).json({ error: 'Valid member_id and positive amount are required' });
      }

      // Refunds restricted to admin/manager
      if (payment_type === 'refund') {
        if (!requireRoles(auth, ['admin', 'manager'], res)) return;
      } else {
        if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      }

      const { data: member, error: memberErr } = await supabase
        .from('members')
        .select('*')
        .eq('id', Number(member_id))
        .single();
      if (memberErr || !member) return res.status(404).json({ error: 'Member not found' });

      const receipt_no = `${payment_type === 'refund' ? 'RFD' : 'RCP'}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

      // Handle Refund Workflow
      if (payment_type === 'refund') {
        let linkedMembershipId = membership_id ? Number(membership_id) : null;
        if (reference_payment_id) {
          const { data: origPay, error: origErr } = await supabase
            .from('payments')
            .select('*')
            .eq('id', Number(reference_payment_id))
            .single();
          if (origErr || !origPay) return res.status(404).json({ error: 'Referenced payment not found' });
          if (origPay.payment_type === 'refund' || origPay.status === 'refunded') {
            return res.status(400).json({ error: 'Payment is already refunded' });
          }
          if (numericAmount > Number(origPay.amount)) {
            return res.status(400).json({ error: `Refund amount cannot exceed original payment of ₹${origPay.amount}` });
          }
          linkedMembershipId = linkedMembershipId || origPay.membership_id;
          const newStatus = numericAmount === Number(origPay.amount) ? 'refunded' : 'partial_refund';
          await supabase.from('payments').update({ status: newStatus }).eq('id', origPay.id);
        }

        if (linkedMembershipId) {
          const { data: ms } = await supabase.from('memberships').select('*').eq('id', linkedMembershipId).single();
          if (ms) {
            const updatedPaid = Math.max(0, Number((Number(ms.paid_amount) - numericAmount).toFixed(2)));
            const updatedDue = Number(Math.max(0, Number(ms.net_amount) - updatedPaid).toFixed(2));
            await supabase
              .from('memberships')
              .update({ paid_amount: updatedPaid, due_amount: updatedDue })
              .eq('id', ms.id);
          }
        }

        const { data: refundRow, error: rfdErr } = await supabase
          .from('payments')
          .insert({
            receipt_no,
            member_id: member.id,
            membership_id: linkedMembershipId,
            payment_type: 'refund',
            amount: numericAmount,
            payment_method,
            transaction_ref: transaction_ref || null,
            status: 'completed',
            notes: notes || 'Verified refund reversal',
            created_by: auth.user.email,
            paid_at: new Date().toISOString(),
          })
          .select()
          .single();
        if (rfdErr) throw rfdErr;

        await dispatchNotificationRecord({
          member_id: member.id,
          user_id: member.user_id,
          channel: 'in_app',
          event_type: 'refund_processed',
          title: 'Refund Processed',
          message: `Refund ${receipt_no} of ₹${numericAmount} processed for ${member.full_name}.`,
        });

        await writeAuditLog(auth, 'issue_refund', 'payments', refundRow.id, {
          member_id: member.id,
          amount: numericAmount,
          reference_payment_id,
        });

        return res.status(201).json({ payment: refundRow, allocations: [] });
      }

      // Handle Standard Payment + Transactional Due Allocation
      let remaining = numericAmount;
      const allocations = [];
      let primaryMembershipId = membership_id ? Number(membership_id) : null;
      let primaryLockerAllocId = locker_allocation_id ? Number(locker_allocation_id) : null;

      if (primaryMembershipId) {
        const { data: ms, error: msErr } = await supabase.from('memberships').select('*').eq('id', primaryMembershipId).single();
        if (msErr || !ms) return res.status(404).json({ error: 'Target membership not found' });
        const applyAmt = Math.min(remaining, Number(ms.due_amount));
        if (applyAmt > 0) {
          const newPaid = Number((Number(ms.paid_amount) + applyAmt).toFixed(2));
          const newDue = Number(Math.max(0, Number(ms.net_amount) - newPaid).toFixed(2));
          await supabase.from('memberships').update({ paid_amount: newPaid, due_amount: newDue }).eq('id', ms.id);
          allocations.push({ target: 'membership', id: ms.id, applied: applyAmt, remaining_due: newDue });
          remaining = Number((remaining - applyAmt).toFixed(2));
        }
      } else if (primaryLockerAllocId) {
        const { data: la, error: laErr } = await supabase.from('locker_allocations').select('*').eq('id', primaryLockerAllocId).single();
        if (laErr || !la) return res.status(404).json({ error: 'Target locker allocation not found' });
        const applyAmt = Math.min(remaining, Number(la.due_amount));
        if (applyAmt > 0) {
          const newPaid = Number((Number(la.paid_amount) + applyAmt).toFixed(2));
          const newDue = Number(Math.max(0, Number(la.due_amount) - applyAmt).toFixed(2));
          await supabase.from('locker_allocations').update({ paid_amount: newPaid, due_amount: newDue }).eq('id', la.id);
          allocations.push({ target: 'locker', id: la.id, applied: applyAmt, remaining_due: newDue });
          remaining = Number((remaining - applyAmt).toFixed(2));
        }
      } else if (auto_allocate) {
        // FIFO allocation across open membership dues, then open locker dues
        const { data: openMemberships } = await supabase
          .from('memberships')
          .select('*')
          .eq('member_id', member.id)
          .gt('due_amount', 0)
          .neq('status', 'cancelled')
          .order('start_date', { ascending: true });

        for (const ms of openMemberships || []) {
          if (remaining <= 0) break;
          const applyAmt = Math.min(remaining, Number(ms.due_amount));
          const newPaid = Number((Number(ms.paid_amount) + applyAmt).toFixed(2));
          const newDue = Number(Math.max(0, Number(ms.net_amount) - newPaid).toFixed(2));
          await supabase.from('memberships').update({ paid_amount: newPaid, due_amount: newDue }).eq('id', ms.id);
          if (!primaryMembershipId) primaryMembershipId = ms.id;
          allocations.push({ target: 'membership', id: ms.id, applied: applyAmt, remaining_due: newDue });
          remaining = Number((remaining - applyAmt).toFixed(2));
        }

        if (remaining > 0) {
          const { data: openLockers } = await supabase
            .from('locker_allocations')
            .select('*')
            .eq('member_id', member.id)
            .gt('due_amount', 0)
            .eq('status', 'active')
            .order('start_date', { ascending: true });

          for (const la of openLockers || []) {
            if (remaining <= 0) break;
            const applyAmt = Math.min(remaining, Number(la.due_amount));
            const newPaid = Number((Number(la.paid_amount) + applyAmt).toFixed(2));
            const newDue = Number(Math.max(0, Number(la.due_amount) - applyAmt).toFixed(2));
            await supabase.from('locker_allocations').update({ paid_amount: newPaid, due_amount: newDue }).eq('id', la.id);
            if (!primaryLockerAllocId) primaryLockerAllocId = la.id;
            allocations.push({ target: 'locker', id: la.id, applied: applyAmt, remaining_due: newDue });
            remaining = Number((remaining - applyAmt).toFixed(2));
          }
        }
      }

      const { data: paymentRow, error: payErr } = await supabase
        .from('payments')
        .insert({
          receipt_no,
          member_id: member.id,
          membership_id: primaryMembershipId,
          locker_allocation_id: primaryLockerAllocId,
          payment_type,
          amount: numericAmount,
          payment_method,
          transaction_ref: transaction_ref || null,
          status: 'completed',
          notes: notes || (allocations.length ? `Allocated across ${allocations.length} due item(s)` : 'Direct payment'),
          created_by: auth.user.email,
          paid_at: new Date().toISOString(),
        })
        .select('*, members(id, member_code, full_name, email, phone)')
        .single();

      if (payErr) throw payErr;

      await Promise.all([
        dispatchNotificationRecord({
          member_id: member.id,
          user_id: member.user_id,
          channel: 'in_app',
          event_type: 'payment_receipt',
          title: `Payment Receipt ${receipt_no}`,
          message: `Received ₹${numericAmount} via ${payment_method.toUpperCase()} from ${member.full_name}.`,
        }),
        dispatchNotificationRecord({
          member_id: member.id,
          user_id: member.user_id,
          channel: 'email',
          event_type: 'payment_receipt',
          title: `24SevenLibrary Receipt ${receipt_no}`,
          message: `Thank you ${member.full_name}. Payment of ₹${numericAmount} via ${payment_method.toUpperCase()} has been recorded.`,
          recipient: member.email,
        }),
      ]);

      await writeAuditLog(auth, 'record_payment', 'payments', paymentRow.id, {
        receipt_no,
        amount: numericAmount,
        payment_type,
        allocations,
      });

      return res.status(201).json({ payment: paymentRow, allocations });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Payments API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
