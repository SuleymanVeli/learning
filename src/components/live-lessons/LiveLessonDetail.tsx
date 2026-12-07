"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { StudentGameStage } from "@/src/components/live-lessons/StudentGameStage";
import { AdminGameHost } from "@/src/components/live-lessons/AdminGameHost";
import { DashboardShell } from "@/src/components/app/DashboardShell";
import { RoleGate } from "@/src/components/app/RoleGate";
import type { ScoreLeaderboardEntry } from "@/src/components/student/ScoreLeaderboard";
import { requestJson } from "@/src/lib/client-api";
import {
  isRealtimeConfigured,
  subscribeToLessonSignal,
} from "@/src/lib/firebase";
import type { LivePhase } from "@/src/lib/live-game";
import { answerForSubmit, type DraftAnswer } from "@/src/lib/task-answer";
import type { TaskContentBlock, TaskOption, TaskType } from "@/src/models/Task";

export interface LessonTask {
  _id: string;
  title: string;
  prompt?: string;
  contentBlocks?: TaskContentBlock[];
  type?: TaskType;
  options?: TaskOption[];
  iframeCode?: string;
  iframeHeightPx?: number;
}

export interface LessonData {
  id: string;
  title: string;
  groupName: string;
  status: "draft" | "live" | "ended";
  phase: LivePhase;
  activeRevealed: boolean;
  answeredCount: number;
  totalStudents: number;
  hasStarted: boolean;
  activeTaskIndex: number;
  durationSeconds: number;
  endsAt: string | null;
  tabs: LessonTask[];
  leaderboard?: ScoreLeaderboardEntry[];
}

export interface LiveSubmission {
  _id: string;
  answer: unknown;
  submittedAt: string;
  isCorrect?: boolean;
  isCorrectOverride?: boolean;
  points?: number;
  reopened?: boolean;
  studentId: { _id: string; name: string; avatar?: string } | string;
}

export function LiveLessonDetail({
  lessonId,
  role,
}: {
  lessonId: string;
  role: "admin" | "student";
}) {
  return (
    <RoleGate role={role}>
      {(user) =>
        <LiveLessonDetailContent
          key={`${role}-${lessonId}`}
          lessonId={lessonId}
          role={role}
          user={{
            id: user.id,
            name: user.name,
            avatar: user.avatar,
            canManageTeachers: user.canManageTeachers,
          }}
        />
      }
    </RoleGate>
  );
}

