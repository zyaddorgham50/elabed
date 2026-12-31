(function(){
  mount(null);
  const gate = $('#lock'), panel = $('#panel'), body = $('#tabBody');
  const PWKEY = 'abed_pw', SESSION = 'abed_panel';
  const API = 'https://api.github.com';
  let doc = null, sha = null, editing = null, busy = false;

  function unlocked() { return sessionStorage.getItem(SESSION) === '1'; }
  function token() { return GH.token(); }
  function ready() { return !!(GH.owner && GH.repo && token()); }
  function enc(s) { return btoa(unescape(encodeURIComponent(s))); }
  function dec(s) { return decodeURIComponent(escape(atob(s.replace(/\s/g, '')))); }

  async function gh(path, opts = {}) {
    const res = await fetch(API + '/repos/' + GH.owner + '/' + GH.repo + path, Object.assign({}, opts, {
      headers: Object.assign({
        Authorization: 'token ' + token(),
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      }, opts.headers || {})
    }));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? 'التوكن مش مظبوط أو مش عنده صلاحية' : 'خطأ ' + res.status);
    return res.json();
  }

  async function loadDoc() {
    if (!ready()) { doc = localDoc(); sha = null; return doc; }
    const file = await gh('/contents/' + GH.file + '?ref=' + GH.branch);
    if (!file) { doc = localDoc(); sha = null; return doc; }
    sha = file.sha;
    doc = JSON.parse(dec(file.content));
    if (!Array.isArray(doc.products)) doc.products = [];
    if (!Array.isArray(doc.categories)) doc.categories = CATEGORIES.slice();
    if (!doc.site) doc.site = {};
    return doc;
  }

  function localDoc() {
    const cached = REMOTE.read();
    return {
      site: Object.assign({}, SITE, (cached && cached.site) || {}),
      categories: CATEGORIES.slice(),
      products: (cached && cached.products) ? cached.products.slice() : PRODUCTS.map(p => Object.assign({}, p))
    };
  }

  async function commitAll(files, message) {
    const ref = await gh('/git/ref/heads/' + GH.branch);
    const base = ref.object.sha;
    const baseCommit = await gh('/git/commits/' + base);
    const blobs = [];
    for (const f of files) blobs.push((await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: f.base64, encoding: 'base64' }) })).sha);
    const tree = await gh('/git/trees', {
      method: 'POST',
      body: JSON.stringify({ base_tree: baseCommit.tree.sha, tree: files.map((f, i) => ({ path: f.path, mode: '100644', type: 'blob', sha: blobs[i] })) })
    });
    const commit = await gh('/git/commits', {
      method: 'POST',
      body: JSON.stringify({ message: message || 'content update', tree: tree.sha, parents: [base] })
    });
    await gh('/git/refs/heads/' + GH.branch, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: true }) });
    sha = null;
    return commit.sha;
  }

  async function saveDoc(message, extraFiles) {
    doc.version = Date.now();
    REMOTE.save({ site: doc.site, categories: doc.categories, products: doc.products });
    if (!ready()) return { local: true };
    const files = (extraFiles || []).slice();
    files.push({ path: GH.file, base64: enc(JSON.stringify(doc, null, 1)) });
    const commit = await commitAll(files, message);
    return { local: false, commit };
  }

  function toBase64(buf) {
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  async function prepareImage(file) {
    const name = 'up-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6) + '.' + (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = 'img/uploads/' + name;
    if (!ready()) {
      const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
      return { path: null, ref: dataUrl, file: null };
    }
    const base64 = toBase64(await file.arrayBuffer());
    return { path, ref: path, file: { path, base64 } };
  }

  async function deleteImage(path) {
    if (!ready() || !path || path.startsWith('data:') || !path.startsWith('img/uploads/')) return;
    const f = await gh('/contents/' + path + '?ref=' + GH.branch);
    if (!f) return;
    await gh('/contents/' + path, { method: 'DELETE', body: JSON.stringify({ message: 'delete ' + path, sha: f.sha, branch: GH.branch }) });
  }

  function money(n) { return n === null || n === undefined || n === '' || Number(n) === 0 ? '—' : fmt(n) + ' ج'; }
  function thumb(src) { return /^(img\/|https?:|data:)/.test(src || '') ? src : img(src); }

  function unlock() { gate.hidden = true; panel.hidden = false; boot(); }
  if (unlocked()) unlock();
  $('#pwGo').onclick = () => {
    const code = (localStorage.getItem(PWKEY) || '5555');
    if ($('#pw').value.trim() === code) { sessionStorage.setItem(SESSION, '1'); unlock(); }
    else toast('الكود غلط');
  };
  $('#logout').onclick = () => { sessionStorage.removeItem(SESSION); location.reload(); };
  $('#tabs').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#tabs button').forEach(x => x.classList.remove('on')); b.classList.add('on'); render(b.dataset.t);
  };

  async function boot() {
    body.innerHTML = '<div class="pbox"><p class="hint">بيتم تحميل البيانات…</p></div>';
    try { await loadDoc(); } catch (e) { toast(e.message); doc = localDoc(); }
    render('home');
  }

  function render(tab) {
    if (tab === 'products') return renderProducts();
    if (tab === 'texts') return renderTexts();
    if (tab === 'settings') return renderSettings();
    return renderHome();
  }

  function statusLine() {
    if (!GH.owner || !GH.repo) return 'مش عارف اسم الريبو — افتح اللوحة من لينك الموقع نفسه.';
    if (!token()) return 'محتاج تربط حساب GitHub مرة واحدة من تاب الإعدادات.';
    return 'متصل بـ ' + GH.owner + '/' + GH.repo;
  }

  function renderHome() {
    const list = (doc && doc.products) || [];
    body.innerHTML = `<div class="stats">
      <div class="stat"><b>${list.length}</b><span>قطعة في الكتالوج</span></div>
      <div class="stat"><b>${list.filter(p => p.visible !== false).length}</b><span>ظاهرة للزوار</span></div>
      <div class="stat"><b>${ready() ? 'متصل' : 'مش متصل'}</b><span>حالة الربط</span></div>
    </div>
    <div class="pbox" style="margin-top:1rem">
      <h3 style="font-size:1rem">إزاي التعديل بيظهر للزوار؟</h3>
      <p class="hint" style="margin-top:.5rem">${ready() ? 'أي تعديل بتحفظه بيروح لملف المحتوى في الريبو، والموقع بيقرأ الملف ده. الظهور للزوار بيبقى بعد دقيقة تقريبًا (الاستضافة بتحدّث الملف).' : 'اللوحة دلوقتي في وضع المعاينة على الجهاز. اربط حساب GitHub من الإعدادات عشان التعديلات تظهر لكل الزوار.'}</p>
      <p class="hint" style="margin-top:.4rem">${statusLine()}</p>
      <div class="btn-row" style="margin-top:.8rem"><a class="btn btn-ghost btn-sm" href="index.html" target="_blank">فتح الموقع</a><a class="btn btn-ghost btn-sm" href="catalog.html" target="_blank">الكتالوج</a></div>
    </div>`;
  }

  function renderProducts() {
    const list = (doc && doc.products) || [];
    body.innerHTML = `<div class="rowline" style="border:0;padding-top:0">
      <b>القطع (${list.length})</b>
      <button class="btn btn-accent btn-sm" id="addP">+ إضافة قطعة</button></div>
      <div id="plist">${list.map((p, i) => `
        <div class="rowline">
          <div style="display:flex;gap:.6rem;align-items:center;min-width:0">
            <img src="${thumb(p.imgs && p.imgs[0])}" alt="" style="width:44px;height:44px;object-fit:cover;border-radius:8px" loading="lazy">
            <div style="min-width:0"><div style="font-weight:600;font-size:.92rem">${p.name}</div>
              <div class="hint" style="font-size:.78rem">${catName(p.cat)} · ${money(p.price && p.price[1])}${p.visible === false ? ' · مخفية' : ''}</div></div>
          </div>
          <div style="display:flex;gap:.4rem">
            <button class="btn btn-ghost btn-sm" data-edit="${i}">تعديل</button>
            <button class="btn btn-ghost btn-sm" data-del="${i}">حذف</button>
          </div>
        </div>`).join('')}</div>
      <div id="editor"></div>`;
    $('#addP').onclick = () => openEditor(null);
    body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openEditor(list[+b.dataset.edit]));
    body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const i = +b.dataset.del;
      if (!confirm('تحذف «' + list[i].name + '»؟')) return;
      const imgs = list[i].imgs || [];
      doc.products.splice(i, 1);
      try {
        await saveDoc('حذف قطعة: ' + list[i].name);
        toast(ready() ? 'اتحذف من الموقع' : 'اتحذف (معاينة)');
        renderProducts();
      } catch (e) { toast(e.message); }
    });
  }

  function openEditor(p) {
    editing = p ? JSON.parse(JSON.stringify(p)) : { id: 'p' + Date.now().toString(36), name: '', cat: (doc.categories[0] || {}).id || 'bedroom', material: 'natural', w: 0, h: 0, d: 0, price: [0, 0], days: '', imgs: [], colors: [], desc: '', feats: [], visible: true };
    if (!Array.isArray(editing.imgs)) editing.imgs = [];
    const e = $('#editor');
    e.innerHTML = `<div class="pbox" style="margin-top:1rem">
      <h3 style="font-size:1rem">${p ? 'تعديل قطعة' : 'قطعة جديدة'}</h3>
      <div class="form" style="margin-top:.8rem">
        <div class="field"><label>اسم القطعة</label><input id="fName" value="${(editing.name || '').replace(/"/g, '&quot;')}"></div>
        <div class="field"><label>القسم</label><select id="fCat">${doc.categories.map(c => `<option value="${c.id}" ${c.id === editing.cat ? 'selected' : ''}>${c.name}</option>`).join('')}</select></div>
        <div class="field"><label>السعر من</label><input id="fP1" type="number" inputmode="numeric" value="${editing.price ? editing.price[0] : 0}"></div>
        <div class="field"><label>السعر لـ</label><input id="fP2" type="number" inputmode="numeric" value="${editing.price ? editing.price[1] : 0}"></div>
        <div class="field"><label>المقاس (عرض × ارتفاع × عمق) بالسنتيمتر</label>
          <div style="display:flex;gap:.4rem">
            <input id="fW" type="number" inputmode="numeric" placeholder="عرض" value="${editing.w || 0}">
            <input id="fH" type="number" inputmode="numeric" placeholder="ارتفاع" value="${editing.h || 0}">
            <input id="fD" type="number" inputmode="numeric" placeholder="عمق" value="${editing.d || 0}">
          </div></div>
        <div class="field"><label>مدة التنفيذ</label><input id="fDays" value="${(editing.days || '').replace(/"/g, '&quot;')}"></div>
        <div class="field"><label>الوصف</label><textarea id="fDesc" rows="4">${editing.desc || ''}</textarea></div>
        <div class="field"><label>الصور</label><div id="imgRow" style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:.5rem">${editing.imgs.map((src, i) => `<span style="position:relative"><img src="${thumb(src)}" style="width:64px;height:64px;object-fit:cover;border-radius:8px"><button data-rm="${i}" style="position:absolute;inset-block-start:-6px;inset-inline-end:-6px;border:0;border-radius:50%;width:20px;height:20px;background:#b3261e;color:#fff;font-size:12px;cursor:pointer">×</button></span>`).join('')}</div>
          <input id="fFile" type="file" accept="image/*" multiple>
          <p class="hint" style="margin-top:.3rem">أقصى حجم للصورة ٥ ميجا. الصور بتترفع على الريبو نفسه.</p></div>
        <div class="field"><label><input id="fVis" type="checkbox" ${editing.visible !== false ? 'checked' : ''}> ظاهرة في الموقع</label></div>
        <div class="btn-row"><button class="btn btn-primary" id="fSave">حفظ</button><button class="btn btn-ghost" id="fCancel">إلغاء</button></div>
      </div></div>`;
    $('#fCancel').onclick = () => { e.innerHTML = ''; };
    const paintImgs = () => {
      $('#imgRow').innerHTML = editing.imgs.map((src, i) => `<span style="position:relative"><img src="${thumb(src)}" style="width:64px;height:64px;object-fit:cover;border-radius:8px"><button data-rm="${i}" style="position:absolute;inset-block-start:-6px;inset-inline-end:-6px;border:0;border-radius:50%;width:20px;height:20px;background:#b3261e;color:#fff;font-size:12px;cursor:pointer">×</button></span>`).join('');
      $('#imgRow').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { editing.imgs.splice(+b.dataset.rm, 1); paintImgs(); });
    };
    paintImgs();
    $('#fSave').onclick = async () => {
      if (busy) return;
      const name = $('#fName').value.trim();
      if (!name) return toast('اكتب اسم القطعة');
      busy = true;
      $('#fSave').textContent = 'بيحفظ…';
      try {
        editing.name = name;
        editing.cat = $('#fCat').value;
        editing.price = [Number($('#fP1').value) || 0, Number($('#fP2').value) || 0];
        editing.w = Number($('#fW').value) || 0;
        editing.h = Number($('#fH').value) || 0;
        editing.d = Number($('#fD').value) || 0;
        editing.days = $('#fDays').value.trim();
        if (!editing.imgs.length) editing.imgs = ['cat-bedroom'];
        editing.desc = $('#fDesc').value.trim();
        editing.visible = $('#fVis').checked;
        const files = Array.from($('#fFile').files || []);
        const extras = [];
        if (files.length) {
          const btn = $('#fSave');
          const prepared = [];
          for (let i = 0; i < files.length; i++) {
            prepared.push(await prepareImage(files[i]));
            if (btn) btn.textContent = 'بنجهز الصور ' + (i + 1) + ' من ' + files.length + '…';
          }
          for (const item of prepared) {
            editing.imgs.push(item.ref);
            if (item.file) extras.push(item.file);
          }
        }
        const i = doc.products.findIndex(x => x.id === editing.id);
        if (i === -1) doc.products.push(editing); else doc.products[i] = editing;
        const r = await saveDoc((i === -1 ? 'إضافة' : 'تعديل') + ' قطعة: ' + editing.name, extras);
        toast(r.local ? 'اتحفظ (معاينة على الجهاز)' : 'اتحفظ على الموقع');
        renderProducts();
      } catch (err) {
        toast('مش اتحفظ: ' + err.message);
      } finally {
        busy = false;
      }
    };
  }

  function renderTexts() {
    const s = Object.assign({}, SITE, doc.site || {});
    const fields = [['brand', 'اسم المحل'], ['legal', 'الاسم القانوني'], ['tagline', 'السطر تحت الاسم'], ['hours', 'المواعيد'], ['address', 'العنوان'], ['phone', 'الموبايل'], ['wa', 'رقم واتساب بالكود'], ['since', 'المدينة']];
    body.innerHTML = `<div class="pbox">
      <h3 style="font-size:1rem">نصوص الموقع وبيانات التواصل</h3>
      <div class="form" style="margin-top:.8rem">
        ${fields.map(([k, label]) => `<div class="field"><label>${label}</label><input data-k="${k}" value="${(s[k] || '').toString().replace(/"/g, '&quot;')}"></div>`).join('')}
        <button class="btn btn-primary" id="sSave">حفظ النصوص</button>
      </div></div>`;
    $('#sSave').onclick = async () => {
      body.querySelectorAll('[data-k]').forEach(i => doc.site[i.dataset.k] = i.value.trim());
      try { const r = await saveDoc('تعديل نصوص الموقع'); toast(r.local ? 'اتحفظ (معاينة)' : 'اتحفظ على الموقع'); }
      catch (e) { toast('مش اتحفظ: ' + e.message); }
    };
  }

  function renderSettings() {
    body.innerHTML = `<div class="pbox">
      <h3 style="font-size:1rem">ربط GitHub</h3>
      <p class="hint" style="margin-top:.4rem">${statusLine()}</p>
      <div class="form" style="margin-top:.8rem">
        <div class="field"><label>اسم الحساب</label><input id="gOwner" value="${GH.owner}" placeholder="owner"></div>
        <div class="field"><label>اسم الريبو</label><input id="gRepo" value="${GH.repo}" placeholder="repo"></div>
        <div class="field"><label>التوكن (Personal access token)</label><input id="gToken" type="password" placeholder="${token() ? 'محفوظ — اكتب توكن جديد للتغيير' : 'ghp_...'}"></div>
        <button class="btn btn-primary" id="gSave">حفظ الربط</button>
      </div>
      <p class="hint" style="margin-top:.8rem">التوكن بيتخزن على جهازك بس، مش في الموقع. صلاحيته المطلوبة: Contents = Read and write على الريبو ده.</p>
    </div>
    <div class="pbox" style="margin-top:1rem">
      <h3 style="font-size:1rem">كود اللوحة</h3>
      <div class="form" style="margin-top:.8rem">
        <div class="field"><label>كود جديد</label><input id="sPw" placeholder="سيبها فاضية لو مش عايز تغيّرها"></div>
        <button class="btn btn-primary" id="pwSave">حفظ الكود</button>
      </div>
    </div>`;
    $('#gSave').onclick = () => {
      GH.owner = $('#gOwner').value.trim();
      GH.repo = $('#gRepo').value.trim();
      const t = $('#gToken').value.trim();
      if (t) localStorage.setItem(GH.tokenKey, t);
      toast('اتحفظ');
      boot();
    };
    $('#pwSave').onclick = () => {
      const v = $('#sPw').value.trim();
      if (!v) return toast('اكتب كود جديد');
      localStorage.setItem(PWKEY, v); toast('اتغيّر');
    };
  }
})();
