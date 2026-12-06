import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import dashboard from './api/dashboard.js';
import members from './api/members.js';
import memberships from './api/memberships.js';
import payments from './api/payments.js';
import plans from './api/plans.js';
import lockers from './api/lockers.js';
import seats from './api/seats.js';
import attendance from './api/attendance.js';
import notifications from './api/notifications.js';
import settings from './api/settings.js';
import upload from './api/upload.js';
import qrCheckin from './api/qr-checkin.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 3000);
const API = new Map([
  ['/api/dashboard', dashboard],
  ['/api/members', members],
  ['/api/memberships', memberships],
  ['/api/payments', payments],
  ['/api/plans', plans],
  ['/api/lockers', lockers],
  ['/api/seats', seats],
  ['/api/attendance', attendance],
  ['/api/notifications', notifications],
  ['/api/settings', settings],
  ['/api/upload', upload],
  ['/api/qr-checkin', qrCheckin],
]);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

function responseAdapter(res) {
  return {
    status(code) { res.statusCode = code; return this; },
    setHeader(name, value) { res.setHeader(name, value); return this; },
    json(value) {
      if (res.writableEnded) return this;
      res.statusCode ||= 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(value));
      return this;
    },
    end(value) {
      if (!res.writableEnded) res.end(value);
      return this;
    },
  };
}

async function readJsonBody(req) {
  if (['GET', 'HEAD'].includes(req.method)) return {};
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 25 * 1024 * 1024) {
      const error = new Error('Request body too large (maximum 25 MB).');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!size) return {};
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  const type = String(req.headers['content-type'] || '');
  if (type.includes('application/json')) {
    try { return JSON.parse(raw); }
    catch {
      const error = new Error('Invalid JSON request body.');
      error.statusCode = 400;
      throw error;
    }
  }
  return {};
}

async function serveStatic(req, res, pathname) {
  let requested = decodeURIComponent(pathname);
  if (requested === '/') requested = '/index.html';
  const safePath = path.resolve(DIST, '.' + requested);
  if (safePath !== DIST && !safePath.startsWith(DIST + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  let filePath = safePath;
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = path.join(filePath, 'index.html');
  } catch {
    // Client-side routes fall back to the SPA entry point.
    filePath = path.join(DIST, 'index.html');
  }

  try {
    const data = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  } catch {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build not found. Run npm run build before starting the server.');
  }
}

const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url || '/', 'http://localhost'); }
  catch { res.writeHead(400).end('Bad Request'); return; }

  if (url.pathname === '/api/health') {
    const configured = Boolean(
      (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
    );
    res.writeHead(configured ? 200 : 503, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify({
      ok: configured,
      service: '24SevenLibrary ERP API',
      mode: process.env.NODE_ENV || 'production',
      backendConfigured: configured,
      apiRoutesLoaded: API.size,
      missing: [
        ...(!(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) ? ['SUPABASE_URL'] : []),
        ...(!process.env.SUPABASE_SERVICE_ROLE_KEY ? ['SUPABASE_SERVICE_ROLE_KEY'] : []),
      ],
    }));
    return;
  }

  const handler = API.get(url.pathname);
  if (handler) {
    try {
      req.body = await readJsonBody(req);
      req.query = Object.fromEntries(url.searchParams.entries());
      await handler(req, responseAdapter(res));
      if (!res.writableEnded) {
        res.writeHead(204);
        res.end();
      }
    } catch (error) {
      console.error('API adapter error:', error);
      if (!res.headersSent) {
        res.writeHead(error.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      }
      if (!res.writableEnded) res.end(JSON.stringify({ error: error.message || 'Internal server error' }));
    }
    return;
  }

  if (url.pathname.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'API route not found', path: url.pathname }));
    return;
  }

  await serveStatic(req, res, url.pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('[24SevenLibrary] Node API server listening on port ' + PORT);
  console.log('[24SevenLibrary] API routes loaded: ' + API.size);
  console.log('[24SevenLibrary] Supabase configured: ' + Boolean(
    (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  ));
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
