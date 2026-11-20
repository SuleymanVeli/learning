"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  INTERACTIVE_ANSWER_MESSAGE,
  INTERACTIVE_DEFAULT_HEIGHT_PX,
  INTERACTIVE_RESIZE_MESSAGE,
  injectInteractiveDefaultData,
  usesInteractiveDefaultData,
} from "@/src/lib/task-answer";

/** İnteraktiv sahə heç vaxt bundan alçaq olmur. */
const INTERACTIVE_MIN_HEIGHT_PX = 600;

/**
 * Müəllimin yazdığı tam HTML/JS kodunu izolə olunmuş iframe-də göstərir.
 *
 * iframe yalnız `allow-scripts` ilə sandbox olunur (allow-same-origin YOXDUR),
 * ona görə kod platformanın cookie-lərinə, DOM-una və API-lərinə çata bilmir.
 * Cavab valideynə `postMessage` ilə göndərilir:
 *
 *   window.parent.postMessage({ type: "BEBRAS_ANSWER_UPDATE", answer: "..." }, "*");
 *   window.parent.postMessage({ type: "BEBRAS_RESIZE", height: 520 }, "*"); // istəyə bağlı
 *
 * Kodda `__DEFAULT_DATA__` varsa, iframe yüklənəndə o, `initialAnswer` ilə
 * əvəz olunur (bax: injectInteractiveDefaultData). `initialAnswer` yalnız
 * komponent yaradılanda götürülür — başqa cavab göstərmək üçün `key` dəyişin.
 *
 * Düzgünlük brauzerdə deyil, serverdə yoxlanılır.
 */
export function InteractiveTaskFrame({
  html,
  heightPx,
  title,
  disabled = false,
  initialAnswer,
  lazy = false,
  onAnswer,
}: {
  html: string;
  heightPx?: number;
  title: string;
  disabled?: boolean;
  initialAnswer?: string;
  lazy?: boolean;
  onAnswer?: (answer: string) => void;
}) {
  const [startAnswer] = useState(initialAnswer ?? "");
  const srcDoc = useMemo(
    () => injectInteractiveDefaultData(html, startAnswer),
    [html, startAnswer],
  );
  const frameRef = useRef<HTMLIFrameElement>(null);
  const onAnswerRef = useRef(onAnswer);
  const disabledRef = useRef(disabled);
  const [autoHeight, setAutoHeight] = useState<number | null>(null);

  useEffect(() => {
    onAnswerRef.current = onAnswer;
    disabledRef.current = disabled;
  }, [onAnswer, disabled]);

  // iframe yenidən yüklənəndə onun daxili vəziyyəti yalnız ona verilən
  // __DEFAULT_DATA__ qədərdir — qaralama cavabı ekrandakı ilə eyniləşdiririk.
  useEffect(() => {
    if (disabledRef.current) return;
    onAnswerRef.current?.(usesInteractiveDefaultData(html) ? startAnswer : "");
  }, [html, startAnswer]);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (
        !frameRef.current ||
        event.source !== frameRef.current.contentWindow
      ) {
        return;
      }
      const data: unknown = event.data;
      if (data === null || typeof data !== "object" || !("type" in data)) {
        return;
      }
      if (data.type === INTERACTIVE_ANSWER_MESSAGE && "answer" in data) {
        if (disabledRef.current) return;
        const answer =
          typeof data.answer === "string"
            ? data.answer
            : JSON.stringify(data.answer ?? null);
        onAnswerRef.current?.(answer);
      } else if (
        data.type === INTERACTIVE_RESIZE_MESSAGE &&
        "height" in data &&
        typeof data.height === "number" &&
        Number.isFinite(data.height)
      ) {
        setAutoHeight(Math.min(3000, Math.max(100, Math.ceil(data.height))));
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-white">
      <iframe
        ref={frameRef}
        srcDoc={srcDoc}
        title={title}
        loading={lazy ? "lazy" : undefined}
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        className="block w-full border-0"
        style={{
          height: `${autoHeight ?? heightPx ?? INTERACTIVE_DEFAULT_HEIGHT_PX}px`,
          minHeight: `${INTERACTIVE_MIN_HEIGHT_PX}px`,
        }}
      />
      {disabled && (
        <div
          aria-hidden="true"
          className="absolute inset-0 cursor-not-allowed bg-white/30"
        />
      )}
    </div>
  );
}
