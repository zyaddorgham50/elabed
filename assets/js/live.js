const GH = {
  owner: '',
  repo: '',
  branch: 'main',
  file: 'content.json',
  tokenKey: 'abed_gh_token',
  cache: 'abed_content_v1',
  guard: 'abed_synced'
};

GH.detect = function () {
  const host = location.hostname || '';
  const parts = location.pathname.split('/').filter(Boolean);
  if (host.endsWith('github.io')) {
    GH.owner = host.split('.')[0];
    GH.repo = parts.length ? parts[0] : '';
  }
  return GH.owner && GH.repo;
};

GH.token = function () { return localStorage.getItem(GH.tokenKey) || ''; };

const REMOTE = {
  state: null,
  read() {
    if (this.state) return this.state;
    try { this.state = JSON.parse(localStorage.getItem(GH.cache)) || null; } catch (e) { this.state = null; }
    return this.state;
  },
  save(payload) {
    this.state = payload;
    try { localStorage.setItem(GH.cache, JSON.stringify(payload)); } catch (e) {}
  },
  build(raw) {
    const st = { site: {}, categories: null, products: null };
    if (!raw || typeof raw !== 'object') return null;
    if (raw.site && typeof raw.site === 'object') Object.assign(st.site, raw.site);
    if (Array.isArray(raw.categories) && raw.categories.length) st.categories = raw.categories;
    if (Array.isArray(raw.products) && raw.products.length) st.products = raw.products;
    return st;
  },
  sources() {
    const out = [];
    if (GH.owner && GH.repo) out.push('https://raw.githubusercontent.com/' + GH.owner + '/' + GH.repo + '/' + GH.branch + '/' + GH.file + '?v=' + Date.now());
    out.push(GH.file + '?v=' + Date.now());
    return out;
  },
  async pull() {
    for (const url of REMOTE.sources()) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 4000);
      try {
        const res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
        if (res.ok) {
          const raw = await res.json();
          if (raw && Array.isArray(raw.products)) return REMOTE.build(raw);
        }
      } catch (e) {
      } finally {
        clearTimeout(timer);
      }
    }
    return null;
  },
  apply(st) {
    if (!st || !st.categories) return;
    try { CATEGORIES.length = 0; st.categories.forEach(c => CATEGORIES.push(c)); } catch (e) {}
  },
  async refresh() {
    const next = await REMOTE.pull();
    if (!next) return;
    const prev = REMOTE.read();
    REMOTE.apply(next);
    const same = prev && JSON.stringify(prev) === JSON.stringify(next);
    REMOTE.save(next);
    if (same) return;
    document.dispatchEvent(new CustomEvent('abed:content', { detail: next }));
    if (!sessionStorage.getItem(GH.guard)) {
      sessionStorage.setItem(GH.guard, '1');
      location.replace(location.href);
    }
  }
};

GH.detect();
document.addEventListener('DOMContentLoaded', () => { REMOTE.apply(REMOTE.read()); REMOTE.refresh(); });
