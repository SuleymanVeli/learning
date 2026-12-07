"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/src/components/app/DashboardShell";
import { RoleGate } from "@/src/components/app/RoleGate";
import { Card } from "@/src/components/ui/Card";
import { StudentGroupTabs } from "@/src/components/student/StudentGroupTabs";
import {
  HomeworkGameStage,
  type HomeworkDetails,
  type HomeworkTask,
} from "@/src/components/student/HomeworkGameStage";
import { requestJson } from "@/src/lib/client-api";
import { answerForSubmit, type DraftAnswer } from "@/src/lib/task-answer";

interface AssignmentSummary {
  _id: string;
  title: string;
  dueAt?: string;
  groupId: { _id: string; name: string } | string;
  taskCount: number;
  submittedCount: number;
}

interface StudentGroup {
  _id: string;
  name: string;
}

function assignmentState(assignment: AssignmentSummary) {
  if (assignment.taskCount > 0 && assignment.submittedCount >= assignment.taskCount) {
    return {
      label: "Bitmiş",
      icon: "🏆",
      badge: "bg-emerald-100 text-emerald-800",
      progress: "bg-emerald-500",
    };
  }
  if (assignment.submittedCount > 0) {
    return {
      label: "Yarımçıq",
      icon: "🧩",
      badge: "bg-amber-100 text-amber-800",
      progress: "bg-amber-500",
    };
  }
  return {
    label: "Yeni",
    icon: "✨",
    badge: "bg-violet-100 text-violet-800",
    progress: "bg-violet-500",
  };
}

const assignmentThemes = [
  { className: "student-card-math", illustration: "🔢" },
  { className: "student-card-reading", illustration: "📖" },
  { className: "student-card-puzzle", illustration: "🧩" },
  { className: "student-card-art", illustration: "🎨" },
] as const;

