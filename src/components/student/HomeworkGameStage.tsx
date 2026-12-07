"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleCheck,
  CircleX,
  Lock,
  RotateCcw,
  Trophy,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { TaskContent } from "@/src/components/tasks/TaskContent";
import { VideoExplanation } from "@/src/components/student/VideoExplanation";
import {
  AnswerArea,
  ConfirmButton,
  toDraftAnswer,
} from "@/src/components/game/GameAnswer";
import {
  Confetti,
  GameAvatar,
  GameLeaderboard,
  GamePodium,
  GameStage,
  PhaseScreen,
  WaitingDots,
  type GameRankEntry,
  type GameTone,
} from "@/src/components/game/GameKit";
import {
  SoundToggles,
  playSfx,
  useAudioUnlock,
  useGameMusic,
} from "@/src/components/game/GameSound";
import { isAnswerReady, type DraftAnswer } from "@/src/lib/task-answer";
import type { TaskContentBlock, TaskOption, TaskType } from "@/src/models/Task";

export interface HomeworkTask {
  _id: string;
  title: string;
  prompt: string;
  contentBlocks: TaskContentBlock[];
  type: TaskType;
  options: TaskOption[];
  iframeCode?: string;
  iframeHeightPx?: number;
  videoExplanationUrl?: string;
  retryAllowed: boolean;
  submission: {
    answer: unknown;
    isCorrect: boolean;
    submittedAt: string;
  } | null;
}

export interface HomeworkDetails {
  assignment: {
    id: string;
    title: string;
    dueAt: string | null;
    deadlinePassed: boolean;
  };
  leaderboard: {
    studentId: string;
    name: string;
    avatar?: string;
    rank: number;
    answered: number;
    correct: number;
    incorrect: number;
    isCurrentStudent: boolean;
  }[];
  tasks: HomeworkTask[];
}

/** Ev tapşırığında sürət xalı yoxdur: sıralama düz cavabların sayı ilədir. */
function rankEntries(details: HomeworkDetails): GameRankEntry[] {
  return details.leaderboard.map((entry) => ({
    studentId: entry.studentId,
    name: entry.name,
    avatar: entry.avatar,
    rank: entry.rank,
    points: entry.correct,
    isCurrentStudent: entry.isCurrentStudent,
  }));
}

