"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlarmClock,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  CircleMinus,
  CircleX,
  Hourglass,
  RotateCcw,
  Send,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { TaskContent } from "@/src/components/tasks/TaskContent";
import { TaskOptionContent } from "@/src/components/tasks/TaskOptionContent";
import {
  SpecialAnswerField,
  isSpecialAnswerType,
} from "@/src/components/tasks/SpecialAnswerField";
import {
  Confetti,
  CountUp,
  CountdownRing,
  GameAvatar,
  GameLeaderboard,
  GameOptionTile,
  GamePodium,
  GameStage,
  WaitingDots,
  type GameTone,
} from "@/src/components/game/GameKit";
import {
  SoundToggles,
  playSfx,
  useAudioUnlock,
  useCountdownTicks,
  useTransitionSound,
} from "@/src/components/game/GameSound";
import { isAnswerReady, type DraftAnswer } from "@/src/lib/task-answer";
import type { TaskContentBlock, TaskOption, TaskType } from "@/src/models/Task";
import type { LessonData, LiveSubmission } from "./LiveLessonDetail";

export interface ReadyTask {
  _id: string;
  title: string;
  type: TaskType;
  prompt: string;
  contentBlocks: TaskContentBlock[];
  options: TaskOption[];
  iframeCode?: string;
  iframeHeightPx?: number;
}

type Screen =
  | "lobby"
  | "question"
  | "answered"
  | "timeup"
  | "result"
  | "leaderboard"
  | "podium";

function toDraftAnswer(value: unknown): DraftAnswer {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  return "";
}

export function StudentGameStage({
  lesson,
  task,
  answer,
  setAnswer,
  canAnswer,
  reopened,
  saving,
  error,
  secondsRemaining,
  ownSubmission,
  onSubmit,
  user,
}: {
  lesson: LessonData;
  task: ReadyTask | null;
  answer: DraftAnswer;
  setAnswer: (next: DraftAnswer | ((current: DraftAnswer) => DraftAnswer)) => void;
  canAnswer: boolean;
  reopened: boolean;
  saving: boolean;
  error: string;
  secondsRemaining: number;
  ownSubmission?: LiveSubmission;
  onSubmit: (override?: DraftAnswer) => void;
  user: { id: string; name: string; avatar: string };
}) {
  const leaderboard = lesson.leaderboard ?? [];
  const me = leaderboard.find((entry) => entry.isCurrentStudent);

  let screen: Screen;
  if (lesson.status === "draft" || !lesson.hasStarted) screen = "lobby";
  else if (lesson.status === "ended") screen = "podium";
  else if (canAnswer) screen = "question";
  else if (lesson.phase === "answering")
    screen = ownSubmission ? "answered" : "timeup";
  else if (lesson.phase === "leaderboard") screen = "leaderboard";
  else screen = "result";

  const revealed = screen === "result" || screen === "leaderboard" || screen === "podium";
  const isCorrect = ownSubmission?.isCorrect === true;
  const tone: GameTone =
    screen === "result"
      ? !ownSubmission
        ? "neutral"
        : isCorrect
          ? "correct"
          : "incorrect"
      : screen === "podium"
        ? "gold"
        : "default";

  // ---- Səslər: telefonda musiqi yoxdur, yalnız qısa effektlər.
  useAudioUnlock();
  useCountdownTicks(
    secondsRemaining,
    screen === "question" && lesson.phase === "answering",
  );
  useTransitionSound(`${screen}|${lesson.activeTaskIndex}`, (_previous, next) => {
    const current = next.split("|")[0] as Screen;
    if (current === "result") return !ownSubmission ? null : isCorrect ? "correct" : "incorrect";
    if (current === "podium") return "fanfare";
    if (current === "leaderboard") return "whoosh";
    if (current === "timeup") return "timeUp";
    return null;
  });

  // Cavab göndərildikdən sonra şagirdin öz cavabı sualın üzərində görünür.
  const shownAnswer = canAnswer ? answer : toDraftAnswer(ownSubmission?.answer);
  const mark =
    revealed && ownSubmission && typeof ownSubmission.isCorrect === "boolean"
      ? isCorrect
        ? ("correct" as const)
        : ("incorrect" as const)
      : undefined;

  return (
    <GameStage tone={tone}>
      <header className="flex items-center gap-3 px-3 py-3 sm:px-6">
        <Link
          href="/student/live-lessons"
          aria-label="Canlı dərslər siyahısına qayıt"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/20 text-white hover:bg-white/30"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.5} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{lesson.title}</p>
          {screen !== "lobby" && (
            <p className="text-xs font-extrabold uppercase tracking-wider text-white/75">
              Sual {lesson.activeTaskIndex + 1} / {lesson.tabs.length}
            </p>
          )}
        </div>
        <SoundToggles />
        <div className="flex shrink-0 items-center gap-2 rounded-full bg-white/20 py-1 pl-1 pr-3 text-white">
          <GameAvatar src={user.avatar} size={32} />
          <span className="text-sm font-black tabular-nums">{me?.points ?? 0}</span>
        </div>
      </header>

      {error && (
        <p role="alert" className="mx-3 mb-2 rounded-xl bg-white p-3 text-sm font-bold text-rose-600 sm:mx-6">
          {error}
        </p>
      )}

      {screen === "lobby" || !task ? (
        <LobbyScreen name={user.name} avatar={user.avatar} />
      ) : (
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 px-3 pb-44 sm:px-6">
          {canAnswer && reopened && lesson.phase !== "answering" && (
            <p role="status" className="flex items-center justify-center gap-2 rounded-2xl bg-amber-300 p-3 text-center font-black text-slate-900">
              <RotateCcw className="h-5 w-5" />
              Müəllim sənə yenidən cəhd etməyə icazə verdi!
            </p>
          )}

          <div className="flex items-start gap-3">
            <section className="game-question-card min-w-0 flex-1 rounded-3xl bg-white p-4 text-slate-800 shadow-2xl sm:p-6">
              <TaskContent contentBlocks={task.contentBlocks} prompt={task.prompt} />
            </section>
            {screen === "question" && lesson.phase === "answering" && secondsRemaining > 0 && (
              <div className="sticky top-3">
                <CountdownRing seconds={secondsRemaining} total={lesson.durationSeconds} />
              </div>
            )}
          </div>

          <AnswerArea
            task={task}
            answer={shownAnswer}
            setAnswer={setAnswer}
            editable={canAnswer && !saving}
            mark={mark}
          />

          {canAnswer && (
            <ConfirmButton
              disabled={saving || !isAnswerReady(task.type, answer, task.options)}
              saving={saving}
              onClick={() => {
                playSfx("submit");
                onSubmit();
              }}
            />
          )}
        </div>
      )}

      {screen !== "lobby" && screen !== "question" && (
        <StatusPanel
          screenKey={`${screen}-${lesson.activeTaskIndex}`}
          screen={screen}
          lesson={lesson}
          ownSubmission={ownSubmission}
          isCorrect={isCorrect}
          me={me}
        />
      )}
      {screen === "podium" && <Confetti />}
    </GameStage>
  );
}

