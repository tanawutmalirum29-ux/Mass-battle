'use strict';

// Same cue list drives the offline voice lab and the movie. Sound effects are
// not speech. IDs include the exact authored text and timing to reject stale packs.

const STORY_VOICE_DIRECTIONS=Object.freeze({
  neutral:'พูดเป็นธรรมชาติ เว้นช่องให้คู่สนทนา',
  warm:'อ่อนโยน มีความเอาใจใส่ ไม่เร่ง',
  question:'ถามอย่างเป็นธรรมชาติ มีจังหวะรอฟังคำตอบ',
  urgent:'รีบแต่พูดชัด มีแรงกดดัน ไม่ตะโกนทุกคำ',
  firm:'หนักแน่น มั่นคง ออกคำสั่งให้เข้าใจง่าย',
  concern:'กังวล เก็บความกลัวไว้ในเสียง หยุดคิดเล็กน้อย',
  relief:'โล่งใจ ค่อยผ่อนแรงเมื่อปลอดภัย',
  sorrow:'เศร้าและกลั้นอารมณ์ เว้นจังหวะหายใจ',
  tender:'ใกล้ชิด พูดเบาลงอย่างอ่อนโยน',
  wonder:'ประหลาดใจ ตั้งใจฟังสิ่งที่ยังไม่เข้าใจ'
});
// The premiere already has actor blocking/delivery. Refine individual dramatic
// beats without changing text, shot durations, or the authored knocking cues.
const STORY_VOICE_BEATS=Object.freeze({
  23:'concern',29:'tender',36:'urgent',40:'firm',74:'concern',82:'concern',
  123:'urgent',131:'tender',160:'concern',168:'warm',181:'relief',
  188:'urgent',196:'urgent',213:'relief',224:'relief',231:'concern',
  247:'concern',272:'relief',281:'sorrow',290:'tender',301:'firm',
  314.78:'tender',322:'wonder',327:'tender'
});
const STORY_VOICE_CAST=Object.freeze({
  'มะลิ':'leda','สาย':'achernar','เดช':'iapetus','อัคริน':'orus','มาลินี':'kore',
  'ศรัณย์':'iapetus','คราม':'orus','ริน':'puck','ธาม':'iapetus','พิม':'achernar',
  'เมฆ':'puck','ป้าแป้น':'kore','ยายอุ่น':'achernar','ฝ้าย':'leda',
  'ทหารคลังเสบียง':'orus','ช่างขนมปัง':'puck','แม่เมฆ':'kore'
});
function storyBoardDelivery(text,description) {
  if(/ตะโกน|รีบ|อันตราย|น้ำกำลัง|จะท่วม|ไม่ทัน/.test(text+' '+description)&&/!|รีบ|ต้อง|เร็ว|หยุด|ช่วย/.test(text))return 'urgent';
  if(/โล่งใจ|ปลอดภัยแล้ว|ดีใจ|หัวเราะ|ยิ้ม/.test(description))return 'relief';
  if(/ร้องไห้|เสียใจ|สูญเสีย|กลั้นน้ำตา/.test(description))return 'sorrow';
  if(/กลัว|กังวล|ไม่ไหว|เจ็บ|ยังไม่รู้/.test(text))return 'concern';
  if(/ไหม|หรือ|ใช่ไหม|อย่างไร|ที่ไหน|ทำไม|หรือเปล่า|\?/.test(text))return 'question';
  if(/ลูก|แม่จ๋า|พ่อจ๋า|ขอบใจ|ขอบคุณ/.test(text))return 'tender';
  if(/ขอให้|ต้อง|ห้าม|จง|อย่า/.test(text))return 'firm';
  return 'neutral';
}
// Pronunciation belongs to the audio input, never to the subtitle or cue key.
function storySpeechText(text,storyId){
  // The screenplay itself uses แกนล้อ; no spoken synonym may diverge from it.
  // Proper names can retain a phonetic spelling without changing their meaning.
  const spoken=text.replaceAll('ศรัณย์','สะรัน');
  // Read the longest name first so a replacement for the nickname cannot
  // fragment the full name. Captions and signed cue keys remain unchanged.
  return storyId?.startsWith('still-alive-')?
    spoken.replace(/ธีรวัฒน์|ธีร/gu,name=>name==='ธีรวัฒน์'?'ทีระวัด':'ทีระ'):spoken;
}
// The Studio voice protocol has a fixed mood list. Keep finer directions in
// the notes/lab and map them to native synthesis styles at the handoff.
const STORY_STUDIO_MOOD=Object.freeze({hush:'tender',restrained:'firm'});
function storyVoiceScript(story){
  const lines=storyVoiceLines(story).map(line=>{
    const actor=line.actor||storyVoiceIdentity(line.name);
    const mood=STORY_STUDIO_MOOD[line.delivery]||line.delivery;
    const delivery=Object.hasOwn(STORY_VOICE_DIRECTIONS,mood)?mood:'neutral';
    return {...line,actor,delivery,direction:line.direction||STORY_VOICE_DIRECTIONS[delivery],
      voice:line.voice||STORY_VOICE_CAST[actor]||''};
  });
  return {schema:1,episodeId:story.id,title:story.series+' · ตอน '+story.episode+' '+story.title,lines};
}
function storyVoiceStudioRead(){
  if(!filmMode||menuPage||running||recordingPrepared||storyVideo.local)throw Error('พักภาพยนตร์ก่อนพากย์');
  return storyVoiceScript(storyPlayer.story);
}
function storyVoiceStudioApply(pack){
  if(!filmMode||menuPage||running||recordingPrepared||storyVideo.local)throw Error('พักภาพยนตร์ก่อนใช้เสียงพากย์');
  const parsed=parseStoryVoicePack(pack,storyPlayer.story);
  if(parsed.clips.length!==storyVoiceLines(storyPlayer.story).length)throw Error('ชุดเสียงไม่ครบทั้งตอน');
  storyVoice.clear();storyVoice.pack=parsed;storyVoice.enabled=true;
  storyPlayer.forcePaint=true;updateStoryControls();
}

