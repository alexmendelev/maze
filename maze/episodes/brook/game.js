import { act, cases, describeFlowers, explanation, flow, newCase, shuffleCases, sides, solved } from './puzzle.js';
import { makeEffects, scenePoints } from './effects.js';
import { makeSoundscape } from './soundscape.js';
import { episodeProgress } from '../progress.js';

const $ = (id) => document.getElementById(id);
const scene = $('scene');
const world = $('world');
const detail = $('detail');
const help = $('help-dialog');
const clearLog = $('clear-log');
const mobile = matchMedia('(max-width: 720px)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const rescueOnly = new URLSearchParams(location.search).get('episode') === 'rescue';
const progress = episodeProgress('brook');
const storageKey = rescueOnly ? 'moonlit-brook-rescue-v1' : 'moonlit-brook-v1';
const expectedCases = rescueOnly ? ['rescue'] : cases;
const newOrder = last => rescueOnly ? ['rescue'] : shuffleCases(last);
const soundKey = 'moonlit-brook-sound';
const soundscape = makeSoundscape();

const spots = [
  { id:'left', name:'שער המים השמאלי', short:'שער שמאל', gate:true },
  { id:'right', name:'שער המים הימני', short:'שער ימין', gate:true },
  { id:'flowers', name:'פרחי הלילה', short:'פרחים', icon:'flower-lotus' },
];
const icons = (name) => '<i class="ph ph-' + name + '" aria-hidden="true"></i>';
const sluice = '<span class="sluice" aria-hidden="true"><span class="sluice-panel"></span></span>';
const graphic = spot => spot.gate ? sluice : icons(spot.icon);
const chooseSide = () => sides[Math.floor(Math.random() * sides.length)];
const validCase = (state) => cases.includes(state?.kind) && sides.includes(state.target)
  && typeof state.blocked === 'boolean' && sides.every(side => typeof state.gates?.[side] === 'boolean');

function load() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey));
    if (value && value.runId === progress.runId && Array.isArray(value.order) && Number.isInteger(value.index) && validCase(value.state)
      && value.order[value.index] === value.state.kind) {
      const legacy = !rescueOnly && value.order.length === cases.length - 1 && !value.order.includes('rescue');
      const order = legacy ? [...value.order, 'rescue'] : value.order;
      if (order.length === expectedCases.length && expectedCases.every(kind => order.includes(kind))) {
        return { ...value, order };
      }
    }
  } catch {
    // The game can run in a browser with storage disabled.
  }
  const order = newOrder();
  return { order, index: 0, state: newCase(order[0], chooseSide()), inspected: [] };
}

const session = load();
let state = session.state;
let seen = new Set(Array.isArray(session.inspected) ? session.inspected : []);
let focus = null;
let timer = 0;
let positionFrame = 0;
let completed = session.completed === true || solved(state);
let celebrationShown = completed;
let soundEnabled = false;
let soundAllowed = true;
try {
  soundAllowed = localStorage.getItem(soundKey) !== 'off';
} catch {
  // The speaker control also works without storage.
}
let sceneSize = 1;
let current = flow(state);
const controls = new Map();

function save() {
  if (!progress.canSave()) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify({ ...session, runId: progress.runId, state, completed, inspected: [...seen] }));
  } catch {
    // The current scene remains interactive.
  }
}

function button(type, spot) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = type === 'hotspot' ? (spot.gate ? 'gate-hit' : 'flower-hit') : 'object-button';
  element.dataset.spot = spot.id;
  element.setAttribute('aria-label', spot.name);
  if (type === 'object') {
    element.innerHTML = graphic(spot) + '<span>' + spot.short + '</span><span class="seen" hidden>' + icons('check') + '</span>';
  }
  if (spot.gate) {
    element.setAttribute('aria-pressed', 'false');
    element.addEventListener('click', () => operate(spot.id));
  } else {
    element.setAttribute('aria-expanded', 'false');
    element.setAttribute('aria-controls', 'detail');
    element.addEventListener('click', () => select(spot.id));
  }
  return element;
}

