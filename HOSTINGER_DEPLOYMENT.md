# 24SevenLibrary ERP — Hostinger deployment

This repository can run as a same-origin full-stack Node.js application on Hostinger. The React/Vite frontend is built into `dist/`; `server.js` serves those files and mounts the existing `api/*.js` handlers under `/api/*`. Supabase remains the Auth, PostgreSQL and Storage provider.

## Hostinger Web App settings

- Framework preset: **Other** (or Express/Node if the panel permits a custom entry file)
- Runtime: **Node.js 22.x or 24.x**
- Package manager: **npm**
- Build command: `npm run build`
- Entry file / start command: `server.js` / `npm start`
- Output: `dist` (served by the Node process; do not configure the deployment as static-only)

## Required environment variables

Set these in Hostinger's Node.js app Environment Variables. Do not commit real values:

- `VITE_SUPABASE_URL` — Supabase project URL (build-time, browser-safe)
- `VITE_SUPABASE_ANON_KEY` — Supabase publishable key or legacy anon key (build-time, browser-safe)
- `SUPABASE_URL` — same Supabase project URL (server runtime)
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service-role secret (server runtime only; never prefix it with `VITE_` or `NEXT_PUBLIC_`)

Optional integrations: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`.

Keep `VITE_API_BASE_URL` empty so the browser calls the same Hostinger origin. Build-time variables require a redeploy; runtime variables require an application restart or redeploy.

## Health check

After deployment, open `https://YOUR-DOMAIN/api/health`. It should return HTTP 200 with `ok: true` and `apiRoutesLoaded: 12`. If it returns 503, inspect the `missing` array and correct the Hostinger environment variables. If it returns 404, the domain is still serving static files rather than this Node.js application.

## Local production-mode test

```bash
npm ci
npm run build
# Set the four required Supabase environment variables in your local shell first.
npm start
```

Then open `http://localhost:3000/api/health`.

## Important

- Do not disable RLS to make the application work.
- Never put `SUPABASE_SERVICE_ROLE_KEY` in frontend code or any `VITE_*` / `NEXT_PUBLIC_*` variable.
- The service-role client is instantiated only in server-side `api/db-client.js`.
- Deploy this branch to a temporary Hostinger Web App first, verify health and login, then switch the production domain after successful testing.
