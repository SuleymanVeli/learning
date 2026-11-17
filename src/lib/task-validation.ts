import mongoose from "mongoose";
import { isNonEmptyString } from "@/src/lib/api";
import { sanitizeTaskHtml } from "@/src/lib/task-content-html";
import {
  dedupeInteractiveAnswers,
  isValidMatchingAnswer,
} from "@/src/lib/quiz";
import {
  INTERACTIVE_ANSWER_MAX_LENGTH,
  INTERACTIVE_CODE_MAX_LENGTH,
  INTERACTIVE_DEFAULT_HEIGHT_PX,
  INTERACTIVE_MAX_CORRECT_ANSWERS,
  isValidMatchOptionId,
} from "@/src/lib/task-answer";
import {
  TASK_TYPES,
  type TaskContentBlock,
  type TaskOption,
  type TaskType,
} from "@/src/models/Task";

function parseOptions(value: unknown): TaskOption[] | null {
  if (!Array.isArray(value)) return null;
  const options: TaskOption[] = [];
  for (const option of value) {
    if (
      option === null ||
      typeof option !== "object" ||
      !("id" in option) ||
      !isNonEmptyString(option.id) ||
      ("text" in option && typeof option.text !== "string") ||
      ("imageUrl" in option && typeof option.imageUrl !== "string") ||
      ("side" in option &&
        option.side !== undefined &&
        option.side !== "left" &&
        option.side !== "right") ||
      ("imageWidthPx" in option &&
        (typeof option.imageWidthPx !== "number" ||
          !Number.isInteger(option.imageWidthPx) ||
          option.imageWidthPx < 1 ||
          option.imageWidthPx > 4096)) ||
      ("imageHeightPx" in option &&
        (typeof option.imageHeightPx !== "number" ||
          !Number.isInteger(option.imageHeightPx) ||
          option.imageHeightPx < 1 ||
          option.imageHeightPx > 4096))
    ) {
      return null;
    }
    const text = "text" in option ? option.text.trim() : "";
    const imageUrl =
      "imageUrl" in option && option.imageUrl ? option.imageUrl : undefined;
    if (!text && !imageUrl) return null;
    if (
      (imageUrl &&
        (imageUrl.length > 2048 || !isPublicTaskImageUrl(imageUrl))) ||
      (!imageUrl &&
        ("imageWidthPx" in option || "imageHeightPx" in option))
    ) {
      return null;
    }
    const side =
      "side" in option && (option.side === "left" || option.side === "right")
        ? option.side
        : undefined;
    options.push({
      id: option.id.trim(),
      text,
      ...(side ? { side } : {}),
      ...(imageUrl
        ? {
            imageUrl,
            imageWidthPx:
              "imageWidthPx" in option && typeof option.imageWidthPx === "number"
                ? option.imageWidthPx
                : 240,
            imageHeightPx:
              "imageHeightPx" in option && typeof option.imageHeightPx === "number"
                ? option.imageHeightPx
                : 160,
          }
        : {}),
    });
  }
  if (
    options.some(
      (option) => option.id.length > 100 || option.text.length > 1000,
    ) ||
    new Set(options.map((option) => option.id)).size !== options.length
  ) {
    return null;
  }
  return options;
}

function isPublicTaskImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname.endsWith(".public.blob.vercel-storage.com")
    );
  } catch {
    return false;
  }
}

interface ParsedTask {
  title: string;
  prompt: string;
  contentBlocks: TaskContentBlock[];
  type: TaskType;
  options: TaskOption[];
  correctAnswer: unknown;
  iframeCode: string | undefined;
  iframeHeightPx: number | undefined;
  explanation: string | undefined;
  videoExplanationId: string | undefined;
  difficulty: "easy" | "medium" | "hard";
  quizId: string | undefined;
}

function parseVideoExplanationId(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(trimmed)
    ? trimmed.toLowerCase()
    : null;
}

