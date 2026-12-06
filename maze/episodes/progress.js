import { adventureScore, awardEpisode, episodeComplete, episodes, leaderboard, readSave } from '../adventure.js';

export function episodeProgress(id) {
  const episode = episodes.find(item => item.id === id);
  const { runId, solved, found } = readSave();
  const scoreLabel = document.getElementById('episode-score');
  const awardLabel = document.getElementById('episode-award');
  let earned = 0;

  function render() {
    const score = adventureScore(solved, found, runId);
    scoreLabel.textContent = score + ' נק׳ · מקום ' + leaderboard(score).place;
    awardLabel.hidden = !episodeComplete(episode, runId);
    if (!awardLabel.hidden) {
      awardLabel.textContent = earned ? 'קיבלתם ' + earned + ' נקודות!' : 'הפרק הושלם · ' + episode.reward + ' נקודות';
    }
  }

  window.addEventListener('pageshow', render);
  render();
  return {
    runId: runId ?? null,
    canSave() {
      return (readSave().runId ?? null) === (runId ?? null);
    },
    award() {
      earned ||= awardEpisode(episode, runId);
      render();
    },
  };
}
