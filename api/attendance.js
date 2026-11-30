import supabase from './db-client.js';
import { applyCors, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('attendance_logs')
        .select('*, members(id, member_code, full_name, phone, email, user_id, assigned_seat_id), seats(id, seat_number, zone, floor)')
        .order('check_in_at', { ascending: false })
        .limit(250);
      if (error) throw error;

      let rows = data || [];
      if (auth.role === 'member') {
        rows = rows.filter((r) => r.members?.user_id === auth.user.id || r.members?.email === auth.user.email);
      }
      return res.status(200).json(rows);
    }

    // Check-In
    if (req.method === 'POST') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const { member_id, seat_id = null, method = 'desk', notes = '' } = req.body;
      if (!member_id) return res.status(400).json({ error: 'member_id is required' });

      const { data: member, error: mErr } = await supabase.from('members').select('*').eq('id', Number(member_id)).single();
      if (mErr || !member) return res.status(404).json({ error: 'Member not found' });
      if (member.status !== 'active') {
        return res.status(400).json({ error: `Member ${member.full_name} is ${member.status}` });
      }

      // Check active open session
      const { data: openSession } = await supabase
        .from('attendance_logs')
        .select('id')
        .eq('member_id', member.id)
        .is('check_out_at', null)
        .maybeSingle();
      if (openSession) {
        return res.status(400).json({ error: `${member.full_name} is already checked in` });
      }

      const targetSeatId = seat_id ? Number(seat_id) : member.assigned_seat_id;
      if (targetSeatId) {
        const { data: seat } = await supabase.from('seats').select('*').eq('id', targetSeatId).single();
        if (seat && (seat.status === 'occupied' || seat.status === 'maintenance')) {
          return res.status(400).json({ error: `Seat ${seat.seat_number} is currently ${seat.status}` });
        }
        if (seat) {
          await supabase.from('seats').update({ status: 'occupied' }).eq('id', targetSeatId);
        }
      }

      const { data: log, error: logErr } = await supabase
        .from('attendance_logs')
        .insert({
          member_id: member.id,
          seat_id: targetSeatId,
          check_in_at: new Date().toISOString(),
          method,
          notes,
        })
        .select('*, members(id, member_code, full_name), seats(id, seat_number, zone)')
        .single();
      if (logErr) throw logErr;

      await writeAuditLog(auth, 'check_in', 'attendance_logs', log.id, { member_id: member.id, seat_id: targetSeatId });
      return res.status(201).json(log);
    }

    // Check-Out
    if (req.method === 'PUT') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const { id } = req.body;
      if (!id) return res.status(400).json({ error: 'Attendance log id is required' });

      const { data: existing, error: exErr } = await supabase
        .from('attendance_logs')
        .select('*, members(assigned_seat_id)')
        .eq('id', Number(id))
        .single();
      if (exErr || !existing) return res.status(404).json({ error: 'Attendance record not found' });
      if (existing.check_out_at) return res.status(400).json({ error: 'Already checked out' });

      const outTime = new Date();
      const inTime = new Date(existing.check_in_at);
      const duration_minutes = Math.max(1, Math.round((outTime.getTime() - inTime.getTime()) / 60000));

      const { data: updated, error: upErr } = await supabase
        .from('attendance_logs')
        .update({
          check_out_at: outTime.toISOString(),
          duration_minutes,
        })
        .eq('id', existing.id)
        .select('*, members(id, member_code, full_name), seats(id, seat_number, zone)')
        .single();
      if (upErr) throw upErr;

      if (existing.seat_id) {
        const nextSeatStatus = existing.members?.assigned_seat_id === existing.seat_id ? 'reserved' : 'available';
        await supabase.from('seats').update({ status: nextSeatStatus }).eq('id', existing.seat_id);
      }

      await writeAuditLog(auth, 'check_out', 'attendance_logs', existing.id, { duration_minutes });
      return res.status(200).json(updated);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Attendance API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
