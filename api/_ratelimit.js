// Persistent rate limiting backed by the private Vercel Blob store.
// Survives across serverless instances (unlike in-memory counters).
// Falls back to in-memory if Blob is unavailable. Keys are hashed, so
// no raw IPs/handles are stored.
const crypto = require('crypto');
const memory = new Map();

function keyFor(scope, id) {
  const hash = crypto.createHash('sha256').update(`${scope}:${id}`).digest('hex').slice(0, 32);
  return `security/ratelimit/${scope}-${hash}.json`;
}

async function readRecord(pathname) {
  try {
    const { get } = require('@vercel/blob');
    const result = await get(pathname, { access: 'private' });
    if (!result || result.statusCode !== 200) return null;
    return JSON.parse(await new Response(result.stream).text());
  } catch { return null; }
}

async function writeRecord(pathname, record) {
  const { put } = require('@vercel/blob');
  await put(pathname, JSON.stringify(record), {
    access: 'private', contentType: 'application/json', allowOverwrite: true,
  });
}

// Returns true if this hit exceeds `max` within `windowMs`.
async function hit(scope, id, max, windowMs) {
  const now = Date.now();
  const pathname = keyFor(scope, id);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const rec = await readRecord(pathname);
      if (!rec || rec.resetAt <= now) {
        await writeRecord(pathname, { count: 1, resetAt: now + windowMs });
        return false;
      }
      const count = rec.count + 1;
      await writeRecord(pathname, { count, resetAt: rec.resetAt });
      return count > max;
    } catch (err) { console.error('Persistent rate limit failed, using memory:', err); }
  }
  const k = `${scope}:${id}`;
  const rec = memory.get(k);
  if (!rec || rec.resetAt <= now) { memory.set(k, { count: 1, resetAt: now + windowMs }); return false; }
  rec.count += 1;
  return rec.count > max;
}

// Check without recording a hit (for lockout checks before password compare).
async function isLimited(scope, id, max) {
  const now = Date.now();
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const rec = await readRecord(keyFor(scope, id));
      return !!rec && rec.resetAt > now && rec.count >= max;
    } catch { /* fall through */ }
  }
  const rec = memory.get(`${scope}:${id}`);
  return !!rec && rec.resetAt > now && rec.count >= max;
}

async function clear(scope, id) {
  memory.delete(`${scope}:${id}`);
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try { await writeRecord(keyFor(scope, id), { count: 0, resetAt: 0 }); } catch {}
  }
}

module.exports = { hit, isLimited, clear };
