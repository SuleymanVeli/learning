"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "@/src/components/ui/Button";
import { Modal } from "@/src/components/ui/Modal";
import { InteractiveTaskFrame } from "@/src/components/tasks/InteractiveTaskFrame";

export interface InteractiveFrameSource {
  code: string;
  heightPx?: number;
  title: string;
}

/**
 * Göndərilmiş və ya düzgün cavab(lar)ı tapşırığın öz iframe-ində,
 * `__DEFAULT_DATA__` vasitəsilə seçilmiş formada, yalnız oxunan rejimdə göstərir.
 */
export function InteractiveAnswerView({
  source,
  answers,
  label = "Həll",
}: {
  source: InteractiveFrameSource;
  answers: string[];
  label?: string;
}) {
  const [index, setIndex] = useState(0);
  const current = Math.min(index, Math.max(answers.length - 1, 0));
  const value = answers[current] ?? "";

  return (
    <div className="w-full min-w-0 space-y-2 text-left font-normal text-foreground">
      {answers.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={`${label}lər`}>
          {answers.map((_, itemIndex) => (
            <button
              key={itemIndex}
              type="button"
              role="tab"
              aria-selected={itemIndex === current}
              onClick={() => setIndex(itemIndex)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                itemIndex === current
                  ? "border-brand-500 bg-brand-500 text-white"
                  : "border-border bg-surface text-muted hover:text-foreground"
              }`}
            >
              {label} {itemIndex + 1}
            </button>
          ))}
        </div>
      )}
      <InteractiveTaskFrame
        key={`${current}:${value}`}
        html={source.code}
        heightPx={source.heightPx}
        title={`${source.title} — ${label.toLocaleLowerCase("az")} ${current + 1}`}
        initialAnswer={value}
        disabled
        lazy
      />
      <details className="text-xs text-muted">
        <summary className="cursor-pointer select-none">Xam cavab</summary>
        <code className="mt-1 block max-w-full break-all rounded-md bg-surface-muted px-2 py-1 font-mono text-foreground">
          {value || "—"}
        </code>
      </details>
    </div>
  );
}

/** Dar yerlər (siyahı sətirləri) üçün: düymə basılanda cavabı pəncərədə açır. */
export function InteractiveAnswerButton({
  source,
  answers,
  label,
  buttonLabel = "Cavaba bax",
}: {
  source: InteractiveFrameSource;
  answers: string[];
  label?: string;
  buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={answers.length === 0}
        onClick={() => setOpen(true)}
      >
        <Eye aria-hidden="true" className="h-4 w-4" />
        {buttonLabel}
      </Button>
      <Modal
        open={open}
        title={source.title}
        size="wide"
        onClose={() => setOpen(false)}
      >
        <InteractiveAnswerView source={source} answers={answers} label={label} />
      </Modal>
    </>
  );
}
