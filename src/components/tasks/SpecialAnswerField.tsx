"use client";

import { InteractiveTaskFrame } from "@/src/components/tasks/InteractiveTaskFrame";
import { MatchingAnswer } from "@/src/components/tasks/MatchingAnswer";
import { SortableAnswer } from "@/src/components/tasks/SortableAnswer";
import {
  usesInteractiveDefaultData,
  type DraftAnswer,
} from "@/src/lib/task-answer";
import type { TaskOption, TaskType } from "@/src/models/Task";

export interface SpecialAnswerTask {
  _id: string;
  title: string;
  type: TaskType;
  options: TaskOption[];
  iframeCode?: string;
  iframeHeightPx?: number;
}

const SPECIAL_TYPES = new Set<TaskType>(["drag_drop", "matching", "interactive"]);

export function isSpecialAnswerType(type: TaskType | undefined) {
  return type !== undefined && SPECIAL_TYPES.has(type);
}

/** Sıralama, uyğunlaşdırma və interaktiv (iframe) tapşırıqlar üçün cavab sahəsi. */
export function SpecialAnswerField({
  task,
  answer,
  onChange,
  disabled = false,
}: {
  task: SpecialAnswerTask;
  answer: DraftAnswer;
  onChange?: (answer: DraftAnswer) => void;
  disabled?: boolean;
}) {
  if (task.type === "drag_drop") {
    return (
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">
          Variantları sürüşdürərək düzgün ardıcıllığa düz
        </legend>
        <SortableAnswer
          options={task.options}
          value={answer}
          onChange={onChange}
          disabled={disabled}
        />
      </fieldset>
    );
  }
  if (task.type === "matching") {
    return (
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">
          Soldakı variantları sağdakı uyğun variantlarla birləşdir
        </legend>
        <MatchingAnswer
          options={task.options}
          value={answer}
          onChange={onChange}
          disabled={disabled}
        />
      </fieldset>
    );
  }
  if (task.type === "interactive") {
    return task.iframeCode ? (
      <div className="space-y-2">
        <InteractiveTaskFrame
          // Yalnız baxış rejimində cavab dəyişəndə iframe yenidən açılır,
          // cavab verərkən isə şagirdin işi yarımçıq kəsilməsin.
          key={
            disabled && usesInteractiveDefaultData(task.iframeCode)
              ? `${task._id}:view:${String(answer)}`
              : task._id
          }
          html={task.iframeCode}
          heightPx={task.iframeHeightPx}
          title={task.title}
          disabled={disabled}
          initialAnswer={typeof answer === "string" ? answer : undefined}
          onAnswer={onChange}
        />
        {!disabled && (
          <p className="text-xs text-muted" aria-live="polite">
            {typeof answer === "string" && answer.trim()
              ? "Cavabın qeydə alındı. Hazır olduqda təsdiqlə."
              : "Cavab sahəsində tapşırığı yerinə yetir."}
          </p>
        )}
      </div>
    ) : (
      <p className="text-sm text-muted">İnteraktiv sahə tapılmadı.</p>
    );
  }
  return null;
}
