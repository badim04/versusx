// Renders every cover and asks the dev server to save it (only works locally with --dev).
import { renderCover, COVER_IDS } from '/versusx/covers3d.js';

const only = new URLSearchParams(location.search).get('only');
const save = new URLSearchParams(location.search).has('save');
window.coverStatus = {};
for (const id of only ? only.split(',') : COVER_IDS) {
  try {
    const cv = await renderCover(id);
    const url = cv.toDataURL('image/jpeg', 0.86);
    const fig = document.createElement('figure');
    fig.innerHTML = `<img alt="${id}" src="${url}"><figcaption>${id}</figcaption>`;
    document.getElementById('grid').appendChild(fig);
    if (save) window.coverStatus[id] = (await fetch(`/dev/cover/${id}`, { method: 'POST', body: url })).status;
    else window.coverStatus[id] = 'rendered';
  } catch (e) {
    window.coverStatus[id] = 'error: ' + e.message;
    console.error(id, e);
  }
}
window.coverDone = true;
