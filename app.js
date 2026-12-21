{
const SB_URL='https://kdtfjbesyremswrxpoub.supabase.co';
const SB_KEY='sb_publishable_drhARhYHnYL1Fm0Fq22X5A_kn_vvvSY';
const TYPES=['قدوم','انتقال','مغادرة'];
const STATUS=['جديدة','مؤكدة','قيد التنفيذ','منتهية','ملغاة'];
const PAY=['غير مدفوع','دفعة جزئية','مدفوع'];
const DONE=['منتهية','ملغاة'];
const $=id=>document.getElementById(id);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2=n=>String(n).padStart(2,'0');
const ds=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const today=()=>ds(new Date());
const addDays=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return ds(d)};
const loc='ar-SA-u-ca-gregory-nu-latn';
const fmt=(s,o)=>{try{return pd(s).toLocaleDateString(loc,o)}catch(e){return s}};
const hij=(s,o)=>{try{return pd(s).toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn',o)}catch(e){return ''}};
const isUuid=s=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s||''));
const normNo=s=>String(s||'').trim().toLowerCase();

const sb=window.supabase.createClient(SB_URL,SB_KEY);
let me=null,orders=[],users=[],view='trips',when='all',calY,calM,selDay=null,lastDel=null,tT,chan=null,pollT=null,reloadT=null,mergeInto=null;

/* ---------- data mapping ---------- */
const legFromDb=l=>({id:l.id,seq:l.seq,type:l.type||'',from:l.from_city||'',to:l.to_city||'',date:l.date,time:l.time?String(l.time).slice(0,5):'',buses:l.buses??'',status:l.status,notes:l.notes||''});
const orderFromDb=o=>({id:o.id,name:o.name,phone:o.phone||'',order:o.order_no||'',pay:o.pay,notes:o.notes||'',created:o.created_at,legs:(o.legs||[]).map(legFromDb).sort((a,b)=>a.seq-b.seq||a.date.localeCompare(b.date))});
const orderToRpc=o=>({id:o.id||'',name:o.name,phone:o.phone||'',order_no:o.order||'',pay:PAY.includes(o.pay)?o.pay:'غير مدفوع',notes:o.notes||'',
  legs:o.legs.map(l=>({id:isUuid(l.id)?l.id:'',type:TYPES.includes(l.type)?l.type:'',from_city:l.from||'',to_city:l.to||'',date:l.date,time:l.time||'',buses:l.buses===''||l.buses==null||isNaN(+l.buses)?'':String(Math.max(0,Math.round(+l.buses))),status:STATUS.includes(l.status)?l.status:'جديدة',notes:l.notes||''}))});
const arErr=e=>{const m=String(e?.message||e||'');
  if(/Invalid login/i.test(m))return 'الإيميل أو كلمة المرور غير صحيحة.';
  if(/already registered|already exists/i.test(m))return 'هذا الإيميل مسجّل من قبل. جرّب تسجيل الدخول.';
  if(/orders_order_no_uniq|duplicate key/i.test(m))return 'أمر الإيجار هذا مسجّل من قبل.';
  if(/rate limit|too many/i.test(m))return 'محاولات كثيرة. انتظر شوي وجرّب مرة ثانية.';
  if(/Password should|password.*(short|least)/i.test(m))return 'كلمة المرور قصيرة. استخدم 8 أحرف على الأقل.';
  if(/valid email|invalid.*email/i.test(m))return 'اكتب إيميل صحيح.';
  if(/Failed to fetch|NetworkError|network/i.test(m))return 'ما في اتصال بالإنترنت أو الخادم ما يرد.';
  if(/row-level security|permission|not allowed/i.test(m))return 'ما عندك صلاحية لهذا الإجراء.';
  return 'صار خطأ: '+m;};

