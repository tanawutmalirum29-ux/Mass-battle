'use strict';

// Start the battle with the same orientation and practice armies as the editor.
if (Math.abs(innerWidth - innerHeight) / Math.max(innerWidth, innerHeight) < .13) canvas.width = canvas.height = 1080;
else if (innerHeight > innerWidth) { canvas.width = 1080; canvas.height = 1920; }
$('resolution').value = `${canvas.width}x${canvas.height}`;
initTactics();
setupEditor();
redesignWorkspace();
makeGround();
preset(2);
document.body.classList.add('collapsed');
$('togglePanel').setAttribute('aria-expanded', 'false');
setupLauncher();
register();
globalThis.massPerf?.setup();
requestAnimationFrame(loop);
