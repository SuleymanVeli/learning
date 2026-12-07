"use client";

import Image from "next/image";
import { isSpecialAnswerType } from "@/src/components/tasks/SpecialAnswerField";
import { TaskAnswerSummary } from "@/src/components/tasks/TaskAnswerSummary";
import {
  interactiveAnswerList,
  usesInteractiveDefaultData,
} from "@/src/lib/task-answer";
import type { LessonTask } from "./LiveLessonDetail";

export function AnswerDisplay({
  answer,
  task,
}: {
  answer: unknown;
  task: LessonTask | null;
}) {
  if (
    task?.type === "interactive" &&
    usesInteractiveDefaultData(task.iframeCode) &&
    interactiveAnswerList(answer).length
  ) {
    // Şagirdin cavabı tapşırığın öz iframe-ində, sətrin altında tam enlə.
    return (
      <div className="order-last min-w-0 basis-full">
        <TaskAnswerSummary
          answer={answer}
          type="interactive"
          options={[]}
          iframe={{
            code: task.iframeCode ?? "",
            heightPx: task.iframeHeightPx,
            title: task.title,
          }}
          iframeLabel="Cavab"
        />
      </div>
    );
  }
  if (isSpecialAnswerType(task?.type)) {
    return (
      <span className="min-w-0 text-sm">
        <TaskAnswerSummary
          answer={answer}
          type={task?.type}
          options={task?.options ?? []}
          compact
        />
      </span>
    );
  }
  const values = Array.isArray(answer) ? answer : [answer];
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      {values.map((value, index) => {
        const optionIndex =
          typeof value === "string"
            ? task?.options?.findIndex((option) => option.id === value) ?? -1
            : -1;
        const option =
          optionIndex >= 0 ? task?.options?.[optionIndex] : undefined;

        return (
          <span key={`${String(value)}-${index}`} className="inline-flex items-center gap-2">
            {index > 0 && <span aria-hidden="true">,</span>}
            {option ? (
              <>
                <span className="font-semibold">
                  {String.fromCharCode(65 + optionIndex)}.
                </span>
                {option.imageUrl && (
                  <Image
                    src={option.imageUrl}
                    alt={option.text || "Seçilmiş şəkil"}
                    width={96}
                    height={64}
                    unoptimized
                    className="h-16 w-24 rounded-md object-contain"
                  />
                )}
                {option.text && <span>{option.text}</span>}
              </>
            ) : (
              <span>
                {typeof value === "string"
                  ? value
                  : JSON.stringify(value)}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