for (const spot of spots) {
  const marker = button('hotspot', spot);
  const quick = button('object', spot);
  $('hotspots').append(marker);
  $('objects').append(quick);
  controls.set(spot.id, { marker, quick });
}

function pointFor(spot) {
  if (spot !== 'flowers') return scenePoints[spot];
  return scenePoints[state.target === 'left' ? 'leftFlowers' : 'rightFlowers'];
}

const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
function camera() {
  const width = scene.clientWidth;
  const height = scene.clientHeight;
  const size = Math.max(width, height);
  const closeUp = focus && !mobile.matches;
  const point = closeUp ? pointFor(focus) : { x: .5, y: mobile.matches ? .55 : .52 };
  const zoom = closeUp ? 1.28 : 1;
  const side = size * zoom;
  sceneSize = Math.max(1, side);
  let left = clamp(width / 2 - point.x * side, width - side, 0);
  if (mobile.matches && state.kind !== 'rescue') {
    const flowerX = pointFor('flowers').x * side;
    const flowerMargin = Math.min(40, width * .13);
    const gateMargin = Math.min(26, width * .09);
    const minLeft = Math.max(width - side, gateMargin - scenePoints.left.x * side);
    const maxLeft = Math.min(0, width - gateMargin - scenePoints.right.x * side);
    if (minLeft <= maxLeft) {
      left = clamp(clamp(left, flowerMargin - flowerX, width - flowerMargin - flowerX), minLeft, maxLeft);
    }
  }
  const framing = closeUp ? .55 : .5;
  const top = clamp(height * framing - point.y * side, height - side, 0);
  world.style.width = world.style.height = size + 'px';
  world.style.transform = 'translate(' + left + 'px,' + top + 'px) scale(' + zoom + ')';
  for (const [id, { marker }] of controls) {
    const p = pointFor(id);
    marker.style.left = (p.x * 100) + '%';
    marker.style.top = (p.y * 100) + '%';
  }
  $('wide-view').hidden = !focus;
  trackDetail();
}

function placeDetail() {
  if (!focus || detail.hidden) return;
  const stage = scene.getBoundingClientRect();
  const mark = controls.get(focus).marker.getBoundingClientRect();
  const width = detail.offsetWidth;
  const height = detail.offsetHeight;
  const anchorX = mark.left + mark.width / 2 - stage.left - scene.clientLeft;
  const markTop = mark.top - stage.top - scene.clientTop;
  const markBottom = markTop + mark.height;
  const margin = 9;
  const gap = 13;
  const above = markTop - gap - margin;
  const below = scene.clientHeight - markBottom - gap - margin;
  const onTop = above >= height || above >= below;
  const left = clamp(anchorX - width / 2, margin, Math.max(margin, scene.clientWidth - width - margin));
  const top = clamp(onTop ? markTop - gap - height : markBottom + gap, margin, Math.max(margin, scene.clientHeight - height - margin));
  detail.dataset.side = onTop ? 'above' : 'below';
  detail.style.left = left + 'px';
  detail.style.top = top + 'px';
  detail.style.setProperty('--tip-x', clamp(anchorX - left, 15, Math.max(15, width - 15)) + 'px');
}

function trackDetail() {
  cancelAnimationFrame(positionFrame);
  if (!focus || detail.hidden) return;
  placeDetail();
  if (reduced.matches) return;
  const until = performance.now() + 700;
  function follow(time) {
    placeDetail();
    if (time < until) positionFrame = requestAnimationFrame(follow);
  }
  positionFrame = requestAnimationFrame(follow);
}

function readout(text, symbol = 'eye') {
  $('readout').innerHTML = icons(symbol) + '<span>' + text + '</span>';
}

