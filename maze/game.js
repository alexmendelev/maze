import { SIZE, TILE, START, REWARD, BONUS_REWARD, PLAYER_RADIUS, RIDDLE_REACH, route, bonuses, exit, episodeEntrances, isPath, markerPosition, blocked, canSee, pathTo } from './maze.js';
import { makeWorld, visibleMarker } from './world.js';
import { dealRiddles, restoreRiddles, questionsFor } from './riddles.js';
import { adventureScore, episodeComplete, episodes, leaderboard, newRunId, readSave, saveKey } from './adventure.js';

const $ = (selector, parent = document) => parent.querySelector(selector);
const view = $('#view');
const sceneLoading = $('#scene-loading');
const panel = $('#riddle-card');
const panelHome = panel.parentElement;
const panelNext = panel.nextElementSibling;
const mobileRiddle = $('#mobile-riddle');
const guide = $('#route-guide');
const dialog = $('#dialog');
const dialogContent = $('#dialog-content');
const markers = $('#world-markers');
const mapPanel = $('#map-panel');
const atlas = $('#map');
const mapCtx = atlas.getContext('2d');
const scoreboard = $('#scoreboard');
const scoreGain = $('#score-gain');
const letters = ['א', 'ב', 'ג', 'ד'];
const keys = new Set();
const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const compass = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
const compassShort = ['צ׳', 'צ״מז', 'מז׳', 'ד״מז', 'ד׳', 'ד״מע', 'מע׳', 'צ״מע'];
const icon = (name) => '<i class="ph ph-' + name + '" aria-hidden="true"></i>';
const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const stackedLayout = matchMedia('(max-width: 780px)');
const phoneLayout = matchMedia('(max-width: 620px), (pointer: coarse) and (max-height: 540px)');

const saved = readSave();
let runId = saved.runId || newRunId();
const solved = route.map((_, index) => saved.solved?.[index] === true);
const found = bonuses.map((_, index) => saved.found?.[index] === true);
const explored = new Set(Array.isArray(saved.explored) ? saved.explored : []);
const restoredPose = saved.player && ['x', 'z', 'yaw', 'pitch'].every(key => Number.isFinite(saved.player[key]))
  && !blocked(saved.player.x, saved.player.z, solved, 0.23);
const player = { ...(restoredPose ? saved.player : START), stride: 0 };
const hasMoved = Math.hypot(player.x - START.x, player.z - START.z) > 0.03
  || Math.abs(player.yaw - START.yaw) > 0.03 || Math.abs(player.pitch - START.pitch) > 0.03;
if (!solved[0]) {
  player.yaw = START.yaw;
  player.pitch = START.pitch;
}
let finished = saved.finished === true && solved.every(Boolean);
const showWelcome = saved.started !== true && !hasMoved && !solved.some(Boolean) && !found.some(Boolean);
let started = !showWelcome;
let soundEnabled = saved.sound === true;
let audio;
let activeRiddle = -1;
let activeBonus = -1;
let selection = -1;
let bonusSelection = -1;
let riddleDeal = restoreRiddles(saved.riddleDeal, solved.some(Boolean) || found.some(Boolean) || hasMoved);
let questions = questionsFor(riddleDeal);
let nearby = [];
let refreshUntil = 0;
let sceneDirty = true;
let texturesReady = false;
const world = makeWorld($('#world'), () => {
  texturesReady = true;
  sceneDirty = true;
});
let frameTime = performance.now();
let sceneTime = 0;
let drewWildlife = false;
let savedTime = frameTime;
let mapTime = 0;
let messageUntil = 0;
let activeTip = '';
let pointer = null;
let guideDestination = null;
let nextWaypoint = null;
let guideInstruction = '';
let previousScore;
let scoreGainTimer;

function announce(text) {
  $('#announcement').textContent = text;
}

function save() {
  try {
    const { x, z, yaw, pitch } = player;
    localStorage.setItem(saveKey, JSON.stringify({ solved, found, explored: [...explored], player: { x, z, yaw, pitch }, finished, sound: soundEnabled, riddleDeal, runId, started }));
  } catch {
    // The current trip stays playable if browser storage is unavailable.
  }
}

function scoreWord(value) {
  return value === 1 ? 'נקודה' : 'נקודות';
}

function getScore() {
  return adventureScore(solved, found, runId);
}

