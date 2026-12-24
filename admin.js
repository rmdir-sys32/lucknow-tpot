const loginBox = document.getElementById('login');
const panel = document.getElementById('panel');
const listEl = document.getElementById('list');
const countEl = document.getElementById('count');
const errEl = document.getElementById('login-err');
let applications = [];
let filter = 'all';
let view = 'cards';
const statusLabel = (s) => ({ pending: 'Not sent', invited: 'Sent', rejected: 'Rejected' }[s] || s);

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

function renderCharts() {
  const el = document.getElementById('charts');
  const total = applications.length || 1;
  const count = (fn) => applications.filter(fn).length;
  const wa = count((a) => a.platform === 'WhatsApp');
  const dc = count((a) => a.platform === 'Discord');
  const C = 2 * Math.PI * 42;
  const waLen = (wa / total) * C;
  const donut = `<svg width="110" height="110" viewBox="0 0 110 110">
    <circle cx="55" cy="55" r="42" fill="none" stroke="#e7e5e4" stroke-width="15"/>
    <circle cx="55" cy="55" r="42" fill="none" stroke="#5865f2" stroke-width="15"
      stroke-dasharray="${C}" stroke-dashoffset="${-waLen}" transform="rotate(-90 55 55)"/>
    <circle cx="55" cy="55" r="42" fill="none" stroke="#25d366" stroke-width="15"
      stroke-dasharray="${waLen} ${C}" transform="rotate(-90 55 55)"/>
    <text x="55" y="52" text-anchor="middle" font-size="22" font-weight="800" fill="#1c1917">${applications.length}</text>
    <text x="55" y="70" text-anchor="middle" font-size="10" fill="#78716c">applied</text></svg>`;
  const roles = {};
  applications.forEach((a) => { roles[a.role || '—'] = (roles[a.role || '—'] || 0) + 1; });
  const roleRows = Object.entries(roles).sort((x, y) => y[1] - x[1]).slice(0, 6)
    .map(([k, v]) => `<div class="bar-row"><span>${esc(k)}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.round((v / total) * 100)}%"></div></div>
      <strong>${v}</strong></div>`).join('') || '<p class="empty">No data yet</p>';
  const days = [...Array(7)].map((_, i) => {
    const d = new Date(Date.now() - (6 - i) * 864e5);
    const key = d.toISOString().slice(0, 10);
    return { label: d.toLocaleDateString('en-IN', { weekday: 'narrow' }),
             n: count((a) => (a.appliedAt || '').slice(0, 10) === key) };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.n));
  const dayBars = days.map((d) => `<div class="day-col"><strong style="color:#1c1917">${d.n || ''}</strong>
    <div class="day-bar" style="height:${Math.max(3, (d.n / maxDay) * 72)}px"></div><span>${d.label}</span></div>`).join('');
  const st = (s) => count((a) => (a.status || 'pending') === s);
  el.innerHTML = `<div class="charts">
    <div class="chart-card"><h3>WhatsApp vs Discord</h3><div class="donut-wrap">${donut}
      <div class="legend">
        <span><span class="dot" style="background:#25d366"></span>WhatsApp <b>${wa}</b></span>
        <span><span class="dot" style="background:#5865f2"></span>Discord <b>${dc}</b></span>
      </div></div></div>
    <div class="chart-card"><h3>Who's applying</h3>${roleRows}</div>
    <div class="chart-card"><h3>Last 7 days</h3><div class="day-bars">${dayBars}</div></div>
    <div class="chart-card"><h3>Status</h3>
      <div class="bar-row"><span>Not sent</span><div class="bar-track"><div class="bar-fill" style="width:${(st('pending') / total) * 100}%;background:#f59e0b"></div></div><strong>${st('pending')}</strong></div>
      <div class="bar-row"><span>Sent</span><div class="bar-track"><div class="bar-fill" style="width:${(st('invited') / total) * 100}%;background:#22c55e"></div></div><strong>${st('invited')}</strong></div>
      <div class="bar-row"><span>Rejected</span><div class="bar-track"><div class="bar-fill" style="width:${(st('rejected') / total) * 100}%;background:#ef4444"></div></div><strong>${st('rejected')}</strong></div>
    </div>
  </div>`;
}

