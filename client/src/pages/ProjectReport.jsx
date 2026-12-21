import clsx from "clsx";
import {useMemo} from "react";
import {
  FiAlertTriangle,
  FiArrowLeft,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiFileText,
  FiFlag,
  FiList,
  FiPrinter,
  FiTrendingUp,
  FiUsers,
} from "react-icons/fi";
import {Link, useParams} from "react-router-dom";
import {Loading} from "../components";
import {useGetProjectQuery} from "../redux/slices/api/projectApiSlice";
import {useGetAllTaskQuery} from "../redux/slices/api/taskApiSlice";

const STATUS_LABELS = {
  planning: "Планирование",
  active: "Активен",
  "on hold": "Пауза",
  completed: "Завершен",
  archived: "Архив",
};

const STAGE_LABELS = {
  todo: "К выполнению",
  "in progress": "В работе",
  completed: "Завершено",
};

const PRIORITY_LABELS = {
  high: "Высокий",
  medium: "Средний",
  normal: "Обычный",
  low: "Низкий",
};

const PRIORITY_STYLES = {
  high: "bg-rose-50 text-rose-700 border-rose-200",
  medium: "bg-amber-50 text-amber-700 border-amber-200",
  normal: "bg-teal-50 text-teal-700 border-teal-200",
  low: "bg-slate-50 text-slate-700 border-slate-200",
};

const REVIEW_LABELS = {
  "not requested": "Не запрошена",
  pending: "На приемке",
  approved: "Принято",
  "changes requested": "Доработки",
};

const REVIEW_STYLES = {
  "not requested": "bg-slate-50 text-slate-700 border-slate-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "changes requested": "bg-rose-50 text-rose-700 border-rose-200",
};

const RISK_STYLES = {
  danger: "border-rose-200 bg-rose-50 text-rose-800",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
};

const formatBudget = (value) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(value || 0);

const formatDate = (value) => {
  if (!value) return "Не указано";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Не указано";

  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
};

const daysBetween = (from, to) =>
  Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));

const getStageCounts = (tasks) =>
  tasks.reduce(
    (acc, task) => {
      acc[task.stage] = (acc[task.stage] || 0) + 1;
      return acc;
    },
    {todo: 0, "in progress": 0, completed: 0}
  );

const getPriorityCounts = (tasks) =>
  tasks.reduce(
    (acc, task) => {
      acc[task.priority] = (acc[task.priority] || 0) + 1;
      return acc;
    },
    {high: 0, medium: 0, normal: 0, low: 0}
  );

const getReviewCounts = (tasks) =>
  tasks.reduce(
    (acc, task) => {
      const status = task.clientReview?.status || "not requested";
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    },
    {
      "not requested": 0,
      pending: 0,
      approved: 0,
      "changes requested": 0,
    }
  );

const getReportData = (project, tasks) => {
  const now = new Date();
  const metrics = project?.metrics || {};
  const stageCounts = getStageCounts(tasks);
  const priorityCounts = getPriorityCounts(tasks);
  const reviewCounts = getReviewCounts(tasks);
  const openTasks = tasks.filter((task) => task.stage !== "completed");
  const completedTasks = tasks.filter((task) => task.stage === "completed");
  const overdueTasks = openTasks.filter(
    (task) => task.dueDate && new Date(task.dueDate) < now
  );
  const highPriorityOpenTasks = openTasks.filter(
    (task) => task.priority === "high"
  );
  const upcomingTasks = openTasks
    .filter((task) => task.dueDate && new Date(task.dueDate) >= now)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 5);
  const endDate = project?.endDate ? new Date(project.endDate) : null;
  const daysLeft = endDate ? daysBetween(now, endDate) : null;
  const completionPercent = metrics.completionPercent || 0;
  const deadlinePressure =
    daysLeft !== null &&
    daysLeft <= 14 &&
    completionPercent < 80 &&
    project?.status !== "completed";
  const risks = [];

  if (overdueTasks.length) {
    risks.push({
      tone: "danger",
      title: "Просроченные задачи",
      text: `${overdueTasks.length} открытых задач требуют пересмотра сроков или приоритетов.`,
    });
  }

  if (deadlinePressure) {
    risks.push({
      tone: "warning",
      title: "Давление срока",
      text: `До планового завершения осталось ${Math.max(daysLeft, 0)} дней, прогресс составляет ${completionPercent}%.`,
    });
  }

  if (highPriorityOpenTasks.length) {
    risks.push({
      tone: "warning",
      title: "Открытые задачи высокого приоритета",
      text: `${highPriorityOpenTasks.length} задач высокого приоритета находятся в работе или очереди.`,
    });
  }

  if (!risks.length) {
    risks.push({
      tone: "success",
      title: "Существенных рисков не выявлено",
      text: "По текущим срокам и задачам нет явных блокеров для заказчика.",
    });
  }

  const health =
    overdueTasks.length || deadlinePressure
      ? "Требует внимания"
      : completionPercent >= 80
      ? "Близко к завершению"
      : "В рабочем графике";

  return {
    completedTasks,
    completionPercent,
    daysLeft,
    health,
    highPriorityOpenTasks,
    openTasks,
    overdueTasks,
    priorityCounts,
    reviewCounts,
    risks,
    stageCounts,
    upcomingTasks,
  };
};

