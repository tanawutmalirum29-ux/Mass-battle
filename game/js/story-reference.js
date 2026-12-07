'use strict';

// Shot intervals are half-open. Hold the last millisecond of a reference
// take so even a slow frame cannot land on the next camera cut.
function storyShotLastTime(film) {
  return film.shots[film.shotIndex].end-.001;
}

function storyPlaybackEnded() {
  const film=storyPlayer.film;
  if(storyVideo.active)return storyVideo.done;
  return film.finished || (storyPlayer.referenceMode && film.time>=storyShotLastTime(film));
}

function seekStoryTimeline(value) {
  const film=storyPlayer.film;
  if(storyPlayer.referenceMode && Number.isFinite(Number(value))){
    value=Math.max(film.shots[film.shotIndex].start,Math.min(Number(value),storyShotLastTime(film)));
  }
  seekStoryFilm(value);
}

function storyJumpBounds() {
  const film=storyPlayer.film;
  return storyPlayer.referenceMode
    ?[film.shots[film.shotIndex].start,storyShotLastTime(film)]
    :[0,film.duration];
}

function canJumpStoryPlayback() {
  return !storyVideo.local&&!storyVideo.active&&!recordingPrepared;
}

function jumpStoryPlayback(seconds) {
  if(!canJumpStoryPlayback())return;
  const [min,max]=storyJumpBounds(),now=storyPlayer.film.time;
  const to=Math.max(min,Math.min(max,now+seconds));
  if(to!==now)seekStoryFilm(to,false,true);
}

function setStoryShotDebug(enabled) {
  if(!canJumpStoryPlayback())return;
  storyPlayer.shotDebug=enabled===true;
  storyPlayer.forcePaint=true;
  updateStoryControls();
}

function setStoryReferenceMode(enabled) {
  if(storyVideo.local)return;
  if(storyVideo.active){storyVideoEndTake();if(running)setPaused(true);}
  if (storyPlayer.referenceMode===enabled) return;
  if (enabled && running) setPaused(true);
  storyPlayer.referenceMode=enabled;
  renderStoryFilm();
  updateStoryControls();
  refreshStudioControls();
}

function storyReferenceVisible() {
  return storyPlayer.referenceMode||storyPlayer.shotDebug&&(storyVideo.active||storyVideo.enabled);
}

function drawStoryReference(g,story,frame) {
  const {width,height}=g.canvas;
  const font=Math.max(12,Math.round(Math.min(width,height)*.017));
  const pad=Math.round(font*.6),margin=pad*1.5,lineHeight=font*1.5;
  const maxWidth=Math.min(width*.40-pad*2,font*24);
  const ms=Math.floor(frame.time*1000);
  const time=storyTimeLabel(ms/1000)+'.'+String(ms%1000).padStart(3,'0');
  const heading='ฉาก '+frame.shot.number+'/'+frame.shot.total+' · '+time;
  const identity=story.series+' · '+episodeLabel(story);
  const label=frame.shot.label;
  g.save();
  g.setTransform(1,0,0,1,0,0);
  g.globalAlpha=1;
  const face=font+'px "Story Thai", system-ui, sans-serif';
  g.font='400 '+face;
  const details=[identity,label];
  if(frame.camera && frame.camera.label!==label) details.push(frame.camera.label);
  const lines=details.flatMap(line=>storyWrapText(g,line,maxWidth));
  const detailWidth=Math.max(...lines.map(line=>g.measureText(line).width));
  g.font='700 '+face;
  const boxWidth=Math.ceil(Math.min(maxWidth,Math.max(g.measureText(heading).width,detailWidth)))+pad*2;
  const left=width-margin-boxWidth;
  g.fillStyle='rgba(8,18,24,.84)';
  g.beginPath();g.roundRect(left,margin,boxWidth,pad*2+lineHeight*(1+lines.length),pad);g.fill();
  g.textAlign='left';g.textBaseline='middle';
  const x=left+pad,y=margin+pad+lineHeight/2;
  g.fillStyle='#f2d69b';g.fillText(heading,x,y,maxWidth);
  g.font='400 '+face;g.fillStyle='#f4f4ec';
  lines.forEach((line,i)=>g.fillText(line,x,y+(i+1)*lineHeight,maxWidth));
  g.restore();
}

function saveStorySnapshot() {
  const story=storyPlayer.story;
  if(storyPlayer.forcePaint || storyPlayer.lastPaint!==storyPlayer.film.time) renderStoryFilm();
  const frame=storyPlayer.frame;
  // Copy the painted frame and its identity together, before PNG encoding.
  // Playback, camera changes and a switch to another episode can then proceed.
  const photo=document.createElement('canvas');
  photo.width=canvas.width;photo.height=canvas.height;
  const g=photo.getContext('2d',{alpha:false});
  g.drawImage(canvas,0,0);
  // PNGs always have one reference badge, even when video debug is off.
  if(!storyReferenceVisible())drawStoryReference(g,story,frame);
  const shot=String(frame.shot.number).padStart(2,'0');
  const filename=story.id+'-ep'+story.episode+'-shot'+shot+'-'+Math.floor(frame.time*1000)+'ms.png';
  const status=$('storySnapshotStatus');
  photo.toBlob(blob=>{
    if(!blob){status.textContent='สร้างไฟล์ PNG ไม่สำเร็จ · ลองถ่ายอีกครั้ง';return;}
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;link.download=filename;
    document.body.append(link);
    try {link.click();status.textContent='ส่งภาพฉาก '+frame.shot.number+' ให้เบราว์เซอร์ดาวน์โหลดแล้ว';}
    finally {link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  },'image/png');
}
