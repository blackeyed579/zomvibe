export type DifficultyMode = 'normal' | 'hard' | 'ultrahard';

export interface HighScoreRecord {
  bestScore: number;
  bestLevel: number;
  bestRound: number;
  bestKills: number;
  bestBtc: number;
}

export type HighScoreBoard = Record<DifficultyMode, HighScoreRecord>;

export interface CampaignScoreSummary {
  victory: boolean;
  grade: 'S' | 'A' | 'B' | 'C';
  score: number;
  mapReached: number;
  odometerKm: number;
  totalBtcMined: number;
  totalKwhHarvested: number;
  totalKills: number;
  zeroBrownoutBonus: boolean;
  dronesSaved: number;
  dronesLost: number;
  brownoutsTriggered: number;
}

export function createEmptyHighScoreBoard(): HighScoreBoard {
  const empty = (): HighScoreRecord => ({
    bestScore: 0,
    bestLevel: 1,
    bestRound: 1,
    bestKills: 0,
    bestBtc: 0,
  });
  return { normal: empty(), hard: empty(), ultrahard: empty() };
}
