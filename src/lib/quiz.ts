import type { TaskOption, TaskType } from "@/src/models/Task";
import {
  INTERACTIVE_ANSWER_MAX_LENGTH,
  decodeMatchPair,
  matchingSides,
} from "@/src/lib/task-answer";

/** iframe-in göndərdiyi cavabı müqayisə üçün kanonik formaya salır. */
function canonicalInteractiveAnswer(answer: unknown): string | null {
  if (typeof answer !== "string") return null;
  const trimmed = answer.trim();
  if (!trimmed) return null;
  try {
    return JSON.stringify(JSON.parse(trimmed));
  } catch {
    return trimmed;
  }
}

/** Saxlanılmış düzgün cavab(lar)ı mətn siyahısına çevirir. */
export function interactiveCorrectAnswers(correctAnswer: unknown): string[] {
  const values = Array.isArray(correctAnswer) ? correctAnswer : [correctAnswer];
  return values.filter(
    (value): value is string => typeof value === "string" && value.trim() !== "",
  );
}

/** Eyni (kanonik) cavabları silib, boşluqları kəsir. */
export function dedupeInteractiveAnswers(answers: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of answers) {
    const value = raw.trim();
    const key = canonicalInteractiveAnswer(value);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

export function normalizeAnswer(
  answer: unknown,
  type: TaskType,
): string | string[] | null {
  if (type === "interactive") return canonicalInteractiveAnswer(answer);
  if (
    type === "multiple_choice" ||
    type === "drag_drop" ||
    type === "matching"
  ) {
    if (
      !Array.isArray(answer) ||
      !answer.every((item) => typeof item === "string")
    ) {
      return null;
    }
    const values = answer.map((item: string) => item.trim());
    return type === "drag_drop" ? values : values.sort();
  }
  if (typeof answer !== "string") return null;
  const normalized = answer.trim();
  return type === "short_answer" ? normalized.toLocaleLowerCase() : normalized;
}

export function isCorrectAnswer(
  answer: unknown,
  correctAnswer: unknown,
  type: TaskType,
) {
  if (type === "interactive") {
    // İnteraktiv tapşırıqda bir neçə qəbul olunan cavab ola bilər
    // (köhnə tapşırıqlarda tək mətn saxlanılıb).
    const normalizedAnswer = canonicalInteractiveAnswer(answer);
    if (normalizedAnswer === null) return false;
    return interactiveCorrectAnswers(correctAnswer).some(
      (candidate) => canonicalInteractiveAnswer(candidate) === normalizedAnswer,
    );
  }
  const normalizedAnswer = normalizeAnswer(answer, type);
  const normalizedCorrect = normalizeAnswer(correctAnswer, type);
  return (
    normalizedAnswer !== null &&
    normalizedCorrect !== null &&
    JSON.stringify(normalizedAnswer) === JSON.stringify(normalizedCorrect)
  );
}

/**
 * Uyğunlaşdırma cavabı: hər sol variant ən çox bir dəfə, hər sağ variant
 * ən çox bir dəfə istifadə olunur. `requireComplete` olduqda bütün sol
 * variantlar birləşdirilməlidir.
 */
export function isValidMatchingAnswer(
  answer: unknown,
  options: TaskOption[],
  requireComplete = false,
) {
  if (!Array.isArray(answer) || answer.length === 0) return false;
  const { left, right } = matchingSides(options);
  const leftIds = new Set(left.map((option) => option.id));
  const rightIds = new Set(right.map((option) => option.id));
  const usedLeft = new Set<string>();
  const usedRight = new Set<string>();
  for (const item of answer) {
    const pair = decodeMatchPair(item);
    if (
      !pair ||
      !leftIds.has(pair.leftId) ||
      !rightIds.has(pair.rightId) ||
      usedLeft.has(pair.leftId) ||
      usedRight.has(pair.rightId)
    ) {
      return false;
    }
    usedLeft.add(pair.leftId);
    usedRight.add(pair.rightId);
  }
  return !requireComplete || usedLeft.size === leftIds.size;
}

export function isValidAnswer(
  answer: unknown,
  type: TaskType,
  options: TaskOption[],
) {
  const optionIds = new Set(options.map((option) => option.id));
  if (type === "matching") return isValidMatchingAnswer(answer, options);
  if (type === "interactive") {
    return (
      typeof answer === "string" &&
      answer.trim().length > 0 &&
      answer.length <= INTERACTIVE_ANSWER_MAX_LENGTH
    );
  }
  if (type === "multiple_choice" || type === "drag_drop") {
    return (
      Array.isArray(answer) &&
      answer.length > 0 &&
      answer.every(
        (item: unknown) =>
          typeof item === "string" &&
          optionIds.has(item) &&
          item.length <= 100,
      ) &&
      new Set(answer).size === answer.length
    );
  }
  if (typeof answer !== "string" || answer.trim().length === 0) return false;
  if (type === "single_choice") return optionIds.has(answer);
  return answer.length <= 2000;
}