function LiveLessonDetailContent({
  lessonId,
  role,
  user,
}: {
  lessonId: string;
  role: "admin" | "student";
  user: {
    id: string;
    name: string;
    avatar: string;
    canManageTeachers: boolean;
  };
}) {
  const [lesson, setLesson] = useState<LessonData | null>(null);
  const [submissions, setSubmissions] = useState<LiveSubmission[]>([]);
  const [reopened, setReopened] = useState(false);
  const [submissionsRevealed, setSubmissionsRevealed] = useState(false);
  const [selectedTab, setSelectedTab] = useState(0);
  const [answers, setAnswers] = useState<Record<string, DraftAnswer>>({});
  const [minutes, setMinutes] = useState(2);
  const [remaining, setRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const { lesson: next } = await requestJson<{ lesson: LessonData }>(
      `/api/live-lessons/${lessonId}`,
    );
    setLesson(next);
    setSelectedTab((current) =>
      role === "student" ? next.activeTaskIndex : current,
    );
    const result = await requestJson<{
      submissions: LiveSubmission[];
      revealed: boolean;
      reopened: boolean;
    }>(
      `/api/live-lessons/${lessonId}/submissions${
        role === "admin" ? `?taskIndex=${selectedTab}` : ""
      }`,
    );
    setSubmissions(result.submissions);
    setSubmissionsRevealed(result.revealed);
    setReopened(result.reopened);
  }, [lessonId, role, selectedTab]);

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        await load();
        if (!cancelled) setError("");
      } catch (cause) {
        if (!cancelled)
          setError(
            cause instanceof Error
              ? cause.message
              : "Canlı dərsin məlumatlarını yükləmək olmadı.",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void refresh();
    // Firebase siqnalı varsa dərhal yenilənir; sorğu yalnız ehtiyat kimi qalır.
    const unsubscribe = subscribeToLessonSignal(
      lessonId,
      () => void refresh(),
      () => {},
    );
    const timer = window.setInterval(
      () => void refresh(),
      unsubscribe && isRealtimeConfigured() ? 10000 : 2000,
    );
    return () => {
      cancelled = true;
      unsubscribe?.();
      window.clearInterval(timer);
    };
  }, [load, lessonId]);

  useEffect(() => {
    if (!lesson?.endsAt) return;
    const update = () =>
      setRemaining(
        Math.max(0, Math.ceil((new Date(lesson.endsAt!).getTime() - Date.now()) / 1000)),
      );
    update();
    const timer = window.setInterval(update, 250);
    return () => window.clearInterval(timer);
  }, [lesson?.endsAt]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const secondsRemaining = lesson?.endsAt ? remaining : 0;
  const activeTask = lesson?.tabs[lesson.activeTaskIndex] ?? null;
  // Cavab qaralamaları suala görə saxlanılır ki, müəllim sualı dəyişəndə
  // əvvəlki sualın cavabı yeni suala keçməsin.
  const answerTaskId = activeTask?._id ?? "";
  const answer: DraftAnswer = answers[answerTaskId] ?? "";
  const setAnswer = useCallback(
    (next: DraftAnswer | ((current: DraftAnswer) => DraftAnswer)) => {
      if (!answerTaskId) return;
      setAnswers((current) => ({
        ...current,
        [answerTaskId]:
          typeof next === "function" ? next(current[answerTaskId] ?? "") : next,
      }));
    },
    [answerTaskId],
  );
  const displayedTask =
    role === "admin" ? lesson?.tabs[selectedTab] ?? null : activeTask;
  const readyTask =
    displayedTask?.type && displayedTask.options
      ? {
          ...displayedTask,
          type: displayedTask.type,
          prompt: displayedTask.prompt ?? "",
          contentBlocks: displayedTask.contentBlocks ?? [],
          options: displayedTask.options ?? [],
        }
      : null;
  const ownSubmissionRow = submissions.find((submission) =>
    typeof submission.studentId === "string"
      ? false
      : submission.studentId._id === user.id,
  );
  const ownSubmission = Boolean(ownSubmissionRow);

  async function runAction(action: string, extras: Record<string, unknown> = {}) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/live-lessons/${lessonId}`, {
        method: "PATCH",
        body: JSON.stringify({ action, ...extras }),
      });
      await load();
      setNotice(
        action === "end"
          ? "Oyun bitirildi."
          : action === "reopen-student"
            ? "Şagirdə yenidən cavab verməyə icazə verildi."
            : action === "reveal"
              ? "Nəticələr açıqlandı."
              : action === "leaderboard"
                ? "Sıralama göstərilir."
                : "Canlı tab yeniləndi.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Əməliyyat alınmadı.");
    } finally {
      setSaving(false);
    }
  }

  async function setSubmissionCorrect(
    submission: LiveSubmission,
    isCorrect: boolean,
  ) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/live-lessons/${lessonId}/submissions`, {
        method: "PATCH",
        body: JSON.stringify({
          submissionId: submission._id,
          action: isCorrect ? "mark-correct" : "clear-override",
        }),
      });
      await load();
      setNotice(
        isCorrect
          ? "Şagirdin cavabı düzgün kimi qeyd edildi."
          : "Əl ilə verilmiş qiymət silindi.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Cavabın qiymətini yeniləmək olmadı.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function submitAnswer(
    event?: FormEvent<HTMLFormElement>,
    override?: DraftAnswer,
  ) {
    event?.preventDefault();
    if (!lesson || !activeTask || saving) return;
    const answerToSend = override ?? answer;
    setSaving(true);
    setError("");
    try {
      await requestJson(`/api/live-lessons/${lesson.id}/submissions`, {
        method: "POST",
        body: JSON.stringify({
          answer: activeTask.type
            ? answerForSubmit(activeTask.type, answerToSend, activeTask.options ?? [])
            : answerToSend,
        }),
      });
      // İnteraktiv tapşırıqda göndərilmiş cavab iframe-də görünməyə davam etsin.
      if (activeTask.type !== "interactive") setAnswer("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Cavabı göndərmək olmadı.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <DashboardShell
        name={user.name}
        role={role}
        avatar={user.avatar}
        canManageTeachers={user.canManageTeachers}
      >
        <p className="py-20 text-center text-muted">Dərs yüklənir...</p>
      </DashboardShell>
    );
  }

  if (!lesson) {
    return (
      <DashboardShell
        name={user.name}
        role={role}
        avatar={user.avatar}
        canManageTeachers={user.canManageTeachers}
      >
        <p role="alert" className="rounded-xl bg-danger-50 p-4 text-danger-600">
          {error || "Dərs tapılmadı."}
        </p>
      </DashboardShell>
    );
  }

  const canAnswer =
    role === "student" &&
    lesson.status === "live" &&
    (reopened ||
      (lesson.phase === "answering" &&
        secondsRemaining > 0 &&
        !ownSubmission)) &&
    Boolean(activeTask);

  if (role === "student") {
    return (
      <StudentGameStage
        lesson={lesson}
        task={readyTask}
        answer={answer}
        setAnswer={setAnswer}
        canAnswer={canAnswer}
        reopened={reopened}
        saving={saving}
        error={error}
        secondsRemaining={secondsRemaining}
        ownSubmission={ownSubmissionRow}
        onSubmit={(override) => void submitAnswer(undefined, override)}
        user={user}
      />
    );
  }

  return (
    <AdminGameHost
      lesson={lesson}
      lessonId={lessonId}
      selectedTab={selectedTab}
      setSelectedTab={setSelectedTab}
      task={readyTask}
      displayedTask={displayedTask}
      submissions={submissions}
      revealed={submissionsRevealed}
      saving={saving}
      error={error}
      notice={notice}
      minutes={minutes}
      setMinutes={setMinutes}
      secondsRemaining={secondsRemaining}
      runAction={runAction}
      setSubmissionCorrect={setSubmissionCorrect}
    />
  );
}