function updateProgress() {
  const count = solved.filter(Boolean).length;
  const score = getScore();
  $('#score').textContent = score;
  $('#score-unit').textContent = scoreWord(score);
  const { place } = leaderboard(score);
  $('#score-place').textContent = 'מקום ' + place;
  scoreboard.setAttribute('aria-label', score + ' ' + scoreWord(score) + ', מקום ' + place + ', פתיחת טבלת המובילים');
  if (previousScore !== undefined && score !== previousScore) {
    clearTimeout(scoreGainTimer);
    scoreGain.hidden = score < previousScore;
    if (score > previousScore) {
      scoreGain.textContent = '+' + (score - previousScore);
      scoreGainTimer = setTimeout(() => { scoreGain.hidden = true; }, 1600);
      $('#score-announcement').textContent = 'יש לכם ' + score + ' נקודות. אתם במקום ' + place + '.';
    } else $('#score-announcement').textContent = '';
  }
  previousScore = score;
  const progress = count + ' מתוך ' + route.length + ' סמלי דרך';
  $('#progress-count').textContent = progress;
  $('#mobile-progress').textContent = progress;
  $('#progress-fill').style.width = count * 25 + '%';
  document.querySelectorAll('.step').forEach((step, index) => {
    step.classList.toggle('done', index < route.length ? solved[index] : finished);
    step.classList.toggle('current', index === count && !finished);
    step.innerHTML = index < route.length ? icon(solved[index] ? 'check' : 'diamond') : icon('flag-pennant');
  });
}

function reset() {
  solved.fill(false);
  found.fill(false);
  explored.clear();
  riddleDeal = dealRiddles(riddleDeal);
  questions = questionsFor(riddleDeal);
  for (const { button, type, index } of markerList) button.setAttribute('aria-label', markerLabel(type, index));
  Object.assign(player, START, { stride: 0 });
  runId = newRunId();
  started = true;
  finished = false;
  activeRiddle = -1;
  activeBonus = -1;
  activeTip = '';
  messageUntil = 0;
  closeMap();
  closeDialog();
  updateProgress();
  activateRiddle(0);
  updateGuidance();
  updateCaption();
  updateCompass();
  refreshUntil = performance.now() + 900;
  sceneDirty = true;
  save();
  openLeaderboard(true);
}

function questionHTML(riddle, reward, bonus) {
  return '<div class="riddle-kicker">' + icon(bonus ? 'star-four' : 'sparkle') + (bonus ? 'סמל בונוס' : 'סמל דרך') + '</div>'
    + '<h2 id="' + (bonus ? 'dialog-title' : 'riddle-heading') + '">' + riddle.title + '</h2>'
    + '<p class="riddle-prompt">' + riddle.question + '</p>'
    + '<fieldset class="answers"><legend class="sr-only">בחרו תשובה</legend>'
    + riddle.options.map((answer, index) => '<button type="button" class="answer" data-answer="' + index + '" aria-pressed="false"><span aria-hidden="true">' + letters[index] + '</span><span>' + answer + '</span></button>').join('')
    + '</fieldset><p class="feedback" role="status"></p>'
    + '<button type="button" class="primary riddle-submit" data-submit>בדיקת התשובה ' + icon('arrow-left') + '</button>'
    + '<p class="reward">' + icon('sparkle') + ' <bdi dir="ltr">+' + reward + '</bdi> ' + scoreWord(reward) + ' על תשובה נכונה</p>';
}

function resultHTML(riddle) {
  return '<p class="riddle-kicker">' + icon('check-circle') + ' החידה נפתרה</p>'
    + '<h2 id="riddle-heading">' + riddle.title + '</h2>'
    + '<p class="riddle-prompt">נכון! קיבלתם ' + REWARD + ' ' + scoreWord(REWARD) + '.</p>'
    + '<div class="direction" hidden>' + icon('arrow-up') + '<div><strong></strong><span></span></div></div>';
}

function activateRiddle(index, focus = false) {
  if (index !== activeRiddle || !panel.hasChildNodes()) {
    activeRiddle = index;
    selection = -1;
    const riddle = questions.route[index];
    panel.innerHTML = solved[index] ? resultHTML(riddle) : questionHTML(riddle, REWARD, false);
  }
  mobileRiddle.hidden = solved[index];
  mobileRiddle.toggleAttribute('data-first', index === 0);
  $('span', mobileRiddle).textContent = index === 0 ? 'החידה הראשונה' : 'פתיחת חידה';
  if (focus) {
    if (phoneLayout.matches) {
      openRouteRiddle();
      return;
    }
    panel.scrollIntoView({ behavior: prefersReducedMotion.matches ? 'instant' : 'smooth', block: 'nearest' });
    panel.querySelector('.answer')?.focus({ preventScroll: true });
  }
}

