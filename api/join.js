// Lucknow Tpot — one-time Discord invite generator.
//
// Flow: join form -> validate -> create a unique Discord invite
// (max_uses=1, expires in 24h) -> return it to exactly one person.
//
// Required env vars for live mode (set them in Vercel, never in code):
//   DISCORD_BOT_TOKEN   Bot token from the Discord Developer Portal.
//                       The bot needs ONLY "Create Invite" on the
//                       #introductions channel. Never give it Administrator.
//   DISCORD_CHANNEL_ID  ID of the #introductions channel.
// Optional:
//   DISCORD_MOD_WEBHOOK_URL  Private mod channel webhook; each issued
//                            invite is logged there with the X handle.
//   TURNSTILE_SECRET_KEY     Cloudflare Turnstile secret; if set, the
//                            request must carry a valid captcha token.
//
// Without the Discord env vars the endpoint runs in DEMO mode: it
// validates the application and returns a clearly-labelled demo code
// instead of pretending to issue a real invite.

const crypto = require('crypto');

// Best-effort in-memory rate limit (per serverless instance).
// It slows down abuse; it is not a security boundary. The real gates
// are the captcha (optional), the one-use invite, and mod verification
// of the intro post inside Discord.
const hits = new Map();
const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_PER_WINDOW = 5;

function rateLimited(key) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > MAX_PER_WINDOW;
}

function clean(value, max) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, max);
}

async function verifyTurnstile(token, ip) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true; // captcha not configured yet
  if (!token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip: ip }),
    });
    const data = await res.json();
    return data.success === true;
  } catch {
    return false;
  }
}

async function storeApplication(application) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return { stored: false, backedUp: false };
  const record = { ...application, status: 'pending', appliedAt: new Date().toISOString() };
  const payload = JSON.stringify(record, null, 2);
  const stamp = record.appliedAt.replace(/[:.]/g, '-');
  const handle = application.handle.replace('@', '');
  let stored = false;
  let backedUp = false;
  try {
    const { put } = require('@vercel/blob');
    await put(`applications/${stamp}-${handle}.json`, payload,
      { access: 'private', contentType: 'application/json', addRandomSuffix: true });
    stored = true;
    // Backup copy in a separate, date-partitioned prefix. Admin status
    // changes never touch backups/, so this stays a pristine record of
    // every submission exactly as it arrived.
    try {
      await put(`backups/${record.appliedAt.slice(0, 10)}/${stamp}-${handle}.json`, payload,
        { access: 'private', contentType: 'application/json', addRandomSuffix: true });
      backedUp = true;
    } catch (err) {
      console.error('Application backup failed:', err);
    }
  } catch (err) {
    console.error('Application storage failed:', err);
  }
  // Optional off-platform backup: set BACKUP_WEBHOOK_URL in Vercel to
  // POST every application as JSON to an external endpoint (e.g. a
  // Google Apps Script writing to a Sheet, or a private webhook).
  if (process.env.BACKUP_WEBHOOK_URL) {
    try {
      const res = await fetch(process.env.BACKUP_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      if (res.ok) backedUp = true;
    } catch (err) {
      console.error('Backup webhook failed:', err);
    }
  }
  return { stored, backedUp };
}

