/* العبد — الموقع الأساسي */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const fmt = n => new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(Math.round(n));
const STORE = 'abed_site_v1';

function loadState() {
  let remote = null, local = {};
  try { remote = JSON.parse(localStorage.getItem('abed_content_v1')); } catch (e) {}
  try { local = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) {}
  if (!remote) return local;
  const merged = Object.assign({}, local);
  merged.site = Object.assign({}, remote.site || {}, local.site || {});
  if (remote.products) merged.productsList = remote.products;
  if (remote.categories) merged.categoriesList = remote.categories;
  return merged;
}
function saveState(patch) {
  const s = Object.assign(loadState(), patch);
  localStorage.setItem(STORE, JSON.stringify(s));
  return s;
}
function products() {
  if (window.ABED_PRODUCTS && window.ABED_PRODUCTS.length) return window.ABED_PRODUCTS;
  const s = loadState();
  const edits = s.products || {};
  const base = (Array.isArray(s.productsList) && s.productsList.length) ? s.productsList : PRODUCTS;
  return base.map(p => Object.assign({}, p, edits[p.id] || {}));
}
/* أي نص جاي من الداتابيز بيتحول لنص عادي قبل ما يدخل الصفحة */
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function safeImg(name) { const u = img(name); const ok = /^(img\/|https?:|data:image\/)/i.test(u) ? u : 'img/cat-bedroom.webp'; return ok.replace(/["'<>]/g, c => encodeURIComponent(c)); }
function safeHex(v) { return /^#[0-9a-fA-F]{3,8}$/.test(String(v || '')) ? String(v) : '#cccccc'; }
function wa(text) {
  return 'https://wa.me/' + SITE.wa + '?text=' + encodeURIComponent(text);
}
function img(name) { if (!name) return 'img/cat-bedroom.webp'; if (/^(img\/|https?:|data:)/.test(name)) return name; return 'img/' + name + '.webp'; }
/* صور الكروت: نسخة ٣٤٠px أخف بكتير على الموبايل (الكارت عرضه ~١٧٠px) */
function thumbImg(name) {
  if (!name) return 'img/t/cat-bedroom.webp';
  if (/^https?:/.test(name)) return (window.ABED && ABED.card) ? ABED.card(name) : name;
  if (/^(img\/|data:)/.test(name)) return name;
  return 'img/t/' + name + '.webp';
}
function imgs(name) {
  if (!name) return 'img/s/cat-bedroom.webp';
  if (/^https?:/.test(name)) return (window.ABED && ABED.thumb) ? ABED.thumb(name) : name;
  if (/^data:/.test(name)) return name;
  /* مسار كامل img/x.webp كان بيعدّي زي ما هو فالصور الصغيرة كانت بتنزّل النسخة الكبيرة */
  if (/^img\/(s|t|m)\//.test(name)) return name;
  if (/^img\//.test(name)) return name.replace(/^img\//, 'img/s/');
  return 'img/s/' + name + '.webp';
}
/* صورة المنتج الكبيرة: ٧٨٠px على الموبايل بدل ١٢٠٠ — الشاشة ٣٩٠ بكثافة ٢ محتاجة ٧٨٠ بس */
function bigImg(name) {
  if (!name) return 'img/m/cat-bedroom.webp';
  if (/^https?:/.test(name)) return (window.ABED && ABED.thumb) ? ABED.thumb(name) : name;
  if (/^(img\/|data:)/.test(name)) return name;
  return 'img/m/' + name + '.webp';
}
function pdpSrc(name) { return (window.innerWidth <= 900) ? bigImg(name) : img(name); }
function catName(id) { const c = CATEGORIES.find(c => c.id === id); return c ? c.name : id; }
function matName(id) { return (MATERIALS[id] || {}).name || id; }

/* ---------- cost model (shared) ---------- */
function estimate(o) {
  const t = TYPES.find(x => x.id === o.type) || TYPES[0];
  const w = +o.w || t.w, h = +o.h || t.h, d = +o.d || t.d;
  const mat = MATERIALS[o.material] || MATERIALS.melamine;
  const r = Object.assign({}, RATES, loadState().rates || {});
  const area = (2 * (w * h) + 2 * (w * d) + 2 * (h * d)) / 10000; // م²
  const matRate = (r.mat && r.mat[o.material]) || mat.rate;
  const panel = area * matRate;
  const perim = (2 * (w + h)) / 100; // متر طول
  const edgeRate = o.edge === 'e4' ? (r.edge4 || EDGE.e4.rate) : (r.edge2 || EDGE.e2.rate);
  const edge = perim * edgeRate;
  const labor = r.labor[o.type] || 1500;
  let extras = 0;
  const picked = [];
  (o.extras || []).forEach(k => {
    if (r.extras[k]) { extras += r.extras[k]; picked.push([{ drawer: 'أدراج', mirror: 'مرايا', led: 'إضاءة LED', soft: 'مفصلات هيدروليك' }[k], r.extras[k]]); }
  });
  const bedKit = o.type === 'bed' ? (r.bedKit || 0) : 0;
  const base = (panel + edge + labor + extras + bedKit) * (r.margin || 1.25);
  return { area, panel, edge, labor, extras, bedKit, picked, total: base, low: base * 0.9, high: base * 1.15, w, h, d, mat, type: t };
}
function fromPrice(p) {
  return estimate({ type: p.cat === 'wardrobe' ? 'wardrobe' : p.cat === 'bed' ? 'bed' : p.cat === 'office' ? 'office' : p.cat === 'dining' ? 'dining' : p.cat === 'unit' ? 'tv' : p.cat === 'living' ? 'living' : 'bedroom', material: p.material, edge: 'e2', w: p.w, h: p.h, d: p.d }).total;
}

/* ---------- shell ---------- */
const NAV = [
  ['index.html', 'الرئيسية', 'home'],
  ['catalog.html', 'الكتالوج', 'catalog'],
  ['factory.html', 'المصنع', 'factory'],
  ['showroom.html', 'المعرض ٣٦٠°', 'showroom'],
  ['portfolio.html', 'سابقة أعمال', 'portfolio'],
  ['tools.html', 'الحاسبة', 'tools'],
  ['blog.html', 'مقالات', 'blog'],
  ['contact.html', 'تواصل', 'contact']
];

function header(active) {
  const t = document.documentElement.dataset.theme === 'dark';
  return `<div class="progress" id="prog"></div>
  <header class="hdr" id="hdr"><div class="wrap hdr-in">
    <a class="logo" href="index.html"><span class="logo-mark">ع</span><span>${SITE.brand}<small>${SITE.tagline}</small></span></a>
    <nav class="nav">${NAV.map(([h, l, k]) => `<a href="${h}" class="${k === active ? 'on' : ''}">${l}</a>`).join('')}</nav>
    <div class="hdr-act">
      <button class="icon-btn" id="theme" aria-label="تغيير الوضع">${t ? "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><circle cx='12' cy='12' r='4'/><path d='M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4'/></svg>" : "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path d='M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z'/></svg>"}</button>
      <a class="btn btn-accent btn-sm" href="${wa('السلام عليكم، عايز أستفسر عن موبيليات العبد')}" target="_blank" rel="noopener">واتساب</a>
      <button class="icon-btn burger" id="burger" aria-label="القائمة">☰</button>
    </div>
  </div></header>
  <div class="drawer" id="drawer">
    <div class="drawer-top"><span class="logo"><span class="logo-mark">ع</span><span>${SITE.brand}</span></span>
      <button class="icon-btn" id="drawerClose" aria-label="إغلاق">✕</button></div>
    ${NAV.map(([h, l]) => `<a href="${h}">${l}</a>`).join('')}
    <div class="drawer-cta">
      <a class="btn btn-wa" href="${wa('السلام عليكم، عايز أستفسر عن موبيليات العبد')}" target="_blank" rel="noopener">واتساب ${SITE.phone}</a>
      <a class="btn btn-ghost" href="tel:${SITE.phone}">اتصال</a>
    </div>
  </div>`;
}

function footer() {
  return `<footer class="ftr"><div class="wrap">
    <div class="ftr-grid">
      <div>
        <a class="logo" href="index.html" style="color:var(--on-dark)"><span class="logo-mark">ع</span><span>${SITE.brand}<small style="color:rgba(244,236,226,.6)">${SITE.legal}</small></span></a>
        <p style="margin-top:1rem;font-size:.9rem;color:rgba(244,236,226,.7);max-width:34ch">مصنع ومعرض موبيليات في أسيوط. تفصيل على المقاس، وتجهيز للغير: تقطيع وكبس وشريط وCNC.</p>
      </div>
      <div><h4>الموقع</h4><ul>
        ${NAV.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join('')}
      </ul></div>
      <div><h4>خدمات المصنع</h4><ul>
        <li><a href="factory.html#cut">تقطيع</a></li><li><a href="factory.html#press">كبس</a></li>
        <li><a href="factory.html#edge">شريط ٢ و٤ سم</a></li><li><a href="factory.html#cnc">حفر CNC</a></li>
        <li><a href="rfq.html">طلب تسعير</a></li><li><a href="track.html">تتبع طلب</a></li>
      </ul></div>
      <div><h4>تواصل</h4><ul>
        <li><a href="tel:${SITE.phone}">${SITE.phone}</a></li>
        <li><a href="${wa('السلام عليكم')}" target="_blank" rel="noopener">واتساب مباشر</a></li>
        <li>${SITE.address}</li>
        <li>${SITE.hours}</li>
        <li><a href="${SITE.mapUrl}" target="_blank" rel="noopener">افتح على الخريطة ↗</a></li>
      </ul></div>
    </div>
    <div class="ftr-bot"><span>© ${new Date().getFullYear()} ${SITE.legal}. كل الحقوق محفوظة.</span>
      <span>الأسعار على الموقع تقديرية — التسعير النهائي بعد المقاسات.</span></div>
  </div></footer>
  <a class="float-wa" href="${wa('السلام عليكم، عايز أستفسر عن موبيليات العبد')}" target="_blank" rel="noopener" aria-label="واتساب">
    <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20Zm4.5-5.8c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.7 1-.3.2-.5.1a6.5 6.5 0 0 1-3.2-2.8c-.2-.4.2-.4.6-1.2.1-.2 0-.3 0-.4l-.7-1.6c-.2-.4-.4-.4-.5-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.9.7 1.9.5 2.3.4a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.2-.2-.4-.3Z"/></svg>
    <span>كلمنا واتساب</span></a>`;
}

function mount(active) {
  const so = loadState().site; if (so) Object.assign(SITE, so);
  const h = document.createElement('div'); h.innerHTML = header(active);
  const ex = document.getElementById('hdr');
  if (ex) { const d = h.querySelector('#drawer'); if (d && !document.getElementById('drawer')) document.body.append(d); }
  else document.body.prepend(...h.childNodes);
  const f = document.createElement('div'); f.innerHTML = footer();
  document.body.append(...f.childNodes);
  // theme
  const saved = localStorage.getItem('abed_theme');
  if (saved) document.documentElement.dataset.theme = saved;
  const tb = $('#theme');
  if (tb) tb.onclick = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    localStorage.setItem('abed_theme', dark ? 'light' : 'dark');
    tb.innerHTML = dark ? "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path d='M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z'/></svg>" : "<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><circle cx='12' cy='12' r='4'/><path d='M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4'/></svg>";
  };
  const dr = $('#drawer');
  if ($('#burger')) $('#burger').onclick = () => dr.classList.add('open');
  if ($('#drawerClose')) $('#drawerClose').onclick = () => dr.classList.remove('open');
  const hdr = $('#hdr'), prog = $('#prog');
  let maxScroll = document.body.scrollHeight - innerHeight;
  const remeasure = () => { maxScroll = document.body.scrollHeight - innerHeight; };
  addEventListener('resize', remeasure, { passive: true });
  addEventListener('load', remeasure);
  const onScroll = () => {
    hdr.classList.toggle('is-stuck', window.scrollY > 30);
    prog.style.transform = 'scaleX(' + (maxScroll > 0 ? Math.min(1, scrollY / maxScroll) : 0) + ')';
  };
  onFrame(onScroll); onScroll();
  // reveals
  const io = new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
  $$('.reveal').forEach((el, i) => { el.style.setProperty('--d', ((i % 4) * 0.08) + 's'); io.observe(el); });
  // toast helper
  window.toast = (m) => { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t); } t.textContent = m; t.classList.add('show'); clearTimeout(window.__tt); window.__tt = setTimeout(() => t.classList.remove('show'), 2600); };
}

/* ---------- one scroll frame for the whole page ---------- */
const FRAME_FNS = [];
function onFrame(fn) { FRAME_FNS.push(fn); }
(() => {
  let raf = 0;
  const run = () => {
    raf = 0;
    for (let i = 0; i < FRAME_FNS.length; i++) { try { FRAME_FNS[i](); } catch (e) { } }
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(run); }, { passive: true });
  addEventListener('resize', () => { if (!raf) raf = requestAnimationFrame(run); }, { passive: true });
})();

/* ---------- cards ---------- */
function cardHTML(p) {
  const own = p.price && p.price[0] > 0 ? p.price[0] : 0;
  const price = own || p.priceFrom || fromPrice(p);
  const pid = encodeURIComponent(p.id);
  return `<article class="pcard reveal" data-id="${esc(p.id)}" data-cat="${esc(p.cat)}">
    <a class="pcard-img" href="product.html?id=${pid}" aria-label="${esc(p.name)}">
      <img src="${safeImg(thumbImg(p.imgs[0]))}" data-fb="${safeImg(imgs(p.imgs[0]))}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.removeAttribute('data-fb')}" alt="${esc(p.name)} — ${esc(catName(p.cat))}" loading="lazy" fetchpriority="low" decoding="async" width="520" height="440">
      <span class="pcard-tag">${esc(catName(p.cat))}</span></a>
    <div class="pcard-body">
      <h3><a href="product.html?id=${pid}">${esc(p.name)}</a></h3>
      <div class="pcard-meta"><span>${esc(matName(p.material))}</span><span>${esc(p.w)}×${esc(p.d)}×${esc(p.h)} سم</span><span>${esc(p.days)}</span></div>
      <div class="pcard-foot">
        <div class="price">من ${fmt(price)} ج<small>${own ? 'السعر النهائي حسب المقاس والخامة' : 'تقديري — على حسب الخامة'}</small></div>
        <div class="swatches">${p.colors.map(c => `<i class="sw" style="background:${safeHex(c.hex)}" title="${esc(c.n)}"></i>`).join('')}</div>
      </div>
    </div></article>`;
}
function renderGrid(el, list) { el.innerHTML = list.map(cardHTML).join(''); }

/* ---------- catalog ---------- */
function initCatalog() {
  const grid = $('#grid'); if (!grid) return;
  const budgetEl = $('#budget'), budgetOut = $('#budgetOut');
  const state = { cat: 'all', mat: 'all', budget: Number(budgetEl && budgetEl.value) || 40000, sort: 'def', q: '' };
  const render = () => {
    let list = products();
    if (state.cat !== 'all') list = list.filter(p => p.cat === state.cat);
    if (state.mat !== 'all') list = list.filter(p => p.material === state.mat);
    if (state.q) list = list.filter(p => ((p.name || '') + ' ' + (p.desc || '')).includes(state.q));
    /* آخر الدرج معناها "من غير حد" — مش فلتر على ٨٠ ألف */
    const maxB = budgetEl ? +budgetEl.max : 80000;
    list = list.filter(p => { const fp = fromPrice(p); return !isFinite(fp) || state.budget >= maxB || fp <= state.budget; });
    if (state.sort === 'low') list.sort((a, b) => fromPrice(a) - fromPrice(b));
    if (state.sort === 'high') list.sort((a, b) => fromPrice(b) - fromPrice(a));
    $('#count').textContent = list.length + ' قطعة';
    if (!list.length) {
      grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><h3>مفيش قطع في النطاق ده</h3>
        <p class="muted">وسّع الميزانية أو غيّر الخامة، وممكن نعملك القطعة على مقاسك — اسألنا على واتساب.</p>
        <a class="btn btn-accent" href="${wa('السلام عليكم، عايز قطعة بميزانية محددة')}" target="_blank" rel="noopener">اسأل على واتساب</a></div>`;
    } else renderGrid(grid, list);
    // observe new cards
    $$('.reveal', grid).forEach((el, i) => { el.style.setProperty('--d', ((i % 4) * .06) + 's'); setTimeout(() => el.classList.add('in'), 40 + i * 30); });
  };
  $$('[data-cat]').forEach(b => b.onclick = () => { $$('[data-cat]').forEach(x => x.classList.remove('on')); b.classList.add('on'); state.cat = b.dataset.cat; render(); });
  $$('[data-mat]').forEach(b => b.onclick = () => { $$('[data-mat]').forEach(x => x.classList.remove('on')); b.classList.add('on'); state.mat = b.dataset.mat; render(); });
  if (budgetEl) budgetEl.oninput = () => {
    state.budget = +budgetEl.value;
    budgetOut.textContent = state.budget >= +budgetEl.max ? 'من غير حد' : ('لحد ' + fmt(state.budget) + ' ج');
    render();
  };
  if ($('#sort')) $('#sort').onchange = e => { state.sort = e.target.value; render(); };
  if ($('#q')) $('#q').oninput = e => { state.q = e.target.value.trim(); render(); };
  const urlCat = new URLSearchParams(location.search).get('cat');
  if (urlCat) { const b = $(`[data-cat="${urlCat}"]`); if (b) b.click(); }
  render();
  if (window.ABED && ABED.onData) ABED.onData(() => { try { render(); } catch (e) {} });
}

/* ---------- product page ---------- */
function initProduct() {
  const root = $('#pdp'); if (!root) return;
  const id = new URLSearchParams(location.search).get('id');
  const found = id ? products().find(x => x.id === id) : products()[0];
  if (id && !found) {
    /* القطعة اتشالت أو اتخفت — منعرضش قطعة تانية مكانها */
    document.title = 'القطعة مش موجودة — ' + SITE.brand;
    root.innerHTML = `<div class="empty" style="grid-column:1/-1">
      <h3>القطعة دي مش موجودة</h3>
      <p class="muted">يمكن اتشالت أو اتغيّر لينكها. شوف باقي الكتالوج، أو اسألنا على واتساب.</p>
      <div class="btn-row" style="justify-content:center;margin-top:1rem">
        <a class="btn btn-accent" href="catalog.html">الكتالوج</a>
        <a class="btn btn-wa" target="_blank" rel="noopener" href="${wa('السلام عليكم، كنت بشوف قطعة على الموقع وعايز أعرف تفاصيلها')}">اسأل على واتساب</a>
      </div></div>`;
    return;
  }
  const p = found || products()[0];
  document.title = p.name + ' — ' + SITE.brand;
  let ci = 0;
  const own = p.price && p.price[0] > 0 ? p.price[0] : 0;
  const est = fromPrice(p);
  root.innerHTML = `
    <div class="pdp-gal">
      <div class="pdp-main"><img id="mainImg" src="${pdpSrc(p.imgs[0])}" alt="${esc(p.name)}" width="900" height="740" fetchpriority="high" decoding="async"></div>
      <div class="pdp-thumbs">${p.imgs.map((n, i) => `<button class="${i === 0 ? 'on' : ''}" data-i="${i}"><img src="${safeImg(thumbImg(n))}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>
    </div>
    <div>
      <div class="crumb"><a href="index.html">الرئيسية</a> / <a href="catalog.html">الكتالوج</a> / <span>${esc(catName(p.cat))}</span></div>
      <span class="eyebrow">${esc(catName(p.cat))}</span>
      <h1 style="margin:.7rem 0 1rem">${esc(p.name)}</h1>
      <p class="lead">${esc(p.desc)}</p>
      <div class="sw-row" id="colors">${p.colors.map((c, i) => `<button class="sw-lg ${i === 0 ? 'on' : ''}" data-hex="${safeHex(c.hex)}"><i style="background:${safeHex(c.hex)}"></i>${esc(c.n)}</button>`).join('')}</div>
      <dl class="spec">
        <dt>الخامة</dt><dd>${esc(matName(p.material))}</dd>
        <dt>المقاس</dt><dd>${esc(p.w)} × ${esc(p.d)} × ${esc(p.h)} سم (عرض × عمق × ارتفاع)</dd>
        <dt>مدة التنفيذ</dt><dd>${esc(p.days)}</dd>
        <dt>${own ? 'السعر' : 'السعر التقديري'}</dt><dd>من ${fmt(own || est)} ج — بيتحدد نهائي ${own ? 'حسب المقاس والخامة' : 'بعد الخامة والمقاس'}</dd>
      </dl>
      <ul class="list-check">${(p.feats || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      <div class="btn-row" style="margin-top:1.8rem">
        <a class="btn btn-accent btn-lg" target="_blank" rel="noopener" id="askBtn" href="#">اطلب تسعير على واتساب</a>
        <a class="btn btn-ghost btn-lg" href="tools.html">احسب التكلفة بنفسك</a>
      </div>
      <p class="note" style="margin-top:1.2rem">الصور توضيحية للشكل والتصنيف. القطعة بتتعمل على مقاسك، والأسعار تقديرية.</p>
    </div>`;
  const setImg = (i, hex) => {
    ci = i;
    const m = $('#mainImg');
    m.src = pdpSrc(p.imgs[i]);
    m.style.filter = hex ? tint(hex) : 'none';
  };
  const tint = (hex) => {
    // subtle colour preview: warm/cool shift via sepia+hue
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    const lum = (r * .299 + g * .587 + b * .114) / 255;
    const hue = Math.round((Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) * 180 / Math.PI + 360) % 360);
    return `saturate(${lum > .75 ? .75 : 1.15}) sepia(${lum > .7 ? .05 : .28}) hue-rotate(${hue - 30}deg) brightness(${lum > .7 ? 1.06 : 1})`;
  };
  $$('.pdp-thumbs button').forEach(b => b.onclick = () => { $$('.pdp-thumbs button').forEach(x => x.classList.remove('on')); b.classList.add('on'); setImg(+b.dataset.i); });
  $$('#colors .sw-lg').forEach(b => b.onclick = () => {
    $$('#colors .sw-lg').forEach(x => x.classList.remove('on')); b.classList.add('on');
    setImg(ci, b.dataset.hex);
    $('#askBtn').href = wa(`السلام عليكم، عايز أعرف سعر «${p.name}» بلون ${b.textContent.trim()}.\nالمقاس: ${p.w}×${p.d}×${p.h} سم\nالخامة: ${matName(p.material)}`);
  });
  $('#askBtn').href = wa(`السلام عليكم، عايز أعرف سعر «${p.name}».\nالمقاس: ${p.w}×${p.d}×${p.h} سم\nالخامة: ${matName(p.material)}\nاللون: ${(p.colors[0]||{}).n||''}`);
}

/* ---------- quote / rfq ---------- */
/* أرقام عربية (٠١٢) أو فارسية (۰۱۲) أو مسافات وشرطات → أرقام إنجليزي */
function normPhone(v) {
  return String(v == null ? '' : v)
    .replace(/[\u0660-\u0669]/g, c => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, c => String(c.charCodeAt(0) - 0x06F0))
    .replace(/[^\d+]/g, '');
}
/* موبايل مصري ٠١xxxxxxxxx أو أرضي ب٠ */
function phoneOk(p) {
  const d = String(p || '').replace(/^\+?20/, '0');
  return /^0\d{9,10}$/.test(d);
}
function saveOrder(o) {
  const s = loadState();
  s.orders = s.orders || [];
  s.orders.unshift(Object.assign({ at: new Date().toISOString(), code: 'AB-' + Math.floor(1000 + Math.random() * 9000) }, o));
  saveState({ orders: s.orders });
  return s.orders[0];
}
function initRFQ() {
  const f = $('#rfq'); if (!f) return;
  const files = [];
  const drop = $('#fileDrop'), input = $('#fileInput'), list = $('#fileList');
  if (drop) drop.onclick = () => input.click();
  if (input) input.onchange = () => {
    Array.from(input.files).forEach(f => files.push(f.name));
    list.innerHTML = files.map(n => `<li><span>${esc(n)}</span><span class="muted">جاهز للإرسال</span></li>`).join('');
  };
  const nameEl = f.querySelector('[name=name]'), phoneEl = f.querySelector('[name=phone]');
  if (phoneEl) phoneEl.addEventListener('blur', () => {
    const n = normPhone(phoneEl.value);
    if (n && n !== phoneEl.value) phoneEl.value = n;
  });
  f.onsubmit = e => {
    e.preventDefault();
    const d = new FormData(f);
    const name = String(d.get('name') || '').trim();
    const phone = normPhone(d.get('phone'));
    if (nameEl) nameEl.style.borderColor = '';
    if (phoneEl) phoneEl.style.borderColor = '';
    if (name.length < 2) {
      if (nameEl) { nameEl.focus(); nameEl.style.borderColor = '#b3261e'; }
      toast('اكتب اسمك الأول');
      return;
    }
    if (!phoneOk(phone)) {
      if (phoneEl) { phoneEl.focus(); phoneEl.style.borderColor = '#b3261e'; }
      toast('رقم الموبايل مش مظبوط — اكتبه ١١ رقم زي ٠١xxxxxxxxx');
      return;
    }
    if (phoneEl) phoneEl.value = phone;
    const qtyRaw = Number(d.get('qty'));
    const o = {
      name, phone, service: d.get('service'),
      piece: d.get('piece'), material: d.get('material'),
      qty: String(isFinite(qtyRaw) && qtyRaw >= 1 ? Math.round(qtyRaw) : 1),
      notes: d.get('notes'), files: files.slice()
    };
    const code = (window.ABED && ABED.newCode) ? ABED.newCode() : ('AB-' + Math.floor(1000 + Math.random() * 9000));
    const msg = `السلام عليكم، طلب تسعير من موقع العبد:\n` +
      `الاسم: ${o.name}\nالموبايل: ${o.phone}\nالخدمة: ${o.service}\n` +
      `القطعة: ${o.piece || '—'}\nالخامة: ${o.material || '—'}\nالعدد: ${o.qty || '—'}\n` +
      `ملاحظات: ${o.notes || '—'}\n` +
      (o.files.length ? `الملفات اللي هبعتها: ${o.files.join('، ')}\n` : '') +
      `كود الطلب: ${code}`;
    /* ضغطتين ورا بعض مكانوش بيعملوا طلبين — الزرار بيتقفل لحد ما الصفحة تتفضى */
    const sendBtn = f.querySelector('button[type=submit]');
    if (sendBtn) { sendBtn.disabled = true; sendBtn.dataset.t = sendBtn.textContent; sendBtn.textContent = 'بيتبعت…'; }
    window.open(wa(msg), '_blank');
    toast('اتسجل الطلب بكود ' + code + ' — كمّل الإرسال على واتساب');
    if (window.ABED && ABED.placeOrder) {
      ABED.placeOrder({
        code, kind: 'rfq', name: o.name, phone: o.phone, message: msg,
        details: { service: o.service, piece: o.piece, material: o.material, qty: o.qty, notes: o.notes, files: o.files }
      }).then(r => { if (!r.ok) toast('الطلب اتبعت على واتساب — بس مسجلش عندنا على السيرفر'); });
    }
    f.reset(); files.length = 0; if (list) list.innerHTML = '';
    if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = sendBtn.dataset.t || 'ابعت الطلب'; }
  };
}

/* ---------- motion layer ---------- */
function initMotion() {
  // rotating seal in hero
  const hero = document.querySelector('.hero');
  if (hero && !hero.querySelector('.seal')) {
    const seal = document.createElement('div');
    seal.className = 'seal';
    seal.setAttribute('aria-hidden', 'true');
    seal.innerHTML = `<svg viewBox="0 0 100 100"><defs><path id="sealPath" d="M50,50 m-38,0 a38,38 0 1,1 76,0 a38,38 0 1,1 -76,0"/></defs>
      <text><textPath href="#sealPath" startOffset="0">موبليات العبد · من المصنع للبيت · خشب على المقاس ·</textPath></text></svg>
      <span class="core">ع</span>`;
    hero.appendChild(seal);
  }
  // header hide on scroll down / show on scroll up
  const hdr = document.getElementById('hdr');
  let last = 0;
  const hdrScroll = () => {
    const y = scrollY;
    if (hdr) {
      if (y > 320 && y > last + 6) hdr.classList.add('hide');
      else if (y < last - 6 || y < 120) hdr.classList.remove('hide');
    }
    last = y;
  };
  onFrame(hdrScroll);

  // parallax on media blocks
  const medias = $$('.split-media img, .hero-bg img, .gal img, .ba img');
  medias.forEach(m => m.classList.add('par-i'));
  const runPar = () => {
    const vh = innerHeight;
    const rects = medias.map(m => m.getBoundingClientRect());
    for (let i = 0; i < medias.length; i++) {
      const m = medias[i], r = rects[i];
      if (r.bottom < -100 || r.top > vh + 100) continue;
      const p = (r.top + r.height / 2 - vh / 2) / vh; // -1..1
      const ty = (-p * 22).toFixed(1);
      if (m.dataset.ty !== ty) { m.dataset.ty = ty; m.style.transform = 'translate3d(0,' + ty + 'px,0) scale(1.06)'; }
    }
  };
  onFrame(runPar);
  requestAnimationFrame(runPar);

  // subtle tilt on cards (pointer only)
  if (matchMedia('(hover:hover)').matches && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    $$('.pcard, .acard').forEach(card => {
      card.classList.add('tilt');
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect();
        const dx = (e.clientX - r.left) / r.width - .5;
        const dy = (e.clientY - r.top) / r.height - .5;
        card.style.transform = 'perspective(900px) rotateX(' + (-dy * 4).toFixed(2) + 'deg) rotateY(' + (dx * 5).toFixed(2) + 'deg) translateY(-4px)';
      });
      card.addEventListener('pointerleave', () => { card.style.transform = ''; });
    });
  }
}
if (document.readyState !== 'loading') { try { initMotion(); } catch (e) { } }
else addEventListener('DOMContentLoaded', () => { try { initMotion(); } catch (e) { } });

/* ---------- motion 2 ---------- */
function initMotion2() {
  const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  if (reduce) return;

  // 1) split section headings into words that rise on reveal
  $$('main h1, main h2').forEach(h => {
    if (h.dataset.split) return;
    h.dataset.split = '1';
    const words = h.textContent.trim().split(/\s+/);
    h.innerHTML = '<span class="wsplit">' + words.map((w, i) => `<span><i style="--wi:${i}">${w}</i></span>`).join(' ') + '</span>';
    h.classList.add('wsplit-host');
  });
  const ioW = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { const t = e.target.querySelector('.wsplit') || e.target; t.classList.add('in'); ioW.unobserve(e.target); }
  }), { threshold: .2 });
  $$('.wsplit-host').forEach(h => ioW.observe(h));

  // 2) clip reveals on media
  const media = $$('.split-media, .pdp-main, .gal a, .ba');
  media.forEach(m => m.classList.add('clip'));
  // already in view at load: reveal now, never leave media hidden
  const inView = el => { const r = el.getBoundingClientRect(); return r.top < innerHeight * .95 && r.bottom > 0; };
  media.forEach(m => { if (inView(m)) m.classList.add('in'); });
  if (!('IntersectionObserver' in window)) { media.forEach(m => m.classList.add('in')); }
  const ioC = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); ioC.unobserve(e.target); }
  }), { threshold: 0, rootMargin: '0px 0px -4% 0px' });
  media.forEach(m => { if (!m.classList.contains('in')) ioC.observe(m); });
  // safety net: nothing stays invisible
  const net = () => $$('.clip:not(.in),.rise:not(.in),.reveal:not(.in)').forEach(m => { if (inView(m)) m.classList.add('in'); });
  setTimeout(net, 400); setTimeout(net, 1200); setTimeout(net, 2600); requestAnimationFrame(net);
  onFrame(net);

  // 3) hero pointer glow + scroll parallax of hero content
  const hero = document.querySelector('.hero');
  if (hero) {
    const glow = document.createElement('div');
    glow.className = 'hero-glow';
    hero.appendChild(glow);
    hero.addEventListener('pointermove', e => {
      const r = hero.getBoundingClientRect();
      glow.style.setProperty('--gx', ((e.clientX - r.left) / r.width * 100) + '%');
      glow.style.setProperty('--gy', ((e.clientY - r.top) / r.height * 100) + '%');
    }, { passive: true });
    const inner = hero.querySelector('.hero-in');
    const seal = hero.querySelector('.seal');
    const onScroll = () => {
      const y = scrollY;
      if (y < innerHeight * 1.2) {
        if (inner) { inner.style.transform = 'translate3d(0,' + (y * .18).toFixed(1) + 'px,0)'; inner.style.opacity = Math.max(0, 1 - y / (innerHeight * .9)).toFixed(2); }
        if (seal) seal.style.transform = 'translate3d(0,' + (y * -.12).toFixed(1) + 'px,0) rotate(' + (y * .06) + 'deg)';
      }
    };
    onFrame(onScroll);
  }

  // 4) factory steps light up as they enter
  const steps = $$('.step');
  if (steps.length) {
    const ioS = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('on', e.isIntersecting)), { threshold: .6 });
    steps.forEach(s => ioS.observe(s));
  }

  // 5) stagger children of section heads and grids
  $$('.sec .feat-grid > *, .sec .acards > *, .sec .pgrid > *').forEach((el, i) => {
    if (el.classList.contains('reveal')) return;
    el.style.transition = 'opacity .7s var(--ease), transform .7s var(--ease)';
    el.style.opacity = '0'; el.style.transform = 'translateY(18px)';
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { setTimeout(() => { el.style.opacity = '1'; el.style.transform = 'none'; }, (i % 6) * 70); io.disconnect(); }
    }), { threshold: .12 });
    io.observe(el);
  });
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => { try { initMotion2(); } catch (e) { } });
else { try { initMotion2(); } catch (e) { } }

