import supabase from './db-client.js';
import { applyCors, getAuthContext, requireRoles, writeAuditLog } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  try {
    const auth = await getAuthContext(req);
    if (!auth.user) return res.status(401).json({ error: 'Authentication required' });

    if (req.method === 'GET') {
      const [{ data: settings }, { data: profiles }, { data: auditLogs }] = await Promise.all([
        supabase.from('integration_settings').select('*').order('id', { ascending: true }),
        ['admin', 'manager'].includes(auth.role)
          ? supabase.from('profiles').select('*').order('created_at', { ascending: true })
          : supabase.from('profiles').select('*').eq('id', auth.user.id),
        ['admin', 'manager'].includes(auth.role)
          ? supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(40)
          : Promise.resolve({ data: [] }),
      ]);

      return res.status(200).json({
        settings: settings || [],
        profiles: profiles || [],
        auditLogs: auditLogs || [],
        envStatus: {
          supabaseConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
          resendEmailConfigured: Boolean(process.env.RESEND_API_KEY),
          whatsappCloudConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
          resendFromEmail: process.env.RESEND_FROM_EMAIL || null,
        },
      });
    }

    if (req.method === 'POST') {
      const { action } = req.body || {};
      if (action === 'sync_profile') {
        if (auth.profile) return res.status(200).json(auth.profile);

        // Determine sensible initial role for newly signed-in users
        const email = (auth.user.email || '').toLowerCase();
        let assignedRole = 'staff';
        if (email === 'admin@24sevenlibrary.com') assignedRole = 'admin';
        else if (email === 'manager@24sevenlibrary.com') assignedRole = 'manager';
        else if (email === 'member@24sevenlibrary.com') assignedRole = 'member';
        else {
          const { count } = await supabase.from('profiles').select('id', { count: 'exact', head: true });
          if (count === 0) assignedRole = 'admin';
        }

        const { data: created, error: createErr } = await supabase
          .from('profiles')
          .upsert({
            id: auth.user.id,
            email,
            full_name: auth.user.user_metadata?.full_name || email.split('@')[0] || 'Library User',
            role: assignedRole,
            branch_name: 'Main 24x7 Flagship Hub',
            is_active: true,
          })
          .select()
          .single();
        if (createErr) throw createErr;
        return res.status(200).json(created);
      }
      return res.status(400).json({ error: 'Unknown POST action' });
    }

    if (req.method === 'PUT') {
      const { type } = req.body;

      if (type === 'integration') {
        if (!requireRoles(auth, ['admin', 'manager'], res)) return;
        const { provider, is_enabled, config_json } = req.body;
        const { data, error } = await supabase
          .from('integration_settings')
          .update({ is_enabled, config_json, updated_at: new Date().toISOString() })
          .eq('provider', provider)
          .select()
          .single();
        if (error) throw error;
        await writeAuditLog(auth, 'update_integration', 'integration_settings', provider, { is_enabled });
        return res.status(200).json(data);
      }

      if (type === 'user_role') {
        if (!requireRoles(auth, ['admin'], res)) return;
        const { profile_id, role, is_active } = req.body;
        const { data, error } = await supabase
          .from('profiles')
          .update({ ...(role ? { role } : {}), ...(is_active !== undefined ? { is_active } : {}) })
          .eq('id', profile_id)
          .select()
          .single();
        if (error) throw error;
        await writeAuditLog(auth, 'update_user_role', 'profiles', profile_id, { role, is_active });
        return res.status(200).json(data);
      }

      return res.status(400).json({ error: 'Invalid settings update type' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    console.error('Settings API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