function parseContentBlocks(value: unknown): TaskContentBlock[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) {
    return null;
  }
  const blocks: TaskContentBlock[] = [];
  let textLength = 0;
  let imageCount = 0;

  for (const block of value) {
    if (block === null || typeof block !== "object" || !("type" in block)) {
      return null;
    }
    if (
      block.type === "text" &&
      "text" in block &&
      typeof block.text === "string"
    ) {
      textLength += block.text.length;
      if (textLength > 10000) return null;
      blocks.push({ type: "text", text: sanitizeTaskHtml(block.text) });
      continue;
    }
    if (
      block.type === "image" &&
      "url" in block &&
      typeof block.url === "string" &&
      block.url.length <= 2048 &&
      "width" in block &&
      typeof block.width === "number" &&
      Number.isInteger(block.width) &&
      block.width >= 10 &&
      block.width <= 100 &&
      (!("maxWidthPx" in block) ||
        (typeof block.maxWidthPx === "number" &&
          Number.isInteger(block.maxWidthPx) &&
          block.maxWidthPx >= 1 &&
          block.maxWidthPx <= 4096)) &&
      "alt" in block &&
      typeof block.alt === "string" &&
      block.alt.length <= 300
    ) {
      let imageUrl: URL;
      try {
        imageUrl = new URL(block.url);
      } catch {
        return null;
      }
      if (
        imageUrl.protocol !== "https:" ||
        !imageUrl.hostname.endsWith(".public.blob.vercel-storage.com")
      ) {
        return null;
      }
      imageCount += 1;
      if (imageCount > 20) return null;
      blocks.push({
        type: "image",
        url: imageUrl.toString(),
        width: block.width,
        maxWidthPx:
          "maxWidthPx" in block && typeof block.maxWidthPx === "number"
            ? block.maxWidthPx
            : undefined,
        alt: block.alt,
      });
      continue;
    }
    return null;
  }

  return blocks.some(
    (block) => block.type === "image" || block.text.trim().length > 0,
  )
    ? blocks
    : null;
}

type TaskParseResult =
  | { error: string; value?: never }
  | { value: ParsedTask; error?: never };

