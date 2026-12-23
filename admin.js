const loginBox = document.getElementById('login');
const panel = document.getElementById('panel');
const listEl = document.getElementById('list');
const countEl = document.getElementById('count');
const errEl = document.getElementById('login-err');
let applications = [];
let filter = 'all';
let view = 'cards';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = () => sessionStorage.getItem('lt-admin-token') || '';

async function api(method, body) {
  const res = await fetch('/api/applications', {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function fmtDate(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + ' IST';
}

function render() {
  const q = document.getElementById('search').value.trim().toLowerCase();
  const shown = applications.filter((a) =>
    (filter === 'all' || (a.status || 'pending') === filter) &&
    (!q || `${a.name} ${a.handle}`.toLowerCase().includes(q))
  );
  const pending = applications.filter((a) => (a.status || 'pending') === 'pending').length;
  countEl.textContent = `· ${applications.length} total · ${pending} pending`;
  const tally = (key) => applications.reduce((m, a) => { const k = a[key] || '—'; m[k] = (m[k] || 0) + 1; return m; }, {});
  const fmtTally = (m) => Object.entries(m).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k}: <strong>${v}</strong>`).join(' · ');
  document.getElementById('stats').innerHTML =
    `Platform — ${fmtTally(tally('platform'))}<br>Roles — ${fmtTally(tally('role'))}<br>Status — ${fmtTally(tally('status'))}`;
  if (view === 'table' && shown.length) {
    listEl.innerHTML = `<div class="table-wrap"><table><thead><tr>
      <th>Name</th><th>X handle</th><th>Email</th><th>Role</th><th>Here for</th><th>Platform</th><th>Status</th><th>Applied</th><th>Actions</th>
      </tr></thead><tbody>${shown.map((a) => {
        const status = a.status || 'pending';
        const bare = esc(a.handle).replace('@', '');
        return `<tr><td>${esc(a.name)}</td>
        <td><a href="https://x.com/${bare}" target="_blank" rel="noopener">${esc(a.handle)}</a></td>
        <td>${esc(a.email || '—')}</td><td>${esc(a.role)}</td>
        <td class="wrap">${esc(a.lookingFor)}</td><td>${esc(a.platform || '—')}</td>
        <td><span class="badge ${status}">${status}</span></td><td>${fmtDate(a.appliedAt)}</td>
        <td>${status !== 'invited' ? `<button data-path="${esc(a.pathname)}" data-status="invited">Invite</button>` : ''}
        ${status !== 'rejected' ? `<button data-path="${esc(a.pathname)}" data-status="rejected">Reject</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`;
    listEl.querySelectorAll('button[data-status]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await api('PATCH', { pathname: btn.dataset.path, status: btn.dataset.status });
          const app = applications.find((x) => x.pathname === btn.dataset.path);
          if (app) app.status = btn.dataset.status;
          render();
        } catch (e) { alert(e.message); btn.disabled = false; }
      });
    });
    return;
  }
  if (!shown.length) {
    listEl.innerHTML = '<p class="empty">No applications here yet 🫖</p>';
    return;
  }
  listEl.innerHTML = shown.map((a) => {
    const status = a.status || 'pending';
    const handle = esc(a.handle);
    const bare = handle.replace('@', '');
    return `
    <article class="app-card">
      <div class="app-top">
        <span class="app-name">${esc(a.name)} <a href="https://x.com/${bare}" target="_blank" rel="noopener">${handle}</a></span>
        <span class="badge ${status}">${status}</span>
      </div>
      <p class="app-meta">
        ${esc(a.role)} · here for: ${esc(a.lookingFor)} · prefers: <strong>${esc(a.platform || '—')}</strong><br>
        ${a.email ? 'Email: ' + esc(a.email) + ' · ' : ''}DMs open: ${a.dmOpen ? '✅ confirmed' : '—'} · Applied ${fmtDate(a.appliedAt)}
      </p>
      <div class="app-actions">
        <a class="primary" href="https://x.com/${bare}" target="_blank" rel="noopener">Verify on X ↗</a>
        ${status !== 'invited' ? `<button data-path="${esc(a.pathname)}" data-status="invited">Mark invited</button>` : ''}
        ${status !== 'rejected' ? `<button data-path="${esc(a.pathname)}" data-status="rejected">Reject</button>` : ''}
        ${status !== 'pending' ? `<button data-path="${esc(a.pathname)}" data-status="pending">Back to pending</button>` : ''}
      </div>
    </article>`;
  }).join('');
  listEl.querySelectorAll('button[data-status]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        await api('PATCH', { pathname: btn.dataset.path, status: btn.dataset.status });
        const app = applications.find((a) => a.pathname === btn.dataset.path);
        if (app) app.status = btn.dataset.status;
        render();
      } catch (e) {
        alert(e.message);
        btn.disabled = false;
      }
    });
  });
}

async function load() {
  const data = await api('GET');
  applications = data.applications;
  loginBox.hidden = true;
  panel.hidden = false;
  render();
}

document.getElementById('login-btn').addEventListener('click', async () => {
  errEl.textContent = '';
  try {
    const res = await fetch('/api/applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: document.getElementById('password').value.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Login failed.');
    sessionStorage.setItem('lt-admin-token', data.token);
    await load();
  } catch (e) { errEl.textContent = e.message; }
});
document.getElementById('show-pass').addEventListener('change', (e) => {
  document.getElementById('password').type = e.target.checked ? 'text' : 'password';
});
document.getElementById('password').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('login-btn').click();
});
document.getElementById('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(applications, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `lucknow-tpot-applications-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});
document.getElementById('export-csv').addEventListener('click', () => {
  const cols = ['name','handle','email','role','lookingFor','platform','status','dmOpen','appliedAt'];
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [cols.join(','), ...applications.map((a) => cols.map((c) => cell(c === 'status' ? (a.status || 'pending') : a[c])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `lucknow-tpot-applications-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});
document.getElementById('view-toggle').addEventListener('click', (e) => {
  view = view === 'cards' ? 'table' : 'cards';
  e.target.textContent = view === 'cards' ? '▦ Table view' : '▤ Card view';
  render();
});
document.getElementById('refresh').addEventListener('click', () => load().catch((e) => alert(e.message)));
document.getElementById('logout').addEventListener('click', () => {
  sessionStorage.removeItem('lt-admin-token');
  location.reload();
});
document.querySelectorAll('[data-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    filter = btn.dataset.filter;
    render();
  });
});
document.getElementById('search').addEventListener('input', render);

if (token()) load().catch(() => { loginBox.hidden = false; });
else loginBox.hidden = false;