function storyVoiceLines(story) {
  if(story.scenes?.every(scene=>Array.isArray(scene.moments))) return story.scenes.flatMap(scene=>scene.moments.flatMap(beat=>{
    if(beat.readings)return beat.readings.map(line=>({...line,name:story.narrator,actor:story.narrator,
      speechText:storySpeechText(line.text,story.id),scene:scene.title,delivery:'warm',voice:'achernar',
      direction:'เล่าด้วยเสียงเดียว เว้นจังหวะหลังชื่อผู้พูดให้ผู้ฟังตามทัน'}));
    const subtitle=beat.subtitle;
    if(!subtitle)return [];
    return [{...subtitle,speechText:storySpeechText(subtitle.text,story.id),name:subtitle.speaker,
      delivery:storyBoardDelivery(subtitle.text,beat.description),
      ...(beat.voiceDirection?{scene:scene.label,...beat.voiceDirection}:{})}];
  }));
  const names=new Map([...story.cast,...(story.supportingCast||[])].map(a=>[a.id,a.name]));
  return FILM_DIALOGUE.map(([start,end,speaker,text,delivery])=>({start,end,speaker,text,speechText:storySpeechText(text),delivery:STORY_VOICE_BEATS[start]||delivery,name:names.get(speaker)||speaker}));
}
function storyVoiceKey(line){return JSON.stringify([line.start,line.end,line.speaker,line.text]);}
function storyVoiceIdentity(name){
  return ({'ราชาอัคริน':'อัคริน','ราชินีมาลินี':'มาลินี','แม่ทัพศรัณย์':'ศรัณย์','แม่ทัพคราม':'คราม','ทหารเหนือ':'เมฆ'})[name]||name;
}
const STORY_VOICE_MAX_BYTES=24*1024*1024;
function parseStoryVoicePack(pack,story) {
  if(!pack||pack.schema!==1||pack.episodeId!==story.id||!['makham','pizza'].includes(pack.engine)||!Array.isArray(pack.lines))
    throw Error('ชุดเสียงไม่ตรงกับตอนหรือรูปแบบที่รองรับ');
  const authored=storyVoiceLines(story), allowed=new Map(authored.map(l=>[storyVoiceKey(l),l]));
  if(!pack.lines.length||pack.lines.length>authored.length)throw Error('จำนวนประโยคเสียงไม่ถูกต้อง');
  const seen=new Set();let total=0;
  const clips=pack.lines.map(line=>{
    const key=storyVoiceKey(line),cue=allowed.get(key);
    if(!cue||seen.has(key)||line.sampleRate!==24000||typeof line.pcm!=='string'||
      line.pcm.length>1920000||!/^[A-Za-z0-9+/]*={0,2}$/.test(line.pcm))throw Error('ชุดเสียงไม่ตรงกับบทปัจจุบัน');
    seen.add(key);
    const raw=atob(line.pcm);
    if(!raw.length||raw.length%2||(total+=raw.length)>STORY_VOICE_MAX_BYTES)throw Error('ไฟล์เสียงไม่ถูกต้องหรือใหญ่เกินไป');
    const samples=new Float32Array(raw.length/2);
    for(let i=0;i<samples.length;i++){
      const value=raw.charCodeAt(2*i)|(raw.charCodeAt(2*i+1)<<8);
      samples[i]=(value>32767?value-65536:value)/32768;
    }
    return {...cue,key,samples};
  });
  return {episodeId:story.id,engine:pack.engine,clips:clips.sort((a,b)=>a.start-b.start)};
}

