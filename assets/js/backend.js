/* العبد — طبقة البيانات (Supabase)
   الموقع بيقرأ من الداتابيز، واللوحة بتكتب فيها. لو النت قطع، الموقع بيشتغل
   بآخر نسخة محفوظة على الجهاز، ولو مفيش، بيرجع لبيانات data.js الأساسية. */
var ABED = (function () {
  var SB = 'https://kibpwrwjhmvtuyecuwur.supabase.co';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtpYnB3cndqaG12dHV5ZWN1d3VyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwNjA4OTIsImV4cCI6MjExMzYzNjg5Mn0.v3EjW-LMwzhG03Da_a3IvA7Y1Q84_USlO7x2vU3gP78';
  var PANEL_EMAIL = 'panel@elabed.app';
  var K_SESSION = 'abed_sess_v2';
  var K_CACHE = 'abed_db_v2';
  var CACHE_MS = 7 * 24 * 3600 * 1000;

  var data = null, loaded = false, waiting = [], lastError = '';

  /* ---------- تخزين محلي آمن ---------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function jget(k) { try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; } }

  /* ---------- HTTP ---------- */
  function req(path, opts) {
    opts = opts || {};
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, opts.timeout || 9000);
    var headers = { apikey: KEY, 'Content-Type': 'application/json' };
    if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
    else headers.Authorization = 'Bearer ' + KEY;
    if (opts.headers) Object.keys(opts.headers).forEach(function (k) { headers[k] = opts.headers[k]; });
    var init = { method: opts.method || 'GET', headers: headers, signal: ctl.signal, cache: 'no-store' };
    if (opts.body !== undefined) init.body = typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
    return fetch(SB + path, init).then(function (res) {
      return res.text().then(function (txt) {
        clearTimeout(timer);
        var body = null;
        try { body = txt ? JSON.parse(txt) : null; } catch (e) { body = txt; }
        if (!res.ok) {
          var msg = (body && (body.message || body.msg || body.error_description)) || ('خطأ ' + res.status);
          var err = new Error(msg);
          err.status = res.status; err.body = body;
          throw err;
        }
        return body;
      });
    }, function (e) {
      clearTimeout(timer);
      var err = new Error(e && e.name === 'AbortError' ? 'الاتصال بطيء' : 'مفيش اتصال');
      err.status = 0; throw err;
    });
  }

  /* ---------- الجلسة ---------- */
  function sess() { return jget(K_SESSION); }
  function setSess(j) {
    if (!j || !j.access_token) { lsDel(K_SESSION); return null; }
    var s = {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || (Math.floor(Date.now() / 1000) + (j.expires_in || 3600)),
      email: (j.user && j.user.email) || PANEL_EMAIL
    };
    lsSet(K_SESSION, JSON.stringify(s));
    return s;
  }
  function refresh(s) {
    if (!s || !s.refresh_token) { lsDel(K_SESSION); return Promise.resolve(null); }
    return req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })
      .then(setSess).catch(function () { lsDel(K_SESSION); return null; });
  }
  function token() {
    var s = sess();
    if (!s) return Promise.resolve(null);
    if (s.expires_at && Date.now() / 1000 > s.expires_at - 90) return refresh(s).then(function (n) { return n ? n.access_token : null; });
    return Promise.resolve(s.access_token);
  }
  function signIn(password) {
    return req('/auth/v1/token?grant_type=password', {
      method: 'POST', body: { email: PANEL_EMAIL, password: String(password || '') }
    }).then(function (j) { return setSess(j); });
  }
  function signOut() {
    var s = sess();
    lsDel(K_SESSION);
    if (s && s.access_token) req('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(function () {});
    return true;
  }
  function changePassword(pw) {
    return token().then(function (t) {
      if (!t) throw new Error('لازم تدخل الأول');
      return req('/auth/v1/user', { method: 'PUT', token: t, body: { password: pw } });
    });
  }

  /* ---------- تطبيق البيانات على الصفحة ---------- */
  function normalizeProduct(p) {
    p = p || {};
    if (!Array.isArray(p.imgs)) p.imgs = [];
    if (!Array.isArray(p.colors)) p.colors = [];
    if (!Array.isArray(p.feats)) p.feats = [];
    if (!Array.isArray(p.price)) p.price = [0, 0];
    if (p.desc === null || p.desc === undefined) p.desc = '';
    return p;
  }
  function apply(d) {
    if (!d) return;
    if (d.settings && typeof d.settings === 'object') { try { Object.assign(SITE, d.settings); } catch (e) {} }
    if (Array.isArray(d.categories) && d.categories.length) {
      try { CATEGORIES.length = 0; d.categories.forEach(function (c) { CATEGORIES.push(c); }); } catch (e) {}
    }
    if (Array.isArray(d.products)) window.ABED_PRODUCTS = d.products;
  }
  function fire() {
    var fns = waiting.slice(); waiting.length = 0;
    for (var i = 0; i < fns.length; i++) { try { fns[i](data); } catch (e) {} }
    try { document.dispatchEvent(new CustomEvent('abed:content', { detail: data })); } catch (e) {}
  }
  function onData(fn) {
    if (typeof fn !== 'function') return;
    if (loaded) { try { fn(data); } catch (e) {} } else waiting.push(fn);
  }

  function load() {
    var cached = jget(K_CACHE);
    if (cached && cached.t && Date.now() - cached.t < CACHE_MS) {
      if (Array.isArray(cached.products)) cached.products = cached.products.map(normalizeProduct);
      data = cached; apply(data);
    }
    return req('/rest/v1/rpc/site_catalog', { method: 'POST', body: {} }).then(function (d) {
      if (!d || !Array.isArray(d.products)) throw new Error('بيانات غير مكتملة');
      d.products = d.products.map(normalizeProduct);
      data = d; loaded = true; lastError = '';
      apply(d);
      lsSet(K_CACHE, JSON.stringify({ t: Date.now(), settings: d.settings, categories: d.categories, products: d.products }));
      fire();
      return d;
    }).catch(function (e) {
      lastError = e.message || 'خطأ';
      if (!data) { data = { settings: null, categories: null, products: null }; }
      loaded = true; fire();
      return data;
    });
  }

  /* ---------- اللوحة ---------- */
  function panelData() {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return req('/rest/v1/rpc/panel_catalog', { method: 'POST', token: t, body: {} });
    });
  }
  function asRow(p) {
    return {
      id: p.id, name: p.name, cat: p.cat || null, material: p.material || null,
      w: num(p.w), h: num(p.h), d: num(p.d),
      price_from: num(p.price && p.price[0]), price_to: num(p.price && p.price[1]),
      days: p.days || null,
      imgs: p.imgs || [], colors: p.colors || [], descr: p.desc || null, feats: p.feats || [],
      is_published: p.visible !== false,
      sort_order: num(p.sort) || 0
    };
  }
  function num(v) { var n = Number(v); return isFinite(n) && v !== '' && v !== null && v !== undefined ? n : null; }

  function saveProduct(p) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      var row = asRow(p);
      return req('/rest/v1/products?on_conflict=id', {
        method: 'POST', token: t, headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: [row]
      }).then(function (rows) { return rows && rows[0]; });
    });
  }
  function deleteProduct(id) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return req('/rest/v1/products?id=eq.' + encodeURIComponent(id), { method: 'DELETE', token: t, headers: { Prefer: 'return=minimal' } });
    });
  }
  function saveSettings(obj) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      var rows = Object.keys(obj).map(function (k) { return { key: k, value: obj[k] === null || obj[k] === undefined ? null : String(obj[k]) }; });
      if (!rows.length) return [];
      return req('/rest/v1/site_settings?on_conflict=key', {
        method: 'POST', token: t, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: rows
      });
    });
  }
  function saveCategory(c) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return req('/rest/v1/categories?on_conflict=id', {
        method: 'POST', token: t, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: [{ id: c.id, name: c.name, img: c.img || null, note: c.note || null, sort_order: num(c.sort) || 0, is_active: c.active !== false }]
      });
    });
  }
  function setOrderStatus(code, status) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return req('/rest/v1/orders?code=eq.' + encodeURIComponent(code), {
        method: 'PATCH', token: t, headers: { Prefer: 'return=minimal' }, body: { status: status }
      });
    });
  }

  /* ---------- الصور ---------- */
  function slug(s) {
    return String(s || 'img').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'img';
  }
  function resize(file, maxW, quality) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        try {
          var scale = Math.min(1, maxW / img.naturalWidth);
          var w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
          var cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          cv.getContext('2d').drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          cv.toBlob(function (b) { b ? resolve(b) : reject(new Error('مش قادر أجهز الصورة')); }, 'image/webp', quality);
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('الملف مش صورة')); };
      img.src = url;
    });
  }
  function upload(name, blob) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return fetch(SB + '/storage/v1/object/media/' + name, {
        method: 'POST',
        headers: { apikey: KEY, Authorization: 'Bearer ' + t, 'Content-Type': blob.type || 'application/octet-stream', 'cache-control': '31536000' },
        body: blob
      }).then(function (res) {
        if (!res.ok) return res.text().then(function (x) { throw new Error('الرفع فشل (' + res.status + ')'); });
        return SB + '/storage/v1/object/public/media/' + name;
      });
    });
  }
  /* يرفع ٣ نسخ: 1600 لصفحة المنتج، 800 للمصغرات، 340 لكروت الكتالوج */
  function uploadImage(file, prefix) {
    var base = (prefix || 'p') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    return Promise.all([resize(file, 1600, 0.82), resize(file, 800, 0.8), resize(file, 340, 0.75)]).then(function (blobs) {
      return upload('products/' + base + '-1600.webp', blobs[0]).then(function (big) {
        return upload('products/' + base + '-800.webp', blobs[1]).then(function () {
          return upload('products/' + base + '-340.webp', blobs[2]).then(function () { return big; });
        });
      });
    });
  }
  function thumbUrl(u) {
    return typeof u === 'string' ? u.replace(/-1600\.webp($|\?)/, '-800.webp$1') : u;
  }
  /* نسخة الكارت الصغيرة (340px) — لو مش موجودة، المتصفح بيرجع لـ800 */
  function cardUrl(u) {
    return typeof u === 'string' ? u.replace(/-(1600|800)\.webp($|\?)/, '-340.webp$2') : u;
  }
  function deleteImage(u) {
    if (typeof u !== 'string' || u.indexOf('/storage/v1/object/public/media/') === -1) return Promise.resolve();
    return token().then(function (t) {
      if (!t) return;
      var path = u.split('/storage/v1/object/public/media/')[1];
      var paths = [path];
      var th = thumbUrl(path);
      if (th !== path) paths.push(th);
      var cd = cardUrl(path);
      if (cd !== path && cd !== th) paths.push(cd);
      return Promise.all(paths.map(function (p) {
        return fetch(SB + '/storage/v1/object/media/' + p, { method: 'DELETE', headers: { apikey: KEY, Authorization: 'Bearer ' + t } }).catch(function () {});
      }));
    }).catch(function () {});
  }

  /* ---------- الطلبات ---------- */
  function newCode() {
    var s = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    for (var i = 0; i < 5; i++) out += s[Math.floor(Math.random() * s.length)];
    return 'AB-' + out;
  }
  function placeOrder(o) {
    var tries = 0;
    function attempt() {
      var code = (o.code || newCode());
      var row = {
        code: code, kind: o.kind || 'rfq',
        customer_name: (o.name || '').slice(0, 120) || null,
        phone: (o.phone || '').slice(0, 30) || null,
        details: o.details || {}, message: (o.message || '').slice(0, 4000) || null
      };
      return req('/rest/v1/orders', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: row })
        .then(function () { return { ok: true, code: code }; })
        .catch(function (e) {
          if (!o.code && e.status === 409 && tries++ < 3) return attempt();
          return { ok: false, code: code, error: e.message };
        });
    }
    return attempt();
  }
  function track(code) {
    return req('/rest/v1/rpc/track_order', { method: 'POST', body: { p_code: String(code || '') } })
      .then(function (r) { return r || null; });
  }

  /* ---------- أكواد التجار ---------- */
  /* التحقق من كود واحد: الدالة في الداتابيز بترجّع الاسم والخصم بس */
  function traderCheck(code) {
    return req('/rest/v1/rpc/trader_check', { method: 'POST', body: { p_code: String(code || '') } })
      .then(function (r) { return r || null; });
  }
  function traders() {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return req('/rest/v1/traders?select=id,code,name,kind,discount,active&order=active.desc,code.asc', { token: t });
    });
  }
  function saveTrader(tr) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return req('/rest/v1/traders?on_conflict=code', {
        method: 'POST', token: t, headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: [{
          code: String(tr.code || '').trim().toUpperCase(),
          name: String(tr.name || '').trim(),
          kind: tr.kind || 'نجار',
          discount: Math.max(0, Math.min(90, Number(tr.discount) || 0)),
          active: tr.active !== false
        }]
      }).then(function (rows) { return rows && rows[0]; });
    });
  }
  function setTraderActive(code, active) {
    return token().then(function (t) {
      if (!t) throw new Error('الجلسة خلصت — ادخل تاني');
      return req('/rest/v1/traders?code=eq.' + encodeURIComponent(code), {
        method: 'PATCH', token: t, headers: { Prefer: 'return=minimal' }, body: { active: !!active }
      });
    });
  }

  /* ---------- تنضيف كاش النسخة القديمة ---------- */
  try {
    lsDel('abed_content_v1');
    var old = jget('abed_site_v1');
    if (old && (old.site || old.productsList || old.categoriesList)) {
      delete old.site; delete old.productsList; delete old.categoriesList;
      lsSet('abed_site_v1', JSON.stringify(old));
    }
  } catch (e) {}

  var cachedNow = jget(K_CACHE);
  if (cachedNow && cachedNow.t && Date.now() - cachedNow.t < CACHE_MS) {
    if (Array.isArray(cachedNow.products)) cachedNow.products = cachedNow.products.map(normalizeProduct);
    data = cachedNow; apply(data);
  }

  return {
    url: SB,
    data: function () { return data; },
    loaded: function () { return loaded; },
    error: function () { return lastError; },
    onData: onData,
    load: load,
    thumb: thumbUrl,
    card: cardUrl,
    session: sess,
    signIn: signIn,
    signOut: signOut,
    changePassword: changePassword,
    panelData: panelData,
    saveProduct: saveProduct,
    deleteProduct: deleteProduct,
    saveSettings: saveSettings,
    saveCategory: saveCategory,
    setOrderStatus: setOrderStatus,
    uploadImage: uploadImage,
    deleteImage: deleteImage,
    placeOrder: placeOrder,
    track: track,
    traderCheck: traderCheck,
    traders: traders,
    saveTrader: saveTrader,
    setTraderActive: setTraderActive,
    newCode: newCode
  };
})();

ABED.load();