const ReportMetric = ({ icon, label, value, note }) => (
  <div className='border border-slate-200 rounded-md p-4 bg-white'>
    <div className='flex items-center justify-between gap-3'>
      <p className='text-sm text-slate-500'>{label}</p>
      <span className='text-slate-400'>{icon}</span>
    </div>
    <p className='mt-3 text-2xl font-bold text-slate-950'>{value}</p>
    {note && <p className='mt-1 text-xs text-slate-500'>{note}</p>}
  </div>
);

const Section = ({ children, title, icon }) => (
  <section className='border-t border-slate-200 px-6 py-6 break-inside-avoid'>
    <div className='mb-4 flex items-center gap-2 text-slate-950'>
      {icon}
      <h2 className='text-lg font-bold text-slate-950'>{title}</h2>
    </div>
    {children}
  </section>
);

const ProgressBar = ({ value }) => (
  <div>
    <div className='mb-2 flex items-center justify-between text-sm'>
      <span className='text-slate-500'>Готовность проекта</span>
      <span className='font-semibold text-slate-950'>{value}%</span>
    </div>
    <div className='h-3 w-full overflow-hidden rounded-full bg-slate-100'>
      <div
        className='h-full rounded-full bg-emerald-500'
        style={{width: `${value}%`}}
      />
    </div>
  </div>
);

const MiniProgressBar = ({ value }) => (
  <div className='h-2 w-full overflow-hidden rounded-full bg-slate-100'>
    <div
      className='h-full rounded-full bg-teal-500'
      style={{width: `${value}%`}}
    />
  </div>
);

const TaskRow = ({ task }) => {
  const reviewStatus = task.clientReview?.status || "not requested";

  return (
    <div className='grid grid-cols-1 gap-2 border-b border-slate-100 px-4 py-3 text-sm md:grid-cols-[1.4fr_0.7fr_0.7fr_0.7fr_0.8fr]'>
    <div className='min-w-0'>
      <p className='font-semibold text-slate-950'>{task.title}</p>
      <p className='line-clamp-1 text-xs text-slate-500'>
        {task.description || "Описание не указано"}
      </p>
    </div>
    <p className='text-slate-700'>{STAGE_LABELS[task.stage] || task.stage}</p>
    <p
      className={clsx(
        "w-fit rounded-full border px-2 py-0.5 text-xs font-semibold",
        REVIEW_STYLES[reviewStatus]
      )}
    >
      {REVIEW_LABELS[reviewStatus] || reviewStatus}
    </p>
    <p
      className={clsx(
        "w-fit rounded-full border px-2 py-0.5 text-xs font-semibold",
        PRIORITY_STYLES[task.priority]
      )}
    >
      {PRIORITY_LABELS[task.priority] || task.priority}
    </p>
    <p className='text-slate-500'>{formatDate(task.dueDate)}</p>
  </div>
  );
};

