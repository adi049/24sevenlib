import supabase from './db-client.js';

export function applyCors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export async function getAuthContext(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return { user: null, profile: null, role: 'guest' };
  }
  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    return { user: null, profile: null, role: 'guest' };
  }
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  return {
    user,
    profile,
    role: profile?.role || 'staff',
  };
}

export function requireRoles(auth, allowedRoles, res) {
  if (!auth.user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return false;
  }
  if (!allowedRoles.includes(auth.role)) {
    res.status(403).json({
      error: `Access denied for role '${auth.role}'. Required: ${allowedRoles.join(', ')}.`,
    });
    return false;
  }
  return true;
}

export async function writeAuditLog(auth, action, entityType, entityId, details = {}) {
  try {
    await supabase.from('audit_logs').insert({
      actor_email: auth?.user?.email || 'system',
      actor_role: auth?.role || 'system',
      action,
      entity_type: entityType,
      entity_id: entityId != null ? String(entityId) : null,
      details,
    });
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

export async function dispatchNotificationRecord({
  member_id = null,
  user_id = null,
  channel = 'in_app',
  event_type = 'system_alert',
  title,
  message,
  recipient = null,
}) {
  let status = 'delivered';
  let provider_response = 'In-app notification delivered via Supabase Realtime';

  if (channel === 'email') {
    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || '24SevenLibrary <noreply@24sevenlibrary.com>';
    if (!resendKey) {
      status = 'pending_config';
      provider_response = 'RESEND_API_KEY not configured on server. Add credentials in Setup to enable real email delivery.';
    } else if (!recipient) {
      status = 'failed';
      provider_response = 'Missing recipient email address.';
    } else {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [recipient],
            subject: title,
            html: `<div style="font-family:Inter,sans-serif;background:#0b1222;color:#e2e8f0;padding:24px;border-radius:12px"><h2 style="color:#22d3ee;margin-top:0">${title}</h2><p style="line-height:1.6">${message}</p><hr style="border-color:#1e293b"/><small style="color:#94a3b8">24SevenLibrary Management ERP</small></div>`,
          }),
        });
        const json = await resp.json();
        if (resp.ok) {
          status = 'delivered';
          provider_response = `Resend Message ID: ${json.id}`;
        } else {
          status = 'failed';
          provider_response = json.message || 'Resend API rejected request';
        }
      } catch (err) {
        status = 'failed';
        provider_response = err.message;
      }
    }
  } else if (channel === 'whatsapp') {
    const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
    const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!waToken || !waPhoneId) {
      status = 'pending_config';
      provider_response = 'WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID not configured on server. Add Meta Cloud API credentials to enable WhatsApp delivery.';
    } else if (!recipient) {
      status = 'failed';
      provider_response = 'Missing recipient phone number.';
    } else {
      try {
        const cleanPhone = recipient.replace(/[^\d]/g, '');
        const resp = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'text',
            text: { body: `*${title}*\n${message}` },
          }),
        });
        const json = await resp.json();
        if (resp.ok) {
          status = 'delivered';
          provider_response = `WhatsApp ID: ${json.messages?.[0]?.id || 'sent'}`;
        } else {
          status = 'failed';
          provider_response = json.error?.message || 'WhatsApp API error';
        }
      } catch (err) {
        status = 'failed';
        provider_response = err.message;
      }
    }
  }

  const { data, error } = await supabase
    .from('notifications')
    .insert({
      member_id,
      user_id,
      channel,
      event_type,
      title,
      message,
      recipient,
      status,
      provider_response,
      is_read: false,
    })
    .select()
    .single();

  if (error) {
    console.error('Notification insert failed:', error.message);
    return null;
  }
  return data;
}
