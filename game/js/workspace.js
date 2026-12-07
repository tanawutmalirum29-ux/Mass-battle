'use strict';

const filmSeries = [{
  id:'series-gate-of-dawn', title:STORY_FILM.series,
  episodes:[
    {story:STORY_FILM,shots:FILM_SHOTS,create:()=>new CinematicStory()},
    ...PLANNED_EPISODES.map(story=>({story,shots:story.scenes,create:()=>new CinematicStory(story,story.scenes,plannedEpisodeFrame)}))
  ]
}];
filmSeries.push({id:'series-still-alive',title:DRAMA_PREVIEW_TITLE,episodes:DRAMA_PREVIEW_EPISODES.map(dramaFuneralEpisode).map(story=>({
  story,shots:story.scenes,create:()=>new CinematicStory(story,story.scenes,dramaFuneralFrame)
}))});
const filmLibrary = filmSeries.flatMap(series=>series.episodes);
const seriesForStory = story=>filmSeries.find(series=>series.episodes.some(entry=>entry.story===story));
const filmBookmarks=new Map();
const FILM_BOOKMARK_KEY='mass-battle-film-progress-v1';
try {
  const saved=JSON.parse(localStorage.getItem(FILM_BOOKMARK_KEY)||'{}');
  for(const {story} of filmLibrary){
    const time=saved?.[story.id];
    if(Number.isFinite(time)&&time>=0&&time<=story.duration)filmBookmarks.set(story.id,time);
  }
} catch { /* Private browsing can still keep progress during this visit. */ }
let filmBookmarkSavedAt=-Infinity;
function saveFilmProgress(force=false) {
  if(!filmMode||!storyPlayer.film)return;
  const time=storyPlayer.film.time;
  filmBookmarks.set(storyPlayer.story.id,time);
  if(!force&&Math.abs(time-filmBookmarkSavedAt)<5)return;
  filmBookmarkSavedAt=time;
  try { localStorage.setItem(FILM_BOOKMARK_KEY,JSON.stringify(Object.fromEntries(filmBookmarks))); } catch {}
}
const episodeLabel=story=>'ตอนที่ '+story.episode+' · '+story.title;
let battlePlayback;
let filmResolution = '1920x1080';
let filmSpeed = 1;

function setupLauncher() {
  $('openBattle').onclick = () => selectWorkspace('battle');
  $('openLibrary').onclick = () => selectWorkspace('films');
  $('libraryBack').onclick = () => selectWorkspace(menuPage==='films'?'home':'films');
  for (const series of filmSeries) {
    const complete=series.episodes.every(({story,shots})=>!story.storyboard||story.illustratedShots>=shots.length);
    const card = libraryCard(series.id,series.title,series.episodes.length+' ตอน · '+(complete?'ภาพยนตร์ครบทุกฉาก':'ภาพยนตร์และบทฉาก'));
    card.classList.add('series-card');
    card.dataset.series=series.id;
    card.append(storyElement('p','menu-card-description',series.episodes[0].story.synopsis||series.episodes[0].story.subtitle));
    $('seriesChoices').append(card);
  }
  const artwork = storyElement('canvas');
  artwork.id = 'menuArtwork'; artwork.width = 1280; artwork.height = 720;
  artwork.setAttribute('aria-hidden', 'true');
  $('launcher').prepend(artwork);
  drawFilmPicture(storyPlayer.film.sample(4), artwork.getContext('2d'), artwork.width, artwork.height);
}

function restoreCanvasSize(value) {
  const [w,h] = value.split('x').map(Number);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  $('resolution').value = value;
}

function libraryCard(target,title,detail) {
  const card=storyElement('button');
  card.type='button';
  card.append(storyElement('strong',null,title),storyElement('span',null,detail));
  card.onclick=()=>selectWorkspace(target);
  return card;
}

