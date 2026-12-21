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

const sb=window.supabase.createClient(SB_URL,SB_KEY);
let me=null,trips=[],users=[],view='trips',when='all',calY,calM,selDay=null,lastDel=null,tT,chan=null,pollT=null,reloadT=null;

/* ---------- data mapping ---------- */
const fromDb=r=>({id:r.id,name:r.name,phone:r.phone||'',date:r.date,time:r.time?String(r.time).slice(0,5):'',order:r.order_no||'',type:r.type||'',status:r.status,pay:r.pay,buses:r.buses??'',route:r.route||'',notes:r.notes||''});
const toDb=v=>({name:v.name,phone:v.phone||null,date:v.date,time:v.time||null,order_no:v.order||null,type:TYPES.includes(v.type)?v.type:null,status:STATUS.includes(v.status)?v.status:'جديدة',pay:PAY.includes(v.pay)?v.pay:'غير مدفوع',buses:v.buses===''||v.buses==null||isNaN(+v.buses)?null:Math.max(0,Math.round(+v.buses)),route:v.route||null,notes:v.notes||null});
const arErr=e=>{const m=String(e?.message||e||'');
  if(/Invalid login/i.test(m))return 'الإيميل أو كلمة المرور غير صحيحة.';
  if(/already registered|already exists/i.test(m))return 'هذا الإيميل مسجّل من قبل. جرّب تسجيل الدخول.';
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
  if(!session){me=null;trips=[];if(chan){sb.removeChannel(chan);chan=null}screen('auth');return}
  const {data,error}=await sb.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
  if(error||!data){me=null;showPending('pending');return}
  me=data;
  if(me.status!=='approved'){showPending(me.status);return}
  $('uName').textContent=me.full_name||me.email;
  $('usersTab').hidden=me.role!=='admin';
  screen('app');
  await loadTrips();
  if(!chan)chan=sb.channel('trips-live').on('postgres_changes',{event:'*',schema:'public',table:'trips'},()=>{clearTimeout(reloadT);reloadT=setTimeout(loadTrips,400)}).subscribe();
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

/* ---------- trips ---------- */
async function loadTrips(){
  const {data,error}=await sb.from('trips').select('*').order('date',{ascending:true}).limit(5000);
  if(error){toast(arErr(error),false,true);return}
  trips=data.map(fromDb);render();
}
const late=t=>t.date<today()&&!DONE.includes(t.status);
const unpaid=t=>t.pay!=='مدفوع'&&t.status!=='ملغاة';
const inWhen=(t,w)=>{const d=today();
  if(w==='today')return t.date===d;
  if(w==='week')return t.date>=d&&t.date<=addDays(d,6);
  if(w==='upcoming')return t.date>=d;
  if(w==='late')return late(t);
  if(w==='past')return t.date<d;
  if(w==='unpaid')return unpaid(t);
  return true};
const sorted=a=>{const d=today();return a.slice().sort((x,y)=>{const fx=x.date>=d,fy=y.date>=d;if(fx!==fy)return fx?-1:1;const c=fx?x.date.localeCompare(y.date):y.date.localeCompare(x.date);return c||String(x.time||'').localeCompare(String(y.time||''))})};

const opts=(a,sel)=>a.map(v=>`<option${v===sel?' selected':''}>${E(v)}</option>`).join('');
$('fType').innerHTML+=opts(TYPES);$('fStatus').innerHTML+=opts(STATUS);
$('f-status').innerHTML=opts(STATUS);$('f-pay').innerHTML=opts(PAY);
$('segType').innerHTML=TYPES.map(v=>`<button type="button" data-t="${E(v)}" aria-pressed="false">${E(v)}</button>`).join('');
const wa=p=>{let d=String(p||'').replace(/\D/g,'');if(/^05\d{8}$/.test(d))d='966'+d.slice(1);else if(/^5\d{8}$/.test(d))d='966'+d;return /^9665\d{8}$/.test(d)?d:''};

function row(t){
  const d=today(),cls=[t.date===d?'isToday':'',late(t)?'isLate':'',t.status==='ملغاة'?'isCancel':''].join(' ');
  const w=wa(t.phone);
  return `<tr class="${cls}" data-id="${E(t.id)}">
  <td><div class="d1">${E(fmt(t.date,{weekday:'short',day:'numeric',month:'short'}))}${t.time?` <span class="num d2">${E(t.time)}</span>`:''}</div><div class="d2">${E(hij(t.date,{day:'numeric',month:'long'}))}${late(t)?' · <b style="color:var(--coral)">تحتاج متابعة</b>':''}</div></td>
  <td><div class="nm">${E(t.name)}</div>${t.route||t.buses!==''?`<div class="d2">${E(t.route)}${t.route&&t.buses!==''?' · ':''}${t.buses!==''?E(t.buses)+' باص':''}</div>`:''}</td>
  <td><span class="num" style="direction:ltr;unicode-bidi:isolate">${E(t.phone)}</span>${w?`<a class="wa" href="https://wa.me/${w}" target="_blank" rel="noopener">واتساب</a>`:''}</td>
  <td><span class="num" style="direction:ltr;unicode-bidi:isolate">${E(t.order)}</span></td>
  <td>${t.type?`<span class="chip t-${E(t.type)}">${E(t.type)}</span>`:''}</td>
  <td><select data-f="status" aria-label="حالة الرحلة">${opts(STATUS,t.status)}</select></td>
  <td><select data-f="pay" aria-label="حالة الدفع">${opts(PAY,t.pay)}</select></td>
  <td class="acts-td"><div class="acts"><button class="ic" data-a="edit">تعديل</button><button class="ic" data-a="del">حذف</button></div></td></tr>`;
}
function table(list){
  if(!list.length)return '<div class="empty">لا توجد رحلات هنا. اضغط «+ رحلة جديدة» لإضافة رحلة.</div>';
  return `<div class="scroll"><table class="stack"><thead><tr><th>التاريخ</th><th>اسم العميل</th><th>رقم العميل</th><th>أمر الإيجار</th><th>النوع</th><th>حالة الرحلة</th><th>الدفع</th><th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>`;
}
function filtered(){
  const q=$('q').value.trim().toLowerCase(),ft=$('fType').value,fs=$('fStatus').value;
  return sorted(trips.filter(t=>inWhen(t,when)&&(!ft||t.type===ft)&&(!fs||t.status===fs)&&(!q||[t.name,t.phone,t.order,t.route,t.notes].join(' ').toLowerCase().includes(q))));
}
function render(){
  const d=today(),T=trips;
  $('sToday').textContent=T.filter(t=>t.date===d&&t.status!=='ملغاة').length;
  $('sWeek').textContent=T.filter(t=>inWhen(t,'week')&&t.status!=='ملغاة').length;
  $('sUnpaid').textContent=T.filter(unpaid).length;
  $('sLate').textContent=T.filter(late).length;
  $('fWhen').value=when;
  const list=filtered();
  $('count').textContent=`${list.length} من ${T.length} رحلة`;
  $('tableBox').innerHTML=table(list);
  if(view==='calendar')renderCal();
  $('storeInfo').innerHTML=`<b class="num" style="font-size:28px">${T.length}</b> رحلة في قاعدة البيانات`;
}
function renderCal(){
  const first=new Date(calY,calM,1),start=first.getDay(),n=new Date(calY,calM+1,0).getDate(),d=today();
  $('mTitle').innerHTML=`${E(first.toLocaleDateString(loc,{month:'long',year:'numeric'}))}<small>${E(hij(ds(first),{month:'long'}))} – ${E(hij(ds(new Date(calY,calM,n)),{month:'long',year:'numeric'}))}</small>`;
  const by={};for(const t of trips)(by[t.date]||(by[t.date]=[])).push(t);
  let h=['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'].map(w=>`<div class="wd">${w}</div>`).join('');
  for(let i=0;i<start;i++)h+='<div class="day out"></div>';
  for(let k=1;k<=n;k++){
    const s=ds(new Date(calY,calM,k)),L=sorted(by[s]||[]);
    h+=`<button class="day${s===d?' now':''}${s===selDay?' sel':''}" data-d="${s}" aria-label="${E(fmt(s,{day:'numeric',month:'long'}))}، ${L.length} رحلة"><span class="dn"><b class="num">${k}</b><i>${E(hij(s,{day:'numeric'}))}</i></span>${L.slice(0,3).map(t=>`<span class="dc t-${E(t.type)}">${E(t.name)}</span>`).join('')}${L.length>3?`<span class="more">+${L.length-3}</span>`:''}</button>`;
  }
  const tail=(7-(start+n)%7)%7;for(let i=0;i<tail;i++)h+='<div class="day out"></div>';
  $('cal').innerHTML=h;
  if(selDay){const L=sorted(trips.filter(t=>t.date===selDay));
    $('dayList').innerHTML=`<div class="calhead" style="margin-top:0"><h3>${E(fmt(selDay,{weekday:'long',day:'numeric',month:'long'}))} <span class="d2">${E(hij(selDay,{day:'numeric',month:'long',year:'numeric'}))}</span></h3><button class="btn pri" id="addOnDay">+ رحلة في هذا اليوم</button></div>${table(L)}`;
  }else $('dayList').innerHTML='<p class="d2">اضغط على أي يوم لعرض رحلاته.</p>';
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

/* ---------- form ---------- */
function setType(v){$('f-type').value=v;for(const b of $('segType').children)b.setAttribute('aria-pressed',String(b.dataset.t===v))}
$('segType').addEventListener('click',e=>{const b=e.target.closest('button');if(b)setType(b.dataset.t)});
function openForm(t,date){
  t=t||{};$('fTitle').textContent=t.id?'تعديل الرحلة':'رحلة جديدة';
  $('f-id').value=t.id||'';$('f-name').value=t.name||'';$('f-date').value=t.date||date||today();$('f-time').value=t.time||'';
  $('f-phone').value=t.phone||'';$('f-order').value=t.order||'';setType(t.type||'قدوم');
  $('f-status').value=t.status||'جديدة';$('f-pay').value=t.pay||'غير مدفوع';$('f-buses').value=t.buses??'';
  $('f-route').value=t.route||'';$('f-notes').value=t.notes||'';$('fErr').textContent='';
  $('ov').hidden=false;$('f-name').focus();
}
const closeForm=()=>{$('ov').hidden=true};
$('addBtn').addEventListener('click',()=>openForm());
$('cancelBtn').addEventListener('click',closeForm);
$('ov').addEventListener('click',e=>{if(e.target===$('ov'))closeForm()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ov').hidden)closeForm()});
$('form').addEventListener('submit',async e=>{
  e.preventDefault();
  const v={name:$('f-name').value.trim(),date:$('f-date').value,time:$('f-time').value,phone:$('f-phone').value.trim(),order:$('f-order').value.trim(),type:$('f-type').value,status:$('f-status').value,pay:$('f-pay').value,buses:$('f-buses').value,route:$('f-route').value.trim(),notes:$('f-notes').value.trim()};
  if(!v.name){$('fErr').textContent='اكتب اسم العميل.';$('f-name').focus();return}
  if(!v.date){$('fErr').textContent='اختر تاريخ الرحلة.';$('f-date').focus();return}
  const id=$('f-id').value;$('saveBtn').disabled=true;$('fErr').textContent='';
  const q=id?sb.from('trips').update(toDb(v)).eq('id',id):sb.from('trips').insert(toDb(v));
  const {error}=await q;$('saveBtn').disabled=false;
  if(error){$('fErr').textContent=arErr(error);return}
  closeForm();toast(id?'تم حفظ التعديل':'تمت إضافة الرحلة');loadTrips();
});

/* ---------- table & user actions ---------- */
document.addEventListener('change',async e=>{
  const s=e.target.closest('select[data-f]');if(!s)return;
  const id=s.closest('tr').dataset.id,t=trips.find(x=>x.id===id);if(!t)return;
  const col=s.dataset.f,old=t[col];t[col]=s.value;render();
  const {error}=await sb.from('trips').update({[col]:s.value}).eq('id',id);
  if(error){t[col]=old;render();toast(arErr(error),false,true)}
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
  const id=b.closest('tr').dataset.id,t=trips.find(x=>x.id===id);if(!t)return;
  if(b.dataset.a==='edit')openForm(t);
  if(b.dataset.a==='del'){
    b.disabled=true;
    const {error}=await sb.from('trips').delete().eq('id',id);
    if(error){b.disabled=false;toast(arErr(error),false,true);return}
    lastDel=t;trips=trips.filter(x=>x.id!==id);render();toast(`تم حذف رحلة ${t.name}`,true);
  }
});
function toast(msg,undo,bad){
  $('toastTxt').textContent=msg;$('undoBtn').hidden=!undo;$('toast').hidden=false;$('toast').classList.toggle('bad',!!bad);
  clearTimeout(tT);tT=setTimeout(()=>{$('toast').hidden=true;lastDel=null},undo?7000:bad?6000:2500);
}
$('undoBtn').addEventListener('click',async()=>{
  const t=lastDel;lastDel=null;$('toast').hidden=true;if(!t)return;
  const {error}=await sb.from('trips').insert({id:t.id,...toDb(t)});
  if(error)toast(arErr(error),false,true);else loadTrips();
});

$('prevM').addEventListener('click',()=>{calM--;if(calM<0){calM=11;calY--}renderCal()});
$('nextM').addEventListener('click',()=>{calM++;if(calM>11){calM=0;calY++}renderCal()});
$('thisM').addEventListener('click',()=>{const d=new Date();calY=d.getFullYear();calM=d.getMonth();selDay=today();renderCal()});

/* ---------- export / import ---------- */
const COLS=[['date','التاريخ'],['time','الوقت'],['name','اسم العميل'],['phone','رقم العميل'],['order','أمر الإيجار'],['type','نوع الرحلة'],['status','حالة الرحلة'],['pay','حالة الدفع'],['buses','عدد الباصات'],['route','المسار'],['notes','ملاحظات']];
const exp=()=>trips.slice().sort((a,b)=>a.date.localeCompare(b.date));
function dl(name,text,type,msgEl){
  try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.appendChild(a);a.click();a.remove();$(msgEl).textContent='تم تنزيل الملف.'}
  catch(e){$(msgEl).textContent='التنزيل غير متاح هنا، استخدم زر النسخ.'}
}
async function cp(text,msgEl,ok){try{await navigator.clipboard.writeText(text);$(msgEl).textContent=ok}catch(e){$(msgEl).textContent='تعذّر النسخ في هذا المتصفح.'}}
$('dlCsv').addEventListener('click',()=>{
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  dl(`الرحلات-${today()}.csv`,'\ufeff'+[COLS.map(c=>q(c[1])).join(','),...exp().map(t=>COLS.map(c=>q(t[c[0]])).join(','))].join('\r\n'),'text/csv;charset=utf-8','m1');
});
$('cpTsv').addEventListener('click',()=>{
  const c=v=>String(v??'').replace(/[\t\r\n]+/g,' ');
  cp([COLS.map(x=>x[1]).join('\t'),...exp().map(t=>COLS.map(x=>c(t[x[0]])).join('\t'))].join('\n'),'m1','تم النسخ. افتح Excel واضغط لصق.');
});
const backup=()=>JSON.stringify({app:'rahalat',v:2,at:new Date().toISOString(),trips});
$('dlJson').addEventListener('click',()=>dl(`نسخة-الرحلات-${today()}.json`,backup(),'application/json','m2'));
$('cpJson').addEventListener('click',()=>cp(backup(),'m2','تم نسخ النسخة الاحتياطية.'));
async function importTrips(arr){
  const have=new Set(trips.map(t=>t.id));
  const rows=arr.filter(t=>t&&t.name&&/^\d{4}-\d{2}-\d{2}$/.test(String(t.date))&&!t.demo&&!have.has(t.id)).map(t=>({...(isUuid(t.id)?{id:t.id}:{}),...toDb(t)}));
  if(!rows.length)return {n:0};
  const {error}=await sb.from('trips').upsert(rows,{onConflict:'id',ignoreDuplicates:true});
  if(error)return {error};
  await loadTrips();return {n:rows.length};
}
async function restore(txt){
  let arr;try{const o=JSON.parse(txt);arr=Array.isArray(o)?o:o.trips;if(!Array.isArray(arr))throw 0}catch(e){$('m3').textContent='النص أو الملف ليس نسخة احتياطية صحيحة.';return}
  $('m3').textContent='جاري الاستيراد…';
  const r=await importTrips(arr);
  $('m3').textContent=r.error?arErr(r.error):`تمت إضافة ${r.n} رحلة.`;if(!r.error)$('restoreTxt').value='';
}
$('restoreBtn').addEventListener('click',()=>restore($('restoreTxt').value));
$('restoreFile').addEventListener('change',e=>{const f=e.target.files[0];if(f)f.text().then(restore);e.target.value=''});

/* old local data (from the offline version) */
const OLD='rahalat_v1',MIG='rahalat_v1_migrated';
function localOld(){try{if(localStorage.getItem(MIG))return [];const o=JSON.parse(localStorage.getItem(OLD)||'null');return (o?.trips||[]).filter(t=>!t.demo)}catch(e){return []}}
function checkMigration(){const L=localOld();$('migNote').hidden=!L.length;$('migN').textContent=L.length}
$('migBtn').addEventListener('click',async()=>{
  $('migBtn').disabled=true;const r=await importTrips(localOld());$('migBtn').disabled=false;
  if(r.error){toast(arErr(r.error),false,true);return}
  try{localStorage.setItem(MIG,new Date().toISOString())}catch(e){}
  $('migNote').hidden=true;toast(`تم نقل ${r.n} رحلة لقاعدة البيانات`);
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
