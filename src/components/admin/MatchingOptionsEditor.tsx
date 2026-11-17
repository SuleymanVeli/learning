"use client";

import { Plus } from "lucide-react";
import { Button } from "@/src/components/ui/Button";
import { Select } from "@/src/components/ui/Select";
import { TaskOptionEditor } from "@/src/components/admin/TaskOptionEditor";
import { MatchingAnswer } from "@/src/components/tasks/MatchingAnswer";
import { encodeMatchPair } from "@/src/lib/task-answer";
import type { TaskOption } from "@/src/models/Task";

export function defaultMatchingOptions(): TaskOption[] {
  return [
    { id: `left-${crypto.randomUUID()}`, text: "", side: "left" },
    { id: `left-${crypto.randomUUID()}`, text: "", side: "left" },
    { id: `right-${crypto.randomUUID()}`, text: "", side: "right" },
    { id: `right-${crypto.randomUUID()}`, text: "", side: "right" },
  ];
}

function optionLabel(option: TaskOption, index: number) {
  const text = option.text.trim();
  return `${index + 1}. ${text ? text : option.imageUrl ? "Şəkil" : "(boş)"}`;
}

/**
 * Uyğunlaşdırma tapşırığı üçün: sol və sağ sütun variantları və hər sol
 * variantın hansı sağ variantla birləşməli olduğu.
 */
export function MatchingOptionsEditor({
  options,
  pairs,
  disabled,
  onOptionsChange,
  onPairsChange,
}: {
  options: TaskOption[];
  pairs: Record<string, string>;
  disabled: boolean;
  onOptionsChange: (options: TaskOption[]) => void;
  onPairsChange: (pairs: Record<string, string>) => void;
}) {
  const left = options.filter((option) => option.side !== "right");
  const right = options.filter((option) => option.side === "right");

  function updateOption(next: TaskOption) {
    onOptionsChange(
      options.map((item) =>
        item.id === next.id ? { ...next, side: item.side } : item,
      ),
    );
  }

  function removeOption(option: TaskOption) {
    onOptionsChange(options.filter((item) => item.id !== option.id));
    const nextPairs = { ...pairs };
    delete nextPairs[option.id];
    for (const [leftId, rightId] of Object.entries(nextPairs)) {
      if (rightId === option.id) delete nextPairs[leftId];
    }
    onPairsChange(nextPairs);
  }

  function addOption(side: "left" | "right") {
    onOptionsChange([
      ...options,
      { id: `${side}-${crypto.randomUUID()}`, text: "", side },
    ]);
  }

  function setPair(leftId: string, rightId: string) {
    const next = { ...pairs };
    if (!rightId) {
      delete next[leftId];
    } else {
      for (const [key, value] of Object.entries(next)) {
        if (value === rightId) delete next[key];
      }
      next[leftId] = rightId;
    }
    onPairsChange(next);
  }

  const previewValue = left
    .filter((option) => pairs[option.id])
    .map((option) => encodeMatchPair(option.id, pairs[option.id]));

  return (
    <div className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-foreground">
          Sol sütun
        </legend>
        {left.map((option, index) => (
          <div key={option.id} className="space-y-2">
            <TaskOptionEditor
              option={option}
              label={`Sol ${index + 1}`}
              correctInputName="matchingLeft"
              correct={false}
              correctInputType="radio"
              showCorrectControl={false}
              disabled={disabled}
              onChange={updateOption}
              onCorrectChange={() => undefined}
              onRemove={left.length > 2 ? () => removeOption(option) : undefined}
            />
            <Select
              label={`Sol ${index + 1} hansı sağ variantla birləşir?`}
              compact
              value={pairs[option.id] ?? ""}
              disabled={disabled}
              onChange={(event) => setPair(option.id, event.currentTarget.value)}
            >
              <option value="">Seç</option>
              {right.map((target, targetIndex) => (
                <option key={target.id} value={target.id}>
                  Sağ {optionLabel(target, targetIndex)}
                </option>
              ))}
            </Select>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || left.length >= 12}
          onClick={() => addOption("left")}
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Sol variant əlavə et
        </Button>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-foreground">
          Sağ sütun
        </legend>
        <p className="text-xs text-muted">
          Sağ sütunda soldakından çox variant ola bilər — artıq variantlar
          çaşdırıcı rolunu oynayır.
        </p>
        {right.map((option, index) => (
          <TaskOptionEditor
            key={option.id}
            option={option}
            label={`Sağ ${index + 1}`}
            correctInputName="matchingRight"
            correct={false}
            correctInputType="radio"
            showCorrectControl={false}
            disabled={disabled}
            onChange={updateOption}
            onCorrectChange={() => undefined}
            onRemove={right.length > 2 ? () => removeOption(option) : undefined}
          />
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || right.length >= 12}
          onClick={() => addOption("right")}
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Sağ variant əlavə et
        </Button>
      </fieldset>

      <div className="rounded-2xl border border-border bg-surface-muted/40 p-4">
        <p className="mb-3 text-sm font-semibold">Düzgün birləşmələrin ön baxışı</p>
        <MatchingAnswer options={options} value={previewValue} disabled />
      </div>
    </div>
  );
}
