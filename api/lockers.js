import supabase from './db-client.js';
import { applyCors, dispatchNotificationRecord, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      const [{ data: lockers, error: lErr }, { data: allocations, error: aErr }] = await Promise.all([
        supabase.from('lockers').select('*').order('locker_number', { ascending: true }),
        supabase
          .from('locker_allocations')
          .select('*, members(id, member_code, full_name, phone, user_id, email), lockers(locker_number, zone, size)')
          .order('created_at', { ascending: false }),
      ]);
      if (lErr) throw lErr;
      if (aErr) throw aErr;

      let activeAllocations = allocations || [];
      if (auth.role === 'member') {
        activeAllocations = activeAllocations.filter(
          (a) => a.members?.user_id === auth.user.id || a.members?.email === auth.user.email
        );
      }
      return res.status(200).json({ lockers: lockers || [], allocations: activeAllocations });
    }

    if (req.method === 'POST') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const { action = 'allocate', locker_number, zone, size, monthly_fee, notes } = req.body;

      // Create new locker inventory item
      if (action === 'create_locker') {
        if (!requireRoles(auth, ['admin', 'manager'], res)) return;
        if (!locker_number || !zone || !size || monthly_fee == null) {
          return res.status(400).json({ error: 'locker_number, zone, size, and monthly_fee are required' });
        }
        const { data, error } = await supabase
          .from('lockers')
          .insert({
            locker_number: locker_number.toUpperCase(),
            zone,
            size,
            monthly_fee: Number(monthly_fee),
            status: 'available',
            notes: notes || null,
          })
          .select()
          .single();
        if (error) throw error;
        await writeAuditLog(auth, 'create_locker', 'lockers', data.id, data);
        return res.status(201).json(data);
      }

      // Allocate locker to member
      const { locker_id, member_id, months = 1, deposit_amount = 0, paid_amount = 0, payment_method = 'upi' } = req.body;
      if (!locker_id || !member_id) {
        return res.status(400).json({ error: 'locker_id and member_id are required' });
      }

      const [{ data: locker }, { data: member }] = await Promise.all([
        supabase.from('lockers').select('*').eq('id', Number(locker_id)).single(),
        supabase.from('members').select('*').eq('id', Number(member_id)).single(),
      ]);

      if (!locker) return res.status(404).json({ error: 'Locker not found' });
      if (!member) return res.status(404).json({ error: 'Member not found' });
      if (locker.status !== 'available') {
        return res.status(400).json({ error: `Locker ${locker.locker_number} is currently ${locker.status}` });
      }

      const totalFee = Number((Number(locker.monthly_fee) * Number(months) + Number(deposit_amount || 0)).toFixed(2));
      const paid = Math.min(totalFee, Math.max(0, Number(paid_amount || 0)));
      const due = Number((totalFee - paid).toFixed(2));

      const start = new Date();
      const end = new Date(start.getTime() + Number(months) * 30 * 86400000);

      const { data: alloc, error: allocErr } = await supabase
        .from('locker_allocations')
        .insert({
          locker_id: locker.id,
          member_id: member.id,
          start_date: start.toISOString(),
          end_date: end.toISOString(),
          monthly_fee: Number(locker.monthly_fee),
          deposit_amount: Number(deposit_amount || 0),
          paid_amount: paid,
          due_amount: due,
          status: 'active',
        })
        .select('*, members(id, member_code, full_name), lockers(locker_number, zone)')
        .single();
      if (allocErr) throw allocErr;

      await supabase.from('lockers').update({ status: 'occupied' }).eq('id', locker.id);

      if (paid > 0) {
        const receipt_no = `RCP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
        await supabase.from('payments').insert({
          receipt_no,
          member_id: member.id,
          locker_allocation_id: alloc.id,
          payment_type: 'locker',
          amount: paid,
          payment_method,
          status: 'completed',
          notes: `Locker ${locker.locker_number} allocation (${months} month(s))`,
          created_by: auth.user.email,
          paid_at: new Date().toISOString(),
        });
      }

      await dispatchNotificationRecord({
        member_id: member.id,
        user_id: member.user_id,
        channel: 'in_app',
        event_type: 'locker_assigned',
        title: `Locker ${locker.locker_number} Assigned`,
        message: `Locker ${locker.locker_number} (${locker.zone}) assigned to ${member.full_name} until ${end.toLocaleDateString()}.`,
      });

      await writeAuditLog(auth, 'allocate_locker', 'locker_allocations', alloc.id, { locker_id: locker.id, member_id: member.id, paid, due });
      return res.status(201).json(alloc);
    }

    if (req.method === 'PUT') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const { action, allocation_id, locker_id, status } = req.body;

      if (action === 'release' && allocation_id) {
        const { data: alloc, error: aErr } = await supabase
          .from('locker_allocations')
          .select('*')
          .eq('id', Number(allocation_id))
          .single();
        if (aErr || !alloc) return res.status(404).json({ error: 'Allocation not found' });

        await supabase.from('locker_allocations').update({ status: 'released' }).eq('id', alloc.id);
        await supabase.from('lockers').update({ status: 'available' }).eq('id', alloc.locker_id);
        await writeAuditLog(auth, 'release_locker', 'locker_allocations', alloc.id, { locker_id: alloc.locker_id });
        return res.status(200).json({ ok: true });
      }

      if (locker_id && status) {
        const { data, error } = await supabase.from('lockers').update({ status }).eq('id', Number(locker_id)).select().single();
        if (error) throw error;
        await writeAuditLog(auth, 'update_locker_status', 'lockers', locker_id, { status });
        return res.status(200).json(data);
      }

      return res.status(400).json({ error: 'Invalid PUT action' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Lockers API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
