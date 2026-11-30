import supabase from './db-client.js';
import { applyCors, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);

    if (req.method === 'GET') {
      if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

      let query = supabase
        .from('members')
        .select('*, seats(id, seat_number, zone, floor, status), memberships(id, plan_id, start_date, end_date, net_amount, paid_amount, due_amount, status, membership_plans(name, shift_type))')
        .order('id', { ascending: false });

      if (auth.role === 'member') {
        query = query.or(`user_id.eq.${auth.user.id},email.eq.${auth.user.email}`);
      }

      const { data, error } = await query;
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (req.method === 'POST') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const {
        full_name,
        email,
        phone,
        whatsapp_opt_in = true,
        photo_url = null,
        id_proof_url = null,
        id_proof_type = 'National ID',
        address = '',
        emergency_contact = '',
        assigned_seat_id = null,
        status = 'active',
      } = req.body;

      if (!full_name || !email || !phone) {
        return res.status(400).json({ error: 'full_name, email, and phone are required' });
      }

      // Check seat availability if assigned
      if (assigned_seat_id) {
        const { data: seat } = await supabase.from('seats').select('*').eq('id', assigned_seat_id).single();
        if (!seat) return res.status(400).json({ error: 'Selected seat does not exist' });
        if (seat.status === 'occupied' || seat.status === 'maintenance') {
          return res.status(400).json({ error: `Seat ${seat.seat_number} is currently ${seat.status}` });
        }
      }

      // Generate sequential unique Student ID (e.g. 24SL-1001, 24SL-1002, ...)
      const { data: existingCodes } = await supabase
        .from('members')
        .select('member_code');
      let maxNum = 1000;
      for (const row of existingCodes || []) {
        const match = String(row.member_code || '').match(/24SL-(\d+)/i);
        if (match) {
          const num = parseInt(match[1], 10);
          if (num > maxNum) maxNum = num;
        }
      }
      const member_code = `24SL-${maxNum + 1}`;
      const { data, error } = await supabase
        .from('members')
        .insert({
          member_code,
          full_name: full_name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          whatsapp_opt_in: Boolean(whatsapp_opt_in),
          photo_url,
          id_proof_url,
          id_proof_type,
          address,
          emergency_contact,
          assigned_seat_id: assigned_seat_id ? Number(assigned_seat_id) : null,
          status,
        })
        .select('*, seats(id, seat_number, zone, floor, status)')
        .single();

      if (error) throw error;

      if (assigned_seat_id) {
        await supabase.from('seats').update({ status: 'reserved' }).eq('id', Number(assigned_seat_id));
      }

      await writeAuditLog(auth, 'create_member', 'members', data.id, { member_code: data.member_code, full_name: data.full_name });
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const { id, assigned_seat_id, ...updates } = req.body;
      if (!id) return res.status(400).json({ error: 'Member id is required' });

      const { data: existing } = await supabase.from('members').select('*').eq('id', id).single();
      if (!existing) return res.status(404).json({ error: 'Member not found' });

      const nextSeatId = assigned_seat_id === undefined ? existing.assigned_seat_id : (assigned_seat_id ? Number(assigned_seat_id) : null);

      if (nextSeatId !== existing.assigned_seat_id) {
        if (existing.assigned_seat_id) {
          await supabase.from('seats').update({ status: 'available' }).eq('id', existing.assigned_seat_id);
        }
        if (nextSeatId) {
          const { data: targetSeat } = await supabase.from('seats').select('*').eq('id', nextSeatId).single();
          if (!targetSeat || targetSeat.status === 'maintenance') {
            return res.status(400).json({ error: 'Target seat is unavailable' });
          }
          await supabase.from('seats').update({ status: 'reserved' }).eq('id', nextSeatId);
        }
      }

      const payload = {
        ...updates,
        assigned_seat_id: nextSeatId,
      };
      delete payload.seats;
      delete payload.memberships;

      const { data, error } = await supabase
        .from('members')
        .update(payload)
        .eq('id', id)
        .select('*, seats(id, seat_number, zone, floor, status)')
        .single();

      if (error) throw error;
      await writeAuditLog(auth, 'update_member', 'members', id, payload);
      return res.status(200).json(data);
    }

    if (req.method === 'DELETE') {
      if (!requireRoles(auth, ['admin', 'manager'], res)) return;
      const id = req.body?.id || req.query?.id;
      if (!id) return res.status(400).json({ error: 'Member id is required' });

      const { data: existing } = await supabase.from('members').select('assigned_seat_id, full_name').eq('id', id).single();
      if (existing?.assigned_seat_id) {
        await supabase.from('seats').update({ status: 'available' }).eq('id', existing.assigned_seat_id);
      }

      const { error } = await supabase.from('members').delete().eq('id', id);
      if (error) throw error;

      await writeAuditLog(auth, 'delete_member', 'members', id, { full_name: existing?.full_name });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Members API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
