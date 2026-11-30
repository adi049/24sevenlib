# Publishing 24SevenLibrary ERP on Hostinger + Vercel/Supabase

## Project Folder Organization
- `src/` — Modular React 19 frontend (`pages/`, `components/`, `contexts/`, `hooks/`, `services/`, `lib/`)
- `api/` — Serverless Node.js API routes (`members.js`, `memberships.js`, `payments.js`, `lockers.js`, `seats.js`, `attendance.js`, `notifications.js`, `dashboard.js`, `settings.js`, `upload.js`)
- `supabase/migrations/` — PostgreSQL DDL & RLS SQL migrations
- `supabase/functions/` — Deno Edge Function for Email & WhatsApp dispatch
- `public/.htaccess` — Apache SPA rewrite rules pre-included for Hostinger `public_html/`

## Option A: Hostinger Shared / Business Web Hosting (Frontend) + Vercel API Backend
1. Run `npm install && npm run build` locally.
2. Vite generates the production bundle inside `dist/` (including `.htaccess` automatically copied from `public/`).
3. Log in to **Hostinger hPanel -> File Manager -> `public_html/`**.
4. Upload all contents inside `dist/` directly into `public_html/`.
5. Deploy the `api/` serverless functions to Vercel (or Hostinger Node.js App) and set your environment variables from `.env.example`.

## Option B: Hostinger Node.js / Cloud Hosting (Full Stack)
1. Upload the entire repository ZIP (excluding `node_modules/`).
2. Set environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, plus optional `RESEND_API_KEY` & `WHATSAPP_ACCESS_TOKEN`).
3. Build command: `npm install && npm run build`.
4. Ensure PostgreSQL migrations in `supabase/migrations/` are executed in your Supabase project.
