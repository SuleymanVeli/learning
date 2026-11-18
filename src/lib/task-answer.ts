import type { TaskOption, TaskType } from "@/src/models/Task";

/** Həm server, həm brauzer tərəfində istifadə olunur — mongoose import etməyin. */

export const INTERACTIVE_CODE_MAX_LENGTH = 200_000;
export const INTERACTIVE_ANSWER_MAX_LENGTH = 5000;
export const INTERACTIVE_MAX_CORRECT_ANSWERS = 50;
export const INTERACTIVE_DEFAULT_HEIGHT_PX = 400;

/** iframe ilə valideyn səhifə arasındakı mesaj növləri. */
export const INTERACTIVE_ANSWER_MESSAGE = "BEBRAS_ANSWER_UPDATE";
export const INTERACTIVE_RESIZE_MESSAGE = "BEBRAS_RESIZE";

const MATCH_SEPARATOR = "->";

export function encodeMatchPair(leftId: string, rightId: string): string {
  return `${leftId}${MATCH_SEPARATOR}${rightId}`;
}

export function decodeMatchPair(
  value: unknown,
): { leftId: string; rightId: string } | null {
  if (typeof value !== "string") return null;
  const index = value.indexOf(MATCH_SEPARATOR);
  if (index <= 0 || value.indexOf(MATCH_SEPARATOR, index + 1) !== -1) {
    return null;
  }
  const leftId = value.slice(0, index);
  const rightId = value.slice(index + MATCH_SEPARATOR.length);
  return rightId ? { leftId, rightId } : null;
}

export function isValidMatchOptionId(id: string): boolean {
  return !id.includes(MATCH_SEPARATOR);
}

export function matchingSides(options: TaskOption[]) {
  return {
    left: options.filter((option) => option.side !== "right"),
    right: options.filter((option) => option.side === "right"),
  };
}

/** Cavabdakı cütləri "solId -> sağId" xəritəsinə çevirir. */
export function matchPairsMap(value: unknown): Map<string, string> {
  const pairs = new Map<string, string>();
  if (!Array.isArray(value)) return pairs;
  for (const item of value) {
    const pair = decodeMatchPair(item);
    if (pair) pairs.set(pair.leftId, pair.rightId);
  }
  return pairs;
}

/**
 * Sıralama tapşırığında cari ardıcıllıq: cavabdakı etibarlı id-lər,
 * ardınca hələ yerləşdirilməmiş variantlar ilkin sırası ilə.
 */
export function resolveSortOrder(
  value: unknown,
  options: TaskOption[],
): string[] {
  const ids = options.map((option) => option.id);
  const known = new Set(ids);
  const seen = new Set<string>();
  const order: string[] = [];
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item === "string" && known.has(item) && !seen.has(item)) {
        seen.add(item);
        order.push(item);
      }
    }
  }
  for (const id of ids) {
    if (!seen.has(id)) order.push(id);
  }
  return order;
}

export type DraftAnswer = string | string[];

/** Göndəriləcək cavabı hazırlayır (sıralamada toxunulmamış ardıcıllığı da daxil edir). */
export function answerForSubmit(
  type: TaskType,
  answer: DraftAnswer,
  options: TaskOption[],
): DraftAnswer {
  if (type === "drag_drop") return resolveSortOrder(answer, options);
  return answer;
}

export function isAnswerReady(
  type: TaskType,
  answer: DraftAnswer,
  options: TaskOption[],
): boolean {
  if (type === "drag_drop") return options.length > 0;
  if (type === "matching") {
    const leftCount = matchingSides(options).left.length;
    return Array.isArray(answer) && leftCount > 0 && answer.length === leftCount;
  }
  return Array.isArray(answer) ? answer.length > 0 : answer.trim().length > 0;
}

export function emptyAnswer(type: TaskType): DraftAnswer {
  return type === "multiple_choice" ||
    type === "drag_drop" ||
    type === "matching"
    ? []
    : "";
}

/**
 * İnteraktiv kodda bu yer tutan iframe hər dəfə yüklənəndə cavabla əvəz
 * olunur. Belə ki, həm qaralama bərpa olunur, həm də göndərilmiş / düzgün
 * cavab iframe-in özündə seçilmiş formada göstərilə bilir.
 *
 *   const DEFAULT_DATA = __DEFAULT_DATA__;   // null və ya cavabın JSON dəyəri
 *   const RAW = "__DEFAULT_DATA__";          // dırnaq içində: cavabın xam mətni
 *                                            // (cavab yoxdursa "null" mətni)
 */
export const INTERACTIVE_DEFAULT_DATA_PLACEHOLDER = "__DEFAULT_DATA__";

export function usesInteractiveDefaultData(html: string | undefined) {
  return Boolean(html?.includes(INTERACTIVE_DEFAULT_DATA_PLACEHOLDER));
}

/** `<script>` içində təhlükəsiz JS literalı (`</script>` və s. qırılmasın). */
function toScriptLiteral(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function injectInteractiveDefaultData(
  html: string,
  answer: string | null | undefined,
) {
  if (!usesInteractiveDefaultData(html)) return html;
  const raw = typeof answer === "string" ? answer.trim() : "";
  let value: unknown = null;
  if (raw) {
    try {
      value = JSON.parse(raw);
    } catch {
      value = raw;
    }
  }
  // Cavab yoxdursa "null": JSON.parse("__DEFAULT_DATA__") kodu qırmasın.
  const quotedLiteral = toScriptLiteral(raw || "null");
  const valueLiteral = toScriptLiteral(value);
  const placeholder = INTERACTIVE_DEFAULT_DATA_PLACEHOLDER;
  // split/join: əvəzetmə mətnindəki "$&" kimi ifadələr şərh olunmasın.
  return html
    .split(`"${placeholder}"`)
    .join(quotedLiteral)
    .split(`'${placeholder}'`)
    .join(quotedLiteral)
    .split(placeholder)
    .join(valueLiteral);
}

/** Saxlanılmış cavab(lar)ı iframe-ə verilə bilən mətn siyahısına çevirir. */
export function interactiveAnswerList(answer: unknown): string[] {
  return (Array.isArray(answer) ? answer : [answer])
    .map((item) =>
      typeof item === "string" ? item : item == null ? "" : JSON.stringify(item),
    )
    .filter((item) => item.trim() !== "");
}
