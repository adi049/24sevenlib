// Supabase Edge Function: dispatch-notifications
// Deploy via: supabase functions deploy dispatch-notifications
// Required secrets (optional until activated): RESEND_API_KEY, RESEND_FROM_EMAIL, WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json();
    const {
      member_id = null,
      user_id = null,
      channel = 'in_app',
      event_type = 'manual_alert',
      title,
      message,
      recipient = null,
    } = body;

    if (!title || !message) {
      return new Response(JSON.stringify({ error: 'title and message are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let status = 'delivered';
    let providerResponse = 'Stored in-app notification';

    if (channel === 'email') {
      const resendKey = Deno.env.get('RESEND_API_KEY');
      const fromEmail = Deno.env.get('RESEND_FROM_EMAIL') || 'notifications@24sevenlibrary.com';

      if (!resendKey) {
        status = 'pending_config';
        providerResponse = 'RESEND_API_KEY secret is not configured in Supabase Edge Function secrets.';
      } else if (!recipient) {
        status = 'failed';
        providerResponse = 'Recipient email address is missing.';
      } else {
        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [recipient],
            subject: title,
            html: `<div style="font-family:sans-serif;padding:16px"><h2>${title}</h2><p>${message}</p><hr/><small>24SevenLibrary Management ERP</small></div>`,
          }),
        });
        const emailJson = await emailRes.json();
        if (emailRes.ok) {
          status = 'delivered';
          providerResponse = `Resend ID: ${emailJson.id}`;
        } else {
          status = 'failed';
          providerResponse = emailJson.message || 'Resend API request failed';
        }
      }
    } else if (channel === 'whatsapp') {
      const waToken = Deno.env.get('WHATSAPP_ACCESS_TOKEN');
      const waPhoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');

      if (!waToken || !waPhoneId) {
        status = 'pending_config';
        providerResponse = 'WHATSAPP_ACCESS_TOKEN or WHATSAPP_PHONE_NUMBER_ID is not configured.';
      } else if (!recipient) {
        status = 'failed';
        providerResponse = 'Recipient phone number is missing.';
      } else {
        const cleanPhone = recipient.replace(/[^\d]/g, '');
        const waRes = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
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
        const waJson = await waRes.json();
        if (waRes.ok) {
          status = 'delivered';
          providerResponse = `WhatsApp Message ID: ${waJson.messages?.[0]?.id || 'sent'}`;
        } else {
          status = 'failed';
          providerResponse = waJson.error?.message || 'WhatsApp Cloud API failed';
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
        provider_response: providerResponse,
        is_read: false,
      })
      .select()
      .single();

    if (error) throw error;

    return new Response(JSON.stringify({ ok: true, notification: data }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
