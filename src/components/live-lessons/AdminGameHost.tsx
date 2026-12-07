"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  CircleStop,
  Eye,
  EyeOff,
  Flag,
  Loader2,
  Maximize,
  Minimize,
  Play,
  RotateCcw,
  Timer,
  Trophy,
  Undo2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { TaskContent } from "@/src/components/tasks/TaskContent";
import { TaskOptionContent } from "@/src/components/tasks/TaskOptionContent";
import {
  SpecialAnswerField,
  isSpecialAnswerType,
} from "@/src/components/tasks/SpecialAnswerField";
import { ScoreLeaderboard } from "@/src/components/student/ScoreLeaderboard";
import { InteractiveAnswerView } from "@/src/components/tasks/InteractiveAnswerView";
import { TaskAnswerSummary } from "@/src/components/tasks/TaskAnswerSummary";
import { requestJson } from "@/src/lib/client-api";
import {
  interactiveAnswerList,
  usesInteractiveDefaultData,
  type DraftAnswer,
} from "@/src/lib/task-answer";
import {
  AnswerDistribution,
  Confetti,
  CountdownRing,
  GameAvatar,
  GameLeaderboard,
  GameOptionTile,
  GamePodium,
  GameStage,
  WaitingDots,
} from "@/src/components/game/GameKit";
import { PHASE_LABELS } from "@/src/lib/live-game";
import type { MusicTrack } from "@/src/lib/game-audio";
import {
  SoundToggles,
  useAudioUnlock,
  useCountdownTicks,
  useGameMusic,
  useTransitionSound,
} from "@/src/components/game/GameSound";
import { AnswerDisplay } from "./LiveAnswerDisplay";
import type { LessonData, LessonTask, LiveSubmission } from "./LiveLessonDetail";
import type { ReadyTask } from "./StudentGameStage";

