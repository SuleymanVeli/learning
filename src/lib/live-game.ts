// Canlı dərsin oyun (Kahoot üslubu) mərhələləri və xal hesablaması.
// Mərhələləri müəllim idarə edir; vaxtın bitməsi yalnız cavab qəbulunu
// dayandırır, nəticələri isə müəllim "reveal" mərhələsinə keçəndə açır.

export const LIVE_PHASES = [
  "lobby",
  "answering",
  "reveal",
  "leaderboard",
  "podium",
] as const;

export type LivePhase = (typeof LIVE_PHASES)[number];

export const MAX_QUESTION_POINTS = 1000;

export const PHASE_LABELS: Record<LivePhase, string> = {
  lobby: "Gözləmə",
  answering: "Cavablandırma",
  reveal: "Nəticə",
  leaderboard: "Sıralama",
  podium: "Podium",
};

interface PhaseSource {
  status: "draft" | "live" | "ended";
  phase?: string | null;
}

/** Köhnə (phase sahəsi olmayan) dərsləri də düzgün mərhələyə uyğunlaşdırır. */
export function resolvePhase(lesson: PhaseSource): LivePhase {
  if (lesson.status === "ended") return "podium";
  if (lesson.status === "draft") return "lobby";
  if (
    lesson.phase === "answering" ||
    lesson.phase === "reveal" ||
    lesson.phase === "leaderboard"
  ) {
    return lesson.phase;
  }
  return "answering";
}

/** Verilən sualın nəticələri (düz/səhv, xal) artıq açıqlanıbmı? */
export function isTaskRevealed(
  lesson: PhaseSource & { activeTaskIndex: number },
  taskIndex: number,
) {
  if (lesson.status === "ended") return true;
  if (lesson.status !== "live") return false;
  if (taskIndex < lesson.activeTaskIndex) return true;
  if (taskIndex > lesson.activeTaskIndex) return false;
  return resolvePhase(lesson) !== "answering";
}

/**
 * Sürətə görə xal: dərhal cavab 1000, son saniyədə 500.
 * Gec (yenidən açılmış) cavablar minimum 500 alır.
 */
export function computeSpeedPoints(
  startedAt: Date | null | undefined,
  durationSeconds: number,
  submittedAt: Date,
) {
  if (!startedAt || durationSeconds <= 0) return MAX_QUESTION_POINTS / 2;
  const elapsed = Math.max(0, submittedAt.getTime() - startedAt.getTime());
  const ratio = Math.min(1, elapsed / (durationSeconds * 1000));
  return Math.round(MAX_QUESTION_POINTS * (1 - ratio / 2));
}

/** Cavabın sıralamaya düşən xalı (müəllimin əl ilə qiyməti nəzərə alınır). */
export function submissionPoints(submission: {
  isCorrect?: boolean;
  isCorrectOverride?: boolean;
  speedPoints?: number;
}) {
  const correct = submission.isCorrectOverride ?? submission.isCorrect;
  if (!correct) return 0;
  return submission.speedPoints ?? MAX_QUESTION_POINTS / 2;
}
