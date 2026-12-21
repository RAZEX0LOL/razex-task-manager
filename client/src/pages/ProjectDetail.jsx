import clsx from "clsx";
import { AIText } from "../components/AIResponse";
import {useEffect, useState} from "react";
import {FiActivity, FiAlertTriangle, FiArrowLeft, FiCalendar, FiCheckCircle, FiClock, FiFileText, FiFolder, FiPlus, FiTrash2, FiUsers} from "react-icons/fi";
import {useSelector} from "react-redux";
import {Link, useParams, useSearchParams} from "react-router-dom";
import {toast} from "sonner";
import {Loading, Title, UserInfo} from "../components";
import {
  useAnalyzeProjectRiskMutation,
  useGetProjectAuditQuery,
  useGetProjectQuery,
  useGetProjectRisksQuery,
  useUpdateProjectMilestonesMutation,
} from "../redux/slices/api/projectApiSlice";
import {useGetAllTaskQuery} from "../redux/slices/api/taskApiSlice";
import {BGS, canManageWork, formatDate, PRIOTITYSTYELS, TASK_TYPE} from "../utils";

const STATUS_LABELS = {
  planning: "Планирование",
  active: "Активен",
  "on hold": "Пауза",
  completed: "Завершен",
  archived: "Архив",
};

const STATUS_STYLES = {
  planning: "bg-teal-100 text-teal-700",
  active: "bg-emerald-100 text-emerald-700",
  "on hold": "bg-amber-100 text-amber-700",
  completed: "bg-teal-100 text-teal-700",
  archived: "bg-gray-200 text-content-secondary",
};

const formatBudget = (value) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(value || 0);

const formatDateSafe = (value) =>
  value ? formatDate(new Date(value)) : "Не указан";

const toInputDate = (value) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return date.toISOString().slice(0, 10);
};

const Metric = ({ label, value, icon }) => (
  <div className='ui-stat flex items-center justify-between gap-3'>
    <div>
      <p className='text-xs text-content-secondary'>{label}</p>
      <p className='text-xl font-semibold text-content mt-1'>{value}</p>
    </div>
    <div className='shrink-0 text-content-muted'>
      {icon}
    </div>
  </div>
);

const RiskItem = ({ item }) => (
  <div
    className={clsx(
      "rounded-lg border p-4",
      item.tone === "danger" && "border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100",
      item.tone === "warning" && "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100",
      item.tone === "success" && "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-100"
    )}
  >
    <div className='flex items-center gap-2 text-content font-semibold'>
      {item.tone === "success" ? <FiCheckCircle /> : <FiAlertTriangle />}
      <span>{item.title}</span>
    </div>
    <p className='text-sm text-content-secondary mt-2'>{item.text}</p>
  </div>
);

const normalizeRiskAnalysis = (analysis) => {
  if (!analysis) return null;

  const summaryText = analysis.summary?.toString?.().trim() || "";
  let parsed = null;

  if (summaryText.startsWith("{") && summaryText.endsWith("}")) {
    try {
      parsed = JSON.parse(summaryText);
    } catch {
      parsed = null;
    }
  }

  const source = parsed || analysis;
  const recommendations = Array.isArray(source.recommendations)
    ? source.recommendations
        .map((item) => item?.toString?.().trim())
        .filter(Boolean)
    : [];
  const summary = source.summary?.toString?.().trim();
  const looksLikeJson = summaryText.startsWith("{") || summaryText.startsWith("[");

  return {
    recommendations,
    summary:
      summary ||
      (looksLikeJson
        ? "Анализ получен, но ответ пришел в неподходящем формате. Запустите анализ повторно."
        : summaryText),
  };
};

