"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  BookOpen,
  Eye,
  MonitorPlay,
  Pencil,
  Plus,
  Trash2,
  Video,
  VideoOff,
} from "lucide-react";
import { DashboardShell } from "@/src/components/app/DashboardShell";
import { RoleGate } from "@/src/components/app/RoleGate";
import { Button } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { Input } from "@/src/components/ui/Input";
import { Modal } from "@/src/components/ui/Modal";
import { Pagination } from "@/src/components/ui/Pagination";
import { Select } from "@/src/components/ui/Select";
import { TaskContentEditor } from "@/src/components/admin/TaskContentEditor";
import { TaskOptionEditor } from "@/src/components/admin/TaskOptionEditor";
import { BulkTaskModal } from "@/src/components/admin/BulkTaskModal";
import {
  MatchingOptionsEditor,
  defaultMatchingOptions,
} from "@/src/components/admin/MatchingOptionsEditor";
import { InteractiveTaskEditor } from "@/src/components/admin/InteractiveTaskEditor";
import {
  SpecialAnswerField,
  isSpecialAnswerType,
} from "@/src/components/tasks/SpecialAnswerField";
import { TaskContent } from "@/src/components/tasks/TaskContent";
import { TaskOptionContent } from "@/src/components/tasks/TaskOptionContent";
import { requestJson } from "@/src/lib/client-api";
import {
  INTERACTIVE_DEFAULT_HEIGHT_PX,
  INTERACTIVE_MAX_CORRECT_ANSWERS,
  emptyAnswer,
  encodeMatchPair,
  matchPairsMap,
  type DraftAnswer,
} from "@/src/lib/task-answer";
import type { TaskContentBlock, TaskOption, TaskType } from "@/src/models/Task";

interface QuizOption {
  id: string;
  title: string;
}

interface TaskItem {
  _id: string;
  title: string;
  prompt: string;
  contentBlocks?: TaskContentBlock[];
  type: TaskType;
  options: TaskOption[];
  correctAnswer: string | string[];
  iframeCode?: string;
  iframeHeightPx?: number;
  explanation?: string;
  videoExplanationId?: string;
  videoExplanations?: {
    teacherId: string;
    teacherName: string;
    videoId: string;
  }[];
  difficulty: "easy" | "medium" | "hard";
  quizzes: QuizOption[];
}

interface QuizItem {
  _id: string;
  title: string;
  taskIds: string[];
}

interface TeacherOption {
  _id: string;
  name: string;
}

interface TaskFormExtras {
  matchingOptions: TaskOption[];
  matchPairs: Record<string, string>;
  iframeCode: string;
  iframeHeightPx: number;
  interactiveAnswers: string[];
}

type TaskModal =
  | { type: "create"; quizId?: string }
  | { type: "edit"; task: TaskItem };
const TASKS_PER_PAGE = 10;

export function TaskManagement() {
  return (
    <RoleGate role="admin">
      {(user) => (
        <TaskManagementContent
          name={user.name}
          avatar={user.avatar}
          canManageTeachers={user.canManageTeachers}
          userId={user.id}
        />
      )}
    </RoleGate>
  );
}

