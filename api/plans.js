import supabase from './db-client.js';
import { applyCors, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('membership_plans')
        .select('*')
        .order('price', { ascending: true });
      if (error) throw error;
      return res.status(200).json(data || []);
    }

    if (req.method === 'POST') {
      if (!requireRoles(auth, ['admin', 'manager'], res)) return;
      const { name, code, duration_days, price, shift_type, locker_included = false, description = '', is_active = true } = req.body;
      if (!name || !code || !duration_days || price == null || !shift_type) {
        return res.status(400).json({ error: 'name, code, duration_days, price, and shift_type are required' });
      }
      const { data, error } = await supabase
        .from('membership_plans')
        .insert({
          name,
          code: code.toUpperCase(),
          duration_days: Number(duration_days),
          price: Number(price),
          shift_type,
          locker_included: Boolean(locker_included),
          description,
          is_active: Boolean(is_active),
        })
        .select()
        .single();
      if (error) throw error;
      await writeAuditLog(auth, 'create_plan', 'membership_plans', data.id, data);
      return res.status(201).json(data);
    }

    if (req.method === 'PUT') {
      if (!requireRoles(auth, ['admin', 'manager'], res)) return;
      const { id, ...updates } = req.body;
      if (!id) return res.status(400).json({ error: 'Plan id is required' });
      const { data, error } = await supabase
        .from('membership_plans')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (error) throw error;
      await writeAuditLog(auth, 'update_plan', 'membership_plans', id, updates);
      return res.status(200).json(data);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Plans API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
