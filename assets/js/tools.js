/* أدوات: الحاسبة، قائمة التقطيع، حساب التجار، عرض السعر */
(function () {
  if (!$('#tType')) return;
  mount('tools');
  const st = { type: 'bedroom', material: 'melamine', edge: 'e2', w: 250, h: 240, d: 200, extras: [] };
  /* الورشة اللي دخلت بكودها — بتتحدد من trader_check، والحاسبة والمطبوعات والواتساب بيبقوا بأسعار الخصم */
  let TRADER = null;
  function traderDisc() { return TRADER && TRADER.discount > 0 ? TRADER.discount : 0; }
  function traderOff(v) { const d = traderDisc(); return d ? Math.round(v * (1 - d / 100)) : v; }
  function traderLine() { return TRADER ? ('\nالورشة: ' + TRADER.name + ' — كود ' + TRADER.code + ' — خصم ' + fmt(TRADER.discount) + '%') : ''; }
  const tType = $('#tType'), tMat = $('#tMat'), tEdge = $('#tEdge'), tEx = $('#tExtras');
  tType.innerHTML = TYPES.map(t => `<button data-t="${t.id}" class="${t.id === st.type ? 'on' : ''}">${t.name}</button>`).join('');
  tMat.innerHTML = Object.values(MATERIALS).map(m => `<button data-m="${m.id}" class="${m.id === st.material ? 'on' : ''}">${m.name}</button>`).join('');
  /* EDGE مفاتيحها هي الـid (مفيهاش خاصية id)، فبنبني الزراير من المفاتيح */
  tEdge.innerHTML = Object.entries(EDGE).map(([k, e]) => `<button data-e="${k}" class="${k === st.edge ? 'on' : ''}">${e.name}</button>`).join('');
  const EX = { drawer: 'أدراج', mirror: 'مرايا', led: 'إضاءة LED', soft: 'مفصلات هيدروليك' };
  tEx.innerHTML = Object.entries(EX).map(([k, v]) => `<button data-x="${k}">${v}</button>`).join('');
  const ranges = { w: $('#tW'), h: $('#tH'), d: $('#tD') };
  const outs = { w: $('#tWOut'), h: $('#tHOut'), d: $('#tDOut') };

  function paint() {
    const e = estimate(st);
    ranges.w.value = st.w; ranges.h.value = st.h; ranges.d.value = st.d;
    outs.w.textContent = st.w + ' سم'; outs.h.textContent = st.h + ' سم'; outs.d.textContent = st.d + ' سم';
    const low = traderOff(e.low), high = traderOff(e.high), total = traderOff(e.total), d = traderDisc();
    $('#tPrice').innerHTML = fmt(low) + ' – ' + fmt(high) + '<small> جنيه</small>' +
      (d ? `<small style="display:block;font-size:.72em;opacity:.75">قبل خصم الورشة ${fmt(e.low)} – ${fmt(e.high)}</small>` : '');
    const rows = [
      ['مساحة الألواح', e.area.toFixed(1) + ' م²'],
      ['خامة ' + e.mat.short, fmt(e.panel) + ' ج'],
      ['شريط الحافة', fmt(e.edge) + ' ج'],
      ['مصنعية ' + e.type.name, fmt(e.labor) + ' ج']
    ];
    e.picked.forEach(([n, v]) => rows.push([n, fmt(v) + ' ج']));
    if (e.bedKit) rows.push(['ملة السرير', fmt(e.bedKit) + ' ج']);
    if (d) rows.push(['خصم الورشة ' + esc(TRADER.name) + ' (' + fmt(d) + '%)', '-' + fmt(e.total - total) + ' ج']);
    $('#tBreak').innerHTML = rows.map(r => `<li><span>${r[0]}</span><b>${r[1]}</b></li>`).join('') +
      `<li><span>الإجمالي التقديري</span><b>${fmt(total)} ج</b></li>`;
    $('#tWa').href = wa(`السلام عليكم، عايز تسعير:\nالقطعة: ${e.type.name}\nالمقاس: ${st.w}×${st.d}×${st.h} سم\nالخامة: ${e.mat.name}\nالشريط: ${(EDGE[st.edge] || EDGE.e2).name}\nالإضافات: ${e.picked.map(p => p[0]).join('، ') || 'بدون'}\nالتقدير من الحاسبة: ${fmt(low)}–${fmt(high)} ج` + (d ? ` (بعد خصم ${fmt(d)}%)` : '') + traderLine());
    // quote sheet
    $('#qBody').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[0].includes('مساحة') ? 'حسب مقاسات القطعة' : '—'}</td><td>${r[1].replace(' ج', '')}</td></tr>`).join('');
    $('#qTotal').textContent = 'الإجمالي التقديري: ' + fmt(total) + ' ج (النطاق ' + fmt(low) + ' – ' + fmt(high) + ' ج)' +
      (d ? ' — بعد خصم الورشة ' + fmt(d) + '%' : '');
    $('#qDate').textContent = new Date().toLocaleDateString('ar-EG');
  }
  const seg = (el, attr, key, after) => el.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (key === 'extras') {
      b.classList.toggle('on');
      const k = b.dataset[attr];
      const i = st.extras.indexOf(k);
      i > -1 ? st.extras.splice(i, 1) : st.extras.push(k);
    } else {
      el.querySelectorAll('button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      st[key] = b.dataset[attr];
      if (key === 'type') { const t = TYPES.find(t => t.id === st.type); st.w = t.w; st.h = t.h; st.d = t.d; }
    }
    paint(); after && after();
  };
  seg(tType, 't', 'type'); seg(tMat, 'm', 'material'); seg(tEdge, 'e', 'edge'); seg(tEx, 'x', 'extras');
  ['w', 'h', 'd'].forEach(k => ranges[k].oninput = () => { st[k] = +ranges[k].value; paint(); });
  $('#tPrint').onclick = () => { paint(); window.print(); };
  paint();

  /* ---- قائمة التقطيع ---- */
  const body = $('#cutBody');
  const rowHTML = (n = '', l = '', w = '', q = 1) => `<tr>
    <td><input value="${n}" placeholder="جانب دولاب"></td>
    <td><input type="number" value="${l}" placeholder="٢٤٠"></td>
    <td><input type="number" value="${w}" placeholder="٦٠"></td>
    <td><input type="number" value="${q}" min="1" style="width:64px"></td>
    <td><button class="del" style="color:var(--accent)">✕</button></td></tr>`;
  const seed = [['جانب دولاب', 240, 60, 2], ['أرضية وسقف', 200, 60, 2], ['أبواب', 240, 100, 2], ['أرفف', 190, 55, 4]];
  body.innerHTML = seed.map(r => rowHTML(...r)).join('');
  function cutCalc() {
    const rows = $$('#cutBody tr').map(tr => {
      const i = tr.querySelectorAll('input');
      return { n: i[0].value || 'قطعة', l: +i[1].value || 0, w: +i[2].value || 0, q: +i[3].value || 0 };
    }).filter(r => r.l > 0 && r.w > 0);
    const area = rows.reduce((s, r) => s + (r.l * r.w * r.q) / 10000, 0);
    const sheets = area ? Math.ceil(area * 1.12 / 2.9768) : 0;
    const edge = rows.reduce((s, r) => s + (2 * (r.l + r.w) * r.q) / 100, 0);
    $('#cutSheets').innerHTML = fmt(sheets) + ' <small>لوح</small>';
    $('#cutBreak').innerHTML = `<li><span>مساحة القطع</span><b>${area.toFixed(2)} م²</b></li>
      <li><span>مع الهدر ١٢٪</span><b>${(area * 1.12).toFixed(2)} م²</b></li>
      <li><span>طول الشريط</span><b>${edge.toFixed(1)} م</b></li>
      <li><span>عدد الأسطر</span><b>${rows.length}</b></li>`;
    const msg = 'قائمة تقطيع — موبليات العبد\n' + rows.map(r => `${r.n}: ${r.l}×${r.w} سم — عدد ${r.q}`).join('\n') +
      `\n\nالمساحة: ${area.toFixed(2)} م² — الألواح المقترحة: ${sheets} — الشريط: ${edge.toFixed(1)} م` + traderLine();
    $('#cutWa').href = wa(msg);
    $('#cutCopy').onclick = () => { navigator.clipboard.writeText(msg).then(() => toast('اتنسخت القائمة')); };
    return msg;
  }
  body.addEventListener('input', cutCalc);
  body.addEventListener('click', e => { if (e.target.classList.contains('del')) { e.target.closest('tr').remove(); cutCalc(); } });
  $('#cutAdd').onclick = () => { body.insertAdjacentHTML('beforeend', rowHTML()); cutCalc(); };
  $('#cutReset').onclick = () => { body.innerHTML = rowHTML(); cutCalc(); };
  cutCalc();

  /* ---- حساب التجار ---- */
  /* الكود بيتأكد من الداتابيز (trader_check) — مفيش أكواد ولا أسماء تجار في الصفحة */
  const b2bGo = $('#b2bGo');
  /* الشكل الافتراضي لصندوق أسعار المصنع — بنرجعه لو الكود اتوقف أو مش موجود */
  const B2B_DEFAULT = $('#b2bOut') ? $('#b2bOut').innerHTML : '';
  /* رسم نتيجة الكود — مشترك بين الضغط اليدوي والتحقق التلقائي عند فتح الصفحة */
  function paintTrader(code, rec) {
    const d = Math.max(0, Math.min(90, Number(rec.discount) || 0));
    TRADER = { code: code, name: rec.name, kind: rec.kind || '', discount: d };
    paint(); cutCalc();
    const base = [['تقطيع — م²', 15], ['كبس — م²', 45], ['شريط ٢ سم — م', 12], ['شريط ٤ سم — م', 18], ['حفر CNC — لوح', 250]];
    $('#b2bOut').innerHTML = `<h3 style="font-size:1.1rem">أهلًا ${esc(rec.name)}${rec.kind ? ' — ' + esc(rec.kind) : ''}</h3>
      <p class="hint">خصمك ${fmt(d)}% على أسعار المصنع.</p>
      <ul class="break" style="color:var(--ink)">${base.map(([n, v]) => `<li><span>${n}</span><b>${fmt(v * (1 - d / 100))} ج <s style="opacity:.5;font-size:.8em">${v}</s></b></li>`).join('')}</ul>
      <a class="btn btn-accent" style="margin-top:1rem" target="_blank" rel="noopener" href="${wa('السلام عليكم، أنا ' + rec.name + ' (كود ' + code + ' — خصم ' + d + '%) عايز أعمل طلب من المصنع.')}">اطلب من المصنع — خصم ${fmt(d)}%</a>`;
  }
  /* quiet: تحقق صامت عند فتح الصفحة بالكود المحفوظ */
  function checkCode(code, quiet) {
    const old = b2bGo.textContent;
    b2bGo.disabled = true; if (!quiet) b2bGo.textContent = 'بيدور…';
    ABED.traderCheck(code).then(rec => {
      b2bGo.disabled = false; b2bGo.textContent = old;
      if (!rec || !rec.name) {
        /* الكود مش شغال (اتوقف مثلًا) — الخصم بيتشال والأسعار ترجع كاملة، والكود المحفوظ يتشال */
        TRADER = null; paint(); cutCalc();
        /* الصندوق ما يفضلش بيقول "أهلًا … خصمك ١٨%" وهو مش مطبّق */
        if (B2B_DEFAULT) $('#b2bOut').innerHTML = B2B_DEFAULT;
        if (quiet) { localStorage.removeItem('abed_code'); $('#b2bCode').value = ''; return; }
        toast('الكود مش موجود — اسأل المصنع'); return;
      }
      localStorage.setItem('abed_code', code);
      paintTrader(code, rec);
      if (!quiet) toast('تم الدخول بكود ' + code);
    }).catch(() => {
      b2bGo.disabled = false; b2bGo.textContent = old;
      if (!quiet) toast('مفيش اتصال — حاول تاني');
    });
  }
  if (b2bGo) b2bGo.onclick = () => {
    const code = ($('#b2bCode').value || '').trim().toUpperCase();
    if (!code) { toast('اكتب الكود'); return; }
    checkCode(code, false);
  };
  const last = localStorage.getItem('abed_code');
  /* الكود المحفوظ بيترجع يتحقق ويرسم النسبة لوحده — قبل كده كان بيتحط في الخانة بس والنتيجة تفضل فاضية */
  if (last) { $('#b2bCode').value = last; checkCode(last, true); }
})();
