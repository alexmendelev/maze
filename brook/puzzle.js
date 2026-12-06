const flowerCases = ['branch', 'diversion', 'split'];
export const cases = [...flowerCases, 'rescue'];
export const sides = ['left', 'right'];
export const opposite = side => side === 'left' ? 'right' : 'left';

export function newCase(kind, target) {
  const bothOpen = kind === 'split' || kind === 'rescue';
  return {
    kind,
    target,
    blocked: kind === 'branch',
    gates: {
      left: bothOpen || (kind === 'branch' ? target === 'left' : target === 'right'),
      right: bothOpen || (kind === 'branch' ? target === 'right' : target === 'left'),
    },
  };
}

export function flow(state) {
  const open = sides.filter(side => state.gates[side]).length;
  const strength = state.blocked || open === 0 ? 0 : 1 / open;
  return {
    trunk: state.blocked ? 0 : 1,
    left: state.gates.left ? strength : 0,
    right: state.gates.right ? strength : 0,
  };
}

export function solved(state) {
  if (state.kind === 'rescue') return !state.gates.left && !state.gates.right;
  return flow(state)[state.target] === 1;
}

export function act(state, spot) {
  if (spot === 'log' && state.blocked) return { ...state, blocked: false };
  if (sides.includes(spot)) return { ...state, gates: { ...state.gates, [spot]: !state.gates[spot] } };
  return state;
}

export function shuffleCases(last, random = Math.random) {
  const order = [...flowerCases];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];
  return [...order, 'rescue'];
}

export const sideName = { left: 'השמאלית', right: 'הימנית' };

export function describeFlowers(state, bloom = solved(state)) {
  return bloom
    ? 'פרחי הלילה נפתחו. טיפות קטנות נוצצות על עלי הכותרת.'
    : 'ניצני פרחי הלילה בערוגה ' + sideName[state.target] + ' עדיין סגורים. הם נפתחים רק כשהם מקבלים זרם מים חזק.';
}

export function explanation(state) {
  if (state.kind === 'rescue') return 'סגרתם את שני שערי המים. הזרם נרגע, והצפרדע קפצה לגדה בבטחה.';
  if (state.kind === 'branch') return 'כשהענף זז, המים עברו מהבריכה דרך השער הפתוח והגיעו לפרחים.';
  if (state.kind === 'diversion') return 'כיוונתם את המים לערוגה ' + sideName[state.target] + ', ופרחי הלילה קיבלו את כל הזרם.';
  return 'כשהמים הפסיקו להתפצל, כל הזרם הגיע לפרחי הלילה והניצנים נפתחו.';
}
