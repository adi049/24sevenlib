import supabase from './db-client.js';
import { applyCors, getAuthContext, requireRoles } from './_auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const auth = await getAuthContext(req);
    if (!requireRoles(auth, ['admin', 'manager', 'staff'], res)) return;

    const { fileName, fileBase64, contentType, folder = 'general' } = req.body;
    if (!fileName || !fileBase64 || !contentType) {
      return res.status(400).json({ error: 'fileName, fileBase64, and contentType are required' });
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${folder}/${Date.now()}-${safeName}`;
    const buffer = Buffer.from(fileBase64, 'base64');

    const { error } = await supabase.storage
      .from('member-docs')
      .upload(path, buffer, { contentType, upsert: true });

    if (error) throw error;

    const { data: urlData } = supabase.storage.from('member-docs').getPublicUrl(path);
    return res.status(200).json({ url: urlData.publicUrl, path });
  } catch (err) {
    console.error('Upload API error:', err);
    return res.status(500).json({ error: err.message });
  }
}
