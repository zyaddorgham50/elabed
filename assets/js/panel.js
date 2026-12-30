/* لوحة التحكم — بيانات محفوظة على الجهاز + تصدير/استيراد */
(function(){
  mount(null);
  const gate = $('#lock'), panel = $('#panel');
  const key = 'abed_pw';
  function unlock(){ gate.hidden=true; panel.hidden=false; render('home'); }
  if(sessionStorage.getItem('abed_panel')==='1') unlock();
  $('#pwGo').onclick=()=>{
    const code=(localStorage.getItem(key)||'5555');
    if($('#pw').value.trim()===code){sessionStorage.setItem('abed_panel','1');unlock();}
    else toast('الكود غلط');
  };
  $('#logout').onclick=()=>{sessionStorage.removeItem('abed_panel');location.reload();};
  $('#tabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;
    $$('#tabs button').forEach(x=>x.classList.remove('on'));b.classList.add('on');render(b.dataset.t);};

  const s = loadState();
  function save(patch){ saveState(patch); }

  function render(tab){
    const body = $('#tabBody');
    if(tab==='home'){
      const orders=(loadState().orders||[]);
      body.innerHTML=`<div class="stats">
        <div class="stat"><b>${products().length}</b><span>قطعة في الكتالوج</span></div>
        <div class="stat"><b>${orders.length}</b><span>طلب مسجّل على الجهاز</span></div>
        <div class="stat"><b>${products().length}</b><span>قطعة معروضة</span></div>
        <div class="stat"><b>${Object.keys(loadState().rates||{}).length?'معدّلة':'افتراضية'}</b><span>أسعار الحاسبة</span></div>
      </div>
      <div class="pbox" style="margin-top:1rem">
        <h3 style="font-size:1rem">إزاي التعديلات بتظهر للزوار؟</h3>
        <p class="hint" style="margin-top:.5rem">اللوحة شغالة على الفرونت اند، فالتعديلات بتتحفظ على الجهاز اللي بتشتغل عليه. عشان تبقى ظاهرة لكل الزوار: اعمل «تصدير» من تاب النسخ الاحتياطي وابعت الملف لمطور الموقع يثبّته. لو حبيت اللوحة تعدّل للكل من أي جهاز، ده محتاج قاعدة بيانات (باك اند).</p>
      </div>`;
      return;
    }
    if(tab==='products'){
      body.innerHTML=`<div class="pbox"><div class="rowline" style="border:0;padding-top:0"><b>القطع</b><span class="hint">تعديل السعر التقديري بيظهر فورًا على الكروت</span></div>
      <div id="plist"></div></div>`;
      $('#plist').innerHTML=products().map(p=>`<div class="rowline">
        <div style="display:flex;gap:.6rem;align-items:center"><img src="${img(p.imgs[0])}" style="width:44px;height:44px;object-fit:cover;border-radius:8px" loading="lazy">
        <div><b>${p.name}</b><br><span class="hint">${catName(p.cat)} — ${matName(p.material)}</span></div></div>
        <div style="display:flex;gap:.5rem;align-items:center">
          <input type="number" data-p="${p.id}" value="${p.priceFrom||Math.round(fromPrice(p))}" style="width:110px;border:1px solid var(--line);border-radius:10px;padding:.35rem .5rem" title="السعر التقديري">
          <a class="btn btn-sm btn-ghost" href="product.html?id=${p.id}" target="_blank">فتح</a>
        </div></div>`).join('');
      $('#plist').onchange=e=>{const i=e.target.closest('input[data-p]');if(!i)return;
        const pr=loadState().products||{};pr[i.dataset.p]=Object.assign({},pr[i.dataset.p],{priceFrom:+i.value});save({products:pr});toast('اتحفظ');};
      return;
    }
    if(tab==='rates'){
      const r=Object.assign({},RATES,loadState().rates||{});
      body.innerHTML=`<div class="pbox"><h3 style="font-size:1rem;margin-bottom:.8rem">سعر المتر للخامة (جنيه/م²)</h3>
      <div class="form f2">${Object.values(MATERIALS).map(m=>`<div class="field"><label>${m.name}</label>
        <input type="number" data-r="mat-${m.id}" value="${(loadState().rates||{}).mat?.[m.id] || m.rate}"></div>`).join('')}</div></div>
      <div class="pbox"><h3 style="font-size:1rem;margin-bottom:.8rem">شريط الحافة (جنيه/متر)</h3>
      <div class="form f2"><div class="field"><label>شريط ٢ سم</label><input type="number" data-r="e2" value="${r.edge2||EDGE.e2.rate}"></div>
      <div class="field"><label>شريط ٤ سم</label><input type="number" data-r="e4" value="${r.edge4||EDGE.e4.rate}"></div></div></div>
      <div class="pbox"><h3 style="font-size:1rem;margin-bottom:.8rem">مصنعية القطعة (جنيه)</h3>
      <div class="form f2">${Object.entries(r.labor).map(([k,v])=>`<div class="field"><label>${(TYPES.find(t=>t.id===k)||{name:k}).name}</label>
        <input type="number" data-r="labor-${k}" value="${v}"></div>`).join('')}</div></div>
      <div class="pbox"><h3 style="font-size:1rem;margin-bottom:.8rem">إضافات</h3>
      <div class="form f2">${Object.entries(r.extras).map(([k,v])=>`<div class="field"><label>${({drawer:'أدراج',mirror:'مرايا',led:'إضاءة LED',soft:'مفصلات'})[k]||k}</label>
        <input type="number" data-r="x-${k}" value="${v}"></div>`).join('')}
        <div class="field"><label>ملة السرير</label><input type="number" data-r="bedKit" value="${r.bedKit}"></div>
        <div class="field"><label>هامش الربح (×)</label><input type="number" step="0.05" data-r="margin" value="${r.margin}"></div></div></div>
      <button class="btn btn-primary" id="rSave">حفظ أسعار الحاسبة</button>`;
      $('#rSave').onclick=()=>{
        const rates=Object.assign({},loadState().rates||{});
        rates.mat=rates.mat||{};rates.labor=Object.assign({},RATES.labor,rates.labor||{});rates.extras=Object.assign({},RATES.extras,rates.extras||{});
        $$('[data-r]').forEach(i=>{const k=i.dataset.r,v=+i.value;
          if(k.startsWith('mat-'))rates.mat[k.slice(4)]=v;
          else if(k==='e2')rates.edge2=v; else if(k==='e4')rates.edge4=v;
          else if(k.startsWith('labor-'))rates.labor[k.slice(6)]=v;
          else if(k.startsWith('x-'))rates.extras[k.slice(2)]=v;
          else rates[k]=v;});
        save({rates});toast('اتحفظت أسعار الحاسبة');
      };
      return;
    }
    if(tab==='orders'){
      const orders=loadState().orders||[];
      body.innerHTML=`<div class="pbox"><div class="rowline" style="border:0;padding-top:0"><b>الطلبات المسجّلة</b><span class="hint">${orders.length} طلب</span></div>
      ${orders.length?orders.map((o,i)=>`<div class="rowline">
        <div><b>${o.code}</b> — ${o.name||'—'} <span class="hint">${o.phone||''}</span><br>
        <span class="hint">${o.service||''} ${o.piece?'· '+o.piece:''}</span></div>
        <div style="display:flex;gap:.4rem;flex-wrap:wrap">
          <select data-st="${i}" style="border:1px solid var(--line);border-radius:10px;padding:.3rem">${['تم الاستلام','التقطيع والكبس','الشريط','CNC والتجهيز','جاهز للاستلام'].map((s,j)=>`<option value="${j}" ${o.stage==j?'selected':''}>${s}</option>`).join('')}</select>
          <button class="btn btn-sm btn-ghost" data-link="${i}">رابط تتبع</button>
          <a class="btn btn-sm btn-wa" target="_blank" href="${wa('السلام عليكم '+ (o.name||'') +'، بخصوص طلب '+o.code)}">واتساب</a>
        </div></div>`).join(''):'<p class="hint">مفيش طلبات على الجهاز ده لحد الآن. الطلبات اللي بتتسجل من صفحة «طلب تسعير» بتظهر هنا.</p>'}
      </div>`;
      body.onchange=e=>{const sel=e.target.closest('select[data-st]');if(!sel)return;
        const arr=loadState().orders||[];arr[+sel.dataset.st].stage=+sel.value;save({orders:arr});toast('اتحدّثت الحالة');};
      body.onclick=e=>{const b=e.target.closest('button[data-link]');if(!b)return;
        const o=(loadState().orders||[])[+b.dataset.link];
        const url=location.origin+location.pathname.replace('panel.html','')+'track.html?code='+encodeURIComponent(o.code)+'&s='+(o.stage||0);
        navigator.clipboard.writeText(url).then(()=>toast('اتنسخ رابط التتبع'));};
      return;
    }
    if(tab==='ads'){
      const ads=loadState().ads||AD_SLOTS;
      body.innerHTML=`<div class="pbox"><h3 style="font-size:1rem">مساحات الإعلانات</h3>
      <p class="hint">الإعلانات بتظهر في صفحات المقالات والرئيسية بس — مش في الكتالوج والحاسبة وطلب التسعير (حسب متطلبات الموقع).</p>
      ${ads.map((a,i)=>`<div class="rowline"><div><b>${a.title}</b><br><span class="hint">${a.text}</span></div>
        <label style="display:flex;gap:.4rem;align-items:center"><input type="checkbox" data-ad="${i}" ${a.on?'checked':''}> مفعّل</label></div>`).join('')}
      </div>`;
      body.onchange=e=>{const c=e.target.closest('input[data-ad]');if(!c)return;
        const arr=(loadState().ads||AD_SLOTS).map((x,i)=>i===+c.dataset.ad?Object.assign({},x,{on:c.checked}):x);save({ads:arr});toast('اتحفظ');};
      return;
    }
    if(tab==='settings'){
      const st=Object.assign({},SITE,loadState().site||{});
      body.innerHTML=`<div class="pbox"><div class="form f2">
        <div class="field"><label>اسم المحل</label><input id="sBrand" value="${st.brand}"></div>
        <div class="field"><label>رقم الواتساب (بصيغة دولية بدون +)</label><input id="sWa" value="${st.wa}"></div>
        <div class="field"><label>رقم التليفون</label><input id="sPhone" value="${st.phone}"></div>
        <div class="field"><label>مواعيد العمل</label><input id="sHours" value="${st.hours}"></div>
        <div class="field" style="grid-column:1/-1"><label>العنوان</label><input id="sAddr" value="${st.address}"></div>
        <div class="field"><label>كود اللوحة الجديد</label><input id="sPw" placeholder="سيبها فاضية لو مش عايز تغيّرها"></div>
      </div>
      <button class="btn btn-primary" style="margin-top:1rem" id="sSave">حفظ الإعدادات</button></div>`;
      $('#sSave').onclick=()=>{
        save({site:{brand:$('#sBrand').value,wa:$('#sWa').value,phone:$('#sPhone').value,hours:$('#sHours').value,address:$('#sAddr').value}});
        if($('#sPw').value.trim()) localStorage.setItem(key,$('#sPw').value.trim());
        toast('اتحفظت الإعدادات');
      };
      return;
    }
    if(tab==='backup'){
      body.innerHTML=`<div class="pbox"><h3 style="font-size:1rem">نسخة احتياطية</h3>
      <p class="hint">بتنزّل ملف فيه كل التعديلات (منتجات، أسعار، طلبات، إعدادات). احتفظ بيه، وتقدر ترجّعه في أي وقت أو تبعته للمطور يثبّته للكل.</p>
      <div class="btn-row" style="margin-top:1rem"><button class="btn btn-primary" id="exp">تصدير نسخة</button>
      <label class="btn btn-ghost">استيراد نسخة<input type="file" id="imp" accept="application/json" hidden></label>
      <button class="btn btn-ghost" id="rst" style="color:var(--accent)">رجوع للبيانات الأصلية</button></div></div>`;
      $('#exp').onclick=()=>{
        const blob=new Blob([JSON.stringify(loadState(),null,2)],{type:'application/json'});
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='abed-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();
        toast('اتنزّلت النسخة');
      };
      $('#imp').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();
        r.onload=()=>{try{const j=JSON.parse(r.result);localStorage.setItem(STORE,JSON.stringify(j));toast('اترجعت النسخة');render('home');}catch(err){toast('الملف مش صحيح');}};r.readAsText(f);};
      $('#rst').onclick=()=>{if(confirm('هترجع كل البيانات الأصلية وتلغي التعديلات؟')){localStorage.removeItem(STORE);toast('رجع للبيانات الأصلية');render('home');}};
      return;
    }
  }
})();
