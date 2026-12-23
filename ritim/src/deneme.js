// Deneme sürümünün menüsünde tema gezdirme.
import { game } from './main.js';
import { THEMES } from './themes.js';

const KEY = 'geon-ritim-plus-theme', $ = (id) => document.getElementById(id);
let at = 0;
try { at = Math.max(0, THEMES.findIndex((t) => t.id === localStorage.getItem(KEY))); } catch { /* depolama kapalı */ }
function show(d = 0) {
  at = (at + d + THEMES.length) % THEMES.length;
  game.setTheme(THEMES[at].id); $('tName').textContent = THEMES[at].name;
  try { localStorage.setItem(KEY, THEMES[at].id); } catch { /* depolama kapalı */ }
}
game.onMenuArrow = show;
$('prevT').onclick = () => show(-1);
$('nextT').onclick = () => show(1);
show();