function showCaption(text, symbol = 'sparkle', time = 0) {
  activeTip = text;
  messageUntil = time ? performance.now() + time : 0;
  $('#view-caption').innerHTML = icon(symbol) + '<span>' + text + '</span>';
}

function updateGuidance() {
  const next = solved.indexOf(false);
  const destination = finished || next === 0 ? null : next === -1 ? exit : route[next];
  if (destination !== guideDestination) {
    guideDestination = destination;
    nextWaypoint = destination ? pathTo(destination, solved) : null;
  }

  const atRiddle = destination && next !== -1
    && Math.hypot(player.x - (destination.x + 0.5) * TILE, player.z - (destination.z + 0.5) * TILE) < RIDDLE_REACH;
  const atExit = destination === exit && Math.floor(player.x / TILE) === exit.x && Math.floor(player.z / TILE) === exit.z;
  const point = atRiddle ? null : atExit ? markerPosition(exit) : nextWaypoint?.(player);
  const result = $('.direction', panel);
  guideInstruction = '';
  guide.hidden = !point;
  if (result) result.hidden = !point;
  if (!point) return;

  const dx = point.x - player.x, dz = point.z - player.z;
  const relative = Math.atan2(dx, -dz) - player.yaw;
  const degrees = Math.atan2(Math.sin(relative), Math.cos(relative)) * 180 / Math.PI;
  const angle = Math.abs(degrees);
  const distance = Math.hypot(dx, dz);
  const forwardX = player.x + Math.sin(player.yaw) * distance;
  const forwardZ = player.z - Math.cos(player.yaw) * distance;
  const straightIsClear = angle < 27 && !blocked(forwardX, forwardZ, solved, PLAYER_RADIUS)
    && canSee(player.x, player.z, forwardX, forwardZ, solved, PLAYER_RADIUS);
  let arrow = 'arrow-up';
  if (straightIsClear && point.turn) {
    const left = point.turn < 0;
    const place = point.junction ? 'הצומת' : 'הפנייה';
    guideInstruction = 'ישר עד ' + place + ', ואז ' + (left ? 'שמאלה' : 'ימינה');
    arrow = left ? 'arrow-elbow-up-left' : 'arrow-elbow-up-right';
  } else if (straightIsClear) guideInstruction = 'המשיכו ישר';
  else if (angle >= 150) guideInstruction = 'הסתובבו לאחור';
  else if (angle < 62) guideInstruction = degrees < 0 ? 'פנו מעט שמאלה' : 'פנו מעט ימינה';
  else guideInstruction = degrees < 0 ? 'פנו שמאלה' : 'פנו ימינה';
  const rotation = degrees.toFixed(1) + 'deg';
  $('i', guide).className = 'ph ph-' + arrow;
  guide.style.setProperty('--route-angle', rotation);
  if (result) {
    $('i', result).className = 'ph ph-' + arrow;
    result.style.setProperty('--route-angle', rotation);
    const title = $('strong', result);
    const detail = $('span', result);
    const text = next === -1 ? 'עקבו אחר החץ עד ליציאה.' : 'עקבו אחר החץ אל החידה הבאה.';
    if (title.textContent !== guideInstruction) title.textContent = guideInstruction;
    if (detail.textContent !== text) detail.textContent = text;
  }
}

function updateCaption() {
  if (messageUntil > performance.now()) return;
  let text = 'מצאו את היציאה מהמבוך הקסום';
  let symbol = 'sparkle';
  if (finished) {
    text = 'עברו לנחל או לקרחת האוצר'; symbol = 'flag-pennant';
  } else if (!solved[0]) {
    text = 'פתרו את החידה כדי לפתוח את השער';
    symbol = 'lock-key';
  } else if (guideInstruction) {
    text = guideInstruction;
    symbol = 'signpost';
  } else if (activeRiddle > 0) {
    text = 'פתרו את החידה כדי לגלות את הדרך';
  }
  if (activeTip !== text) showCaption(text, symbol);
}

function selectAnswer(target, index) {
  for (const option of target.querySelectorAll('[data-answer]')) {
    option.setAttribute('aria-pressed', String(Number(option.dataset.answer) === index));
    option.classList.remove('incorrect');
  }
  $('.feedback', target).textContent = '';
}

