// طلبات الحجز من العملاء: تبويب في لوحة الإدارة + قبول/رفض + إشعار واتساب
(()=>{
const BOOK_URL=new URL('book.html',location.href).href;
const X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const D=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const G=(s,o)=>{try{return D(s).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',o)}catch(e){return s}};
const ago=t=>{const m=Math.round((Date.now()-new Date(t))/60000);if(m<1)return 'الحين';if(m<60)return `قبل ${m} دقيقة`;const h=Math.round(m/60);if(h<24)return `قبل ${h} ساعة`;const d=Math.round(h/24);return d===1?'أمس':`قبل ${d} أيام`};
const waNum=p=>{let d=String(p||'').replace(/\D/g,'');if(/^05\d{8}$/.test(d))d='966'+d.slice(1);return /^9665\d{8}$/.test(d)?d:''};
const ERR={BK_DECIDED:'هذا الطلب انرد عليه من قبل.',BK_NOT_FOUND:'الطلب غير موجود.'};
const msgOf=e=>{const m=String(e?.message||e||'');for(const k in ERR)if(m.includes(k))return ERR[k];if(/orders_order_no_uniq|duplicate key/i.test(m))return 'أمر الإيجار هذا مسجّل من قبل.';if(/fetch|network/i.test(m))return 'تعذر الاتصال. تأكد من الإنترنت وجرب مرة ثانية.';return 'صار خطأ: '+m};
let sayT;const say=(m,bad)=>{const t=document.getElementById('toast'),x=document.getElementById('toastTxt');if(!t||!x){alert(m);return}
  x.textContent=m;const u=document.getElementById('undoBtn');if(u)u.hidden=true;t.classList.toggle('bad',!!bad);t.hidden=false;clearTimeout(sayT);sayT=setTimeout(()=>t.hidden=true,bad?6000:4000)};
const sb=window.__rwSb||(window.__rwSb=window.supabase.createClient('https://kdtfjbesyremswrxpoub.supabase.co','sb_publishable_drhARhYHnYL1Fm0Fq22X5A_kn_vvvSY'));
const cnt=(n,one,two,few)=>n===2?two:n>2&&n<11?few:one;

const CSS=`
#v-bookings .bkTop{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:18px 0 12px}
#v-bookings .bkLink{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 10px 8px 14px;font-size:14px}
#v-bookings .bkLink code{direction:ltr;font-size:13px;color:var(--mut);word-break:break-all}
#v-bookings .bkF{display:flex;gap:6px;flex-wrap:wrap}
#v-bookings .bkF button{border:1px solid var(--line);background:var(--field);border-radius:999px;padding:6px 14px;cursor:pointer;font-size:14px;color:var(--ink)}
#v-bookings .bkF button[aria-pressed=true]{background:var(--gi);color:light-dark(#fff,#161412);border-color:transparent}
#v-bookings .bkF i{font-style:normal;opacity:.75;margin-inline-start:4px}
.bkList{display:flex;flex-direction:column;gap:12px;margin-bottom:30px}
.bkC{background:var(--field);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.bkC.new{border-color:var(--gold);box-shadow:0 0 0 3px #ba967233}
.bkH{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;padding:14px 16px;flex-wrap:wrap}
.bkH h3{margin:0;font-size:17px}
.bkM{color:var(--mut);font-size:13px;display:flex;gap:12px;flex-wrap:wrap;margin-top:2px}
.bkR{display:flex;flex-wrap:wrap;align-items:center;font-weight:700;margin-top:8px;font-size:15px}
.bkR i{font-style:normal;color:var(--gold);margin:0 8px}
.bkB{font-size:12px;font-weight:500;border-radius:999px;padding:2px 10px;white-space:nowrap}
.bkB.pending{background:light-dark(#f3e7d7,#3a2f24);color:light-dark(#7b5a37,#e3c7a6)}
.bkB.accepted{background:light-dark(#e7f1ea,#1f3328);color:light-dark(#1f5a3a,#9fd3b2)}
.bkB.rejected{background:light-dark(#f6e3de,#3a221d);color:var(--coral)}
.bkB.fresh{background:var(--gold);color:#fff;margin-inline-start:6px}
.bkT{width:100%;border-collapse:collapse;font-size:14px}
.bkT th{text-align:start;font-weight:500;color:var(--mut);font-size:12px;padding:6px 16px;background:var(--card);border-top:1px solid var(--line)}
.bkT td{padding:9px 16px;border-top:1px solid var(--line)}
.bkN{padding:10px 16px;border-top:1px solid var(--line);font-size:14px}
.bkA{display:flex;gap:8px;padding:12px 16px;border-top:1px solid var(--line);background:var(--card);flex-wrap:wrap;align-items:center}
.bkA .sp{flex:1}.bkA small{color:var(--mut)}
.bkA a.btn{display:inline-grid;place-items:center;text-decoration:none;color:inherit}
.bkEmpty{text-align:center;color:var(--mut);padding:40px 0}
.btn.bkRej{color:var(--coral)}
#bkOv .dlg p{margin:-8px 0 14px;color:var(--mut);font-size:14px}
@media(max-width:700px){.bkT th:nth-child(5),.bkT td:nth-child(5){display:none}.bkT th,.bkT td{padding-inline:10px}}`;

let reqs=[],filter='pending',started=false,ch=null,loaded=false;
const seen=new Set();

function init(){
  const nav=document.querySelector('nav.tabs'),trips=document.getElementById('v-trips');
  if(!nav||!trips||document.getElementById('bkTab'))return;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const tab=document.createElement('button');
  tab.className='tab';tab.id='bkTab';tab.setAttribute('role','tab');tab.dataset.view='bookings';tab.setAttribute('aria-selected','false');tab.hidden=true;
  tab.innerHTML='طلبات الحجز<span class="badge num" id="bkBadge" hidden></span>';
  nav.querySelector('[data-view="trips"]').after(tab);
  const sec=document.createElement('section');sec.id='v-bookings';sec.hidden=true;
  sec.innerHTML=`<div class="bkTop"><div class="bkF" id="bkF">
    <button data-f="pending" aria-pressed="true">بانتظار الرد<i class="num" id="bkN-pending"></i></button>
    <button data-f="accepted" aria-pressed="false">المقبولة<i class="num" id="bkN-accepted"></i></button>
    <button data-f="rejected" aria-pressed="false">المرفوضة<i class="num" id="bkN-rejected"></i></button></div>
    <div class="bkLink"><span>رابط صفحة الحجز للعملاء:</span><code>${X(BOOK_URL)}</code><button class="btn" type="button" id="bkCopy" style="min-height:36px">نسخ</button></div></div>
   <div class="bkList" id="bkList"><div class="bkEmpty">جاري التحميل…</div></div>`;
  trips.after(sec);
  const ov=document.createElement('div');ov.className='ov';ov.id='bkOv';ov.hidden=true;ov.innerHTML='<div class="dlg" id="bkDlg"></div>';
  document.body.appendChild(ov);
  ov.addEventListener('click',e=>{if(e.target===ov||e.target.closest('[data-close]'))ov.hidden=true});
  addEventListener('keydown',e=>{if(e.key==='Escape')ov.hidden=true});

  tab.addEventListener('click',open);
  // any other tab / figure hides this section (app.js handles its own views)
  document.addEventListener('click',e=>{const t=e.target.closest('.tab,.fig');if(t&&t!==tab)close()},true);
  addEventListener('hashchange',()=>{if(location.hash==='#bookings')open()});
  document.getElementById('bkF').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b){filter=b.dataset.f;draw()}});
  document.getElementById('bkCopy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(BOOK_URL);say('تم نسخ رابط صفحة الحجز')}catch(_){prompt('انسخ الرابط:',BOOK_URL)}});
  document.getElementById('bkList').addEventListener('click',onCard);
  setInterval(watch,1500);watch();
}
function isOn(){const a=document.getElementById('appMain');return !!a&&!a.hidden}
function watch(){
  const on=isOn();
  if(on&&!started){started=true;document.getElementById('bkTab').hidden=false;load();
    ch=sb.channel('bookings-live').on('postgres_changes',{event:'*',schema:'public',table:'booking_requests'},p=>{
      if(p.eventType==='INSERT'&&p.new)say(`وصل طلب حجز جديد من ${p.new.name}`);load()}).subscribe();
    if(location.hash==='#bookings')open();
  }else if(!on&&started){started=false;loaded=false;reqs=[];document.getElementById('bkTab').hidden=true;close();if(ch){sb.removeChannel(ch);ch=null}badge()}
}
function open(){
  if(!isOn())return;
  for(const b of document.querySelectorAll('nav.tabs .tab'))b.setAttribute('aria-selected',String(b.id==='bkTab'));
  for(const s of document.querySelectorAll('section[id^="v-"]'))s.hidden=s.id!=='v-bookings';
  if(location.hash!=='#bookings')history.replaceState(null,'','#bookings');
  draw();
}
function close(){const s=document.getElementById('v-bookings');if(s&&!s.hidden){s.hidden=true;document.getElementById('bkTab').setAttribute('aria-selected','false')}}
async function load(){
  const {data,error}=await sb.from('booking_requests').select('*').order('created_at',{ascending:false}).limit(500);
  if(error){say(msgOf(error),true);return}
  if(loaded)for(const r of data)if(r.status==='pending'&&!seen.has(r.id))r._fresh=true;
  for(const r of data){const old=reqs.find(x=>x.id===r.id);if(old&&old._fresh&&r.status==='pending')r._fresh=true;seen.add(r.id)}
  reqs=data;loaded=true;badge();draw();
}
function badge(){
  const n=reqs.filter(r=>r.status==='pending').length,b=document.getElementById('bkBadge');
  if(b){b.textContent=n;b.hidden=!n}
  document.title=(n?`(${n}) `:'')+document.title.replace(/^\(\d+\)\s*/,'');
}
function route(ls){return ls.length?[ls[0].from,...ls.map(l=>l.to)].map(c=>`<span>${X(c)}</span>`).join('<i>←</i>'):''}
function draw(){
  const list=document.getElementById('bkList');if(!list||document.getElementById('v-bookings').hidden)return;
  for(const f of ['pending','accepted','rejected']){const n=reqs.filter(r=>r.status===f).length;document.getElementById('bkN-'+f).textContent=n?`(${n})`:''}
  for(const b of document.querySelectorAll('#bkF [data-f]'))b.setAttribute('aria-pressed',String(b.dataset.f===filter));
  const rs=reqs.filter(r=>r.status===filter);
  if(!loaded){list.innerHTML='<div class="bkEmpty">جاري التحميل…</div>';return}
  list.innerHTML=rs.length?rs.map(card).join(''):`<div class="bkEmpty">${filter==='pending'?'ما فيه طلبات بانتظار الرد. شارك رابط صفحة الحجز مع عملائك.':'ما فيه طلبات هنا.'}</div>`;
}
function card(r){
  const ls=r.legs||[],lb={pending:'بانتظار الرد',accepted:'مقبول',rejected:'مرفوض'}[r.status];
  const acts=r.status==='pending'
    ?`<button class="btn pri" data-acc>قبول وإضافة للتقويم</button><button class="btn bkRej" data-rej>رفض</button><span class="sp"></span>${waNum(r.phone)?`<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${waNum(r.phone)}">تواصل واتساب</a>`:''}`
    :`<small>${r.status==='accepted'?`أمر الإيجار <b class="num">${X(r.order_no||'—')}</b> · انضاف للتقويم`:`السبب: ${X(r.reason||'—')}`}</small><span class="sp"></span>${waNum(r.phone)?`<a class="btn" target="_blank" rel="noopener" href="${waLink(r)}">إرسال إشعار واتساب</a>`:''}`;
  return `<article class="bkC${r._fresh&&r.status==='pending'?' new':''}" data-id="${r.id}">
  <div class="bkH"><div><h3>${X(r.name)}${r._fresh&&r.status==='pending'?'<span class="bkB fresh">جديد</span>':''}</h3>
   <div class="bkM"><span>رقم الطلب <b class="num">${X(r.ref)}</b></span><span class="num">${X(r.phone)}</span>${r.pax?`<span>${r.pax} راكب تقريبًا</span>`:''}<span>${ago(r.created_at)}</span></div>
   <div class="bkR">${route(ls)}</div></div><span class="bkB ${r.status}">${lb}</span></div>
  <table class="bkT"><thead><tr><th>#</th><th>النوع</th><th>المسار</th><th>التاريخ</th><th>الوقت</th><th>الباصات</th></tr></thead><tbody>
  ${ls.map((l,i)=>`<tr><td class="num">${i+1}</td><td>${X(l.type)||'—'}</td><td>${X(l.from)} <span style="color:var(--gold)">←</span> ${X(l.to)}</td><td>${G(l.date,{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</td><td class="num">${X(l.time)||'—'}</td><td class="num">${X(l.buses)||'—'}</td></tr>`).join('')}
  </tbody></table>
  ${r.notes?`<div class="bkN"><b style="color:var(--gold);font-weight:500">ملاحظات العميل:</b> ${X(r.notes)}</div>`:''}
  <div class="bkA">${acts}</div></article>`;
}
function waLink(r){
  const track=BOOK_URL+'?t='+r.token;
  const t=r.status==='accepted'
    ?`مرحبًا ${r.name}،\nتم قبول طلب الحجز رقم ${r.ref} لدى شركة رواحل المشاعر${r.order_no?`، ورقم أمر الإيجار ${r.order_no}`:''}.\nتقدر تتابع تفاصيل رحلتك من الرابط:\n${track}`
    :`مرحبًا ${r.name}،\nنعتذر عن قبول طلب الحجز رقم ${r.ref} لدى شركة رواحل المشاعر.${r.reason?`\nالسبب: ${r.reason}`:''}\nتقدر ترسل طلب جديد من الرابط:\n${BOOK_URL}`;
  return `https://wa.me/${waNum(r.phone)}?text=${encodeURIComponent(t)}`;
}
function dlg(html){document.getElementById('bkDlg').innerHTML=html;document.getElementById('bkOv').hidden=false;const f=document.querySelector('#bkDlg input,#bkDlg textarea');if(f)f.focus()}
function notifyDlg(r,title){
  const w=waNum(r.phone);
  dlg(`<h2>${X(title)}</h2><p>${w?'أرسل للعميل رسالة واتساب جاهزة فيها النتيجة ورابط متابعة الطلب.':'رقم العميل غير صالح للواتساب، بس يقدر يشوف النتيجة من صفحة متابعة طلبه.'}</p>
  <div class="dfoot">${w?`<a class="btn pri" target="_blank" rel="noopener" href="${waLink(r)}" data-close style="display:inline-grid;place-items:center;text-decoration:none">إرسال إشعار واتساب</a>`:''}<button class="btn" type="button" data-close>إغلاق</button></div>`);
}
function onCard(e){
  const c=e.target.closest('.bkC');if(!c)return;const r=reqs.find(x=>x.id===c.dataset.id);if(!r)return;
  if(e.target.closest('[data-acc]'))acceptDlg(r);else if(e.target.closest('[data-rej]'))rejectDlg(r);
}
function acceptDlg(r){
  const n=(r.legs||[]).length;
  dlg(`<h2>قبول طلب ${X(r.name)}</h2><p>بينشأ أمر إيجار فيه ${n===2?'مرحلتان':`${n} ${cnt(n,'مرحلة','مرحلتان','مراحل')}`} بحالة «مؤكدة»، وينزل في التقويم وجدول الرحلات على طول.</p>
  <div class="fg"><label>رقم أمر الإيجار *<input id="bkNo" autocomplete="off" style="direction:ltr;text-align:right"></label>
  <label>حالة الدفع<select id="bkPay"><option>غير مدفوع</option><option>دفعة جزئية</option><option>مدفوع</option></select></label></div>
  <div class="err" id="bkErr"></div>
  <div class="dfoot"><button class="btn pri" type="button" id="bkOk">تأكيد القبول</button><button class="btn" type="button" data-close>إلغاء</button></div>`);
  document.getElementById('bkOk').onclick=async()=>{
    const no=document.getElementById('bkNo').value.trim(),err=document.getElementById('bkErr');
    if(!no){err.textContent='اكتب رقم أمر الإيجار.';document.getElementById('bkNo').focus();return}
    const b=document.getElementById('bkOk');b.disabled=true;
    const {error}=await sb.rpc('accept_booking',{p_id:r.id,p_order_no:no,p_pay:document.getElementById('bkPay').value});
    b.disabled=false;
    if(error){err.textContent=msgOf(error);return}
    r.status='accepted';r.order_no=no;r._fresh=false;badge();draw();
    say(`تم القبول، وانضافت ${n===2?'مرحلتان':`${n} ${cnt(n,'مرحلة','مرحلتان','مراحل')}`} للتقويم`);
    notifyDlg(r,'تم قبول الطلب');load();
  };
}
function rejectDlg(r){
  dlg(`<h2>رفض طلب ${X(r.name)}</h2><p>اكتب سبب مختصر، يظهر للعميل في صفحة متابعة طلبه وفي رسالة الواتساب.</p>
  <div class="fg"><label class="full">السبب<textarea id="bkWhy" maxlength="500">نعتذر، ما فيه باصات متاحة في هذي التواريخ.</textarea></label></div>
  <div class="err" id="bkErr"></div>
  <div class="dfoot"><button class="btn pri" type="button" id="bkOk" style="background:var(--coral);border-color:var(--coral)">تأكيد الرفض</button><button class="btn" type="button" data-close>إلغاء</button></div>`);
  document.getElementById('bkOk').onclick=async()=>{
    const why=document.getElementById('bkWhy').value.trim(),b=document.getElementById('bkOk');b.disabled=true;
    const {error}=await sb.rpc('reject_booking',{p_id:r.id,p_reason:why});
    b.disabled=false;
    if(error){document.getElementById('bkErr').textContent=msgOf(error);return}
    r.status='rejected';r.reason=why;r._fresh=false;badge();draw();
    notifyDlg(r,'تم رفض الطلب');load();
  };
}
if(document.readyState==='complete')init();else addEventListener('load',init);
})();