/* ---------- screens ---------- */
function screen(s){
  $('loadingView').hidden=s!=='loading';
  $('authView').hidden=s!=='auth';
  $('pendingView').hidden=s!=='pending';
  const app=s==='app';
  $('appMain').hidden=!app;$('appHead').hidden=!app;$('side').hidden=!app;$('hpad').hidden=app;
}
async function onSession(session){
  clearInterval(pollT);
  if(!session){me=null;orders=[];if(chan){sb.removeChannel(chan);chan=null}screen('auth');return}
  const {data,error}=await sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
  if(error||!data){me=null;showPending('pending');return}
  me=data;
  if(me.status!=='approved'){showPending(me.status);return}
  $('uName').textContent=me.full_name||me.email;
  $('usersTab').hidden=me.role!=='admin';
  screen('app');
  await loadOrders();
  if(!chan){const re=()=>{clearTimeout(reloadT);reloadT=setTimeout(loadOrders,400)};
    chan=sb.channel('orders-live').on('postgres_changes',{event:'*',schema:'public',table:'orders'},re).on('postgres_changes',{event:'*',schema:'public',table:'legs'},re).subscribe()}
  if(me.role==='admin')loadUsers();
  checkMigration();
}
function showPending(st){
  screen('pending');
  const rej=st==='rejected';
  $('pTitle').textContent=rej?'تم رفض طلب الحساب':'طلبك بانتظار موافقة الأدمن';
  $('pText').textContent=rej?'تواصل مع الأدمن إذا تعتقد أن هذا خطأ.':'سجّلنا حسابك، وأول ما يوافق الأدمن تقدر تدخل. الصفحة تتحدث لحالها.';
  $('waitRing').hidden=rej;$('recheckBtn').hidden=rej;
  if(!rej)pollT=setInterval(recheck,20000);
}
async function recheck(){const {data:{session}}=await sb.auth.getSession();onSession(session)}

/* ---------- auth forms ---------- */
function authTab(login){$('tLogin').setAttribute('aria-selected',String(login));$('tSignup').setAttribute('aria-selected',String(!login));$('loginForm').hidden=!login;$('signupForm').hidden=login}
$('tLogin').addEventListener('click',()=>authTab(true));
$('tSignup').addEventListener('click',()=>authTab(false));
const busy=(form,on)=>{const b=form.querySelector('button[type=submit]');b.disabled=on};
$('loginForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,m=$('liMsg');m.className='amsg';
  const email=$('liEmail').value.trim(),password=$('liPass').value;
  if(!email||!password){m.className='amsg bad';m.textContent='اكتب الإيميل وكلمة المرور.';return}
  busy(f,true);m.textContent='جاري الدخول…';
  const {data,error}=await sb.auth.signInWithPassword({email,password});
  busy(f,false);
  if(error){m.className='amsg bad';m.textContent=arErr(error);return}
  m.textContent='';$('liPass').value='';onSession(data.session);
});
$('signupForm').addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,m=$('suMsg');m.className='amsg';
  const full_name=$('suName').value.trim(),email=$('suEmail').value.trim(),password=$('suPass').value;
  if(!full_name){m.className='amsg bad';m.textContent='اكتب اسمك.';return}
  if(!email){m.className='amsg bad';m.textContent='اكتب الإيميل.';return}
  if(password.length<8){m.className='amsg bad';m.textContent='كلمة المرور لازم تكون 8 أحرف على الأقل.';return}
  busy(f,true);m.textContent='جاري إرسال الطلب…';
  const r=await sb.auth.signUp({email,password,options:{data:{full_name}}});
  if(r.error){busy(f,false);m.className='amsg bad';m.textContent=arErr(r.error);return}
  let session=r.data.session;
  if(!session){const s=await sb.auth.signInWithPassword({email,password});session=s.data?.session;if(s.error){busy(f,false);m.className='amsg ok';m.textContent='وصل طلبك. سجّل دخول بعد موافقة الأدمن.';return}}
  busy(f,false);$('suPass').value='';m.textContent='';onSession(session);
});
const logout=async()=>{await sb.auth.signOut();onSession(null)};
$('logoutBtn').addEventListener('click',logout);$('logout2').addEventListener('click',logout);
$('recheckBtn').addEventListener('click',recheck);

/* ---------- orders & legs ---------- */
async function loadOrders(){
  const {data,error}=await sb.from('orders').select('*,legs(*)').order('created_at',{ascending:false}).limit(3000);
  if(error){toast(arErr(error),false,true);return}
  orders=data.map(orderFromDb);render();
}
const allLegs=()=>orders.flatMap(o=>o.legs.map(l=>({...l,o})));
const late=l=>l.date<today()&&!DONE.includes(l.status);
const unpaid=o=>o.pay!=='مدفوع'&&o.legs.some(l=>l.status!=='ملغاة');
const legWhen=(l,w)=>{const d=today();
  if(w==='today')return l.date===d;
  if(w==='week')return l.date>=d&&l.date<=addDays(d,6);
  if(w==='upcoming')return l.date>=d;
  if(w==='late')return late(l);
  if(w==='past')return l.date<d;
  return true};
