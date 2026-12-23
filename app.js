document.getElementById('year').textContent = new Date().getFullYear();

const form = document.getElementById('join-form');
const btn = document.getElementById('join-btn');
const result = document.getElementById('result');

function showResult(kind, html) {
  result.hidden = false;
  result.className = 'result ' + kind;
  result.innerHTML = html;
  result.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

const roleSelect = form.querySelector('[name="role"]');
const roleOtherWrap = document.getElementById('role-other-wrap');
const roleOtherInput = form.querySelector('[name="roleOther"]');
function syncRoleOther() {
  const isOther = roleSelect.value === 'Other';
  roleOtherWrap.hidden = !isOther;
  roleOtherInput.required = isOther;
  if (isOther) roleOtherInput.focus();
}
roleSelect.addEventListener('change', syncRoleOther);

const platformSelect = form.querySelector('[name="platform"]');
const whatsappWrap = document.getElementById('whatsapp-wrap');
const whatsappInput = form.querySelector('[name="whatsapp"]');
const emailInput = form.querySelector('[name="email"]');
function syncPlatform() {
  const isWhatsApp = platformSelect.value === 'WhatsApp';
  whatsappWrap.hidden = !isWhatsApp;
  whatsappInput.required = isWhatsApp;
  emailInput.required = isWhatsApp;
  if (isWhatsApp) whatsappInput.focus();
}
platformSelect.addEventListener('change', syncPlatform);

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  const data = Object.fromEntries(new FormData(form).entries());
  data.agree = form.agree.checked;
  data.dmOpen = form.dmOpen.checked;

  if (!data.name?.trim() || !data.handle?.trim() || !data.role || !data.lookingFor?.trim()) {
    showResult('err', '<h3>Almost there</h3><p>Please fill every field.</p>');
    return;
  }
  if (data.role === 'Other' && !data.roleOther?.trim()) {
    showResult('err', '<h3>Tell us what you do</h3><p>You picked "Other" — please write what you do / how you define yourself.</p>');
    roleOtherInput.focus();
    return;
  }
  if (data.platform === 'WhatsApp' && (!data.whatsapp?.trim() || !data.email?.trim())) {
    showResult('err', '<h3>WhatsApp details needed</h3><p>Since you prefer WhatsApp, please add your WhatsApp number and email so we can reach you.</p>');
    return;
  }
  if (!data.dmOpen) {
    showResult('err', '<h3>Open your X DMs first</h3><p>We send the invite by X DM after verifying your handle — please confirm your DMs are open.</p>');
    return;
  }
  if (!data.agree) {
    showResult('err', '<h3>One tick missing</h3><p>Please agree to the rules to get your invite.</p>');
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Submitting…';

  try {
    const res = await fetch('/api/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      showResult('err', `<h3>Couldn't generate your link</h3><p>${escapeHtml(body.error || 'Something went wrong. Please try again in a minute.')}</p>`);
      return;
    }

    if (body.applied) {
      showResult('ok', `
        <h3>Application received, ${escapeHtml(body.name)} 🫖</h3>
        <p>We'll verify <strong>${escapeHtml(body.handle)}</strong> on X and DM your Discord invite there. Keep your DMs open — no link is given out on this page.</p>`);
    } else if (body.shared) {
      showResult('ok', `
        <h3>You're in, ${escapeHtml(body.name)} 🎉</h3>
        <a class="invite-link" href="${escapeHtml(body.inviteUrl)}" target="_blank" rel="noopener">Join Lucknow Tpot on Discord →</a>
        <p>After joining, introduce yourself with your X handle <strong>${escapeHtml(body.handle)}</strong>.</p>`);
    } else if (body.demo) {
      showResult('ok', `
        <h3>You're on the list, ${escapeHtml(body.name)} 🎉</h3>
        <p>The community server is being set up, so this is a demo code rather than a live Discord invite:</p>
        <span class="invite-link">${escapeHtml(body.code)}</span>
        <p>Once the Discord server and bot are connected, this same form will hand you a real one-time invite link automatically.</p>`);
    } else {
      showResult('ok', `
        <h3>Your personal invite is ready, ${escapeHtml(body.name)} 🎉</h3>
        <p>It works <strong>once</strong> and expires in 24 hours. Don't share it — sharing it means losing your own entry.</p>
        <a class="invite-link" href="${escapeHtml(body.inviteUrl)}" target="_blank" rel="noopener">${escapeHtml(body.inviteUrl)}</a>
        <p>After joining, post your intro in <code>#introductions</code> with your X handle <strong>${escapeHtml(body.handle)}</strong> so a mod can verify you and unlock the server.</p>`);
    }
    form.reset();
  } catch {
    showResult('err', '<h3>Network hiccup</h3><p>We couldn\'t reach the server. Check your connection and try again.</p>');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit application';
  }
});