const PersonList = ({ people = [] }) => (
  <div className='flex flex-wrap gap-2'>
    {people.length ? (
      people.map((person) => (
        <span
          key={person._id}
          className='rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm text-slate-700'
        >
          {person.name}
        </span>
      ))
    ) : (
      <span className='text-sm text-slate-500'>Не указаны</span>
    )}
  </div>
);

const ProjectReport = () => {
  const {id} = useParams();
  const generatedAt = useMemo(() => new Date(), []);
  const {data: projectData, isLoading: isProjectLoading} = useGetProjectQuery(id);
  const {data: tasksData, isLoading: isTasksLoading} = useGetAllTaskQuery({
    project: id,
  });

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
      <div className='ui-card w-full p-8 text-center text-content-secondary'>
        Проект не найден
      </div>
    );
  }

  const report = getReportData(project, tasks);

  return (
    <div className='project-report-page w-full'>
      <div className='no-print mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between'>
        <Link
          to={`/projects/${project._id}`}
          className='inline-flex items-center gap-2 rounded-md px-2 py-1 text-sm font-semibold text-teal-600 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-500/10'
        >
          <FiArrowLeft />
          Проект
        </Link>

        <button
          type='button'
          onClick={() => window.print()}
          className='ui-button ui-button-primary w-fit'
        >
          <FiPrinter />
          Печать / PDF
        </button>
      </div>

      <article className='project-report-print-root mx-auto w-full max-w-6xl overflow-hidden border border-line bg-white text-slate-950'>
        <header className='border-b border-slate-200 px-6 py-7'>
          <div className='flex flex-col gap-5 md:flex-row md:items-start md:justify-between'>
            <div className='min-w-0'>
              <div className='mb-3 inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-normal text-slate-600'>
                <FiFileText />
                Клиентский отчет
              </div>
              <h1 className='text-3xl font-bold text-slate-950'>
                {project.name}
              </h1>
              <p className='mt-2 max-w-3xl text-sm leading-6 text-slate-600'>
                {project.description || "Описание проекта не указано"}
              </p>
            </div>

            <div className='shrink-0 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm'>
              <p className='text-slate-500'>Код проекта</p>
              <p className='mt-1 font-bold text-slate-950'>
                {project.code || "Без кода"}
              </p>
              <p className='mt-3 text-slate-500'>Сформировано</p>
              <p className='mt-1 font-semibold text-slate-950'>
                {formatDate(generatedAt)}
              </p>
            </div>
          </div>
        </header>

        <section className='px-6 py-6'>
          <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4'>
            <ReportMetric
              icon={<FiTrendingUp />}
              label='Состояние'
              value={report.health}
              note={STATUS_LABELS[project.status] || project.status}
            />
            <ReportMetric
              icon={<FiCheckCircle />}
              label='Прогресс'
              value={`${report.completionPercent}%`}
              note={`${report.completedTasks.length} из ${tasks.length} задач завершено`}
            />
            <ReportMetric
              icon={<FiClock />}
              label='Открыто задач'
              value={report.openTasks.length}
              note={`${report.overdueTasks.length} просрочено`}
            />
            <ReportMetric
              icon={<FiCalendar />}
              label='До срока'
              value={
                report.daysLeft === null
                  ? "Не указано"
                  : `${Math.max(report.daysLeft, 0)} дн.`
              }
              note={formatDate(project.endDate)}
            />
          </div>

          <div className='mt-6'>
            <ProgressBar value={report.completionPercent} />
          </div>
        </section>

        <Section title='Ключевая сводка' icon={<FiFlag />}>
          <div className='grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4'>
            <div className='rounded-md border border-slate-200 p-4'>
              <p className='text-sm text-slate-500'>Плановые сроки</p>
              <p className='mt-2 font-semibold text-slate-950'>
                {formatDate(project.startDate)} - {formatDate(project.endDate)}
              </p>
            </div>
            <div className='rounded-md border border-slate-200 p-4'>
              <p className='text-sm text-slate-500'>Бюджет</p>
              <p className='mt-2 font-semibold text-slate-950'>
                {formatBudget(project.budget)}
              </p>
            </div>
            <div className='rounded-md border border-slate-200 p-4'>
              <p className='text-sm text-slate-500'>Задачи высокого приоритета</p>
              <p className='mt-2 font-semibold text-slate-950'>
                {report.highPriorityOpenTasks.length} открыто
              </p>
            </div>
            <div className='rounded-md border border-slate-200 p-4'>
              <p className='text-sm text-slate-500'>Клиентская приемка</p>
              <p className='mt-2 font-semibold text-slate-950'>
                {report.reviewCounts.approved} принято, {report.reviewCounts.pending} на приемке
              </p>
            </div>
          </div>
        </Section>

        <Section title='Риски и внимание' icon={<FiAlertTriangle />}>
          <div className='grid grid-cols-1 gap-3 md:grid-cols-3'>
            {report.risks.map((risk) => (
              <div
                key={risk.title}
                className={clsx(
                  "rounded-md border p-4",
                  RISK_STYLES[risk.tone]
                )}
              >
                <p className='font-bold'>{risk.title}</p>
                <p className='mt-2 text-sm leading-5'>{risk.text}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title='Разрез по работам' icon={<FiList />}>
          <div className='grid grid-cols-1 gap-5 md:grid-cols-2'>
            <div>
              <p className='mb-3 text-sm font-semibold text-slate-500'>
                По статусам
              </p>
              {Object.entries(STAGE_LABELS).map(([stage, label]) => (
                <div key={stage} className='mb-3'>
                  <div className='mb-1 flex justify-between text-sm'>
                    <span className='text-slate-700'>{label}</span>
                    <span className='font-semibold text-slate-950'>
                      {report.stageCounts[stage] || 0}
                    </span>
                  </div>
                  <MiniProgressBar
                    value={
                      tasks.length
                        ? Math.round(
                            ((report.stageCounts[stage] || 0) / tasks.length) *
                              100
                          )
                        : 0
                    }
                  />
                </div>
              ))}
            </div>

            <div>
              <p className='mb-3 text-sm font-semibold text-slate-500'>
                По приоритетам
              </p>
              <div className='flex flex-wrap gap-2'>
                {Object.entries(PRIORITY_LABELS).map(([priority, label]) => (
                  <span
                    key={priority}
                    className={clsx(
                      "rounded-full border px-3 py-1 text-sm font-semibold",
                      PRIORITY_STYLES[priority]
                    )}
                  >
                    {label}: {report.priorityCounts[priority] || 0}
                  </span>
                ))}
              </div>
            </div>

            <div className='md:col-span-2'>
              <p className='mb-3 text-sm font-semibold text-slate-500'>
                По клиентской приемке
              </p>
              <div className='flex flex-wrap gap-2'>
                {Object.entries(REVIEW_LABELS).map(([status, label]) => (
                  <span
                    key={status}
                    className={clsx(
                      "rounded-full border px-3 py-1 text-sm font-semibold",
                      REVIEW_STYLES[status]
                    )}
                  >
                    {label}: {report.reviewCounts[status] || 0}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Section>

        <Section title='Ближайшие задачи' icon={<FiClock />}>
          {report.upcomingTasks.length ? (
            <div className='overflow-hidden rounded-md border border-slate-200'>
              {report.upcomingTasks.map((task) => (
                <TaskRow key={task._id} task={task} />
              ))}
            </div>
          ) : (
            <p className='text-sm text-slate-500'>Ближайших открытых задач нет.</p>
          )}
        </Section>

        <Section title='Команда и роли' icon={<FiUsers />}>
          <div className='grid grid-cols-1 gap-5 md:grid-cols-3'>
            <div>
              <p className='mb-2 text-sm font-semibold text-slate-500'>
                Менеджер
              </p>
              <PersonList people={project.manager ? [project.manager] : []} />
            </div>
            <div>
              <p className='mb-2 text-sm font-semibold text-slate-500'>
                Команда
              </p>
              <PersonList people={project.members || []} />
            </div>
            <div>
              <p className='mb-2 text-sm font-semibold text-slate-500'>
                Клиенты
              </p>
              <PersonList people={project.clients || []} />
            </div>
          </div>
        </Section>

        <footer className='border-t border-slate-200 px-6 py-4 text-xs text-slate-500'>
          Отчет сформирован автоматически на основании текущих данных проекта и
          задач.
        </footer>
      </article>
    </div>
  );
};

export default ProjectReport;
