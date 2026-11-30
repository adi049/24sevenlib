import supabase from './db-client.js';
import { applyCors, dispatchNotificationRecord, getAuthContext, requireRoles } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('notifications')
        .select('*, members(id, member_code, full_name, email, phone, user_id)')
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;

      let rows = data || [];
      if (auth.role === 'member') {
        rows = rows.filter(
          (n) => n.user_id === auth.user.id || n.members?.user_id === auth.user.id || n.members?.email === auth.user.email
        );
      }
      return res.status(200).json(rows);
    }

    if (req.method === 'POST') {
      if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;
      const { action = 'send', member_id = null, channels = ['in_app'], event_type = 'manual_alert', title, message } = req.body;

      // Batch automated due & expiry reminders
      if (action === 'run_due_reminders') {
        const { data: openDues } = await supabase
          .from('memberships')
          .select('*, members(id, full_name, email, phone, user_id, whatsapp_opt_in)')
          .gt('due_amount', 0)
          .neq('status', 'cancelled');

        const results = [];
        for (const ms of openDues || []) {
          if (!ms.members) continue;
          const reminderTitle = 'Pending Fee Due Reminder';
          const reminderMsg = `Hello ${ms.members.full_name}, you have an outstanding balance of ₹${ms.due_amount} on your library membership. Please clear dues at the desk.`;
          for (const ch of channels) {
            const recipient = ch === 'email' ? ms.members.email : ch === 'whatsapp' ? ms.members.phone : null;
            const rec = await dispatchNotificationRecord({
              member_id: ms.members.id,
              user_id: ms.members.user_id,
              channel: ch,
              event_type: 'due_reminder',
              title: reminderTitle,
              message: reminderMsg,
              recipient,
            });
            if (rec) results.push(rec);
          }
        }
        return res.status(201).json({ count: results.length, notifications: results });
      }

      if (!title || !message) {
        return res.status(400).json({ error: 'title and message are required' });
      }

      let member = null;
      if (member_id) {
        const { data: m } = await supabase.from('members').select('*').eq('id', Number(member_id)).single();
        member = m;
      }

      const created = [];
      for (const ch of channels) {
        const recipient = ch === 'email' ? member?.email : ch === 'whatsapp' ? member?.phone : null;
        const rec = await dispatchNotificationRecord({
          member_id: member?.id || null,
          user_id: member?.user_id || auth.user.id,
          channel: ch,
          event_type,
          title,
          message,
          recipient,
        });
        if (rec) created.push(rec);
      }

      return res.status(201).json({ notifications: created });
    }

    if (req.method === 'PUT') {
      const { id, mark_all_read } = req.body;
      if (mark_all_read) {
        await supabase.from('notifications').update({ is_read: true }).eq('is_read', false);
        return res.status(200).json({ ok: true });
      }
      if (!id) return res.status(400).json({ error: 'Notification id is required' });
      const { data, error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', Number(id))
        .select()
        .single();
      if (error) throw error;
      return res.status(200).json(data);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Notifications API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
