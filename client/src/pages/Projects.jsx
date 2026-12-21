import clsx from "clsx";
import { useState } from "react";
import {
  FiArchive,
  FiArrowUpRight,
  FiEdit2,
  FiFileText,
  FiFolder,
  FiGrid,
  FiList,
  FiPlus,
  FiRefreshCcw,
} from "react-icons/fi";
import { useSelector } from "react-redux";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AddProject, EmptyState, Loading, Title } from "../components";
import SearchField from "../components/SearchField";
import {
  useArchiveProjectMutation,
  useGetProjectsQuery,
} from "../redux/slices/api/projectApiSlice";
import { canManageWork, formatDate, getInitials } from "../utils";

const STATUS_LABELS = {
  planning: "Планирование",
  active: "Активен",
  "on hold": "Пауза",
  completed: "Завершён",
  archived: "Архив",
};
const STATUS_STYLES = {
  planning: "bg-surface-raised text-content-secondary",
  active:
    "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  "on hold":
    "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  completed: "bg-cyan-50 text-cyan-800 dark:bg-cyan-500/15 dark:text-cyan-300",
  archived: "bg-surface-raised text-content-muted",
};
const formatBudget = (value) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(value || 0);
const Status = ({ project }) => (
  <span className={clsx("ui-badge", STATUS_STYLES[project.status])}>
    <span className='h-1.5 w-1.5 rounded-full bg-current' />
    {STATUS_LABELS[project.status]}
  </span>
);
const Progress = ({ project }) => {
  const percent = Math.min(
    100,
    Math.max(0, Number(project.metrics?.completionPercent) || 0),
  );
  return (
    <div className='flex items-center gap-3'>
      <div
        className='h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-surface-raised'
        role='progressbar'
        aria-label='Выполнение проекта'
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div
          className='h-full rounded-full bg-emerald-500'
          style={{ width: percent + "%" }}
        />
      </div>
      <span className='w-9 text-right text-xs tabular-nums text-content-secondary'>
        {percent}%
      </span>
    </div>
  );
};
const ProjectActions = ({ project, canManage, busy, onEdit, onArchive }) => (
  <div className='flex shrink-0 items-center justify-end gap-1'>
    <Link
      to={"/projects/" + project._id + "/report"}
      className='ui-icon-button'
      title='Отчёт проекта'
      aria-label='Отчёт проекта'
    >
      <FiFileText size={16} />
    </Link>
    {canManage && (
      <>
        <button
          type='button'
          onClick={() => onEdit(project)}
          className='ui-icon-button'
          title='Редактировать проект'
          aria-label='Редактировать проект'
        >
          <FiEdit2 size={15} />
        </button>
        <button
          type='button'
          disabled={busy}
          onClick={() => onArchive(project)}
          className='ui-icon-button disabled:opacity-50'
          title={project.isArchived ? "Восстановить проект" : "В архив"}
          aria-label={project.isArchived ? "Восстановить проект" : "В архив"}
        >
          {project.isArchived ? (
            <FiRefreshCcw size={15} />
          ) : (
            <FiArchive size={15} />
          )}
        </button>
      </>
    )}
  </div>
);