function render() {
  const q = document.getElementById('search').value.trim().toLowerCase();
  const shown = applications.filter((a) =>
    (filter === 'all' || (a.status || 'pending') === filter) &&
    (!q || `${a.name} ${a.handle}`.toLowerCase().includes(q))
  );
  const order = { pending: 0, invited: 1, rejected: 2 };
  shown.sort((a, b) => (order[a.status || 'pending'] - order[b.status || 'pending']));
  const pending = applications.filter((a) => (a.status || 'pending') === 'pending').length;
  const sent = applications.filter((a) => (a.status || 'pending') === 'invited').length;
  countEl.textContent = `· ${applications.length} total · ${pending} not sent · ${sent} sent`;
  renderCharts();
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
        <td><span class="badge ${status}">${statusLabel(status)}</span></td><td>${fmtDate(a.appliedAt)}</td>
        <td>${status !== 'invited' ? `<button data-path="${esc(a.pathname)}" data-status="invited">Mark sent</button>` : ''}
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
  listEl.innerHTML = shown.map((a, idx) => {
    const status = a.status || 'pending';
    const handle = esc(a.handle);
    const bare = handle.replace('@', '');
    const section = (title, text, full) => text ? `<div class="app-section${full ? ' full' : ''}"><h4>${title}</h4><p>${esc(text)}</p></div>` : '';
    const linkedinHref = a.linkedin ? (/^https?:\/\//i.test(a.linkedin) ? a.linkedin : 'https://' + a.linkedin.replace(/^\/+/, '')) : '';
    const prevStatus = idx ? (shown[idx - 1].status || 'pending') : null;
    const sectionCount = shown.filter((x) => (x.status || 'pending') === status).length;
    const heading = status !== prevStatus ? `<div class="section-head"><h2>${statusLabel(status)}</h2><span>${sectionCount} ${sectionCount === 1 ? 'person' : 'people'}</span></div>` : '';
    return `${heading}
    <article class="app-card">
      <div class="app-top">
        <span class="app-name">${esc(a.name)}<a href="https://x.com/${bare}" target="_blank" rel="noopener" title="View on X"><svg class="icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M214.75,211.71l-62.6-98.38,61.77-67.95a8,8,0,0,0-11.84-10.76L143.24,99.34,102.75,35.71A8,8,0,0,0,96,32H48a8,8,0,0,0-6.75,12.3l62.6,98.37-61.77,68a8,8,0,1,0,11.84,10.76l58.84-64.72,40.49,63.63A8,8,0,0,0,160,224h48a8,8,0,0,0,6.75-12.29ZM164.39,208,62.57,48h29L193.43,208Z"/></svg>${handle}</a></span>
        <span class="badge ${status}">${statusLabel(status)}</span>
      </div>
      <div class="app-chips">
        <span class="chip">${esc(a.role)}</span>
        <span class="chip">Prefers <strong>${esc(a.platform || '—')}</strong></span>
        <span class="chip">DMs ${a.dmOpen ? '✅ open' : '—'}</span>
        <span class="chip">Applied ${fmtDate(a.appliedAt)}</span>
      </div>
      <div class="app-sections">
        ${section('About', a.about, true)}
        ${section('Currently working on', a.workingOn)}
        ${section('How they can help', a.canHelp)}
        ${section('Here for', a.lookingFor, !a.workingOn && !a.canHelp)}
      </div>
      <div class="app-contact">
        ${a.email ? `<span><svg class="icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M224,48H32a8,8,0,0,0-8,8V192a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V56A8,8,0,0,0,224,48ZM203.43,64,128,133.15,52.57,64ZM216,192H40V74.19l82.59,75.71a8,8,0,0,0,10.82,0L216,74.19V192Z"/></svg><a href="mailto:${esc(a.email)}">${esc(a.email)}</a></span>` : ''}
        ${a.linkedin ? `<span><svg class="icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M216,24H40A16,16,0,0,0,24,40V216a16,16,0,0,0,16,16H216a16,16,0,0,0,16-16V40A16,16,0,0,0,216,24Zm0,192H40V40H216V216ZM96,112v64a8,8,0,0,1-16,0V112a8,8,0,0,1,16,0Zm88,28v36a8,8,0,0,1-16,0V140a20,20,0,0,0-40,0v36a8,8,0,0,1-16,0V112a8,8,0,0,1,15.79-1.78A36,36,0,0,1,184,140ZM100,84A12,12,0,1,1,88,72,12,12,0,0,1,100,84Z"/></svg><a href="${esc(linkedinHref)}" target="_blank" rel="noopener">${esc(a.linkedin)}</a></span>` : ''}
        ${a.whatsapp ? `<span>WhatsApp: ${esc(a.whatsapp)}</span>` : ''}
      </div>
      <div class="app-actions">
        <a class="primary" href="https://x.com/${bare}" target="_blank" rel="noopener"><svg class="icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M214.75,211.71l-62.6-98.38,61.77-67.95a8,8,0,0,0-11.84-10.76L143.24,99.34,102.75,35.71A8,8,0,0,0,96,32H48a8,8,0,0,0-6.75,12.3l62.6,98.37-61.77,68a8,8,0,1,0,11.84,10.76l58.84-64.72,40.49,63.63A8,8,0,0,0,160,224h48a8,8,0,0,0,6.75-12.29ZM164.39,208,62.57,48h29L193.43,208Z"/></svg>Verify on X ↗</a>
        ${status !== 'invited' ? `<button data-path="${esc(a.pathname)}" data-status="invited">Mark sent</button>` : ''}
        ${status !== 'rejected' ? `<button data-path="${esc(a.pathname)}" data-status="rejected">Reject</button>` : ''}
        ${status !== 'pending' ? `<button data-path="${esc(a.pathname)}" data-status="pending">Move to Not sent</button>` : ''}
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

document.getElementById('mark-emailed-sent').addEventListener('click', async (e) => {
  const targets = applications.filter((a) => (a.status || 'pending') === 'pending' && a.email && (a.appliedAt || '') <= '2026-12-24T10:30:00.000Z' && !/(test|form check|asdf)/i.test(`${a.name} ${a.handle} ${a.email}`));
  if (!targets.length) { alert('No pending applicants with an email address.'); return; }
  if (!confirm(`Mark ${targets.length} pending applicants with email as Sent? Rejected and no-email applicants will stay where they are.`)) return;
  e.target.disabled = true;
  e.target.textContent = 'Marking…';
  try {
    for (const app of targets) {
      await api('PATCH', { pathname: app.pathname, status: 'invited' });
      app.status = 'invited';
    }
    render();
  } catch (err) {
    alert(err.message);
  } finally {
    e.target.disabled = false;
    e.target.textContent = '✓ Mark emailed as Sent';
  }
});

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
  const cols = ['name','handle','email','linkedin','whatsapp','role','lookingFor','about','workingOn','canHelp','platform','status','dmOpen','appliedAt'];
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
