// Private admin API for Lucknow Tpot applications.
// Requires ADMIN_PASSWORD env var. POST {password} -> signed session token (12h).
// GET/PATCH require that token as Authorization: Bearer <token>. Direct
// endpoint access without a valid token returns 401 and no data.
//   GET   /api/applications            -> list all applications (newest first)
//   PATCH /api/applications {pathname, status} -> update status (pending|invited|rejected)

const crypto = require('crypto');

const attempts = new Map(); // ip -> {count, resetAt} best-effort brute-force brake

function sign(payload) {
  return crypto.createHmac('sha256', process.env.ADMIN_PASSWORD).update(payload).digest('base64url');
}

function issueToken() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 12 * 60 * 60 * 1000 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function validToken(token) {
  if (!token || !token.includes('.')) return false;
  const [payload, signature] = token.split('.');
  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now();
  } catch {
    return false;
  }
}

function checkPassword(req, given) {
  const ip = (req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const entry = attempts.get(ip);
  if (entry && entry.resetAt > now && entry.count >= 20) return 'locked';
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest();
  if (crypto.timingSafeEqual(a, b)) {
    attempts.delete(ip);
    return 'ok';
  }
  if (!entry || entry.resetAt <= now) attempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
  else entry.count += 1;
  return 'denied';
}

async function readApplication(pathname) {
  const { get } = require('@vercel/blob');
  const result = await get(pathname, { access: 'private' });
  if (!result || result.statusCode !== 200) return null;
  const text = await new Response(result.stream).text();
  try {
    return { pathname, ...JSON.parse(text) };
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');

  if (!process.env.ADMIN_PASSWORD) {
    return res.status(503).json({ error: 'Admin password is not set yet. Add ADMIN_PASSWORD in Vercel → lucknow-tpot → Settings → Environment Variables, then redeploy.' });
  }

  // Login: exchange the admin password for a signed, expiring token.
  if (req.method === 'POST') {
    const check = checkPassword(req, (req.body || {}).password);
    if (check === 'locked') return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
    if (check !== 'ok') return res.status(401).json({ error: 'Wrong password.' });
    return res.status(200).json({ token: issueToken() });
  }

  // Every data route requires a valid token — hitting the endpoint
  // directly without one returns nothing.
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!validToken(token)) {
    return res.status(401).json({ error: 'Unauthorized. Log in with the admin password.' });
  }

  try {
    if (req.method === 'GET') {
      const { list } = require('@vercel/blob');
      const applications = [];
      let cursor;
      do {
        const page = await list({ prefix: 'applications/', limit: 100, cursor });
        for (const blob of page.blobs) {
          const app = await readApplication(blob.pathname);
          if (app) applications.push(app);
        }
        cursor = page.hasMore ? page.cursor : undefined;
      } while (cursor);
      applications.sort((x, y) => String(y.appliedAt || '').localeCompare(String(x.appliedAt || '')));
      return res.status(200).json({ applications });
    }

    if (req.method === 'PATCH') {
      const { pathname, status } = req.body || {};
      if (!pathname || !pathname.startsWith('applications/') || pathname.includes('..')) {
        return res.status(400).json({ error: 'Invalid application.' });
      }
      if (!['pending', 'invited', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Invalid status.' });
      }
      const app = await readApplication(pathname);
      if (!app) return res.status(404).json({ error: 'Application not found.' });
      const { pathname: _omit, ...data } = app;
      const { put } = require('@vercel/blob');
      await put(pathname, JSON.stringify({ ...data, status, updatedAt: new Date().toISOString() }, null, 2), {
        access: 'private',
        contentType: 'application/json',
        allowOverwrite: true,
      });
      return res.status(200).json({ ok: true, status });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error('Admin API error:', err);
    return res.status(500).json({ error: 'Something went wrong loading applications.' });
  }
};
