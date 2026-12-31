import '../../src/style.css';
import { startBrowser } from '../../src/application/index.ts';
import { stages, prepare } from './stages.js';
const id = new URLSearchParams(location.search).get('at');
const entry = stages.find((row) => row.id === id);
const menu = '/tools/review/';
if (!entry) location.replace(menu);
else {
  document.title = entry.name + ' · 剧情验收';
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
      e.preventDefault();
      location.assign(menu);
    }
  });
  startBrowser({ trial: prepare(id) });
}