const RiskAnalysisCard = ({ analysis }) => {
  const normalized = normalizeRiskAnalysis(analysis);

  if (!normalized) return null;

  return (
    <div className='mt-4 rounded-lg border border-teal-200 bg-teal-50 p-4 dark:border-teal-500/30 dark:bg-teal-500/10'>
      <div className='flex items-center gap-2 text-sm font-semibold text-teal-700 dark:text-teal-200'>
        <FiActivity />
        <span>Анализ рисков проекта</span>
      </div>

      <AIText className='mt-3 text-content'>{normalized.summary}</AIText>

      {normalized.recommendations.length > 0 && (
        <div className='mt-4 flex flex-col gap-2'>
          <p className='text-xs font-semibold uppercase text-teal-700 dark:text-teal-200'>
            Рекомендации
          </p>
          {normalized.recommendations.map((item, index) => (
            <div
              key={`${index}-${item}`}
              className='flex gap-3 border-t border-line py-3 text-sm text-content'
            >
              <span className='flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-teal-600 text-xs font-semibold text-white'>
                {index + 1}
              </span>
              <AIText>{item}</AIText>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const TaskRow = ({ task }) => (
  <Link
    to={`/task/${task._id}`}
    className='grid grid-cols-1 md:grid-cols-[1.4fr_0.7fr_0.7fr_0.8fr] gap-3 px-4 py-3 border-b border-line hover:bg-surface-muted/50'
  >
    <div className='flex items-center gap-3 min-w-0'>
      <span className={clsx("w-3 h-3 rounded-full shrink-0", TASK_TYPE[task.stage])} />
      <div className='min-w-0'>
        <p className='text-content font-medium line-clamp-1'>{task.title}</p>
        <p className='text-xs text-content-muted'>{task.description || "Без описания"}</p>
      </div>
    </div>

    <div className='text-sm text-content-secondary capitalize'>{task.stage}</div>
    <div className={clsx("text-sm capitalize", PRIOTITYSTYELS[task.priority])}>
      {task.priority}
    </div>
    <div className='text-sm text-content-secondary'>{formatDateSafe(task.dueDate)}</div>
  </Link>
);

const PeopleList = ({ title, people = [] }) => (
  <div>
    <p className='text-sm font-semibold text-content-secondary mb-3'>{title}</p>
    <div className='flex flex-wrap gap-2'>
      {people.length ? (
        people.map((person, index) => (
          <div
            key={person._id}
            className='flex items-center gap-2 rounded-full bg-surface-muted px-3 py-2 text-sm text-content'
          >
            <span
              className={clsx(
                "w-7 h-7 rounded-full text-white flex items-center justify-center text-xs",
                BGS[index % BGS.length]
              )}
            >
              <UserInfo user={person} />
            </span>
            <span>{person.name}</span>
          </div>
        ))
      ) : (
        <span className='text-sm text-content-muted'>Не указаны</span>
      )}
    </div>
  </div>
);

const MilestonesPanel = ({ canManage, project }) => {
  const [drafts, setDrafts] = useState([]);
  const [updateMilestones, { isLoading }] = useUpdateProjectMilestonesMutation();

  useEffect(() => {
    setDrafts(
      (project.milestones || []).map((milestone, index) => ({
        _id: milestone._id,
        description: milestone.description || "",
        dueDate: toInputDate(milestone.dueDate),
        order: milestone.order ?? index,
        status: milestone.status || "planned",
        title: milestone.title || "",
      }))
    );
  }, [project.milestones]);

  const updateDraft = (index, field, value) => {
    setDrafts((items) =>
      items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  };

  const addMilestone = () => {
    setDrafts((items) => [
      ...items,
      {
        description: "",
        dueDate: "",
        order: items.length,
        status: "planned",
        title: "",
      },
    ]);
  };

  const removeMilestone = (index) => {
    setDrafts((items) => items.filter((_, itemIndex) => itemIndex !== index));
  };

  const saveMilestones = async () => {
    if (drafts.some((milestone) => !milestone.title.trim())) {
      toast.error("У каждого этапа должно быть название");
      return;
    }

    try {
      const res = await updateMilestones({
        id: project._id,
        milestones: drafts.map((milestone, index) => ({
          ...milestone,
          order: index,
        })),
      }).unwrap();
      toast.success(res?.message || "Этапы сохранены");
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || "Не удалось сохранить этапы");
    }
  };

  return (
    <section className='ui-panel'>
      <div className='flex items-center justify-between gap-3 mb-5'>
        <div className='flex items-center gap-2 text-content'>
          <FiActivity />
          <h3 className='text-lg font-semibold'>Этапы проекта</h3>
        </div>

        {canManage && (
          <button
            type='button'
            onClick={addMilestone}
            className='ui-button ui-button-primary px-3 py-2'
          >
            <FiPlus />
            Этап
          </button>
        )}
      </div>

      <div className='flex flex-col gap-3'>
        {drafts.length ? (
          drafts.map((milestone, index) => (
            <div
              key={milestone._id || index}
              className='rounded-lg border border-line bg-surface-muted/40 p-4'
            >
              {canManage ? (
                <div className='grid grid-cols-1 lg:grid-cols-[1fr_0.7fr_0.6fr_auto] gap-3'>
                  <input
                    value={milestone.title}
                    onChange={(e) => updateDraft(index, "title", e.target.value)}
                    placeholder='Название этапа'
                    className='ui-input'
                  />
                  <input
                    type='date'
                    value={milestone.dueDate}
                    onChange={(e) => updateDraft(index, "dueDate", e.target.value)}
                    className='ui-input'
                  />
                  <select
                    value={milestone.status}
                    onChange={(e) => updateDraft(index, "status", e.target.value)}
                    className='ui-select'
                  >
                    <option value='planned'>Запланирован</option>
                    <option value='in progress'>В работе</option>
                    <option value='completed'>Завершен</option>
                    <option value='blocked'>Заблокирован</option>
                  </select>
                  <button
                    type='button'
                    onClick={() => removeMilestone(index)}
                    className='ui-icon-button h-10 w-10 hover:text-rose-600'
                    title='Удалить этап'
                  >
                    <FiTrash2 />
                  </button>
                </div>
              ) : (
                <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-3'>
                  <div>
                    <p className='font-semibold text-content'>{milestone.title}</p>
                    <p className='text-sm text-content-muted'>{milestone.description || "Описание не указано"}</p>
                  </div>
                  <div className='flex flex-wrap gap-2 text-sm'>
                    <span className='rounded-md bg-surface-muted px-3 py-1 text-content-secondary'>
                      {milestone.status}
                    </span>
                    <span className='rounded-md bg-surface-muted px-3 py-1 text-content-secondary'>
                      {formatDateSafe(milestone.dueDate)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))
        ) : (
          <p className='text-sm text-content-muted'>Этапы пока не добавлены</p>
        )}
      </div>

      {canManage && (
        <button
          type='button'
          disabled={isLoading}
          onClick={saveMilestones}
          className='ui-button mt-4 bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-60'
        >
          Сохранить этапы
        </button>
      )}
    </section>
  );
};

const AuditPanel = ({ audit = [] }) => (
  <section className='ui-panel'>
    <div className='flex items-center gap-2 mb-5 text-content'>
      <FiClock />
      <h3 className='text-lg font-semibold'>История изменений</h3>
    </div>

    {audit.length ? (
      <div className='flex flex-col gap-3'>
        {audit.slice(0, 8).map((item) => (
          <div key={item._id} className='rounded-lg border border-line bg-surface-muted/30 p-4'>
            <div className='flex flex-col md:flex-row md:items-center md:justify-between gap-2'>
              <p className='font-semibold text-content'>{item.message}</p>
              <span className='text-xs text-content-muted'>
                {formatDateSafe(item.createdAt)}
              </span>
            </div>
            <p className='text-sm text-content-muted mt-1'>
              {item.actor?.name || "Система"} · {item.action}
            </p>
          </div>
        ))}
      </div>
    ) : (
      <p className='text-sm text-content-muted'>История пока пуста</p>
    )}
  </section>
);

const ProjectDetail = () => {
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const [riskAnalysis, setRiskAnalysis] = useState(null);
  const [params, setParams] = useSearchParams();
  const view = ["overview", "tasks", "history"].includes(params.get("tab")) ? params.get("tab") : "overview";
  const changeView = (tab) => {
    const next = new URLSearchParams(params);
    next.set("tab", tab);
    setParams(next, { replace: true });
  };
  useEffect(() => setRiskAnalysis(null), [id]);
  const { data: projectData, isLoading: isProjectLoading } = useGetProjectQuery(id);
  const { data: auditData } = useGetProjectAuditQuery(id);
  const { data: risksData } = useGetProjectRisksQuery(id);
  const { data: tasksData, isLoading: isTasksLoading } = useGetAllTaskQuery({
    project: id,
  });
  const [analyzeProjectRisk, { isLoading: isAnalyzing }] =
    useAnalyzeProjectRiskMutation();

  if (isProjectLoading || isTasksLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  const project = projectData?.project;
  const tasks = tasksData?.tasks || [];

  if (!project) {
    return (
      <div className='w-full bg-surface rounded-md p-8 text-center text-content-secondary'>
        Проект не найден
      </div>
    );
  }

  const metrics = project.metrics || {};
  const stages = metrics.stages || {};
  // Риски и счётчики считает сервер - на клиенте своей копии логики больше нет.
  const riskCounters = risksData?.counters || {};
  const projectRisks = risksData?.risks || [];
  const reviewSummary = risksData?.reviewCounts || {};
  const canManage = canManageWork(user);

  const runRiskAnalysis = async () => {
    try {
      const res = await analyzeProjectRisk(project._id).unwrap();
      setRiskAnalysis(res.analysis);
      toast.success("Анализ рисков обновлен");
    } catch (err) {
      console.log(err);
      toast.error(err?.data?.message || "Не удалось выполнить анализ рисков");
    }
  };

  return (
    <div className='w-full flex flex-col gap-6'>
      <div className='flex items-center justify-between gap-4'>
        <Link
          to='/projects'
          className='inline-flex items-center gap-2 rounded-md px-2 py-1 text-sm font-semibold text-teal-600 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10'
        >
          <FiArrowLeft />
          Проекты
        </Link>

        <div className='flex flex-wrap items-center justify-end gap-2'>
          <Link to={`/projects/${project._id}/workspace`} className='ui-button ui-button-secondary'>
            План и инструменты
          </Link>
          <Link
            to={`/projects/${project._id}/report`}
            className='ui-button bg-emerald-600 text-white hover:bg-emerald-500'
          >
            <FiFileText />
            Отчет
          </Link>

          <Link
            to={`/tasks?project=${project._id}`}
            className='ui-button ui-button-primary'
          >
            Задачи проекта
          </Link>
        </div>
      </div>

      <section className='py-2'>
        <div className='flex flex-col lg:flex-row lg:items-start justify-between gap-5'>
          <div className='min-w-0'>
            <div className='flex items-center gap-2 text-content-secondary text-sm'>
              <FiFolder />
              <span>{project.code || "Без кода"}</span>
            </div>
            <Title
              title={project.name}
              className='mt-2 text-content normal-case'
            />
            <p className='mt-3 text-content-secondary max-w-3xl'>
              {project.description || "Описание проекта не указано"}
            </p>
          </div>

          <span
            className={clsx(
            "shrink-0 px-3 py-1 rounded-full text-xs font-semibold",
              STATUS_STYLES[project.status]
            )}
          >
            {STATUS_LABELS[project.status] || project.status}
          </span>
        </div>

        <div className='mt-6'>
          <div className='flex justify-between text-sm text-content-secondary mb-2'>
            <span>Общий прогресс</span>
            <span>{metrics.completionPercent || 0}%</span>
          </div>
          <div className='w-full h-3 bg-surface-muted rounded-full overflow-hidden'>
            <div
              className='h-full bg-emerald-500'
              style={{ width: `${metrics.completionPercent || 0}%` }}
            />
          </div>
        </div>
      </section>

      <div className='flex border-b border-line pb-3'>
        <div className='ui-segment' role='group' aria-label='Раздел проекта'>
          {[{ key: "overview", label: "Обзор" }, { key: "tasks", label: "Задачи" }, { key: "history", label: "История" }].map((item) => <button key={item.key} type='button' className='ui-segment-button' aria-pressed={view === item.key} onClick={() => changeView(item.key)}>{item.label}</button>)}
        </div>
      </div>

      {view === "overview" && <>
      <div className='grid grid-cols-2 border-b border-line py-2 xl:grid-cols-4'>
        <Metric label='Всего задач' value={metrics.totalTasks || 0} icon={<FiFolder />} />
        <Metric label='В работе' value={stages["in progress"] || 0} icon={<FiClock />} />
        <Metric label='Выполнено' value={stages.completed || 0} icon={<FiCheckCircle />} />
        <Metric
          label='До срока'
          value={
            riskCounters.daysLeft === null || riskCounters.daysLeft === undefined
              ? "Не указан"
              : `${Math.max(riskCounters.daysLeft, 0)} дн.`
          }
          icon={<FiCalendar />}
        />
      </div>

      <div className='grid grid-cols-1 xl:grid-cols-[1fr_0.8fr] gap-5'>
        <section className='ui-panel'>
          <h3 className='text-lg font-semibold text-content mb-4'>Клиентская сводка</h3>
          <div className='grid grid-cols-2 gap-y-2'>
            <Metric label='Открыто задач' value={riskCounters.openTasks || 0} icon={<FiClock />} />
            <Metric label='Просрочено' value={riskCounters.overdueTasks || 0} icon={<FiAlertTriangle />} />
            <Metric label='Высокий приоритет' value={riskCounters.highPriorityOpenTasks || 0} icon={<FiAlertTriangle />} />
            <Metric label='На приемке' value={reviewSummary.pending || 0} icon={<FiFileText />} />
            <Metric label='Принято' value={reviewSummary.approved || 0} icon={<FiCheckCircle />} />
          </div>

          <div className='grid grid-cols-1 md:grid-cols-2 gap-4 mt-5'>
            <div className='rounded-lg border border-line bg-surface-muted/30 p-4'>
              <p className='text-sm text-content-secondary'>Плановые сроки</p>
              <p className='text-content mt-2'>
                {formatDateSafe(project.startDate)} - {formatDateSafe(project.endDate)}
              </p>
            </div>
            <div className='rounded-lg border border-line bg-surface-muted/30 p-4'>
              <p className='text-sm text-content-secondary'>Бюджет</p>
              <p className='text-content mt-2'>{formatBudget(project.budget)}</p>
            </div>
          </div>
        </section>

        <section className='ui-panel'>
          <div className='flex items-center justify-between gap-3 mb-4'>
            <h3 className='text-lg font-semibold text-content'>Риски</h3>
            <button
              type='button'
              disabled={isAnalyzing}
              onClick={runRiskAnalysis}
              className='ui-button ui-button-primary px-3 py-2 disabled:opacity-60'
            >
              {isAnalyzing ? "Анализ..." : "Обновить анализ"}
            </button>
          </div>
          <div className='flex flex-col gap-3'>
            {projectRisks.map((risk) => (
              <RiskItem key={risk.title} item={risk} />
            ))}
          </div>

          <RiskAnalysisCard analysis={riskAnalysis} />
        </section>
      </div>

      <MilestonesPanel canManage={canManage} project={project} />

      <section className='ui-panel'>
        <div className='flex items-center gap-2 mb-5 text-content'>
          <FiUsers />
          <h3 className='text-lg font-semibold'>Участники</h3>
        </div>
        <div className='grid grid-cols-1 lg:grid-cols-3 gap-5'>
          <PeopleList
            title='Руководитель'
            people={project.manager ? [project.manager] : []}
          />
          <PeopleList title='Команда' people={project.members || []} />
          <PeopleList title='Клиенты' people={project.clients || []} />
        </div>
      </section>
      </>}

      {view === "history" && <AuditPanel audit={auditData?.audit || []} />}

      {view === "tasks" && <section className='min-w-0'>
        <div className='p-5 border-b border-line flex items-center justify-between'>
          <h3 className='text-lg font-semibold text-content'>Задачи проекта</h3>
          <Link to={`/tasks?project=${project._id}`} className='text-sm text-brand'>Все задачи ({tasksData?.total || tasks.length})</Link>
        </div>

        {tasks.length ? (
          <div>
            {tasks.map((task) => (
              <TaskRow key={task._id} task={task} />
            ))}
          </div>
        ) : (
          <div className='p-8 text-center text-content-secondary'>Задач по проекту пока нет</div>
        )}
      </section>}
    </div>
  );
};

export default ProjectDetail;
