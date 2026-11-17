import { TaskOptionContent } from "@/src/components/tasks/TaskOptionContent";
import {
  InteractiveAnswerButton,
  InteractiveAnswerView,
  type InteractiveFrameSource,
} from "@/src/components/tasks/InteractiveAnswerView";
import {
  decodeMatchPair,
  interactiveAnswerList,
  usesInteractiveDefaultData,
} from "@/src/lib/task-answer";
import type { TaskOption, TaskType } from "@/src/models/Task";

/**
 * Göndərilmiş (və ya düzgün) cavabı oxunaqlı göstərir.
 * Seçimli tiplərdə variantlar, sıralamada "→", uyğunlaşdırmada cütlər,
 * interaktivdə isə — `iframe` verilibsə və kod `__DEFAULT_DATA__` işlədirsə —
 * cavab tapşırığın öz iframe-ində göstərilir, əks halda xam dəyər.
 * `iframeMode="button"` dar yerlər üçündür: iframe pəncərədə açılır.
 */
export function TaskAnswerSummary({
  answer,
  type,
  options,
  compact = false,
  iframe,
  iframeMode = "inline",
  iframeLabel,
}: {
  answer: unknown;
  type: TaskType | undefined;
  options: TaskOption[];
  compact?: boolean;
  iframe?: InteractiveFrameSource | null;
  iframeMode?: "inline" | "button";
  iframeLabel?: string;
}) {
  const optionById = new Map(options.map((option) => [option.id, option]));
  const renderOption = (id: unknown) => {
    const option = typeof id === "string" ? optionById.get(id) : undefined;
    return option ? (
      <OptionChip option={option} compact={compact} />
    ) : (
      <span>{typeof id === "string" ? id : JSON.stringify(id)}</span>
    );
  };

  if (type === "interactive") {
    // Düzgün cavab bir neçə qəbul olunan variantdan ibarət ola bilər.
    const items = interactiveAnswerList(answer);
    if (iframe?.code && usesInteractiveDefaultData(iframe.code) && items.length) {
      return iframeMode === "button" ? (
        <InteractiveAnswerButton
          source={iframe}
          answers={items}
          label={iframeLabel}
        />
      ) : (
        <InteractiveAnswerView source={iframe} answers={items} label={iframeLabel} />
      );
    }
    if (items.length === 0) items.push("");
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {items.map((text, index) => (
          <span key={index} className="inline-flex min-w-0 items-center gap-2">
            {index > 0 && <span className="text-xs text-muted">və ya</span>}
            <code className="inline-block max-w-full break-all rounded-md bg-surface-muted px-2 py-0.5 font-mono text-xs text-foreground">
              {text && text.length > 300 ? `${text.slice(0, 300)}…` : text || "—"}
            </code>
          </span>
        ))}
      </span>
    );
  }

  const values = Array.isArray(answer) ? answer : [answer];

  if (type === "matching") {
    return (
      <span className="inline-flex flex-col gap-1">
        {values.map((value, index) => {
          const pair = decodeMatchPair(value);
          return (
            <span key={index} className="inline-flex flex-wrap items-center gap-2">
              {pair ? (
                <>
                  {renderOption(pair.leftId)}
                  <span aria-label="birləşdirilib">—</span>
                  {renderOption(pair.rightId)}
                </>
              ) : (
                <span>{String(value)}</span>
              )}
            </span>
          );
        })}
      </span>
    );
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {values.map((value, index) => (
        <span key={index} className="inline-flex min-w-0 items-center gap-2">
          {index > 0 && <span>{type === "drag_drop" ? "→" : ","}</span>}
          {renderOption(value)}
        </span>
      ))}
    </span>
  );
}

function OptionChip({
  option,
  compact,
}: {
  option: TaskOption;
  compact: boolean;
}) {
  if (!compact || !option.imageUrl) return <TaskOptionContent option={option} />;
  const width = option.imageWidthPx ?? 240;
  const height = option.imageHeightPx ?? 160;
  const scale = Math.min(1, 96 / width, 64 / height);
  return (
    <TaskOptionContent
      option={{
        ...option,
        imageWidthPx: Math.max(1, Math.round(width * scale)),
        imageHeightPx: Math.max(1, Math.round(height * scale)),
      }}
    />
  );
}
