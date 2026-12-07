// All inference and audio generation occur in this page, never in an API.
const $=id=>document.getElementById(id);
const episodes=await fetch('./screenplay.json').then(r=>{if(!r.ok)throw Error('Missing screenplay');return r.json();});
const identity=name=>({'ราชาอัคริน':'อัคริน','ราชินีมาลินี':'มาลินี','แม่ทัพศรัณย์':'ศรัณย์','แม่ทัพคราม':'คราม','ทหารเหนือ':'เมฆ'})[name]||name;
const base='./vendor/';
let model=null,engine=null,busy=false,cancel=false,lastAudio=null,playerURL=null,profiles={};
try{profiles=JSON.parse(localStorage.getItem('simverse-local-voice-cast-v1')||'{}')||{};}catch{}
function remember(){try{localStorage.setItem('simverse-local-voice-cast-v1',JSON.stringify(profiles));}catch{}}
function checked(response){if(!response.ok)throw Error('โหลดไฟล์ไม่ได้ '+response.status);return response;}
function script(url){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=url;s.onload=resolve;s.onerror=()=>reject(Error('โหลด ONNX Runtime ไม่ได้'));document.head.append(s);});}
async function loadMakham(){
  if(!globalThis.ort)await script(base+'makham/lib/ort.min.js');
  const ort=globalThis.ort;
  ort.env.wasm.wasmPaths=new URL(base+'makham/lib/',import.meta.url).href;
  ort.env.wasm.numThreads=1;
  const {G2P}=await import(base+'makham/g2p.js');
  const [config,dict,weights]=await Promise.all(['config.json','dict.json','paradee_thai_int8.onnx'].map((p,i)=>
    fetch(base+'makham/'+p).then(checked).then(r=>i===2?r.arrayBuffer():r.json())));
  const g2p=new G2P();g2p.setDictionary(dict);
  const session=await ort.InferenceSession.create(weights,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  return {speakers:['paradee-female'],release:()=>session.release(),async speak(text,options={}){
    let phones=g2p.convert(text),parts=[];
    while(phones.length){
      let n=phones.length>510?phones.lastIndexOf(' ',510):phones.length;if(n<=0)n=Math.min(510,phones.length);
      const chunk=phones.slice(0,n);phones=phones.slice(n).trim();
      const ids=[0,...Array.from(chunk).filter(c=>config.vocab[c]!==undefined).map(c=>config.vocab[c]),0];
      const input=new ort.Tensor('int64',BigInt64Array.from(ids.map(BigInt)),[1,ids.length]);
      const speed=new ort.Tensor('float32',Float32Array.of(options.speed||1),[1]);
      let results;
      try{results=await session.run({input_ids:input,speed});const tensor=results.waveform||results[session.outputNames[0]];parts.push(Float32Array.from(tensor.data));}
      finally{input.dispose?.();speed.dispose?.();if(results)for(const t of Object.values(results))t.dispose?.();}
    }
    const samples=new Float32Array(parts.reduce((n,p)=>n+p.length,0));let offset=0;
    for(const p of parts){samples.set(p,offset);offset+=p.length;}
    return {samples,sampleRate:config.sample_rate||24000};
  }};
}
async function loadPizza(){
  const {loadVoice}=await import(base+'pizza/index.js');
  return loadVoice('tha','text',{onProgress:p=>{$('status').textContent='Pizza · '+p.phase+(p.loaded?' · '+Math.round(p.loaded/1024/1024)+' MB':'');}});
}
async function loadEngine(which){
  if(model&&engine===which)return {speakers:[...model.speakers],loadMs:0};
  await releaseEngine();const start=performance.now();
  model=await (which==='makham'?loadMakham():loadPizza());engine=which;
  if(!model.speakers?.length){await releaseEngine();throw Error('โมเดลไม่มีรายการเสียง');}
  return {speakers:[...model.speakers],loadMs:performance.now()-start};
}
async function releaseEngine(){const old=model;model=null;engine=null;if(old)await old.release();}
function validateAudio(audio){
  if(audio.sampleRate!==24000||!audio.samples?.length||audio.samples.length>24e5)throw Error('ผลเสียงผิดรูปแบบ');
  let peak=0,sum=0;
  for(const x of audio.samples){if(!Number.isFinite(x))throw Error('โมเดลสร้างตัวอย่างเสียงไม่ถูกต้อง');peak=Math.max(peak,Math.abs(x));sum+=x*x;}
  const rms=Math.sqrt(sum/audio.samples.length);
  if(peak<.0001||rms<.00001)throw Error('โมเดลให้เสียงเงียบ');
  return {peak,rms,seconds:audio.samples.length/audio.sampleRate};
}
async function synthesize(text,speaker,speed=1){
  if(!model)throw Error('กรุณาโหลดโมเดลก่อน');
  if(!text.trim()||text.length>350||!model.speakers.includes(speaker))throw Error('บทพูดหรือเสียงไม่ถูกต้อง');
  const start=performance.now(),audio=await model.speak(text,{speaker,speed,take:0,seed:0,variety:0});
  const metrics=validateAudio(audio);
  return {...audio,...metrics,ms:performance.now()-start};
}
function pcm16(samples){const bytes=new Uint8Array(samples.length*2),view=new DataView(bytes.buffer);for(let i=0;i<samples.length;i++)view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);return bytes;}
function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
function wav(audio){
  const data=pcm16(audio.samples),out=new Uint8Array(44+data.length),v=new DataView(out.buffer);
  const put=(at,s)=>out.set(new TextEncoder().encode(s),at);
  put(0,'RIFF');v.setUint32(4,out.length-8,true);put(8,'WAVE');put(12,'fmt ');v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,audio.sampleRate,true);v.setUint32(28,audio.sampleRate*2,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,data.length,true);out.set(data,44);return out;
}
function download(bytes,name,type){
  const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function selectedEpisode(){return episodes.find(e=>e.id===$('episode').value);}
function speakers(){return [...(model?.speakers||[])].sort();}
function casting(name,preferred){
  const pool=speakers();if(!pool.length)throw Error('โหลดโมเดลก่อน');
  const key=engine+':'+identity(name);
  if(pool.includes(profiles[key]))return profiles[key];
  // Proposed first casting, editable in the lab. Six real voices are reused
  // for supporting roles; labels are not voice clones or verified age/gender.
  const suggested={'มะลิ':'leda','สาย':'achernar','เดช':'iapetus','อัคริน':'orus','มาลินี':'kore','ศรัณย์':'iapetus','คราม':'orus','ริน':'puck','ธาม':'iapetus','พิม':'achernar','เมฆ':'puck','ป้าแป้น':'kore','ยายอุ่น':'achernar','ฝ้าย':'leda','ทหารคลังเสบียง':'orus','ช่างขนมปัง':'puck'}[identity(name)];
  if(engine==='pizza'&&pool.includes(preferred))return preferred;
  if(engine==='pizza'&&pool.includes(suggested))return suggested;
  // Stable default, not a claim that arbitrary voice names match gender/age.
  let hash=2166136261;for(const c of identity(name))hash=Math.imul(hash^c.codePointAt(0),16777619);
  return pool[(hash>>>0)%pool.length];
}
function cueActor(cue){return cue.actor||identity(cue.name);}
function renderCasting(){
  $('casting').replaceChildren();if(!model)return;
  const roles=new Map(selectedEpisode().lines.map(cue=>[cueActor(cue),cue.voice]));
  for(const [name,preferred] of roles){
    const label=document.createElement('label'),select=document.createElement('select');label.textContent=name;
    for(const speaker of speakers())select.add(new Option(speaker,speaker));select.value=casting(name,preferred);
    select.onchange=()=>{profiles[engine+':'+name]=select.value;remember();};label.append(select);$('casting').append(label);
  }
}
function selectedCue(){return selectedEpisode()?.lines[Number($('episodeCue').value)];}
function renderEpisode(){
  const episode=selectedEpisode(),select=$('episodeCue');
  $('cuePreviewBlock').hidden=!episode?.lines.some(cue=>cue.direction);
  select.replaceChildren(...(episode?.lines||[]).map((cue,i)=>new Option(
    [cue.scene,cue.name,cue.text].filter(Boolean).join(' · '),String(i))));
  renderCue();renderCasting();refresh();
}
function renderCue(){const cue=selectedCue();$('cueNotes').textContent=cue?.direction||'';}
async function synthesizeCue(cue){
  const text=cue.speechText??cue.text,speaker=casting(cueActor(cue),cue.voice);
  const pace=cue.pace??1,pause=cue.pause??0;
  const islands=pause>0?text.split(/…+|\.{3,}/).map(t=>t.trim()).filter(Boolean):[];
  if(islands.length<2)return {...await synthesize(text,speaker,pace),speaker};
  const start=performance.now(),parts=[];
  for(const part of islands)parts.push(await synthesize(part,speaker,pace));
  const gap=Math.round(24000*pause),samples=new Float32Array(parts.reduce((n,p)=>n+p.samples.length,0)+gap*(parts.length-1));
  let at=0;
  for(const [i,part] of parts.entries()){
    samples.set(part.samples,at);
    // Five-millisecond ramps at an explicit dramatic pause prevent clicks.
    const n=Math.min(120,Math.floor(part.samples.length/2));
    for(let j=0;j<n;j++){
      if(i>0)samples[at+j]*=j/n;
      if(i<parts.length-1)samples[at+part.samples.length-1-j]*=j/n;
    }
    at+=part.samples.length+gap;
  }
  const audio={samples,sampleRate:24000};
  return {...audio,...validateAudio(audio),speaker,ms:performance.now()-start};
}
function refresh(){
  for(const id of ['engine','load','release','speaker','text','episode','episodeCue','generate','preview','cuePreview'])$(id).disabled=busy;
  $('preview').disabled=busy||!model;$('generate').disabled=busy||!model;$('release').disabled=busy||!model;
  for(const s of $('casting').querySelectorAll('select'))s.disabled=busy;
  $('wav').disabled=busy||!lastAudio;
  $('cuePreview').disabled=busy||!model||!selectedCue();
}
async function exclusive(task,out=$('status')){
  if(busy)return;busy=true;refresh();try{await task();}catch(e){out.textContent='เกิดข้อผิดพลาด: '+e.message;}finally{busy=false;refresh();}
}
function showAudio(audio){
  lastAudio=audio;$('player').pause();if(playerURL)URL.revokeObjectURL(playerURL);
  playerURL=URL.createObjectURL(new Blob([wav(audio)],{type:'audio/wav'}));$('player').src=playerURL;
  $('status').textContent=audio.seconds.toFixed(2)+' วินาที · สร้าง '+Math.round(audio.ms)+' ms · '+(audio.seconds*1000/Math.max(1,audio.ms)).toFixed(1)+'× real time';
}
async function makePack(episode,onProgress=()=>{}){
  const lines=[];let bytes=0;
  for(const cue of episode.lines){
    if(cancel)break;
    const audio=await synthesizeCue(cue),speaker=audio.speaker;
    const pcm=base64(pcm16(audio.samples));bytes+=pcm.length;if(bytes>32*1024*1024)throw Error('ชุดเสียงใหญ่เกินขีดจำกัด');
    lines.push({start:cue.start,end:cue.end,speaker:cue.speaker,text:cue.text,voice:speaker,sampleRate:24000,pcm});
    onProgress(lines.length,episode.lines.length,audio.seconds>cue.end-cue.start);
  }
  return {schema:1,episodeId:episode.id,engine,lines};
}
const groups=new Map();
for(const episode of episodes){
  const label=episode.series||'ประตูแห่งรุ่งอรุณ';
  if(!groups.has(label)){
    const group=document.createElement('optgroup');group.label=label;groups.set(label,group);$('episode').append(group);
  }
  groups.get(label).append(new Option('ตอน '+episode.episode+' · '+episode.title,episode.id));
}
$('episode').onchange=renderEpisode;$('episodeCue').onchange=renderCue;
$('cuePreview').onclick=()=>exclusive(async()=>showAudio(await synthesizeCue(selectedCue())));
$('load').onclick=()=>exclusive(async()=>{
  $('status').textContent='กำลังโหลดโมเดล...';
  const result=await loadEngine($('engine').value);$('speaker').replaceChildren(...result.speakers.map(s=>new Option(s,s)));renderCasting();
  $('status').textContent='พร้อม · '+result.speakers.length+' เสียง · โหลด '+Math.round(result.loadMs)+' ms';
});
$('engine').onchange=()=>exclusive(async()=>{await releaseEngine();$('speaker').replaceChildren();renderCasting();$('status').textContent='กดโหลดโมเดลที่เลือก';});
$('release').onclick=()=>exclusive(async()=>{await releaseEngine();$('speaker').replaceChildren();renderCasting();$('status').textContent='คืนหน่วยความจำโมเดลแล้ว';});
$('preview').onclick=()=>exclusive(async()=>showAudio(await synthesize($('text').value,$('speaker').value)));
$('wav').onclick=()=>{if(lastAudio)download(wav(lastAudio),'voice-sample.wav','audio/wav');};
$('cancel').onclick=()=>{cancel=true;$('cancel').disabled=true;};
$('generate').onclick=()=>exclusive(async()=>{
  cancel=false;$('cancel').disabled=false;$('player').pause();$('progress').value=0;let over=0;
  try{
    const pack=await makePack(selectedEpisode(),(done,total,tooLong)=>{if(tooLong)over++;$('progress').max=total;$('progress').value=done;$('batch').textContent=done+'/'+total+' ประโยค · '+over+' ประโยคยาวกว่าช่องเวลา';});
    if(cancel){$('batch').textContent+=' · ยกเลิก ไม่ส่งออกชุดไม่ครบ';return;}
    download(JSON.stringify(pack),pack.episodeId+'-'+pack.engine+'.json','application/json');
    $('batch').textContent+=' · ดาวน์โหลดชุดเสียงเรียบร้อย';
  }finally{$('cancel').disabled=true;}
},$('batch'));
window.addEventListener('pagehide',()=>{void releaseEngine();if(playerURL)URL.revokeObjectURL(playerURL);});
// Local browser smoke-test hook; no external data or permissions.
window.voiceLab={loadEngine,releaseEngine,synthesize,synthesizeCue,wav,episodes,makePack};
renderEpisode();