export function AdminGameHost({
  lesson,
  lessonId,
  selectedTab,
  setSelectedTab,
  task,
  displayedTask,
  submissions,
  revealed,
  saving,
  error,
  notice,
  minutes,
  setMinutes,
  secondsRemaining,
  runAction,
  setSubmissionCorrect,
}: {
  lesson: LessonData;
  lessonId: string;
  selectedTab: number;
  setSelectedTab: (index: number) => void;
  task: ReadyTask | null;
  displayedTask: LessonTask | null;
  submissions: LiveSubmission[];
  revealed: boolean;
  saving: boolean;
  error: string;
  notice: string;
  minutes: number;
  setMinutes: (minutes: number) => void;
  secondsRemaining: number;
  runAction: (action: string, extras?: Record<string, unknown>) => Promise<void>;
  setSubmissionCorrect: (submission: LiveSubmission, isCorrect: boolean) => Promise<void>;
}) {
  const [answersOpen, setAnswersOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // Düzgün cavablar yalnız müəllim düyməni basanda yüklənir və göstərilir.
  const [correctAnswers, setCorrectAnswers] = useState<Record<string, unknown> | null>(null);
  const [shownAnswerTaskId, setShownAnswerTaskId] = useState<string | null>(null);
  const [loadingCorrect, setLoadingCorrect] = useState(false);
  const [correctError, setCorrectError] = useState("");
  const showCorrect = Boolean(task && shownAnswerTaskId === task._id);
  const correctAnswer = showCorrect && task ? correctAnswers?.[task._id] : undefined;

  async function toggleCorrectAnswer() {
    if (!task) return;
    if (showCorrect) {
      setShownAnswerTaskId(null);
      return;
    }
    setCorrectError("");
    if (!correctAnswers) {
      setLoadingCorrect(true);
      try {
        const data = await requestJson<{
          tasks: { _id: string; correctAnswer: unknown }[];
        }>(`/api/live-lessons/${lessonId}/teacher`);
        setCorrectAnswers(
          Object.fromEntries(data.tasks.map((row) => [row._id, row.correctAnswer])),
        );
      } catch (cause) {
        setCorrectError(
          cause instanceof Error ? cause.message : "Düzgün cavabı yükləmək olmadı.",
        );
        return;
      } finally {
        setLoadingCorrect(false);
      }
    }
    setShownAnswerTaskId(task._id);
  }

  useEffect(() => {
    const update = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }

  const isLive = lesson.status === "live";
  const isActiveTab = selectedTab === lesson.activeTaskIndex;
  const isLastTask = lesson.activeTaskIndex >= lesson.tabs.length - 1;
  const leaderboard = lesson.leaderboard ?? [];
  const showTimer =
    isLive && isActiveTab && lesson.phase === "answering" && secondsRemaining > 0;
  const timerRunning = isLive && lesson.phase === "answering" && secondsRemaining > 0;

  // ---- Səslər: musiqi proyektorda (müəllim ekranında) çalır.
  useAudioUnlock();
  const musicTrack: MusicTrack | null =
    lesson.status !== "live" || lesson.phase === "leaderboard"
      ? "lobby"
      : timerRunning
        ? "question"
        : null;
  useGameMusic(musicTrack, musicTrack === "question" && secondsRemaining <= 5);
  useCountdownTicks(secondsRemaining, timerRunning);
  useTransitionSound(
    `${lesson.status}|${lesson.phase}|${lesson.activeTaskIndex}`,
    (_previous, next) => {
      const [status, phase] = next.split("|");
      if (status === "ended") return "fanfare";
      if (phase === "reveal") return "reveal";
      if (phase === "leaderboard" || phase === "answering") return "whoosh";
      return null;
    },
  );
  useTransitionSound(lesson.answeredCount, (previous, next) =>
    next > previous ? "pop" : null,
  );
  useTransitionSound(
    isLive && lesson.phase === "answering" && secondsRemaining === 0 ? "timeup" : "running",
    (_previous, next) => (next === "timeup" ? "timeUp" : null),
  );

  // Variantlar üzrə paylanma: yalnız nəticə açıqlananda göstərilir.
  const distribution = useMemo(() => {
    if (!task || isSpecialAnswerType(task.type) || task.type === "short_answer") {
      return null;
    }
    const counts = task.options.map(() => 0);
    for (const submission of submissions) {
      const values = Array.isArray(submission.answer)
        ? submission.answer
        : [submission.answer];
      for (const value of values) {
        const index = task.options.findIndex((option) => option.id === value);
        if (index >= 0) counts[index] += 1;
      }
    }
    return counts;
  }, [submissions, task]);
  const correctCount = submissions.filter((submission) => submission.isCorrect).length;

  const panel =
    lesson.status === "ended"
      ? "podium"
      : isLive && lesson.phase === "leaderboard"
        ? "leaderboard"
        : null;

  return (
    <GameStage tone={lesson.status === "ended" ? "gold" : "default"}>
      {/* ----------------------------------------------------- üst panel */}
      <header className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/admin/live-lessons"
          aria-label="Canlı dərslərə qayıt"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/20 text-white hover:bg-white/30"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.5} />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-black text-white sm:text-xl">{lesson.title}</h1>
          <p className="truncate text-xs font-bold text-white/75">{lesson.groupName}</p>
        </div>

        <div
          role="tablist"
          aria-label="Dərs sualları"
          className="order-last flex w-full flex-wrap justify-center gap-2 lg:order-none lg:w-auto lg:flex-1"
        >
          {lesson.tabs.map((tab, index) => {
            const selected = selectedTab === index;
            const active = isLive && lesson.activeTaskIndex === index;
            return (
              <button
                key={tab._id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`Sual ${index + 1}: ${tab.title}`}
                title={tab.title}
                onClick={() => setSelectedTab(index)}
                className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-black transition ${
                  selected
                    ? "bg-white text-violet-700 shadow-lg"
                    : index < lesson.activeTaskIndex || lesson.status === "ended"
                      ? "bg-white/35 text-white"
                      : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                {index + 1}
                {active && (
                  <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
                )}
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {isLive && (
            <span className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-2 text-sm font-black tabular-nums text-white">
              <Users className="h-4 w-4" />
              {lesson.answeredCount}/{lesson.totalStudents}
            </span>
          )}
          <ScoreLeaderboard
            title="Canlı dərsin ümumi sıralaması"
            description="Düz cavab sürətə görə 500-1000 xal qazandırır. Cari sual nəticə göstəriləndən sonra sıralamaya əlavə olunur."
            entries={leaderboard}
          />
          <SoundToggles withMusic />
          <HeaderIconButton
            label={answersOpen ? "Cavabları gizlət" : "Şagird cavabları"}
            onClick={() => setAnswersOpen((open) => !open)}
            active={answersOpen}
          >
            <Eye className="h-5 w-5" />
            {submissions.length > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-black text-slate-900">
                {submissions.length}
              </span>
            )}
          </HeaderIconButton>
          <HeaderIconButton
            label={isFullscreen ? "Tam ekrandan çıx" : "Tam ekran"}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </HeaderIconButton>
        </div>
      </header>

      <AnimatePresence>
        {(error || correctError || notice) && (
          <motion.p
            key={error || correctError || notice}
            role={error || correctError ? "alert" : "status"}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`mx-auto mb-2 w-fit max-w-[90%] rounded-full px-4 py-2 text-sm font-bold shadow-lg ${
              error || correctError
                ? "bg-white text-rose-600"
                : "bg-emerald-400 text-emerald-950"
            }`}
          >
            {error || correctError || notice}
          </motion.p>
        )}
      </AnimatePresence>

      {/* ----------------------------------------------------- əsas səhnə */}
      <div
        className={`mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 pb-48 transition-[padding] sm:px-6 ${
          answersOpen ? "xl:pr-[26rem]" : ""
        }`}
      >
        {lesson.status === "draft" && <LobbyRoster lesson={lesson} />}
        {task ? (
          <>
            <div className="flex items-start gap-4">
              <section className="game-question-card min-w-0 flex-1 rounded-3xl bg-white p-5 text-slate-800 shadow-2xl sm:p-7">
                <p className="mb-2 text-xs font-black uppercase tracking-wider text-violet-500">
                  Sual {selectedTab + 1} / {lesson.tabs.length}
                  {!isActiveTab && isLive && " · önizləmə"}
                </p>
                <TaskContent contentBlocks={task.contentBlocks} prompt={task.prompt} />
              </section>
              {showTimer && (
                <div className="sticky top-3 hidden sm:block">
                  <CountdownRing
                    seconds={secondsRemaining}
                    total={lesson.durationSeconds}
                    size={92}
                  />
                </div>
              )}
            </div>

            {revealed && distribution && (
              <motion.section
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl border border-white/25 bg-white/10 p-4 backdrop-blur-sm"
              >
                <AnswerDistribution counts={distribution} />
              </motion.section>
            )}

            {isSpecialAnswerType(task.type) ? (
              <div
                className={`rounded-3xl bg-white p-4 text-slate-800 shadow-2xl transition sm:p-6 ${
                  showCorrect ? "ring-8 ring-emerald-400" : ""
                }`}
              >
                {showCorrect && <CorrectBadge />}
                {showCorrect &&
                task.type === "interactive" &&
                usesInteractiveDefaultData(task.iframeCode) &&
                interactiveAnswerList(correctAnswer).length ? (
                  <InteractiveAnswerView
                    key={`correct-${task._id}`}
                    source={{
                      code: task.iframeCode ?? "",
                      heightPx: task.iframeHeightPx,
                      title: task.title,
                    }}
                    answers={interactiveAnswerList(correctAnswer)}
                    label="Düzgün həll"
                  />
                ) : showCorrect && task.type === "interactive" ? (
                  <TaskAnswerSummary
                    answer={correctAnswer}
                    type={task.type}
                    options={task.options}
                  />
                ) : (
                  <SpecialAnswerField
                    key={`${task._id}-${showCorrect}`}
                    task={task}
                    answer={showCorrect ? toDraftAnswer(correctAnswer) : []}
                    disabled
                  />
                )}
              </div>
            ) : task.type === "short_answer" ? (
              showCorrect ? (
                <div className="rounded-3xl bg-white p-5 text-xl font-black text-slate-800 shadow-2xl ring-8 ring-emerald-400">
                  <CorrectBadge />
                  <TaskAnswerSummary
                    answer={correctAnswer}
                    type={task.type}
                    options={task.options}
                  />
                </div>
              ) : (
                <p className="rounded-3xl bg-white/15 p-4 text-center font-bold text-white">
                  Şagirdlər cavabı mətn kimi yazacaq.
                </p>
              )
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {task.options.map((option, index) => {
                  const isCorrectOption =
                    showCorrect &&
                    (Array.isArray(correctAnswer)
                      ? correctAnswer.includes(option.id)
                      : correctAnswer === option.id);
                  return (
                  <GameOptionTile
                    key={`${option.id}-${showCorrect}`}
                    index={index}
                    multiple={task.type === "multiple_choice"}
                    disabled
                    mark={isCorrectOption ? "correct" : undefined}
                    dimmed={showCorrect && !isCorrectOption}
                  >
                    <TaskOptionContent option={option} />
                  </GameOptionTile>
                  );
                })}
              </div>
            )}

            {revealed && !distribution && submissions.length > 0 && (
              <p className="mx-auto flex items-center gap-4 rounded-full bg-white/15 px-5 py-2 font-black text-white">
                <span className="flex items-center gap-1 text-emerald-300">
                  <Check className="h-5 w-5" strokeWidth={3} /> {correctCount} düz
                </span>
                <span className="flex items-center gap-1 text-rose-300">
                  <X className="h-5 w-5" strokeWidth={3} /> {submissions.length - correctCount} səhv
                </span>
              </p>
            )}
          </>
        ) : (
          <p className="rounded-3xl bg-white/15 p-8 text-center font-bold text-white">
            Bu dərsdə sual yoxdur.
          </p>
        )}
      </div>

      {/* ----------------------------------------------------- cavablar paneli */}
      <AnimatePresence>
        {answersOpen && (
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="fixed bottom-0 right-0 top-0 z-50 flex w-full max-w-md flex-col border-l border-white/30 bg-white/95 shadow-2xl backdrop-blur-md"
            aria-label="Şagirdlərin cavabları"
          >
            <div className="flex items-center gap-3 border-b border-slate-200 p-4">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-black text-slate-800">
                  Cavablar · {selectedTab + 1}. sual
                </h2>
                <p className="text-xs font-semibold text-slate-500">
                  {revealed
                    ? "Nəticə açıqlanıb: düzgünlük və xallar göstərilir."
                    : "Nəticə göstərilənədək yalnız göndərilmə sırası görünür."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAnswersOpen(false)}
                aria-label="Bağla"
                className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="game-scroll game-scroll--light flex-1 space-y-2 overflow-y-auto p-3">
              {submissions.length === 0 && (
                <li className="p-6 text-center text-sm text-slate-500">
                  Bu sual üçün hələ cavab yoxdur.
                </li>
              )}
              {submissions.map((submission, index) => {
                const student =
                  typeof submission.studentId === "string" ? null : submission.studentId;
                return (
                  <li
                    key={submission._id}
                    className={`flex flex-wrap items-center gap-2 rounded-2xl border p-3 text-slate-800 ${
                      revealed && submission.isCorrect
                        ? "border-emerald-200 bg-emerald-50"
                        : revealed
                          ? "border-rose-200 bg-rose-50"
                          : "border-slate-200 bg-white"
                    }`}
                  >
                    <span className="w-5 text-sm font-black text-slate-400">{index + 1}</span>
                    <GameAvatar src={student?.avatar} size={32} />
                    <span className="min-w-0 flex-1 truncate font-bold">
                      {student?.name ?? "Şagird"}
                    </span>
                    {revealed && (
                      <span
                        className={`flex items-center gap-1 text-sm font-black tabular-nums ${
                          submission.isCorrect ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {submission.isCorrect ? (
                          <Check className="h-4 w-4" strokeWidth={3} aria-label="Düz" />
                        ) : (
                          <X className="h-4 w-4" strokeWidth={3} aria-label="Səhv" />
                        )}
                        {typeof submission.points === "number" && `+${submission.points}`}
                      </span>
                    )}
                    <div className="w-full pl-7">
                      <AnswerDisplay answer={submission.answer} task={displayedTask} />
                    </div>
                    <div className="flex w-full flex-wrap gap-2 pl-7">
                      <SmallAction
                        disabled={saving}
                        tone={submission.isCorrectOverride ? "success" : "default"}
                        onClick={() =>
                          void setSubmissionCorrect(submission, !submission.isCorrectOverride)
                        }
                      >
                        {submission.isCorrectOverride ? (
                          <>
                            <Undo2 className="h-3.5 w-3.5" /> Düz qeydi geri al
                          </>
                        ) : (
                          <>
                            <Check className="h-3.5 w-3.5" /> Düz qəbul et
                          </>
                        )}
                      </SmallAction>
                      {isLive && isActiveTab && student && (
                        <SmallAction
                          disabled={saving || submission.reopened}
                          onClick={() =>
                            void runAction("reopen-student", { studentId: student._id })
                          }
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {submission.reopened ? "Yenidən cavab açıqdır" : "Yenidən cəhd ver"}
                        </SmallAction>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* ----------------------------------------------------- sıralama / podium */}
      {panel && (
        <ResultsPanel key={`${panel}-${lesson.activeTaskIndex}`} kind={panel} lesson={lesson} />
      )}
      {panel === "podium" && <Confetti />}

      {/* ----------------------------------------------------- idarəetmə */}
      <ControlDock
        lesson={lesson}
        isActiveTab={isActiveTab}
        isLastTask={isLastTask}
        selectedTab={selectedTab}
        saving={saving}
        minutes={minutes}
        setMinutes={setMinutes}
        secondsRemaining={secondsRemaining}
        runAction={runAction}
        goToActive={() => setSelectedTab(lesson.activeTaskIndex)}
        hasTask={Boolean(task)}
        showCorrect={showCorrect}
        loadingCorrect={loadingCorrect}
        onToggleCorrect={() => void toggleCorrectAnswer()}
        goToNext={() => setSelectedTab(lesson.activeTaskIndex + 1)}
      />
    </GameStage>
  );
}

/* ================================================================== */

function toDraftAnswer(value: unknown): DraftAnswer {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  return [];
}

function CorrectBadge() {
  return (
    <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-sm font-black text-emerald-700">
      <CheckCheck className="h-4 w-4" /> Düzgün cavab
    </p>
  );
}

function HeaderIconButton({
  label,
  onClick,
  active,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      aria-pressed={active}
      className={`relative grid h-10 w-10 place-items-center rounded-full text-white transition ${
        active ? "bg-white/40" : "bg-white/20 hover:bg-white/30"
      }`}
    >
      {children}
    </button>
  );
}

function SmallAction({
  children,
  onClick,
  disabled,
  tone = "default",
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "success";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition disabled:opacity-50 ${
        tone === "success"
          ? "border-emerald-300 bg-emerald-100 text-emerald-800"
          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}

function LobbyRoster({ lesson }: { lesson: LessonData }) {
  const students = lesson.leaderboard ?? [];
  return (
    <div className="flex flex-col items-center gap-6 pb-6 pt-6 text-center text-white">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="rounded-3xl bg-white px-8 py-5 text-slate-800 shadow-2xl"
      >
        <p className="text-xs font-black uppercase tracking-widest text-violet-500">
          Oyun gözləmə otağı
        </p>
        <p className="mt-1 text-3xl font-black sm:text-4xl">{lesson.groupName}</p>
        <p className="mt-2 text-sm font-semibold text-slate-500">
          Şagirdlər «Canlı dərslər» bölməsindən bu dərsə daxil olsunlar.
        </p>
      </motion.div>
      <div className="flex items-center gap-3 text-lg font-black">
        <Users className="h-6 w-6" /> {students.length} şagird
        <WaitingDots />
      </div>
      <ul className="flex max-w-4xl flex-wrap justify-center gap-3">
        {students.map((student, index) => (
          <motion.li
            key={student.studentId}
            initial={{ opacity: 0, y: -30, scale: 0.6 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: index * 0.05, type: "spring", stiffness: 260, damping: 16 }}
            className="flex items-center gap-2 rounded-full bg-white/90 py-1 pl-1 pr-4 font-bold text-slate-800 shadow-lg"
          >
            <GameAvatar src={student.avatar} size={36} />
            {student.name}
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

function ResultsPanel({
  kind,
  lesson,
}: {
  kind: "leaderboard" | "podium";
  lesson: LessonData;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const entries = lesson.leaderboard ?? [];
  return (
    <motion.aside
      initial={{ y: 160, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 240, damping: 24 }}
      className="fixed inset-x-3 bottom-28 z-40 mx-auto max-w-2xl overflow-hidden rounded-3xl border border-white/30 bg-slate-900/50 text-white shadow-2xl backdrop-blur-md"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 p-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-amber-500 shadow-lg">
          <Trophy className="h-6 w-6" strokeWidth={2.5} />
        </span>
        <p className="flex-1 text-xl font-black">
          {kind === "podium" ? "Qaliblər" : "Sıralama"}
        </p>
        <button
          type="button"
          onClick={() => setCollapsed((value) => !value)}
          aria-expanded={!collapsed}
          className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-2 text-xs font-bold hover:bg-white/30"
        >
          {collapsed ? (
            <>
              <ChevronUp className="h-4 w-4" /> Aç
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4" /> Suala bax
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
            className="game-scroll max-h-[55vh] overflow-y-auto px-4 pb-5"
          >
            {kind === "podium" ? (
              <GamePodium entries={entries} />
            ) : (
              <GameLeaderboard entries={entries} pinCurrent={false} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}

function ControlDock({
  lesson,
  isActiveTab,
  isLastTask,
  selectedTab,
  saving,
  minutes,
  setMinutes,
  secondsRemaining,
  runAction,
  goToActive,
  goToNext,
  hasTask,
  showCorrect,
  loadingCorrect,
  onToggleCorrect,
}: {
  lesson: LessonData;
  isActiveTab: boolean;
  isLastTask: boolean;
  selectedTab: number;
  saving: boolean;
  minutes: number;
  setMinutes: (minutes: number) => void;
  secondsRemaining: number;
  runAction: (action: string, extras?: Record<string, unknown>) => Promise<void>;
  goToActive: () => void;
  goToNext: () => void;
  hasTask: boolean;
  showCorrect: boolean;
  loadingCorrect: boolean;
  onToggleCorrect: () => void;
}) {
  const isLive = lesson.status === "live";
  const canStartSelected = lesson.status !== "ended" && (!isLive || !isActiveTab);
  const timerRunning = isLive && lesson.phase === "answering" && secondsRemaining > 0;

  // Xananı boş qoymaq və rahat yazmaq üçün mətn kimi saxlanılır.
  const [minutesDraft, setMinutesDraft] = useState(String(minutes));
  const parsedMinutes = Number(minutesDraft);
  const minutesValid =
    /^\d+$/.test(minutesDraft) && parsedMinutes >= 1 && parsedMinutes <= 60;

  // Əsas (sağdakı) düymə: hər mərhələdə yalnız bir dənə.
  let primary: ReactNode = null;
  if (canStartSelected) {
    primary = (
      <DockButton
        tone="primary"
        disabled={saving || !minutesValid}
        onClick={() =>
          void runAction("start", {
            taskIndex: selectedTab,
            durationSeconds: parsedMinutes * 60,
          })
        }
      >
        <Play className="h-5 w-5 shrink-0" fill="currentColor" />
        {lesson.status === "draft" ? "Oyunu başlat" : `${selectedTab + 1}. sualı başlat`}
      </DockButton>
    );
  } else if (isLive && isActiveTab) {
    primary =
      lesson.phase === "answering" ? (
        <DockButton tone="primary" disabled={saving} onClick={() => void runAction("reveal")}>
          <Eye className="h-5 w-5 shrink-0" /> Nəticəni göstər
        </DockButton>
      ) : isLastTask ? (
        <DockButton tone="gold" disabled={saving} onClick={() => void runAction("end")}>
          <Flag className="h-5 w-5 shrink-0" /> Oyunu bitir
        </DockButton>
      ) : (
        <DockButton
          tone="primary"
          disabled={saving}
          onClick={() => {
            goToNext();
            void runAction("next-task");
          }}
        >
          Növbəti sual <ArrowRight className="h-5 w-5 shrink-0" />
        </DockButton>
      );
  }

  return (
    <div className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-4xl flex-nowrap items-center gap-2 rounded-3xl border border-white/30 bg-slate-900/55 p-2.5 text-white shadow-2xl backdrop-blur-md sm:gap-3 sm:p-3">
      {/* Sol: mərhələ və taymer */}
      <span className="flex min-w-0 shrink items-center gap-2 rounded-full bg-white/15 px-3 py-2 text-sm font-black">
        <span className="truncate">
          {lesson.status === "draft"
            ? "Hazırlıq"
            : lesson.status === "ended"
              ? "Oyun bitdi"
              : `${lesson.activeTaskIndex + 1}. sual · ${PHASE_LABELS[lesson.phase]}`}
        </span>
        {timerRunning && (
          <span className="flex shrink-0 items-center gap-1 border-l border-white/30 pl-2 font-mono tabular-nums">
            <Timer className="h-4 w-4" />
            {Math.floor(secondsRemaining / 60)}:{String(secondsRemaining % 60).padStart(2, "0")}
          </span>
        )}
      </span>

      {/* Orta: köməkçi düymələr (dar ekranda yalnız ikon) */}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {hasTask && (
          <DockButton
            tone={showCorrect ? "success" : "default"}
            disabled={loadingCorrect}
            onClick={onToggleCorrect}
            label={showCorrect ? "Düzgün cavabı geri al" : "Düzgün cavabı göstər"}
            pressed={showCorrect}
          >
            {loadingCorrect ? (
              <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
            ) : showCorrect ? (
              <EyeOff className="h-5 w-5 shrink-0" />
            ) : (
              <CheckCheck className="h-5 w-5 shrink-0" />
            )}
            <span className="hidden lg:inline">Düzgün cavab</span>
          </DockButton>
        )}
        {isLive && isActiveTab && timerRunning && (
          <DockButton
            disabled={saving}
            onClick={() => void runAction("stop-task")}
            label="Vaxtı dayandır"
          >
            <CircleStop className="h-5 w-5 shrink-0" />
            <span className="hidden lg:inline">Vaxtı dayandır</span>
          </DockButton>
        )}
        {isLive && isActiveTab && lesson.phase === "reveal" && (
          <DockButton
            disabled={saving}
            onClick={() => void runAction("leaderboard")}
            label="Sıralamanı göstər"
          >
            <Trophy className="h-5 w-5 shrink-0" />
            <span className="hidden lg:inline">Sıralama</span>
          </DockButton>
        )}
        {isLive && !isActiveTab && (
          <DockButton onClick={goToActive} label="Aktiv suala qayıt">
            <Undo2 className="h-5 w-5 shrink-0" />
            <span className="hidden lg:inline">Aktiv suala qayıt</span>
          </DockButton>
        )}
        {canStartSelected && (
          <label className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-white/15 py-1 pl-3 pr-1 text-sm font-bold">
            <Timer className="h-4 w-4" />
            <input
              type="text"
              inputMode="numeric"
              value={minutesDraft}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => {
                const value = event.currentTarget.value.replace(/\D/g, "").slice(0, 2);
                setMinutesDraft(value);
                const next = Number(value);
                if (value && next >= 1 && next <= 60) setMinutes(next);
              }}
              onBlur={() => {
                if (!minutesValid) setMinutesDraft(String(minutes));
              }}
              aria-label="Vaxt (dəqiqə, 1-60)"
              aria-invalid={!minutesValid}
              className={`w-11 rounded-xl bg-white px-1 py-1.5 text-center font-black text-slate-800 outline-none ${
                minutesValid ? "" : "ring-2 ring-rose-400"
              }`}
            />
            <span className="pr-1">dəq</span>
          </label>
        )}
      </div>

      {/* Sağ: əsas düymə */}
      {primary && <div className="shrink-0">{primary}</div>}
    </div>
  );
}

function DockButton({
  children,
  onClick,
  disabled,
  label,
  pressed,
  tone = "default",
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  /** Yalnız ikon görünəndə ekran oxuyucusu və ipucu üçün ad. */
  label?: string;
  pressed?: boolean;
  tone?: "default" | "primary" | "gold" | "success";
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      whileTap={disabled ? undefined : { scale: 0.96, y: 2 }}
      className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-2xl px-3 text-sm font-black transition-colors disabled:opacity-50 sm:px-4 sm:text-base ${
        tone === "primary"
          ? "bg-white text-violet-700 shadow-[0_4px_0_rgb(0_0_0/0.25)]"
          : tone === "gold"
            ? "bg-amber-400 text-slate-900 shadow-[0_4px_0_rgb(0_0_0/0.25)]"
            : tone === "success"
              ? "bg-emerald-400 text-emerald-950"
              : "bg-white/20 text-white hover:bg-white/30"
      }`}
    >
      {children}
    </motion.button>
  );
}
