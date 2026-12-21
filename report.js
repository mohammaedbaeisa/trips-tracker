// تصدير جدول الرحلات القادمة PDF (من اليوم وطالع، بدون المنتهية والملغاة)
(()=>{
const box=document.querySelector('#v-trips .filters');
if(box&&!document.getElementById('pdfBtn')){
  const b=document.createElement('button');
  b.type='button';b.className='btn';b.id='pdfBtn';b.textContent='تصدير PDF';
  b.addEventListener('click',openReport);box.appendChild(b);
}
const X=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const D=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const G=(s,o)=>{try{return D(s).toLocaleDateString('ar-SA-u-ca-gregory-nu-latn',o)}catch(e){return s}};
const H=(s,o)=>{try{return D(s).toLocaleDateString('ar-SA-u-ca-islamic-umalqura-nu-latn',o)}catch(e){return ''}};
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const cnt=(n,one,two,few)=>n===2?two:n>2&&n<11?few:one;
const abs=f=>new URL(f,location.href).href;
const ENDED=['منتهية','ملغاة'];
const stCls={'جديدة':'new','قيد التنفيذ':'run'};
const payCls={'غير مدفوع':'no','دفعة جزئية':'part'};

const CSS=`@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;background:#fff}
body{font:9.5pt/1.45 "IBM Plex Sans Arabic",sans-serif;color:#24211e;padding:0 13mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.num{font-family:"Inter Tight","IBM Plex Sans Arabic",sans-serif;font-variant-numeric:tabular-nums;direction:ltr;unicode-bidi:isolate}
.bar{position:sticky;top:0;z-index:5;display:flex;gap:8px;justify-content:center;padding:10px;margin:0 -13mm;background:#24211e}
.bar button{font:500 15px "IBM Plex Sans Arabic",sans-serif;min-height:42px;padding:0 18px;border-radius:10px;border:0;cursor:pointer;background:#ba9672;color:#fff}
.bar button+button{background:transparent;color:#f4ece2;border:1px solid #f4ece255}
@media print{.bar{display:none}}
.hd{display:flex;align-items:center;justify-content:space-between;gap:8mm;padding:13mm 0 5mm;border-bottom:1.4pt solid #ba9672}
.brand{display:flex;align-items:center;gap:6mm}
.brand img{height:22mm;padding-inline-end:6mm;border-inline-end:.8pt solid #ba967288;filter:brightness(0);opacity:.88}
.brand h1{margin:0;font-size:21pt;line-height:1.1;font-weight:700}
.brand .sub{font-size:10pt;color:#7a6e62;margin-top:1.5mm}
.brand .sub b{color:#24211e}
.meta{font-size:8.5pt;color:#7a6e62;line-height:1.7}
.meta b{color:#24211e;font-weight:500}
table{width:100%;border-collapse:collapse}
thead tr.sp th{height:8mm;background:none;padding:0}
thead th{background:#24211e;color:#f4ece2;font-weight:500;font-size:8pt;text-align:start;padding:2.2mm 2.4mm}
td{padding:2.2mm 2.4mm;border-bottom:.6pt solid #ece4d9;vertical-align:middle}
tr{break-inside:avoid}
tr.day{break-after:avoid}
tr.day td{background:#f6f0e8;border-bottom:.8pt solid #d9c3a9;padding:2.6mm 2.4mm 2mm}
.dy{display:flex;justify-content:space-between;align-items:baseline}
.dy b{font-size:10.5pt}
.dy .h{color:#7a6e62;font-size:8.5pt;margin-inline-start:3mm;padding-inline-start:3mm;border-inline-start:.6pt solid #d9c3a9;unicode-bidi:isolate}
.dy .c{font-size:8pt;color:#7a6e62}.dy .c b{font-size:8.5pt;color:#24211e}
.tag{display:inline-block;background:#ba9672;color:#fff;font-size:7.5pt;font-weight:500;padding:0 2.4mm;border-radius:10mm;margin-inline-end:2mm;vertical-align:1px}
.tm{font-weight:700;width:15mm}
.cl b{display:block;font-weight:700}
.cl small{color:#7a6e62;font-size:7.5pt}
.chip{display:inline-block;padding:.3mm 2.6mm;border-radius:10mm;font-size:8pt;font-weight:500;white-space:nowrap}
.t-قدوم{background:#ecdfcf;color:#6b4e31}.t-انتقال{background:#e6e2dd;color:#24211e}.t-مغادرة{background:#24211e;color:#ecdcc8}
.rt{font-weight:500;white-space:nowrap}.rt i{font-style:normal;color:#ba9672;margin:0 1.5mm}
.bus{font-weight:700;text-align:center}
.st{font-size:8pt;font-weight:500;white-space:nowrap}
.st::before{content:"";display:inline-block;width:2mm;height:2mm;border-radius:50%;background:#ba9672;margin-inline-end:1.5mm;vertical-align:middle}
.st.new::before{background:#d8cbbb}.st.run::before{background:#2f7a52}
.pay{font-size:7pt;font-weight:500;padding:0 2mm;border-radius:10mm;border:.6pt solid currentColor;margin-inline-start:1mm}
.pay.no{color:#b4472f}.pay.part{color:#9a7a58}
tfoot td{border:0;padding:0;height:24mm}
.ft{position:fixed;bottom:0;left:0;right:0;height:18mm;padding:0 13mm 5mm;border-top:.8pt solid #e8ded2;display:flex;justify-content:space-between;align-items:flex-end;font-size:7.5pt;color:#7a6e62;background:#fff}
.ft img{position:absolute;left:0;bottom:0;height:18mm;opacity:.45}
.ft b{color:#24211e;font-size:8.5pt}
.ft>div{position:relative}`;

function build(list,t){
  const rows=[];
  for(const o of list)for(const l of o.legs)if(l.date&&l.date>=t&&!ENDED.includes(l.status))rows.push({o,l});
  if(!rows.length)return null;
  rows.sort((a,b)=>a.l.date.localeCompare(b.l.date)||(a.l.time||'99').localeCompare(b.l.time||'99')||String(a.o.name).localeCompare(String(b.o.name),'ar'));
  const tm=D(t);tm.setDate(tm.getDate()+1);const tomorrow=iso(tm);
  const days=[...new Set(rows.map(r=>r.l.date))],last=days[days.length-1];
  let body='';
  for(const d of days){
    const rs=rows.filter(r=>r.l.date===d),buses=rs.reduce((s,r)=>s+(+r.l.buses||0),0);
    const tag=d===t?'<span class="tag">اليوم</span>':d===tomorrow?'<span class="tag">غدًا</span>':'';
    const nTxt=(rs.length===2?'':`<b class="num">${rs.length}</b> `)+cnt(rs.length,'مرحلة','مرحلتان','مراحل');
    const bTxt=buses===2?'باصان':`<b class="num">${buses}</b> ${cnt(buses,'باص','باصان','باصات')}`;
    body+=`<tr class="day"><td colspan="7"><div class="dy"><span>${tag}<b style="unicode-bidi:isolate">${G(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</b><span class="h">${H(d,{day:'numeric',month:'long',year:'numeric'})}</span></span><span class="c">${nTxt}${buses?' · '+bTxt:''}</span></div></td></tr>`;
    body+=rs.map(({o,l})=>`<tr><td class="tm num">${X(l.time)||'—'}</td><td class="cl"><b>${X(o.name)}</b>${o.order?`<small>أمر الإيجار <span class="num">${X(o.order)}</span></small>`:''}${payCls[o.pay]?`<span class="pay ${payCls[o.pay]}">${X(o.pay)}</span>`:''}</td><td class="num">${X(o.phone)||'—'}</td><td>${l.type?`<span class="chip t-${X(l.type)}">${X(l.type)}</span>`:'—'}</td><td class="rt">${X(l.from)||'—'}<i>←</i>${X(l.to)||'—'}</td><td class="bus num">${l.buses===''||l.buses==null?'—':X(l.buses)}</td><td><span class="st ${stCls[l.status]||''}">${X(l.status)}</span></td></tr>`).join('');
  }
  const issued=`<b>${G(t,{day:'numeric',month:'long',year:'numeric'})}</b><br><b>${H(t,{day:'numeric',month:'long',year:'numeric'})}</b>`;
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>جدول الرحلات القادمة ${t}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;700&family=Inter+Tight:wght@600;700&display=swap">
<style>${CSS}</style></head><body>
<div class="bar"><button type="button" onclick="print()">طباعة / حفظ PDF</button><button type="button" onclick="close()">إغلاق</button></div>
<div class="hd"><div class="brand"><img src="${abs('logo.png')}" alt="شركة رواحل المشاعر"><div><h1>جدول الرحلات القادمة</h1><div class="sub">من <b>${G(t,{day:'numeric',month:'long'})}</b> إلى <b>${G(last,{day:'numeric',month:'long',year:'numeric'})}</b></div></div></div>
<div class="meta">تاريخ الإصدار<br>${issued}</div></div>
<table><thead><tr class="sp"><th colspan="7"></th></tr><tr><th>الوقت</th><th>العميل</th><th>رقم العميل</th><th>النوع</th><th>المسار</th><th style="text-align:center">الباصات</th><th>الحالة</th></tr></thead>
<tfoot><tr><td colspan="7"></td></tr></tfoot><tbody>${body}</tbody></table>
<div class="ft"><img src="${abs('pat_g.png')}" alt="" onerror="this.remove()"><div><b>شركة رواحل المشاعر</b> · <span dir="ltr">Rawahel Al Mashaer Co.</span><br>صدر من نظام متابعة الرحلات</div><div></div></div>
<script>addEventListener('load',()=>{document.fonts.ready.then(()=>setTimeout(()=>print(),400))})<\/script>
</body></html>`;
}

function openReport(){
  let list;
  try{list=orders}catch(e){list=[]}
  const html=build(list||[],iso(new Date()));
  if(!html){alert('ما فيه رحلات قادمة تطلع في التقرير.');return}
  const w=window.open('','_blank');
  if(!w){alert('المتصفح منع فتح نافذة التقرير. اسمح بالنوافذ المنبثقة لهذا الموقع وجرب مرة ثانية.');return}
  w.document.open();w.document.write(html);w.document.close();
}
})();