function verifyAnswer(isBonus) {
  const index = isBonus ? activeBonus : activeRiddle;
  if (index < 0 || (isBonus ? found[index] : solved[index])) return;
  const riddle = (isBonus ? questions.bonuses : questions.route)[index];
  const choice = isBonus ? bonusSelection : selection;
  const target = isBonus ? dialogContent : panel;
  if (choice < 0) {
    $('.feedback', target).textContent = 'קודם בחרו אחת מהתשובות.';
    target.querySelector('.answer')?.focus();
    return;
  }
  if (choice !== riddle.answer) {
    target.querySelector('[data-answer="' + choice + '"]').classList.add('incorrect');
    $('.feedback', target).textContent = 'נסו שוב. אתם יכולים להצליח!';
    chime([294, 247]);
    return;
  }
  if (isBonus) {
    found[index] = true;
    sceneDirty = true;
    bonusSuccess();
    announce('חידת הבונוס נפתרה. קיבלתם ' + BONUS_REWARD + ' ' + scoreWord(BONUS_REWARD) + '.');
  } else {
    solved[index] = true;
    mobileRiddle.hidden = true;
    panel.innerHTML = resultHTML(riddle);
    sceneDirty = true;
    refreshUntil = performance.now() + 1500;
    messageUntil = 0;
    updateGuidance();
    updateCaption();
    announce(guideInstruction ? 'החידה נפתרה. ' + guideInstruction + '.' : 'החידה נפתרה.');
    if (panel.parentElement === dialogContent) {
      closeDialog();
    } else if (stackedLayout.matches && !phoneLayout.matches && !guide.hidden) {
      const { top, bottom } = guide.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight) {
        $('#playfield').scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion.matches ? 'instant' : 'smooth' });
      }
    }
  }
  chime([523.25, 659.25, 783.99, 1046.5]);
  updateProgress();
  save();
}

panel.addEventListener('click', (event) => {
  event.stopPropagation();
  const answer = event.target.closest('[data-answer]');
  if (answer) {
    selection = Number(answer.dataset.answer);
    selectAnswer(panel, selection);
  } else if (event.target.closest('[data-submit]')) {
    verifyAnswer(false);
  }
});

dialogContent.addEventListener('click', (event) => {
  const answer = event.target.closest('[data-answer]');
  if (answer) {
    bonusSelection = Number(answer.dataset.answer);
    selectAnswer(dialogContent, bonusSelection);
  } else if (event.target.closest('[data-submit]')) {
    verifyAnswer(true);
  } else if (event.target.closest('[data-restart]')) {
    dialogContent.innerHTML = '<h2 id="dialog-title">להתחיל מחדש?</h2><p class="riddle-prompt">במשחק החדש יופיעו חידות אחרות. הניקוד וההתקדמות בהרפתקה הזו יתחילו מחדש.</p>'
      + '<div class="dialog-actions"><button type="button" class="secondary" data-close>להמשיך במשחק</button><button type="button" class="secondary" data-confirm-restart>להתחיל מחדש</button></div>';
    dialogContent.querySelector('[data-close]').focus();
  } else if (event.target.closest('[data-confirm-restart]')) {
    reset();
  } else if (event.target.closest('[data-close]')) {
    closeDialog();
  }
});

function showDialog(headingId) {
  keys.clear();
  pointer = null;
  dialog.setAttribute('aria-labelledby', headingId);
  if (!dialog.open) dialog.showModal();
}

function restoreRiddlePanel() {
  if (panel.parentElement === dialogContent) panelHome.insertBefore(panel, panelNext);
}

function openRouteRiddle() {
  if (dialog.open || activeRiddle < 0 || solved[activeRiddle]) return;
  dialogContent.replaceChildren(panel);
  showDialog('riddle-heading');
}

function openDialog(html) {
  restoreRiddlePanel();
  dialogContent.innerHTML = html;
  showDialog('dialog-title');
}

function closeDialog() {
  if (dialog.open) dialog.close();
  restoreRiddlePanel();
  dialogContent.replaceChildren();
}

function bonusSuccess() {
  dialogContent.innerHTML = '<span class="section-icon violet">' + icon('star-four') + '</span>'
    + '<h2 id="dialog-title">הסוד התגלה!</h2><p class="riddle-prompt">על פתרון החידה קיבלתם ' + BONUS_REWARD + ' ' + scoreWord(BONUS_REWARD) + '.</p>'
    + '<button class="primary dialog-action" type="button" data-close>להמשיך בדרך ' + icon('arrow-left') + '</button>';
  dialogContent.querySelector('[data-close]').focus();
}

