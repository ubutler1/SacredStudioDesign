'use strict';
// One accessible close-up for the gallery and each generated painting page.
module.exports = `<dialog id="painting-closeup" class="studio-closeup" aria-labelledby="closeup-title">
<div class="studio-closeup-bar"><div class="studio-closeup-heading"><h2 id="closeup-title"></h2><p id="closeup-hint" hidden>Swipe or scroll to explore.</p></div><div class="studio-closeup-controls">
<button type="button" id="closeup-zoom" aria-controls="closeup-stage">Zoom in</button>
<button type="button" id="closeup-close" aria-label="Close enlarged painting" autofocus>Close ×</button></div></div>
<div class="studio-closeup-body">
<div id="closeup-stage" class="studio-closeup-stage studio-artwork-surface" role="region" aria-label="Painting detail" aria-describedby="closeup-hint" tabindex="-1"><img id="closeup-image" data-studio-artwork draggable="false" alt=""></div>
<div class="studio-closeup-feedback"><p id="closeup-status" role="status"></p><button type="button" id="closeup-retry" hidden>Retry image</button></div>
</div></dialog>`;