function formatSubmissionAnswer(answer: unknown, task: HomeworkTask): string {
  const values = Array.isArray(answer) ? answer : [answer];
  const formatted = values.map((value) => {
    if (typeof value !== "string") return JSON.stringify(value);
    const option = task.options.find((item) => item.id === value);
    return option?.text || (option?.imageUrl ? "Şəkil variantı" : value);
  });
  return formatted.filter(Boolean).join(", ") || "—";
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function taskContentForPrint(task: HomeworkTask): string {
  if (!task.contentBlocks.length) {
    return `<p>${escapeHtml(task.prompt)}</p>`;
  }

  return task.contentBlocks
    .map((block) => {
      if (block.type === "text") {
        const text = new DOMParser().parseFromString(block.text, "text/html").body.textContent ?? "";
        return `<p>${escapeHtml(text)}</p>`;
      }
      const url = new URL(block.url, window.location.origin);
      if (!["http:", "https:"].includes(url.protocol)) return "";
      return `<img src="${escapeHtml(url.href)}" alt="${escapeHtml(block.alt)}" style="width:${Math.min(100, Math.max(10, block.width))}%;max-width:${Math.min(4096, block.maxWidthPx ?? 800)}px">`;
    })
    .join("");
}

function openHomeworkPdf(details: HomeworkDetails, studentName: string, draft: {
  taskId: string;
  answer: string | string[];
} | null): boolean {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;

  const tasksHtml = details.tasks
    .map((task, index) => {
      const submittedAnswer = task.submission
        ? formatSubmissionAnswer(task.submission.answer, task)
        : draft?.taskId === task._id
          ? formatSubmissionAnswer(draft.answer, task)
          : "Cavab verilməyib";
      const optionsHtml = task.options.length
        ? `<ol type="A">${task.options.map((option) => `<li>${option.imageUrl ? `<img src="${escapeHtml(option.imageUrl)}" alt="${escapeHtml(option.text)}" width="${option.imageWidthPx ?? 240}" height="${option.imageHeightPx ?? 160}">` : ""}${escapeHtml(option.text)}</li>`).join("")}</ol>`
        : "";

      return `
        <section class="question">
          <h2>${index + 1}. ${escapeHtml(task.title)}</h2>
          <div class="content">${taskContentForPrint(task)}</div>
          ${optionsHtml}
          <p class="answer"><strong>Şagirdin cavabı:</strong> ${escapeHtml(submittedAnswer)}</p>
          ${task.submission
            ? `<p class="result ${task.submission.isCorrect ? "correct" : "incorrect"}">${task.submission.isCorrect ? "Düzgün cavab" : "Səhv cavab"}</p>`
            : ""}
        </section>`;
    })
    .join("");

  printWindow.document.open();
  printWindow.document.write(`<!doctype html>
    <html lang="az">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${escapeHtml(details.assignment.title)}</title>
        <style>
          @page { size: A4; margin: 18mm; }
          * { box-sizing: border-box; }
          body { margin: 0; color: #273449; font: 14px/1.6 Arial, sans-serif; }
          header { margin-bottom: 24px; border-bottom: 2px solid #e8e3f1; padding-bottom: 14px; }
          h1 { margin: 0; color: #4c3b70; font-size: 24px; }
          header p { margin: 4px 0 0; color: #667085; }
          .question { break-inside: avoid; margin: 0 0 22px; border-bottom: 1px solid #e5e7eb; padding: 0 0 18px; }
          h2 { margin: 0 0 10px; font-size: 18px; }
          .content p { white-space: pre-wrap; }
          .content img { display: block; height: auto; margin: 12px auto; }
          ol { padding-left: 24px; }
          li { padding: 2px 0; }
          .answer { margin: 12px 0 0; border-radius: 8px; background: #f3f6f8; padding: 8px 12px; }
          .result { font-weight: 700; }
          .correct { color: #397649; }
          .incorrect { color: #925353; }
          @media screen { body { max-width: 800px; margin: 32px auto; padding: 24px; } }
        </style>
      </head>
      <body>
        <header>
          <h1>${escapeHtml(details.assignment.title)}</h1>
          <p>Şagird: ${escapeHtml(studentName)}</p>
          <p>Tarix: ${new Date().toLocaleDateString("az-AZ")}</p>
        </header>
        ${tasksHtml}
      </body>
    </html>`);
  printWindow.document.close();

  const images = Array.from(printWindow.document.images);
  void Promise.all(
    images.map(
      (image) =>
        new Promise<void>((resolve) => {
          if (image.complete) {
            resolve();
            return;
          }
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        }),
    ),
  ).then(() => {
    printWindow.focus();
    printWindow.print();
  });
  return true;
}

export function StudentHomework() {
  return (
    <RoleGate role="student">
      {(user) => (
        <StudentHomeworkContent
          name={user.name}
          avatar={user.avatar}
        />
      )}
    </RoleGate>
  );
}

function StudentHomeworkContent({
  name,
  avatar,
}: {
  name: string;
  avatar: string;
}) {
  const [assignments, setAssignments] = useState<AssignmentSummary[]>([]);
  const [groups, setGroups] = useState<StudentGroup[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [details, setDetails] = useState<HomeworkDetails | null>(null);
  const [selectedTaskIndex, setSelectedTaskIndex] = useState(0);
  const [answerDrafts, setAnswerDrafts] = useState<
    Record<string, string | string[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    requestJson<{
      assignments: AssignmentSummary[];
      groups: StudentGroup[];
    }>("/api/student/dashboard")
      .then(({ assignments: rows, groups: studentGroups }) => {
        if (cancelled) return;
        setAssignments(rows);
        setGroups(studentGroups);
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "Tapşırıqları yükləmək olmadı.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      return;
    }
    let cancelled = false;
    requestJson<HomeworkDetails>(`/api/assignments/${selectedId}`)
      .then((next) => {
        if (cancelled) return;
        setDetails(next);
        setSelectedTaskIndex(0);
      })
      .catch((cause: unknown) => {
        if (!cancelled)
          setError(cause instanceof Error ? cause.message : "Tapşırığı yükləmək olmadı.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const task = details?.tasks[selectedTaskIndex];
  const visibleAssignments = selectedGroupId
    ? assignments.filter(
        (assignment) =>
          typeof assignment.groupId !== "string" &&
          assignment.groupId._id === selectedGroupId,
      )
    : assignments;
  const answerKey = task ? `${details?.assignment.id}:${task._id}` : "";
  const answer = answerDrafts[answerKey] ?? "";
  const detailsLoading =
    loading ||
    (Boolean(selectedId) && details?.assignment.id !== selectedId && !error);

  function setAnswer(next: DraftAnswer | ((current: DraftAnswer) => DraftAnswer)) {
    if (!answerKey) return;
    setAnswerDrafts((current) => ({
      ...current,
      [answerKey]: typeof next === "function" ? next(current[answerKey] ?? "") : next,
    }));
  }

  async function submit(): Promise<HomeworkTask["submission"]> {
    if (!details || !task || saving) return null;
    let submitted: HomeworkTask["submission"] = null;
    setSaving(true);
    setError("");
    try {
      const result = await requestJson<{
        submission: NonNullable<HomeworkTask["submission"]>;
      }>(`/api/assignments/${details.assignment.id}`, {
        method: "POST",
        body: JSON.stringify({
          taskId: task._id,
          answer: answerForSubmit(task.type, answer, task.options),
        }),
      });
      submitted = result.submission;
      setDetails((current) =>
        current
          ? {
              ...current,
              tasks: current.tasks.map((item) =>
                item._id === task._id
                  ? { ...item, submission: result.submission }
                  : item,
              ),
            }
          : current,
      );
      try {
        const refreshedDetails = await requestJson<HomeworkDetails>(
          `/api/assignments/${details.assignment.id}`,
        );
        setDetails(refreshedDetails);
      } catch (cause) {
        setError(
          cause instanceof Error
            ? `Cavab göndərildi, amma sıralamanı yeniləmək olmadı: ${cause.message}`
            : "Cavab göndərildi, amma sıralamanı yeniləmək olmadı.",
        );
      }
      setAssignments((current) =>
        current.map((assignment) =>
          assignment._id === details.assignment.id
            ? {
                ...assignment,
                submittedCount: Math.min(
                  assignment.taskCount,
                  assignment.submittedCount + 1,
                ),
              }
            : assignment,
        ),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Cavabı göndərmək olmadı.");
    } finally {
      setSaving(false);
    }
    return submitted;
  }

  function closeDetails() {
    setSelectedId("");
    setDetails(null);
    setError("");
  }

  if (selectedId) {
    return (
      <HomeworkGameStage
        details={details?.assignment.id === selectedId ? details : null}
        loading={detailsLoading}
        error={error}
        user={{ name, avatar }}
        selectedIndex={selectedTaskIndex}
        setSelectedIndex={setSelectedTaskIndex}
        answer={answer}
        setAnswer={setAnswer}
        saving={saving}
        onSubmit={submit}
        onBack={closeDetails}
      />
    );
  }

  return (
    <DashboardShell name={name} role="student" avatar={avatar}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mt-1 text-3xl font-black sm:text-4xl">Ev tapşırıqları</h1>
        </div>
        <span className="rounded-2xl bg-white px-4 py-3 text-sm font-bold text-violet-700 shadow-lg shadow-violet-100">
          {visibleAssignments.length} tapşırıq
        </span>
      </div>
      {error && <p role="alert" className="mb-4 rounded-xl bg-danger-50 p-3 text-sm text-danger-600">{error}</p>}
      {loading ? (
        <p className="py-12 text-center text-muted">Tapşırıqlar yüklənir...</p>
      ) : (
        <>
          <StudentGroupTabs
            groups={groups}
            selectedGroupId={selectedGroupId}
            onSelect={setSelectedGroupId}
            label="Ev tapşırıqlarını qrupa görə süzgəclə"
          />
          {visibleAssignments.length ? (
            <div className="student-homework-list flex flex-col gap-3">
              {visibleAssignments.map((assignment, index) => {
                const state = assignmentState(assignment);
                const theme =
                  assignmentThemes[index % assignmentThemes.length];
                const progress = assignment.taskCount
                  ? Math.min(
                      100,
                      (assignment.submittedCount / assignment.taskCount) *
                        100,
                    )
                  : 0;
                return (
                  <button
                    key={assignment._id}
                    type="button"
                    onClick={() => {
                      setError("");
                      setDetails(null);
                      setSelectedTaskIndex(0);
                      setSelectedId(assignment._id);
                    }}
                    className={`student-homework-list-row ${theme.className} group flex w-full items-center gap-3 rounded-3xl px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-violet-300 sm:gap-4 sm:px-5`}
                  >
                    <span
                      className="student-homework-list-icon"
                      aria-hidden="true"
                    >
                      {theme.illustration}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-black text-slate-800 sm:text-lg">
                        {assignment.title}
                      </span>
                      <span className="mt-1 block text-xs font-semibold text-slate-500">
                        {assignment.submittedCount} / {assignment.taskCount}{" "}
                        sual
                        {assignment.dueAt
                          ? ` · Son tarix ${new Date(assignment.dueAt).toLocaleDateString("az-AZ")}`
                          : ""}
                      </span>
                      <span className="student-homework-list-progress mt-2 block h-1.5 overflow-hidden rounded-full">
                        <span
                          className={`block h-full rounded-full transition-all duration-300 ${state.progress}`}
                          style={{ width: `${progress}%` }}
                        />
                      </span>
                    </span>
                    <span
                      className={`student-homework-status shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold ${state.badge}`}
                    >
                      <span aria-hidden="true">{state.icon} </span>
                      {state.label}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <Card className="student-content-card text-center text-muted">
              {selectedGroupId
                ? "Bu qrupda ev tapşırığı yoxdur."
                : "Hazırda ev tapşırığı yoxdur."}
            </Card>
          )}
        </>
      )}
    </DashboardShell>
  );
}