function openBonus(index) {
  if (!solved[0] || found[index]) return;
  activeBonus = index;
  bonusSelection = -1;
  openDialog(questionHTML(questions.bonuses[index], BONUS_REWARD, true));
}

function openLeaderboard(welcome = false) {
  const score = getScore();
  const { standings, place } = leaderboard(score);
  const rows = standings.map((entry, index) => {
    return '<li' + (entry.player ? ' class="leaderboard-player"' : '') + '>'
      + '<span class="standing-place">' + (index + 1) + '</span><strong>' + entry.name + '</strong>'
      + '<span class="standing-score">' + entry.score + '</span></li>';
  }).join('');
  openDialog('<div class="leaderboard"><p class="riddle-kicker">' + icon('trophy') + ' טבלת המובילים לדוגמה</p>'
    + '<h2 id="dialog-title">' + (welcome ? 'ההרפתקה מתחילה' : 'טבלת המובילים') + '</h2>'
    + '<p class="leaderboard-summary"><strong>' + score + ' ' + scoreWord(score) + '</strong><span>מקום ' + place + '</span></p>'
    + '<ol class="leaderboard-list" aria-label="דירוג לפי ניקוד">' + rows + '</ol>'
    + '<p class="leaderboard-note">' + (welcome
      ? 'פתרו חידות, צברו נקודות ונסו לעקוף את דמויות היער.'
      : 'אתם מתחרים מול דמויות מהיער עם ניקוד קבוע.') + '</p>'
    + '<button class="primary" type="button" data-close autofocus>' + (welcome ? 'נכנסים ליער' : 'חזרה למשחק') + '</button></div>');
}

function openClearing() {
  const score = getScore();
  const paths = episodes.map(episode => {
    const completed = episodeComplete(episode, runId);
    return '<a class="clearing-path" href="' + episode.path + '"><img src="' + episode.image + '" alt="">'
      + '<span class="clearing-path-content"><span class="clearing-path-title">' + icon(episode.icon) + episode.title + '</span>'
      + '<span class="clearing-path-description">' + episode.description + '</span>'
      + '<span class="clearing-path-reward">' + (completed ? 'הושלם · ' : '+') + episode.reward + ' נקודות</span></span></a>';
  }).join('');
  openDialog('<div class="clearing-choice"><p class="riddle-kicker">' + icon('flag-pennant') + ' יצאתם מהמבוך</p>'
    + '<h2 id="dialog-title">קרחת השבילים</h2>'
    + '<p class="leaderboard-summary"><strong>' + score + ' ' + scoreWord(score) + '</strong><span>מקום ' + leaderboard(score).place + '</span></p>'
    + '<div class="clearing-paths">' + paths + '</div>'
    + '<button class="secondary" type="button" data-close>להמשיך לטייל ביער</button></div>');
}

function reachExit() {
  if (!solved.every(Boolean)) {
    showCaption('כדי לצאת, פתרו את כל חידות הדרך', 'lock-key', 2100);
    return;
  }
  if (!finished) {
    const end = markerPosition(exit);
    if (Math.hypot(player.x - end.x, player.z - end.z) > 1.86) {
      showCaption('התקרבו לשער כדי להגיע לקרחת השבילים', 'flag-pennant', 2100);
      return;
    }
    finished = true;
    updateGuidance();
    updateProgress();
    announce('מצאתם את היציאה מהמבוך!');
    chime([523.25, 659.25, 783.99, 987.77, 1046.5]);
    save();
  }
  openClearing();
}

$('#dialog-close').addEventListener('click', closeDialog);
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeDialog();
});
dialog.addEventListener('click', (event) => { if (event.target === dialog) closeDialog(); });
mobileRiddle.addEventListener('click', openRouteRiddle);
scoreboard.addEventListener('click', () => openLeaderboard());
phoneLayout.addEventListener('change', () => {
  if (!phoneLayout.matches && panel.parentElement === dialogContent) closeDialog();
});

