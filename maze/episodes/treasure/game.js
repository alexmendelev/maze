import { makeSoundscape } from '../brook/soundscape.js';
import { checkLock, landmarks, makeHintClock, newRound, nextHint, symbols, turnRing, validRound } from './treasure.js';
import { episodeProgress } from '../progress.js';

const $ = id => document.getElementById(id);
const scene = $('scene');
const help = $('help-dialog');
const light = $('lantern-light');
const water = $('well-shimmer');
const glint = $('glint');
const lock = $('lock-assembly');
const soundButton = $('sound');
const storageKey = 'moonlight-treasure-lock-v1';
const progress = episodeProgress('treasure');
const soundKey = 'moonlit-brook-sound';
const soundscape = makeSoundscape();
soundscape.setScene({ blocked: false, current: {} });

const signs = [
  { x: 18.4, y: 66.8, source: 'lantern' },
  { x: 32.8, y: 73.7, source: 'lantern' },
  { x: 73, y: 45.4, source: 'well' },
  { x: 86, y: 44.7, source: 'well' },
];
const instructions = {
  lantern: 'געו בפנס שבמרכז הקרחת.',
  well: 'הסתכלו על הסימנים באור. עכשיו געו במים שבבאר.',
  lock: 'סובבו את הטבעות עד שהסימנים יתאימו לפי הסדר, ואז לחצו על המנעול.',
};

function loadRound() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    if (value?.runId === progress.runId && validRound(value)) return value;
  } catch {
    // Play with a fresh lock if storage is unavailable.
  }
  return newRound();
}

let round = loadRound();
let searching = false;
let glintTimeout;
let soundEnabled = false;
let soundAllowed = true;
try { soundAllowed = localStorage.getItem(soundKey) !== 'off'; } catch { /* Use the default. */ }

const hintClock = makeHintClock(signalHint);
const icon = name => '<i class="ph ph-' + name + '" aria-hidden="true"></i>';
const say = message => { $('status').textContent = message; };

function save() {
  if (!progress.canSave()) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ...round, runId: progress.runId }));
  } catch { /* Keep playing. */ }
}

function place(element, { x, y, w, h }) {
  element.style.setProperty('--x', x + '%');
  element.style.setProperty('--y', y + '%');
  if (w && h) {
    element.style.setProperty('--w', w + '%');
    element.style.setProperty('--h', h + '%');
  }
}

const spots = ['lantern', 'well'].map(source => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'spot';
  button.dataset.spot = source;
  button.setAttribute('aria-label', source === 'lantern' ? 'להאיר עם הפנס' : 'לבדוק את מי הבאר');
  place(button, landmarks[source]);
  button.addEventListener('click', () => discover(source));
  $('hotspots').append(button);
  return button;
});

for (const [x, y, delay] of [[12,44,-2],[26,52,-5],[44,42,-3],[70,55,-6],[89,39,-4],[81,62,-1],[8,80,-4],[96,77,-2]]) {
  const firefly = document.createElement('i');
  firefly.className = 'firefly';
  place(firefly, { x, y });
  firefly.style.setProperty('--delay', delay + 's');
  $('fireflies').append(firefly);
}

const signElements = signs.map((point, index) => {
  const mark = document.createElement('span');
  mark.className = 'sign';
  mark.dataset.source = point.source;
  mark.dataset.number = index + 1;
  place(mark, point);
  $('signs').append(mark);
  return mark;
});

const notes = signs.map((point, index) => {
  const note = document.createElement('span');
  note.className = 'clue-slot';
  note.dataset.source = point.source;
  note.dataset.number = index + 1;
  $('clue-row').append(note);
  return note;
});

const rings = signs.map((point, index) => {
  const ring = document.createElement('button');
  ring.type = 'button';
  ring.className = 'ring';
  ring.dataset.source = point.source;
  ring.dataset.number = index + 1;
  ring.addEventListener('click', () => spin(index));
  $('rings').append(ring);
  return ring;
});

function syncClock() {
  hintClock.update(searching && !round.won && !document.hidden && !help.open);
}

function clearHint() {
  clearTimeout(glintTimeout);
  glint.hidden = true;
}

function signalHint() {
  clearHint();
  const point = landmarks[nextHint(round)];
  place(glint, point);
  glint.hidden = false;
  $('spoken-clue').textContent = 'כדאי לבדוק את ' + point.name + '.';
  glintTimeout = setTimeout(clearHint, 2500);
}

function animate(element, attribute) {
  element.removeAttribute(attribute);
  void element.offsetWidth;
  element.setAttribute(attribute, '');
}