function updateCoach() {
  const rescue = state.kind === 'rescue';
  const showFlowers = !rescue && session.index === 0 && !completed && !seen.has('flowers');
  controls.get('flowers').quick.toggleAttribute('data-guide', showFlowers);
  if (rescue) {
    $('case-instruction').textContent = 'הזרם מטלטל את העלה של הצפרדע. הרגיעו את המים כדי שתוכל לקפוץ לגדה.';
    if (!completed) updateWaterHint();
  } else if (showFlowers) {
    $('case-instruction').textContent = 'התחילו בפרחים כדי לגלות איזו ערוגה צריכה מים.';
    readout('לחצו על הפרחים כדי להתחיל', 'flower-lotus');
  } else if (state.blocked) {
    $('case-instruction').textContent = 'לחצו על הענף שבתעלה כדי לפנות לזרם את הדרך.';
    updateWaterHint();
  } else if (!completed) {
    $('case-instruction').textContent = 'בדקו לאן זורמים המים ושנו את הזרימה כדי שתגיע לערוגת פרחי הלילה.';
    readout('לחצו על שער כדי לפתוח או לסגור אותו');
  }
}

function setObjectState() {
  clearLog.hidden = !state.blocked;
  for (const spot of spots) {
    const { id } = spot;
    const { marker, quick } = controls.get(id);
    for (const button of [marker, quick]) {
      if (spot.gate) {
        button.toggleAttribute('data-open', state.gates[id]);
        button.setAttribute('aria-pressed', String(state.gates[id]));
      } else {
        button.hidden = state.kind === 'rescue';
        button.setAttribute('aria-expanded', String(focus === id));
      }
    }
    quick.querySelector('.seen').hidden = !seen.has(id);
  }
}

function setCaseNumber() {
  $('case-count').querySelector('strong').textContent = session.index + 1;
  $('case-total').textContent = session.order.length;
  $('case-count').hidden = rescueOnly;
  const rescue = state.kind === 'rescue';
  $('case-title').textContent = rescue ? 'הצילו את הצפרדע' : 'החזירו מים לפרחי הלילה';
  $('case-icon').className = rescue ? 'ph ph-paw-print' : 'ph ph-drop-half-bottom';
}

function updateFlowerDetail() {
  $('observation').textContent = describeFlowers(state, celebrationShown);
}

function select(spot) {
  if (help.open || state.kind === 'rescue') return;
  if (focus === spot) {
    overview();
    return;
  }
  focus = spot;
  seen.add(spot);
  setObjectState();
  updateCoach();
  updateFlowerDetail();
  detail.hidden = false;
  camera();
  detail.focus({ preventScroll: true });
  save();
}

function overview({ restoreFocus = true } = {}) {
  const previous = focus;
  focus = null;
  detail.hidden = true;
  setObjectState();
  camera();
  if (previous && restoreFocus) controls.get(previous).marker.focus({ preventScroll: true });
}

function syncSoundscape() {
  soundscape.setScene({ current, blocked: state.blocked, rescue: state.kind === 'rescue' });
}

function setSound(enabled) {
  soundEnabled = enabled;
  soundscape.setEnabled(enabled);
  const label = enabled ? 'השתקת צלילים' : 'הפעלת צלילים';
  $('sound').setAttribute('aria-pressed', String(enabled));
  $('sound').setAttribute('aria-label', label);
  $('sound').title = label;
  $('sound').innerHTML = icons(enabled ? 'speaker-high' : 'speaker-slash');
}

function showSuccess() {
  celebrationShown = true;
  const rescue = state.kind === 'rescue';
  updateCoach();
  $('case-intro').hidden = true;
  $('success').hidden = false;
  $('next-case').hidden = false;
  $('success-title').textContent = rescue ? 'הצפרדע הגיעה לגדה!' : 'פרחי הלילה נפתחו!';
  $('success-icon').innerHTML = icons(rescue ? 'heart' : 'flower-lotus');
  $('resolution').textContent = explanation(state);
  $('next-case').textContent = session.index === session.order.length - 1 ? 'לשחק שוב' : 'מקרה חדש';
  if (focus === 'flowers') {
    updateFlowerDetail();
    placeDetail();
  }
  if (rescue) readout('הצפרדע בטוחה על הגדה', 'heart');
  else if (solved(state)) readout('המים הגיעו. פרחי הלילה נפתחו!', 'flower-lotus');
  else updateWaterHint();
  if (rescue) soundscape.croak();
  else soundscape.chime([392, 494, 587, 784]);
}

