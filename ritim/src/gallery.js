// Tasarım seçme sayfası: kart ızgarası ve her dünyanın canlı, oynanabilir önizlemesi.
import { game } from './main.js';
import { THEMES } from './themes.js';

const $ = (id) => document.getElementById(id);
const label = (i) => (i ? `${i}. ` : '') + THEMES[i].name;
let at = 0;

$('cards').append(...[...THEMES.keys()].sort((a, b) => (a || 99) - (b || 99)).map((i) => {
  const t = THEMES[i], b = document.createElement('button'), img = new Image(), s = document.createElement('span');
  img.src = `thumbs/${t.id}.jpg`; img.alt = t.line; img.width = 960; img.height = 600;
  s.textContent = i ? label(i) : `Şimdiki: ${t.name}`;
  s.style.cssText = `background:${t.css.bg};color:${t.css.ink};font-family:${t.css.display},Outfit,sans-serif`;
  b.append(img, s); b.onclick = () => { location.hash = t.id; };
  return b;
}));

function route() {
  const i = THEMES.findIndex((t) => t.id === location.hash.slice(1));
  $('gallery').hidden = i >= 0; game.hold = i < 0;
  if (i < 0) { if (game.state !== 'menu') $('quit').click(); return; }
  at = i;
  if (game.state !== 'menu') $('quit').click();
  game.setTheme(THEMES[i].id);
  $('tName').textContent = label(i); $('tLine').textContent = THEMES[i].line;
}
const go = (d) => { location.hash = THEMES[(at + d + THEMES.length) % THEMES.length].id; };
game.onMenuArrow = (d) => { if (!game.hold) go(d); };
$('prevT').onclick = () => go(-1);
$('nextT').onclick = () => go(1);
$('allT').onclick = () => { location.hash = 'hepsi'; };
addEventListener('hashchange', route);
route();