export function HomeworkGameStage({
  details,
  loading,
  error,
  user,
  selectedIndex,
  setSelectedIndex,
  answer,
  setAnswer,
  saving,
  onSubmit,
  onBack,
}: {
  details: HomeworkDetails | null;
  loading: boolean;
  error: string;
  user: { name: string; avatar: string };
  selectedIndex: number;
  setSelectedIndex: (index: number) => void;
  answer: DraftAnswer;
  setAnswer: (next: DraftAnswer | ((current: DraftAnswer) => DraftAnswer)) => void;
  saving: boolean;
  onSubmit: () => Promise<HomeworkTask["submission"]>;
  onBack: () => void;
}) {
  const [finishedOpen, setFinishedOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);

  useAudioUnlock();
  useGameMusic("lobby");

  const tasks = details?.tasks ?? [];
  const task = tasks[selectedIndex];
  const answeredCount = tasks.filter((item) => item.submission).length;
  const correctCount = tasks.filter((item) => item.submission?.isCorrect).length;
  const allDone = tasks.length > 0 && answeredCount === tasks.length;
  const me = details?.leaderboard.find((entry) => entry.isCurrentStudent);

  const submission = task?.submission ?? null;
  const locked =
    !submission && Boolean(details?.assignment.deadlinePassed) && !task?.retryAllowed;
  const editable = Boolean(task) && !submission && !locked && !saving;
  const tone: GameTone = submission
    ? submission.isCorrect
      ? "correct"
      : "incorrect"
    : finishedOpen
      ? "gold"
      : "default";

  function goTo(index: number) {
    if (index < 0 || index >= tasks.length || index === selectedIndex) return;
    playSfx("whoosh");
    setSelectedIndex(index);
  }

  /** Cavab verilməmiş növbəti sual (sonda yenidən əvvəldən axtarır). */
  function nextOpenIndex() {
    for (let step = 1; step <= tasks.length; step += 1) {
      const index = (selectedIndex + step) % tasks.length;
      if (!tasks[index].submission) return index;
    }
    return -1;
  }

  async function confirm() {
    playSfx("submit");
    const wasDone = allDone;
    const result = await onSubmit();
    if (!result) return;
    playSfx(result.isCorrect ? "correct" : "incorrect");
    const willBeDone = !wasDone && answeredCount + 1 === tasks.length;
    if (willBeDone) {
      window.setTimeout(() => {
        playSfx("fanfare");
        setFinishedOpen(true);
      }, 900);
    }
  }

  return (
    <GameStage tone={tone}>
      <header className="flex items-center gap-3 px-3 py-3 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          aria-label="Tapşırıqlar siyahısına qayıt"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/20 text-white hover:bg-white/30"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.5} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">
            {details?.assignment.title ?? "Ev tapşırığı"}
          </p>
          {tasks.length > 0 && (
            <p className="text-xs font-extrabold uppercase tracking-wider text-white/75">
              Sual {selectedIndex + 1} / {tasks.length}
            </p>
          )}
        </div>
        <SoundToggles withMusic />
        {details && (
          <button
            type="button"
            onClick={() => setRankingOpen(true)}
            aria-label="Sıralamaya bax"
            title="Sıralama"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/20 text-white hover:bg-white/30"
          >
            <Trophy className="h-5 w-5" />
          </button>
        )}
        <div className="flex shrink-0 items-center gap-2 rounded-full bg-white/20 py-1 pl-1 pr-3 text-white">
          <GameAvatar src={user.avatar} size={32} />
          <span className="flex items-center gap-1 text-sm font-black tabular-nums">
            <Check className="h-4 w-4" strokeWidth={3} />
            {correctCount}
          </span>
        </div>
      </header>

      {error && (
        <p role="alert" className="mx-3 mb-2 rounded-xl bg-white p-3 text-sm font-bold text-rose-600 sm:mx-6">
          {error}
        </p>
      )}

      {loading || !details ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-24 text-white">
          {loading ? (
            <>
              <p className="text-lg font-black">Tapşırıq yüklənir...</p>
              <WaitingDots />
            </>
          ) : (
            <p className="font-bold">Tapşırığı açmaq mümkün olmadı. Yenidən cəhd et.</p>
          )}
        </div>
      ) : !task ? (
        <p className="py-24 text-center font-bold text-white">Bu tapşırıqda sual yoxdur.</p>
      ) : (
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-3 pb-40 sm:px-6">
          <QuestionNav tasks={tasks} selectedIndex={selectedIndex} onSelect={goTo} />

          <PhaseScreen phaseKey={task._id}>
            <div className="flex flex-col gap-4">
              {task.retryAllowed && !submission && (
                <p role="status" className="flex items-center justify-center gap-2 rounded-2xl bg-amber-300 p-3 text-center font-black text-slate-900">
                  <RotateCcw className="h-5 w-5" />
                  Müəllim sənə yenidən cəhd etməyə icazə verdi!
                </p>
              )}

              <section className="game-question-card min-w-0 rounded-3xl bg-white p-4 text-slate-800 shadow-2xl sm:p-6">
                <TaskContent contentBlocks={task.contentBlocks} prompt={task.prompt} />
                {task.videoExplanationUrl && (
                  <VideoExplanation title={task.title} videoUrl={task.videoExplanationUrl} />
                )}
              </section>

              <AnswerArea
                task={task}
                answer={submission ? toDraftAnswer(submission.answer) : answer}
                setAnswer={setAnswer}
                editable={editable}
                mark={submission ? (submission.isCorrect ? "correct" : "incorrect") : undefined}
              />

              {locked && (
                <p className="flex items-center justify-center gap-2 rounded-2xl bg-slate-900/45 p-3 text-center font-bold text-white backdrop-blur-md">
                  <Lock className="h-5 w-5" />
                  Son tarix bitib, bu suala cavab göndərmək mümkün deyil.
                </p>
              )}
            </div>
          </PhaseScreen>

          {!submission && !locked && (
            <div className="sticky bottom-3 z-20 mt-1 flex items-stretch gap-2">
              <NavArrow
                direction="previous"
                disabled={selectedIndex === 0}
                onClick={() => goTo(selectedIndex - 1)}
              />
              <ConfirmButton
                sticky={false}
                disabled={saving || !isAnswerReady(task.type, answer, task.options)}
                saving={saving}
                onClick={() => void confirm()}
              />
              <NavArrow
                direction="next"
                disabled={selectedIndex >= tasks.length - 1}
                onClick={() => goTo(selectedIndex + 1)}
              />
            </div>
          )}
          {locked && (
            <div className="flex justify-between gap-2">
              <NavArrow
                direction="previous"
                disabled={selectedIndex === 0}
                onClick={() => goTo(selectedIndex - 1)}
              />
              <NavArrow
                direction="next"
                disabled={selectedIndex >= tasks.length - 1}
                onClick={() => goTo(selectedIndex + 1)}
              />
            </div>
          )}
        </div>
      )}

      {details && task && submission && (
        <ResultPanel
          key={task._id}
          isCorrect={submission.isCorrect}
          allDone={allDone}
          correctCount={correctCount}
          total={tasks.length}
          canGoPrevious={selectedIndex > 0}
          onPrevious={() => goTo(selectedIndex - 1)}
          onNext={() => {
            const next = nextOpenIndex();
            if (next >= 0) goTo(next);
            else if (selectedIndex < tasks.length - 1) goTo(selectedIndex + 1);
            else {
              playSfx("fanfare");
              setFinishedOpen(true);
            }
          }}
          nextLabel={
            nextOpenIndex() >= 0
              ? "Növbəti sual"
              : selectedIndex < tasks.length - 1
                ? "Növbəti"
                : "Nəticəyə bax"
          }
        />
      )}

      <AnimatePresence>
        {details && (finishedOpen || rankingOpen) && (
          <ResultsOverlay
            finished={finishedOpen}
            entries={rankEntries(details)}
            correctCount={correctCount}
            total={tasks.length}
            rank={me?.rank}
            onClose={() => {
              setFinishedOpen(false);
              setRankingOpen(false);
            }}
          />
        )}
      </AnimatePresence>
      {finishedOpen && <Confetti />}
    </GameStage>
  );
}

