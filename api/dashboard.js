import supabase from './db-client.js';
import { applyCors, getAuthContext } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    const [
      membersRes,
      membershipsRes,
      paymentsRes,
      lockersRes,
      seatsRes,
      attendanceRes,
      notificationsRes,
    ] = await Promise.all([
      supabase.from('members').select('id, member_code, full_name, email, status, user_id, joined_at'),
      supabase.from('memberships').select('id, member_id, plan_id, start_date, end_date, net_amount, paid_amount, due_amount, status, membership_plans(name, shift_type)'),
      supabase.from('payments').select('id, receipt_no, member_id, payment_type, amount, payment_method, status, paid_at, members(full_name, member_code)').order('paid_at', { ascending: false }),
      supabase.from('lockers').select('id, locker_number, zone, status, monthly_fee'),
      supabase.from('seats').select('id, seat_number, zone, status'),
      supabase.from('attendance_logs').select('id, member_id, seat_id, check_in_at, check_out_at, duration_minutes, members(full_name, member_code), seats(seat_number, zone)').order('check_in_at', { ascending: false }).limit(100),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(15),
    ]);

    if (membersRes.error) throw membersRes.error;
    if (membershipsRes.error) throw membershipsRes.error;
    if (paymentsRes.error) throw paymentsRes.error;
    if (lockersRes.error) throw lockersRes.error;
    if (seatsRes.error) throw seatsRes.error;
    if (attendanceRes.error) throw attendanceRes.error;

    let members = membersRes.data || [];
    let memberships = membershipsRes.data || [];
    let payments = paymentsRes.data || [];
    const lockers = lockersRes.data || [];
    const seats = seatsRes.data || [];
    let attendance = attendanceRes.data || [];

    // Member self-service scope
    if (auth.role === 'member') {
      const ownMember = members.find((m) => m.user_id === auth.user.id || m.email === auth.user.email);
      const ownId = ownMember?.id ?? -1;
      members = members.filter((m) => m.id === ownId);
      memberships = memberships.filter((ms) => ms.member_id === ownId);
      payments = payments.filter((p) => p.member_id === ownId);
      attendance = attendance.filter((a) => a.member_id === ownId);
    }

    const now = new Date();
    const sevenDaysLater = new Date(now.getTime() + 7 * 86400000);

    const activeMembersCount = members.filter((m) => m.status === 'active').length;
    const totalRevenue = payments
      .filter((p) => p.payment_type !== 'refund' && p.status !== 'failed')
      .reduce((acc, p) => acc + Number(p.amount || 0), 0);
    const totalRefunds = payments
      .filter((p) => p.payment_type === 'refund')
      .reduce((acc, p) => acc + Number(p.amount || 0), 0);
    const netCollections = totalRevenue - totalRefunds;

    const totalDues = memberships
      .filter((ms) => ms.status !== 'cancelled')
      .reduce((acc, ms) => acc + Number(ms.due_amount || 0), 0);

    const activeCheckIns = attendance.filter((a) => !a.check_out_at);
    const occupiedSeats = seats.filter((s) => s.status === 'occupied').length;
    const occupiedLockers = lockers.filter((l) => l.status === 'occupied').length;

    const expiringSoon = memberships.filter((ms) => {
      if (ms.status === 'cancelled' || ms.status === 'expired') return false;
      const end = new Date(ms.end_date);
      return end >= now && end <= sevenDaysLater;
    });

    // Monthly revenue & refund aggregation strictly from real payment rows
    const monthlyMap = new Map();
    for (const p of payments) {
      const d = new Date(p.paid_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
      if (!monthlyMap.has(key)) {
        monthlyMap.set(key, { key, month: label, collections: 0, refunds: 0, net: 0 });
      }
      const entry = monthlyMap.get(key);
      if (p.payment_type === 'refund') {
        entry.refunds += Number(p.amount || 0);
      } else if (p.status !== 'failed') {
        entry.collections += Number(p.amount || 0);
      }
      entry.net = entry.collections - entry.refunds;
    }
    const revenueTrend = Array.from(monthlyMap.values()).sort((a, b) => a.key.localeCompare(b.key));

    // Plan distribution from real memberships
    const planMap = new Map();
    for (const ms of memberships) {
      if (ms.status === 'cancelled') continue;
      const name = ms.membership_plans?.name || 'Custom Plan';
      planMap.set(name, (planMap.get(name) || 0) + 1);
    }
    const planDistribution = Array.from(planMap.entries()).map(([name, count]) => ({ name, count }));

    // Zone seat occupancy from real seats
    const zoneMap = new Map();
    for (const s of seats) {
      if (!zoneMap.has(s.zone)) {
        zoneMap.set(s.zone, { zone: s.zone, total: 0, occupied: 0, available: 0 });
      }
      const z = zoneMap.get(s.zone);
      z.total += 1;
      if (s.status === 'occupied') z.occupied += 1;
      if (s.status === 'available') z.available += 1;
    }

    return res.status(200).json({
      kpis: {
        totalMembers: members.length,
        activeMembers: activeMembersCount,
        netCollections,
        totalRevenue,
        totalRefunds,
        totalDues,
        activeCheckIns: activeCheckIns.length,
        totalSeats: seats.length,
        occupiedSeats,
        totalLockers: lockers.length,
        occupiedLockers,
        expiringSoonCount: expiringSoon.length,
      },
      revenueTrend,
      planDistribution,
      zoneOccupancy: Array.from(zoneMap.values()),
      recentPayments: payments.slice(0, 8),
      activeVisitors: activeCheckIns.slice(0, 8),
      expiringMemberships: expiringSoon.slice(0, 8),
      recentNotifications: (notificationsRes.data || []).slice(0, 6),
    });
  } catch (err) {
    console.error('Dashboard API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
