
'use strict';
const {groups,photos}=window.examBank;
const app=document.getElementById('app');
const key='toeic-suite-v1-'+document.body.dataset.set;
const names=['','Photographs','Question–Response','Conversations','Talks','Incomplete Sentences','Text Completion','Reading Comprehension'];
const letters='ABCD';
const ranges=['','1–6','7–31','32–70','71–100','101–130','131–146','147–200'];
const limits={listening:2700,reading:4500};
const groupCountListening=groups.findIndex(g=>g.p===5);
const synth=window.speechSynthesis;
const supported=Boolean(synth&&window.SpeechSynthesisUtterance);
let state=null, preferenceVoice='', practiceRate=1, saveFailed=false, filter='all';
let reviewButton=null;
let generation=0, playing=false, activeSpeech=null, speechTimer=null;
try{const saved=JSON.parse(localStorage.getItem(key));if(saved&&['listening','transition','reading','result'].includes(saved.phase))state=saved;}catch{}
const html=(s='')=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function save(){
    try{localStorage.setItem(key,JSON.stringify(state));}
    catch{saveFailed=true;const banner=document.getElementById('storage');if(banner)banner.hidden=false;}
}
function voices(){return supported?synth.getVoices().filter(v=>/^en[-_]/i.test(v.lang)):[];}
function voiceOptions(selected){
    return '<option value="">อัตโนมัติ</option>'+voices().map(v=>'<option value="'+html(v.voiceURI)+'" '+(v.voiceURI===selected?'selected':'')+'>'+html(v.name+' · '+v.lang)+'</option>').join('');
}
function sec(start,end=Date.now()){return Math.max(0,Math.floor((end-start)/1000));}
function stamp(seconds){
    const m=Math.floor(seconds/60), s=seconds%60;
    return m+' นาที '+s+' วินาที';
}
function clock(seconds){return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
function home(){
    app.innerHTML=`<section class="card hero"><h1>ซ้อมสอบ TOEIC</h1>
    <p class="muted">ชุดที่ ${document.body.dataset.set} · โจทย์ภาษาอังกฤษ พร้อมเฉลยภาษาไทย</p>
    <div class="stats"><div><strong>Listening</strong>100 ข้อ · 45 นาที</div><div><strong>Reading</strong>100 ข้อ · 75 นาที</div><div><strong>200 ข้อ</strong>คะแนนดิบเต็ม 200</div></div>
    <div class="setting"><label for="mode">โหมดการทำข้อสอบ</label><select id="mode"><option value="exam">จำลองสอบ · เสียงเล่นต่อเนื่องตามลำดับ</option><option value="practice">ฝึกทำ · ฟังซ้ำ ข้ามข้อ และปรับความเร็วได้</option></select></div>
    <div class="setting"><label for="voice">เสียงภาษาอังกฤษ</label><select id="voice">${voiceOptions(preferenceVoice)}</select></div>
    <p id="speech-home" class="muted">${supported?'ลองเปิดเสียงตัวอย่างก่อนเริ่ม โดยเฉพาะเมื่อใช้เครื่องนี้ครั้งแรก':'เบราว์เซอร์นี้ไม่มีระบบอ่านเสียง ลองเปิดไฟล์ใน Chrome หรือ Edge'}</p>
    <div class="row"><button data-act="sample" ${supported?'':'disabled'}>ลองฟังเสียง</button><button class="primary" data-act="start" ${supported?'':'disabled'}>เริ่ม</button></div>
    <p class="muted"><small>เมื่อเริ่มแล้ว ตัวจับเวลาจะเดินต่อแม้ปิดหน้าเว็บ ข้อที่หมดเวลายังทำต่อได้ ระบบนับเวลาที่เกินแยกตามส่วน</small></p></section>
    <section class="card"><h2>โครงสร้างข้อสอบ</h2><div class="stats">${names.slice(1).map((n,i)=>`<div><strong>Part ${i+1}</strong>${n}<br>ข้อ ${ranges[i+1]}</div>`).join('')}</div></section>`;
}
function current(){return groups[state.index];}
function practiceQuestions(g){
    if(state.mode!=='practice' || ![3,4].includes(g.p))return g.qs;
    return [g.qs[state.questionIndex || 0]];
}
function movePage(direction){
    const g=current();
    const offset=(state.questionIndex || 0)+direction;
    if(practiceQuestions(g).length<g.qs.length && offset>=0 && offset<g.qs.length){
        navigate(state.index,offset);
    }else{
        const next=state.index+direction;
        const previous=groups[next];
        const lastQuestion=direction<0 && practiceQuestions(previous).length<previous.qs.length;
        navigate(next,lastQuestion?previous.qs.length-1:0);
    }
}
function partText(g){return 'Part '+g.p+' · '+names[g.p];}
function makeDoc(g){return (g.docs||[]).map(d=>'<div class="paper" lang="en">'+html(d)+'</div>').join('');}
function context(g){
    return (g.photo!==undefined?'<img class="photo" alt="ภาพประกอบข้อ '+g.qs[0].id+'" src="'+photos[g.photo]+'">':'')+
        (g.visual?'<div class="paper" lang="en">'+html(g.visual)+'</div>':'');
}
function question(q,part){
    const compact=part<3;
    const options=q.o.map((o,i)=>`<label><input type="radio" name="q${q.id}" value="${i}" ${state.answers[q.id]===i?'checked':''}><span><b>${letters[i]}</b>${compact?'':' · '+html(o)}</span></label>`).join('');
    return `<section class="q" lang="en" aria-label="Question ${q.id}"><p>${q.id}. ${compact?'':html(q.q)}</p><div class="choices ${compact?'compact':''}">${options}</div></section>`;
}
function render(){
    if(!state){home();return;}
    if(state.phase==='result'){results();return;}
    if(state.phase==='transition'){
        app.innerHTML=`<section class="card hero"><h1>จบ Listening</h1><p>ใช้เวลา ${stamp(sec(state.lStart,state.lEnd))} · เกินเวลา ${stamp(Math.max(0,sec(state.lStart,state.lEnd)-limits.listening))}</p><p>Reading มี 100 ข้อและเริ่มจับเวลา 75 นาทีเมื่อกดปุ่มด้านล่าง</p><button class="primary" data-act="read">เริ่ม Reading</button></section>`;
        return;
    }
    const g=current(), listening=state.phase==='listening', exam=state.mode==='exam', navigable=!listening||!exam||state.audioDone;
    const first=listening?0:groupCountListening, last=listening?groupCountListening-1:groups.length-1;
    const pageQuestions=practiceQuestions(g);
    const guide=['','ฟังคำบรรยาย 4 ตัวเลือก แล้วเลือกข้อที่ตรงกับภาพที่สุด','ฟังคำถามหรือข้อความ แล้วเลือกคำตอบจากเสียง A–C','ฟังบทสนทนาแล้วตอบ 3 ข้อ บางเรื่องมีตารางให้ดูประกอบ','ฟังประกาศหรือข้อความ แล้วตอบ 3 ข้อ บางเรื่องมีตารางให้ดูประกอบ','เลือกคำหรือวลีเติมประโยค','อ่านเอกสารแล้วเลือกคำ วลี หรือประโยคเติมแต่ละช่อง','อ่านเอกสารแล้วตอบคำถาม'][g.p];
    const nav=navigable?Array.from({length:last-first+1},(_,j)=>{
        const idx=j+first, x=groups[idx], id=x.qs[0].id;
        return '<button data-act="jump" data-idx="'+idx+'" aria-label="ไปข้อ '+id+'" class="'+(x.qs.every(q=>state.answers[q.id]!==undefined)?'done ':'')+(idx===state.index?'current':'')+'">'+id+'</button>';
    }).join(''):'';
    app.innerHTML=`<div class="bar row spread"><strong>${listening?'Listening':'Reading'}</strong><span id="timer" class="timer"></span><span id="count" class="muted"></span></div>
    <p id="storage" class="notice" ${saveFailed?'':'hidden'}>เบราว์เซอร์บันทึกความคืบหน้าไม่ได้ ควรเปิดหน้านี้ไว้จนส่งคำตอบ</p>
    <div class="layout"><article class="card"><h2 lang="en">${partText(g)}</h2><p class="muted">${guide}</p>
    ${listening&&state.audioDone?'<p class="notice">เล่นเสียงครบแล้ว ตรวจคำตอบหรือกดจบ Listening เพื่อไปต่อได้</p>':''}
    ${listening&&!state.audioDone?`<div class="audio"><div class="row"><button data-act="play" ${playing?'disabled':''}>${exam?'เล่นเสียงต่อ':'เล่นเสียงข้อนี้'}</button>
    ${!exam?`<label>ความเร็ว <select id="rate">${[.75,.9,1,1.1,1.25].map(r=>`<option value="${r}" ${r===practiceRate?'selected':''}>${r}×</option>`).join('')}</select></label><button data-act="stop">หยุดเสียง</button>`:''}</div>
    ${!exam && (state.index<last || pageQuestions.at(-1)!==g.qs.at(-1))?'<button data-act="next">ถัดไป →</button>':''}
    <p id="audio-status" role="status" class="muted">${playing?'กำลังเล่นเสียง…':exam?'กดเพื่อเริ่มหรือเล่นต่อจากกลุ่มข้อปัจจุบัน':'กดเล่นเพื่อฟังบทเสียงและคำถาม'}</p>${exam?'<progress id="slot" max="1" value="0" aria-label="ความคืบหน้าเสียงกลุ่มนี้"></progress>':''}</div>`:''}
    ${context(g)}<div class="${g.docs?'split':''}">${g.docs?'<div>'+makeDoc(g)+'</div>':''}<div>${pageQuestions.map(q=>question(q,g.p)).join('')}</div></div>
    <div class="row spread foot">${navigable?`<div class="row"><button data-act="prev" ${state.index===first && pageQuestions[0]===g.qs[0]?'disabled':''}>ก่อนหน้า</button><button data-act="next" ${state.index===last && pageQuestions.at(-1)===g.qs.at(-1)?'disabled':''}>ถัดไป</button></div>`:(state.index<last ? `<button data-act="exam-next">${g.qs.length>1?'กลุ่มถัดไป':'ถัดไป'} →</button>` : '')}
    <button class="primary" data-act="finish">${listening?'จบ Listening':'ส่งคำตอบ'}</button></div></article>
    <aside class="card"><strong>ข้อ ${g.qs[0].id}${g.qs.length>1?'–'+g.qs.at(-1).id:''}</strong>${nav?'<div class="nav" aria-label="เลือกกลุ่มข้อ">'+nav+'</div>':'<p class="muted">ตอบได้ระหว่างฟังและช่วงเว้นจังหวะ</p>'}
    ${listening?`<button data-act="recover-audio">เริ่มระบบเสียงใหม่</button><div class="setting"><label for="voice">เสียงภาษาอังกฤษ</label><select id="voice" ${playing?'disabled':''}>${voiceOptions(state.voice)}</select></div>`:''}</aside></div>`;
    updateHud();
}
function updateHud(){
    const el=document.getElementById('timer'), count=document.getElementById('count');
    if(!el||!state)return;
    const listening=state.phase==='listening', elapsed=sec(listening?state.lStart:state.rStart);
    const left=limits[state.phase]-elapsed;
    el.textContent=left<=0?'เกินเวลา '+clock(-left):'เหลือ '+clock(left);
    el.classList.toggle('late',left<=0);
    const total=Object.keys(state.answers).filter(id=>listening?Number(id)<=100:Number(id)>100).length;
    count.textContent='ตอบแล้ว '+total+' / 100';
}
let lastCancel = -Infinity;
function clearEngine(force=false){
    if(!supported)return;
    if(force || synth.pending || synth.speaking || synth.paused){
        synth.cancel();
        lastCancel=performance.now();
    }
    if(synth.paused)synth.resume();
}
async function say(text, token, speaker=0){
    for(let attempt=0;attempt<2;attempt++){
        const wait=180-(performance.now()-lastCancel);
        if(wait>0)await sleep(wait);
        if(token!==generation || !supported)return false;
        if(synth.paused)synth.resume();
        const ok=await speakOnce(text,token,speaker,attempt>0);
        if(ok || token!==generation)return ok;
        clearEngine(true);
    }
    return false;
}
function speakOnce(text, token, speaker, fallback){
    return new Promise(resolve=>{
        if(!supported||token!==generation){resolve(false);return;}
        const utterance=new SpeechSynthesisUtterance(text);
        const all=voices(), selected=all.find(v=>v.voiceURI===(state?.voice||preferenceVoice));
        const primary=selected||all.find(v=>v.lang==='en-US')||all[0];
        const alternatives=all.filter(v=>v.voiceURI!==primary?.voiceURI);
        const voice=speaker===1?(alternatives.find(v=>v.lang!==primary?.lang)||alternatives[0]||primary):primary;
        if(voice&&!fallback){utterance.voice=voice;utterance.lang=voice.lang;}else utterance.lang='en-US';
        utterance.rate=state?.mode==='practice'?practiceRate:1;
        let settled=false;
        const finish=ok=>{
            if(settled)return;
            settled=true;clearTimeout(speechTimer);activeSpeech=null;resolve(ok&&token===generation);
        };
        activeSpeech={utterance,finish};
        utterance.onend=()=>finish(true);
        utterance.onerror=()=>finish(false);
        speechTimer=setTimeout(()=>finish(false),4000);
        utterance.onstart=()=>{
            if(settled)return;
            clearTimeout(speechTimer);
            speechTimer=setTimeout(()=>finish(false),Math.max(18000,text.length*180));
        };
        try{synth.speak(utterance);}catch{finish(false);}
    });
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function stop(){
    generation++;playing=false;
    if(reviewButton){reviewButton.textContent='ฟังอีกครั้ง';reviewButton.setAttribute('aria-pressed','false');reviewButton=null;}
    if(activeSpeech)activeSpeech.finish(false);
    clearEngine();
}
function speechLines(g){
    const first=g.qs[0], number=q=>['Number '+q.id,0,580];
    if(g.p<3){
        const parts=[number(first)];
        if(g.p===2)parts.push([first.q,0,680]);
        first.o.forEach((o,i)=>parts.push([letters[i],0,580],[o,g.p===2?1:0,820]));
        return parts;
    }
    return [['Questions '+first.id+' through '+g.qs.at(-1).id+' refer to the following '+(g.p===3?'conversation':'talk')+(g.visual?' and graphic.':'.'),0,650],
        ...g.audio.map((line,i)=>[line,g.p===3?i%2:0,400]),...g.qs.flatMap(q=>[number(q),[q.q,0,4600]])];
}
function listeningLines(g){
    const questions=practiceQuestions(g);
    if(questions.length===g.qs.length)return speechLines(g);
    const lines=speechLines(g);
    const start=lines.findIndex(([text])=>text==='Number '+questions[0].id);
    return (state.questionIndex || 0)===0 ? lines.slice(0,start+2) : lines.slice(start,start+2);
}
function slotSeconds(g){
    if(g.p===1)return 24;
    if(g.p===2)return 16;
    return g.p===3?94:93.4;
}
async function runListening(){
    if(!supported||playing||state?.phase!=='listening'||state.audioDone)return;
    if(state.index>=groupCountListening)return;
    const token=++generation;
    const exam=state.mode==='exam';
    playing=true;render();
    while(token===generation&&state.phase==='listening'){
        const g=current(), started=Date.now(), slot=slotSeconds(g)*1000;
        let failed=false;
        for(const [line, speaker, answerPause] of listeningLines(g)){
            if(!await say(line,token,speaker)){failed=true;break;}
            await sleep(answerPause);
            if(token!==generation)return;
        }
        if(token!==generation)return;
        if(failed){playing=false;render();document.getElementById('audio-status').textContent='เล่นเสียงไม่ได้ ลองเลือกเสียงภาษาอังกฤษอื่นแล้วกดเล่นต่อ';return;}
        if(!exam){playing=false;render();return;}
        const end=Math.max(started+slot,Date.now()+1800);
        while(token===generation&&Date.now()<end){
            const progress=document.getElementById('slot');
            if(progress)progress.value=Math.min(1,(Date.now()-started)/slot);
            const status=document.getElementById('audio-status');
            if(status)status.textContent='ช่วงตอบคำถาม · กลุ่มถัดไปใน '+Math.ceil((end-Date.now())/1000)+' วิ';
            await sleep(200);
        }
        if(token!==generation)return;
        if(state.index===groupCountListening-1){playing=false;state.audioDone=true;save();render();return;}
        state.index++;save();render();window.scrollTo(0,0);
    }
}
function completeListening(){
    stop();state.lEnd=Date.now();state.phase='transition';save();render();window.scrollTo(0,0);
}
function navigate(index,questionIndex=0){
    stop();state.index=index;state.questionIndex=questionIndex;save();render();window.scrollTo(0,0);
}
function correct(q){return state.answers[q.id]===q.a;}
function results(){
    const qs=groups.flatMap(g=>g.qs), l=qs.slice(0,100).filter(correct).length, r=qs.slice(100).filter(correct).length;
    const lt=sec(state.lStart,state.lEnd),rt=sec(state.rStart,state.rEnd);
    const timeCard=(name,score,t,limit)=>`<div><strong>${name} · ${score} / 100</strong>${stamp(t)}<br>เกินเวลา ${stamp(Math.max(0,t-limit))}</div>`;
    app.innerHTML=`<section class="card hero"><h1>ผลการซ้อมสอบ</h1><div class="stats">
    <div><strong>${l+r} / 200</strong>คะแนนดิบ · ${((l+r)/2).toFixed(1)}%<br>เวลารวม ${stamp(lt+rt)}<br>เกินเวลารวม ${stamp(Math.max(0,lt-2700)+Math.max(0,rt-4500))}</div>
    ${timeCard('Listening',l,lt,2700)}${timeCard('Reading',r,rt,4500)}</div><p>เว้นคำตอบ ${qs.filter(q=>state.answers[q.id]===undefined).length} ข้อ · รายงานคะแนนตามจำนวนข้อที่ตอบถูก</p>
    <div class="row">${names.slice(1).map((_,i)=>{const part=groups.filter(g=>g.p===i+1).flatMap(g=>g.qs);return '<button data-act="part" data-idx="'+(i+1)+'">Part '+(i+1)+' · '+part.filter(correct).length+'/'+part.length+'</button>';}).join('')}</div></section>
    <section id="review-area"><div class="row spread"><h2>เฉลยพร้อมคำอธิบาย</h2><button data-act="reset">ทำชุดนี้ใหม่</button></div>
    <div class="row filters"><label for="filter">แสดงข้อ</label><select id="filter"><option value="all">ทั้งหมด</option><option value="wrong">ผิดหรือยังไม่ได้ตอบ</option><option value="correct">ตอบถูก</option>${names.slice(1).map((n,i)=>'<option value="'+(i+1)+'">Part '+(i+1)+' · '+n+'</option>').join('')}</select><button data-act="expand">เปิดเฉลยที่แสดงทั้งหมด</button></div>
    <div id="reviews"></div></section>`;
    document.getElementById('filter').value=filter;
    renderReviews();
}
function renderReviews(){
    stop();
    const target=document.getElementById('reviews');
    target.innerHTML=groups.map(g=>{
        if(/^\d$/.test(filter)&&g.p!==Number(filter))return '';
        const visible=g.qs.filter(q=>filter==='correct'?correct(q):filter==='wrong'?!correct(q):true);
        if(!visible.length)return '';
        const id=g.qs[0].id;
        const transcript=g.audio?'<div class="paper" lang="en">'+g.audio.map((s,i)=>html((g.p===3?'Speaker '+((i%2)+1)+': ':'')+s)).join('<br>')+'</div>':'';
        const allOk=visible.every(q=>correct(q));
        return `<details class="card review ${allOk?'ok':'bad'}"><summary><span class="tag" aria-hidden="true">${allOk?'✓':'✗'}</span>ข้อ ${visible.map(q=>q.id).join(', ')} · ${partText(g)} · ถูก ${visible.filter(correct).length}/${visible.length}</summary>
        ${context(g)}${makeDoc(g)}${transcript}
        ${g.p<5?`<button data-act="review-audio" data-idx="${id}">ฟังเสียงอีกครั้ง</button><span class="muted" id="review-status-${id}" role="status"></span>`:''}
        ${visible.map(q=>{
            const picked=state.answers[q.id], yours=picked===undefined?'เว้นคำตอบ':letters[picked]+' · '+html(q.o[picked]);
            return `<div class="q"><p lang="en">${q.id}. ${html(q.q)}</p><ol type="A" lang="en">${q.o.map(o=>'<li>'+html(o)+'</li>').join('')}</ol>
            <div class="answerkey"><div class="${correct(q)?'good right':picked===undefined?'':'wrong miss'}"><b>${correct(q)?'✓ ถูก':'✗ ผิด'}</b> · คำตอบของคุณ · ${yours}</div><div class="good right"><b>เฉลย ${letters[q.a]}</b> · ${html(q.o[q.a])}</div><p>${html(q.why)}</p></div></div>`;
        }).join('')}</details>`;
    }).join('')||'<p class="card">ไม่มีข้อในตัวกรองนี้</p>';
}
app.addEventListener('toggle',e=>{
    if(reviewButton && !e.target.open && e.target.contains(reviewButton))stop();
},true);
async function reviewAudio(id){
    const button=app.querySelector('[data-act="review-audio"][data-idx="'+id+'"]');
    const wasActive=button===reviewButton;
    stop();
    if(wasActive||!supported)return;
    reviewButton=button;button.textContent='หยุดเสียง';button.setAttribute('aria-pressed','true');
    const token=generation, status=document.getElementById('review-status-'+id);
    status.textContent='';
    for(const [line,speaker,pause] of speechLines(groups.find(g=>g.qs[0].id===id))){
        if(!await say(line,token,speaker)){if(token===generation)status.textContent='เล่นเสียงไม่ได้';break;}
        await sleep(Math.min(pause,1000));
        if(token!==generation)return;
    }
    if(token===generation)stop();
}
app.addEventListener('click',async event=>{
    const button=event.target.closest('[data-act]');
    if(!button)return;
    const action=button.dataset.act;
    const idx=Number(button.dataset.idx);
    if(action==='sample'){
        stop();const token=++generation;
        const ok=await say('This is a sample of the English listening audio. Select the best answer for each question.',token);
        const status=document.getElementById('speech-home');
        if(status&&token===generation)status.textContent=ok?'ทดสอบเสียงเรียบร้อย':'เล่นเสียงไม่ได้ ลองเลือกเสียงภาษาอังกฤษอื่นหรือเปิดไฟล์ในเบราว์เซอร์อีกตัว';
    }
    if(action==='start'){
        stop();
        state={mode:document.getElementById('mode').value,voice:preferenceVoice,phase:'listening',lStart:Date.now(),index:0,answers:{}};
        save();render();
        if(state.mode==='exam')runListening();
    }
    if(action==='recover-audio'){
        stop();clearEngine(true);render();
        if(!state.audioDone)runListening();
    }
    if(action==='play')runListening();
    if(action==='stop'){stop();render();}
    if(action==='prev')movePage(-1);
    if(action==='exam-next' && state.phase==='listening' && state.mode==='exam' && !state.audioDone && state.index<groupCountListening-1){
        navigate(state.index+1);
        runListening();
    }
    if(action==='next')movePage(1);
    if(action==='jump')navigate(idx);
    if(action==='finish'){
        const bounds=state.phase==='listening'?[1,100]:[101,200];
        const unanswered=100-Object.keys(state.answers).filter(id=>id>=bounds[0]&&id<=bounds[1]).length;
        const prompt=(unanswered?'ยังเว้น '+unanswered+' ข้อ\n':'')+(state.phase==='listening'?'ยืนยันจบ Listening?':'ยืนยันส่งคำตอบและเปิดเฉลย?');
        if(!window.confirm(prompt))return;
        if(state.phase==='listening'){completeListening();return;}
        stop();state.rEnd=Date.now();state.phase='result';save();render();window.scrollTo(0,0);
    }
    if(action==='read'){
        Object.assign(state,{phase:'reading',questionIndex:0,rStart:Date.now(),index:groupCountListening});save();render();window.scrollTo(0,0);
    }
    if(action==='part'){
        filter=String(idx);document.getElementById('filter').value=filter;renderReviews();
        document.getElementById('review-area').scrollIntoView();
    }
    if(action==='expand'){
        const list=[...app.querySelectorAll('.review')], anyClosed=list.some(d=>!d.open);
        list.forEach(d=>d.open=anyClosed);
        button.textContent=anyClosed?'ปิดเฉลยทั้งหมด':'เปิดเฉลยที่แสดงทั้งหมด';
    }
    if(action==='review-audio')reviewAudio(idx);
    if(action==='reset'&&window.confirm('เริ่มรอบใหม่และล้างคำตอบรอบก่อน?')){
        stop();state=null;filter='all';save();render();window.scrollTo(0,0);
    }
});
app.addEventListener('change',event=>{
    const input=event.target;
    if(input.id==='voice'){
        if(state){state.voice=input.value;save();}else preferenceVoice=input.value;
    }
    if(input.id==='rate')practiceRate=Number(input.value);
    if(input.id==='filter'){filter=input.value;renderReviews();}
    if(input.matches('input[type=radio]')){
        state.answers[Number(input.name.slice(1))]=Number(input.value);
        save();updateHud();
        const active=app.querySelector('.nav .current');
        if(active)active.classList.toggle('done',current().qs.every(q=>state.answers[q.id]!==undefined));
    }
});
if(supported)synth.addEventListener('voiceschanged',()=>{
    const select=document.getElementById('voice');
    if(select)select.innerHTML=voiceOptions(state?.voice||preferenceVoice);
});
window.addEventListener('pagehide',stop);
window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    stop();
    try{state=JSON.parse(localStorage.getItem(key));}catch{}
    render();
});
setInterval(updateHud,300);
render();
