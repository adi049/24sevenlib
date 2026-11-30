# 24SevenLibrary Management ERP — Setup & Operations Guide

## 1. Environment Variables
Copy `.env.example` to `.env` (or configure in Vercel / Supabase Dashboard):
- `VITE_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (Server-side only)

## 2. Database Migrations
Run the SQL files in order inside Supabase SQL Editor (or `supabase db push`):
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_rls_and_functions.sql`

Create a public storage bucket named `member-docs` in Supabase Storage for member photos and ID proofs.

## 3. Enabling Automated Email (Resend)
1. Create an API key at [Resend](https://resend.com).
2. Verify your sending domain.
3. Add `RESEND_API_KEY` and `RESEND_FROM_EMAIL` to your Vercel environment variables (and Supabase Edge Function secrets if deploying `dispatch-notifications`).
4. Without `RESEND_API_KEY`, the ERP never simulates email delivery; it marks email dispatches as `pending_config` with a clear diagnostic message.

## 4. Enabling Automated WhatsApp (Meta Cloud API)
1. Create a Meta Developer app with the WhatsApp Business API product.
2. Copy your permanent System User Access Token and Phone Number ID.
3. Add `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` to Vercel environment variables / Edge Function secrets.
4. Without these credentials, WhatsApp dispatches are transparently recorded as `pending_config`.

## 5. Role-Based Access Control
- **Admin**: Full ERP control, refunds, role management, integration setup, audit logs.
- **Manager**: Members, memberships, payments, refunds, lockers, attendance, reports.
- **Staff**: Front-desk check-in/out, member registration, fee collection, locker allocation.
- **Member**: Self-service portal for own membership status, dues, receipts, attendance, and notifications.
