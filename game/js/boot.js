'use strict';

if (Math.abs(innerWidth - innerHeight) / Math.max(innerWidth, innerHeight) < .13) {
  canvas.width = canvas.height = 1080;
  $('resolution').value = '1080x1080';
} else if (innerHeight > innerWidth) {
  canvas.width = 1080;
  canvas.height = 1920;
  $('resolution').value = '1080x1920';
}
initTactics();
setupEditor();
redesignWorkspace();
makeGround();
preset(2);
document.body.classList.add('collapsed');
$('togglePanel').setAttribute('aria-expanded', 'false');
register();
requestAnimationFrame(loop);
