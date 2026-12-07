"use client";

// Canlı oyun və ev tapşırığı üçün ortaq cavab sahəsi (rəngli plitələr) və
// təsdiq düyməsi.

import { motion } from "framer-motion";
import { Send } from "lucide-react";
import { TaskOptionContent } from "@/src/components/tasks/TaskOptionContent";
import {
  SpecialAnswerField,
  isSpecialAnswerType,
} from "@/src/components/tasks/SpecialAnswerField";
import { GameOptionTile } from "@/src/components/game/GameKit";
import { playSfx } from "@/src/components/game/GameSound";
import type { DraftAnswer } from "@/src/lib/task-answer";
import type { TaskContentBlock, TaskOption, TaskType } from "@/src/models/Task";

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


export function toDraftAnswer(value: unknown): DraftAnswer {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
    return value;
  }
  return "";
}


export function AnswerArea({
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

export function ConfirmButton({
  disabled,
  saving,
  onClick,
  sticky = true,
}: {
  disabled: boolean;
  saving: boolean;
  onClick: () => void;
  sticky?: boolean;
}) {
  return (
    <div className={sticky ? "sticky bottom-3 z-20 mt-1" : "min-w-0 flex-1"}>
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
