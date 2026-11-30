import supabase from './db-client.js';
import { applyCors, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('seats')
        .select('*')
        .order('seat_number', { ascending: true });
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (req.method === 'POST') {
      if (!requireRoles(auth, ['admin', 'manager'], res)) return;
      const { seat_number, zone, floor, has_power = true } = req.body;
      if (!seat_number || !zone || !floor) {
        return res.status(400).json({ error: 'seat_number, zone, and floor are required' });
      }
      const { data, error } = await supabase
        .from('seats')
        .insert({
          seat_number: seat_number.toUpperCase(),
          zone,
          floor,
          has_power: Boolean(has_power),
          status: 'available',
        })
        .select()
        .single();
      if (error) throw error;
      await writeAuditLog(auth, 'create_seat', 'seats', data.id, data);
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const { id, status } = req.body;
      if (!id || !status) return res.status(400).json({ error: 'Seat id and status are required' });
      const { data, error } = await supabase
        .from('seats')
        .update({ status })
        .eq('id', Number(id))
        .select()
        .single();
      if (error) throw error;
      await writeAuditLog(auth, 'update_seat_status', 'seats', id, { status });
      return res.status(200).json(data);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Seats API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
