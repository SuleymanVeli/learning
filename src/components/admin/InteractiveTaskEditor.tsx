"use client";

import { useState } from "react";
import { Eye, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/src/components/ui/Button";
import { Input } from "@/src/components/ui/Input";
import { Textarea } from "@/src/components/ui/Textarea";
import { InteractiveTaskFrame } from "@/src/components/tasks/InteractiveTaskFrame";
import {
  INTERACTIVE_ANSWER_MAX_LENGTH,
  INTERACTIVE_CODE_MAX_LENGTH,
  INTERACTIVE_MAX_CORRECT_ANSWERS,
  usesInteractiveDefaultData,
} from "@/src/lib/task-answer";

const STARTER_TEMPLATE = `<!DOCTYPE html>
<html lang="az">
<head>
  <meta charset="UTF-8" />
  <style>
    body { margin: 0; padding: 16px; font-family: sans-serif; display: flex; gap: 12px; }
    .cell { width: 56px; height: 56px; border: 2px solid #334155; border-radius: 10px;
            display: flex; align-items: center; justify-content: center;
            font-size: 22px; font-weight: bold; cursor: pointer; user-select: none; }
    .cell.on { background: #38bdf8; color: white; }
  </style>
</head>
<body>
  <div class="cell" data-i="0">1</div>
  <div class="cell" data-i="1">2</div>
  <div class="cell" data-i="2">3</div>
  <div class="cell" data-i="3">4</div>

  <script>
    // Platforma bunu iframe hər dəfə açılanda əvəz edir: cavab yoxdursa null,
    // varsa göndərilmiş / düzgün cavab (burada massiv). Belə ki, şagirdin
    // qaralaması bərpa olunur və nəticələrdə cavab seçilmiş formada görünür.
    const DEFAULT_DATA = __DEFAULT_DATA__;
    const state = Array.isArray(DEFAULT_DATA)
      ? DEFAULT_DATA
      : [false, false, false, false];

    // Cavabı platformaya göndərir. Düzgünlük serverdə yoxlanılır.
    function sendAnswer() {
      window.parent.postMessage(
        { type: "BEBRAS_ANSWER_UPDATE", answer: JSON.stringify(state) },
        "*"
      );
    }

    document.querySelectorAll(".cell").forEach((cell) => {
      cell.classList.toggle("on", Boolean(state[Number(cell.dataset.i)]));
      cell.addEventListener("click", () => {
        const i = Number(cell.dataset.i);
        state[i] = !state[i];
        cell.classList.toggle("on", state[i]);
        sendAnswer();
      });
    });

    // İstəyə bağlı: sahənin hündürlüyünü məzmuna uyğunlaşdırır.
    window.parent.postMessage(
      { type: "BEBRAS_RESIZE", height: document.documentElement.scrollHeight },
      "*"
    );
  </script>
</body>
</html>
`;

export function InteractiveTaskEditor({
  code,
  heightPx,
  correctAnswers,
  disabled,
  onCodeChange,
  onHeightChange,
  onCorrectAnswersChange,
}: {
  code: string;
  heightPx: number;
  correctAnswers: string[];
  disabled: boolean;
  onCodeChange: (code: string) => void;
  onHeightChange: (height: number) => void;
  onCorrectAnswersChange: (answers: string[]) => void;
}) {
  const [previewCode, setPreviewCode] = useState(code);
  const [previewAnswer, setPreviewAnswer] = useState("");
  // Ön baxış hansı cavabla açılsın (__DEFAULT_DATA__) və yenidən yüklənmə sayğacı.
  const [preview, setPreview] = useState({ start: "", reload: 0 });
  const supportsDefaultData = usesInteractiveDefaultData(code);

  function reloadPreview(start: string) {
    setPreviewCode(code);
    setPreview((current) => ({ start, reload: current.reload + 1 }));
  }

  const filledAnswers = correctAnswers.filter((value) => value.trim());
  const previewAlreadyAdded = correctAnswers.some(
    (value) => sameAnswer(value, previewAnswer),
  );
  const canAddMore = filledAnswers.length < INTERACTIVE_MAX_CORRECT_ANSWERS;

  function updateAnswer(index: number, value: string) {
    onCorrectAnswersChange(
      correctAnswers.map((item, itemIndex) => (itemIndex === index ? value : item)),
    );
  }

  function removeAnswer(index: number) {
    const next = correctAnswers.filter((_, itemIndex) => itemIndex !== index);
    onCorrectAnswersChange(next.length ? next : [""]);
  }

  function addPreviewAnswer() {
    // Boş sahə varsa onu doldur, yoxdursa yeni sətir əlavə et.
    const emptyIndex = correctAnswers.findIndex((value) => !value.trim());
    if (emptyIndex >= 0) updateAnswer(emptyIndex, previewAnswer);
    else onCorrectAnswersChange([...correctAnswers, previewAnswer]);
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium">İnteraktiv sahənin HTML/JS kodu</span>
          {!code.trim() && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                onCodeChange(STARTER_TEMPLATE);
                setPreviewCode(STARTER_TEMPLATE);
              }}
            >
              Nümunə şablonu əlavə et
            </Button>
          )}
        </div>
        <Textarea
          aria-label="İnteraktiv sahənin HTML/JS kodu"
          value={code}
          disabled={disabled}
          rows={16}
          spellCheck={false}
          maxLength={INTERACTIVE_CODE_MAX_LENGTH}
          className="font-mono text-xs leading-5"
          placeholder="<!DOCTYPE html> ..."
          onChange={(event) => onCodeChange(event.currentTarget.value)}
        />
        <details className="rounded-xl bg-surface-muted/60 px-4 py-3 text-xs leading-5 text-muted">
          <summary className="cursor-pointer font-semibold text-foreground">
            Kod platforma ilə necə əlaqə qurur?
          </summary>
          <p className="mt-2">
            Kod təhlükəsizlik üçün izolə olunmuş iframe-də işləyir (platformanın
            səhifəsinə, cookie-lərinə və şəbəkə sessiyasına çıxışı yoxdur).
            Şagird hər dəfə cavabı dəyişəndə kod cavabı mətn kimi göndərməlidir:
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-surface p-2 font-mono text-[11px] text-foreground">
{`window.parent.postMessage(
  { type: "BEBRAS_ANSWER_UPDATE", answer: JSON.stringify(state) },
  "*"
);`}
          </pre>
          <p className="mt-2">
            Kodda <code>__DEFAULT_DATA__</code> yazdığınız yer iframe hər dəfə
            açılanda cavabla əvəz olunur: cavab yoxdursa <code>null</code>, varsa
            cavabın JSON dəyəri (JSON deyilsə, mətn). Dırnaq içində
            (<code>{`"__DEFAULT_DATA__"`}</code>) yazsanız, cavabın xam mətni
            gəlir (cavab yoxdursa <code>{`"null"`}</code>, ona görə{" "}
            <code>{`JSON.parse("__DEFAULT_DATA__")`}</code> həmişə işləyir). Bununla şagirdin qaralaması bərpa olunur, nəticələrdə və
            müəllim pəncərəsində isə göndərilmiş və düzgün cavablar iframe-in
            özündə seçilmiş formada göstərilir. Kodu elə yazın ki,{" "}
            <code>DEFAULT_DATA</code> verildikdə ekranı həmin vəziyyətə gətirsin.
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-surface p-2 font-mono text-[11px] text-foreground">
{`const DEFAULT_DATA = __DEFAULT_DATA__;
const state = DEFAULT_DATA ?? [];`}
          </pre>
          <p className="mt-2">
            Şagird “Təsdiqlə” düyməsini basanda son göndərilən cavab serverdə
            aşağıdakı düzgün cavablarla müqayisə olunur — onlardan hər hansı
            birinə uyğun gəlirsə, cavab düzgün sayılır (JSON olduqda boşluq
            fərqləri nəzərə alınmır). Sahənin hündürlüyünü avtomatik dəyişmək üçün{" "}
            <code>{`{ type: "BEBRAS_RESIZE", height: 520 }`}</code> göndərə bilərsiniz.
          </p>
        </details>
      </div>

      <Input
        label="Sahənin hündürlüyü (px)"
        type="number"
        min={100}
        max={3000}
        value={heightPx}
        disabled={disabled}
        onChange={(event) => onHeightChange(Number(event.currentTarget.value))}
      />

      <div className="space-y-2 rounded-2xl border border-border bg-surface-muted/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Ön baxış — burada sınaqdan keçirin</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => reloadPreview("")}
          >
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            Ön baxışı yenilə
          </Button>
        </div>
        {previewCode.trim() ? (
          <InteractiveTaskFrame
            key={preview.reload}
            initialAnswer={preview.start}
            html={previewCode}
            heightPx={heightPx}
            title="İnteraktiv tapşırığın ön baxışı"
            onAnswer={setPreviewAnswer}
          />
        ) : (
          <p className="py-6 text-center text-sm text-muted">
            Kodu daxil edib “Ön baxışı yenilə” düyməsini basın.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Ön baxışdakı cari cavab:</span>
          <code className="max-w-full break-all rounded-md bg-surface px-2 py-0.5 font-mono">
            {previewAnswer || "hələ cavab gəlməyib"}
          </code>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={
              disabled || !previewAnswer.trim() || previewAlreadyAdded || !canAddMore
            }
            onClick={addPreviewAnswer}
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            {previewAlreadyAdded ? "Artıq əlavə olunub" : "Düzgün cavab kimi əlavə et"}
          </Button>
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">
          Düzgün cavablar (iframe-in göndərdiyi dəyər)
        </legend>
        {code.trim() && !supportsDefaultData && (
          <p className="rounded-lg bg-warning-50 px-3 py-2 text-xs text-warning-600">
            Kodda <code>__DEFAULT_DATA__</code> yoxdur — cavablar nəticələrdə
            iframe-də deyil, xam mətn kimi göstəriləcək.
          </p>
        )}
        <p className="text-xs text-muted">
          Tapşırığın bir neçə düzgün həlli varsa, hamısını əlavə edin. Şagirdin
          cavabı onlardan hər hansı birinə uyğun gəlsə, düzgün sayılır.
        </p>
        {correctAnswers.map((value, index) => (
          <div key={index} className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <Input
                aria-label={`Düzgün cavab ${index + 1}`}
                value={value}
                disabled={disabled}
                maxLength={INTERACTIVE_ANSWER_MAX_LENGTH}
                placeholder='Məsələn: ["green","red","blue","yellow"]'
                className="font-mono text-sm"
                onChange={(event) => updateAnswer(index, event.currentTarget.value)}
              />
            </div>
            {supportsDefaultData && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Düzgün cavab ${index + 1}-i ön baxışda göstər`}
                title="Ön baxışda göstər"
                disabled={disabled || !value.trim()}
                onClick={() => reloadPreview(value)}
              >
                <Eye aria-hidden="true" className="h-4 w-4" />
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={`Düzgün cavab ${index + 1}-i sil`}
              disabled={disabled || (correctAnswers.length === 1 && !value)}
              onClick={() => removeAnswer(index)}
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || !canAddMore}
          onClick={() => onCorrectAnswersChange([...correctAnswers, ""])}
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          Daha bir düzgün cavab
        </Button>
      </fieldset>
    </div>
  );
}

/** Serverdəki müqayisə ilə eyni: JSON-dursa boşluqlar nəzərə alınmır. */
function sameAnswer(a: string, b: string) {
  const canonical = (value: string) => {
    const trimmed = value.trim();
    try {
      return JSON.stringify(JSON.parse(trimmed));
    } catch {
      return trimmed;
    }
  };
  return Boolean(b.trim()) && canonical(a) === canonical(b);
}