/* ------------------------------------------------------------------ */

function LobbyScreen({ name, avatar }: { name: string; avatar: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-16 pt-10 text-center text-white">
      <motion.div
        animate={{ y: [0, -12, 0] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
      >
        <GameAvatar src={avatar} size={112} className="border-4 shadow-2xl" />
      </motion.div>
      <div>
        <p className="text-2xl font-black">{name}</p>
        <p className="mt-1 text-lg font-bold text-white/90">Sən oyundasan!</p>
      </div>
      <p className="flex items-center gap-2 text-sm font-semibold text-white/85">
        <Hourglass className="h-4 w-4" />
        Müəllim oyunu başladanda sual burada görünəcək.
      </p>
      <WaitingDots />
    </div>
  );
}

function AnswerArea({
  task,
  answer,
  setAnswer,
  editable,
  mark,
}: {
  task: ReadyTask;
  answer: DraftAnswer;
  setAnswer: (next: DraftAnswer | ((current: DraftAnswer) => DraftAnswer)) => void;
  editable: boolean;
  mark?: "correct" | "incorrect";
}) {
  const multiple = task.type === "multiple_choice";

  if (isSpecialAnswerType(task.type)) {
    return (
      <div
        className={`rounded-3xl bg-white p-4 text-slate-800 shadow-2xl sm:p-6 ${
          mark === "correct"
            ? "ring-8 ring-emerald-400"
            : mark === "incorrect"
              ? "ring-8 ring-rose-400"
              : ""
        }`}
      >
        <SpecialAnswerField
          task={task}
          answer={answer}
          onChange={editable ? setAnswer : undefined}
          disabled={!editable}
        />
      </div>
    );
  }

  if (task.type === "short_answer") {
    return (
      <label
        className={`block rounded-3xl bg-white p-4 shadow-2xl ${
          mark === "correct"
            ? "ring-8 ring-emerald-400"
            : mark === "incorrect"
              ? "ring-8 ring-rose-400"
              : ""
        }`}
      >
        <span className="mb-2 block text-sm font-black text-slate-600">Cavabın</span>
        <input
          value={typeof answer === "string" ? answer : ""}
          onChange={(event) => setAnswer(event.currentTarget.value)}
          maxLength={2000}
          disabled={!editable}
          className="w-full rounded-2xl border-4 border-slate-200 px-4 py-3 text-xl font-bold text-slate-800 outline-none focus:border-violet-500 disabled:bg-slate-50"
          placeholder="Buraya yaz..."
        />
      </label>
    );
  }

  const hasSelection = Array.isArray(answer) ? answer.length > 0 : Boolean(answer);
  return (
    <div
      role={multiple ? "group" : "radiogroup"}
      aria-label="Cavab variantları"
      className="grid gap-3 sm:grid-cols-2"
    >
      {task.options.map((option, index) => {
        const selected = Array.isArray(answer)
          ? answer.includes(option.id)
          : answer === option.id;
        return (
          <GameOptionTile
            key={option.id}
            index={index}
            multiple={multiple}
            selected={selected}
            dimmed={!editable && hasSelection && !selected}
            disabled={!editable}
            mark={selected ? mark : undefined}
            onClick={() => {
              playSfx("select");
              setAnswer((current) => {
                if (!multiple) return option.id;
                const ids = Array.isArray(current) ? current : current ? [current] : [];
                return selected
                  ? ids.filter((id) => id !== option.id)
                  : [...ids, option.id];
              });
            }}
          >
            <TaskOptionContent option={option} />
          </GameOptionTile>
        );
      })}
    </div>
  );
}

function ConfirmButton({
  disabled,
  saving,
  onClick,
}: {
  disabled: boolean;
  saving: boolean;
  onClick: () => void;
}) {
  return (
    <div className="sticky bottom-3 z-20 mt-1">
      <motion.button
        type="button"
        disabled={disabled}
        onClick={onClick}
        whileTap={disabled ? undefined : { scale: 0.97, y: 3 }}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-4 text-xl font-black text-violet-700 shadow-[0_6px_0_rgb(0_0_0/0.25)] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <Send className="h-5 w-5" strokeWidth={2.5} />
        {saving ? "Göndərilir..." : disabled ? "Əvvəlcə cavabı seç" : "Cavabı təsdiqlə"}
      </motion.button>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function StatusPanel({
  screenKey,
  screen,
  lesson,
  ownSubmission,
  isCorrect,
  me,
}: {
  screenKey: string;
  screen: Exclude<Screen, "lobby" | "question">;
  lesson: LessonData;
  ownSubmission?: LiveSubmission;
  isCorrect: boolean;
  me?: NonNullable<LessonData["leaderboard"]>[number];
}) {
  // Hər yeni mərhələdə panel açıq gəlir; şagird onu kiçildib suala baxa bilər.
  const [collapsedKey, setCollapsedKey] = useState<string | null>(null);
  const collapsed = collapsedKey === screenKey;
  const leaderboard = lesson.leaderboard ?? [];

  let icon: LucideIcon;
  let iconColor: string;
  let title: string;
  let subtitle: ReactNode;
  let body: ReactNode = null;

  switch (screen) {
    case "answered":
      icon = Send;
      iconColor = "#7b52cb";
      title = "Cavabın qəbul edildi!";
      subtitle = `Digərləri gözlənilir · ${lesson.answeredCount}/${lesson.totalStudents}`;
      break;
    case "timeup":
      icon = AlarmClock;
      iconColor = "#ea7f22";
      title = "Vaxt bitdi!";
      subtitle = "Müəllim nəticəni göstərənədək gözlə.";
      break;
    case "result":
      icon = !ownSubmission ? CircleMinus : isCorrect ? CircleCheck : CircleX;
      iconColor = !ownSubmission ? "#64748b" : isCorrect ? "#2fb67c" : "#e5484d";
      title = !ownSubmission ? "Cavab vermədin" : isCorrect ? "Düzdür!" : "Səhvdir";
      subtitle = (
        <>
          {ownSubmission && (
            <span className="mr-2 font-black">
              +<CountUp value={ownSubmission.points ?? 0} />
            </span>
          )}
          {me && `Yerin: ${me.rank} · ${me.points ?? 0} xal`}
        </>
      );
      break;
    case "leaderboard":
      icon = Trophy;
      iconColor = "#f5b700";
      title = "Sıralama";
      subtitle = me ? `Yerin: ${me.rank} · ${me.points ?? 0} xal` : "";
      body = <GameLeaderboard entries={leaderboard} compact />;
      break;
    case "podium":
      icon = Trophy;
      iconColor = "#f5b700";
      title = "Oyun bitdi!";
      subtitle = me ? `Sən ${me.rank}. yerdəsən · ${me.points ?? 0} xal` : "";
      body = <GamePodium entries={leaderboard} compact />;
      break;
  }
  const Icon = icon;

  return (
    <motion.aside
      key={screenKey}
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
          style={{ color: iconColor }}
        >
          <Icon className="h-7 w-7" strokeWidth={2.5} />
        </motion.span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-black leading-tight">{title}</p>
          {subtitle && (
            <p className="truncate text-sm font-semibold text-white/85 tabular-nums">{subtitle}</p>
          )}
        </div>
        {screen === "answered" || screen === "timeup" ? (
          <WaitingDots />
        ) : null}
        {body && <button
          type="button"
          onClick={() => setCollapsedKey(collapsed ? null : screenKey)}
          className="flex shrink-0 items-center gap-1 rounded-full bg-white/20 px-3 py-2 text-xs font-bold hover:bg-white/30"
          aria-expanded={!collapsed}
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
        </button>}
      </div>
      <AnimatePresence initial={false}>
        {body && !collapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="game-scroll max-h-[55vh] overflow-y-auto px-3 pb-4"
          >
            {body}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}