function showModeMenu(series) {
  const home=menuPage==='home';
  const artwork=$('menuArtwork'),preview=series?.episodes[0]||filmLibrary[0];
  if(artwork&&artwork.dataset.story!==preview.story.id){
    const sample=preview.create().sample(Math.min(4,preview.story.duration));
    drawFilmPicture(sample,artwork.getContext('2d'),artwork.width,artwork.height);
    artwork.dataset.story=preview.story.id;
  }
  $('menuTitle').textContent = series ? series.title : home ? 'Mass Battle' : 'เลือกเรื่อง';
  $('launcher').classList.toggle('episode-library',!!series);
  $('launcher').classList.toggle('series-library',menuPage==='films');
  $('menuEyebrow').textContent=series?'คลังภาพยนตร์ · '+series.episodes.length+' ตอน':home?'MASS BATTLE · CINEMA & SIMULATION':'คลังภาพยนตร์ · เลือกเรื่องที่อยากติดตาม';
  $('menuDescription').textContent=series?'เลือกดูตั้งแต่ต้น หรือกลับไปยังตอนที่ค้างไว้ · ทุกตอนเลือกฉากและตรวจภาพได้':home?'สร้างสนามรบของคุณ หรือเข้าไปอยู่ในเรื่องราวของผู้คนที่ต้องตัดสินใจ':'สองเรื่อง สองโลก · ดูต่อจากเวลาที่ค้างไว้ได้';
  $('modeChoices').hidden = !home;
  $('libraryBack').hidden = home;
  $('libraryBack').textContent = series ? '‹ กลับไปเลือกเรื่อง' : '‹ กลับหน้าแรก';
  $('seriesChoices').hidden = menuPage!=='films';
  $('filmChoices').hidden = !series;
  if(series){
    $('filmChoices').replaceChildren(...series.episodes.map(({story,shots})=>{
      const detail=storyTimeLabel(story.duration)+' นาที · '+(story.illustratedShots?(story.illustratedShots>=shots.length?'3D ครบทุกฉาก':'3D '+story.illustratedShots+' ฉาก · ที่เหลือเป็นบทฉากดำ'):story.storyboard?'บทฉากดำ':'ภาพยนตร์')+' · '+shots.length+' ฉาก';
      const card=libraryCard(story.id,episodeLabel(story),detail);
      card.dataset.film=story.id;
      card.append(storyElement('p','menu-card-description',story.synopsis||story.subtitle||''));
      const time=filmBookmarks.get(story.id)||0;
      if(time>0){
        const progress=storyElement('span','menu-progress');
        progress.setAttribute('aria-hidden','true');
        progress.style.setProperty('--watched',Math.min(100,time/story.duration*100)+'%');
        card.append(storyElement('span','menu-resume',time>=story.duration?'ดูครบแล้ว · เปิดดูอีกครั้ง':'ดูต่อที่ '+storyTimeLabel(time)),progress);
      }
      return card;
    }));
  }
  document.title = 'Mass Battle · SimVerse';
  (series ? $('filmChoices').firstElementChild : home ? $('openBattle') : $('seriesChoices').firstElementChild).focus();
}

function openFilm(entry) {
  if (!filmMode) {
    battlePlayback = {started, intro, resultElapsed, speed, panMode, resolution: $('resolution').value,
      editorOpen: document.body.classList.contains('editor-open')};
  }
  filmMode = true;
  intro = null;
  panMode = true;
  if (!$('storyUI') || storyPlayer.story.id !== entry.story.id) {
    if($('storyUI'))filmBookmarks.set(storyPlayer.story.id,storyPlayer.film.time);
    $('storyUI')?.remove();
    $('storyRestore')?.remove();
    storyPlayer.story = entry.story;
    storyPlayer.film = entry.create();
    storyPlayer.film.seek(filmBookmarks.get(entry.story.id)||0);
    storyPlayer.actor = entry.story.defaultActor || '';
    storyPlayer.camera = 'scripted';
    storyPlayer.forcePaint = true;
    storyPlayer.frozenReady = false;
    storyPlayer.cues = [];
    storyPlayer.frame = null;
    storyPlayer.lastSubtitle = '';
    storyPlayer.footContacts.clear();
    storyPlayer.panelOpen = false;
    setupStoryWorkspace();
  }
  document.body.classList.add('story-mode');
  document.body.classList.remove('editor-open');
  restoreCanvasSize(filmResolution);
  speed = filmSpeed;
  started = storyPlayer.film.time > 0;
  storyPlayer.lastAudioTime = storyPlayer.film.time;
  storyPlayer.scoreBeat = -1;
  $('game').setAttribute('aria-label', entry.story.series+' '+episodeLabel(entry.story));
  document.title = episodeLabel(entry.story) + ' · Mass Battle';
  renderStoryFilm();
  updateStoryControls();
  $('storyPlay').focus();
}

function openBattleWorkspace() {
  if (filmMode) {
    saveFilmProgress(true);
    filmMode = false;
    ({started, intro, resultElapsed, speed, panMode} = battlePlayback);
    restoreCanvasSize(battlePlayback.resolution);
    document.body.classList.toggle('editor-open', battlePlayback.editorOpen);
  }
  document.body.classList.remove('story-mode');
  document.title = 'Mass Battle · SimVerse';
  $('game').setAttribute('aria-label', 'สนามรบจำลองของทัพน้ำเงินและทัพแดง');
  $('quality').value = quality;
  updateButtons();
  render(1);
  $('togglePanel').focus();
}

function selectWorkspace(target) {
  const entry = filmLibrary.find(item => item.story.id === target);
  const series = filmSeries.find(item => item.id === target);
  if (!entry && !series && !['home','films','battle'].includes(target)) throw Error('ไม่มีโหมดหรือภาพยนตร์นี้');
  if (target === (menuPage || (filmMode ? storyPlayer.story.id : 'battle'))) return;
  if (filmMode) {
    saveFilmProgress(true);
    filmResolution = $('resolution').value;
    filmSpeed = speed;
    storyPlayer.referenceMode = false;
    storyVideoLeave();
  } else flushArmyEdit();
  running = false;
  recordingPrepared = false;
  last = acc = 0;
  storyVoice.stop();
  stopStoryScore();
  battleAudio.reset(seed);
  setCaptureClean(false);
  hideUI(false);
  brush = gesture = null;
  pointers.clear();
  keys.clear();
  menuPage = series || target === 'home' || target === 'films' ? target : null;
  document.body.classList.toggle('choosing-mode', !!menuPage);
  $('launcher').hidden = !menuPage;
  if (menuPage) showModeMenu(series);
  else if (entry) openFilm(entry);
  else openBattleWorkspace();
  refreshStudioControls();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveFilmProgress(true);});
window.addEventListener('pagehide',()=>saveFilmProgress(true));