function render() {
  scene.toggleAttribute('data-lit', round.lantern);
  scene.toggleAttribute('data-open', round.won);
  light.hidden = !round.lantern;
  water.hidden = !round.well;
  for (const [index, { source }] of signs.entries()) {
    const shown = round[source];
    const clue = symbols[round.code[index]];
    signElements[index].hidden = !shown;
    signElements[index].innerHTML = shown ? icon(clue.icon) : '';
    notes[index].toggleAttribute('data-found', shown);
    notes[index].setAttribute('aria-label', shown ? (index + 1) + ', ' + clue.name : 'סימן ' + (index + 1) + ' טרם התגלה');
    notes[index].innerHTML = shown ? icon(clue.icon) : '<span aria-hidden="true">·</span>';
    const ringSymbol = symbols[round.rings[index]];
    rings[index].innerHTML = icon(ringSymbol ? ringSymbol.icon : 'dot-outline');
    rings[index].setAttribute('aria-label', 'טבעת ' + (index + 1) + ', ' + (ringSymbol?.name ?? 'ריקה') + '. לחצו כדי לסובב.');
    rings[index].disabled = round.won;
  }
  for (const spot of spots) spot.disabled = round.won;
  $('stone-open').disabled = round.won;
  $('treasure').hidden = !round.won;
  $('replay').hidden = !round.won;
  $('objective-title').textContent = round.won ? 'מצאתם את אוצר הירח!' : 'פתחו את מנעול האבן';
  $('objective-text').textContent = round.won ? 'האור והמים גילו את סדר הסימנים.' : 'ארבעה סימנים מסתתרים בקרחת.';
}

function showNextStep() {
  if (round.won) say('לוח האבן זז והתיבה נפתחה.');
  else if (!round.lantern && round.well) say('השתקפו שני סימנים במים. געו גם בפנס.');
  else say(instructions[nextHint(round)]);
}

function discover(source) {
  if (round.won || help.open) return;
  searching = true;
  if (!round[source]) {
    round[source] = true;
    clearHint();
    hintClock.reset();
    save();
    render();
    const heard = signs.flatMap((point, index) => point.source === source ? [(index + 1) + ', ' + symbols[round.code[index]].name] : []);
    $('spoken-clue').textContent = heard.join('. ');
    soundscape.chime(source === 'lantern' ? [330, 494] : [392, 587]);
  }
  animate(source === 'lantern' ? light : water, 'data-sweep');
  for (const [index, point] of signs.entries()) {
    if (point.source === source) animate(signElements[index], 'data-reveal');
  }
  showNextStep();
  syncClock();
}

function spin(index) {
  if (round.won || help.open) return;
  searching = true;
  round = turnRing(round, index);
  save();
  render();
  animate(rings[index], 'data-turned');
  if (round.lantern && round.well && round.rings.every(value => value !== null)) {
    say('כשארבע הטבעות מתאימות לרמזים, לחצו על המנעול.');
  } else showNextStep();
  syncClock();
}

$('stone-open').addEventListener('click', () => {
  if (round.won || help.open) return;
  searching = true;
  const result = checkLock(round);
  if (result === 'open') {
    round.won = true;
    progress.award();
    clearHint();
    hintClock.reset();
    save();
    render();
    showNextStep();
    soundscape.chime([392, 494, 587, 784]);
    $('replay').focus({ preventScroll: true });
  } else if (result === 'wrong') {
    animate(lock, 'data-shake');
    say('המנעול עדיין סגור. בדקו את סדר ארבעת הסימנים.');
    soundscape.chime([196]);
  } else if (result === 'empty') {
    say('סובבו כל אחת מארבע הטבעות.');
  } else showNextStep();
  syncClock();
});

$('help').addEventListener('click', () => { help.showModal(); syncClock(); });
help.addEventListener('close', syncClock);
$('replay').addEventListener('click', () => {
  round = newRound(round);
  searching = false;
  hintClock.reset();
  clearHint();
  lock.removeAttribute('data-shake');
  light.removeAttribute('data-sweep');
  water.removeAttribute('data-sweep');
  for (const ring of rings) ring.removeAttribute('data-turned');
  $('spoken-clue').textContent = '';
  save();
  render();
  showNextStep();
  spots[0].focus({ preventScroll: true });
});

function setSound(enabled) {
  soundEnabled = enabled;
  soundscape.setEnabled(enabled);
  soundButton.setAttribute('aria-pressed', String(enabled));
  soundButton.setAttribute('aria-label', enabled ? 'השתקת צלילים' : 'הפעלת צלילים');
  soundButton.innerHTML = icon(enabled ? 'speaker-high' : 'speaker-slash');
}

soundButton.addEventListener('click', () => {
  soundAllowed = !soundEnabled;
  try { localStorage.setItem(soundKey, soundAllowed ? 'on' : 'off'); } catch { /* Apply on this page. */ }
  setSound(soundAllowed);
});
document.querySelector('.app').addEventListener('click', event => {
  if (!soundAllowed || event.target.closest('#sound')) return;
  if (soundEnabled) soundscape.resume();
  else setSound(true);
}, { capture: true });
document.addEventListener('visibilitychange', () => {
  syncClock();
  soundscape.visibilityChanged();
});

if (round.won) progress.award();
render();
showNextStep();
save();