function openHelp() {
  openDialog('<p class="riddle-kicker">' + icon('book-open') + ' מדריך</p>'
    + '<h2 id="dialog-title">איך משחקים?</h2>'
    + '<ol><li>השתמשו במקשים <bdi dir="ltr"><strong>W A S D</strong></bdi> כדי לנוע בשבילים. החצים למעלה ולמטה מזיזים אתכם קדימה ואחורה, והחצים לצדדים מסובבים אתכם.</li>'
    + '<li>כדי להביט סביב, גררו עם העכבר או החליקו באצבע על המבוך. בטלפון נעים עם החצים שעל המסך.</li>'
    + '<li>לחצו על האבן עם הסימן הזהוב בכניסה כדי לפתוח את חידת השער. בטלפון אפשר גם ללחוץ על ״החידה הראשונה״.</li>'
    + '<li>תשובה נכונה פותחת שער ומציגה חץ ליעד הבא. החץ מתעדכן כשמתקדמים או מסתובבים.</li>'
    + '<li>לחצו על הניקוד כדי לראות את המקום שלכם. אחרי השער האחרון תוכלו להמשיך לנחל ולקרחת האוצר.</li>'
    + '<li>לחצו על הסימנים הזוהרים, או התקרבו אליהם ולחצו על <bdi dir="ltr"><strong>E</strong></bdi>. סימנים סגולים פותחים חידות בונוס שאפשר לצבור בהן נקודות נוספות.</li>'
    + '<li>פתחו את המפה כדי לראות את השבילים שכבר גיליתם. בכל משחק חדש מחכות לכם חידות אחרות.</li></ol>'
    + '<div class="dialog-actions"><button type="button" class="secondary" data-close>לחזור למבוך</button><button type="button" class="secondary" data-restart>להתחיל מחדש</button></div>');
}
$('#help').addEventListener('click', openHelp);
$('#mobile-help').addEventListener('click', openHelp);

function chime(notes) {
  if (!soundEnabled) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const time = audio.currentTime;
    notes.forEach((note, index) => {
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      const start = time + index * 0.095;
      oscillator.frequency.value = note;
      oscillator.type = 'sine';
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.13, start + 0.033);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.38);
    });
  } catch {
    // Audio is optional.
  }
}

function updateSound() {
  const button = $('#sound');
  const label = soundEnabled ? 'השתקת צליל' : 'הפעלת צליל';
  button.setAttribute('aria-pressed', String(soundEnabled));
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = icon(soundEnabled ? 'speaker-high' : 'speaker-slash');
}
$('#sound').addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  updateSound();
  chime([659.25, 783.99]);
  save();
});

const fullscreen = $('#fullscreen');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    announce('הדפדפן לא אפשר לעבור למסך מלא.');
  }
});
document.addEventListener('fullscreenchange', () => {
  const isFullscreen = Boolean(document.fullscreenElement);
  fullscreen.innerHTML = icon(isFullscreen ? 'corners-in' : 'corners-out');
  fullscreen.title = isFullscreen ? 'יציאה ממסך מלא' : 'מסך מלא';
  fullscreen.setAttribute('aria-label', fullscreen.title);
});

function closeMap() {
  mapPanel.hidden = true;
  $('#map-button').setAttribute('aria-expanded', 'false');
}

function toggleMap() {
  if (!mapPanel.hidden) {
    closeMap();
    return;
  }
  mapPanel.hidden = false;
  $('#map-button').setAttribute('aria-expanded', 'true');
  drawMap();
}
$('#map-button').addEventListener('click', toggleMap);
$('#close-map').addEventListener('click', () => {
  closeMap();
  $('#map-button').focus();
});

function drawMap() {
  const size = atlas.width;
  const cell = size / SIZE;
  mapCtx.clearRect(0, 0, size, size);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    mapCtx.fillStyle = explored.has(z * SIZE + x) ? '#718263' : '#223427';
    mapCtx.fillRect(x * cell + 1, z * cell + 1, cell - 2, cell - 2);
  }
  route.forEach((stop, index) => {
    if (!explored.has(stop.z * SIZE + stop.x)) return;
    mapCtx.fillStyle = solved[index] ? '#cfad64' : '#e8d4a3';
    mapCtx.fillRect((stop.x + 0.35) * cell, (stop.z + 0.35) * cell, cell * 0.30, cell * 0.30);
  });
  if (explored.has(exit.z * SIZE + exit.x)) {
    mapCtx.fillStyle = '#c7eaa6';
    mapCtx.fillRect((exit.x + 0.23) * cell, (exit.z + 0.23) * cell, cell * 0.54, cell * 0.54);
  }
  mapCtx.save();
  mapCtx.translate(player.x / TILE * cell, player.z / TILE * cell);
  mapCtx.rotate(player.yaw);
  mapCtx.fillStyle = '#ffe1a2';
  mapCtx.strokeStyle = '#19261c';
  mapCtx.lineWidth = 1.25;
  mapCtx.beginPath();
  mapCtx.moveTo(0, -7);
  mapCtx.lineTo(5, 5);
  mapCtx.lineTo(0, 2);
  mapCtx.lineTo(-5, 5);
  mapCtx.closePath();
  mapCtx.fill();
  mapCtx.stroke();
  mapCtx.restore();
}