const orderKey=o=>{const d=today(),up=o.legs.filter(l=>l.date>=d).map(l=>l.date).sort()[0];
  if(up)return [0,up];const last=o.legs.map(l=>l.date).sort().pop()||'';return [1,last]};
const sortOrders=a=>a.slice().sort((x,y)=>{const kx=orderKey(x),ky=orderKey(y);if(kx[0]!==ky[0])return kx[0]-ky[0];return kx[0]===0?kx[1].localeCompare(ky[1]):ky[1].localeCompare(kx[1])});

const opts=(a,sel)=>a.map(v=>`<option${v===sel?' selected':''}>${E(v)}</option>`).join('');
$('fType').innerHTML+=opts(TYPES);$('fStatus').innerHTML+=opts(STATUS);
$('f-pay').innerHTML=opts(PAY);
const wa=p=>{let d=String(p||'').replace(/\D/g,'');if(/^05\d{8}$/.test(d))d='966'+d.slice(1);else if(/^5\d{8}$/.test(d))d='966'+d;return /^9665\d{8}$/.test(d)?d:''};

function legLi(l,i,match){
  const d=today(),cls=['leg',l.date===d?'isToday':'',match===false?'dim':''].join(' ');
  return `<li class="${cls}" data-leg="${E(l.id)}">
  <span class="n num">${i+1}</span>
  <span>${l.type?`<span class="chip t-${E(l.type)}">${E(l.type)}</span>`:''}</span>
  <span class="route">${E(l.from||'—')}<i>←</i>${E(l.to||'—')}</span>
  <span class="when"><span class="d1">${E(fmt(l.date,{weekday:'short',day:'numeric',month:'short'}))}</span>${l.time?` <span class="num d2">${E(l.time)}</span>`:''}<br><span class="d2">${E(hij(l.date,{day:'numeric',month:'long'}))}</span>${late(l)?' <span class="lt">· تحتاج متابعة</span>':''}</span>
  <span class="bus">${l.buses!==''?`<b class="num">${E(l.buses)}</b> باص`:'—'}</span>
  <select data-ls aria-label="حالة المرحلة">${opts(STATUS,l.status)}</select></li>`;
}
function card(o,legMatch){
  const w=wa(o.phone),isLate=o.legs.some(late);
  return `<article class="ord${isLate?' late':''}" data-oid="${E(o.id)}">
  <div class="oh"><div class="who"><span class="nm">${E(o.name)}</span><span class="d2"><span class="num" style="direction:ltr;unicode-bidi:isolate">${E(o.phone)}</span>${w?`<a class="wa" href="https://wa.me/${w}" target="_blank" rel="noopener">واتساب</a>`:''}</span></div>
  <div class="ono">أمر الإيجار <b class="num" style="direction:ltr;unicode-bidi:isolate">${E(o.order||'—')}</b></div>
  <div class="oside"><select data-pay aria-label="حالة الدفع">${opts(PAY,o.pay)}</select><button class="ic" data-a="edit">تعديل</button><button class="ic" data-a="del">حذف</button></div></div>
  <ol class="legs">${o.legs.map((l,i)=>legLi(l,i,legMatch?legMatch(l):undefined)).join('')}</ol>
  ${o.notes?`<div class="onote">${E(o.notes)}</div>`:''}</article>`;
}
function cards(list,legMatch){
  if(!list.length)return '<div class="empty">ما في أوامر إيجار هنا. اضغط «+ أمر إيجار جديد» لإضافة واحد.</div>';
  return `<div class="ords">${list.map(o=>card(o,legMatch)).join('')}</div>`;
}
function filtered(){
  const q=$('q').value.trim().toLowerCase(),ft=$('fType').value,fs=$('fStatus').value;
  const lm=l=>(when==='all'||when==='unpaid'||legWhen(l,when))&&(!ft||l.type===ft)&&(!fs||l.status===fs);
  const list=orders.filter(o=>(when!=='unpaid'||unpaid(o))&&o.legs.some(lm)&&(!q||[o.name,o.phone,o.order,o.notes,...o.legs.flatMap(l=>[l.from,l.to,l.notes])].join(' ').toLowerCase().includes(q)));
  const active=(when!=='all'&&when!=='unpaid')||ft||fs;
  return {list:sortOrders(list),lm:active?lm:null};
}
function render(){
  const d=today(),L=allLegs().filter(l=>l.status!=='ملغاة');
  $('sToday').textContent=L.filter(l=>l.date===d).length;
  $('sWeek').textContent=L.filter(l=>legWhen(l,'week')).length;
  $('sUnpaid').textContent=orders.filter(unpaid).length;
  $('sLate').textContent=allLegs().filter(late).length;
  $('fWhen').value=when;
  const {list,lm}=filtered();
  $('count').textContent=`${list.length} من ${orders.length} أمر إيجار`;
  $('tableBox').innerHTML=cards(list,lm);
  if(view==='calendar')renderCal();
  $('storeInfo').innerHTML=`<b class="num" style="font-size:28px">${orders.length}</b> أمر إيجار، و<b class="num">${allLegs().length}</b> مرحلة في قاعدة البيانات`;
}
function renderCal(){
  const first=new Date(calY,calM,1),start=first.getDay(),n=new Date(calY,calM+1,0).getDate(),d=today();
  $('mTitle').innerHTML=`${E(first.toLocaleDateString(loc,{month:'long',year:'numeric'}))}<small>${E(hij(ds(first),{month:'long'}))} – ${E(hij(ds(new Date(calY,calM,n)),{month:'long',year:'numeric'}))}</small>`;
  const by={};for(const l of allLegs())(by[l.date]||(by[l.date]=[])).push(l);
  let h=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].map(w=>`<div class="wd">${w}</div>`).join('');
  for(let i=0;i<start;i++)h+='<div class="day out"></div>';
  for(let k=1;k<=n;k++){
    const s=ds(new Date(calY,calM,k)),L=(by[s]||[]).sort((a,b)=>String(a.time).localeCompare(String(b.time)));
    h+=`<button class="day${s===d?' now':''}${s===selDay?' sel':''}" data-d="${s}" aria-label="${E(fmt(s,{day:'numeric',month:'long'}))}، ${L.length} مرحلة"><span class="dn"><b class="num">${k}</b><i>${E(hij(s,{day:'numeric'}))}</i></span>${L.slice(0,3).map(l=>`<span class="dc t-${E(l.type)}">${E(l.o.name)}</span>`).join('')}${L.length>3?`<span class="more">+${L.length-3}</span>`:''}</button>`;
  }
  const tail=(7-(start+n)%7)%7;for(let i=0;i<tail;i++)h+='<div class="day out"></div>';
  $('cal').innerHTML=h;
  if(selDay){const list=sortOrders(orders.filter(o=>o.legs.some(l=>l.date===selDay)));
    $('dayList').innerHTML=`<div class="calhead" style="margin-top:0"><h3>${E(fmt(selDay,{weekday:'long',day:'numeric',month:'long'}))} <span class="d2">${E(hij(selDay,{day:'numeric',month:'long',year:'numeric'}))}</span></h3><button class="btn pri" id="addOnDay">+ أمر إيجار في هذا اليوم</button></div>${cards(list,l=>l.date===selDay)}`;
  }else $('dayList').innerHTML='<p class="d2">اضغط على أي يوم لعرض مراحله.</p>';
}

