# Lucknow Tpot 🫖

Homepage + application system for a Discord community of tech people from
Lucknow, born on Twitter/X. Live at https://lucknow-tpot.vercel.app

**The idea:** no WhatsApp group (nobody should have to expose their phone
number to meet people), no paid X Community. Admission is manual: the site
never hands out an invite link, so nobody can walk in with a fake handle.

## How it works

1. Visitor applies on the homepage: name, X handle, role, what they're here
   for, plus a required checkbox confirming their X DMs are open.
2. `POST /api/join` validates and rate-limits the application, then stores it
   in a **private Vercel Blob store**. The applicant gets a confirmation —
   no invite link, no code.
3. The admin reviews applications at `/admin` (password login → signed
   12-hour token; the data endpoint returns 401 without one), verifies each
   X handle, and DMs a one-time Discord invite (max uses 1, expires in a day)
   to approved applicants. Applications can be marked invited/rejected.
4. Optional later: set `AUTO_INVITE=true` with a Discord bot token to switch
   to automated one-time invite generation.

## Environment variables

See `.env.example`. Key ones: `ADMIN_PASSWORD` (admin page),
`BLOB_READ_WRITE_TOKEN` (set automatically when the Blob store is connected).
Never commit real values.

## Stack

Static HTML/CSS/JS + Vercel serverless functions (`api/join.js`,
`api/applications.js`). No build step.