/* ---------- 3D room ---------- */
function initRoom3D() {
  const scene = document.querySelector('.room3d');
  if (!scene) return;
  const room = scene.querySelector('.room');
  let ry = -18, drag = false, px = 0, idle = 0, auto = 0.18;
  const apply = () => { room.style.setProperty('--ry', ry.toFixed(2) + 'deg'); };
  apply();
  scene.addEventListener('pointerdown', e => { drag = true; px = e.clientX; auto = 0; scene.setPointerCapture(e.pointerId); });
  scene.addEventListener('pointermove', e => {
    if (!drag) return;
    ry += (e.clientX - px) * 0.45; px = e.clientX; apply();
  });
  scene.addEventListener('pointerup', () => { drag = false; idle = performance.now(); });
  scene.addEventListener('pointercancel', () => { drag = false; });
  // scroll adds a little yaw for a "living" feel
  const base = ry;
  const roomScroll = () => {
    const r = scene.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const p = 1 - (r.top / innerHeight); // 0..1 while in view
    if (!drag) { ry = base + p * 26; apply(); }
  };
  onFrame(roomScroll);
  let running = false, tick = 0;
  const spin = () => { if (!drag) { ry += auto * 0.25; apply(); } tick = requestAnimationFrame(spin); };
  const startSpin = () => { if (!running) { running = true; tick = requestAnimationFrame(spin); } };
  const stopSpin = () => { running = false; cancelAnimationFrame(tick); };
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { if (es[0].isIntersecting) startSpin(); else stopSpin(); }, { rootMargin: '120px' }).observe(scene);
  } else startSpin();
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => { try { initRoom3D(); } catch (e) { } });
else { try { initRoom3D(); } catch (e) { } }