async function logToMods(application, inviteCode) {
  const url = process.env.DISCORD_MOD_WEBHOOK_URL;
  if (!url) return false;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content:
          `🆕 Invite issued\n` +
          `**Name:** ${application.name}\n` +
          `**X:** ${application.handle}\n` +
          `**Role:** ${application.role}\n` +
          `**Based in:** ${application.area}\n` +
          `**Here for:** ${application.lookingFor}\n` +
          `**Prefers:** ${application.platform}\n` +
          `**Invite code:** \`${inviteCode}\` (one use, 24h)`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

module.exports = async function handler(req, res) {
  // Public aggregate only. Count each X handle once across repeated applications.
  if (req.method === 'GET' && req.query.count === '1') {
    try {
      const { list } = require('@vercel/blob');
      const handles = new Set();
      let cursor;
      do {
        const page = await list({ prefix: 'applications/', limit: 1000, cursor });
        for (const { pathname } of page.blobs) {
          const match = pathname.match(/Z-([a-z0-9_]{1,15})(?:-[^/]+)?\.json$/i);
          if (match) handles.add(match[1].toLowerCase());
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30');
      return res.status(200).json({ count: handles.size });
    } catch {
      return res.status(503).json({ error: 'Count unavailable' });
    }
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const body = typeof req.body === 'string' ? safeParse(req.body) : (req.body || {});

  // Honeypot: real humans never fill the hidden "website" field.
  if (body.website) {
    return res.status(400).json({ error: 'Invalid submission.' });
  }

  const application = {
    name: clean(body.name, 60),
    handle: clean(body.handle, 30).replace(/^@+/, '@'),
    role: clean(body.role, 40),
    roleOther: clean(body.roleOther, 80),
    area: clean(body.area, 60) || 'Lucknow',
    lookingFor: clean(body.lookingFor, 140),
    platform: clean(body.platform, 20),
    email: clean(body.email, 120).toLowerCase(),
    whatsapp: clean(body.whatsapp, 20),
  };

  if (application.role === 'Other' && !application.roleOther) {
    return res.status(400).json({ error: 'You picked "Other" — please tell us what you do / how you define yourself.' });
  }
  if (application.role === 'Other') application.role = `Other: ${application.roleOther}`;
  if (!application.name || !application.role || !application.lookingFor || !['Discord','WhatsApp'].includes(application.platform)) {
    return res.status(400).json({ error: 'Please fill every field.' });
  }
  if (!/^@[A-Za-z0-9_]{1,15}$/.test(application.handle)) {
    return res.status(400).json({ error: 'That X handle doesn\'t look right. Use the format @yourhandle.' });
  }
  if (body.agree !== true) {
    return res.status(400).json({ error: 'Please agree to the rules.' });
  }
  if (application.platform === 'WhatsApp') {
    if (!application.whatsapp || application.whatsapp.replace(/\D/g, '').length < 10) {
      return res.status(400).json({ error: 'Since you prefer WhatsApp, please add a valid WhatsApp number.' });
    }
    if (!application.email) {
      return res.status(400).json({ error: 'Since you prefer WhatsApp, email is required so we can reach you.' });
    }
  }
  if (application.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(application.email)) {
    return res.status(400).json({ error: 'That email looks invalid — fix it or leave it blank.' });
  }
  if (body.dmOpen !== true) {
    return res.status(400).json({ error: 'Please confirm your X DMs are open so we can send your invite.' });
  }
  application.dmOpen = true;

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (rateLimited(ip) || rateLimited(application.handle.toLowerCase())) {
    return res.status(429).json({ error: 'Too many invite requests. Try again in an hour — or use the link you already got.' });
  }

  if (!(await verifyTurnstile(body.turnstileToken, ip))) {
    return res.status(400).json({ error: 'Captcha check failed. Please try again.' });
  }

  const token = process.env.DISCORD_BOT_TOKEN;
  const channelId = process.env.DISCORD_CHANNEL_ID;

  // Application mode (default): never hand out an invite on this page.
  // Store the application privately; a mod verifies the X handle by
  // hand and DMs the invite on X. This stops random/fake handles from
  // walking straight in.
  // Set AUTO_INVITE=true (with a bot token) to switch to instant
  // one-time invites later.
  if (process.env.AUTO_INVITE !== 'true') {
    const { stored, backedUp } = await storeApplication(application);
    const notified = await logToMods(application, '(application — verify X handle)');
    if (!stored && !notified) {
      return res.status(503).json({ error: 'Applications are not open yet. Please try again later.' });
    }
    return res.status(200).json({
      applied: true,
      backedUp,
      name: application.name.split(' ')[0],
      handle: application.handle,
    });
  }

  // Live mode: mint a unique, single-use, 24-hour Discord invite.
  try {
    const discordRes = await fetch(`https://discord.com/api/v10/channels/${channelId}/invites`, {
      method: 'POST',
      headers: {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        max_uses: 1,
        max_age: 24 * 60 * 60, // 24 hours, in seconds
        unique: true, // never reuse a similar invite
        reason: `Lucknow Tpot join form — ${application.handle}`,
      }),
    });

    if (!discordRes.ok) {
      console.error('Discord invite creation failed:', discordRes.status, await discordRes.text());
      return res.status(502).json({ error: 'Discord couldn\'t create your invite right now. Please try again in a few minutes.' });
    }

    const invite = await discordRes.json();
    await logToMods(application, invite.code);

    return res.status(200).json({
      demo: false,
      inviteUrl: `https://discord.gg/${invite.code}`,
      name: application.name.split(' ')[0],
      handle: application.handle,
      expiresInHours: 24,
    });
  } catch (err) {
    console.error('Invite generation error:', err);
    return res.status(502).json({ error: 'Something went wrong generating your invite. Please try again.' });
  }
};

function safeParse(text) {
  try { return JSON.parse(text); } catch { return {}; }
}