/* ---------- users (admin) ---------- */
async function loadUsers(){
  if(me?.role!=='admin')return;
  const {data,error}=await sb.from('profiles').select('*').order('created_at',{ascending:false});
  if(error){$('usersBox').innerHTML=`<div class="empty">${E(arErr(error))}</div>`;return}
  users=data;
  const pend=users.filter(u=>u.status==='pending').length;
  $('pendBadge').hidden=!pend;$('pendBadge').textContent=pend;
  const stTxt={pending:'بانتظار الموافقة',approved:'مقبول',rejected:'مرفوض'};
  const rank={pending:0,approved:1,rejected:2};
  const L=users.slice().sort((a,b)=>rank[a.status]-rank[b.status]);
  $('usersBox').innerHTML=!L.length?'<div class="empty">لا يوجد مستخدمين.</div>':`<div class="scroll"><table class="stack"><thead><tr><th>الاسم</th><th>الإيميل</th><th>تاريخ الطلب</th><th>الحالة</th><th>الصلاحية</th><th></th></tr></thead><tbody>${L.map(u=>{
    const self=u.id===me.id;
    const btns=self?'<span class="d2">حسابك</span>':[
      u.status!=='approved'?`<button class="ic ok" data-u="approve">قبول</button>`:'',
      u.status!=='rejected'?`<button class="ic" data-u="reject">${u.status==='approved'?'إيقاف':'رفض'}</button>`:'',
      u.status==='approved'?(u.role==='admin'?`<button class="ic" data-u="user">إلغاء الأدمن</button>`:`<button class="ic" data-u="admin">جعله أدمن</button>`):''
    ].join('');
    return `<tr data-uid="${E(u.id)}"><td class="nm">${E(u.full_name||'—')}</td><td><span style="direction:ltr;unicode-bidi:isolate">${E(u.email)}</span></td><td class="num">${E(fmt(String(u.created_at).slice(0,10),{day:'numeric',month:'short',year:'numeric'}))}</td><td><span class="chip st-${E(u.status)}">${E(stTxt[u.status]||u.status)}</span></td><td>${u.role==='admin'?'أدمن':'مستخدم'}</td><td class="acts-td"><div class="acts">${btns}</div></td></tr>`}).join('')}</tbody></table></div>`;
}
$('reloadUsers').addEventListener('click',loadUsers);

