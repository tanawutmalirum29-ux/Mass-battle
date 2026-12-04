'use strict';

// Start in a stable film frame, including the very first loading frame.
// A portrait phone can deliberately choose a portrait export afterwards.
canvas.width = 1920;
canvas.height = 1080;
$('resolution').value = '1920x1080';
initTactics();
setupEditor();
redesignWorkspace();
makeGround();
setupStoryWorkspace();
enterStoryFilm();
document.body.classList.add('collapsed');
$('togglePanel').setAttribute('aria-expanded', 'false');
register();
requestAnimationFrame(loop);
