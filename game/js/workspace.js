'use strict';

const filmLibrary = [
  {story:STORY_FILM,shots:FILM_SHOTS,create:()=>new CinematicStory()},
  ...PLANNED_EPISODES.map(story=>({story,shots:story.scenes,create:()=>new CinematicStory(story,story.scenes,plannedEpisodeFrame)}))
];
const filmBookmarks=new Map();
const episodeLabel=story=>'ตอนที่ '+story.episode+' · '+story.title;
let battlePlayback;
let filmResolution = '1920x1080';
let filmSpeed = 1;

function setupLauncher() {
  $('openBattle').onclick = () => selectWorkspace('battle');
  $('openLibrary').onclick = () => selectWorkspace('films');
  $('libraryBack').onclick = () => selectWorkspace('home');
  for (const {story,shots} of filmLibrary) {
    const card = storyElement('button');
    card.type = 'button';
    card.dataset.film = story.id;
    card.append(storyElement('strong',null,episodeLabel(story)),
      storyElement('span',null,storyTimeLabel(story.duration)+' นาที · '+
        (story.storyboard?'บทฉากดำ':'ภาพยนตร์')+' · '+shots.length+' ฉาก'));
    card.onclick = () => selectWorkspace(story.id);
    $('filmChoices').append(card);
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

function showModeMenu(library) {
  $('menuTitle').textContent = library ? STORY_FILM.series : 'Mass Battle';
  $('launcher').classList.toggle('episode-library',library);
  $('modeChoices').hidden = library;
  $('libraryBack').hidden = !library;
  $('filmChoices').hidden = !library;
  document.title = 'Mass Battle · SimVerse';
  (library ? $('filmChoices').firstElementChild : $('openBattle')).focus();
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
  if (!entry && !['home','films','battle'].includes(target)) throw Error('ไม่มีโหมดหรือภาพยนตร์นี้');
  if (target === (menuPage || (filmMode ? storyPlayer.story.id : 'battle'))) return;
  if (filmMode) {
    filmResolution = $('resolution').value;
    filmSpeed = speed;
  } else flushArmyEdit();
  running = false;
  recordingPrepared = false;
  last = acc = 0;
  stopStoryScore();
  battleAudio.reset(seed);
  setCaptureClean(false);
  hideUI(false);
  brush = gesture = null;
  pointers.clear();
  keys.clear();
  menuPage = target === 'home' || target === 'films' ? target : null;
  document.body.classList.toggle('choosing-mode', !!menuPage);
  $('launcher').hidden = !menuPage;
  if (menuPage) showModeMenu(menuPage === 'films');
  else if (entry) openFilm(entry);
  else openBattleWorkspace();
  refreshStudioControls();
}