export function parseTask(
  body: Record<string, unknown>,
): TaskParseResult {
  const contentBlocks =
    body.contentBlocks === undefined
      ? isNonEmptyString(body.prompt)
        ? [{ type: "text" as const, text: body.prompt.trim() }]
        : null
      : parseContentBlocks(body.contentBlocks);
  const prompt =
    contentBlocks
      ?.filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim() ?? "";
  if (
    !isNonEmptyString(body.title) ||
    body.title.trim().length > 200 ||
    !contentBlocks ||
    typeof body.type !== "string" ||
    !TASK_TYPES.includes(body.type as TaskType) ||
    body.correctAnswer === undefined
  ) {
    return { error: "Tapşırığın məlumatları yanlışdır və ya natamamdır." };
  }
  if (prompt.length > 10000) {
    return { error: "Tapşırığın mətn hissəsi 10 000 simvoldan uzun ola bilməz." };
  }

  const parsedOptions = parseOptions(body.options ?? []);
  if (!parsedOptions) return { error: "Cavab variantlarının formatı yanlışdır." };
  let options: TaskOption[] =
    body.type === "matching"
      ? parsedOptions
      : parsedOptions.map((option) => {
          const copy = { ...option };
          delete copy.side;
          return copy;
        });
  let iframeCode: string | undefined;
  let iframeHeightPx: number | undefined;
  let interactiveAnswers: string[] = [];
  if (body.type === "matching") {
    const left = options.filter((option) => option.side === "left");
    const right = options.filter((option) => option.side === "right");
    if (left.length + right.length !== options.length) {
      return { error: "Hər variantın sol və ya sağ sütuna aid olduğu göstərilməlidir." };
    }
    if (left.length < 2 || right.length < 2) {
      return { error: "Uyğunlaşdırmada hər sütunda ən azı iki variant olmalıdır." };
    }
    if (left.length > 12 || right.length > 12) {
      return { error: "Uyğunlaşdırmada hər sütunda ən çox 12 variant ola bilər." };
    }
    if (!options.every((option) => isValidMatchOptionId(option.id))) {
      return { error: "Variant identifikatorunda \"->\" işarəsi ola bilməz." };
    }
    if (!isValidMatchingAnswer(body.correctAnswer, options, true)) {
      return {
        error:
          "Hər sol variant fərqli bir sağ variantla birləşdirilməlidir.",
      };
    }
  }
  if (body.type === "interactive") {
    options = [];
    if (
      typeof body.iframeCode !== "string" ||
      body.iframeCode.trim().length === 0 ||
      body.iframeCode.length > INTERACTIVE_CODE_MAX_LENGTH
    ) {
      return {
        error: `İnteraktiv tapşırığın HTML kodu boş ola bilməz (maksimum ${INTERACTIVE_CODE_MAX_LENGTH.toLocaleString("az-AZ")} simvol).`,
      };
    }
    iframeCode = body.iframeCode;
    if (body.iframeHeightPx === undefined || body.iframeHeightPx === null) {
      iframeHeightPx = INTERACTIVE_DEFAULT_HEIGHT_PX;
    } else if (
      typeof body.iframeHeightPx !== "number" ||
      !Number.isInteger(body.iframeHeightPx) ||
      body.iframeHeightPx < 100 ||
      body.iframeHeightPx > 3000
    ) {
      return { error: "İnteraktiv sahənin hündürlüyü 100-3000 px olmalıdır." };
    } else {
      iframeHeightPx = body.iframeHeightPx;
    }
    const rawAnswers = Array.isArray(body.correctAnswer)
      ? body.correctAnswer
      : [body.correctAnswer];
    if (
      rawAnswers.length === 0 ||
      rawAnswers.length > INTERACTIVE_MAX_CORRECT_ANSWERS ||
      !rawAnswers.every(
        (value: unknown) =>
          typeof value === "string" &&
          value.trim().length > 0 &&
          value.length <= INTERACTIVE_ANSWER_MAX_LENGTH,
      )
    ) {
      return {
        error: `İnteraktiv tapşırığın 1-${INTERACTIVE_MAX_CORRECT_ANSWERS} düzgün cavabı olmalıdır, hər biri 1-${INTERACTIVE_ANSWER_MAX_LENGTH} simvol.`,
      };
    }
    interactiveAnswers = dedupeInteractiveAnswers(rawAnswers as string[]);
  }
  if (
    (body.type === "single_choice" || body.type === "multiple_choice") &&
    options.length < 2
  ) {
    return { error: "Seçimli sualda ən azı iki variant olmalıdır." };
  }
  const optionIds = new Set(options.map((option) => option.id));
  if (
    body.type === "single_choice" &&
    (typeof body.correctAnswer !== "string" ||
      !optionIds.has(body.correctAnswer))
  ) {
    return { error: "Düzgün cavab mövcud variantlardan biri olmalıdır." };
  }
  if (
    (body.type === "multiple_choice" || body.type === "drag_drop") &&
    (!Array.isArray(body.correctAnswer) ||
      body.correctAnswer.length === 0 ||
      body.correctAnswer.length > options.length ||
      !body.correctAnswer.every(
        (answer) => typeof answer === "string" && optionIds.has(answer),
      ) ||
      new Set(body.correctAnswer).size !== body.correctAnswer.length ||
      (body.type === "drag_drop" &&
        body.correctAnswer.length !== options.length))
  ) {
    return {
      error:
        body.type === "drag_drop"
          ? "Düzgün ardıcıllıq bütün variantlardan ibarət olmalıdır."
          : "Düzgün cavab mövcud variantlardan ibarət olmalıdır.",
    };
  }
  if (
    body.type === "short_answer" &&
    (typeof body.correctAnswer !== "string" ||
      body.correctAnswer.trim().length === 0 ||
      body.correctAnswer.length > 2000)
  ) {
    return { error: "Düzgün yazılı cavab 1-2000 simvol olmalıdır." };
  }
  if (
    body.difficulty !== undefined &&
    !["easy", "medium", "hard"].includes(String(body.difficulty))
  ) {
    return { error: "Çətinlik səviyyəsi yanlışdır." };
  }
  const videoExplanationId = parseVideoExplanationId(
    body.videoExplanationId,
  );
  if (videoExplanationId === null) {
    return {
      error: "Video izah üçün düzgün Bunny Stream video ID-si daxil edin.",
    };
  }
  const quizId = body.quizId;
  if (
    quizId !== undefined &&
    (typeof quizId !== "string" || !mongoose.Types.ObjectId.isValid(quizId))
  ) {
    return { error: "Tapşırığın əlavə ediləcəyi quiz-i seçin." };
  }

  return {
    value: {
      title: body.title.trim(),
      prompt,
      contentBlocks,
      type: body.type as TaskType,
      options,
      correctAnswer:
        body.type === "interactive" ? interactiveAnswers : body.correctAnswer,
      iframeCode,
      iframeHeightPx,
      explanation:
        typeof body.explanation === "string"
          ? body.explanation.trim()
          : undefined,
      videoExplanationId,
      difficulty: (body.difficulty ?? "medium") as "easy" | "medium" | "hard",
      quizId,
    },
  };
}