function updateCompass() {
  const offset = (Math.round(player.yaw / (Math.PI / 4)) % 8 + 8) % 8;
  $('#compass-now').textContent = compassShort[offset];
  $('#compass-left').textContent = compassShort[(offset + 6) % 8];
  $('#compass-right').textContent = compassShort[(offset + 2) % 8];
  $('.compass').setAttribute('aria-label', 'מצפן: ' + compass[offset]);
}

function markerLabel(type, index) {
  if (type === 'exit') return 'יציאה — ' + exit.title;
  if (type === 'portal') return episodes[index].title;
  if (type === 'bonus') return 'סמל בונוס — ' + questions.bonuses[index].title;
  return 'סמל דרך — ' + questions.route[index].title;
}

function markerButton(type, stop, index) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'world-marker ' + type;
  button.hidden = true;
  button.setAttribute('aria-label', markerLabel(type, index));
  const label = type === 'bonus' ? '<span aria-hidden="true" class="marker-label">סמל בונוס</span>'
    : type === 'portal' ? '<span aria-hidden="true" class="portal-label">' + episodes[index].title + '</span>' : '';
  const symbol = type === 'portal' ? episodes[index].icon
    : type === 'exit' ? 'flag-pennant' : type === 'bonus' ? 'star-four' : 'diamond';
  button.innerHTML = icon(symbol) + label;
  button.addEventListener('click', () => activateMarker(type, index));
  markers.append(button);
  return { button, stop, type, index };
}

const markerList = [
  ...route.map((stop, index) => markerButton('quest', stop, index)),
  ...bonuses.map((stop, index) => markerButton('bonus', stop, index)),
  markerButton('exit', exit, 0),
  ...episodeEntrances.map((stop, index) => markerButton('portal', stop, index)),
];

function activateMarker(type, index) {
  if (type === 'bonus') openBonus(index);
  else if (type === 'exit') reachExit();
  else if (type === 'portal') {
    if (!finished) return;
    save();
    window.location.assign(episodes[index].path);
  }
  else activateRiddle(index, true);
}

function renderMarkers() {
  nearby = [];
  for (const { stop, button, type, index } of markerList) {
    const available = type === 'exit' || (type === 'bonus' && solved[0] && !found[index])
      || (type === 'portal' && finished)
      || (type === 'quest' && !solved[index] && (index === 0 || solved[index - 1]));
    const marker = available ? visibleMarker(world, player, stop, solved) : null;
    button.hidden = !marker;
    if (marker) {
      button.style.left = (marker.nx * 100).toFixed(2) + '%';
      button.style.top = (marker.ny * 100).toFixed(2) + '%';
      if (marker.distance <= 4.8) nearby.push({ type, index, distance: marker.distance });
    }
  }
}

function interact() {
  if (!solved[0]) {
    activateRiddle(0, true);
    return;
  }
  const marker = nearby.slice().sort((first, second) => first.distance - second.distance)[0];
  if (marker) activateMarker(marker.type, marker.index);
  else if (!solved[activeRiddle]) activateRiddle(activeRiddle, true);
  else showCaption('התקרבו לסימן זוהר', 'sparkle', 1700);
}

function updateLocation() {
  const x = Math.floor(player.x / TILE), z = Math.floor(player.z / TILE);
  if (isPath(x, z)) explored.add(z * SIZE + x);
  for (const [nx, nz] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) {
    if (!isPath(nx, nz)) continue;
    const target = markerPosition({ x: nx, z: nz, ox: 0, oz: 0 });
    if (canSee(player.x, player.z, target.x, target.z, solved)) explored.add(nz * SIZE + nx);
  }
  let nearest = 0;
  let distance = Infinity;
  for (let i = 0; i < route.length; i++) {
    const stop = route[i];
    const dist = Math.hypot(player.x - (stop.x + 0.5) * TILE, player.z - (stop.z + 0.5) * TILE);
    if (dist < distance) {
      distance = dist;
      nearest = i;
    }
    if (dist < RIDDLE_REACH && !solved[i] && (i === 0 || solved[i - 1])) {
      activateRiddle(i);
    }
  }
  let zone = route[nearest].zone;
  if (z <= 4 && x >= 10) zone = 'שער היער';
  if ($('#location').textContent !== zone) $('#location').textContent = zone;
  const end = markerPosition(exit);
  if (!finished && player.z < end.z + 0.25 && Math.hypot(player.x - end.x, player.z - end.z) < 1.4) reachExit();
}