/* ------------------------------------------------------------------ */

function QuestionNav({
  tasks,
  selectedIndex,
  onSelect,
}: {
  tasks: HomeworkTask[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}) {
  const answered = tasks.filter((item) => item.submission).length;
  return (
    <div>
      <div
        role="tablist"
        aria-label="Ev tapşırığının sualları"
        className="flex flex-wrap gap-2"
      >
        {tasks.map((item, index) => {
          const selected = index === selectedIndex;
          const result = item.submission
            ? item.submission.isCorrect
              ? "correct"
              : "incorrect"
            : null;
          return (
            <motion.button
              key={item._id}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={`Sual ${index + 1}${
                result === "correct" ? ", düz" : result === "incorrect" ? ", səhv" : ""
              }`}
              onClick={() => onSelect(index)}
              whileTap={{ scale: 0.9 }}
              animate={{ scale: selected ? 1.12 : 1 }}
              className={`grid h-10 w-10 place-items-center rounded-full text-sm font-black tabular-nums shadow-md transition-colors ${
                result === "correct"
                  ? "bg-emerald-400 text-white"
                  : result === "incorrect"
                    ? "bg-rose-400 text-white"
                    : selected
                      ? "bg-white text-violet-700"
                      : "bg-white/20 text-white hover:bg-white/30"
              } ${selected ? "ring-4 ring-white/80" : ""}`}
            >
              {result === "correct" ? (
                <Check className="h-5 w-5" strokeWidth={3} />
              ) : result === "incorrect" ? (
                <X className="h-5 w-5" strokeWidth={3} />
              ) : (
                index + 1
              )}
            </motion.button>
          );
        })}
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/20">
        <motion.div
          className="h-full rounded-full bg-amber-300"
          initial={false}
          animate={{ width: `${tasks.length ? (answered / tasks.length) * 100 : 0}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>
    </div>
  );
}

function NavArrow({
  direction,
  disabled,
  onClick,
}: {
  direction: "previous" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <motion.button
      type="button"
      disabled={disabled}
      onClick={onClick}
      whileTap={disabled ? undefined : { scale: 0.92 }}
      aria-label={direction === "previous" ? "Əvvəlki sual" : "Növbəti sual"}
      className="grid w-14 shrink-0 place-items-center rounded-2xl bg-white/25 py-4 text-white shadow-[0_6px_0_rgb(0_0_0/0.2)] backdrop-blur-md hover:bg-white/35 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon className="h-6 w-6" strokeWidth={3} />
    </motion.button>
  );
}

function ResultPanel({
  isCorrect,
  allDone,
  correctCount,
  total,
  canGoPrevious,
  onPrevious,
  onNext,
  nextLabel,
}: {
  isCorrect: boolean;
  allDone: boolean;
  correctCount: number;
  total: number;
  canGoPrevious: boolean;
  onPrevious: () => void;
  onNext: () => void;
  nextLabel: string;
}) {
  // Panel kiçildilə bilər ki, şagird öz cavabına rahat baxsın.
  const [collapsed, setCollapsed] = useState(false);
  const Icon = isCorrect ? CircleCheck : CircleX;
  return (
    <motion.aside
      role="status"
      aria-live="polite"
      initial={{ y: 120, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-lg overflow-hidden rounded-3xl border border-white/30 bg-slate-900/45 text-white shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center gap-3 p-3">
        <motion.span
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 14, delay: 0.1 }}
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white shadow-lg"
          style={{ color: isCorrect ? "#2fb67c" : "#e5484d" }}
        >
          <Icon className="h-7 w-7" strokeWidth={2.5} />
        </motion.span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-black leading-tight">
            {isCorrect ? "Düzdür!" : "Səhvdir"}
          </p>
          <p className="truncate text-sm font-semibold text-white/85 tabular-nums">
            {allDone ? "Hamısı tamamlandı · " : ""}
            {correctCount} / {total} düz
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          className="flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-2 text-xs font-bold hover:bg-white/30"
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-4 w-4" /> Aç
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4" /> Kiçilt
            </>
          )}
        </button>
      </div>
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex gap-2 px-3 pb-3">
              <button
                type="button"
                onClick={onPrevious}
                disabled={!canGoPrevious}
                aria-label="Əvvəlki sual"
                className="grid w-12 shrink-0 place-items-center rounded-2xl bg-white/20 text-white hover:bg-white/30 disabled:opacity-40"
              >
                <ChevronLeft className="h-6 w-6" strokeWidth={3} />
              </button>
              <motion.button
                type="button"
                onClick={onNext}
                whileTap={{ scale: 0.97, y: 2 }}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white py-3 text-lg font-black text-violet-700 shadow-[0_5px_0_rgb(0_0_0/0.25)]"
              >
                {nextLabel}
                <ChevronRight className="h-5 w-5" strokeWidth={3} />
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}

function ResultsOverlay({
  finished,
  entries,
  correctCount,
  total,
  rank,
  onClose,
}: {
  finished: boolean;
  entries: GameRankEntry[];
  correctCount: number;
  total: number;
  rank?: number;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-3 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={finished ? "Ev tapşırığı bitdi" : "Sıralama"}
        initial={{ scale: 0.9, y: 30 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 30 }}
        transition={{ type: "spring", stiffness: 260, damping: 22 }}
        onClick={(event) => event.stopPropagation()}
        className="game-scroll relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl border border-white/25 p-5 text-white shadow-2xl"
        style={{
          background:
            "radial-gradient(circle at 50% 0%, #8b5cf6 0%, #4c2a9e 65%, #2a185c 100%)",
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Bağla"
          className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-white/20 hover:bg-white/30"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="mb-5 text-center">
          <motion.span
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 14 }}
            className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white text-amber-500 shadow-xl"
          >
            <Trophy className="h-9 w-9" strokeWidth={2.5} />
          </motion.span>
          <h2 className="mt-3 text-2xl font-black">
            {finished ? "Ev tapşırığı bitdi!" : "Sıralama"}
          </h2>
          <p className="mt-1 font-bold text-white/85 tabular-nums">
            {correctCount} / {total} düz cavab
            {rank ? ` · ${rank}. yer` : ""}
          </p>
        </div>
        {finished && entries.length > 0 && (
          <div className="mb-6">
            <GamePodium entries={entries} compact unit="düz" />
          </div>
        )}
        <p className="mb-2 text-center text-xs font-extrabold uppercase tracking-wider text-white/70">
          Düz cavabların sayına görə
        </p>
        <GameLeaderboard entries={entries} limit={finished ? 5 : 10} compact />
      </motion.div>
    </motion.div>
  );
}
