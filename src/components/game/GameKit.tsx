"use client";

// Oyun üslubu üçün təkrar istifadə olunan komponentlər:
// canlı dərsin şagird ekranı, müəllimin böyük ekranı və ev tapşırığı üçün.

import Image from "next/image";
import {
  AnimatePresence,
  animate,
  motion,
  useReducedMotion,
} from "framer-motion";
import {
  Check,
  Circle,
  Crown,
  Hexagon,
  Medal,
  Star,
  Triangle,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

/* ---------------------------------------------------------------- tiles */

export const GAME_TILE_STYLES: {
  bg: string;
  shadow: string;
  Icon: LucideIcon;
}[] = [
  { bg: "#f2545b", shadow: "#b8363c", Icon: Triangle },
  { bg: "#2b9eda", shadow: "#1d6f9b", Icon: Hexagon },
  { bg: "#f5b700", shadow: "#b38600", Icon: Circle },
  { bg: "#2fb67c", shadow: "#1f7f56", Icon: Star },
  { bg: "#8b5cf6", shadow: "#6236c4", Icon: Triangle },
  { bg: "#ec4899", shadow: "#ad2f6c", Icon: Hexagon },
];

export function gameTileStyle(index: number) {
  return GAME_TILE_STYLES[index % GAME_TILE_STYLES.length];
}

export function GameOptionTile({
  index,
  selected,
  dimmed,
  disabled,
  multiple,
  mark,
  onClick,
  children,
}: {
  index: number;
  selected?: boolean;
  dimmed?: boolean;
  disabled?: boolean;
  multiple?: boolean;
  /** Nəticədə şagirdin seçdiyi variantın üzərindəki nişan. */
  mark?: "correct" | "incorrect";
  onClick?: () => void;
  children: ReactNode;
}) {
  const { bg, shadow, Icon } = gameTileStyle(index);
  return (
    <motion.button
      type="button"
      role={multiple ? "checkbox" : "radio"}
      aria-checked={Boolean(selected)}
      disabled={disabled}
      onClick={onClick}
      initial={{ opacity: 0, y: 24, scale: 0.92 }}
      animate={{
        opacity: dimmed ? 0.35 : 1,
        y: 0,
        scale: selected ? 1.02 : 1,
      }}
      transition={{ delay: index * 0.06, type: "spring", stiffness: 320, damping: 22 }}
      whileTap={disabled ? undefined : { scale: 0.96, y: 4 }}
      className="game-tile relative flex min-h-[5.5rem] w-full min-w-0 items-center gap-3 rounded-2xl p-3 text-left text-lg font-extrabold text-white sm:min-h-28 sm:p-4"
      style={{
        background: bg,
        boxShadow: `0 6px 0 ${shadow}`,
        outline: selected ? "4px solid white" : undefined,
        outlineOffset: selected ? "-4px" : undefined,
      }}
    >
      <Icon
        aria-hidden="true"
        className="h-8 w-8 shrink-0 drop-shadow"
        fill="white"
        strokeWidth={1.5}
      />
      <span className="game-tile-content min-w-0 flex-1 break-words">
        {children}
      </span>
      {mark ? (
        <motion.span
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 14 }}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white shadow-lg ${
            mark === "correct" ? "text-emerald-600" : "text-rose-600"
          }`}
          aria-label={mark === "correct" ? "Sənin cavabın düzdür" : "Sənin cavabın səhvdir"}
        >
          {mark === "correct" ? (
            <Check className="h-6 w-6" strokeWidth={3.5} />
          ) : (
            <X className="h-6 w-6" strokeWidth={3.5} />
          )}
        </motion.span>
      ) : (
        <span
          aria-hidden="true"
          className={`grid h-8 w-8 shrink-0 place-items-center border-4 border-white ${
            multiple ? "rounded-lg" : "rounded-full"
          } ${selected ? "bg-white text-slate-900" : ""}`}
        >
          {selected && <Check className="h-4 w-4" strokeWidth={4} />}
        </span>
      )}
    </motion.button>
  );
}

/* ---------------------------------------------------------------- timer */

export function CountdownRing({
  seconds,
  total,
  size = 64,
}: {
  seconds: number;
  total: number;
  size?: number;
}) {
  const radius = size / 2 - 5;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.max(0, Math.min(1, seconds / total)) : 0;
  const urgent = seconds > 0 && seconds <= 5;
  return (
    <motion.div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      animate={urgent ? { scale: [1, 1.12, 1] } : { scale: 1 }}
      transition={urgent ? { duration: 1, repeat: Infinity } : undefined}
      aria-label={`${seconds} saniyə qalıb`}
      role="timer"
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="rgb(255 255 255 / 0.15)"
          stroke="rgb(255 255 255 / 0.25)"
          strokeWidth={6}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={urgent ? "#f2545b" : "white"}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          style={{ transition: "stroke-dashoffset 250ms linear, stroke 200ms" }}
        />
      </svg>
      <span className="absolute font-mono text-xl font-black tabular-nums text-white">
        {seconds}
      </span>
    </motion.div>
  );
}

/* ---------------------------------------------------------------- numbers */

export function CountUp({ value, duration = 1.2 }: { value: number; duration?: number }) {
  const reduce = useReducedMotion();
  const [display, setDisplay] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) return;
    const controls = animate(0, value, {
      duration,
      ease: "easeOut",
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [value, duration, reduce]);
  return <span className="tabular-nums">{reduce ? value : display}</span>;
}

/* ---------------------------------------------------------------- stage */

export type GameTone = "default" | "correct" | "incorrect" | "neutral" | "gold";

const STAGE_BACKGROUNDS: Record<GameTone, string> = {
  default: "linear-gradient(160deg, #5b3cc4 0%, #7b52cb 45%, #3b82c4 100%)",
  correct: "linear-gradient(160deg, #17804f 0%, #2fb67c 100%)",
  incorrect: "linear-gradient(160deg, #a52a3d 0%, #e5484d 100%)",
  neutral: "linear-gradient(160deg, #3f4b5e 0%, #64748b 100%)",
  gold: "radial-gradient(circle at 50% 30%, #8b5cf6 0%, #4c2a9e 60%, #2a185c 100%)",
};

export function GameStage({
  children,
  tone = "default",
}: {
  children: ReactNode;
  tone?: GameTone;
}) {
  return (
    <div
      className="game-stage relative min-h-dvh w-full overflow-x-clip"
      style={{ background: STAGE_BACKGROUNDS[tone], transition: "background 400ms ease" }}
    >
      <div
        className="game-stage-bubbles pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <span />
        <span />
        <span />
        <span />
      </div>
      <div className="relative z-10 flex min-h-full flex-col">{children}</div>
    </div>
  );
}

export function PhaseScreen({
  phaseKey,
  children,
}: {
  phaseKey: string;
  children: ReactNode;
}) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={phaseKey}
        className="flex min-h-0 flex-1 flex-col"
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 1.03, y: -16 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/* ---------------------------------------------------------------- splash */

export function BigIconBadge({
  children,
  color,
}: {
  children: ReactNode;
  color: string;
}) {
  return (
    <motion.div
      initial={{ scale: 0, rotate: -30 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 14 }}
      className="mx-auto grid h-28 w-28 place-items-center rounded-full bg-white text-6xl font-black shadow-2xl"
      style={{ color }}
    >
      {children}
    </motion.div>
  );
}

export function WaitingDots() {
  return (
    <div className="flex justify-center gap-2" aria-hidden="true">
      {[0, 1, 2].map((dot) => (
        <motion.span
          key={dot}
          className="h-3 w-3 rounded-full bg-white"
          animate={{ y: [0, -10, 0], opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.15 }}
        />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- avatar */

export function GameAvatar({
  src,
  size = 48,
  className = "",
}: {
  src?: string;
  size?: number;
  className?: string;
}) {
  return (
    <Image
      src={src || "/avatars/avatar-1.png"}
      alt=""
      width={size}
      height={size}
      className={`shrink-0 rounded-full border-2 border-white bg-white object-cover ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

/* ---------------------------------------------------------------- leaderboard */

export interface GameRankEntry {
  studentId: string;
  name: string;
  avatar?: string;
  rank: number;
  points?: number;
  lastPoints?: number;
  isCurrentStudent?: boolean;
}

export function RankBadge({ rank, size = 28 }: { rank: number; size?: number }) {
  if (rank > 3) {
    return (
      <span
        className="grid shrink-0 place-items-center rounded-full bg-slate-200 text-sm font-black tabular-nums text-slate-700"
        style={{ width: size, height: size }}
      >
        {rank}
      </span>
    );
  }
  const colors = ["#f5b700", "#9aa5b8", "#d98b4b"];
  const Icon = rank === 1 ? Crown : Medal;
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full text-white shadow"
      style={{ width: size, height: size, background: colors[rank - 1] }}
      aria-label={`${rank}. yer`}
    >
      <Icon className="h-4 w-4" strokeWidth={2.5} />
    </span>
  );
}

export function GameLeaderboard({
  entries,
  limit = 5,
  pinCurrent = true,
  compact = false,
}: {
  entries: GameRankEntry[];
  limit?: number;
  pinCurrent?: boolean;
  compact?: boolean;
}) {
  const top = entries.slice(0, limit);
  const current = entries.find((entry) => entry.isCurrentStudent);
  const showPinned =
    pinCurrent && current && !top.some((entry) => entry.studentId === current.studentId);
  return (
    <ol className="mx-auto w-full max-w-xl space-y-2">
      {[...top, ...(showPinned && current ? [current] : [])].map((entry, index) => (
        <motion.li
          layout
          key={entry.studentId}
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: index * 0.08, type: "spring", stiffness: 260, damping: 24 }}
          className={`flex items-center gap-3 rounded-2xl font-extrabold shadow-lg ${
            compact ? "px-3 py-2 text-sm" : "px-4 py-3"
          } ${
            entry.isCurrentStudent
              ? "bg-amber-300 text-slate-900"
              : "bg-white/95 text-slate-800"
          } ${showPinned && entry === current ? "mt-3" : ""}`}
        >
          <RankBadge rank={entry.rank} />
          <GameAvatar src={entry.avatar} size={compact ? 28 : 36} />
          <span className="min-w-0 flex-1 truncate">
            {entry.name}
            {entry.isCurrentStudent && (
              <span className="ml-1 text-sm font-bold opacity-70">(Sən)</span>
            )}
          </span>
          {entry.lastPoints ? (
            <span className="text-sm font-bold text-emerald-600">+{entry.lastPoints}</span>
          ) : null}
          <span className="min-w-14 text-right text-lg tabular-nums">
            <CountUp value={entry.points ?? 0} duration={0.8} />
          </span>
        </motion.li>
      ))}
    </ol>
  );
}

