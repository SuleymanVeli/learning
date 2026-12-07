"use client";

import { useState, type ReactNode } from "react";
import { Trophy } from "lucide-react";
import { Button } from "@/src/components/ui/Button";
import { Modal } from "@/src/components/ui/Modal";
import { RankBadge } from "@/src/components/game/GameKit";

export interface ScoreLeaderboardEntry {
  studentId: string;
  name: string;
  avatar?: string;
  rank: number;
  /** Canlı oyunda sürətə görə toplanmış xal; ev tapşırığında olmaya bilər. */
  points?: number;
  lastPoints?: number;
  answered: number;
  correct: number;
  incorrect: number;
  isCurrentStudent: boolean;
}

export function ScoreLeaderboard({
  title,
  description = "Düzgün cavab çox, səhv cavab az olduqca sıralamada yüksəlirsən.",
  entries = [],
  loadEntries,
  buttonLabel = "Sıralama",
}: {
  title: string;
  description?: string;
  entries?: ScoreLeaderboardEntry[];
  loadEntries?: () => Promise<ScoreLeaderboardEntry[]>;
  buttonLabel?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [loadedLeaderboard, setLoadedLeaderboard] =
    useState<ScoreLeaderboardEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const leaderboard = loadedLeaderboard ?? entries;
  const showPoints = leaderboard.some((entry) => typeof entry.points === "number");

  async function openLeaderboard() {
    setOpen(true);
    if (!loadEntries) return;
    setLoading(true);
    setError("");
    try {
      setLoadedLeaderboard(await loadEntries());
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Skor cədvəlini yükləmək olmadı.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        className="shrink-0"
        onClick={() => void openLeaderboard()}
      >
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-4 w-4" />
          {buttonLabel}
        </span>
      </Button>
      <Modal
        open={open}
        title={title}
        description={description}
        size="full"
        onClose={() => setOpen(false)}
      >
        {loading ? (
          <p className="py-8 text-center text-sm text-muted">
            Skor cədvəli yüklənir...
          </p>
        ) : error ? (
          <p role="alert" className="text-sm text-danger-600">{error}</p>
        ) : leaderboard.length ? (
          <div className="h-full overflow-hidden rounded-2xl border border-border bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-surface-muted text-xs font-bold uppercase tracking-wide text-muted shadow-sm">
                  <tr>
                    <th scope="col" className="px-4 py-3">Yer</th>
                    <th scope="col" className="px-4 py-3">Şagird</th>
                    {showPoints && (
                      <th scope="col" className="px-4 py-3 text-center">Xal</th>
                    )}
                    <th scope="col" className="px-4 py-3 text-center">İşlənib</th>
                    <th scope="col" className="px-4 py-3 text-center">Düz</th>
                    <th scope="col" className="px-4 py-3 text-center">Səhv</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {leaderboard.map((student) => (
                    <tr
                      key={student.studentId}
                      className={
                        student.isCurrentStudent
                          ? "bg-brand-50 font-bold text-brand-900"
                          : "text-foreground"
                      }
                    >
                      <td className="px-4 py-3 tabular-nums">
                        <RankBadge rank={student.rank} />
                      </td>
                      <th scope="row" className="px-4 py-3 text-left font-semibold">
                        {student.name}
                        {student.isCurrentStudent && (
                          <span className="ml-2 text-xs font-medium text-brand-700">
                            (Sən)
                          </span>
                        )}
                      </th>
                      {showPoints && (
                        <td className="px-4 py-3 text-center font-black tabular-nums">
                          {student.points ?? 0}
                          {student.lastPoints ? (
                            <span className="ml-1 text-xs font-bold text-success-600">
                              +{student.lastPoints}
                            </span>
                          ) : null}
                        </td>
                      )}
                      <td className="px-4 py-3 text-center tabular-nums">
                        {student.answered}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-success-600 tabular-nums">
                        {student.correct}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-danger-600 tabular-nums">
                        {student.incorrect}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">
            Bu qrupda sıralama üçün şagird yoxdur.
          </p>
        )}
      </Modal>
    </>
  );
}