function TaskManagementContent({
  name,
  avatar,
  canManageTeachers,
  userId,
}: {
  name: string;
  avatar: string;
  canManageTeachers: boolean;
  userId: string;
}) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedQuizFilter, setSelectedQuizFilter] = useState("all");
  const [videoFilter, setVideoFilter] = useState("all");
  const [taskPage, setTaskPage] = useState(1);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<TaskModal | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [previewTask, setPreviewTask] = useState<TaskItem | null>(null);
  const [studentViewTask, setStudentViewTask] = useState<TaskItem | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskItem | null>(null);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [videoTeacherId, setVideoTeacherId] = useState(userId);

  const load = useCallback(async () => {
    const [taskResult, quizResult] = await Promise.all([
      requestJson<{ tasks: TaskItem[] }>(
        `/api/tasks?videoTeacherId=${encodeURIComponent(videoTeacherId)}`,
      ),
      requestJson<{ quizzes: QuizItem[] }>("/api/quizzes"),
    ]);
    setTasks(taskResult.tasks);
    setQuizzes(quizResult.quizzes);
  }, [videoTeacherId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    load()
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(
            cause instanceof Error ? cause.message : "Tapşırıqları yükləmək olmadı.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    if (canManageTeachers) {
      requestJson<{ teachers: TeacherOption[] }>("/api/teachers")
        .then((result) => {
          if (!cancelled) setTeachers(result.teachers);
        })
        .catch((cause: unknown) => {
          if (!cancelled) {
            setError(
              cause instanceof Error ? cause.message : "Müəllimləri yükləmək olmadı.",
            );
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [canManageTeachers, load]);

  const filteredTasks = tasks.filter((task) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesQuiz =
      selectedQuizFilter === "all" ||
      (selectedQuizFilter === "unassigned"
        ? task.quizzes.length === 0
        : task.quizzes.some((quiz) => quiz.id === selectedQuizFilter));
    const hasVideo = Boolean(task.videoExplanationId?.trim());
    const matchesVideo =
      videoFilter === "all" ||
      (videoFilter === "with-video" ? hasVideo : !hasVideo);
    return (
      matchesQuiz &&
      matchesVideo &&
      (!query ||
        task.title.toLocaleLowerCase().includes(query) ||
        task.prompt.toLocaleLowerCase().includes(query) ||
        task.quizzes.some((quiz) =>
          quiz.title.toLocaleLowerCase().includes(query),
        ))
    );
  });
  const taskPageCount = Math.max(
    1,
    Math.ceil(filteredTasks.length / TASKS_PER_PAGE),
  );
  const currentTaskPage = Math.min(taskPage, taskPageCount);
  const paginatedTasks = filteredTasks.slice(
    (currentTaskPage - 1) * TASKS_PER_PAGE,
    currentTaskPage * TASKS_PER_PAGE,
  );

  async function saveTask(
    event: FormEvent<HTMLFormElement>,
    taskType: TaskType,
    contentBlocks: TaskContentBlock[],
    optionDrafts: TaskOption[],
    extras: TaskFormExtras,
  ) {
    event.preventDefault();
    if (!modal) return;
    const form = new FormData(event.currentTarget);
    const isMatching = taskType === "matching";
    const isInteractive = taskType === "interactive";
    const options =
      taskType === "short_answer" || isInteractive
        ? []
        : (isMatching ? extras.matchingOptions : optionDrafts)
            .map((option) => ({
              ...option,
              text: option.text.trim(),
            }))
            .filter((option) => option.text || option.imageUrl);
    if (isMatching) {
      if (
        options.filter((option) => option.side === "left").length < 2 ||
        options.filter((option) => option.side === "right").length < 2
      ) {
        setError("Hər sütunda ən azı iki mətn və ya şəkil variantı daxil edin.");
        return;
      }
    } else if (
      taskType !== "short_answer" &&
      !isInteractive &&
      (options.length < 2 ||
        options.some((option) => !option.text && !option.imageUrl))
    ) {
      setError("Ən azı iki mətn və ya şəkil variantı daxil edin.");
      return;
    }
    let correctAnswer: string | string[];
    if (isMatching) {
      const left = options.filter((option) => option.side === "left");
      const rightIds = new Set(
        options
          .filter((option) => option.side === "right")
          .map((option) => option.id),
      );
      const usedRight = new Set<string>();
      for (const option of left) {
        const rightId = extras.matchPairs[option.id];
        if (!rightId || !rightIds.has(rightId) || usedRight.has(rightId)) {
          setError("Hər sol variant üçün fərqli sağ variant seçin.");
          return;
        }
        usedRight.add(rightId);
      }
      correctAnswer = left.map((option) =>
        encodeMatchPair(option.id, extras.matchPairs[option.id]),
      );
    } else if (isInteractive) {
      if (!extras.iframeCode.trim()) {
        setError("İnteraktiv sahənin HTML kodunu daxil edin.");
        return;
      }
      if (
        !Number.isInteger(extras.iframeHeightPx) ||
        extras.iframeHeightPx < 100 ||
        extras.iframeHeightPx > 3000
      ) {
        setError("İnteraktiv sahənin hündürlüyü 100-3000 px olmalıdır.");
        return;
      }
      const answers = extras.interactiveAnswers
        .map((value) => value.trim())
        .filter(Boolean);
      if (answers.length === 0) {
        setError(
          "Ən azı bir düzgün cavab daxil edin (ön baxışda cavab verib “Düzgün cavab kimi əlavə et” düyməsindən istifadə edə bilərsiniz).",
        );
        return;
      }
      if (answers.length > INTERACTIVE_MAX_CORRECT_ANSWERS) {
        setError(
          `Ən çox ${INTERACTIVE_MAX_CORRECT_ANSWERS} düzgün cavab əlavə etmək olar.`,
        );
        return;
      }
      correctAnswer = answers;
    } else if (taskType === "short_answer") {
      correctAnswer = String(form.get("correctText") ?? "").trim();
      if (!correctAnswer) {
        setError("Düzgün yazılı cavabı daxil edin.");
        return;
      }
    } else if (
      taskType === "single_choice" ||
      taskType === "multiple_choice"
    ) {
      const selected = form
        .getAll("correctOption")
        .filter((value): value is string => typeof value === "string");
      if (
        selected.length === 0 ||
        (taskType === "single_choice" && selected.length !== 1) ||
        selected.some((id) => !options.some((option) => option.id === id))
      ) {
        setError(
          taskType === "single_choice"
            ? "Düzgün variantı seçin."
            : "Ən azı bir düzgün variant seçin.",
        );
        return;
      }
      correctAnswer =
        taskType === "single_choice" ? selected[0] : selected;
    } else {
      const indexes = String(
        form.get("correctSequence") ?? "",
      )
        .split(/[,\s]+/)
        .filter(Boolean)
        .map(Number);
      if (
        options.length < 2 ||
        indexes.length === 0 ||
        indexes.some(
          (index) =>
            !Number.isInteger(index) ||
            index < 1 ||
            index > options.length,
        ) ||
        new Set(indexes).size !== indexes.length ||
        indexes.length !== options.length
      ) {
        setError("Düzgün ardıcıllıqda hər variant bir dəfə olmalıdır.");
        return;
      }
      correctAnswer = indexes.map((index) => options[index - 1].id);
    }

    const quizId = String(form.get("quizId") ?? "");
    if (!quizId && modal.type === "create") {
      setError("Tapşırığın aid olacağı quiz-i seç.");
      return;
    }
    const prompt = contentBlocks
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    if (
      contentBlocks.length > 100 ||
      contentBlocks.filter((block) => block.type === "image").length > 20 ||
      contentBlocks
        .filter((block) => block.type === "text")
        .reduce((length, block) => length + block.text.length, 0) > 10000 ||
      (!prompt &&
        !contentBlocks.some((block) => block.type === "image"))
    ) {
      setError("Kontentə mətn və ya şəkil əlavə edin (maksimum 10 000 simvol).");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    const videoExplanations = canManageTeachers
      ? teachers.map((teacher) => ({
          teacherId: teacher._id,
          videoId: String(
            form.get(`videoExplanationId-${teacher._id}`) ?? "",
          ),
        }))
      : undefined;
    try {
      const isEdit = modal.type === "edit";
      await requestJson(
        isEdit ? `/api/tasks/${modal.task._id}` : "/api/tasks",
        {
          method: isEdit ? "PATCH" : "POST",
          body: JSON.stringify({
            title: form.get("title"),
            prompt,
            contentBlocks,
            type: taskType,
            options,
            correctAnswer,
            ...(isInteractive
              ? {
                  iframeCode: extras.iframeCode,
                  iframeHeightPx: extras.iframeHeightPx,
                }
              : {}),
            explanation:
              modal.type === "edit" ? modal.task.explanation ?? "" : "",
            ...(canManageTeachers
              ? { videoExplanations }
              : { videoExplanationId: form.get("videoExplanationId") }),
            videoTeacherId: userId,
            difficulty:
              modal.type === "edit" ? modal.task.difficulty : "medium",
            quizId: quizId || undefined,
          }),
        },
      );
      setModal(null);
      if (!isEdit) setTaskPage(1);
      setNotice(isEdit ? "Tapşırıq yeniləndi." : "Tapşırıq quizə əlavə olundu.");
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Tapşırığı yadda saxlamaq olmadı.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteTask() {
    if (!deletingTask) return;
    setSaving(true);
    setError("");
    try {
      await requestJson(`/api/tasks/${deletingTask._id}`, { method: "DELETE" });
      setNotice(
        `“${deletingTask.title}” tapşırığı silindi və quizlərdən çıxarıldı.`,
      );
      setDeletingTask(null);
      await load();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Tapşırığı silmək olmadı.",
      );
    } finally {
      setSaving(false);
    }
  }

  function openTask(next: TaskModal) {
    setError("");
    setNotice("");
    setModal(
      next.type === "create"
        ? {
            ...next,
            quizId:
              selectedQuizFilter !== "all" &&
              selectedQuizFilter !== "unassigned"
                ? selectedQuizFilter
                : "",
          }
        : next,
    );
  }

  function completeBulkTasks(createdCount: number, warning: string) {
    setBulkModalOpen(false);
    setTaskPage(1);
    setNotice(`${createdCount} tapşırıq quizə əlavə olundu.${warning}`);
    void load().catch((cause: unknown) => {
      setError(
        cause instanceof Error ? cause.message : "Tapşırıqları yeniləmək olmadı.",
      );
    });
  }

  return (
    <DashboardShell
      name={name}
      role="admin"
      avatar={avatar}
      canManageTeachers={canManageTeachers}
    >
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-brand-700">
            İdarəetmə / Tapşırıqlar
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Tapşırıqlar</h1>
          <p className="mt-2 max-w-2xl text-muted">
            Hər yeni tapşırığı mütləq bir quizə əlavə et. Tapşırıqlar bir neçə
            quizdə təkrar istifadə oluna bilər.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setError("");
              setNotice("");
              setBulkModalOpen(true);
            }}
            disabled={!quizzes.length}
          >
            Toplu əlavə et
          </Button>
          <Button
            onClick={() => openTask({ type: "create" })}
            disabled={!quizzes.length}
          >
            Yeni tapşırıq
          </Button>
        </div>
      </div>

      {error && <InlineNotice message={error} isError />}
      {notice && <InlineNotice message={notice} />}

      {!quizzes.length && !loading && (
        <Card className="mb-5 border-warning-100 bg-warning-50">
          <p className="font-semibold">Əvvəlcə quiz yarat</p>
          <p className="mt-1 text-sm text-muted">
            Tapşırıq mütləq quizə aid olmalıdır. Tapşırıq əlavə etməzdən əvvəl
            quizlər səhifəsində quiz yarat.
          </p>
          <a
            href="/admin/quizzes"
            className="mt-3 inline-block text-sm font-semibold text-brand-700"
          >
            Quizlərə keç →
          </a>
        </Card>
      )}

      <section>
        <Card className="overflow-hidden p-0">
          <div className="flex flex-col gap-4 border-b border-border p-5">
            <div>
              <h2 className="text-xl font-bold">Tapşırıq siyahısı</h2>
              <p className="mt-1 text-sm text-muted">
                {filteredTasks.length} / {tasks.length} tapşırıq · yarat, redaktə
                et və sil
              </p>
            </div>
            <div
              className={`grid items-end gap-2 rounded-2xl bg-surface-muted/60 p-4 ${
                canManageTeachers
                  ? "sm:grid-cols-2 lg:grid-cols-[minmax(150px,1fr)_minmax(180px,1.2fr)_minmax(145px,1fr)_minmax(190px,1.4fr)]"
                  : "sm:grid-cols-2 lg:grid-cols-[minmax(180px,1.2fr)_minmax(145px,1fr)_minmax(190px,1.4fr)]"
              }`}
            >
              {canManageTeachers && (
                <Select
                  label="Videolara baxılan müəllim"
                  compact
                  value={videoTeacherId}
                  onChange={(event) => {
                    setVideoTeacherId(event.currentTarget.value);
                    setTaskPage(1);
                  }}
                >
                  {teachers.map((teacher) => (
                    <option key={teacher._id} value={teacher._id}>
                      {teacher.name}
                    </option>
                  ))}
                </Select>
              )}
              <Select
                label="Quiz üzrə süzgəc"
                compact
                value={selectedQuizFilter}
                onChange={(event) => {
                  setSelectedQuizFilter(event.currentTarget.value);
                  setTaskPage(1);
                }}
              >
                <option value="all">Bütün quizlər</option>
                <option value="unassigned">Heç bir quizdə yoxdur</option>
                {quizzes.map((quiz) => (
                  <option key={quiz._id} value={quiz._id}>
                    {quiz.title}
                  </option>
                ))}
              </Select>
              <Select
                label="Video izahı"
                compact
                value={videoFilter}
                onChange={(event) => {
                  setVideoFilter(event.currentTarget.value);
                  setTaskPage(1);
                }}
              >
                <option value="all">Bütün tapşırıqlar</option>
                <option value="with-video">Videosu olanlar</option>
                <option value="without-video">Videosu olmayanlar</option>
              </Select>
              <Input
                aria-label="Tapşırıqlarda axtar"
                className="px-3 py-2 text-sm"
                placeholder="Ad, sual və ya quizlə axtar"
                value={search}
                onChange={(event) => {
                  setSearch(event.currentTarget.value);
                  setTaskPage(1);
                }}
              />
            </div>
          </div>
          {loading ? (
            <p className="px-5 py-14 text-center text-sm text-muted">
              Tapşırıqlar yüklənir...
            </p>
          ) : filteredTasks.length ? (
            <div className="space-y-2 p-4">
                {paginatedTasks.map((task) => (
                  <article
                    key={task._id}
                    className="flex flex-col gap-4 rounded-xl bg-surface-muted/40 px-4 py-4 transition-colors hover:bg-surface-muted/70 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <h3 className="truncate text-base font-semibold text-foreground">
                        {task.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {task.quizzes.length ? (
                          task.quizzes.map((quiz) => (
                            <span
                              key={quiz.id}
                              className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-brand-50 px-2 py-1 text-xs font-medium text-brand-700"
                              title={quiz.title}
                            >
                              <BookOpen
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0"
                              />
                              <span className="truncate">{quiz.title}</span>
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted">
                            Təyin edilməyib
                          </span>
                        )}
                      </div>
                      <div>
                        {task.videoExplanationId?.trim() ? (
                          <span
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-success-600"
                            title="Video izahı var"
                          >
                            <Video aria-hidden="true" className="h-4 w-4" />
                            Video izahı var
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 text-sm text-muted"
                            title="Video izahı yoxdur"
                          >
                            <VideoOff aria-hidden="true" className="h-4 w-4" />
                            Video izahı yoxdur
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:ml-4">
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 w-10 p-0"
                        aria-label="Şagird görünüşü"
                        title="Şagird görünüşü"
                        onClick={() => setStudentViewTask(task)}
                      >
                        <MonitorPlay aria-hidden="true" className="h-5 w-5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-10 w-10 p-0"
                        aria-label="Ön baxış"
                        title="Ön baxış"
                        onClick={() => setPreviewTask(task)}
                      >
                        <Eye aria-hidden="true" className="h-5 w-5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 w-10 p-0"
                        aria-label="Redaktə et"
                        title="Redaktə et"
                        onClick={() => openTask({ type: "edit", task })}
                      >
                        <Pencil aria-hidden="true" className="h-5 w-5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        className="h-10 w-10 p-0"
                        aria-label="Sil"
                        title="Sil"
                        onClick={() => {
                          setDeletingTask(task);
                          setError("");
                        }}
                      >
                        <Trash2 aria-hidden="true" className="h-5 w-5" />
                      </Button>
                    </div>
                  </article>
                ))}
            </div>
          ) : (
            <div className="m-4 rounded-2xl bg-surface-muted/40 px-5 py-16 text-center">
              <h3 className="font-bold">
                {search || selectedQuizFilter !== "all" || videoFilter !== "all"
                  ? "Uyğun tapşırıq tapılmadı"
                  : "Hələ tapşırıq əlavə edilməyib"}
              </h3>
              <p className="mt-2 text-sm text-muted">
                {search || selectedQuizFilter !== "all" || videoFilter !== "all"
                  ? "Axtarış sözünü və ya filtrləri dəyişib yenidən yoxla."
                  : "Yeni tapşırıq yaratmaq üçün yuxarıdakı düymədən istifadə et."}
              </p>
            </div>
          )}
          {!loading && filteredTasks.length > 0 && (
            <Pagination
              page={currentTaskPage}
              pageSize={TASKS_PER_PAGE}
              totalItems={filteredTasks.length}
              onPageChange={setTaskPage}
            />
          )}
        </Card>
      </section>

      <TaskFormModal
        key={`${modal?.type ?? "closed"}-${videoTeacherId}-${
          modal?.type === "edit" ? modal.task._id : ""
        }`}
        modal={modal}
        quizzes={quizzes}
        teachers={teachers}
        canManageTeachers={canManageTeachers}
        saving={saving}
        error={error}
        onClose={() => setModal(null)}
        onSubmit={saveTask}
      />
      <StudentTaskViewModal
        key={studentViewTask?._id ?? "student-view-closed"}
        task={studentViewTask}
        onClose={() => setStudentViewTask(null)}
      />
      {bulkModalOpen && (
        <BulkTaskModal
          quizzes={quizzes.map((quiz) => ({
            id: quiz._id,
            title: quiz.title,
          }))}
          onClose={() => setBulkModalOpen(false)}
          onComplete={completeBulkTasks}
        />
      )}
      <TaskPreviewModal
        key={previewTask?._id ?? "closed"}
        task={previewTask}
        onClose={() => setPreviewTask(null)}
        onSave={async (task, options, correctAnswers) => {
          const correctAnswer =
            task.type === "multiple_choice" || task.type === "drag_drop"
              ? correctAnswers
              : task.type === "short_answer" ||
                  task.type === "matching" ||
                  task.type === "interactive"
                ? task.correctAnswer
                : correctAnswers[0] ?? "";
          await requestJson(`/api/tasks/${task._id}`, {
            method: "PATCH",
            body: JSON.stringify({
              title: task.title,
              prompt: task.prompt,
              contentBlocks:
                task.contentBlocks?.length
                  ? task.contentBlocks
                  : [{ type: "text", text: task.prompt }],
              type: task.type,
              options,
              correctAnswer,
              iframeCode: task.iframeCode,
              iframeHeightPx: task.iframeHeightPx,
              explanation: task.explanation,
              ...(canManageTeachers
                ? {
                    videoExplanations: teachers.map((teacher) => ({
                      teacherId: teacher._id,
                      videoId:
                        task.videoExplanations?.find(
                          (video) => video.teacherId === teacher._id,
                        )?.videoId ?? "",
                    })),
                  }
                : {
                    videoExplanationId: task.videoExplanationId,
                    videoTeacherId: userId,
                  }),
              difficulty: task.difficulty,
              quizId:
                quizzes.find((quiz) =>
                  task.quizzes.some((item) => item.id === quiz._id),
                )?._id,
            }),
          });
          setPreviewTask(null);
          setNotice("Ön baxışdakı dəyişikliklər yadda saxlanıldı.");
          await load();
        }}
      />
      <Modal
        open={deletingTask !== null}
        title="Tapşırığı sil"
        description="Tapşırıq quizlərdən çıxarılacaq. Əvvəllər dərc edilmiş canlı dərs və ev tapşırıqlarındakı sual və nəticələr saxlanacaq."
        onClose={() => setDeletingTask(null)}
      >
        {deletingTask && (
          <>
            {error && <InlineNotice message={error} isError />}
            <p className="rounded-xl bg-surface-muted px-4 py-3 font-semibold">
              {deletingTask.title}
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <Button
                variant="danger"
                disabled={saving}
                onClick={() => void confirmDeleteTask()}
              >
                {saving ? "Silinir..." : "Tapşırığı sil"}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </DashboardShell>
  );
}

function TaskPreviewModal({
  task,
  onClose,
  onSave,
}: {
  task: TaskItem | null;
  onClose: () => void;
  onSave: (
    task: TaskItem,
    options: TaskOption[],
    correctAnswers: string[],
  ) => Promise<void>;
}) {
  const [options, setOptions] = useState<TaskOption[]>(() =>
    task?.options.map((option) => ({ ...option })) ?? [],
  );
  const [correctAnswers, setCorrectAnswers] = useState<string[]>(() => {
    if (!task || task.type === "short_answer") return [];
    return Array.isArray(task.correctAnswer)
      ? task.correctAnswer.filter(
          (answer): answer is string => typeof answer === "string",
        )
      : typeof task.correctAnswer === "string"
        ? [task.correctAnswer]
        : [];
  });
  const [dragSequence, setDragSequence] = useState(() => {
    if (!task || task.type !== "drag_drop" || !Array.isArray(task.correctAnswer)) {
      return "";
    }
    return task.correctAnswer
      .map(
        (answer) =>
          task.options.findIndex((option) => option.id === answer) + 1,
      )
      .join(", ");
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function toggleCorrect(optionId: string) {
    setCorrectAnswers((current) =>
      task?.type === "multiple_choice"
        ? current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId]
        : current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [optionId],
    );
  }

  async function save() {
    if (!task) return;
    let selectedCorrectAnswers = correctAnswers;
    if (task.type === "drag_drop") {
      const indexes = dragSequence
        .split(/[,\s]+/)
        .filter(Boolean)
        .map(Number);
      if (
        indexes.length !== options.length ||
        indexes.some(
          (index) =>
            !Number.isInteger(index) || index < 1 || index > options.length,
        ) ||
        new Set(indexes).size !== indexes.length
      ) {
        setError("Düzgün ardıcıllıqda hər variant bir dəfə olmalıdır.");
        return;
      }
      selectedCorrectAnswers = indexes.map((index) => options[index - 1].id);
    } else if (
      task.type === "single_choice" &&
      selectedCorrectAnswers.length !== 1
    ) {
      setError("Düzgün variantı seçin.");
      return;
    } else if (
      task.type === "multiple_choice" &&
      selectedCorrectAnswers.length === 0
    ) {
      setError("Ən azı bir düzgün variant seçin.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(task, options, selectedCorrectAnswers);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Ön baxışdakı dəyişiklikləri yadda saxlamaq olmadı.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={task !== null}
      title="Şagird görünüşündə ön baxış"
      description="Bu, şagirdin tapşırıqda görəcəyi məzmundur. Cavab vermək söndürülüb."
      size="full"
      onClose={onClose}
    >
      {task && (
        <div className="student-theme mx-auto w-full max-w-5xl">
          <Card className="student-content-card student-homework-detail overflow-hidden p-0">
            <div
              role="tablist"
              aria-label="Tapşırıq ön baxışındakı suallar"
              className="student-question-tabs flex flex-wrap gap-2 px-4 py-4"
            >
              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="student-question-tab is-selected"
              >
                1
              </button>
            </div>
            <div className="student-homework-content">
              <h3 className="break-words text-xl font-black leading-snug sm:text-2xl">
                {task.title}
              </h3>
              <TaskContent
                className="task-content-html"
                contentBlocks={task.contentBlocks}
                prompt={task.prompt}
              />
            </div>
            <div className="student-homework-answer">
              {task.type === "short_answer" ? (
                <Input
                  label="Cavabın"
                  placeholder="Cavabını yaz"
                  disabled
                  aria-label="Şagirdin yazılı cavab sahəsi"
                />
              ) : task.type === "matching" || task.type === "interactive" ? (
                <SpecialAnswerField
                  task={{ ...task, options }}
                  answer={
                    task.type === "matching" && Array.isArray(task.correctAnswer)
                      ? task.correctAnswer
                      : ""
                  }
                  disabled={task.type === "matching"}
                />
              ) : task.type === "drag_drop" ? (
                <fieldset className="space-y-3">
                  <legend className="text-sm font-medium">
                    Variantların ölçülərini dəyişin; düzgün ardıcıllığı aşağıda göstərin
                  </legend>
                  <div
                    className={
                      options.some((option) => option.imageUrl)
                        ? "grid grid-cols-2 gap-2"
                        : "grid gap-2 sm:grid-cols-2"
                    }
                  >
                    {options.map((option) => (
                      <div
                        key={option.id}
                        className="student-answer-option min-h-14 w-full rounded-2xl border-2 px-4 py-3 text-left text-sm font-bold"
                      >
                        <TaskOptionContent option={option} />
                        <OptionDimensions
                          option={option}
                          disabled={saving}
                          onChange={(updated) =>
                            setOptions((current) =>
                              current.map((item) =>
                                item.id === option.id ? updated : item,
                              ),
                            )
                          }
                        />
                      </div>
                    ))}
                  </div>
                </fieldset>
              ) : (
                <fieldset className="space-y-2">
                  <legend className="mb-2 font-medium">
                    {task.type === "multiple_choice"
                      ? "Cavabları seç"
                      : "Bir cavab seç"}
                  </legend>
                  <div
                    className={
                      options.some((option) => option.imageUrl)
                        ? "grid grid-cols-2 gap-2"
                        : "space-y-2"
                    }
                  >
                  {options.map((option) => (
                    <div
                      key={option.id}
                      className="student-answer-option flex min-h-14 min-w-0 cursor-default items-start gap-3 rounded-2xl border-2 px-4 py-3 font-bold"
                    >
                      <label className="flex shrink-0 items-center">
                        <input
                          type="checkbox"
                          checked={correctAnswers.includes(option.id)}
                          onChange={() => toggleCorrect(option.id)}
                          aria-label={`${option.id} düzgün variantdır`}
                          className="h-5 w-5 accent-sky-600"
                        />
                      </label>
                      <div className="min-w-0 flex-1">
                        <TaskOptionContent option={option} />
                        <OptionDimensions
                          option={option}
                          disabled={saving}
                          onChange={(updated) =>
                            setOptions((current) =>
                              current.map((item) =>
                                item.id === option.id ? updated : item,
                              ),
                            )
                          }
                        />
                      </div>
                    </div>
                  ))}
                  </div>
                </fieldset>
              )}
              {task.type === "drag_drop" && (
                <Input
                  label="Düzgün ardıcıllığın variant nömrələri"
                  value={dragSequence}
                  disabled={saving}
                  placeholder="Məsələn: 2, 1, 3"
                  onChange={(event) =>
                    setDragSequence(event.currentTarget.value)
                  }
                />
              )}
              <div className="mt-6 grid grid-cols-3 gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="student-flat-button h-10 w-full rounded-xl px-2"
                  disabled
                >
                  ← Əvvəlki
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="student-flat-button h-10 w-full px-2"
                  disabled
                >
                  Təsdiqlə
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="student-flat-button h-10 w-full rounded-xl px-2"
                  disabled
                >
                  Növbəti →
                </Button>
              </div>
              {error && (
                <p role="alert" className="mt-4 text-sm text-danger-600">
                  {error}
                </p>
              )}
              <div className="mt-4 flex justify-end">
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() => void save()}
                >
                  {saving ? "Yadda saxlanılır..." : "Dəyişiklikləri saxla"}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </Modal>
  );
}

function StudentTaskViewModal({
  task,
  onClose,
}: {
  task: TaskItem | null;
  onClose: () => void;
}) {
  const [answer, setAnswer] = useState<DraftAnswer>(() => {
    if (!task) return "";
    if (task.type === "interactive") return "";
    if (task.type === "matching") {
      return Array.isArray(task.correctAnswer)
        ? task.correctAnswer.filter(
            (pair): pair is string => typeof pair === "string",
          )
        : [];
    }
    if (task.type === "short_answer") {
      return typeof task.correctAnswer === "string" ? task.correctAnswer : "";
    }
    if (task.type === "single_choice") {
      const correctId = Array.isArray(task.correctAnswer)
        ? task.correctAnswer[0]
        : task.correctAnswer;
      return typeof correctId === "string" &&
        task.options.some((option) => option.id === correctId)
        ? correctId
        : "";
    }
    return Array.isArray(task.correctAnswer)
      ? task.correctAnswer.filter(
          (answer): answer is string =>
            typeof answer === "string" &&
            task.options.some((option) => option.id === answer),
        )
      : [];
  });
  const selectedIds = Array.isArray(answer) ? answer : [];
  const [showClearButton, setShowClearButton] = useState(true);
  function clearAnswer() {
    if (!task) return;
    setAnswer(emptyAnswer(task.type));
    setShowClearButton(false);
  }

  function selectOption(optionId: string) {
    if (!task) return;
    if (task.type === "drag_drop") {
      setAnswer(
        selectedIds.includes(optionId)
          ? selectedIds.filter((id) => id !== optionId)
          : [...selectedIds, optionId],
      );
    } else if (task.type === "multiple_choice") {
      const current = Array.isArray(answer) ? answer : [];
      setAnswer(
        current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId],
      );
    } else {
      setAnswer(optionId);
    }
  }

  return (
    <Modal
      open={task !== null}
      title=""
      fullBleed
      onClose={onClose}
    >
      {task && (
        <div className="student-theme mx-auto w-full max-w-5xl">
          <Card className="student-content-card mt-9 student-homework-detail overflow-hidden p-0">
           
            <div className="student-homework-content">
              <h3 className="break-words text-xl font-black leading-snug sm:text-2xl">
                {task.title}
              </h3>
              <TaskContent
                className="task-content-html"
                contentBlocks={task.contentBlocks ?? []}
                prompt={task.prompt}
              />
            </div>
            <div className="student-homework-answer">
              {task.type === "short_answer" ? (
                <div className="flex items-end gap-2">
                  <Input
                    className="min-w-0 flex-1"
                    label="Cavabın"
                    placeholder="Cavabını yaz"
                    value={typeof answer === "string" ? answer : ""}
                    onChange={(event) => setAnswer(event.currentTarget.value)}
                  />
                  {showClearButton && (
                    <button
                      type="button"
                      onClick={clearAnswer}
                      className="mb-0.5 shrink-0 rounded-lg px-2 py-1.5 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground"
                    >
                      Təmizlə
                    </button>
                  )}
                </div>
              ) : isSpecialAnswerType(task.type) ? (
                <div className="space-y-2">
                  {showClearButton && task.type !== "interactive" && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={clearAnswer}
                        className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground"
                      >
                        Təmizlə
                      </button>
                    </div>
                  )}
                  <SpecialAnswerField
                    task={task}
                    answer={answer}
                    onChange={setAnswer}
                  />
                </div>
              ) : (
                <fieldset className="space-y-2">
                  <legend className="mb-2 flex items-center justify-between gap-3 font-medium">
                    <span>
                      {task.type === "multiple_choice"
                        ? "Cavabları seç"
                        : "Bir cavab seç"}
                    </span>
                    {showClearButton && (
                      <button
                        type="button"
                        onClick={clearAnswer}
                        className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground"
                      >
                        Təmizlə
                      </button>
                    )}
                  </legend>
                  <div
                    className={
                      task.options.some((option) => option.imageUrl)
                        ? "grid grid-cols-2 gap-2"
                        : "space-y-2"
                    }
                  >
                    {task.options.map((option) => {
                      const chosen = Array.isArray(answer)
                        ? answer.includes(option.id)
                        : answer === option.id;
                      return (
                        <label
                          key={option.id}
                          className={`student-answer-option flex min-h-14 min-w-0 cursor-pointer items-start gap-3 rounded-2xl border-2 px-4 py-3 font-bold transition ${
                            chosen ? "is-selected" : ""
                          }`}
                        >
                          <input
                            type={
                              task.type === "multiple_choice"
                                ? "checkbox"
                                : "radio"
                            }
                            name={`student-preview-${task._id}`}
                            checked={chosen}
                            onChange={() => selectOption(option.id)}
                            className="h-5 w-5 shrink-0 accent-sky-600"
                          />
                          <TaskOptionContent option={option} />
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}             
            </div>
          </Card>
        </div>
      )}
    </Modal>
  );
}

function OptionDimensions({
  option,
  disabled,
  onChange,
}: {
  option: TaskOption;
  disabled: boolean;
  onChange: (option: TaskOption) => void;
}) {
  if (!option.imageUrl) return null;
  return (
    <div className="mt-3 grid max-w-sm grid-cols-2 gap-2">
      <Input
        label="Eni (px)"
        type="number"
        min={1}
        max={4096}
        value={option.imageWidthPx ?? 240}
        disabled={disabled}
        onChange={(event) =>
          onChange({
            ...option,
            imageWidthPx: Number(event.currentTarget.value),
          })
        }
      />
      <Input
        label="Hündürlüyü (px)"
        type="number"
        min={1}
        max={4096}
        value={option.imageHeightPx ?? 160}
        disabled={disabled}
        onChange={(event) =>
          onChange({
            ...option,
            imageHeightPx: Number(event.currentTarget.value),
          })
        }
      />
    </div>
  );
}

function TaskFormModal({
  modal,
  quizzes,
  teachers,
  canManageTeachers,
  saving,
  error,
  onClose,
  onSubmit,
}: {
  modal: TaskModal | null;
  quizzes: QuizItem[];
  teachers: TeacherOption[];
  canManageTeachers: boolean;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    type: TaskType,
    contentBlocks: TaskContentBlock[],
    options: TaskOption[],
    extras: TaskFormExtras,
  ) => void;
}) {
  const task = modal?.type === "edit" ? modal.task : null;
  const [matchingOptions, setMatchingOptions] = useState<TaskOption[]>(() =>
    task?.type === "matching" && task.options.length
      ? task.options.map((option) => ({ ...option }))
      : defaultMatchingOptions(),
  );
  const [matchPairs, setMatchPairs] = useState<Record<string, string>>(() =>
    task?.type === "matching"
      ? Object.fromEntries(matchPairsMap(task.correctAnswer))
      : {},
  );
  const [iframeCode, setIframeCode] = useState(
    task?.type === "interactive" ? task.iframeCode ?? "" : "",
  );
  const [iframeHeightPx, setIframeHeightPx] = useState(
    task?.type === "interactive"
      ? task.iframeHeightPx ?? INTERACTIVE_DEFAULT_HEIGHT_PX
      : INTERACTIVE_DEFAULT_HEIGHT_PX,
  );
  const [interactiveAnswers, setInteractiveAnswers] = useState<string[]>(() => {
    if (task?.type !== "interactive") return [""];
    const values = (
      Array.isArray(task.correctAnswer) ? task.correctAnswer : [task.correctAnswer]
    ).filter((value): value is string => typeof value === "string");
    return values.length ? values : [""];
  });
  const [taskType, setTaskType] = useState<TaskType>(
    task?.type ?? "single_choice",
  );
  const [contentBlocks, setContentBlocks] = useState<TaskContentBlock[]>(() =>
    task?.contentBlocks?.length
      ? task.contentBlocks
      : [{ type: "text", text: task?.prompt ?? "" }],
  );

  const [options, setOptions] = useState<TaskOption[]>(() =>
    task?.options.length && task.type !== "matching"
      ? task.options.map((option) => ({ ...option }))
      : [
          { id: "option-1", text: "" },
          { id: "option-2", text: "" },
          { id: "option-3", text: "" },
          { id: "option-4", text: "" },
        ],
  );
  const [correctOptions, setCorrectOptions] = useState<string[]>(() => {
    if (
      !task ||
      task.type === "short_answer" ||
      task.type === "matching" ||
      task.type === "interactive"
    ) {
      return [];
    }
    return Array.isArray(task.correctAnswer)
      ? task.correctAnswer.filter(
          (answer): answer is string => typeof answer === "string",
        )
      : typeof task.correctAnswer === "string"
        ? [task.correctAnswer]
        : [];
  });
  const shortAnswer =
    task?.type === "short_answer" && typeof task.correctAnswer === "string"
      ? task.correctAnswer
      : "";
  const quizId =
    task?.quizzes.find((item) =>
      quizzes.some((quiz) => quiz._id === item.id),
    )?.id ??
    (modal?.type === "create" ? modal.quizId : undefined) ??
    "";

  return (
    <Modal
      open={modal !== null}
      title={task ? "Tapşırığı redaktə et" : "Yeni tapşırıq"}
      size="wide"
      onClose={onClose}
    >
      {modal && (
        <form
          key={task?._id ?? "new"}
          className="space-y-4"
          onSubmit={(event) =>
            onSubmit(event, taskType, contentBlocks, options, {
              matchingOptions,
              matchPairs,
              iframeCode,
              iframeHeightPx,
              interactiveAnswers,
            })
          }
        >
          {error && <InlineNotice message={error} isError />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              autoFocus
              label="Tapşırığın adı"
              name="title"
              defaultValue={task?.title ?? ""}
              maxLength={200}
              required
            />
            <Select
              label="Aid olduğu quiz"
              name="quizId"
              defaultValue={quizId}
              required={modal.type === "create"}
            >
              <option value="">Quiz seç</option>
              {quizzes.map((quiz) => (
                <option key={quiz._id} value={quiz._id}>
                  {quiz.title}
                </option>
              ))}
            </Select>
          </div>
          <TaskContentEditor
            initialBlocks={task?.contentBlocks}
            prompt={task?.prompt ?? ""}
            disabled={saving}
            onChange={setContentBlocks}
          />
          <Select
            label="Tapşırıq növü"
            value={taskType}
            onChange={(event) =>
              setTaskType(event.currentTarget.value as TaskType)
            }
          >
            <option value="single_choice">Bir düzgün cavab</option>
            <option value="multiple_choice">Bir neçə düzgün cavab</option>
            <option value="drag_drop">Ardıcıllıq qur (sürüşdür)</option>
            <option value="matching">Uyğunlaşdırma (xətlə birləşdir)</option>
            <option value="interactive">İnteraktiv (HTML/iframe)</option>
            <option value="short_answer">Yazılı cavab</option>
          </Select>
          {taskType === "short_answer" ? (
            <Input
              label="Düzgün yazılı cavab"
              name="correctText"
              defaultValue={shortAnswer}
              maxLength={2000}
              required
            />
          ) : taskType === "matching" ? (
            <MatchingOptionsEditor
              options={matchingOptions}
              pairs={matchPairs}
              disabled={saving}
              onOptionsChange={setMatchingOptions}
              onPairsChange={setMatchPairs}
            />
          ) : taskType === "interactive" ? (
            <InteractiveTaskEditor
              code={iframeCode}
              heightPx={iframeHeightPx}
              correctAnswers={interactiveAnswers}
              disabled={saving}
              onCodeChange={setIframeCode}
              onHeightChange={setIframeHeightPx}
              onCorrectAnswersChange={setInteractiveAnswers}
            />
          ) : (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-foreground">
                Cavab variantları
              </legend>
              {options.map((option, index) => (
                <TaskOptionEditor
                  key={option.id}
                  option={option}
                  label={`Variant ${index + 1}`}
                  correctInputName="correctOption"
                  correct={correctOptions.includes(option.id)}
                  correctInputType={
                    taskType === "multiple_choice" ? "checkbox" : "radio"
                  }
                  showCorrectControl={taskType !== "drag_drop"}
                  disabled={saving}
                  onChange={(nextOption) =>
                    setOptions((current) =>
                      current.map((item) =>
                        item.id === option.id ? nextOption : item,
                      ),
                    )
                  }
                  onCorrectChange={() =>
                    setCorrectOptions((current) =>
                      taskType === "multiple_choice"
                        ? current.includes(option.id)
                          ? current.filter((id) => id !== option.id)
                          : [...current, option.id]
                        : current.includes(option.id)
                          ? current.filter((id) => id !== option.id)
                          : [option.id],
                    )
                  }
                  onRemove={
                    options.length > 2
                      ? () => {
                          setOptions((current) =>
                            current.filter((item) => item.id !== option.id),
                          );
                          setCorrectOptions((current) =>
                            current.filter((id) => id !== option.id),
                          );
                        }
                      : undefined
                  }
                />
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={() =>
                  setOptions((current) => [
                    ...current,
                    {
                      id: `option-${crypto.randomUUID()}`,
                      text: "",
                    },
                  ])
                }
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                Variant əlavə et
              </Button>
            </fieldset>
          )}
          {taskType === "drag_drop" && (
            <Input
              label="Düzgün ardıcıllığın nömrələri"
              name="correctSequence"
              defaultValue={
                task?.type === "drag_drop" && Array.isArray(task.correctAnswer)
                  ? task.correctAnswer
                      .map(
                        (answer) =>
                          task.options.findIndex(
                            (option) => option.id === answer,
                          ) + 1,
                      )
                      .join(", ")
                  : ""
              }
              placeholder="Məsələn: 2, 1, 3"
              required
            />
          )}
          <div className="space-y-3">
            {canManageTeachers ? (
              teachers.map((teacher) => (
                <Input
                  key={teacher._id}
                  label={`${teacher.name} üçün Bunny Stream video ID-si (istəyə bağlı)`}
                  name={`videoExplanationId-${teacher._id}`}
                  defaultValue={
                    task?.videoExplanations?.find(
                      (video) => video.teacherId === teacher._id,
                    )?.videoId ?? ""
                  }
                  maxLength={36}
                  placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                  disabled={saving}
                />
              ))
            ) : (
              <Input
                label="Bunny Stream video ID-si (istəyə bağlı)"
                name="videoExplanationId"
                defaultValue={task?.videoExplanationId ?? ""}
                maxLength={36}
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                disabled={saving}
              />
            )}
            <p className="text-xs text-muted">
              Bu video yalnız ev tapşırığında cavab göndərildikdən sonra görünəcək.
              Bunny Stream-də videonun ID-sini daxil edin.
            </p>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="submit"
              disabled={
                saving ||
                !quizzes.length ||
                (canManageTeachers && !teachers.length)
              }
            >
              {saving
                ? "Yadda saxlanılır..."
                : task
                  ? "Dəyişiklikləri saxla"
                  : "Tapşırığı əlavə et"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function InlineNotice({
  message,
  isError = false,
}: {
  message: string;
  isError?: boolean;
}) {
  return (
    <p
      role={isError ? "alert" : "status"}
      className={`mb-5 rounded-xl px-4 py-3 text-sm ${
        isError
          ? "border border-danger-100 bg-danger-50 text-danger-600"
          : "border border-success-100 bg-success-50 text-success-600"
      }`}
    >
      {message}
    </p>
  );
}