class StoryVoiceTrack {
  constructor(){this.pack=null;this.enabled=true;this.source=null;this.gain=null;this.filter=null;this.activeKey=null;this.rate=0;this.anchor=null;this.loading=0;this.buffers=new WeakMap();}
  get enabled(){return this._enabled;}
  set enabled(value){this._enabled=Boolean(value);this.syncFilmSpeech();}
  syncFilmSpeech(){filmFitSpeech(this._enabled&&this.pack?.episodeId===STORY_FILM.id?this.pack.clips:null);}
  stop(){
    if(this.source){try{this.source.stop();}catch{}try{this.source.disconnect();}catch{}}
    try{this.gain?.disconnect();}catch{}
    try{this.filter?.disconnect();}catch{}
    this.source=null;this.gain=null;this.filter=null;this.activeKey=null;this.anchor=null;
  }
  clear(){this.loading++;this.stop();this.pack=null;this.buffers=new WeakMap();this.syncFilmSpeech();}
  async load(file,story,canApply=()=>true){
    if(!file||file.size>36*1024*1024)throw Error('ชุดเสียงต้องมีขนาดไม่เกิน 36 MiB');
    const request=++this.loading;
    const parsed=parseStoryVoicePack(JSON.parse(await file.text()),story);
    if(request!==this.loading||!canApply())return false;
    this.stop();this.buffers=new WeakMap();this.pack=parsed;this.enabled=true;return true;
  }
  trackFor(story){
    if(this.pack?.episodeId===story.id)return this.pack;
    if(typeof GATE_DYEHOUSE_AUDIO==='undefined'||GATE_DYEHOUSE_AUDIO.episodeId!==story.id)return null;
    if(this.builtin===undefined){
      const encoded=new Map(GATE_DYEHOUSE_AUDIO.lines);
      const clips=storyVoiceLines(story).map(line=>{
        const key=storyVoiceKey(line);
        return {...line,key,mp3:encoded.get(key)};
      });
      // A script or timing edit must never play an older reading in its place.
      this.builtin=clips.length===encoded.size&&clips.every(clip=>clip.mp3)?
        {episodeId:story.id,engine:GATE_DYEHOUSE_AUDIO.engine,clips}:null;
    }
    return this.builtin;
  }
  narrationBuffer(context,clip){
    let cache=this.buffers.get(context);
    if(!cache){cache=new WeakMap();this.buffers.set(context,cache);}
    if(!cache.has(clip)){
      cache.set(clip,null);
      const bytes=Uint8Array.from(atob(clip.mp3),character=>character.charCodeAt(0));
      context.decodeAudioData(bytes.buffer).then(buffer=>cache.set(clip,buffer)).catch(()=>{this.decodeFailed=true;});
    }
    return cache.get(clip);
  }
  status(story){
    const track=this.trackFor(story);
    if(track&&track===this.builtin)return this.decodeFailed?'อุปกรณ์อ่านเสียงบรรยายไม่ได้ · นำเข้าชุดเสียง AI ได้':
      (this.enabled?'เปิด':'ปิด')+' · เสียงผู้บรรยายไทย · '+track.clips.length+' คิว';
    if(!track)return 'ยังไม่มีเสียงพากย์ของตอนนี้ · ชมพร้อมบทสนทนาบนภาพ หรือนำเข้าชุดเสียง';
    const total=storyVoiceLines(story).length,count=this.pack.clips.length;
    return (this.enabled?'เปิด':'ปิด')+' · '+this.pack.engine+' · '+count+'/'+total+' ประโยค'+(count<total?' · บางประโยคยังไม่มีเสียง':' · ครบทั้งตอน');
  }
  tick(story,time,playing,speed,context,mix){
    const track=this.trackFor(story);
    if(!this.enabled||!mix||context?.state!=='running'||!track||!(speed>0)){
      if(this.activeKey!==null)this.stop();return;
    }
    const clip=track.clips.find(c=>time>=c.start&&time<c.end);
    let buffer=null;
    if(track===this.builtin){
      if(clip)buffer=this.narrationBuffer(context,clip);
      const upcoming=track.clips.find(c=>c.start>time&&c.start-time<1.5);
      if(upcoming)this.narrationBuffer(context,upcoming);
    }
    if(!playing||!clip||(clip.mp3&&!buffer)){if(this.activeKey!==null)this.stop();return;}
    const duration=buffer?buffer.duration:clip.samples.length/24000;
    const fit=Math.max(1,duration/(clip.end-clip.start)),rate=fit*speed;
    const drift=this.anchor?Math.abs(time-(this.anchor.time+(context.currentTime-this.anchor.clock)*speed)):0;
    if(this.activeKey===clip.key&&this.rate===rate&&drift<.3)return;
    this.stop();this.activeKey=clip.key;this.rate=rate;this.anchor={time,clock:context.currentTime};
    const offset=(time-clip.start)*fit;
    if(offset>=duration)return;
    if(!buffer){
      let cache=this.buffers.get(context);
      if(!cache){cache=new WeakMap();this.buffers.set(context,cache);}
      buffer=cache.get(clip);
      if(!buffer){buffer=context.createBuffer(1,clip.samples.length,24000);buffer.getChannelData(0).set(clip.samples);cache.set(clip,buffer);}
    }
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;source.playbackRate.value=rate;
    gain.gain.value=.8*(clip.mixGain??1);
    // Fade at the real PCM edges; hard starts at a seek offset can otherwise
    // click loudly in both the speakers and the captured soundtrack.
    const now=context.currentTime,remaining=(duration-offset)/rate,fade=Math.min(.012,remaining/3),peak=gain.gain.value;
    if(gain.gain.setValueAtTime&&gain.gain.linearRampToValueAtTime){
      gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(peak,now+fade);
      gain.gain.setValueAtTime(peak,now+Math.max(fade,remaining-fade));gain.gain.linearRampToValueAtTime(0,now+remaining);
    }
    const filter=clip.channel==='archive'&&context.createBiquadFilter?context.createBiquadFilter():null;
    if(filter){
      filter.type='lowpass';filter.frequency.value=2450;filter.Q.value=.55;
      source.connect(filter);filter.connect(gain);
    }else source.connect(gain);
    gain.connect(mix);this.source=source;this.gain=gain;this.filter=filter;
    source.onended=()=>{if(this.source===source){
      source.disconnect();filter?.disconnect();gain.disconnect();this.source=null;this.gain=null;this.filter=null;
    }};
    source.start(0,offset);
  }
}
const storyVoice=new StoryVoiceTrack();