const Projects = () => {
  const { user } = useSelector((state) => state.auth);
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const includeArchived = params.get("archived") === "true";
  const grid = params.get("view") === "grid";
  const status = params.get("status") || "";
  const search = (params.get("search") || "").toLocaleLowerCase("ru");
  const sort = params.get("sort") || "updated";
  const { data, error, isLoading, refetch } = useGetProjectsQuery({
    includeArchived,
  });
  const [archiveProject, { isLoading: isArchiving }] =
    useArchiveProjectMutation();
  const canManage = canManageWork(user);
  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const editProject = (project) => {
    setSelected(project);
    setOpen(true);
  };
  const createProject = () => {
    setSelected(null);
    setOpen(true);
  };
  const toggleArchive = async (project) => {
    try {
      const result = await archiveProject({
        id: project._id,
        isArchived: !project.isArchived,
      }).unwrap();
      toast.success(result?.message);
    } catch (error) {
      toast.error(error?.data?.message || "Не удалось изменить статус проекта");
    }
  };
  const all = data?.projects || [];
  const projects = all
    .filter(
      (project) =>
        (!status || project.status === status) &&
        (!search ||
          [project.name, project.code, project.description]
            .join(" ")
            .toLocaleLowerCase("ru")
            .includes(search)),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name, "ru")
        : sort === "progress"
          ? (b.metrics?.completionPercent || 0) -
            (a.metrics?.completionPercent || 0)
          : new Date(b.updatedAt) - new Date(a.updatedAt),
    );
  if (isLoading) return <Loading />;
  if (error)
    return (
      <EmptyState
        title='Не удалось загрузить проекты'
        action={{ label: "Повторить", onClick: refetch }}
      />
    );
  const actionProps = {
    canManage,
    busy: isArchiving,
    onEdit: editProject,
    onArchive: toggleArchive,
  };

  return (
    <div className='space-y-6'>
      <div className='flex flex-wrap items-center justify-between gap-4'>
        <div className='flex items-center gap-3'>
          <Title title='Проекты' />
          <span className='ui-badge bg-surface-raised text-content-muted'>
            {all.length}
          </span>
        </div>
        {canManage && (
          <button
            type='button'
            onClick={createProject}
            className='ui-button ui-button-primary'
          >
            <FiPlus />
            Новый проект
          </button>
        )}
      </div>
      <div className='ui-toolbar'>
        <SearchField
          placeholder='Найти проект…'
          className='w-full sm:max-w-xs'
        />
        <div className='flex min-w-0 flex-wrap items-center gap-3'>
          <select
            aria-label='Статус проекта'
            className='ui-select w-auto max-w-full'
            value={status}
            onChange={(event) => update("status", event.target.value)}
          >
            <option value=''>Все статусы</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label='Сортировка проектов'
            className='ui-select w-auto max-w-full'
            value={sort}
            onChange={(event) => update("sort", event.target.value)}
          >
            <option value='updated'>По обновлению</option>
            <option value='name'>По названию</option>
            <option value='progress'>По прогрессу</option>
          </select>
          <label className='flex items-center gap-2 text-xs text-content-secondary'>
            <input
              type='checkbox'
              className='h-4 w-4'
              checked={includeArchived}
              onChange={(event) =>
                update("archived", event.target.checked ? "true" : "")
              }
            />
            С архивом
          </label>
          <div className='ui-segment' role='group' aria-label='Вид проектов'>
            <button
              type='button'
              className='ui-segment-button px-2'
              aria-pressed={!grid}
              onClick={() => update("view", "")}
              aria-label='Список проектов'
              title='Список'
            >
              <FiList />
            </button>
            <button
              type='button'
              className='ui-segment-button px-2'
              aria-pressed={grid}
              onClick={() => update("view", "grid")}
              aria-label='Карточки проектов'
              title='Карточки'
            >
              <FiGrid />
            </button>
          </div>
        </div>
      </div>
      {projects.length > 0 ? (
        <>
          {!grid && (
            <div className='ui-table-shell hidden xl:block'>
              <table className='w-full text-left text-sm'>
                <thead className='bg-surface-muted text-xs font-medium text-content-muted'>
                  <tr>
                    {[
                      "Проект",
                      "Статус",
                      "Прогресс",
                      "Команда",
                      "Срок",
                      "",
                    ].map((label) => (
                      <th key={label} className='px-3 py-3 font-medium'>
                        {label || <span className='sr-only'>Действия</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className='divide-y divide-line'>
                  {projects.map((project) => (
                    <tr key={project._id} className='hover:bg-surface-muted/60'>
                      <td className='max-w-sm px-3 py-5'>
                        <Link
                          to={"/projects/" + project._id}
                          className='flex items-center gap-3 hover:text-brand'
                        >
                          <span className='flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-brand'>
                            <FiFolder size={18} />
                          </span>
                          <span className='min-w-0'>
                            <span className='block text-sm font-medium'>
                              {project.name}
                            </span>
                            <span className='mt-1 block text-xs text-content-muted'>
                              {project.code || "Без кода"}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className='px-3 py-5'>
                        <Status project={project} />
                      </td>
                      <td className='min-w-32 px-3 py-5'>
                        <Progress project={project} />
                        <Link
                          to={"/tasks?project=" + project._id}
                          className='mt-2 block text-xs text-content-muted hover:text-brand'
                        >
                          Задач: {project.metrics?.totalTasks || 0}
                        </Link>
                      </td>
                      <td className='px-3 py-5'>
                        <div className='flex items-center -space-x-1'>
                          {(project.members || [])
                            .slice(0, 3)
                            .map((member, index) => (
                              <span
                                key={member._id || index}
                                title={member.name}
                                className='flex h-7 w-7 items-center justify-center rounded-full border-2 border-surface bg-surface-raised text-[10px]'
                              >
                                {getInitials(member.name) || "•"}
                              </span>
                            ))}
                          <span className='!ml-2 text-xs text-content-muted'>
                            {project.members?.length || 0}
                          </span>
                        </div>
                      </td>
                      <td className='whitespace-nowrap px-3 py-5 text-xs text-content-secondary'>
                        {project.endDate
                          ? formatDate(project.endDate)
                          : "Без срока"}
                      </td>
                      <td className='px-2 py-5'>
                        <ProjectActions project={project} {...actionProps} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div
            className={clsx(
              "grid grid-cols-1 gap-4 md:grid-cols-2",
              grid ? "2xl:grid-cols-3" : "xl:hidden",
            )}
          >
            {projects.map((project) => (
              <article
                key={project._id}
                className='ui-card flex min-w-0 flex-col p-5'
              >
                <div className='mb-4 flex flex-wrap items-center justify-between gap-2'>
                  <span className='flex items-center gap-2 text-xs text-content-muted'>
                    <FiFolder className='text-brand' />
                    {project.code || "Без кода"}
                  </span>
                  <Status project={project} />
                </div>
                <Link
                  to={"/projects/" + project._id}
                  className='text-base font-semibold leading-6 hover:text-brand'
                >
                  {project.name}
                </Link>
                <p className='mb-5 mt-2 line-clamp-2 text-sm leading-6 text-content-muted'>
                  {project.description || "Описание не указано"}
                </p>
                <div className='mt-auto'>
                  <Progress project={project} />
                </div>
                <div className='mt-4 flex flex-wrap justify-between gap-2 text-xs text-content-secondary'>
                  <Link
                    to={"/tasks?project=" + project._id}
                    className='hover:text-brand'
                  >
                    Задач: {project.metrics?.totalTasks || 0} ·{" "}
                    {project.members?.length || 0} участников
                  </Link>
                  <span>{formatBudget(project.budget)}</span>
                </div>
                <div className='mt-4 flex items-center justify-between gap-2 border-t border-line pt-3'>
                  <Link
                    to={"/projects/" + project._id}
                    className='inline-flex items-center gap-2 text-xs font-medium text-brand'
                  >
                    Открыть проект
                    <FiArrowUpRight />
                  </Link>
                  <ProjectActions project={project} {...actionProps} />
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <EmptyState
          icon={<FiFolder />}
          title={search || status ? "Проекты не найдены" : "Проектов пока нет"}
          action={
            search || status
              ? { label: "Сбросить фильтры", onClick: () => setParams({}) }
              : canManage
                ? { label: "Создать проект", onClick: createProject }
                : null
          }
        />
      )}
      {open && (
        <AddProject
          open={open}
          setOpen={setOpen}
          project={selected}
          key={selected?._id || "new-project"}
        />
      )}
    </div>
  );
};

export default Projects;
