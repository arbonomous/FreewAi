/* Shared helpers for the FreewAI pages. Plain ES2020, no build step. */

const FW = {
  tokenKey: 'freewai_token',

  get token() {
    return localStorage.getItem(this.tokenKey) || '';
  },
  set token(v) {
    if (v) localStorage.setItem(this.tokenKey, v);
    else localStorage.removeItem(this.tokenKey);
  },

  async api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    const res = await fetch(path, { ...options, headers });
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    if (!res.ok) {
      const msg = data?.error?.message || data?.detail?.error?.message || data?.detail || `Request failed (${res.status})`;
      const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      err.status = res.status;
      throw err;
    }
    return data;
  },

  escape(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  },

  badge(status) {
    const known = ['healthy', 'degraded', 'down', 'unconfigured'];
    const cls = known.includes(status) ? status : 'unknown';
    return `<span class="badge ${cls}">${this.escape(status || 'unknown')}</span>`;
  },

  fmtCtx(n) {
    if (!n) return '—';
    if (n >= 1000000) return (n / 1000000).toFixed(n % 1000000 ? 1 : 0) + 'M';
    if (n >= 1000) return Math.round(n / 1000) + 'K';
    return String(n);
  },

  fmtTime(ts) {
    if (!ts) return '—';
    return new Date(ts * 1000).toLocaleString();
  },

  notice(el, message, kind = 'err') {
    if (!el) return;
    if (!message) { el.className = 'hidden'; el.textContent = ''; return; }
    el.className = `notice ${kind}`;
    el.textContent = message;
  },

  copy(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
      if (!btn) return;
      const old = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = old; }, 1200);
    });
  },

  requireAuth() {
    if (!this.token) { window.location.href = '/dashboard'; return false; }
    return true;
  },

  tabs(container, onSelect) {
    container.querySelectorAll('.tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        container.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        onSelect(tab.dataset.key);
      });
    });
  },
};

window.FW = FW;

// Uniformly add the "Free Capacity" link to every page nav (keeps navs in sync
// without editing each HTML file separately). Idempotent.
(function injectCapacityNav() {
  const href = "/capacity";
  document.querySelectorAll(".links, .nav").forEach((nav) => {
    if (nav.querySelector(`a[href="${href}"]`)) return;
    const link = document.createElement("a");
    link.href = href;
    link.textContent = "Free Capacity";
    if (location.pathname === href) link.className = "active";
    // Insert before the GitHub/API/Admin trailing links or at the end.
    nav.appendChild(link);
  });
})();