function updateWaterHint() {
  if (state.kind === 'rescue') {
    if (celebrationShown) readout('הצפרדע בטוחה על הגדה', 'heart');
    else if (completed) readout('הצפרדע קופצת לגדה…', 'paw-print');
    else if (current.left && current.right) readout('העלה מיטלטל בזרם', 'paw-print');
    else readout('המים עדיין זורמים דרך שער אחד', 'drop-half-bottom');
  } else if (state.blocked) readout('המים נעצרים בענף. לחצו עליו כדי להזיז אותו.', 'drop-half-bottom');
  else if (current.left && current.right) readout('המים מתפצלים לשתי התעלות', 'drop-half-bottom');
  else if (current.left || current.right) readout('המים זורמים בתעלה ' + (current.left ? 'השמאלית' : 'הימנית'), 'drop-half-bottom');
  else readout('המים הגיעו עד לשערים', 'drop-half-bottom');
}

function operate(spot) {
  if (help.open) return;
  const updated = act(state, spot);
  if (updated === state) return;
  const moveFocus = document.activeElement === clearLog;
  state = updated;
  current = flow(state);
  syncSoundscape();
  seen.add(spot);
  const justCompleted = !completed && solved(state);
  completed ||= justCompleted;
  if (focus) overview({ restoreFocus: false });
  else setObjectState();
  if (moveFocus && !state.blocked) scene.focus({ preventScroll: true });
  updateCoach();
  save();
  if (justCompleted) {
    progress.award();
    if (state.kind === 'rescue') updateWaterHint();
    else readout('המים בדרך לערוגה…', 'drop-half-bottom');
    timer = setTimeout(showSuccess, reduced.matches ? 0 : 850);
    return;
  }
  updateWaterHint();
  soundscape.chime([294, 392]);
}

const logPosition = scenePoints.log;
clearLog.style.left = logPosition.x * 100 + '%';
clearLog.style.top = logPosition.y * 100 + '%';
clearLog.style.setProperty('--log-angle', logPosition.angle + 'rad');
clearLog.addEventListener('click', () => operate('log'));

$('next-case').addEventListener('click', () => {
  clearTimeout(timer);
  if (session.index === session.order.length - 1) {
    session.order = newOrder(state.kind);
    session.index = 0;
  } else session.index++;
  state = newCase(session.order[session.index], chooseSide());
  current = flow(state);
  syncSoundscape();
  completed = false;
  celebrationShown = false;
  seen = new Set();
  $('success').hidden = true;
  $('next-case').hidden = true;
  $('case-intro').hidden = false;
  updateCoach();
  overview();
  setCaseNumber();
  save();
});

$('close-detail').addEventListener('click', overview);
$('wide-view').addEventListener('click', overview);
scene.addEventListener('click', (event) => {
  if (focus && !event.target.closest('button,#detail')) overview();
});
mobile.addEventListener('change', camera);
$('sound').addEventListener('click', () => {
  soundAllowed = !soundEnabled;
  try {
    localStorage.setItem(soundKey, soundAllowed ? 'on' : 'off');
  } catch {
    // The choice still applies to the current page.
  }
  setSound(soundAllowed);
});
document.querySelector('.app').addEventListener('click', event => {
  if (!soundAllowed || event.target.closest('#sound')) return;
  if (!soundEnabled) setSound(true);
  else soundscape.resume();
}, { capture: true });
document.addEventListener('visibilitychange', soundscape.visibilityChanged);
$('help').addEventListener('click', () => { overview(); help.showModal(); });
$('close-help').addEventListener('click', () => help.close());
$('back-to-scene').addEventListener('click', () => help.close());
help.addEventListener('click', (event) => { if (event.target === help) help.close(); });
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !help.open && focus) overview();
});

setCaseNumber();
setObjectState();
syncSoundscape();
if (celebrationShown) {
  progress.award();
  showSuccess();
}
else updateCoach();
makeEffects($('effects'), () => ({
  current,
  blocked: state.blocked,
  target: state.target,
  rescue: state.kind === 'rescue',
  rescued: completed,
  gates: state.gates,
  frogMinRatio: mobile.matches ? 68 / sceneSize : 0,
  bloom: state.kind !== 'rescue' && celebrationShown,
}), $('clearing'));
new ResizeObserver(camera).observe(scene);
camera();
save();