/* wood close-up tilt (enhancement only; without JS the photo sits flat) */
(() => {
  const stage = document.getElementById('wdStage'), plane = document.getElementById('wdPlane');
  if (!stage || !plane) return;
  let raf = null, tx = 0, ty = 0, cx = 0, cy = 0;
  const paint = () => {
    raf = null;
    plane.style.setProperty('--ry', tx.toFixed(2) + 'deg');
    plane.style.setProperty('--rx', (-ty).toFixed(2) + 'deg');
    plane.style.setProperty('--sc', '1.04');
  };
  const move = (px, py) => {
    const r = stage.getBoundingClientRect();
    cx = (px - r.left) / r.width; cy = (py - r.top) / r.height;
    cx = Math.max(0, Math.min(1, cx)); cy = Math.max(0, Math.min(1, cy));
    tx = (cx - .5) * 16; ty = (cy - .5) * 12;
    plane.style.setProperty('--gx', (cx * 100).toFixed(1) + '%');
    plane.style.setProperty('--gy', (cy * 100).toFixed(1) + '%');
    if (!raf) raf = requestAnimationFrame(paint);
  };
  const reset = () => {
    tx = 0; ty = 0; plane.style.setProperty('--gx', '50%'); plane.style.setProperty('--gy', '40%');
    if (!raf) raf = requestAnimationFrame(() => { raf = null;
      plane.style.setProperty('--ry', '0deg'); plane.style.setProperty('--rx', '0deg');
      plane.style.setProperty('--sc', '1'); });
  };
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') move(e.clientX, e.clientY); }, { passive: true });
  stage.addEventListener('pointerleave', reset, { passive: true });
  stage.addEventListener('touchmove', e => { if (e.touches[0]) move(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
  stage.addEventListener('touchend', reset, { passive: true });
})();

/* photo deck: fan the cards out as the section passes (enhancement only) */
(() => {
  const stage = document.getElementById('dkStage');
  if (!stage) return;
  let cur = -1;
  const update = () => {
    const vh = innerHeight;
    const top = stage.getBoundingClientRect().top + scrollY;
    const maxY = Math.max(0, document.documentElement.scrollHeight - vh);
    const startY = Math.max(0, top - vh * 0.88);
    const endY = Math.min(top - vh * 0.30, maxY);
    const p = endY <= startY ? 1 : Math.max(0, Math.min(1, (scrollY - startY) / (endY - startY)));
    if (Math.abs(p - cur) > 0.004) { cur = p; stage.style.setProperty('--p', p.toFixed(3)); }
  };
  onFrame(update);
  update();
})();

/* the door: scroll opens it (enhancement only; without JS it rests slightly ajar) */
(() => {
  const sec = document.getElementById('dr');
  if (!sec) return;
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  let cur = -1;
  const update = () => {
    const vh = innerHeight;
    const span = sec.offsetHeight - vh;
    if (span <= 0) return;
    const p = Math.max(0, Math.min(1, -sec.getBoundingClientRect().top / span));
    if (Math.abs(p - cur) > 0.002) { cur = p; sec.style.setProperty('--p', p.toFixed(3)); }
  };
  onFrame(update);
  update();
})();
