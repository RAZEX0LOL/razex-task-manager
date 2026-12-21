import clsx from "clsx";
import { useState } from "react";
import {
  FiArrowRight,
  FiCheckCircle,
  FiClock,
  FiFolder,
  FiPlus,
  FiAlertCircle,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { Chart, EmptyState, Loading, Title } from "../components";
import { AddTask } from "../components/tasks";
import { useGetDasboardStatsQuery } from "../redux/slices/api/taskApiSlice";
import {
  canCreateTask,
  canViewTeamReports,
  formatDate,
  getInitials,
  isOverdue,
  PRIORITY_LABELS,
  STAGE_LABELS,
  TASK_TYPE,
} from "../utils";

const Dashboard = () => {
  const { data, error, isLoading, refetch } = useGetDasboardStatsQuery();
  const { user } = useSelector((state) => state.auth);
  const [createOpen, setCreateOpen] = useState(false);
  if (isLoading) return <Loading />;
  if (error)
    return (
      <EmptyState
        title='Не удалось загрузить обзор'
        description={error?.data?.message || "Сервер недоступен"}
        action={{ label: "Повторить", onClick: refetch }}
      />
    );
  const totals = data?.tasks || {};
  const analytics = data?.analytics || {};
  const review = analytics.clientReview || {};
  const total = data?.totalTasks || 0;
  const stages = [
    { key: "todo", label: "К выполнению", color: "bg-stone-400" },
    { key: "in progress", label: "В работе", color: "bg-amber-500" },
    { key: "completed", label: "Выполнено", color: "bg-emerald-500" },
  ];
  const stats = [
    {
      label: "Активные проекты",
      value: data?.activeProjects || 0,
      icon: FiFolder,
      path: "/projects",
    },
    {
      label: "Открытые задачи",
      value: analytics.openTasks || 0,
      icon: FiClock,
      path: "/tasks",
    },
    {
      label: "Выполнено",
      value: totals.completed || 0,
      icon: FiCheckCircle,
      path: "/tasks?stage=completed",
    },
    {
      label: "Просрочено",
      value: analytics.overdueTasks || 0,
      icon: FiAlertCircle,
      path: "/tasks?due=overdue",
      danger: true,
    },
  ];
  const attention = [
    {
      label: "Просроченные задачи",
      count: analytics.overdueTasks || 0,
      detail: "Срок выполнения истёк",
      path: "/tasks?due=overdue",
      color: "text-rose-600 dark:text-rose-300",
    },
    {
      label: "Ожидают приёмки",
      count: review.pending || 0,
      detail: "Требуется решение заказчика",
      path: "/tasks?review=pending",
      color: "text-amber-700 dark:text-amber-300",
    },
    {
      label: "Запрошены доработки",
      count: review["changes requested"] || 0,
      detail: "Есть замечания к результату",
      path: "/tasks?review=changes+requested",
      color: "text-rose-600 dark:text-rose-300",
    },
    {
      label: "Ближайшие сроки",
      count: analytics.dueSoonTasks || 0,
      detail: "В течение 7 дней",
      path: "/tasks?due=week",
      color: "text-brand",
    },
  ];

  return (
    <div className='space-y-7'>
      <div className='flex flex-wrap items-start justify-between gap-4'>
        <div>
          <Title title='Обзор работы' />
          <p className='mt-2 text-sm text-content-muted'>
            {new Intl.DateTimeFormat("ru-RU", {
              weekday: "long",
              day: "numeric",
              month: "long",
            }).format(new Date())}
          </p>
        </div>
        {canCreateTask(user) && (
          <button
            type='button'
            className='ui-button ui-button-primary'
            onClick={() => setCreateOpen(true)}
          >
            <FiPlus />
            Новая задача
          </button>
        )}
      </div>

      <div className='grid grid-cols-2 border-y border-line py-3 lg:grid-cols-4'>
        {stats.map(({ label, value, icon: Icon, path, danger }) => (
          <Link
            key={label}
            to={path}
            className='ui-stat transition-colors hover:bg-surface-muted'
          >
            <div className='flex items-center justify-between gap-2 text-content-muted'>
              <span className='text-xs sm:text-sm'>{label}</span>
              <Icon size={16} />
            </div>
            <p
              className={clsx(
                "ui-stat-value",
                danger && value > 0 && "!text-rose-600 dark:!text-rose-300",
              )}
            >
              {value}
            </p>
          </Link>
        ))}
      </div>

      {!total && !data?.activeProjects ? (
        <EmptyState
          icon={<FiFolder />}
          title='Рабочее пространство пока пусто'
          action={{
            label: "Создать проект",
            onClick: () => window.location.assign("/projects"),
          }}
        />
      ) : (
        <div className='grid gap-8 xl:grid-cols-[minmax(0,1.4fr)_minmax(280px,1fr)]'>
          <section className='min-w-0'>
            <div className='ui-section-heading'>
              <h2 className='ui-section-title'>Выполнение задач</h2>
              <span className='text-xs text-content-muted'>{total} всего</span>
            </div>
            <div className='flex items-end gap-2'>
              <span className='text-4xl font-semibold tabular-nums'>
                {analytics.completionRate || 0}%
              </span>
              <span className='pb-1 text-sm text-content-muted'>завершено</span>
            </div>
            <div
              className='mt-5 flex h-3 overflow-hidden rounded bg-surface-raised'
              role='img'
              aria-label={stages
                .map((stage) => stage.label + ": " + (totals[stage.key] || 0))
                .join(", ")}
            >
              {stages.map((stage) => (
                <div
                  key={stage.key}
                  className={stage.color}
                  style={{
                    width: total
                      ? ((totals[stage.key] || 0) / total) * 100 + "%"
                      : "0%",
                  }}
                />
              ))}
            </div>
            <div className='mt-4 flex flex-wrap gap-x-6 gap-y-3'>
              {stages.map((stage) => (
                <Link
                  key={stage.key}
                  to={"/tasks?stage=" + encodeURIComponent(stage.key)}
                  className='flex items-center gap-2 text-xs text-content-secondary'
                >
                  <span className={clsx("h-2 w-2 rounded-sm", stage.color)} />
                  {stage.label}
                  <span className='font-semibold tabular-nums text-content'>
                    {totals[stage.key] || 0}
                  </span>
                </Link>
              ))}
            </div>
            <div className='mt-7 border-t border-line pt-5'>
              <h3 className='ui-section-title mb-2'>
                Распределение по приоритету
              </h3>
              <Chart data={data?.graphData} />
            </div>
          </section>
          <section className='min-w-0 xl:border-l xl:border-line xl:pl-7'>
            <div className='ui-section-heading'>
              <h2 className='ui-section-title'>Требует внимания</h2>
              <FiAlertCircle className='text-content-muted' />
            </div>
            <div className='divide-y divide-line'>
              {attention.map((item) => (
                <Link
                  key={item.label}
                  to={item.path}
                  className='group flex items-center gap-4 py-4'
                >
                  <span
                    className={clsx(
                      "w-9 shrink-0 text-2xl font-semibold tabular-nums",
                      item.count ? item.color : "text-content-muted",
                    )}
                  >
                    {item.count}
                  </span>
                  <span className='min-w-0 flex-1'>
                    <span className='block text-sm font-medium group-hover:text-brand'>
                      {item.label}
                    </span>
                    <span className='mt-1 block text-xs text-content-muted'>
                      {item.detail}
                    </span>
                  </span>
                  <FiArrowRight
                    className='text-content-muted group-hover:text-brand'
                    size={16}
                  />
                </Link>
              ))}
            </div>
            <div className='mt-4 flex items-center justify-between border-t border-line pt-4 text-xs text-content-muted'>
              <span>Принято заказчиком</span>
              <span className='font-semibold text-brand'>
                {review.approved || 0}
              </span>
            </div>
          </section>
        </div>
      )}

      <div className='grid gap-8 border-t border-line pt-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(260px,1fr)]'>
        <section className='min-w-0'>
          <div className='ui-section-heading'>
            <h2 className='ui-section-title'>Последние задачи</h2>
            <Link
              to='/tasks'
              className='flex items-center gap-2 text-xs font-medium text-content-muted hover:text-brand'
            >
              Все задачи
              <FiArrowRight />
            </Link>
          </div>
          {(data?.last10Task || []).slice(0, 6).map((task) => (
            <div key={task._id} className='ui-task-row'>
              <div className='flex min-w-0 flex-1 items-start gap-3'>
                <span
                  className={clsx(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    TASK_TYPE[task.stage],
                  )}
                  title={STAGE_LABELS[task.stage]}
                />
                <div className='min-w-0'>
                  <Link
                    to={"/task/" + task._id}
                    className='line-clamp-2 text-sm font-medium hover:text-brand'
                  >
                    {task.title}
                  </Link>
                  <span className='mt-1 block text-xs text-content-muted'>
                    {STAGE_LABELS[task.stage]} ·{" "}
                    {PRIORITY_LABELS[task.priority]}
                  </span>
                </div>
              </div>
              <div className='flex shrink-0 items-center gap-3'>
                <span
                  className={clsx(
                    "text-xs",
                    isOverdue(task)
                      ? "text-rose-600 dark:text-rose-300"
                      : "text-content-muted",
                  )}
                >
                  {task.dueDate ? formatDate(task.dueDate) : "Без срока"}
                </span>
                <div className='flex -space-x-1'>
                  {(task.team || []).slice(0, 3).map((member) => (
                    <span
                      key={member._id}
                      title={member.name}
                      className='flex h-7 w-7 items-center justify-center rounded-full border-2 border-canvas bg-surface-raised text-[10px] font-semibold'
                    >
                      {getInitials(member.name)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
          {!data?.last10Task?.length && (
            <p className='py-8 text-sm text-content-muted'>Задач пока нет</p>
          )}
        </section>
        {canViewTeamReports(user) && (
          <section className='min-w-0 xl:border-l xl:border-line xl:pl-7'>
            <div className='ui-section-heading'>
              <h2 className='ui-section-title'>Команда</h2>
              <Link
                to='/team'
                className='ui-icon-button'
                title='Открыть команду'
                aria-label='Открыть команду'
              >
                <FiArrowRight />
              </Link>
            </div>
            {(data?.users || []).slice(0, 5).map((member) => (
              <Link
                key={member._id}
                to='/team'
                className='flex items-center gap-3 py-3 hover:text-brand'
              >
                <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-raised text-xs font-medium'>
                  {getInitials(member.name)}
                </span>
                <span className='min-w-0 flex-1'>
                  <span className='block truncate text-sm font-medium'>
                    {member.name}
                  </span>
                  <span className='block truncate text-xs text-content-muted'>
                    {member.title || member.role}
                  </span>
                </span>
                <span
                  className={clsx(
                    "h-2 w-2 rounded-full",
                    member.isActive ? "bg-emerald-500" : "bg-stone-400",
                  )}
                  title={member.isActive ? "Активен" : "Неактивен"}
                />
              </Link>
            ))}
          </section>
        )}
      </div>
      {createOpen && <AddTask open={createOpen} setOpen={setCreateOpen} />}
    </div>
  );
};

export default Dashboard;
