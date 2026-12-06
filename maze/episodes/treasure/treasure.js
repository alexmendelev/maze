export const symbols = [
  { icon: 'leaf', name: 'עלה' },
  { icon: 'waves', name: 'גלים' },
  { icon: 'moon', name: 'ירח' },
  { icon: 'triangle', name: 'משולש' },
  { icon: 'paw-print', name: 'טביעת כף' },
];

export const landmarks = {
  lantern: { x: 50, y: 51, w: 14, h: 15, name: 'הפנס' },
  well: { x: 80, y: 48, w: 34, h: 16, name: 'הבאר' },
  lock: { x: 50, y: 89.5, w: 61, h: 15, name: 'מנעול האבן' },
};

const indexes = [0, 1, 2, 3];
const validSymbol = value => Number.isInteger(value) && value >= 0 && value < symbols.length;

export function newRound(previous, random = Math.random) {
  const code = indexes.map(() => Math.floor(random() * symbols.length));
  if (previous && code.every((value, index) => value === previous.code[index])) {
    code[3] = (code[3] + 1) % symbols.length;
  }
  return { code, rings: indexes.map(() => null), lantern: false, well: false, won: false };
}

export function validRound(round) {
  return Boolean(round && Array.isArray(round.code) && round.code.length === 4 && round.code.every(validSymbol)
    && Array.isArray(round.rings) && round.rings.length === 4 && round.rings.every(value => value === null || validSymbol(value))
    && ['lantern','well','won'].every(key => typeof round[key] === 'boolean')
    && (!round.won || checkLock(round) === 'open'));
}

export function turnRing(round, index) {
  if (round.won || !indexes.includes(index)) return round;
  const rings = [...round.rings];
  rings[index] = rings[index] === null ? 0 : (rings[index] + 1) % symbols.length;
  return { ...round, rings };
}

export function checkLock(round) {
  if (!round.lantern || !round.well) return 'clues';
  if (round.rings.includes(null)) return 'empty';
  return round.rings.every((value, index) => value === round.code[index]) ? 'open' : 'wrong';
}

export function nextHint(round) {
  if (!round.lantern) return 'lantern';
  if (!round.well) return 'well';
  return 'lock';
}

export function makeHintClock(onHint, interval = 90_000) {
  let timer;
  let started;
  let remaining = interval;
  function pause() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    remaining = Math.max(0, remaining - (performance.now() - started));
  }
  function resume() {
    if (timer !== undefined) return;
    started = performance.now();
    timer = setTimeout(() => {
      timer = undefined;
      remaining = interval;
      onHint();
      resume();
    }, remaining);
  }
  return {
    update(active) { if (active) resume(); else pause(); },
    reset() { pause(); remaining = interval; },
  };
}
