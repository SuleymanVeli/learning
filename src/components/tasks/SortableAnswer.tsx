"use client";

import { useRef, useState, type PointerEvent } from "react";
import { TaskOptionContent } from "@/src/components/tasks/TaskOptionContent";
import { resolveSortOrder } from "@/src/lib/task-answer";
import type { TaskOption } from "@/src/models/Task";

/**
 * Variantları yan-yana göstərib sürüşdürərək (drag & drop) sıralamaq üçün.
 * Siçan, toxunma və klaviatura (ox düymələri) ilə işləyir.
 */
export function SortableAnswer({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: TaskOption[];
  value: unknown;
  onChange?: (order: string[]) => void;
  disabled?: boolean;
}) {
  const order = resolveSortOrder(value, options);
  const optionById = new Map(options.map((option) => [option.id, option]));
  const listRef = useRef<HTMLOListElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const interactive = !disabled && Boolean(onChange);

  function move(id: string, toIndex: number) {
    const fromIndex = order.indexOf(id);
    if (fromIndex === -1 || toIndex < 0 || toIndex >= order.length) return;
    if (fromIndex === toIndex) return;
    const next = [...order];
    next.splice(fromIndex, 1);
    next.splice(toIndex, 0, id);
    onChange?.(next);
  }

  function handlePointerDown(event: PointerEvent<HTMLLIElement>, id: string) {
    if (!interactive || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;
    event.preventDefault();
    listRef.current?.setPointerCapture(event.pointerId);
    setDragId(id);
  }

  function handlePointerMove(event: PointerEvent<HTMLOListElement>) {
    if (!dragId) return;
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-sort-id]");
    const targetId = target?.dataset.sortId;
    if (!target || !targetId || targetId === dragId) return;
    if (!listRef.current?.contains(target)) return;

    const fromIndex = order.indexOf(dragId);
    const toIndex = order.indexOf(targetId);
    const rect = target.getBoundingClientRect();
    const dragRect = listRef.current
      .querySelector<HTMLElement>(`[data-sort-id="${CSS.escape(dragId)}"]`)
      ?.getBoundingClientRect();
    const sameRow =
      dragRect !== undefined &&
      Math.abs(dragRect.top + dragRect.height / 2 - (rect.top + rect.height / 2)) <
        Math.max(rect.height, dragRect.height) / 2;
    // Eyni sətirdə ölçüləri fərqli elementlər arasında titrəməmək üçün
    // yalnız hədəfin ortasını keçdikdə yer dəyişdiririk.
    if (sameRow) {
      const center = rect.left + rect.width / 2;
      if (toIndex > fromIndex && event.clientX < center) return;
      if (toIndex < fromIndex && event.clientX > center) return;
    }
    move(dragId, toIndex);
  }

  function endDrag(event: PointerEvent<HTMLOListElement>) {
    if (!dragId) return;
    if (listRef.current?.hasPointerCapture(event.pointerId)) {
      listRef.current.releasePointerCapture(event.pointerId);
    }
    setDragId(null);
  }

  return (
    <div className="space-y-2">
      <ol
        ref={listRef}
        aria-label="Variantların ardıcıllığı"
        className="flex flex-wrap items-stretch gap-3"
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {order.map((id, index) => {
          const option = optionById.get(id);
          if (!option) return null;
          const dragging = dragId === id;
          return (
            <li
              key={id}
              data-sort-id={id}
              tabIndex={interactive ? 0 : undefined}
              aria-label={`${index + 1}-ci yer${option.text ? `: ${option.text}` : ""}`}
              aria-roledescription={interactive ? "sürüşdürülə bilən variant" : undefined}
              onPointerDown={(event) => handlePointerDown(event, id)}
              onKeyDown={(event) => {
                if (!interactive) return;
                if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                  event.preventDefault();
                  move(id, index - 1);
                } else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                  event.preventDefault();
                  move(id, index + 1);
                }
              }}
              className={`relative flex min-w-[7rem] select-none flex-col items-center gap-2 rounded-2xl border-2 bg-white px-3 pb-2 pt-7 text-sm font-bold text-slate-700 shadow-sm transition-[box-shadow,transform,opacity] [&_img]:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200 ${
                interactive ? "cursor-grab touch-none" : ""
              } ${
                dragging
                  ? "z-10 scale-105 cursor-grabbing border-sky-400 opacity-80 shadow-lg ring-4 ring-sky-100"
                  : "border-sky-100 hover:border-sky-200"
              }`}
            >
              <span className="absolute left-2 top-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-sky-100 px-1.5 text-xs font-black text-sky-800">
                {index + 1}
              </span>
              {interactive && (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-1.5 text-base leading-none text-slate-300"
                >
                  ⠿
                </span>
              )}
              <TaskOptionContent option={option} />
              {interactive && (
                <span className="mt-auto flex gap-1">
                  <button
                    type="button"
                    aria-label="Sola sürüşdür"
                    disabled={index === 0}
                    onClick={() => move(id, index - 1)}
                    className="h-7 w-7 rounded-lg text-slate-500 hover:bg-sky-50 disabled:opacity-30"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    aria-label="Sağa sürüşdür"
                    disabled={index === order.length - 1}
                    onClick={() => move(id, index + 1)}
                    className="h-7 w-7 rounded-lg text-slate-500 hover:bg-sky-50 disabled:opacity-30"
                  >
                    →
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
