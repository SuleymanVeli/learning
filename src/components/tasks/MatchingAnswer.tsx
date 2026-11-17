"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import { TaskOptionContent } from "@/src/components/tasks/TaskOptionContent";
import {
  encodeMatchPair,
  matchPairsMap,
  matchingSides,
} from "@/src/lib/task-answer";
import type { TaskOption } from "@/src/models/Task";

type Side = "left" | "right";
type Point = { x: number; y: number };

const ROPE_COLORS = [
  "#0ea5e9",
  "#8b5cf6",
  "#f97316",
  "#10b981",
  "#ec4899",
  "#eab308",
  "#6366f1",
  "#14b8a6",
  "#ef4444",
  "#84cc16",
  "#a855f7",
  "#06b6d4",
];

function ropePath(from: Point, to: Point) {
  const dx = Math.max(40, Math.abs(to.x - from.x) * 0.45);
  const sag = Math.min(28, Math.abs(to.x - from.x) * 0.08);
  return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y + sag}, ${to.x - dx} ${to.y + sag}, ${to.x} ${to.y}`;
}

/**
 * Uyğunlaşdırma: sol sütundakı variantlar sağ sütundakılarla "ip" (xətt)
 * vasitəsilə birləşdirilir. Birləşdirmək üçün bir tərəfdən digərinə
 * sürüşdürmək və ya ardıcıl olaraq hər iki variantın üzərinə toxunmaq olar.
 */
export function MatchingAnswer({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: TaskOption[];
  value: unknown;
  onChange?: (pairs: string[]) => void;
  disabled?: boolean;
}) {
  const { left, right } = matchingSides(options);
  const pairs = matchPairsMap(value);
  const interactive = !disabled && Boolean(onChange);
  const containerRef = useRef<HTMLDivElement>(null);
  const [anchors, setAnchors] = useState<Record<string, Point>>({});
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [active, setActive] = useState<{ side: Side; id: string } | null>(null);
  const [drag, setDrag] = useState<{
    side: Side;
    id: string;
    start: Point;
    point: Point;
    moved: boolean;
  } | null>(null);

  const measure = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    const box = container.getBoundingClientRect();
    const next: Record<string, Point> = {};
    container
      .querySelectorAll<HTMLElement>("[data-match-anchor]")
      .forEach((element) => {
        const rect = element.getBoundingClientRect();
        next[element.dataset.matchAnchor ?? ""] = {
          x: rect.left + rect.width / 2 - box.left,
          y: rect.top + rect.height / 2 - box.top,
        };
      });
    setAnchors(next);
    setSize({ width: box.width, height: box.height });
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(container);
    container
      .querySelectorAll<HTMLElement>("[data-match-item]")
      .forEach((element) => observer.observe(element));
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, options.length]);

  function emit(next: Map<string, string>) {
    onChange?.(
      left
        .filter((option) => next.has(option.id))
        .map((option) => encodeMatchPair(option.id, next.get(option.id)!)),
    );
  }

  function connect(leftId: string, rightId: string) {
    const next = new Map(pairs);
    for (const [key, target] of next) {
      if (target === rightId) next.delete(key);
    }
    next.set(leftId, rightId);
    emit(next);
  }

  function disconnect(side: Side, id: string) {
    const next = new Map(pairs);
    if (side === "left") {
      next.delete(id);
    } else {
      for (const [key, target] of next) {
        if (target === id) next.delete(key);
      }
    }
    emit(next);
  }

  function select(side: Side, id: string) {
    if (!interactive) return;
    if (active && active.side !== side) {
      if (side === "right") connect(active.id, id);
      else connect(id, active.id);
      setActive(null);
      return;
    }
    if (active?.side === side && active.id === id) {
      // Seçilmiş variantın üzərinə ikinci toxunuş onun xəttini silir.
      disconnect(side, id);
      setActive(null);
      return;
    }
    setActive({ side, id });
  }

  function relativePoint(event: PointerEvent): Point | null {
    const box = containerRef.current?.getBoundingClientRect();
    return box
      ? { x: event.clientX - box.left, y: event.clientY - box.top }
      : null;
  }

  function handlePointerDown(
    event: PointerEvent<HTMLButtonElement>,
    side: Side,
    id: string,
  ) {
    if (!interactive || event.button !== 0) return;
    const point = relativePoint(event);
    if (!point) return;
    event.preventDefault();
    containerRef.current?.setPointerCapture(event.pointerId);
    setDrag({ side, id, start: point, point, moved: false });
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag) return;
    const point = relativePoint(event);
    if (!point) return;
    const moved =
      drag.moved ||
      Math.hypot(point.x - drag.start.x, point.y - drag.start.y) > 8;
    setDrag({ ...drag, point, moved });
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!drag) return;
    if (containerRef.current?.hasPointerCapture(event.pointerId)) {
      containerRef.current.releasePointerCapture(event.pointerId);
    }
    setDrag(null);
    if (!drag.moved) {
      select(drag.side, drag.id);
      return;
    }
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-match-item]");
    const targetSide = target?.dataset.matchSide as Side | undefined;
    const targetId = target?.dataset.matchItem;
    if (targetSide && targetId && targetSide !== drag.side) {
      if (targetSide === "right") connect(drag.id, targetId);
      else connect(targetId, drag.id);
    }
    setActive(null);
  }

  const leftColor = new Map(
    left.map((option, index) => [
      option.id,
      ROPE_COLORS[index % ROPE_COLORS.length],
    ]),
  );
  const rightColor = new Map<string, string>();
  for (const [leftId, rightId] of pairs) {
    rightColor.set(rightId, leftColor.get(leftId) ?? ROPE_COLORS[0]);
  }
  const dragAnchor = drag?.moved ? anchors[`${drag.side}:${drag.id}`] : null;

  function renderItem(option: TaskOption, side: Side) {
    const color =
      side === "left" ? leftColor.get(option.id) : rightColor.get(option.id);
    const connected =
      side === "left" ? pairs.has(option.id) : rightColor.has(option.id);
    const isActive =
      (active?.side === side && active.id === option.id) ||
      (drag?.moved === true && drag.side === side && drag.id === option.id);
    const anchor = (
      <span
        data-match-anchor={`${side}:${option.id}`}
        aria-hidden="true"
        className="h-4 w-4 shrink-0 rounded-full border-[3px] bg-white"
        style={{ borderColor: connected || isActive ? color ?? "#0ea5e9" : "#cbd5e1" }}
      />
    );
    return (
      <li key={option.id} className="flex">
        <button
          type="button"
          data-match-item={option.id}
          data-match-side={side}
          disabled={!interactive}
          aria-pressed={isActive}
          aria-label={`${side === "left" ? "Sol" : "Sağ"} variant${option.text ? `: ${option.text}` : ""}${connected ? " (birləşdirilib)" : ""}`}
          onPointerDown={(event) => handlePointerDown(event, side, option.id)}
          onClick={(event) => {
            // Siçan/toxunma göstəricidə emal olunur; burada yalnız klaviatura.
            if (event.detail === 0) select(side, option.id);
          }}
          className={`flex w-full min-w-0 select-none items-center gap-3 rounded-2xl border-2 bg-white px-3 py-2 text-left text-sm font-bold text-slate-700 shadow-sm transition [&_img]:pointer-events-none disabled:cursor-default ${
            interactive ? "cursor-pointer touch-none hover:border-sky-200" : ""
          } ${side === "right" ? "flex-row" : "flex-row-reverse justify-between"} ${
            isActive ? "ring-4 ring-sky-100" : ""
          }`}
          style={{
            borderColor: isActive || connected ? color ?? "#0ea5e9" : undefined,
          }}
        >
          {anchor}
          <span className="min-w-0 flex-1">
            <TaskOptionContent option={option} />
          </span>
        </button>
      </li>
    );
  }

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="relative grid grid-cols-[minmax(0,1fr)_minmax(2.5rem,8rem)_minmax(0,1fr)] items-center"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDrag(null)}
      >
        <ul aria-label="Sol sütun" className="flex flex-col gap-3">
          {left.map((option) => renderItem(option, "left"))}
        </ul>
        <span aria-hidden="true" />
        <ul aria-label="Sağ sütun" className="flex flex-col gap-3">
          {right.map((option) => renderItem(option, "right"))}
        </ul>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
          width={size.width}
          height={size.height}
        >
          {[...pairs].map(([leftId, rightId]) => {
            const from = anchors[`left:${leftId}`];
            const to = anchors[`right:${rightId}`];
            if (!from || !to) return null;
            const color = leftColor.get(leftId) ?? ROPE_COLORS[0];
            return (
              <g key={`${leftId}-${rightId}`}>
                <path
                  d={ropePath(from, to)}
                  fill="none"
                  stroke="white"
                  strokeWidth={7}
                  strokeLinecap="round"
                />
                <path
                  d={ropePath(from, to)}
                  fill="none"
                  stroke={color}
                  strokeWidth={4}
                  strokeLinecap="round"
                />
              </g>
            );
          })}
          {drag && dragAnchor && (
            <path
              d={
                drag.side === "left"
                  ? ropePath(dragAnchor, drag.point)
                  : ropePath(drag.point, dragAnchor)
              }
              fill="none"
              stroke="#0ea5e9"
              strokeWidth={4}
              strokeLinecap="round"
              strokeDasharray="8 6"
            />
          )}
        </svg>
      </div>
      {interactive && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            Variantı digər sütundakı uyğun variantın üzərinə sürüşdür və ya
            ikisinə ardıcıl toxun. Xətti silmək üçün variantı seçib yenidən
            toxun.
          </span>
          {pairs.size > 0 && (
            <button
              type="button"
              onClick={() => {
                setActive(null);
                onChange?.([]);
              }}
              className="rounded-lg px-2 py-1 font-semibold hover:bg-surface-muted hover:text-foreground"
            >
              Xətləri təmizlə
            </button>
          )}
        </div>
      )}
    </div>
  );
}