/* ---------------------------------------------------------------- podium */

export function GamePodium({
  entries,
  compact = false,
  unit = "xal",
}: {
  entries: GameRankEntry[];
  compact?: boolean;
  unit?: string;
}) {
  // 2-ci, 1-ci, 3-cü sırası ilə (ortada qalib).
  const byPlace = [entries[1], entries[0], entries[2]];
  const heights = compact ? ["h-16", "h-24", "h-12"] : ["h-28", "h-40", "h-20"];
  const colors = ["#c0c7d4", "#f5b700", "#d98b4b"];
  const places = [2, 1, 3];
  const delays = [0.6, 1.2, 0.2];
  return (
    <div className="mx-auto flex w-full max-w-lg items-end justify-center gap-3">
      {byPlace.map((entry, column) =>
        entry ? (
          <motion.div
            key={entry.studentId}
            className="flex min-w-0 flex-1 flex-col items-center"
            initial={{ opacity: 0, y: 80 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: delays[column], type: "spring", stiffness: 140, damping: 16 }}
          >
            <GameAvatar
              src={entry.avatar}
              size={(places[column] === 1 ? 72 : 56) * (compact ? 0.7 : 1)}
              className={entry.isCurrentStudent ? "ring-4 ring-amber-300" : ""}
            />
            <p className="mt-2 w-full truncate text-center text-sm font-black text-white">
              {entry.name}
            </p>
            <p className="text-xs font-bold tabular-nums text-white/80">
              {entry.points ?? 0} {unit}
            </p>
            <div
              className={`mt-2 grid w-full place-items-center rounded-t-2xl font-black text-white shadow-xl ${
                compact ? "text-2xl" : "text-4xl"
              } ${heights[column]}`}
              style={{ background: colors[column] }}
            >
              {places[column]}
            </div>
          </motion.div>
        ) : (
          <div key={`empty-${column}`} className="flex-1" />
        ),
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- confetti */

export function Confetti({ pieces = 70 }: { pieces?: number }) {
  const reduce = useReducedMotion();
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, index) => ({
        id: index,
        left: (index * 37) % 100,
        delay: (index % 14) * 0.12,
        duration: 2.4 + (index % 5) * 0.35,
        rotate: (index * 53) % 360,
        color: GAME_TILE_STYLES[index % GAME_TILE_STYLES.length].bg,
      })),
    [pieces],
  );
  if (reduce) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden="true">
      {items.map((item) => (
        <motion.span
          key={item.id}
          className="absolute top-0 block h-3 w-2 rounded-sm"
          style={{ left: `${item.left}%`, background: item.color }}
          initial={{ y: -20, rotate: item.rotate, opacity: 1 }}
          animate={{ y: "105vh", rotate: item.rotate + 540, opacity: [1, 1, 0.8] }}
          transition={{ duration: item.duration, delay: item.delay, ease: "easeIn", repeat: 2 }}
        />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- distribution */

/** Variantlar üzrə cavab paylanması (aparıcı ekranı üçün sütun qrafiki). */
export function AnswerDistribution({
  counts,
  labels,
}: {
  counts: number[];
  labels?: string[];
}) {
  const max = Math.max(1, ...counts);
  return (
    <div
      className="flex h-48 items-end justify-center gap-3 sm:gap-5"
      role="img"
      aria-label={counts
        .map((count, index) => `${labels?.[index] ?? index + 1}: ${count}`)
        .join(", ")}
    >
      {counts.map((count, index) => {
        const { bg, Icon } = gameTileStyle(index);
        return (
          <div key={index} className="flex w-14 flex-col items-center gap-2 sm:w-20">
            <motion.span
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 + index * 0.08 }}
              className="text-2xl font-black tabular-nums text-white drop-shadow"
            >
              {count}
            </motion.span>
            <motion.div
              className="w-full rounded-t-xl shadow-lg"
              style={{ background: bg }}
              initial={{ height: 6 }}
              animate={{ height: 6 + (count / max) * 120 }}
              transition={{ delay: index * 0.08, type: "spring", stiffness: 120, damping: 18 }}
            />
            <span
              className="grid h-9 w-full place-items-center rounded-lg text-white"
              style={{ background: bg }}
            >
              <Icon className="h-5 w-5" fill="white" strokeWidth={1.5} />
            </span>
          </div>
        );
      })}
    </div>
  );
}
