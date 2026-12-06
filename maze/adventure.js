import { REWARD, BONUS_REWARD, route, bonuses } from './maze.js';

export const saveKey = 'forest-of-wonders-v1';
export const episodes = [
  {
    id: 'brook', title: 'סוד הנחל', icon: 'drop-half-bottom', reward: 20,
    description: 'פתחו את שערי המים וגלו מה מסתתר ליד הבריכה.',
    path: 'episodes/brook/', image: 'episodes/brook/assets/clearing-fork.webp',
  },
  {
    id: 'treasure', title: 'קרחת אוצר הירח', icon: 'moon-stars', reward: 20,
    description: 'גלו את הסימנים החבויים ופתחו את תיבת האוצר.',
    path: 'episodes/treasure/', image: 'episodes/treasure/clearing.webp',
  },
];

const rivals = [
  { name: 'שומרת הירח', score: 75 },
  { name: 'השועל הסייר', score: 55 },
  { name: 'הינשוף הסקרן', score: 35 },
  { name: 'קיפוד השבילים', score: 15 },
];
const rewardKey = (episode) => 'forest-of-wonders-reward-' + episode.id;
const earnedHere = new Map();

export function readSave() {
  try {
    return JSON.parse(localStorage.getItem(saveKey)) || {};
  } catch {
    return {};
  }
}

export function newRunId() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}

export function episodeComplete(episode, runId) {
  if (!runId) return false;
  if (earnedHere.get(episode.id) === runId) return true;
  try {
    return localStorage.getItem(rewardKey(episode)) === runId;
  } catch {
    return false;
  }
}

export function awardEpisode(episode, runId) {
  const save = readSave();
  if (!runId || save.runId !== runId || save.finished !== true
    || !route.every((_, index) => save.solved?.[index] === true)
    || episodeComplete(episode, runId)) return 0;
  earnedHere.set(episode.id, runId);
  try {
    localStorage.setItem(rewardKey(episode), runId);
  } catch {
    // The reward can still be shown in the current scene.
  }
  return episode.reward;
}

export function adventureScore(solved, found, runId) {
  const gates = route.filter((_, index) => solved?.[index] === true).length;
  const secrets = bonuses.filter((_, index) => found?.[index] === true).length;
  const episodePoints = episodes.reduce((sum, episode) => {
    return sum + (episodeComplete(episode, runId) ? episode.reward : 0);
  }, 0);
  return gates * REWARD + secrets * BONUS_REWARD + episodePoints;
}

export function leaderboard(score) {
  const player = { name: 'אתם', score, player: true };
  const standings = [...rivals, player].sort((first, second) => second.score - first.score);
  return { standings, place: standings.indexOf(player) + 1 };
}
