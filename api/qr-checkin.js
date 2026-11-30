import supabase from './db-client.js';
import { applyCors, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    if (req.method === 'GET') {
      const [{ data: members, error: mErr }, { data: openLogs, error: lErr }] = await Promise.all([
        supabase
          .from('members')
          .select('id, member_code, full_name, status, assigned_seat_id, seats(id, seat_number, zone)')
          .eq('status', 'active')
          .order('member_code', { ascending: true }),
        supabase
          .from('attendance_logs')
          .select('id, member_id, seat_id, check_in_at, seats(seat_number, zone)')
          .is('check_out_at', null),
      ]);

      if (mErr) throw mErr;
      if (lErr) throw lErr;

      const activeMap = new Map();
      for (const log of openLogs || []) {
        activeMap.set(log.member_id, log);
      }

      const students = (members || []).map((m) => {
        const activeSession = activeMap.get(m.id) || null;
        return {
          id: m.id,
          member_code: m.member_code,
          full_name: m.full_name,
          assigned_seat_id: m.assigned_seat_id,
          seat_number: activeSession?.seats?.seat_number || m.seats?.seat_number || 'Flexi',
          zone: activeSession?.seats?.zone || m.seats?.zone || 'Open Study',
          is_checked_in: Boolean(activeSession),
          active_log_id: activeSession?.id || null,
          check_in_at: activeSession?.check_in_at || null,
        };
      });

      return res.status(200).json({
        students,
        inside_count: (openLogs || []).length,
        total_active: students.length,
      });
    }

    if (req.method === 'POST') {
      const { member_id } = req.body || {};
      if (!member_id) {
        return res.status(400).json({ error: 'Please select a student name first.' });
      }

      const { data: member, error: mErr } = await supabase
        .from('members')
        .select('id, member_code, full_name, status, assigned_seat_id, seats(seat_number, zone)')
        .eq('id', Number(member_id))
        .single();

      if (mErr || !member) return res.status(404).json({ error: 'Student not found' });
      if (member.status !== 'active') {
        return res.status(400).json({ error: `Membership for ${member.full_name} is ${member.status}. Please contact front desk.` });
      }

      const { data: openSession } = await supabase
        .from('attendance_logs')
        .select('*')
        .eq('member_id', member.id)
        .is('check_out_at', null)
        .maybeSingle();

      // If already checked in -> Check Out
      if (openSession) {
        const outTime = new Date();
        const inTime = new Date(openSession.check_in_at);
        const duration_minutes = Math.max(1, Math.round((outTime.getTime() - inTime.getTime()) / 60000));

        const { data: updated, error: upErr } = await supabase
          .from('attendance_logs')
          .update({
            check_out_at: outTime.toISOString(),
            duration_minutes,
          })
          .eq('id', openSession.id)
          .select()
          .single();

        if (upErr) throw upErr;

        if (openSession.seat_id) {
          const nextStatus = member.assigned_seat_id === openSession.seat_id ? 'reserved' : 'available';
          await supabase.from('seats').update({ status: nextStatus }).eq('id', openSession.seat_id);
        }

        await writeAuditLog(
          { user: { email: `qr-kiosk (${member.member_code})` }, role: 'qr_kiosk' },
          'qr_check_out',
          'attendance_logs',
          openSession.id,
          { member_code: member.member_code, duration_minutes }
        );

        return res.status(200).json({
          action: 'checked_out',
          member,
          log: updated,
          message: `Checked out! Study session: ${duration_minutes} min.`,
        });
      }

      // Otherwise -> Check In
      let seatId = member.assigned_seat_id || null;
      if (seatId) {
        const { data: seat } = await supabase.from('seats').select('*').eq('id', seatId).single();
        if (seat && seat.status !== 'maintenance') {
          await supabase.from('seats').update({ status: 'occupied' }).eq('id', seatId);
        } else {
          seatId = null;
        }
      }

      const { data: created, error: cErr } = await supabase
        .from('attendance_logs')
        .insert({
          member_id: member.id,
          seat_id: seatId,
          check_in_at: new Date().toISOString(),
          method: 'qr',
          notes: `QR Kiosk check-in (${member.member_code})`,
        })
        .select()
        .single();

      if (cErr) throw cErr;

      await writeAuditLog(
        { user: { email: `qr-kiosk (${member.member_code})` }, role: 'qr_kiosk' },
        'qr_check_in',
        'attendance_logs',
        created.id,
        { member_code: member.member_code, seat_id: seatId }
      );

      return res.status(201).json({
        action: 'checked_in',
        member,
        log: created,
        message: `Welcome ${member.full_name}! Attendance marked.`,
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('QR Check-In API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