document.addEventListener('keydown', (event) => {
  if (dialog.open || event.altKey || (event.ctrlKey || event.metaKey)) return;
  if (moveKeys.has(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  } else if ('KeyE' === event.code && !event.repeat) {
    event.preventDefault();
    interact();
  } else if ('KeyM' === event.code && !event.repeat) {
    event.preventDefault();
    toggleMap();
  } else if ('Escape' === event.key && !mapPanel.hidden) {
    closeMap();
  }
});

document.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => { keys.clear(); pointer = null; save(); });
window.addEventListener('pagehide', save);
window.addEventListener('pageshow', (event) => {
  updateProgress();
  if (event.persisted && $('.clearing-choice', dialogContent)) openClearing();
});
new ResizeObserver(() => { sceneDirty = true; }).observe(view);
prefersReducedMotion.addEventListener('change', () => { sceneDirty = true; });

for (const control of document.querySelectorAll('[data-key]')) {
  const code = control.dataset.key;
  control.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    control.setPointerCapture(event.pointerId);
    keys.add(code);
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    control.addEventListener(event, () => keys.delete(code));
  }
}

view.addEventListener('pointerdown', (event) => {
  if (event.target.closest('button') || event.button !== 0) return;
  view.setPointerCapture(event.pointerId);
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
});
view.addEventListener('pointermove', (event) => {
  if (!pointer || pointer.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x;
  const dy = event.clientY - pointer.y;
  if (dx !== 0 || dy !== 0) {
    player.yaw += dx * 0.0048;
    player.pitch = Math.max(-0.63, Math.min(0.63, player.pitch + dy * 0.0041));
    sceneDirty = true;
  }
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  view.addEventListener(event, () => { pointer = null; });
}

function move(dt) {
  if (dialog.open) return;
  const turn = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
  const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const sideways = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  if (turn || forward || sideways) {
    if (turn) player.yaw += turn * dt * 1.75;
    if (forward || sideways) {
      const scale = dt * 3.45 / Math.hypot(forward, sideways);
      const dx = (Math.sin(player.yaw) * forward + Math.cos(player.yaw) * sideways) * scale;
      const dz = (-Math.cos(player.yaw) * forward + Math.sin(player.yaw) * sideways) * scale;
      if (!blocked(player.x + dx, player.z, solved, PLAYER_RADIUS)) player.x += dx;
      if (!blocked(player.x, player.z + dz, solved, PLAYER_RADIUS)) player.z += dz;
      if (!prefersReducedMotion.matches) player.stride = 0.017;
      updateLocation();
    }
    sceneDirty = true;
  } else if (player.stride) {
    player.stride = 0;
    sceneDirty = true;
  }
}

function frame(time) {
  const dt = Math.min(0.14, (time - frameTime) / 1000);
  frameTime = time;
  move(dt);
  const animate = !prefersReducedMotion.matches;
  const changed = sceneDirty || time < refreshUntil;
  const ambient = animate && sceneLoading.hidden && !dialog.open && !document.hidden;
  const wildlifeMoving = ambient && world.updateWildlife(player, solved, Math.max(0, dt));
  const wildlifeFrame = (wildlifeMoving || drewWildlife) && time - sceneTime > 32;
  const breezeFrame = world.animated && texturesReady && time - sceneTime > 66;
  if (changed || (ambient && (wildlifeFrame || breezeFrame))) {
    world.render(player, solved, time, animate);
    if (!sceneLoading.hidden && (texturesReady || !world.animated)) sceneLoading.hidden = true;
    if (changed) {
      renderMarkers();
      updateCompass();
      updateGuidance();
    }
    drewWildlife = wildlifeMoving;
    sceneTime = time;
    sceneDirty = false;
  }
  if (!mapPanel.hidden && time > mapTime + 95) {
    drawMap();
    mapTime = time;
  }
  if (time > savedTime + 6000) {
    save();
    savedTime = time;
  }
  updateCaption();
  requestAnimationFrame(frame);
}

updateSound();
updateProgress();
const nextRiddle = solved.findIndex(value => !value);
activateRiddle(nextRiddle < 0 ? route.length - 1 : Math.max(0, nextRiddle - 1));
updateLocation();
updateCompass();
if (finished && new URLSearchParams(window.location?.search).get('trail') === 'clearing') {
  openClearing();
} else if (showWelcome) {
  started = true;
  openLeaderboard(true);
}
save();
requestAnimationFrame(frame);