/* ---------- navigation ---------- */
const VIEWS=['trips','calendar','backup','users'];
function show(v){
  if(v==='users'&&me?.role!=='admin')v='trips';
  view=v;
  for(const b of document.querySelectorAll('.tab'))b.setAttribute('aria-selected',String(b.dataset.view===v));
  for(const s of VIEWS)$('v-'+s).hidden=s!==v;
  if(location.hash!=='#'+v)history.replaceState(null,'','#'+v);
  if(v==='users')loadUsers();
  render();
}
for(const b of document.querySelectorAll('.tab'))b.addEventListener('click',()=>show(b.dataset.view));
for(const b of document.querySelectorAll('.fig'))b.addEventListener('click',()=>{when=b.dataset.when;show('trips')});
addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(VIEWS.includes(v)&&v!==view)show(v)});
for(const id of ['q','fType','fStatus'])$(id).addEventListener('input',render);
$('fWhen').addEventListener('change',e=>{when=e.target.value;render()});

/* ---------- order form with legs ---------- */
let fLegs=[];
function legBox(l,i){
  return `<div class="lg" data-i="${i}">
  <div class="lhd"><span>المرحلة ${i+1}</span>${fLegs.length>1?`<button type="button" class="rm" data-rm="${i}">حذف المرحلة</button>`:''}</div>
  <label>النوع<select data-k="type">${opts(TYPES,l.type)}</select></label>
  <label>من<input data-k="from" list="cities" value="${E(l.from)}" autocomplete="off"></label>
  <label>إلى<input data-k="to" list="cities" value="${E(l.to)}" autocomplete="off"></label>
  <label>عدد الباصات<input data-k="buses" type="number" min="0" inputmode="numeric" value="${E(l.buses)}"></label>
  <label>التاريخ *<input data-k="date" type="date" value="${E(l.date)}"></label>
  <label>الوقت<input data-k="time" type="time" value="${E(l.time)}"></label>
  <label class="w2">حالة المرحلة<select data-k="status">${opts(STATUS,l.status)}</select></label></div>`;
}
function drawLegs(){$('lgs').innerHTML=fLegs.map(legBox).join('')}
function readLegs(){for(const box of $('lgs').querySelectorAll('.lg')){const l=fLegs[+box.dataset.i];for(const el of box.querySelectorAll('[data-k]'))l[el.dataset.k]=el.value}}
function nextLeg(){
  const prev=fLegs[fLegs.length-1],first=fLegs[0];
  if(!prev)return {id:'',type:'قدوم',from:'',to:'',date:today(),time:'',buses:'',status:'جديدة'};
  const type=prev.type==='قدوم'?'انتقال':'مغادرة';
  const home=first?first.from||'':'',back=type==='مغادرة'&&home&&home!==prev.to?home:'';
  return {id:'',type,from:prev.to||'',to:back,date:prev.date||today(),time:'',buses:prev.buses,status:'جديدة'};
}
$('addLeg').addEventListener('click',()=>{readLegs();fLegs.push(nextLeg());drawLegs();$('lgs').lastElementChild?.querySelector('[data-k=from]')?.focus()});
$('lgs').addEventListener('click',e=>{const b=e.target.closest('[data-rm]');if(!b)return;readLegs();fLegs.splice(+b.dataset.rm,1);drawLegs()});
function openForm(o,date){
  o=o||{};mergeInto=null;$('mergeBtn').hidden=true;
  $('fTitle').textContent=o.id?'تعديل أمر الإيجار':'أمر إيجار جديد';
  $('f-id').value=o.id||'';$('f-name').value=o.name||'';$('f-phone').value=o.phone||'';$('f-order').value=o.order||'';
  $('f-pay').value=o.pay||'غير مدفوع';$('f-notes').value=o.notes||'';$('fErr').textContent='';
  fLegs=o.legs&&o.legs.length?o.legs.map(l=>({...l})):[];
  if(!fLegs.length){fLegs.push(nextLeg());if(date)fLegs[0].date=date}
  drawLegs();$('ov').hidden=false;$('f-name').focus();
}
const closeForm=()=>{$('ov').hidden=true;mergeInto=null};
$('addBtn').addEventListener('click',()=>openForm());
$('cancelBtn').addEventListener('click',closeForm);
$('ov').addEventListener('click',e=>{if(e.target===$('ov'))closeForm()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ov').hidden)closeForm()});
function formValue(){
  readLegs();
  return {id:$('f-id').value,name:$('f-name').value.trim(),phone:$('f-phone').value.trim(),order:$('f-order').value.trim(),pay:$('f-pay').value,notes:$('f-notes').value.trim(),legs:fLegs.map(l=>({...l}))};
}
$('form').addEventListener('submit',async e=>{
  e.preventDefault();
  const v=formValue();$('mergeBtn').hidden=true;
  if(!v.name){$('fErr').textContent='اكتب اسم العميل.';$('f-name').focus();return}
  if(!v.legs.length){$('fErr').textContent='أضف مرحلة وحدة على الأقل.';return}
  const bad=v.legs.findIndex(l=>!l.date);if(bad>=0){$('fErr').textContent=`اختر تاريخ المرحلة ${bad+1}.`;return}
  const dup=v.order&&orders.find(o=>o.id!==v.id&&normNo(o.order)===normNo(v.order));
  if(dup){$('fErr').textContent=`أمر الإيجار ${v.order} مسجّل من قبل باسم «${dup.name}». تقدر تضيف هذي المراحل له.`;mergeInto={target:dup,legs:v.legs};$('mergeBtn').hidden=false;return}
  $('saveBtn').disabled=true;$('fErr').textContent='';
  const {error}=await sb.rpc('save_order',{p:orderToRpc(v)});
  $('saveBtn').disabled=false;
  if(error){$('fErr').textContent=arErr(error);return}
  closeForm();toast(v.id?'تم حفظ التعديل':'تمت إضافة أمر الإيجار');loadOrders();
});
$('mergeBtn').addEventListener('click',()=>{
  if(!mergeInto)return;const {target,legs}=mergeInto;
  openForm(target);
  fLegs=[...target.legs.map(l=>({...l})),...legs.map(l=>({...l,id:''}))].sort((a,b)=>a.date.localeCompare(b.date));
  drawLegs();$('fErr').textContent='راجع المراحل واضغط حفظ.';
});

/* ---------- card & user actions ---------- */
document.addEventListener('change',async e=>{
  const ls=e.target.closest('select[data-ls]'),ps=e.target.closest('select[data-pay]');
  if(ls){const lid=ls.closest('[data-leg]').dataset.leg,l=orders.flatMap(o=>o.legs).find(x=>x.id===lid);if(!l)return;
    const old=l.status;l.status=ls.value;render();
    const {error}=await sb.from('legs').update({status:ls.value}).eq('id',lid);
    if(error){l.status=old;render();toast(arErr(error),false,true)}}
  if(ps){const oid=ps.closest('[data-oid]').dataset.oid,o=orders.find(x=>x.id===oid);if(!o)return;
    const old=o.pay;o.pay=ps.value;render();
    const {error}=await sb.from('orders').update({pay:ps.value}).eq('id',oid);
    if(error){o.pay=old;render();toast(arErr(error),false,true)}}
});
document.addEventListener('click',async e=>{
  if(e.target.id==='addOnDay'){openForm(null,selDay);return}
  const day=e.target.closest('.day[data-d]');if(day){selDay=day.dataset.d;renderCal();return}
  const ub=e.target.closest('[data-u]');
  if(ub){
    const uid=ub.closest('tr').dataset.uid,a=ub.dataset.u;ub.disabled=true;
    const r=a==='approve'||a==='reject'?await sb.rpc('admin_set_status',{target:uid,new_status:a==='approve'?'approved':'rejected'}):await sb.rpc('admin_set_role',{target:uid,new_role:a});
    if(r.error){ub.disabled=false;toast(arErr(r.error),false,true);return}
    toast({approve:'تم قبول المستخدم',reject:'تم إيقاف المستخدم',admin:'صار أدمن',user:'تم إلغاء صلاحية الأدمن'}[a]);loadUsers();return;
  }
  const b=e.target.closest('[data-a]');if(!b)return;
  const oid=b.closest('[data-oid]').dataset.oid,o=orders.find(x=>x.id===oid);if(!o)return;
  if(b.dataset.a==='edit')openForm(o);
  if(b.dataset.a==='del'){
    b.disabled=true;
    const {error}=await sb.from('orders').delete().eq('id',oid);
    if(error){b.disabled=false;toast(arErr(error),false,true);return}
    lastDel=o;orders=orders.filter(x=>x.id!==oid);render();toast(`تم حذف أمر الإيجار ${o.order||o.name}`,true);
  }
});
function toast(msg,undo,bad){
  $('toastTxt').textContent=msg;$('undoBtn').hidden=!undo;$('toast').hidden=false;$('toast').classList.toggle('bad',!!bad);
  clearTimeout(tT);tT=setTimeout(()=>{$('toast').hidden=true;lastDel=null},undo?7000:bad?6000:2500);
}
$('undoBtn').addEventListener('click',async()=>{
  const o=lastDel;lastDel=null;$('toast').hidden=true;if(!o)return;
  const r=orderToRpc(o);
  const a=await sb.from('orders').insert({id:o.id,name:r.name,phone:r.phone||null,order_no:r.order_no||null,pay:r.pay,notes:r.notes||null});
  if(a.error){toast(arErr(a.error),false,true);return}
  const {error}=await sb.rpc('save_order',{p:r});
  if(error)toast(arErr(error),false,true);else loadOrders();
});

$('prevM').addEventListener('click',()=>{calM--;if(calM<0){calM=11;calY--}renderCal()});
$('nextM').addEventListener('click',()=>{calM++;if(calM>11){calM=0;calY++}renderCal()});
$('thisM').addEventListener('click',()=>{const d=new Date();calY=d.getFullYear();calM=d.getMonth();selDay=today();renderCal()});

/* ---------- export / import ---------- */
const COLS=[['order','أمر الإيجار'],['name','اسم العميل'],['phone','رقم العميل'],['pay','حالة الدفع'],['seq','المرحلة'],['type','نوع المرحلة'],['from','من'],['to','إلى'],['date','التاريخ'],['time','الوقت'],['buses','عدد الباصات'],['status','حالة المرحلة'],['notes','ملاحظات الأمر']];
const expRows=()=>sortOrders(orders).flatMap(o=>o.legs.map((l,i)=>({order:o.order,name:o.name,phone:o.phone,pay:o.pay,notes:o.notes,seq:i+1,type:l.type,from:l.from,to:l.to,date:l.date,time:l.time,buses:l.buses,status:l.status})));
function dl(name,text,type,msgEl){
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove();$(msgEl).textContent='تم تنزيل الملف.'}
  catch(e){$(msgEl).textContent='التنزيل غير متاح هنا، استخدم زر النسخ.'}
}
async function cp(text,msgEl,ok){try{await navigator.clipboard.writeText(text);$(msgEl).textContent=ok}catch(e){$(msgEl).textContent='تعذّر النسخ في هذا المتصفح.'}}
$('dlCsv').addEventListener('click',()=>{
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  dl(`الرحلات-${today()}.csv`,'\ufeff'+[COLS.map(c=>q(c[1])).join(','),...expRows().map(t=>COLS.map(c=>q(t[c[0]])).join(','))].join('\r\n'),'text/csv;charset=utf-8','m1');
});
$('cpTsv').addEventListener('click',()=>{
  const c=v=>String(v??'').replace(/[\t\r\n]+/g,' ');
  cp([COLS.map(x=>x[1]).join('\t'),...expRows().map(t=>COLS.map(x=>c(t[x[0]])).join('\t'))].join('\n'),'m1','تم النسخ. افتح Excel واضغط لصق.');
});
const backup=()=>JSON.stringify({app:'rahalat',v:3,at:new Date().toISOString(),orders});
$('dlJson').addEventListener('click',()=>dl(`نسخة-الرحلات-${today()}.json`,backup(),'application/json','m2'));
$('cpJson').addEventListener('click',()=>cp(backup(),'m2','تم نسخ النسخة الاحتياطية.'));

/* old flat trips (one row per trip) become orders grouped by rental order number */
function tripsToOrders(arr){
  const map=new Map(),out=[];
  for(const t of arr){if(!t||!t.name||!/^\d{4}-\d{2}-\d{2}$/.test(String(t.date))||t.demo)continue;
    const parts=String(t.route||'').split('←').map(s=>s.trim());
    const leg={id:'',type:t.type||'',from:parts.length>1?parts[0]:'',to:parts.length>1?parts[1]:'',date:t.date,time:t.time||'',buses:t.buses??'',status:t.status||'جديدة',notes:''};
    const key=normNo(t.order);
    if(key&&map.has(key))map.get(key).legs.push(leg);
    else{const o={id:'',name:t.name,phone:t.phone||'',order:t.order||'',pay:t.pay||'غير مدفوع',notes:[parts.length>1?'':t.route,t.notes].filter(Boolean).join(' · '),legs:[leg]};out.push(o);if(key)map.set(key,o)}}
  for(const o of out)o.legs.sort((a,b)=>a.date.localeCompare(b.date));
  return out;
}
async function importOrders(list){
  const have=new Set(orders.map(o=>normNo(o.order)).filter(Boolean));let n=0,skip=0;
  for(const o of list){
    if(!o||!o.name||!Array.isArray(o.legs)||!o.legs.length){skip++;continue}
    if(o.order&&have.has(normNo(o.order))){skip++;continue}
    const {error}=await sb.rpc('save_order',{p:orderToRpc({...o,id:'',legs:o.legs.filter(l=>/^\d{4}-\d{2}-\d{2}$/.test(String(l.date))).map(l=>({...l,id:''}))})});
    if(error)return {error,n};
    n++;if(o.order)have.add(normNo(o.order));
  }
  await loadOrders();return {n,skip};
}
async function restore(txt){
  let list;
  try{const o=JSON.parse(txt);
    if(Array.isArray(o?.orders))list=o.orders;
    else{const arr=Array.isArray(o)?o:o.trips;if(!Array.isArray(arr))throw 0;list=tripsToOrders(arr)}}
  catch(e){$('m3').textContent='النص أو الملف ليس نسخة احتياطية صحيحة.';return}
  $('m3').textContent='جاري الاستيراد…';
  const r=await importOrders(list);
  $('m3').textContent=r.error?arErr(r.error):`تمت إضافة ${r.n} أمر إيجار${r.skip?`، وتم تجاوز ${r.skip} موجود من قبل`:''}.`;if(!r.error)$('restoreTxt').value='';
}
$('restoreBtn').addEventListener('click',()=>restore($('restoreTxt').value));
$('restoreFile').addEventListener('change',e=>{const f=e.target.files[0];if(f)f.text().then(restore);e.target.value=''});

/* old local data (from the offline version) */
const OLD='rahalat_v1',MIG='rahalat_v1_migrated';
function localOld(){try{if(localStorage.getItem(MIG))return [];const o=JSON.parse(localStorage.getItem(OLD)||'null');return (o?.trips||[]).filter(t=>!t.demo)}catch(e){return []}}
function checkMigration(){const L=localOld();$('migNote').hidden=!L.length;$('migN').textContent=L.length}
$('migBtn').addEventListener('click',async()=>{
  $('migBtn').disabled=true;const r=await importOrders(tripsToOrders(localOld()));$('migBtn').disabled=false;
  if(r.error){toast(arErr(r.error),false,true);return}
  try{localStorage.setItem(MIG,new Date().toISOString())}catch(e){}
  $('migNote').hidden=true;toast(`تم نقل ${r.n} أمر إيجار لقاعدة البيانات`);
});

/* ---------- boot ---------- */
const now=new Date();calY=now.getFullYear();calM=now.getMonth();
$('today').textContent=fmt(today(),{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · '+hij(today(),{day:'numeric',month:'long',year:'numeric'});
const h0=location.hash.slice(1);if(VIEWS.includes(h0))view=h0;
for(const s of VIEWS)$('v-'+s).hidden=s!==view;
for(const b of document.querySelectorAll('.tab'))b.setAttribute('aria-selected',String(b.dataset.view===view));
screen('loading');
sb.auth.onAuthStateChange((ev,session)=>{if(ev==='SIGNED_OUT')setTimeout(()=>onSession(null),0)});
sb.auth.getSession().then(({data})=>onSession(data.session)).catch(()=>screen('auth'));
setInterval(()=>{if(document.visibilityState==='visible'&&me?.status==='approved')render()},60000);
}
