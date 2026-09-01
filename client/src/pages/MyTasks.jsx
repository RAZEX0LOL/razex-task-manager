import clsx from "clsx";
import { useMemo } from "react";
import {
  FiAlertTriangle,
  FiCalendar,
  FiCheckCircle,
  FiInbox,
  FiPlayCircle,
} from "react-icons/fi";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Loading, Title } from "../components";
import {
  useChangeTaskStageMutation,
  useGetAllTaskQuery,
} from "../redux/slices/api/taskApiSlice";
import { formatDate, PRIORITY_LABELS, PRIOTITYSTYELS, STAGE_LABELS, TASK_TYPE } from "../utils";

const startOfDay = (value) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

// Раскладываем задачи по срочности: это и есть ответ на вопрос
// «что мне делать сегодня», ради которого экран и нужен.
const groupTasks = (tasks) => {
  const today = startOfDay(new Date());
  const weekEnd = new Date(today);
  weekEnd.setDate(today.getDate() + 7);

  const groups = {
    overdue: [],
    today: [],
    week: [],
    later: [],
    noDue: [],
  };

  tasks
    .filter((task) => task.stage !== "completed")
    .forEach((task) => {
      if (!task.dueDate) {
        groups.noDue.push(task);
        return;
      }

      const due = startOfDay(task.dueDate);

      if (due < today) groups.overdue.push(task);
      else if (due.getTime() === today.getTime()) groups.today.push(task);
      else if (due <= weekEnd) groups.week.push(task);
      else groups.later.push(task);
    });

  Object.values(groups).forEach((list) =>
    list.sort((a, b) => new Date(a.dueDate || 0) - new Date(b.dueDate || 0))
  );

  return groups;
};

const Metric = ({ icon, label, tone, value }) => (
  <div className='rounded-md bg-surface p-4'>
    <div className='flex items-center justify-between gap-3'>
      <p className='text-xs text-content-muted'>{label}</p>
      <span className={tone || "text-blue-400"}>{icon}</span>
    </div>
    <p className='mt-2 text-2xl font-semibold text-content'>{value}</p>
  </div>
);

const TaskRow = ({ onMove, task }) => (
  <div className='flex flex-col gap-3 rounded-md bg-surface p-4 md:flex-row md:items-center md:justify-between'>
    <div className='min-w-0'>
      <Link
        className='font-medium text-content hover:text-blue-400'
        to={`/task/${task._id}`}
      >
        {task.title}
      </Link>
      <div className='mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-content-muted'>
        <span className='inline-flex items-center gap-1'>
          <span className={clsx("h-2 w-2 rounded-full", TASK_TYPE[task.stage])} />
          {STAGE_LABELS[task.stage] || task.stage}
        </span>
        <span className={PRIOTITYSTYELS[task.priority]}>
          {PRIORITY_LABELS[task.priority] || task.priority}
        </span>
        {task.project?.name && <span>{task.project.name}</span>}
        <span>{task.dueDate ? formatDate(task.dueDate) : "без срока"}</span>
      </div>
    </div>

    <div className='flex shrink-0 flex-wrap gap-2'>
      {task.stage !== "in progress" && (
        <button
          className='rounded-md bg-surface-muted px-3 py-1.5 text-xs text-content-secondary hover:bg-surface-raised'
          onClick={() => onMove(task, "in progress")}
          type='button'
        >
          Взять в работу
        </button>
      )}
      <button
        className='rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500'
        onClick={() => onMove(task, "completed")}
        type='button'
      >
        Готово
      </button>
    </div>
  </div>
);

const Section = ({ accent, tasks, onMove, title }) => {
  if (!tasks.length) return null;

  return (
    <section>
      <h3
        className={clsx(
          "mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide",
          accent || "text-content-secondary"
        )}
      >
        {title}
        <span className='rounded-full bg-surface-muted px-2 py-0.5 text-xs normal-case text-content-secondary'>
          {tasks.length}
        </span>
      </h3>
      <div className='flex flex-col gap-2'>
        {tasks.map((task) => (
          <TaskRow key={task._id} onMove={onMove} task={task} />
        ))}
      </div>
    </section>
  );
};

const MyTasks = () => {
  const { data, isLoading, refetch } = useGetAllTaskQuery({
    assignee: "me",
    limit: 200,
  });
  const [changeStage] = useChangeTaskStageMutation();

  const tasks = useMemo(() => data?.tasks || [], [data?.tasks]);
  const groups = useMemo(() => groupTasks(tasks), [tasks]);

  const activeCount = tasks.filter((task) => task.stage !== "completed").length;
  const inProgress = tasks.filter((task) => task.stage === "in progress").length;
  const completed = tasks.filter((task) => task.stage === "completed");

  const handleMove = async (task, stage) => {
    try {
      const res = await changeStage({ id: task._id, stage }).unwrap();
      toast.success(res?.message || "Этап задачи изменен");
      refetch();
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось изменить этап");
    }
  };

  if (isLoading) {
    return (
      <div className='py-10'>
        <Loading />
      </div>
    );
  }

  return (
    <div className='flex w-full flex-col gap-6'>
      <div>
        <Title title='Мои задачи' />
        <p className='mt-2 text-sm text-content-muted'>
          Что требует внимания сегодня и на ближайшую неделю.
        </p>
      </div>

      <div className='grid grid-cols-2 gap-4 xl:grid-cols-4'>
        <Metric icon={<FiInbox />} label='Активных' value={activeCount} />
        <Metric
          icon={<FiAlertTriangle />}
          label='Просрочено'
          tone='text-rose-400'
          value={groups.overdue.length}
        />
        <Metric
          icon={<FiCalendar />}
          label='Срок на неделе'
          tone='text-amber-400'
          value={groups.today.length + groups.week.length}
        />
        <Metric
          icon={<FiPlayCircle />}
          label='В работе'
          tone='text-blue-400'
          value={inProgress}
        />
      </div>

      {activeCount === 0 ? (
        <div className='rounded-md bg-surface p-10 text-center'>
          <FiCheckCircle className='mx-auto mb-3 text-3xl text-emerald-500' />
          <p className='text-content'>Активных задач нет.</p>
          <p className='mt-1 text-sm text-content-muted'>
            Новые задачи появятся здесь, как только вас назначат исполнителем.
          </p>
        </div>
      ) : (
        <div className='flex flex-col gap-6'>
          <Section
            accent='text-rose-400'
            onMove={handleMove}
            tasks={groups.overdue}
            title='Просрочено'
          />
          <Section
            accent='text-amber-400'
            onMove={handleMove}
            tasks={groups.today}
            title='Сегодня'
          />
          <Section onMove={handleMove} tasks={groups.week} title='Ближайшая неделя' />
          <Section onMove={handleMove} tasks={groups.later} title='Позже' />
          <Section onMove={handleMove} tasks={groups.noDue} title='Без срока' />
        </div>
      )}

      {completed.length > 0 && (
        <section>
          <h3 className='mb-3 text-sm font-semibold uppercase tracking-wide text-content-secondary'>
            Недавно завершено
          </h3>
          <div className='flex flex-col gap-2'>
            {completed.slice(0, 5).map((task) => (
              <Link
                className='flex items-center justify-between gap-3 rounded-md bg-surface px-4 py-3 text-sm hover:bg-surface-raised'
                key={task._id}
                to={`/task/${task._id}`}
              >
                <span className='text-content-secondary line-through'>{task.title}</span>
                <FiCheckCircle className='shrink-0 text-emerald-500' />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

export default MyTasks;
