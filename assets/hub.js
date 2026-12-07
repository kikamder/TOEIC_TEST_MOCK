'use strict';
const hub=document.querySelector('#hub');
const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function read(key, fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
const wordKey='tiwa-context-v1';
let practice=read(wordKey,{queue:[],pos:0,chosen:null,options:[],wrong:[],correct:0,seen:[]});
const parts=['Noun','Verb','Adjective','Adverb'];
const labels={Noun:'คำนาม',Verb:'กริยา',Adjective:'คำคุณศัพท์',Adverb:'คำวิเศษณ์',Preposition:'บุพบท','Past participle':'กริยาช่องสาม'};
const explanations={Noun:'ใช้เรียกคน สิ่งของ สถานที่ หรือแนวคิด และเป็นส่วนหลักของนามวลี',Verb:'บอกสิ่งที่ประธานทำหรือสิ่งที่เกิดขึ้น ลองหาว่าใครทำกริยานี้',Adjective:'บอกลักษณะของคำนามหรือประธาน เช่น วางหน้าคำนาม หรือหลัง be / feel / become',Adverb:'ขยายกริยา คุณศัพท์ หรือข้อความเพื่อบอกวิธี เวลา ความถี่ หรือระดับ',Preposition:'เชื่อมคำที่ตามมากับข้อความก่อนหน้าเพื่อบอกความสัมพันธ์','Past participle':'ใน as needed คำว่า needed ลดรูปจาก as it is needed หมายถึง ตามที่จำเป็น'};
const enabled=words.map((w,i)=>w.flag?-1:i).filter(i=>i>=0);
function shuffle(list){const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function home(){
 const titles=['การทำงานและบริการ','สำนักงานและชุมชน','งานสร้างสรรค์และการเดินทาง','ร้านค้าและการดำเนินงาน','กิจกรรมและการประสานงาน'];
 hub.innerHTML='<section class="card hero"><h1>ซ้อมสอบ TOEIC</h1><p>เลือกชุดเพื่อเริ่มสอบหรือทำต่อจากครั้งก่อน</p><div class="stats"><div><strong>Listening</strong>100 ข้อ · 45 นาที</div><div><strong>Reading</strong>100 ข้อ · 75 นาที</div></div></section><div class="sets">'+titles.map((t,i)=>{
  const s=read('toeic-suite-v1-'+(i+1),null);
  return '<a class="tile" href="exam-'+(i+1)+'.html"><strong>ชุดที่ '+(i+1)+'</strong>'+t+'<span>'+(s?.phase==='result'?'ดูคะแนนและเฉลย':s?'ทำต่อ · ตอบแล้ว '+Object.keys(s.answers).length+' ข้อ':'เลือกชุดสอบ →')+'</span></a>';
 }).join('')+'</div>';
}
function selectOptions(){
 const w=words[practice.queue[practice.pos]];
 practice.options=shuffle([w.t,...shuffle(parts.filter(p=>p!==w.t)).slice(0,3)]);
 practice.chosen=null;
}
function begin(kind){
 const pool=kind==='retry'?practice.wrong:enabled;
 if(!pool.length)return;
 const fresh=shuffle(pool.filter(i=>!practice.seen.includes(i))),old=shuffle(pool.filter(i=>practice.seen.includes(i)));
 practice.queue=(kind==='retry'?shuffle(pool):[...fresh,...old]).slice(0,20);
 practice.pos=0;practice.correct=0;selectOptions();persist(wordKey,practice);vocab();
}
function vocab(){
 const p=practice,w=words[p.queue[p.pos]],answered=p.chosen!==null;
 if(!w){
 const score=p.queue.length?'<p><strong>รอบล่าสุด '+p.correct+' / '+p.queue.length+'</strong></p>':'';
 hub.innerHTML='<section class="card hero"><h1>ฝึกชนิดคำ</h1><p>อ่านประโยคแล้วเลือกหน้าที่ของคำที่เน้น รอบละไม่เกิน 20 ข้อ</p>'+score+'<div class="stats"><div><strong>'+enabled.length+' คำและวลี</strong>พร้อมฝึกจากไฟล์ Tiwa</div><div><strong>'+p.seen.length+' คำ</strong>เคยตอบแล้ว</div></div><div class="row"><button class="primary" data-op="start">เริ่มฝึก</button><button data-op="retry" '+(!p.wrong.length?'disabled':'')+'>ฝึกข้อที่ผิด ('+p.wrong.length+')</button></div><small class="muted">ต้นฉบับมี 588 รายการ รวม fuod ซึ่งรอยืนยันการสะกด</small></section>';return;}
 const [left,right]=w.s.split('~');
 hub.innerHTML='<section class="card"><div class="row spread"><h2>ฝึกชนิดคำ</h2><strong>'+(p.pos+1)+' / '+p.queue.length+'</strong></div><p class="sentence" lang="en">'+escapeHtml(left)+'<mark>'+escapeHtml(w.target)+'</mark>'+escapeHtml(right)+'</p><p>คำที่เน้นทำหน้าที่อะไรในประโยคนี้?</p><div class="word-options">'+p.options.map((o,i)=>'<button data-op="answer" data-i="'+i+'" '+(answered?'disabled ':'')+'class="'+(answered&&o===w.t?'right':answered&&p.chosen===i?'miss':'')+'">'+'ABCD'[i]+' · '+o+'<br><small>'+labels[o]+'</small></button>').join('')+'</div>'+(answered?'<div class="foot" role="status"><strong>'+(p.options[p.chosen]===w.t?'ถูกต้อง':'เฉลย')+' · '+w.t+'</strong><p>'+explanations[w.t]+'</p><p>'+escapeHtml(w.w)+' · '+escapeHtml(w.thai)+'</p><button class="primary" data-op="next">'+(p.pos===p.queue.length-1?'ดูผลรอบนี้':'ข้อต่อไป')+'</button></div>':'')+'</section>';
}
hub.addEventListener('click',e=>{
 const b=e.target.closest('[data-op]');if(!b)return;
 const op=b.dataset.op,p=practice,id=p.queue[p.pos];
 if(op==='start'||op==='retry'){begin(op);return;}
 if(op==='answer'&&p.chosen===null){
 p.chosen=Number(b.dataset.i);const ok=p.options[p.chosen]===words[id].t;
 if(ok){p.correct++;p.wrong=p.wrong.filter(x=>x!==id);}else if(!p.wrong.includes(id))p.wrong.push(id);
 if(!p.seen.includes(id))p.seen.push(id);
 }
 if(op==='next'&&p.chosen!==null){p.pos++;if(p.pos<p.queue.length)selectOptions();}
 persist(wordKey,p);vocab();
});
function tab(){
 const v=location.hash==='#words';
 document.querySelectorAll('.home-tabs a').forEach((a,i)=>{a.classList.toggle('active',Boolean(i)===v);if(Boolean(i)===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 if(v)vocab();else home();
}
window.addEventListener('hashchange',tab);tab();
