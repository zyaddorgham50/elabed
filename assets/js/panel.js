/* العبد — لوحة التحكم (تقرأ وتكتب في قاعدة البيانات) */
(function () {
  const gate = $('#lock'), panel = $('#panel'), body = $('#tabBody');
  function toast(m) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.append(t); }
    t.textContent = m; t.classList.add('show');
    clearTimeout(window.__tt); window.__tt = setTimeout(() => t.classList.remove('show'), 3000);
  }
  const themeBtn = $('#theme');
  const savedTheme = localStorage.getItem('abed_theme');
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  if (themeBtn) themeBtn.onclick = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    localStorage.setItem('abed_theme', dark ? 'light' : 'dark');
  };

  const TRIES = 'abed_tries';
  let doc = { settings: {}, categories: [], products: [], orders: [] }, editing = null, busy = false, ordersFilter = 'all', curTab = 'home';
  /* كل ضغطة تاب بتزوّد الرقم ده — أي رسم غير متزامن بيتمسك برقمه ويسيب الشغل لو التاب اتغير */
  let renderSeq = 0;

  function unlocked() { return !!ABED.session(); }
  function tries() { try { return JSON.parse(localStorage.getItem(TRIES)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
  function lockLeft() { const t = tries(); return Math.max(0, Math.ceil((t.until - Date.now()) / 1000)); }
  function paintLock() {
    const btn = $('#pwGo'); if (!btn) return;
    const left = lockLeft();
    if (left > 0) { btn.disabled = true; btn.textContent = 'مقفول — ' + left + ' ثانية'; setTimeout(paintLock, 1000); }
    else { btn.disabled = false; btn.textContent = 'دخول'; }
  }
  function fail(e) {
    const m = (e && e.message) || '';
    if (/Invalid login credentials|invalid_grant/i.test(m)) return 'الكود غلط';
    if (/rate|limit/i.test(m)) return 'محاولات كتير — استنى شوية';
    if (!navigator.onLine) return 'مفيش نت';
    return m || 'مش عارف أدخل دلوقتي';
  }

  $('#pwGo').onclick = () => {
    if (lockLeft() > 0) return paintLock();
    const btn = $('#pwGo'), code = ($('#pw').value || '').trim();
    if (!code) return toast('اكتب الكود');
    btn.disabled = true; btn.textContent = 'بيدخل…';
    ABED.signIn(code).then(() => {
      localStorage.setItem(TRIES, JSON.stringify({ n: 0, until: 0 }));
      unlock();
    }).catch(err => {
      const t = tries(); t.n = (t.n || 0) + 1;
      if (t.n >= 5) { t.until = Date.now() + 60000; t.n = 0; localStorage.setItem(TRIES, JSON.stringify(t)); toast('محاولات كتير — استنى دقيقة'); }
      else { localStorage.setItem(TRIES, JSON.stringify(t)); toast(fail(err) + ' — فاضل ' + (5 - t.n) + ' محاولات'); }
      btn.disabled = false; btn.textContent = 'دخول'; paintLock();
    });
  };
  if ($('#pw')) {
    $('#pw').addEventListener('keydown', e => { if (e.key === 'Enter') $('#pwGo').click(); });
    paintLock();
  }
  const logoutBtn = $('#logout');
  if (logoutBtn) logoutBtn.onclick = () => { ABED.signOut(); sessionStorage.removeItem('abed_panel'); location.reload(); };

  function unlock() {
    gate.hidden = true; panel.hidden = false;
    if (logoutBtn) logoutBtn.hidden = false;
    sessionStorage.setItem('abed_panel', '1');
    boot();
  }
  if (unlocked()) unlock();

  $('#tabs').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#tabs button').forEach(x => x.classList.remove('on')); b.classList.add('on');
    const tab = b.dataset.t; curTab = tab;
    const seq = ++renderSeq;
    if (tab === 'orders') {
      body.innerHTML = '<div class="pbox"><p class="hint">بيتم تحميل الطلبات…</p></div>';
      load().then(() => { if (seq === renderSeq) renderOrders(); }).catch(e => { if (sessionGone(e)) return; if (seq === renderSeq) renderOrders(); });
      return;
    }
    if (tab === 'traders') { renderTraders(seq); return; }
    render(tab);
  };

  /* الجلسة خلصت أو التوكن باظ: نرجع لشاشة الكود بدل ما نعرض بيانات قديمة */
  function sessionGone(e) {
    const msg = (e && e.message) || '';
    const gone = (e && e.status === 401) || /جلسة|JWT|token|غير مصرح|permission/i.test(msg);
    if (!gone) return false;
    ABED.signOut();
    gate.hidden = false; panel.hidden = true;
    if (logoutBtn) logoutBtn.hidden = true;
    sessionStorage.removeItem('abed_panel');
    toast('الجلسة خلصت — ادخل الكود تاني');
    return true;
  }
  function boot() {
    body.innerHTML = '<div class="pbox"><p class="hint">بيتم تحميل البيانات…</p></div>';
    const seq = ++renderSeq;
    load().then(() => { if (seq === renderSeq) render(curTab); }).catch(e => {
      if (sessionGone(e)) return;
      const msg = (e && e.message) || '';
      toast(msg || 'مش قادر أجيب البيانات');
      body.innerHTML = '<div class="pbox"><p class="hint">مش قادر أوصل للبيانات. اتأكد من النت وحاول تاني.</p><button class="btn btn-primary" id="retry">حاول تاني</button></div>';
      const r = $('#retry'); if (r) r.onclick = boot;
    });
  }
  function load() {
    return ABED.panelData().then(d => {
      doc = {
        settings: d.settings || {},
        categories: d.categories || [],
        products: (d.products || []).map(p => Object.assign({}, p, {
          imgs: Array.isArray(p.imgs) ? p.imgs : [],
          colors: Array.isArray(p.colors) ? p.colors : [],
          feats: Array.isArray(p.feats) ? p.feats : [],
          desc: p.desc || ''
        })),
        orders: d.orders || []
      };
      return doc;
    });
  }

  function render(tab) {
    if (tab === 'products') return renderProducts();
    if (tab === 'orders') return renderOrders();
    if (tab === 'traders') return renderTraders();
    if (tab === 'texts') return renderTexts();
    if (tab === 'settings') return renderSettings();
    return renderHome();
  }

  function money(n) { return n === null || n === undefined || n === '' || Number(n) === 0 ? '—' : fmt(n) + ' ج'; }
  function thumb(src) {
    if (!src) return img('cat-bedroom');
    if (/^blob:|^data:/.test(src)) return src;
    if (/^https?:/.test(src)) return ABED.thumb(src);
    return img(src);
  }

  function renderHome() {
    const list = doc.products || [];
    const newOrders = (doc.orders || []).filter(o => o.status === 'new').length;
    body.innerHTML = `<div class="stats">
      <div class="stat"><b>${list.length}</b><span>قطعة في الكتالوج</span></div>
      <div class="stat"><b>${list.filter(p => p.visible !== false).length}</b><span>ظاهرة للزوار</span></div>
      <div class="stat"><b>${newOrders}</b><span>طلبات جديدة</span></div>
    </div>
    <div class="pbox" style="margin-top:1rem">
      <h3 style="font-size:1rem">إزاي التعديل بيظهر للزوار؟</h3>
      <p class="hint" style="margin-top:.5rem">أي تعديل بتحفظه بيروح لقاعدة البيانات على السيرفر. أي حد يفتح الموقع من أي موبايل أو كمبيوتر بيشوفه على طول — مش محتاج تعمل حاجة تانية.</p>
      <p class="hint" style="margin-top:.4rem">متصل بـ: ${ABED.url.replace('https://', '')}</p>
      <div class="btn-row" style="margin-top:.8rem"><a class="btn btn-ghost btn-sm" href="index.html" target="_blank">فتح الموقع</a><a class="btn btn-ghost btn-sm" href="catalog.html" target="_blank">الكتالوج</a><button class="btn btn-ghost btn-sm" id="refresh">تحديث</button></div>
    </div>`;
    const r = $('#refresh'); if (r) r.onclick = () => boot();
  }

  /* ---------- المنتجات ---------- */
  function renderProducts() {
    const list = doc.products || [];
    body.innerHTML = `<div class="rowline" style="border:0;padding-top:0">
      <b>القطع (${list.length})</b>
      <button class="btn btn-accent btn-sm" id="addP">+ إضافة قطعة</button></div>
      <div id="editor"></div>
      <div id="plist">${list.map((p, i) => `
        <div class="rowline">
          <div style="display:flex;gap:.6rem;align-items:center;min-width:0">
            <img src="${thumb(p.imgs && p.imgs[0])}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px" loading="lazy">
            <div style="min-width:0"><div style="font-weight:600;font-size:.9rem;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(p.name)}</div>
              <div class="hint" style="font-size:.76rem">${catName(p.cat)} · ${money((p.price && p.price[1]) || fromPrice(p))}${p.visible === false ? ' · مخفية' : ''}</div></div>
          </div>
          <div style="display:flex;gap:.3rem;flex:0 0 auto">
            <button class="btn btn-ghost btn-sm" data-edit="${i}" style="padding:.4rem .6rem">تعديل</button>
            <button class="btn btn-ghost btn-sm" data-del="${i}" style="padding:.4rem .6rem">حذف</button>
          </div>
        </div>`).join('')}</div>`;
    $('#addP').onclick = () => openEditor(null);
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openEditor(list[+b.dataset.edit]));
    body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const i = +b.dataset.del;
      if (!confirm('تحذف «' + list[i].name + '» من الموقع؟')) return;
      const item = list[i];
      b.disabled = true; b.textContent = 'بيحذف…';
      try {
        await ABED.deleteProduct(item.id);
        for (const u of (item.imgs || [])) { if (u && u.indexOf('http') === 0) await ABED.deleteImage(u); }
        await load(); renderProducts(); toast('اتحذف من الموقع');
      } catch (e) { toast('مش اتحذف: ' + (e.message || 'حاول تاني')); b.disabled = false; b.textContent = 'حذف'; }
    });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function openEditor(p) {
    editing = p ? JSON.parse(JSON.stringify(p)) : { id: 'p' + Date.now().toString(36), name: '', cat: (doc.categories[0] || {}).id || 'bedroom', material: 'natural', w: 0, h: 0, d: 0, price: [0, 0], days: '', imgs: [], colors: [], desc: '', feats: [], visible: true };
    if (!Array.isArray(editing.imgs)) editing.imgs = [];
    const e = $('#editor');
    const beforeImgs = p && Array.isArray(p.imgs) ? p.imgs.slice() : [];
    setTimeout(() => e.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
    e.innerHTML = `<div class="pbox" style="margin-top:1rem">
      <h3 style="font-size:1rem">${p ? 'تعديل قطعة' : 'قطعة جديدة'}</h3>
      <div class="form" style="margin-top:.8rem">
        <div class="field"><label>اسم القطعة</label><input id="fName" value="${esc(editing.name)}"></div>
        <div class="field"><label>القسم</label><select id="fCat">${doc.categories.map(c => `<option value="${c.id}" ${c.id === editing.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label>السعر من</label><input id="fP1" type="number" inputmode="numeric" value="${editing.price ? editing.price[0] : 0}"></div>
        <div class="field"><label>السعر لـ</label><input id="fP2" type="number" inputmode="numeric" value="${editing.price ? editing.price[1] : 0}"></div>
        <div class="field"><label>المقاس (عرض × ارتفاع × عمق) بالسنتيمتر</label>
          <div style="display:flex;gap:.4rem">
            <input id="fW" type="number" inputmode="numeric" placeholder="عرض" value="${editing.w || 0}">
            <input id="fH" type="number" inputmode="numeric" placeholder="ارتفاع" value="${editing.h || 0}">
            <input id="fD" type="number" inputmode="numeric" placeholder="عمق" value="${editing.d || 0}">
          </div></div>
        <div class="field"><label>مدة التنفيذ</label><input id="fDays" value="${esc(editing.days)}"></div>
        <div class="field"><label>الوصف</label><textarea id="fDesc" rows="4">${esc(editing.desc)}</textarea></div>
        <div class="field"><label>الصور</label><div id="imgRow" style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:.5rem"></div>
          <input id="fFile" type="file" accept="image/*" multiple hidden>
          <label class="upload" for="fFile"><b>+ اختيار صور</b><small id="fCount">لم يتم اختيار صور</small></label>
          <p class="hint" style="margin-top:.45rem">أقصى حجم للصورة 10 ميجا. الصور بتترفع على السيرفر وبتظهر لكل الزوار.</p></div>
        <div class="field"><label><input id="fVis" type="checkbox" ${editing.visible !== false ? 'checked' : ''}> ظاهرة في الموقع</label></div>
        <div class="btn-row"><button class="btn btn-primary" id="fSave">حفظ</button><button class="btn btn-ghost" id="fCancel">إلغاء</button></div>
      </div></div>`;
    $('#fCancel').onclick = () => { e.innerHTML = ''; };
    const paintImgs = () => {
      $('#imgRow').innerHTML = editing.imgs.map((src, i) => `<span style="position:relative"><img src="${thumb(src)}" style="width:64px;height:64px;object-fit:cover;border-radius:8px"><button data-rm="${i}" style="position:absolute;inset-block-start:-6px;inset-inline-end:-6px;border:0;border-radius:50%;width:20px;height:20px;background:#b3261e;color:#fff;font-size:12px;cursor:pointer">×</button></span>`).join('');
      $('#imgRow').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { editing.imgs.splice(+b.dataset.rm, 1); paintImgs(); });
    };
    paintImgs();
    $('#fFile').onchange = () => {
      const list = Array.from($('#fFile').files || []);
      $('#fCount').textContent = list.length ? (list.length + ' صورة مختارة') : 'لم يتم اختيار صور';
      let box = $('#fPreview');
      if (!box) {
        box = document.createElement('div'); box.id = 'fPreview';
        box.style.cssText = 'display:flex;gap:.4rem;flex-wrap:wrap;margin:.5rem 0';
        $('#imgRow').parentNode.insertBefore(box, $('#imgRow').nextSibling);
      }
      box.innerHTML = list.map(f => '<img src="' + URL.createObjectURL(f) + '" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:8px;outline:2px solid var(--accent);outline-offset:-2px">').join('');
    };
    $('#fSave').onclick = async () => {
      if (busy) return;
      const name = $('#fName').value.trim();
      if (!name) return toast('اكتب اسم القطعة');
      busy = true;
      const btn = $('#fSave');
      btn.textContent = 'بيحفظ…'; btn.disabled = true;
      try {
        editing.name = name;
        editing.cat = $('#fCat').value;
        const pos = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; };
        const p1 = Number($('#fP1').value) || 0, p2 = Number($('#fP2').value) || 0;
        if (p1 < 0 || p2 < 0) {
          toast('السعر مينفعش يكون سالب');
          btn.disabled = false; btn.textContent = 'حفظ';
          return;
        }
        editing.price = [p1, p2];
        editing.w = Math.round(pos($('#fW').value));
        editing.h = Math.round(pos($('#fH').value));
        editing.d = Math.round(pos($('#fD').value));
        editing.days = $('#fDays').value.trim();
        editing.desc = $('#fDesc').value.trim();
        editing.visible = $('#fVis').checked;
        const files = Array.from($('#fFile').files || []);
        if (files.length) {
          const added = [];
          for (let i = 0; i < files.length; i++) {
            btn.textContent = 'بنجهز الصور ' + (i + 1) + ' من ' + files.length + '…';
            added.push(await ABED.uploadImage(files[i], editing.id));
          }
          editing.imgs = editing.imgs.concat(added);
        }
        if (!editing.imgs.length) editing.imgs = [editing.cat ? 'cat-' + editing.cat : 'cat-bedroom'];
        btn.textContent = 'بيحفظ…';
        await ABED.saveProduct(editing);
        const removed = beforeImgs.filter(x => x && x.indexOf('http') === 0 && editing.imgs.indexOf(x) === -1);
        for (const u of removed) await ABED.deleteImage(u);
        /* الحفظ خلص — بنقول لصاحب المحل على طول، وتحديث القايمة بيحصل بعده في الخلفية
           (قبل كده كان بيستنى دورة كاملة للسيرفر زيادة، ثانية كاملة على شبكة الموبايل) */
        toast('اتحفظ على الموقع — أي حد هيشوفه على طول');
        load().then(renderProducts).catch(() => toast('اتحفظ، بس القايمة محتاجة تحديث — اسحب لتحت وحاول تاني'));
      } catch (err) {
        /* رسائل قاعدة البيانات بنترجمها لعربي مفهوم لصاحب المحل */
        const raw = (err && err.message) || '';
        let msg = raw || 'حاول تاني';
        if (/price_(from|to)_check/.test(raw)) msg = 'السعر مينفعش يكون سالب';
        else if (/products_name_check/.test(raw)) msg = 'اسم القطعة لازم يكون من ١ لـ٢٠٠ حرف';
        else if (/duplicate key/.test(raw)) msg = 'في قطعة بنفس الكود — جرّب تحفظ تاني';
        else if (/JWT|token|جلسة/i.test(raw)) msg = 'الجلسة خلصت — ادخل تاني';
        else if (/fetch|network|Failed/i.test(raw)) msg = 'مفيش اتصال — جرّب تاني';
        toast('مش اتحفظ: ' + msg);
        btn.disabled = false; btn.textContent = 'حفظ';
      } finally {
        busy = false;
      }
    };
  }

  /* ---------- الطلبات ---------- */
  const STATUS = [
    ['new', 'جديد'], ['contacted', 'اتواصلنا'], ['quoted', 'اتبعتله سعر'],
    ['approved', 'موافق'], ['production', 'تحت التصنيع'], ['done', 'تم التسليم'], ['canceled', 'ملغي']
  ];
  const KIND = { rfq: 'طلب تسعير', visit: 'زيارة', product: 'استفسار قطعة', calc: 'حاسبة' };
  function stName(s) { const f = STATUS.find(x => x[0] === s); return f ? f[1] : (s || 'جديد'); }

  function renderOrders() {
    const all = doc.orders || [];
    const list = ordersFilter === 'all' ? all : all.filter(o => o.status === ordersFilter);
    body.innerHTML = `<div class="rowline" style="border:0;padding-top:0">
        <b>الطلبات (${list.length})</b>
        <div style="display:flex;gap:.4rem"><button class="btn btn-ghost btn-sm" id="oRefresh">تحديث</button>
        <select id="oFilter" class="btn btn-ghost btn-sm" style="padding:.4rem .6rem">
          <option value="all" ${ordersFilter === 'all' ? 'selected' : ''}>الكل</option>
          ${STATUS.map(([k, v]) => `<option value="${k}" ${ordersFilter === k ? 'selected' : ''}>${v}</option>`).join('')}
        </select></div>
      </div>
      ${list.length ? list.map((o, i) => {
        const d = o.details || {};
        const bits = [d.service, d.piece, d.material, d.qty ? ('عدد ' + d.qty) : '', d.notes].filter(Boolean).join(' · ');
        const when = o.at ? new Date(o.at).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
        return `<div class="pbox" style="margin-bottom:.8rem">
          <div class="rowline" style="border:0;padding:0">
            <div><b>${esc(o.code)}</b> <span class="hint">${KIND[o.kind] || o.kind || ''} · ${when}</span></div>
            <span class="hint">${stName(o.status)}</span>
          </div>
          <div style="margin-top:.5rem;font-size:.92rem">${esc(o.name || 'بدون اسم')}${o.phone ? ' — ' + esc(o.phone) : ''}</div>
          ${bits ? `<p class="hint" style="margin-top:.3rem">${esc(bits)}</p>` : ''}
          <div class="btn-row" style="margin-top:.7rem">
            ${o.phone ? `<a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="https://wa.me/${waNum(o.phone)}?text=${encodeURIComponent('السلام عليكم، بخصوص طلبكم رقم ' + o.code + ' من موقع موبليات العبد')}">واتساب</a>` : ''}
            ${o.phone ? `<a class="btn btn-ghost btn-sm" href="tel:${esc(o.phone)}">اتصال</a>` : ''}
            <select data-st="${i}" data-code="${esc(o.code)}" class="btn btn-ghost btn-sm" style="padding:.4rem .6rem">
              ${STATUS.map(([k, v]) => `<option value="${k}" ${o.status === k ? 'selected' : ''}>${v}</option>`).join('')}
            </select>
          </div>
        </div>`;
      }).join('') : '<div class="pbox"><p class="hint">مفيش طلبات هنا لسه.</p></div>'}`;
    const f = $('#oFilter'); if (f) f.onchange = () => { ordersFilter = f.value; renderOrders(); };
    const rf = $('#oRefresh'); if (rf) rf.onclick = () => { rf.disabled = true; rf.textContent = 'بيحدّث…'; load().then(() => renderOrders()).catch(e => { if (sessionGone(e)) return; renderOrders(); }); };
    body.querySelectorAll('[data-st]').forEach(sel => sel.onchange = async () => {
      const code = sel.dataset.code;
      sel.disabled = true;
      try {
        await ABED.setOrderStatus(code, sel.value);
        const o = (doc.orders || []).find(x => x.code === code);
        if (o) o.status = sel.value;
        toast('اتغيرت حالة ' + code);
      } catch (e) { toast('مش اتحفظ: ' + (e.message || 'حاول تاني')); }
      sel.disabled = false;
    });
  }
  function waNum(p) { return String(p || '').replace(/[^\d]/g, '').replace(/^0/, '20'); }

  /* ---------- أكواد التجار ---------- */
  /* الأكواد بتتحفظ في الداتابيز (جدول traders) — صاحب المحل بس بيشوفها */
  function renderTraders(seq) {
    if (seq === undefined) seq = renderSeq;
    body.innerHTML = '<div class="pbox"><p class="hint">بيتم تحميل الأكواد…</p></div>';
    ABED.traders().then(list => {
      if (seq !== renderSeq) return;   /* التاب اتغير وهو بيحمّل — ما نرسمش فوق تاب تاني */
      paintTraders(list || []);
    }).catch(e => {
      if (sessionGone(e)) return;
      if (seq !== renderSeq) return;
      body.innerHTML = '<div class="pbox"><p class="hint">مش قادر أجيب الأكواد. اتأكد من النت وحاول تاني.</p><button class="btn btn-primary" id="tRetry">حاول تاني</button></div>';
      const r = $('#tRetry'); if (r) r.onclick = () => renderTraders(renderSeq);
    });
  }
  function paintTraders(list) {
    body.innerHTML = `<div class="pbox">
      <h3 style="font-size:1rem">كود جديد لورشة أو مهندس</h3>
      <p class="hint" style="margin-top:.4rem">الكود ده بتديه للورشة. هي بتكتبه في صفحة الأدوات وتشوف نسبتها بس — الأكواد والأسماء مش ظاهرة في الموقع للزوار.</p>
      <div class="form" style="margin-top:.8rem">
        <div class="field"><label>الكود</label><input id="tCode" value="${ABED.newCode()}"></div>
        <p class="hint" style="margin-top:-.4rem">الكود اللي فوق مقترح وجاهز — استخدمه زي ما هو. الكود العشوائي أأمن من كود فيه اسم الورشة. <button type="button" class="btn btn-ghost btn-sm" id="tNewCode" style="padding:.2rem .5rem">اقترح كود تاني</button></p>
        <div class="field"><label>الاسم</label><input id="tName" placeholder="اسم الورشة أو المهندس"></div>
        <div class="field"><label>النوع</label><select id="tKind"><option>نجار</option><option>مهندس</option><option>تاجر</option></select></div>
        <div class="field"><label>نسبة الخصم %</label><input id="tDisc" type="number" min="0" max="90" value="10"></div>
        <button class="btn btn-accent" id="tAdd">+ إضافة الكود</button>
      </div>
    </div>
    <div class="rowline" style="border:0;padding-top:1rem"><b>الأكواد (${list.length})</b></div>
    ${list.length ? list.map(t => `<div class="pbox" style="margin-bottom:.8rem">
      <div class="rowline" style="border:0;padding:0">
        <div><b>${esc(t.code)}</b> <span class="hint">${esc(t.name)}${t.kind ? ' · ' + esc(t.kind) : ''}</span></div>
        <span class="hint">${t.active ? 'شغال' : 'موقوف'}</span>
      </div>
      <div class="form" style="margin-top:.6rem">
        <div class="field" style="max-width:160px"><label>الخصم %</label><input type="number" min="0" max="90" data-disc="${esc(t.code)}" value="${Number(t.discount) || 0}"></div>
        <div class="btn-row" style="margin-top:.2rem">
          <button class="btn btn-primary btn-sm" data-save="${esc(t.code)}">حفظ النسبة</button>
          <button class="btn btn-ghost btn-sm" data-tog="${esc(t.code)}" data-on="${t.active ? 1 : 0}">${t.active ? 'إيقاف الكود' : 'تشغيل الكود'}</button>
        </div>
      </div>
    </div>`).join('') : '<div class="pbox"><p class="hint">مفيش أكواد لسه.</p></div>'}`;

    const find = code => list.find(x => x.code === code);
    const reNew = $('#tNewCode');
    if (reNew) reNew.onclick = () => { $('#tCode').value = ABED.newCode(); };
    $('#tAdd').onclick = async () => {
      const code = ($('#tCode').value || '').trim().toUpperCase();
      const name = ($('#tName').value || '').trim();
      const kind = $('#tKind').value;
      const disc = Number($('#tDisc').value);
      if (code.length < 3) return toast('اكتب كود من ٣ حروف على الأقل');
      if (!name) return toast('اكتب اسم الورشة');
      if (!(disc >= 0 && disc <= 90)) return toast('النسبة لازم تكون من ٠ لـ٩٠');
      if (find(code)) return toast('الكود ده موجود بالفعل');
      const btn = $('#tAdd'); btn.disabled = true; btn.textContent = 'بيحفظ…';
      try {
        await ABED.saveTrader({ code: code, name: name, kind: kind, discount: disc, active: true });
        toast('اتضاف الكود ' + code);
        renderTraders();
      } catch (e) {
        btn.disabled = false; btn.textContent = '+ إضافة الكود';
        if (sessionGone(e)) return;
        toast('مش اتحفظ: ' + ((e && e.message) || 'حاول تاني'));
      }
    };
    body.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
      const code = b.dataset.save, t = find(code);
      const inp = body.querySelector('[data-disc="' + code.replace(/"/g, '\\"') + '"]');
      const disc = Number(inp && inp.value);
      if (!(disc >= 0 && disc <= 90)) return toast('النسبة لازم تكون من ٠ لـ٩٠');
      b.disabled = true; b.textContent = 'بيحفظ…';
      try {
        await ABED.saveTrader({ code: code, name: t.name, kind: t.kind, discount: disc, active: t.active });
        toast('النسبة اتغيرت لـ' + disc + '%');
        renderTraders();
      } catch (e) {
        b.disabled = false; b.textContent = 'حفظ النسبة';
        if (sessionGone(e)) return;
        toast('مش اتحفظ: ' + ((e && e.message) || 'حاول تاني'));
      }
    });
    body.querySelectorAll('[data-tog]').forEach(b => b.onclick = async () => {
      const code = b.dataset.tog, on = b.dataset.on === '1';
      b.disabled = true; b.textContent = 'بيحفظ…';
      try {
        await ABED.setTraderActive(code, !on);
        toast(on ? 'الكود ' + code + ' اتوقف — مش هيشتغل' : 'الكود ' + code + ' شغال تاني');
        renderTraders();
      } catch (e) {
        b.disabled = false; b.textContent = on ? 'إيقاف الكود' : 'تشغيل الكود';
        if (sessionGone(e)) return;
        toast('مش اتحفظ: ' + ((e && e.message) || 'حاول تاني'));
      }
    });
  }

  /* ---------- النصوص ---------- */
  function renderTexts() {
    const s = Object.assign({}, SITE, doc.settings || {});
    const fields = [['brand', 'اسم المحل'], ['legal', 'الاسم القانوني'], ['tagline', 'السطر تحت الاسم'], ['hours', 'المواعيد'], ['address', 'العنوان'], ['phone', 'الموبايل'], ['wa', 'رقم واتساب بالكود'], ['since', 'المدينة']];
    body.innerHTML = `<div class="pbox">
      <h3 style="font-size:1rem">نصوص الموقع وبيانات التواصل</h3>
      <div class="form" style="margin-top:.8rem">
        ${fields.map(([k, label]) => `<div class="field"><label>${label}</label><input data-k="${k}" value="${esc(s[k])}"></div>`).join('')}
        <button class="btn btn-primary" id="sSave">حفظ النصوص</button>
      </div></div>`;
    $('#sSave').onclick = async () => {
      const btn = $('#sSave'); btn.disabled = true; btn.textContent = 'بيحفظ…';
      const patch = {};
      body.querySelectorAll('[data-k]').forEach(i => patch[i.dataset.k] = i.value.trim());
      /* أرقام عربية أو مسافات في الموبايل/واتساب كانت بتكسر كل لينكات الواتساب في الموقع */
      if (typeof normPhone === 'function') {
        ['phone', 'wa'].forEach(k => {
          if (patch[k] == null) return;
          let v = normPhone(patch[k]).replace(/\+/g, '');
          if (k === 'wa') v = v.replace(/^0+/, '20');
          patch[k] = v;
          const el = body.querySelector('[data-k="' + k + '"]'); if (el) el.value = v;
        });
      }
      try {
        await ABED.saveSettings(patch);
        Object.assign(doc.settings, patch);
        toast('اتحفظت النصوص');
      } catch (e) { toast('مش اتحفظ: ' + (e.message || 'حاول تاني')); }
      btn.disabled = false; btn.textContent = 'حفظ النصوص';
    };
  }

  /* ---------- الإعدادات ---------- */
  function renderSettings() {
    body.innerHTML = `<div class="pbox">
      <h3 style="font-size:1rem">كود اللوحة</h3>
      <p class="hint" style="margin-top:.4rem">الكود ده بيفتح اللوحة من أي جهاز. غيّره لو حسيت إن حد عرفه.</p>
      <div class="form" style="margin-top:.8rem">
        <div class="field"><label>كود جديد (6 حروف/أرقام على الأقل)</label><input id="sPw" type="password" autocomplete="new-password" placeholder="سيبها فاضية لو مش عايز تغيّرها"></div>
        <div class="field"><label>تأكيد الكود</label><input id="sPw2" type="password" autocomplete="new-password" placeholder="اكتبه تاني"></div>
        <button class="btn btn-primary" id="pwSave">حفظ الكود</button>
      </div>
    </div>
    <div class="pbox" style="margin-top:1rem">
      <h3 style="font-size:1rem">البيانات والنسخ الاحتياطي</h3>
      <p class="hint" style="margin-top:.4rem">كل حاجة بتتخزن على السيرفر: القطع، الصور، النصوص، والطلبات. في نسخة احتياطية يومية بتتحفظ لوحدها من غير ما تعمل حاجة، والرجوع لنسخة قديمة بيتم من إدارة قاعدة البيانات (مش من اللوحة).</p>
      <p class="hint" style="margin-top:.4rem">السيرفر: ${ABED.url.replace('https://', '')}</p>
      <div class="btn-row" style="margin-top:.8rem"><a class="btn btn-ghost btn-sm" href="index.html" target="_blank">فتح الموقع</a></div>
    </div>`;
    $('#pwSave').onclick = async () => {
      const v = ($('#sPw').value || '').trim(), v2 = ($('#sPw2').value || '').trim();
      if (!v) return toast('اكتب كود جديد');
      if (v.length < 6) return toast('الكود لازم 6 حروف أو أرقام على الأقل');
      if (v !== v2) return toast('الكودين مش زي بعض');
      const btn = $('#pwSave'); btn.disabled = true; btn.textContent = 'بيحفظ…';
      try {
        await ABED.changePassword(v);
        toast('اتغير الكود — استخدمه المرة الجاية');
        $('#sPw').value = ''; $('#sPw2').value = '';
      } catch (e) { toast('مش اتغير: ' + (e.message || 'حاول تاني')); }
      btn.disabled = false; btn.textContent = 'حفظ الكود';
    };
  }
})();
